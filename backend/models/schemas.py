"""
Pydantic models (request/response schemas) for LoanFlow.
"""
from __future__ import annotations

from datetime import date, datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

try:
    import email_validator as _email_validator  # noqa: F401
    from pydantic import EmailStr
except ImportError:  # pragma: no cover - fallback when email-validator is absent
    EmailStr = str  # type: ignore


# ═══════════════════════════════════════════════════════
#  Enums
# ═══════════════════════════════════════════════════════

class UserRole(str, Enum):
    applicant = "applicant"
    reviewer = "reviewer"
    admin = "admin"


class DocumentType(str, Enum):
    photo_id = "photo_id"
    tax_id = "tax_id"
    bank_statement = "bank_statement"
    salary_slip = "salary_slip"


class ApplicationStatus(str, Enum):
    draft = "draft"
    submitted = "submitted"
    under_review = "under_review"
    needs_action = "needs_action"
    approved = "approved"
    rejected = "rejected"
    blocked_ineligible = "blocked_ineligible"
    manual_review = "manual_review"
    ready_for_credit_review = "ready_for_credit_review"


class ClaimStatus(str, Enum):
    verified = "VERIFIED"
    contradicted = "CONTRADICTED"
    unverified = "UNVERIFIED"
    inconclusive = "INCONCLUSIVE"


class RiskSeverity(str, Enum):
    info = "info"
    low = "low"
    medium = "medium"
    high = "high"


class NameBand(str, Enum):
    match = "MATCH"
    ambiguous = "AMBIGUOUS"
    mismatch = "MISMATCH"
    inconclusive = "INCONCLUSIVE"


class NamePairType(str, Enum):
    form_vs_id = "FORM_VS_ID"
    form_vs_tax = "FORM_VS_TAX"
    form_vs_bank = "FORM_VS_BANK"
    form_vs_slip = "FORM_VS_SLIP"


class OnboardingOutcome(str, Enum):
    ready_for_credit_review = "READY_FOR_CREDIT_REVIEW"
    needs_action = "NEEDS_ACTION"
    manual_review = "MANUAL_REVIEW"
    blocked_ineligible = "BLOCKED_INELIGIBLE"


class RuleConfig(BaseModel):
    """Configurable business thresholds for Track 2 deterministic engines."""
    match_threshold: float = 0.92
    mismatch_threshold: float = 0.75
    income_tolerance: float = 0.15
    min_loan: float = 1000.0
    max_loan: float = 500000.0
    min_age: int = 18
    min_income: float = 0.0
    extraction_confidence_threshold: float = 0.60
    salary_math_tolerance: float = 1.0
    blacklisted_tax_ids: List[str] = Field(
        default_factory=lambda: [
            "000000000",
            "111111111",
            "999999999",
            "123456789",
            "SYNTH00000",
            "TEST00000",
            "DUMMY1234A",
        ]
    )


# ═══════════════════════════════════════════════════════
#  User
# ═══════════════════════════════════════════════════════

class UserOut(BaseModel):
    id: str
    email: EmailStr
    name: str
    picture: Optional[str] = None
    role: UserRole


# ═══════════════════════════════════════════════════════
#  Application Form
# ═══════════════════════════════════════════════════════

