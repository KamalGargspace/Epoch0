"""
Shared configuration and contract-normalization helpers for Track 2 engines.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

from backend.models.schemas import RuleConfig

MANDATORY_DOC_TYPES = ("photo_id", "tax_id", "bank_statement", "salary_slip")

DOC_TYPE_ALIASES = {
    "photo_id": "photo_id",
    "photoid": "photo_id",
    "id": "photo_id",
    "tax_id": "tax_id",
    "taxid": "tax_id",
    "bank_statement": "bank_statement",
    "bankstatement": "bank_statement",
    "salary_slip": "salary_slip",
    "salaryslip": "salary_slip",
}

PAIR_TYPE_BY_DOC_TYPE = {
    "photo_id": "FORM_VS_ID",
    "tax_id": "FORM_VS_TAX",
    "bank_statement": "FORM_VS_BANK",
    "salary_slip": "FORM_VS_SLIP",
}


def canonical_doc_type(doc_type: Optional[str]) -> str:
    """Normalize document type keys across snake_case and UPPER_SNAKE_CASE."""
    if not doc_type:
        return ""
    cleaned = str(doc_type).strip().lower()
    return DOC_TYPE_ALIASES.get(cleaned, cleaned)


def build_rule_config(
    settings: Any = None,
    db_config: Optional[Dict[str, Any]] = None,
) -> RuleConfig:
    """Build a RuleConfig from Settings and/or MongoDB `config` collection record."""
    data: Dict[str, Any] = {}

    if settings is not None:
        mapping = {
            "MATCH_THRESHOLD": "match_threshold",
            "MISMATCH_THRESHOLD": "mismatch_threshold",
            "INCOME_TOLERANCE": "income_tolerance",
            "MIN_LOAN_AMOUNT": "min_loan",
            "MAX_LOAN_AMOUNT": "max_loan",
            "MIN_APPLICANT_AGE": "min_age",
            "MIN_ANNUAL_INCOME": "min_income",
            "EXTRACTION_CONFIDENCE_THRESHOLD": "extraction_confidence_threshold",
            "SALARY_MATH_TOLERANCE": "salary_math_tolerance",
            "BLACKLISTED_TAX_IDS": "blacklisted_tax_ids",
        }
        for attr, key in mapping.items():
            if hasattr(settings, attr):
                data[key] = getattr(settings, attr)

    if db_config:
        db_mapping = {
            "matchThreshold": "match_threshold",
            "match_threshold": "match_threshold",
            "mismatchThreshold": "mismatch_threshold",
            "mismatch_threshold": "mismatch_threshold",
            "incomeTolerance": "income_tolerance",
            "income_tolerance": "income_tolerance",
            "minLoan": "min_loan",
            "min_loan": "min_loan",
            "maxLoan": "max_loan",
            "max_loan": "max_loan",
            "minAge": "min_age",
            "min_age": "min_age",
            "minIncome": "min_income",
            "min_income": "min_income",
            "extractionConfidenceThreshold": "extraction_confidence_threshold",
            "extraction_confidence_threshold": "extraction_confidence_threshold",
            "salaryMathTolerance": "salary_math_tolerance",
            "salary_math_tolerance": "salary_math_tolerance",
            "blacklistedTaxIds": "blacklisted_tax_ids",
            "blacklisted_tax_ids": "blacklisted_tax_ids",
        }
        for src_key, dst_key in db_mapping.items():
            if src_key in db_config and db_config[src_key] is not None:
                data[dst_key] = db_config[src_key]

    return RuleConfig(**data)


def extract_form_fields(application_or_form: Dict[str, Any]) -> Dict[str, Any]:
    """
    Normalize form fields from either backend `form_data` (snake_case)
    or frontend/contract `applicantDetails` (camelCase).
    """
    if "form_data" in application_or_form and isinstance(application_or_form["form_data"], dict):
        src = application_or_form["form_data"]
    elif "applicantDetails" in application_or_form and isinstance(application_or_form["applicantDetails"], dict):
        src = application_or_form["applicantDetails"]
    else:
        src = application_or_form

    def _first(*keys: str, default: Any = None) -> Any:
        for k in keys:
            if k in src and src[k] is not None:
                return src[k]
        return default

    # Determine explicit income period if camelCase monthly vs snake_case annual is used
    income_period = _first("income_period", "incomePeriod")
    if income_period is None:
        if "declared_annual_income" in src:
            income_period = "annual"
        elif "declared_monthly_income" in src or "declaredIncome" in src:
            income_period = "monthly"
        else:
            income_period = "annual"

    declared_income = _first(
        "declared_annual_income",
        "declared_monthly_income",
        "declaredIncome",
        "declared_income",
    )

    return {
        "full_name": _first("full_name", "fullName"),
        "date_of_birth": _first("date_of_birth", "dob"),
        "email": _first("email"),
        "phone": _first("phone"),
        "address": _first("address"),
        "tax_id": _first("tax_id", "rawTaxId", "taxId"),
        "masked_tax_id": _first("masked_tax_id", "maskedTaxId"),
        "employer_name": _first("employer_name", "employerName"),
        "declared_income": declared_income,
        "income_period": str(income_period).lower(),
        "loan_amount": _first("loan_amount_requested", "loanAmount", "loan_amount"),
        "loan_purpose": _first("loan_purpose", "loanPurpose"),
    }
