"""
Application configuration loaded from environment variables.
"""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ── App ──────────────────────────────────────────────────────────────────
    APP_NAME: str = "LoanFlow API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    FRONTEND_ORIGIN: str = "http://localhost:5173"

    # ── MongoDB ───────────────────────────────────────────────────────────────
    MONGODB_URI: str
    DB_NAME: str = "loanflow"

    # Collection names
    USERS_COLLECTION: str = "users"
    PENDING_APPLICATIONS_COLLECTION: str = "pending_applications"
    APPROVED_APPLICATIONS_COLLECTION: str = "approved_applications"
    DOCUMENTS_META_COLLECTION: str = "documents_metadata"
    VERIFICATION_REPORTS_COLLECTION: str = "verification_reports"
    AUDIT_LOGS_COLLECTION: str = "audit_logs"

    # ── AWS ───────────────────────────────────────────────────────────────────
    AWS_ACCESS_KEY_ID: str
    AWS_SECRET_ACCESS_KEY: str
    AWS_REGION: str = "us-east-1"
    S3_BUCKET_NAME: str

    # ── AWS Bedrock ───────────────────────────────────────────────────────────
    BEDROCK_MODEL_ID: str = "anthropic.claude-3-5-sonnet-20241022-v2:0"
    BEDROCK_MAX_TOKENS: int = 4096
    BEDROCK_TEMPERATURE: float = 0.0

    # ── Google OAuth ──────────────────────────────────────────────────────────
    GOOGLE_CLIENT_ID: str

    # ── JWT ───────────────────────────────────────────────────────────────────
    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # ── Tavily ────────────────────────────────────────────────────────────────
    TAVILY_API_KEY: str

    # ── Rate Limiting ─────────────────────────────────────────────────────────
    RATE_LIMIT_PER_MINUTE: int = 60


@lru_cache
def get_settings() -> Settings:
    return Settings()
