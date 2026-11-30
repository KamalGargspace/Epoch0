"""
JWT creation/verification and Google ID-token verification.
"""
from __future__ import annotations

import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import Cookie, Depends, HTTPException, status
from jose import JWTError, jwt
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from backend.core.config import Settings, get_settings
from backend.db.mongo import get_db


# ─────────────────────────── JWT helpers ─────────────────────────────────────

def create_access_token(data: dict, settings: Settings) -> str:
    payload = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload["exp"] = expire
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str, settings: Settings) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc


# ─────────────────────────── Google OAuth ────────────────────────────────────

def verify_google_id_token(token: str, client_id: str) -> dict:
    """
    Verifies a Google ID token (from frontend Google Sign-In).
    Returns the token payload (sub, email, name, picture).
    """
    try:
        request = google_requests.Request()
        idinfo = google_id_token.verify_oauth2_token(token, request, client_id)
        return idinfo
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google token: {exc}",
        ) from exc


# ─────────────────────────── FastAPI Dependencies ────────────────────────────

async def get_current_user(
    access_token: Optional[str] = Cookie(default=None),
    settings: Settings = Depends(get_settings),
    db=Depends(get_db),
):
    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    payload = decode_access_token(access_token, settings)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    user = await db[settings.USERS_COLLECTION].find_one({"google_sub": user_id})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


async def require_reviewer(current_user=Depends(get_current_user)):
    if current_user.get("role") not in ("reviewer", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reviewer or admin role required",
        )
    return current_user


# ─────────────────────────── Hashing utils ───────────────────────────────────

def hash_tax_id(tax_id: str, salt: str) -> str:
    """Salted HMAC-SHA256 hash of a normalized Tax ID for duplicate detection."""
    import re
    normalized = re.sub(r"[\s\-]+", "", (tax_id or "").strip()).upper()
    return hmac.new(salt.encode("utf-8"), normalized.encode("utf-8"), hashlib.sha256).hexdigest()


def mask_tax_id(tax_id: str) -> str:
    """Returns last 4 chars of a normalized Tax ID, rest masked."""
    import re
    normalized = re.sub(r"[\s\-]+", "", (tax_id or "").strip()).upper()
    if len(normalized) <= 4:
        return "****"
    return "*" * (len(normalized) - 4) + normalized[-4:]
