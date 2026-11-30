from datetime import date

from backend.engines.intake_rules import (
    calculate_age,
    check_document_completeness,
    compute_tax_id_hmac,
    detect_duplicate_application,
    mask_tax_id,
    normalize_tax_id,
    validate_eligibility,
    validate_submission_preconditions,
    validate_tax_id,
)
from backend.models.schemas import RuleConfig


def _base_form(**overrides):
    data = {
        "full_name": "Ananya Verma",
        "date_of_birth": "1994-05-14",
        "email": "ananya@northwind.demo",
        "phone": "+1-555-0101",
        "address": "123 Northwind Way",
        "tax_id": "SYNTH9012A",
        "employer_name": "Northwind Logistics Ltd",
        "declared_annual_income": 62400,
        "loan_amount_requested": 15000,
        "loan_purpose": "Home workspace setup",
    }
    data.update(overrides)
    return data


# ─────────────────────────── Stage 1: Preconditions ───────────────────────────

def test_stage1_preconditions_valid_and_invalid():
    ok = validate_submission_preconditions({"_id": "app-1", "form_data": _base_form(), "status": "submitted"})
    assert ok["passed"] is True

    missing = validate_submission_preconditions(None)
    assert missing["passed"] is False
    assert "APPLICATION_NOT_FOUND" in missing["reason_codes"]

    finalized = validate_submission_preconditions({"_id": "app-1", "form_data": _base_form(), "status": "approved"})
    assert finalized["passed"] is False
    assert "APPLICATION_ALREADY_FINALIZED" in finalized["reason_codes"]


# ─────────────────────────── Stage 2: Eligibility ─────────────────────────────

def test_eligibility_age_boundaries():
    ref = date(2026, 11, 30)
    # Exactly 18 today
    res_exact_18 = validate_eligibility(_base_form(date_of_birth="2008-11-30"), as_of_date=ref)
    assert res_exact_18["passed"] is True
    assert res_exact_18["age"] == 18

    # 17 years, 364 days (turns 18 tomorrow)
    res_under_18 = validate_eligibility(_base_form(date_of_birth="2008-12-01"), as_of_date=ref)
    assert res_under_18["passed"] is False
    assert res_under_18["blocking"] is True
    assert "UNDER_AGE" in res_under_18["reason_codes"]

    # Above 18
    res_above = validate_eligibility(_base_form(date_of_birth="1990-01-01"), as_of_date=ref)
    assert res_above["passed"] is True
    assert res_above["age"] == 36
    assert calculate_age("invalid-date") is None


def test_eligibility_missing_fields_and_formats():
    res = validate_eligibility({"full_name": " ", "date_of_birth": "1990-01-01", "email": "bad-email", "phone": "12"})
    assert res["passed"] is False
    assert "MISSING_REQUIRED_FIELD" in res["reason_codes"]
    assert "INVALID_EMAIL" in res["reason_codes"]
    assert "INVALID_PHONE" in res["reason_codes"]


def test_eligibility_loan_limits_configurable():
    cfg = RuleConfig(min_loan=1000.0, max_loan=100000.0)

    below = validate_eligibility(_base_form(loan_amount_requested=999.99), config=cfg)
    assert below["passed"] is False
    assert below["blocking"] is True
    assert "LOAN_BELOW_MIN" in below["reason_codes"]

    above = validate_eligibility(_base_form(loan_amount_requested=100001.0), config=cfg)
    assert above["passed"] is False
    assert above["blocking"] is True
    assert "LOAN_ABOVE_MAX" in above["reason_codes"]

    valid_min = validate_eligibility(_base_form(loan_amount_requested=1000.0), config=cfg)
    valid_max = validate_eligibility(_base_form(loan_amount_requested=100000.0), config=cfg)
    assert valid_min["passed"] is True
    assert valid_max["passed"] is True


# ─────────────────────────── Stage 3: Tax ID ──────────────────────────────────

