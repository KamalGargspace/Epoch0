"""
Application configuration loaded from environment variables.
"""
from functools import lru_cache
from typing import List

try:
    from pydantic_settings import BaseSettings, SettingsConfigDict
    _HAS_PYDANTIC_SETTINGS = True
except ImportError:  # pragma: no cover - fallback when pydantic-settings is absent
    import os
    from pydantic import BaseModel

    _HAS_PYDANTIC_SETTINGS = False

    def SettingsConfigDict(**kwargs):  # type: ignore
        return kwargs

    class BaseSettings(BaseModel):  # type: ignore
        def __init__(self, **data):
            merged = {}
            for field_name in self.__class__.model_fields:
                if field_name in data:
                    merged[field_name] = data[field_name]
                elif field_name in os.environ:
                    merged[field_name] = os.environ[field_name]
            super().__init__(**merged)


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
    CONFIG_COLLECTION: str = "config"
    MOCK_EMPLOYERS_COLLECTION: str = "mockEmployers"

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

    # ── Track 2: Deterministic Rule Engine Settings ───────────────────────────
    TAX_ID_HMAC_SECRET: str = "loanflow-synthetic-tax-id-hmac-secret"
    MIN_APPLICANT_AGE: int = 18
    MIN_LOAN_AMOUNT: float = 1000.0
    MAX_LOAN_AMOUNT: float = 500000.0
    MIN_ANNUAL_INCOME: float = 0.0
    MATCH_THRESHOLD: float = 0.92
    MISMATCH_THRESHOLD: float = 0.75
    INCOME_TOLERANCE: float = 0.15
    EXTRACTION_CONFIDENCE_THRESHOLD: float = 0.60
    SALARY_MATH_TOLERANCE: float = 1.0
    BLACKLISTED_TAX_IDS: List[str] = [
        "000000000",
        "111111111",
        "999999999",
        "123456789",
        "SYNTH00000",
        "TEST00000",
        "DUMMY1234A",
    ]


@lru_cache
def get_settings() -> Settings:
    return Settings()
