"""
Reviewer / Admin routes.
Includes SSE verification endpoint, approve/reject, report retrieval, and audit log.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import List, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from backend.agents.pipeline import run_verification_pipeline
from backend.core.auth import get_current_user, require_reviewer
from backend.core.config import Settings, get_settings
from backend.db.mongo import get_db
from backend.db.s3 import get_presigned_url
from backend.engines.config_utils import build_rule_config
from backend.models.schemas import (
    ApplicationDetail,
    ApplicationListItem,
    ApplicationStatus,
    ReviewerDecision,
    SendEmailRequest,
    VerificationReport,
)

router = APIRouter(prefix="/admin", tags=["Admin / Reviewer"])


# ─────────────────────────── Helpers ─────────────────────────────────────────

def _obj_to_str(doc: dict) -> dict:
    """Convert ObjectId fields to strings for JSON serialization."""
    doc["_id"] = str(doc["_id"])
    return doc


async def _write_audit_log(
    db: AsyncIOMotorDatabase,
    settings: Settings,
    action: str,
    application_id: str,
    actor_id: str,
    detail: dict,
) -> None:
    """Append a hash-chained audit log entry."""
    audit_col = db[settings.AUDIT_LOGS_COLLECTION]
    last = await audit_col.find_one(sort=[("timestamp", -1)])
    prev_hash = last["hash"] if last else "GENESIS"

    entry = {
        "action": action,
        "application_id": application_id,
        "actor_id": actor_id,
        "timestamp": datetime.now(timezone.utc),
        "detail": detail,
        "prev_hash": prev_hash,
    }
    entry_str = json.dumps({k: str(v) for k, v in entry.items()}, sort_keys=True, default=str)
    entry["hash"] = hashlib.sha256(entry_str.encode()).hexdigest()
    await audit_col.insert_one(entry)


# ─────────────────────────── List Applications ───────────────────────────────

@router.get("/applications", response_model=List[ApplicationListItem])
async def list_applications(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """List all pending applications with optional status filter."""
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    query = {}
    if status_filter:
        query["status"] = status_filter

    cursor = apps_col.find(query).sort("submitted_at", -1).skip(skip).limit(limit)
    apps = await cursor.to_list(length=limit)

    reports_col = db[settings.VERIFICATION_REPORTS_COLLECTION]

    result = []
    for a in apps:
        app_id = str(a["_id"])
        has_report = await reports_col.find_one({"application_id": app_id}) is not None
        result.append(ApplicationListItem(
            application_id=app_id,
            applicant_name=a.get("applicant_name", ""),
            applicant_email=a.get("applicant_email", ""),
            loan_amount=a.get("form_data", {}).get("loan_amount_requested", 0),
            status=ApplicationStatus(a["status"]),
            created_at=a["created_at"],
            submitted_at=a.get("submitted_at"),
            has_report=has_report,
        ))
    return result


# ─────────────────────────── Application Detail ───────────────────────────────

@router.get("/applications/{application_id}")
async def get_application_detail(
    application_id: str,
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Full application detail including documents (with pre-signed S3 URLs) and report."""
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    docs_col = db[settings.DOCUMENTS_META_COLLECTION]
    reports_col = db[settings.VERIFICATION_REPORTS_COLLECTION]

    try:
        app = await apps_col.find_one({"_id": ObjectId(application_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid application ID.")

    if not app:
        # Check approved collection
        approved_col = db[settings.APPROVED_APPLICATIONS_COLLECTION]
        app = await approved_col.find_one({"_id": ObjectId(application_id)})

    if not app:
        raise HTTPException(status_code=404, detail="Application not found.")

    # Attach pre-signed URLs for documents
    docs_cursor = docs_col.find({"application_id": application_id})
    docs = await docs_cursor.to_list(length=20)
    docs_with_urls = []
    for d in docs:
        d["_id"] = str(d["_id"])
        try:
            d["presigned_url"] = get_presigned_url(d["s3_key"])
        except Exception:
            d["presigned_url"] = None
        docs_with_urls.append(d)

    # Attach report if exists
    report = await reports_col.find_one({"application_id": application_id})
    if report:
        report["_id"] = str(report["_id"])

    app["_id"] = str(app["_id"])

    return {
        "application_id": application_id,
        "applicant_name": app.get("applicant_name"),
        "applicant_email": app.get("applicant_email"),
        "loan_amount": app.get("form_data", {}).get("loan_amount_requested"),
        "status": app.get("status"),
        "created_at": app.get("created_at"),
        "submitted_at": app.get("submitted_at"),
        "documents_uploaded": app.get("documents_uploaded", []),
        "has_report": report is not None,
        "form_data": app.get("form_data", {}),
        "documents": docs_with_urls,
        "report": report,
        "outcome": app.get("outcome"),
        "action_items": app.get("action_items", []),
    }


# ─────────────────────────── SSE Verify Endpoint ─────────────────────────────

@router.get("/applications/{application_id}/verify")
async def verify_application_sse(
    application_id: str,
    request: Request,
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """
    Server-Sent Events (SSE) endpoint that runs the full agentic verification pipeline
    and streams progress events to the reviewer in real time.

    Connect with:
        const es = new EventSource('/api/v1/admin/applications/{id}/verify');
        es.onmessage = (e) => console.log(JSON.parse(e.data));
    """
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    docs_col = db[settings.DOCUMENTS_META_COLLECTION]
    reports_col = db[settings.VERIFICATION_REPORTS_COLLECTION]

    try:
        app = await apps_col.find_one({"_id": ObjectId(application_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid application ID.")

    if not app:
        raise HTTPException(status_code=404, detail="Application not found.")

    # Mark as under review
    await apps_col.update_one(
        {"_id": ObjectId(application_id)},
        {"$set": {"status": ApplicationStatus.under_review.value}},
    )

    # Fetch documents metadata
    docs_cursor = docs_col.find({"application_id": application_id})
    documents_meta = await docs_cursor.to_list(length=20)
    for d in documents_meta:
        d["_id"] = str(d["_id"])

    # Fetch existing Tax ID hashes for duplicate check (pending + approved, excluding current app)
    pending_hashes = await apps_col.distinct(
        "tax_id_hash",
        {"_id": {"$ne": ObjectId(application_id)}},
    )
    approved_hashes = await db[settings.APPROVED_APPLICATIONS_COLLECTION].distinct(
        "tax_id_hash",
        {"original_id": {"$ne": application_id}},
    )
    existing_hashes = list({h for h in (pending_hashes + approved_hashes) if h})

    # Optional dynamic config and mockEmployers from MongoDB
    db_config = await db[settings.CONFIG_COLLECTION].find_one({})
    rule_config = build_rule_config(settings=settings, db_config=db_config)
    mock_employers_docs = await db[settings.MOCK_EMPLOYERS_COLLECTION].find({}).to_list(length=200)
    mock_employers = mock_employers_docs if mock_employers_docs else None

    async def event_stream():
        final_report_data = None

        try:
            async for event in run_verification_pipeline(
                app,
                documents_meta,
                existing_hashes,
                rule_config=rule_config,
                mock_employers=mock_employers,
            ):
                if await request.is_disconnected():
                    break

                # Format as SSE
                yield f"data: {json.dumps(event, default=str)}\n\n"

                # Capture final data to persist
                if event.get("event") == "pipeline_done":
                    final_report_data = event.get("data", {})

        except Exception as exc:
            yield f"data: {json.dumps({'event': 'error', 'error': str(exc)})}\n\n"

        # Persist report to MongoDB
        if final_report_data:
            outcome = final_report_data.get("outcome", "MANUAL_REVIEW")
            status_map = {
                "READY_FOR_CREDIT_REVIEW": ApplicationStatus.ready_for_credit_review.value,
                "NEEDS_ACTION": ApplicationStatus.needs_action.value,
                "MANUAL_REVIEW": ApplicationStatus.manual_review.value,
                "BLOCKED_INELIGIBLE": ApplicationStatus.blocked_ineligible.value,
            }
            new_status = status_map.get(outcome, ApplicationStatus.manual_review.value)

            # Upsert report
            report_doc = {
                "application_id": application_id,
                "generated_at": datetime.now(timezone.utc),
                "outcome": outcome,
                "summary": final_report_data.get("summary", ""),
                "email_draft": final_report_data.get("email_draft", ""),
                "name_checks": final_report_data.get("name_checks", []),
                "income_check": final_report_data.get("income_check", {}),
                "claims": final_report_data.get("claims", []),
                "risk_indicators": final_report_data.get("risk_indicators", []),
                "is_duplicate": final_report_data.get("is_duplicate", False),
                "injection_flagged": final_report_data.get("injection_flagged", False),
                "missing_docs": final_report_data.get("missing_docs", []),
                "action_items": final_report_data.get("action_items", []),
            }
            await reports_col.update_one(
                {"application_id": application_id},
                {"$set": report_doc},
                upsert=True,
            )

            # Update application status
            await apps_col.update_one(
                {"_id": ObjectId(application_id)},
                {"$set": {
                    "status": new_status,
                    "outcome": outcome,
                    "action_items": final_report_data.get("action_items", []),
                    "verified_at": datetime.now(timezone.utc),
                }},
            )

            # Audit log
            await _write_audit_log(
                db, settings,
                action="VERIFICATION_COMPLETED",
                application_id=application_id,
                actor_id=str(current_user["_id"]),
                detail={"outcome": outcome},
            )

        yield "data: {\"event\": \"stream_end\"}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# ─────────────────────────── Report ───────────────────────────────────────────

@router.get("/applications/{application_id}/report")
async def get_report(
    application_id: str,
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Retrieve the full verification report for an application."""
    reports_col = db[settings.VERIFICATION_REPORTS_COLLECTION]
    report = await reports_col.find_one({"application_id": application_id})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found. Run verification first.")
    report["_id"] = str(report["_id"])
    return report


# ─────────────────────────── Approve / Reject ────────────────────────────────

@router.post("/applications/{application_id}/approve", status_code=status.HTTP_200_OK)
async def approve_application(
    application_id: str,
    body: ReviewerDecision,
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """
    Approves an application and moves it from pending_applications
    to the approved_applications collection.
    """
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    approved_col = db[settings.APPROVED_APPLICATIONS_COLLECTION]

    try:
        app = await apps_col.find_one({"_id": ObjectId(application_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid application ID.")

    if not app:
        raise HTTPException(status_code=404, detail="Application not found.")

    # Move to approved collection
    app["original_id"] = str(app["_id"])
    app.pop("_id", None)
    app["status"] = ApplicationStatus.approved.value
    app["approved_at"] = datetime.now(timezone.utc)
    app["approved_by"] = str(current_user["_id"])
    app["reviewer_reason"] = body.reason
    if body.email_to_send:
        app["email_sent"] = body.email_to_send

    await approved_col.insert_one(app)

    # Remove from pending
    await apps_col.delete_one({"_id": ObjectId(application_id)})

    # Audit log
    await _write_audit_log(
        db, settings,
        action="APPLICATION_APPROVED",
        application_id=application_id,
        actor_id=str(current_user["_id"]),
        detail={"reason": body.reason},
    )

    return {"message": "Application approved and moved to approved database.", "application_id": application_id}


@router.post("/applications/{application_id}/reject", status_code=status.HTTP_200_OK)
async def reject_application(
    application_id: str,
    body: ReviewerDecision,
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Rejects an application with a reason."""
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]

    try:
        result = await apps_col.update_one(
            {"_id": ObjectId(application_id)},
            {"$set": {
                "status": ApplicationStatus.rejected.value,
                "rejected_at": datetime.now(timezone.utc),
                "rejected_by": str(current_user["_id"]),
                "reviewer_reason": body.reason,
                "message_for_applicant": body.email_to_send or body.reason,
            }},
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid application ID.")

    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Application not found.")

    # Audit log
    await _write_audit_log(
        db, settings,
        action="APPLICATION_REJECTED",
        application_id=application_id,
        actor_id=str(current_user["_id"]),
        detail={"reason": body.reason},
    )

    return {"message": "Application rejected.", "application_id": application_id}


# ─────────────────────────── Needs-Action (send email) ───────────────────────

@router.post("/applications/{application_id}/email")
async def send_email_to_applicant(
    application_id: str,
    body: SendEmailRequest,
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """
    Records the email sent to the applicant.
    (Actual email sending is integrated via your preferred email provider — 
    this endpoint saves the sent email and updates the application record.)
    """
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]

    try:
        await apps_col.update_one(
            {"_id": ObjectId(application_id)},
            {"$set": {
                "message_for_applicant": body.body,
                "email_sent_at": datetime.now(timezone.utc),
                "email_sent_by": str(current_user["_id"]),
            }},
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid application ID.")

    # Audit log
    await _write_audit_log(
        db, settings,
        action="EMAIL_SENT_TO_APPLICANT",
        application_id=application_id,
        actor_id=str(current_user["_id"]),
        detail={"to": body.to_email, "subject": body.subject},
    )

    return {"message": "Email recorded successfully.", "to": body.to_email}


# ─────────────────────────── Approved Applications ───────────────────────────

@router.get("/approved")
async def list_approved_applications(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """List all approved applications."""
    approved_col = db[settings.APPROVED_APPLICATIONS_COLLECTION]
    cursor = approved_col.find({}).sort("approved_at", -1).skip(skip).limit(limit)
    apps = await cursor.to_list(length=limit)
    for a in apps:
        a["_id"] = str(a["_id"])
    return apps


# ─────────────────────────── Audit Log ───────────────────────────────────────

@router.get("/audit")
async def get_audit_log(
    application_id: Optional[str] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Retrieve the tamper-evident audit log."""
    audit_col = db[settings.AUDIT_LOGS_COLLECTION]
    query = {}
    if application_id:
        query["application_id"] = application_id

    cursor = audit_col.find(query).sort("timestamp", -1).skip(skip).limit(limit)
    logs = await cursor.to_list(length=limit)
    for log in logs:
        log["_id"] = str(log["_id"])
    return logs


# ─────────────────────────── Dashboard Stats ─────────────────────────────────

@router.get("/dashboard")
async def get_dashboard_stats(
    current_user: dict = Depends(require_reviewer),
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Reviewer dashboard KPIs."""
    apps_col = db[settings.PENDING_APPLICATIONS_COLLECTION]
    approved_col = db[settings.APPROVED_APPLICATIONS_COLLECTION]

    total_pending = await apps_col.count_documents({})
    total_approved = await approved_col.count_documents({})

    status_pipeline = [
        {"$group": {"_id": "$status", "count": {"$sum": 1}}}
    ]
    status_counts_cursor = apps_col.aggregate(status_pipeline)
    status_counts_raw = await status_counts_cursor.to_list(length=20)
    status_counts = {s["_id"]: s["count"] for s in status_counts_raw}

    return {
        "total_pending": total_pending,
        "total_approved": total_approved,
        "by_status": status_counts,
        "queried_at": datetime.now(timezone.utc).isoformat(),
    }