def test_tax_id_validation_and_normalization():
    valid_pan = validate_tax_id(" synth-9012 a ")
    assert valid_pan["valid"] is True
    assert valid_pan["category"] == "VALID"
    assert valid_pan["masked_tax_id"] == "******012A"
    assert "SYNTH9012A" not in valid_pan["message"]

    valid_ssn_like = validate_tax_id("123-45-6780")
    assert valid_ssn_like["valid"] is True

    malformed = validate_tax_id("INVALID")
    assert malformed["valid"] is False
    assert malformed["category"] == "MALFORMED"
    assert malformed["is_blocking"] is False
    assert "INVALID" not in malformed["message"]

    empty = validate_tax_id("   ")
    assert empty["valid"] is False
    assert empty["category"] == "MALFORMED"
    assert "TAX_ID_EMPTY" in empty["reason_codes"]

    dummy = validate_tax_id("000-00-0000")
    assert dummy["valid"] is False
    assert dummy["category"] == "DUMMY"
    assert dummy["is_blocking"] is True
    assert "TAX_ID_DUMMY" in dummy["reason_codes"]

    cfg = RuleConfig(blacklisted_tax_ids=["BLCK9999Z"])
    blacklisted = validate_tax_id("blck-9999-z", config=cfg)
    assert blacklisted["valid"] is False
    assert blacklisted["category"] == "BLACKLISTED"
    assert blacklisted["is_blocking"] is True
    assert "TAX_ID_BLACKLISTED" in blacklisted["reason_codes"]
    assert "BLCK9999Z" not in blacklisted["message"]


# ─────────────────────────── Stage 4: Duplicate Detection ─────────────────────

def test_duplicate_detection_hmac_and_exclusion():
    secret = "super-secret-key"
    h1 = compute_tax_id_hmac("synth-9012-a", secret)
    h2 = compute_tax_id_hmac("SYNTH9012A", secret)
    assert h1 == h2
    assert h1 is not None and "SYNTH9012A" not in h1

    # New Tax ID -> no duplicate
    res_new = detect_duplicate_application("SYNTH8888B", [h1], secret=secret)
    assert res_new["is_duplicate"] is False

    # Existing Tax ID with different formatting -> duplicate
    res_dup = detect_duplicate_application(" synth 9012 a ", [h1], secret=secret)
    assert res_dup["is_duplicate"] is True
    assert "DUPLICATE_TAX_ID" in res_dup["reason_codes"]

    # Current application excluded when dict records are provided
    records = [
        {"_id": "app-current", "tax_id_hash": h1},
        {"_id": "app-other", "tax_id_hash": compute_tax_id_hmac("SYNTH7777C", secret)},
    ]
    res_self = detect_duplicate_application(
        "SYNTH9012A", records, secret=secret, current_application_id="app-current"
    )
    assert res_self["is_duplicate"] is False

    res_other = detect_duplicate_application(
        "SYNTH9012A", records, secret=secret, current_application_id="app-other"
    )
    assert res_other["is_duplicate"] is True
    assert res_other["matched_application_ids"] == ["app-current"]

    # Missing Tax ID safely returns INCONCLUSIVE
    res_missing = detect_duplicate_application("", [h1], secret=secret)
    assert res_missing["is_duplicate"] is False
    assert res_missing["status"] == "INCONCLUSIVE"
    assert mask_tax_id(normalize_tax_id("")) == "****"


# ─────────────────────────── Stage 5: Document Completeness ───────────────────

def test_document_completeness_all_and_missing():
    all_docs = [
        {"_id": "d1", "doc_type": "photo_id"},
        {"_id": "d2", "doc_type": "TAX_ID"},
        {"_id": "d3", "doc_type": "bank_statement"},
        {"_id": "d4", "doc_type": "SALARY_SLIP"},
    ]
    res_ok = check_document_completeness(all_docs)
    assert res_ok["complete"] is True
    assert res_ok["status"] == "VERIFIED"
    assert res_ok["missing_docs"] == []

    for missing_type in ("photo_id", "tax_id", "bank_statement", "salary_slip"):
        subset = [d for d in all_docs if d["doc_type"].lower() != missing_type]
        res = check_document_completeness(subset)
        assert res["complete"] is False
        assert res["status"] == "INCONCLUSIVE"
        assert res["missing_docs"] == [missing_type]
        assert f"MISSING_{missing_type.upper()}" in res["reason_codes"]

    res_multi = check_document_completeness([{"_id": "d1", "doc_type": "photo_id"}])
    assert res_multi["complete"] is False
    assert res_multi["status"] == "INCONCLUSIVE"
    assert set(res_multi["missing_docs"]) == {"tax_id", "bank_statement", "salary_slip"}
