"""
Authentication routes — Google OAuth login/signup.
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from backend.core.auth import create_access_token, get_current_user, verify_google_id_token
from backend.core.config import Settings, get_settings
from backend.db.mongo import get_db
from backend.models.schemas import AuthResponse, GoogleAuthRequest, UserOut, UserRole

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/google", response_model=AuthResponse)
async def google_login(
    body: GoogleAuthRequest,
    response: Response,
    settings: Settings = Depends(get_settings),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """
    Accepts a Google ID token from the frontend.
    Creates or updates the user record and sets an HTTP-only JWT cookie.
    """
    idinfo = verify_google_id_token(body.id_token, settings.GOOGLE_CLIENT_ID)

    google_sub = idinfo["sub"]
    email = idinfo.get("email", "")
    name = idinfo.get("name", "")
    picture = idinfo.get("picture", "")

    # Upsert user
    users_col = db[settings.USERS_COLLECTION]
    existing = await users_col.find_one({"google_sub": google_sub})

    if not existing:
        new_user = {
            "google_sub": google_sub,
            "email": email,
            "name": name,
            "picture": picture,
            "role": UserRole.applicant.value,  # default role
            "created_at": datetime.now(timezone.utc),
            "last_login": datetime.now(timezone.utc),
        }
        result = await users_col.insert_one(new_user)
        user_id = str(result.inserted_id)
        role = UserRole.applicant
    else:
        await users_col.update_one(
            {"google_sub": google_sub},
            {"$set": {"last_login": datetime.now(timezone.utc), "name": name, "picture": picture}},
        )
        user_id = str(existing["_id"])
        role = UserRole(existing.get("role", "applicant"))

    # Issue JWT
    token = create_access_token(
        {"sub": google_sub, "email": email, "role": role.value},
        settings,
    )

    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=not settings.DEBUG,   # HTTPS only in production
        samesite="lax",
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
    )

    return AuthResponse(
        user=UserOut(id=user_id, email=email, name=name, picture=picture, role=role),
        message="Logged in successfully.",
    )


@router.post("/logout")
async def logout(response: Response):
    """Clears the JWT cookie."""
    response.delete_cookie("access_token")
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserOut)
async def get_me(
    current_user: dict = Depends(get_current_user),
):
    return UserOut(
        id=str(current_user["_id"]),
        email=current_user["email"],
        name=current_user["name"],
        picture=current_user.get("picture"),
        role=UserRole(current_user["role"]),
    )
