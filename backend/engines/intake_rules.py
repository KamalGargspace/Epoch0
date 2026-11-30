"""
Stages 1-5: Deterministic intake, eligibility, Tax ID validation,
HMAC-SHA256 duplicate detection, and document completeness rules.
"""
from __future__ import annotations

import hashlib
import hmac
import math
import re
from datetime import date, datetime
from typing import Any, Dict, Iterable, List, Optional, Sequence

from backend.engines.config_utils import (
    MANDATORY_DOC_TYPES,
    canonical_doc_type,
    extract_form_fields,
)
from backend.models.schemas import RuleConfig

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_PHONE_ALLOWED_RE = re.compile(r"^[+\d][\d\s\-()]{6,19}$")
_TAX_ID_FORMAT_RE = re.compile(r"^(?=.*\d)[A-Z0-9]{5,20}$")
_DUMMY_PATTERNS = {
    "000000000",
    "123456789",
    "987654321",
    "012345678",
    "9876543210",
    "0123456789",
}
_VALID_SUBMISSION_STATUSES = {
    "submitted",
    "under_review",
    "needs_action",
    "pending",
    "manual_review",
    "ready_for_credit_review",
}


# ─────────────────────────── Stage 1: Submission Preconditions ──────────────

def validate_submission_preconditions(application: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Stage 1: Verify the application exists, contains form payload, and has an
    eligible submission status for running verification.
    """
    if not application or not isinstance(application, dict):
        return {
            "passed": False,
            "reason_codes": ["APPLICATION_NOT_FOUND"],
            "reasons": ["Application record is missing."],
            "application_id": None,
        }

    app_id = str(application.get("_id") or application.get("application_id") or application.get("id") or "")
    reason_codes: List[str] = []
    reasons: List[str] = []

    if not app_id:
        reason_codes.append("MISSING_APPLICATION_ID")
        reasons.append("Application identifier is missing.")

    has_form = isinstance(application.get("form_data"), dict) or isinstance(
        application.get("applicantDetails"), dict
    )
    if not has_form:
        reason_codes.append("MISSING_FORM_DATA")
        reasons.append("Application form payload is missing.")

    status_val = application.get("status")
    if status_val is not None:
        normalized_status = str(status_val).strip().lower()
        if normalized_status in {"approved", "rejected"}:
            reason_codes.append("APPLICATION_ALREADY_FINALIZED")
            reasons.append(f"Application is already in finalized status '{status_val}'.")
        elif normalized_status not in _VALID_SUBMISSION_STATUSES:
            reason_codes.append("INVALID_SUBMISSION_STATUS")
            reasons.append(f"Application status '{status_val}' is not eligible for verification.")

    return {
        "passed": len(reason_codes) == 0,
        "reason_codes": reason_codes if reason_codes else ["PRECONDITIONS_MET"],
        "reasons": reasons,
        "application_id": app_id or None,
    }


# ─────────────────────────── Stage 2: Eligibility Validation ────────────────

def calculate_age(dob_str: Optional[str], as_of_date: Optional[date] = None) -> Optional[int]:
    """Return exact calendar age in years for YYYY-MM-DD, or None if invalid."""
    if not dob_str or not isinstance(dob_str, str):
        return None
    try:
        dob = datetime.strptime(dob_str.strip(), "%Y-%m-%d").date()
    except ValueError:
        return None

    ref = as_of_date or date.today()
    if dob > ref:
        return -1
    return ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))


def _to_finite_float(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return num


def validate_eligibility(
    form_or_app: Dict[str, Any],
    config: Optional[RuleConfig] = None,
    *,
    as_of_date: Optional[date] = None,
    require_email: bool = False,
) -> Dict[str, Any]:
    """
    Stage 2: Deterministic eligibility validation using RuleConfig.
    Validates required fields, age >= min_age, email/phone format, loan limits, and income.
    """
    cfg = config or RuleConfig()
    fields = extract_form_fields(form_or_app)

    reason_codes: List[str] = []
    reasons: List[str] = []
    blocking_reasons: List[str] = []

    required_keys = [
        ("full_name", "Full name"),
        ("date_of_birth", "Date of birth"),
        ("phone", "Phone number"),
        ("employer_name", "Employer name"),
        ("declared_income", "Declared income"),
        ("loan_amount", "Loan amount"),
    ]
    if require_email:
        required_keys.append(("email", "Email"))

    for key, label in required_keys:
        val = fields.get(key)
        if val is None or (isinstance(val, str) and not val.strip()):
            reason_codes.append("MISSING_REQUIRED_FIELD")
            reasons.append(f"Missing required field: {label}.")

    # Note: Tax ID presence check (never exposing raw value)
    raw_tax = fields.get("tax_id")
    if raw_tax is None or (isinstance(raw_tax, str) and not raw_tax.strip()):
        reason_codes.append("MISSING_REQUIRED_FIELD")
        reasons.append("Missing required field: Tax ID.")

    # Age validation
    age: Optional[int] = None
    dob_raw = fields.get("date_of_birth")
    if dob_raw is not None and str(dob_raw).strip():
        age = calculate_age(str(dob_raw), as_of_date=as_of_date)
        if age is None or age < 0:
            reason_codes.append("INVALID_DOB")
            msg = "Invalid date of birth format; expected YYYY-MM-DD."
            reasons.append(msg)
            blocking_reasons.append(msg)
        elif age < cfg.min_age:
            reason_codes.append("UNDER_AGE")
            msg = f"Applicant is {age} years old — must be at least {cfg.min_age}."
            reasons.append(msg)
            blocking_reasons.append(msg)

    # Email validation (when present or required)
    email_val = fields.get("email")
    if email_val is not None and str(email_val).strip():
        if not _EMAIL_RE.match(str(email_val).strip()):
            reason_codes.append("INVALID_EMAIL")
            reasons.append("Invalid email format.")

    # Phone validation
    phone_val = fields.get("phone")
    if phone_val is not None and str(phone_val).strip():
        phone_str = str(phone_val).strip()
        digits = re.sub(r"\D", "", phone_str)
        if not _PHONE_ALLOWED_RE.match(phone_str) or len(digits) < 7:
            reason_codes.append("INVALID_PHONE")
            reasons.append("Invalid phone number format.")

    # Loan amount limits
    loan_val = fields.get("loan_amount")
    if loan_val is not None and str(loan_val).strip() != "":
        loan_num = _to_finite_float(loan_val)
        if loan_num is None or loan_num <= 0:
            reason_codes.append("INVALID_LOAN_AMOUNT")
            msg = "Loan amount must be a positive number."
            reasons.append(msg)
            blocking_reasons.append(msg)
        elif loan_num < cfg.min_loan:
            reason_codes.append("LOAN_BELOW_MIN")
            msg = f"Loan amount {loan_num:,.2f} is below configured minimum ({cfg.min_loan:,.2f})."
            reasons.append(msg)
            blocking_reasons.append(msg)
        elif loan_num > cfg.max_loan:
            reason_codes.append("LOAN_ABOVE_MAX")
            msg = f"Loan amount {loan_num:,.2f} exceeds configured maximum ({cfg.max_loan:,.2f})."
            reasons.append(msg)
            blocking_reasons.append(msg)

    # Income validation
    income_val = fields.get("declared_income")
    if income_val is not None and str(income_val).strip() != "":
        income_num = _to_finite_float(income_val)
        if income_num is None or income_num <= 0:
            reason_codes.append("INVALID_INCOME")
            reasons.append("Declared income must be a positive number.")
        elif cfg.min_income > 0 and income_num < cfg.min_income:
            reason_codes.append("INCOME_BELOW_MIN")
            msg = f"Declared income is below policy minimum ({cfg.min_income:,.2f})."
            reasons.append(msg)
            blocking_reasons.append(msg)

    deduped_codes = list(dict.fromkeys(reason_codes))
    passed = len(deduped_codes) == 0

    return {
        "passed": passed,
        "blocking": len(blocking_reasons) > 0,
        "reason_codes": deduped_codes if deduped_codes else ["ELIGIBILITY_PASSED"],
        "reasons": reasons,
        "blocking_reasons": blocking_reasons,
        "age": age,
        "details": {
            "min_age": cfg.min_age,
            "min_loan": cfg.min_loan,
            "max_loan": cfg.max_loan,
            "min_income": cfg.min_income,
        },
    }


# ─────────────────────────── Stage 3: Tax ID Validation ─────────────────────

def normalize_tax_id(tax_id: Optional[str]) -> str:
    """Normalize a synthetic Tax ID by removing spaces/hyphens and uppercasing."""
    if not tax_id or not isinstance(tax_id, str):
        return ""
    return re.sub(r"[\s\-]+", "", tax_id.strip()).upper()


def mask_tax_id(tax_id: Optional[str]) -> str:
    """Mask all but the last 4 characters of a normalized Tax ID."""
    cleaned = normalize_tax_id(tax_id)
    if not cleaned:
        return "****"
    if len(cleaned) <= 4:
        return "*" * len(cleaned)
    return "*" * (len(cleaned) - 4) + cleaned[-4:]


def validate_tax_id(
    tax_id: Optional[str],
    config: Optional[RuleConfig] = None,
) -> Dict[str, Any]:
    """
    Stage 3: Deterministic synthetic Tax ID validation.
    Distinguishes MALFORMED from DUMMY/BLACKLISTED without ever returning raw Tax ID.
    """
    cfg = config or RuleConfig()
    normalized = normalize_tax_id(tax_id)
    masked = mask_tax_id(normalized)

    if not normalized:
        return {
            "valid": False,
            "category": "MALFORMED",
            "is_blocking": False,
            "masked_tax_id": masked,
            "reason_codes": ["TAX_ID_EMPTY"],
            "message": "Tax ID is missing or empty.",
        }

    blacklist_normalized = {normalize_tax_id(x) for x in cfg.blacklisted_tax_ids if normalize_tax_id(x)}

    # Check explicit dummy patterns (all zeros, repeated single char, known dummy sequences)
    if (
        re.fullmatch(r"0+", normalized)
        or len(set(normalized)) == 1
        or normalized in _DUMMY_PATTERNS
    ):
        return {
            "valid": False,
            "category": "DUMMY",
            "is_blocking": True,
            "masked_tax_id": masked,
            "reason_codes": ["TAX_ID_DUMMY"],
            "message": f"Tax ID ({masked}) uses a dummy or repetitive pattern.",
        }

    if normalized in blacklist_normalized:
        return {
            "valid": False,
            "category": "BLACKLISTED",
            "is_blocking": True,
            "masked_tax_id": masked,
            "reason_codes": ["TAX_ID_BLACKLISTED"],
            "message": f"Tax ID ({masked}) is on the configured synthetic blacklist.",
        }

    if not _TAX_ID_FORMAT_RE.match(normalized):
        return {
            "valid": False,
            "category": "MALFORMED",
            "is_blocking": False,
            "masked_tax_id": masked,
            "reason_codes": ["TAX_ID_MALFORMED"],
            "message": f"Tax ID ({masked}) does not match valid synthetic format (5-20 alphanumeric chars with digits).",
        }

    return {
        "valid": True,
        "category": "VALID",
        "is_blocking": False,
        "masked_tax_id": masked,
        "reason_codes": ["TAX_ID_VALID"],
        "message": f"Tax ID ({masked}) passed synthetic format validation.",
    }


# ─────────────────────────── Stage 4: Duplicate Detection ───────────────────

def compute_tax_id_hmac(tax_id: Optional[str], secret: str) -> Optional[str]:
    """Compute HMAC-SHA256(secret, normalizedTaxId) without logging raw values."""
    normalized = normalize_tax_id(tax_id)
    if not normalized or not secret:
        return None
    return hmac.new(
        secret.encode("utf-8"),
        normalized.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def detect_duplicate_application(
    tax_id: Optional[str],
    existing_records: Iterable[Any],
    *,
    secret: str,
    current_application_id: Optional[str] = None,
    tax_id_valid: bool = True,
) -> Dict[str, Any]:
    """
    Stage 4: Detect duplicate applications using salted HMAC-SHA256 hashes.
    `existing_records` may be hash strings or application dicts with `tax_id_hash`.
    """
    masked = mask_tax_id(tax_id)
    if not tax_id_valid or not normalize_tax_id(tax_id):
        return {
            "is_duplicate": False,
            "status": "INCONCLUSIVE",
            "tax_id_hash": None,
            "matched_application_ids": [],
            "masked_tax_id": masked,
            "reason_codes": ["TAX_ID_UNAVAILABLE_FOR_DUPLICATE_CHECK"],
        }

    computed_hash = compute_tax_id_hmac(tax_id, secret)
    if not computed_hash:
        return {
            "is_duplicate": False,
            "status": "INCONCLUSIVE",
            "tax_id_hash": None,
            "matched_application_ids": [],
            "masked_tax_id": masked,
            "reason_codes": ["TAX_ID_UNAVAILABLE_FOR_DUPLICATE_CHECK"],
        }

    matched_ids: List[str] = []
    duplicate_found = False
    curr_id_str = str(current_application_id) if current_application_id is not None else None

    for record in existing_records or []:
        if isinstance(record, str):
            if hmac.compare_digest(record, computed_hash):
                duplicate_found = True
        elif isinstance(record, dict):
            rec_id = str(
                record.get("_id")
                or record.get("application_id")
                or record.get("id")
                or ""
            )
            if curr_id_str and rec_id and rec_id == curr_id_str:
                continue
            rec_hash = record.get("tax_id_hash") or record.get("taxIdHash")
            if isinstance(rec_hash, str) and rec_hash and hmac.compare_digest(rec_hash, computed_hash):
                duplicate_found = True
                if rec_id:
                    matched_ids.append(rec_id)

    return {
        "is_duplicate": duplicate_found,
        "status": "DUPLICATE_FOUND" if duplicate_found else "UNIQUE",
        "tax_id_hash": computed_hash,
        "matched_application_ids": matched_ids,
        "masked_tax_id": masked,
        "reason_codes": ["DUPLICATE_TAX_ID"] if duplicate_found else ["NO_DUPLICATE_FOUND"],
    }


# ─────────────────────────── Stage 5: Document Completeness ─────────────────

def check_document_completeness(
    documents_meta: Sequence[Dict[str, Any]],
    required_docs: Sequence[str] = MANDATORY_DOC_TYPES,
) -> Dict[str, Any]:
    """
    Stage 5: Verify presence of all four mandatory documents.
    Missing documents are represented as INCONCLUSIVE (never fraud).
    """
    present_by_type: Dict[str, List[str]] = {}
    for doc in documents_meta or []:
        doc_type = canonical_doc_type(doc.get("doc_type") or doc.get("docType"))
        if not doc_type:
            continue
        doc_id = str(doc.get("_id") or doc.get("document_id") or doc.get("id") or doc_type)
        present_by_type.setdefault(doc_type, []).append(doc_id)

    missing_docs: List[str] = []
    present_docs: List[str] = []
    reason_codes: List[str] = []

    for req in required_docs:
        canon_req = canonical_doc_type(req)
        if canon_req in present_by_type:
            present_docs.append(canon_req)
        else:
            missing_docs.append(canon_req)
            reason_codes.append(f"MISSING_{canon_req.upper()}")

    complete = len(missing_docs) == 0
    return {
        "complete": complete,
        "status": "VERIFIED" if complete else "INCONCLUSIVE",
        "missing_docs": missing_docs,
        "present_docs": present_docs,
        "reason_codes": reason_codes if reason_codes else ["ALL_MANDATORY_DOCS_PRESENT"],
        "document_ids_by_type": present_by_type,
    }
