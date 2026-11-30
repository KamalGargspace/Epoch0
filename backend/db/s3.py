"""
AWS S3 helpers for document upload and pre-signed URL generation.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

import boto3
from botocore.exceptions import ClientError
from fastapi import HTTPException, UploadFile, status

from backend.core.config import get_settings

ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/jpg",
}

ALLOWED_MAGIC_BYTES = {
    b"%PDF",        # PDF
    b"\x89PNG",     # PNG
    b"\xff\xd8\xff", # JPEG
}

MAX_FILE_SIZE_MB = 10


def _get_s3_client():
    settings = get_settings()
    return boto3.client(
        "s3",
        region_name=settings.AWS_REGION,
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
    )


def _validate_file(content: bytes, content_type: str) -> None:
    """Magic-byte and size validation."""
    if len(content) > MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {MAX_FILE_SIZE_MB} MB limit.",
        )
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type: {content_type}",
        )
    magic_ok = any(content.startswith(magic) for magic in ALLOWED_MAGIC_BYTES)
    if not magic_ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match declared type (magic byte check failed).",
        )


async def upload_document(
    file: UploadFile,
    application_id: str,
    doc_type: str,
) -> dict:
    """
    Validates and uploads a document to S3.
    Returns metadata dict: { s3_key, s3_bucket, content_type, file_size, uploaded_at }
    """
    settings = get_settings()
    content = await file.read()

    _validate_file(content, file.content_type or "")

    extension = file.filename.rsplit(".", 1)[-1].lower() if file.filename else "bin"
    s3_key = f"applications/{application_id}/{doc_type}/{uuid.uuid4().hex}.{extension}"

    s3 = _get_s3_client()
    try:
        s3.put_object(
            Bucket=settings.S3_BUCKET_NAME,
            Key=s3_key,
            Body=content,
            ContentType=file.content_type,
            ServerSideEncryption="AES256",
            Metadata={
                "application_id": application_id,
                "doc_type": doc_type,
                "original_filename": file.filename or "unknown",
            },
        )
    except ClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"S3 upload failed: {exc.response['Error']['Message']}",
        ) from exc

    return {
        "s3_key": s3_key,
        "s3_bucket": settings.S3_BUCKET_NAME,
        "content_type": file.content_type,
        "file_size": len(content),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }


def get_presigned_url(s3_key: str, expiry_seconds: int = 3600) -> str:
    """Generate a temporary pre-signed GET URL for a document."""
    settings = get_settings()
    s3 = _get_s3_client()
    try:
        url = s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.S3_BUCKET_NAME, "Key": s3_key},
            ExpiresIn=expiry_seconds,
        )
        return url
    except ClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not generate pre-signed URL: {exc}",
        ) from exc


def download_document_bytes(s3_key: str) -> bytes:
    """Downloads a document from S3 and returns raw bytes."""
    settings = get_settings()
    s3 = _get_s3_client()
    try:
        response = s3.get_object(Bucket=settings.S3_BUCKET_NAME, Key=s3_key)
        return response["Body"].read()
    except ClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document not found in S3: {s3_key}",
        ) from exc
