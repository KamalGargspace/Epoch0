"""
Customer-facing application routes.
Allows customers to submit applications, upload documents, and check status.
"""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from backend.core.auth import get_current_user, hash_tax_id, mask_tax_id
from backend.core.config import Settings, get_settings
from backend.db.mongo import get_db
from backend.db.s3 import upload_document
from backend.models.schemas import (
    ApplicationCreateResponse,
    ApplicationFormData,
    ApplicationStatus,
    ApplicationStatusResponse,
    DocumentType,
    DocumentUploadResponse,
)

router = APIRouter(prefix="/applications", tags=["Applications"])


# ─────────────────────────── Submit Application ───────────────────────────────

@router.post("", response_model=ApplicationCreateResponse, status_code=status.HTTP_201_CREATED)
async def submit_application(
    body: ApplicationFormData,
    current_user: dict = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """
    Customer submits their loan application form data.
    Returns an application_id for subsequent document uploads.
    """
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    applicant_id = str(current_user["_id"])

    # Prevent duplicate active application from same user
    existing = await apps_col.find_one({
        "applicant_id": applicant_id,
        "status": {"$in": [ApplicationStatus.submitted.value, ApplicationStatus.under_review.value]},
    })
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active application. Please wait for it to be reviewed.",
        )

    # Hash Tax ID via server-side HMAC-SHA256 for duplicate detection (never log raw Tax ID)
    tax_id_hash = hash_tax_id(body.tax_id, settings.TAX_ID_HMAC_SECRET)
    masked_tax = mask_tax_id(body.tax_id)

    application_doc = {
        "applicant_id": applicant_id,
        "applicant_email": current_user["email"],
        "applicant_name": current_user["name"],
        "form_data": body.model_dump(),
        "masked_tax_id": masked_tax,
        "tax_id_hash": tax_id_hash,
        "status": ApplicationStatus.submitted.value,
        "created_at": datetime.now(timezone.utc),
        "submitted_at": datetime.now(timezone.utc),
        "documents_uploaded": [],
        "outcome": None,
        "action_items": [],
    }

    result = await apps_col.insert_one(application_doc)
    application_id = str(result.inserted_id)

    return ApplicationCreateResponse(
        application_id=application_id,
        status=ApplicationStatus.submitted,
        message="Application submitted successfully. Please upload your documents.",
    )


# ─────────────────────────── Upload Document ─────────────────────────────────

@router.post("/{application_id}/documents", response_model=DocumentUploadResponse)
async def upload_document_route(
    application_id: str,
    doc_type: DocumentType = Form(...),
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """
    Upload a KYC document for an application.
    Accepted types: photo_id, tax_id, bank_statement, salary_slip
    Accepted formats: PDF, PNG, JPEG (max 10 MB)
    """
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    docs_col = db[settings.DOCUMENTS_META_COLLECTION]

    # Verify ownership
    try:
        app = await apps_col.find_one({
            "_id": ObjectId(application_id),
            "applicant_id": str(current_user["_id"]),
        })
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid application ID.")

    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    if app["status"] not in (ApplicationStatus.submitted.value, ApplicationStatus.needs_action.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot upload documents for application with status '{app['status']}'.",
        )

    # Upload to S3
    s3_meta = await upload_document(file, application_id, doc_type.value)

    # Store document metadata in MongoDB
    doc_meta = {
        "application_id": application_id,
        "doc_type": doc_type.value,
        "s3_key": s3_meta["s3_key"],
        "s3_bucket": s3_meta["s3_bucket"],
        "content_type": s3_meta["content_type"],
        "file_size": s3_meta["file_size"],
        "original_filename": file.filename,
        "uploaded_at": s3_meta["uploaded_at"],
        "uploaded_by": str(current_user["_id"]),
    }
    doc_result = await docs_col.insert_one(doc_meta)
    document_id = str(doc_result.inserted_id)

    # Update application's document list
    await apps_col.update_one(
        {"_id": ObjectId(application_id)},
        {"$addToSet": {"documents_uploaded": doc_type.value}},
    )

    return DocumentUploadResponse(
        document_id=document_id,
        doc_type=doc_type,
        s3_key=s3_meta["s3_key"],
        file_size=s3_meta["file_size"],
        uploaded_at=s3_meta["uploaded_at"],
        message=f"{doc_type.value} uploaded successfully.",
    )


# ─────────────────────────── Application Status ───────────────────────────────

@router.get("/{application_id}", response_model=ApplicationStatusResponse)
async def get_application_status(
    application_id: str,
    current_user: dict = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Customer views their application status."""
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]

    try:
        app = await apps_col.find_one({
            "_id": ObjectId(application_id),
            "applicant_id": str(current_user["_id"]),
        })
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid application ID.")

    # Also check approved collection
    if not app:
        approved_col = db[settings.APPROVED_APPLICATIONS_COLLECTION]
        try:
            app = await approved_col.find_one({
                "_id": ObjectId(application_id),
                "applicant_id": str(current_user["_id"]),
            })
        except Exception:
            pass

    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    return ApplicationStatusResponse(
        application_id=str(app["_id"]),
        status=ApplicationStatus(app["status"]),
        created_at=app["created_at"],
        submitted_at=app.get("submitted_at"),
        documents_uploaded=app.get("documents_uploaded", []),
        outcome=app.get("outcome"),
        message_for_applicant=app.get("message_for_applicant"),
    )


@router.get("", response_model=List[ApplicationStatusResponse])
async def list_my_applications(
    current_user: dict = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Customer lists all their applications."""
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    applicant_id = str(current_user["_id"])

    cursor = apps_col.find({"applicant_id": applicant_id}).sort("created_at", -1)
    apps = await cursor.to_list(length=50)

    return [
        ApplicationStatusResponse(
            application_id=str(a["_id"]),
            status=ApplicationStatus(a["status"]),
            created_at=a["created_at"],
            submitted_at=a.get("submitted_at"),
            documents_uploaded=a.get("documents_uploaded", []),
            outcome=a.get("outcome"),
            message_for_applicant=a.get("message_for_applicant"),
        )
        for a in apps
    ]