class ApplicationFormData(BaseModel):
    """Data submitted by the customer on the loan application form."""
    full_name: str = Field(..., min_length=2, max_length=120)
    date_of_birth: str = Field(..., description="YYYY-MM-DD")
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=20)
    address: str = Field(..., min_length=5, max_length=300)

    tax_id: str = Field(..., min_length=4, max_length=30, description="PAN / SSN / Tax ID number")
    employer_name: str = Field(..., min_length=2, max_length=120)
    declared_annual_income: float = Field(..., gt=0, description="Annual income in applicant's currency")

    loan_amount_requested: float = Field(..., gt=0)
    loan_purpose: str = Field(..., min_length=3, max_length=200)

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, v: str) -> str:
        try:
            dob = datetime.strptime(v, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValueError("Invalid date_of_birth format; expected YYYY-MM-DD.") from exc
        today = date.today()
        age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        if age < 18:
            raise ValueError("Applicant must be at least 18 years old.")
        return v


class ApplicationCreateResponse(BaseModel):
    application_id: str
    status: ApplicationStatus
    message: str


class ApplicationStatusResponse(BaseModel):
    application_id: str
    status: ApplicationStatus
    created_at: datetime
    submitted_at: Optional[datetime] = None
    documents_uploaded: List[str] = []
    outcome: Optional[str] = None
    message_for_applicant: Optional[str] = None


# ═══════════════════════════════════════════════════════
#  Document Upload
# ═══════════════════════════════════════════════════════

class DocumentUploadResponse(BaseModel):
    document_id: str
    doc_type: DocumentType
    s3_key: str
    file_size: int
    uploaded_at: str
    message: str


# ═══════════════════════════════════════════════════════
#  Verification / Claims / Report
# ═══════════════════════════════════════════════════════

class EvidenceItem(BaseModel):
    source: str                   # e.g. "salary_slip"
    document_id: str
    field: str                    # e.g. "employee_name"
    extracted_value: str
    confidence: float             # 0.0 – 1.0


class Claim(BaseModel):
    claim_type: str               # e.g. "FULL_NAME", "INCOME", "TAX_ID"
    claimed_value: str
    status: ClaimStatus
    evidence: List[EvidenceItem] = []
    rule_result: Optional[str] = None
    ai_note: Optional[str] = None


class RiskIndicator(BaseModel):
    indicator_type: str
    code: Optional[str] = None
    severity: RiskSeverity
    description: str
    source: Optional[str] = None
    source_doc_id: Optional[str] = None
    field: Optional[str] = None


class NameCheckResult(BaseModel):
    pair: str                     # e.g. "Form vs photo_id"
    pair_type: Optional[str] = None  # e.g. "FORM_VS_ID"
    doc_type: Optional[str] = None
    document_id: Optional[str] = None
    form_name: str
    document_name: str
    score: float
    band: NameBand
    severity: Optional[RiskSeverity] = None
    reason_codes: List[str] = []
    details: Optional[Dict[str, Any]] = None
    ai_recommendation: Optional[str] = None


class FinancialCheckResult(BaseModel):
    declared_annual_income: float
    declared_income: Optional[float] = None
    salary_slip_annual: Optional[float] = None
    extracted_net_income: Optional[float] = None
    bank_credits_annual: Optional[float] = None
    tolerance_pct: float = 15.0
    tolerance: float = 0.15
    calculated_difference: Optional[float] = None
    status: ClaimStatus
    discrepancy_pct: Optional[float] = None
    reason_codes: List[str] = []
    source_document_ids: List[str] = []
    note: str = ""


class PipelineStageResult(BaseModel):
    stage: int
    name: str
    status: str                   # "passed" | "failed" | "inconclusive" | "skipped"
    detail: Optional[str] = None
    data: Optional[Dict[str, Any]] = None


class VerificationReport(BaseModel):
    application_id: str
    generated_at: datetime
    outcome: OnboardingOutcome
    summary: str                  # Plain-language summary (AI generated)
    name_checks: List[NameCheckResult] = []
    financial_check: Optional[FinancialCheckResult] = None
    claims: List[Claim] = []
    risk_indicators: List[RiskIndicator] = []
    pipeline_stages: List[PipelineStageResult] = []
    email_draft: str = ""         # Editable email draft for reviewer


# ═══════════════════════════════════════════════════════
#  Admin / Reviewer
# ═══════════════════════════════════════════════════════

class ApplicationListItem(BaseModel):
    application_id: str
    applicant_name: str
    applicant_email: EmailStr
    loan_amount: float
    status: ApplicationStatus
    created_at: datetime
    submitted_at: Optional[datetime] = None
    has_report: bool = False


class ApplicationDetail(ApplicationListItem):
    form_data: Dict[str, Any]
    documents: List[Dict[str, Any]] = []
    report: Optional[VerificationReport] = None


class ReviewerDecision(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject|needs_action)$")
    reason: str = Field(..., min_length=10, max_length=1000)
    email_to_send: Optional[str] = None   # Final (edited) email draft


class SendEmailRequest(BaseModel):
    to_email: EmailStr
    subject: str
    body: str


# ═══════════════════════════════════════════════════════
#  Auth
# ═══════════════════════════════════════════════════════

class GoogleAuthRequest(BaseModel):
    id_token: str


class AuthResponse(BaseModel):
    user: UserOut
    message: str


# ═══════════════════════════════════════════════════════
#  SSE Event shapes (for documentation purposes)
# ═══════════════════════════════════════════════════════

class SSEStageEvent(BaseModel):
    event: str                    # "stage_start" | "stage_complete" | "stage_error" | "pipeline_done"
    stage: Optional[int] = None
    stage_name: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
