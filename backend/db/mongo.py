"""
MongoDB async connection (Motor) and dependency injection.
"""
from __future__ import annotations

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, IndexModel

from backend.core.config import get_settings

_client: AsyncIOMotorClient | None = None
_db: AsyncIOMotorDatabase | None = None


async def connect_db() -> None:
    global _client, _db
    settings = get_settings()
    _client = AsyncIOMotorClient(settings.MONGODB_URI)
    _db = _client[settings.DB_NAME]
    await _ensure_indexes()


async def close_db() -> None:
    global _client
    if _client:
        _client.close()


async def get_db() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("Database not initialised — call connect_db() first.")
    return _db


# ─────────────────────────── Index setup ─────────────────────────────────────

async def _ensure_indexes() -> None:
    settings = get_settings()

    # users
    await _db[settings.USERS_COLLECTION].create_indexes([
        IndexModel([("google_sub", ASCENDING)], unique=True),
        IndexModel([("email", ASCENDING)], unique=True),
    ])

    # pending_applications
    await _db[settings.PENDING_APPLICATIONS_COLLECTION].create_indexes([
        IndexModel([("applicant_id", ASCENDING)]),
        IndexModel([("tax_id_hash", ASCENDING)]),
        IndexModel([("status", ASCENDING)]),
        IndexModel([("created_at", ASCENDING)]),
    ])

    # approved_applications
    await _db[settings.APPROVED_APPLICATIONS_COLLECTION].create_indexes([
        IndexModel([("applicant_id", ASCENDING)]),
        IndexModel([("approved_at", ASCENDING)]),
    ])

    # documents_metadata
    await _db[settings.DOCUMENTS_META_COLLECTION].create_indexes([
        IndexModel([("application_id", ASCENDING)]),
    ])

    # verification_reports
    await _db[settings.VERIFICATION_REPORTS_COLLECTION].create_indexes([
        IndexModel([("application_id", ASCENDING)], unique=True),
    ])

    # audit_logs
    await _db[settings.AUDIT_LOGS_COLLECTION].create_indexes([
        IndexModel([("application_id", ASCENDING)]),
        IndexModel([("timestamp", ASCENDING)]),
    ])
