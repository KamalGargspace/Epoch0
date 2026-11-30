from backend.engines.decision_engine import evaluate_decision
from backend.engines.external_evidence import (
    check_employer_directory,
    check_simulated_sanctions,
)
from backend.models.schemas import OnboardingOutcome


# ─────────────────────────── Stage 10: External Evidence ──────────────────────

def test_employer_directory_states():
    active = check_employer_directory("Northwind Logistics Ltd")
    assert active["employer_found"] is True
    assert active["employer_active"] is True
    assert active["status"] == "FOUND"

    inactive = check_employer_directory("Dormant Holdings LLC")
    assert inactive["employer_found"] is True
    assert inactive["employer_active"] is False
    assert inactive["employer_status"] == "INACTIVE"

    not_found = check_employer_directory("Unknown Phantom Corp")
    assert not_found["employer_found"] is False
    assert not_found["status"] == "NOT_FOUND"

    missing = check_employer_directory("  ")
    assert missing["status"] == "INCONCLUSIVE"
    assert "MISSING_EMPLOYER_NAME" in missing["reason_codes"]

    unavail = check_employer_directory("Northwind Logistics Ltd", service_available=False)
    assert unavail["status"] == "INCONCLUSIVE"
    assert unavail["service_unavailable"] is True


def test_simulated_sanctions_states():
    clear = check_simulated_sanctions("Ananya Verma")
    assert clear["status"] == "CLEAR"
    assert clear["sanctions_hit"] is False

    hit = check_simulated_sanctions("Viktor Krum", dob="1980-01-01")
    assert hit["status"] == "HIT"
    assert hit["sanctions_hit"] is True

    unavail = check_simulated_sanctions("Ananya Verma", service_available=False)
    assert unavail["status"] == "INCONCLUSIVE"
    assert unavail["service_unavailable"] is True


# ─────────────────────────── Stage 12: Decision Matrix ────────────────────────

def _clean_inputs():
    return {
        "eligibility_result": {"passed": True, "blocking": False, "reason_codes": ["ELIGIBILITY_PASSED"], "reasons": []},
        "tax_id_validation": {"valid": True, "is_blocking": False, "reason_codes": ["TAX_ID_VALID"]},
        "completeness_result": {"complete": True, "missing_docs": [], "reason_codes": ["ALL_MANDATORY_DOCS_PRESENT"]},
        "identity_result": {
            "name_checks": [
                {"pair": "Form vs photo_id", "band": "MATCH"},
                {"pair": "Form vs tax_id", "band": "MATCH"},
                {"pair": "Form vs bank_statement", "band": "MATCH"},
                {"pair": "Form vs salary_slip", "band": "MATCH"},
            ],
            "tax_id_check": {"status": "VERIFIED", "mismatch": False},
            "dob_check": {"status": "VERIFIED", "mismatch": False},
        },
        "financial_result": {
            "status": "VERIFIED",
            "discrepancy_pct": 0.0,
            "arithmetic_check": {"checked": True, "valid": True},
        },
        "duplicate_result": {"is_duplicate": False},
        "signals_result": {"has_salary_math_error": False, "has_pdf_anomaly": False},
        "external_result": {
            "employer_check": {"employer_found": True, "employer_active": True, "employer_status": "ACTIVE"},
            "sanctions_check": {"sanctions_hit": False, "service_unavailable": False},
        },
        "extractions": {
            "photo_id": {"confidence": 0.98},
            "tax_id": {"confidence": 0.98},
            "bank_statement": {"confidence": 0.97},
            "salary_slip": {"confidence": 0.97},
        },
        "injection_detected": False,
        "ai_unavailable": False,
    }


def test_decision_all_priorities_independently():
    # Priority 6: Clean
    d6 = evaluate_decision(**_clean_inputs())
    assert d6["outcome"] == OnboardingOutcome.ready_for_credit_review
    assert d6["priority_matched"] == 6

    # Priority 1: Under 18
    p1 = _clean_inputs()
    p1["eligibility_result"] = {"passed": False, "blocking": True, "reason_codes": ["UNDER_AGE"], "blocking_reasons": ["Under 18"]}
    assert evaluate_decision(**p1)["outcome"] == OnboardingOutcome.blocked_ineligible

    # Priority 1: Dummy Tax ID
    p1_tax = _clean_inputs()
    p1_tax["tax_id_validation"] = {"valid": False, "is_blocking": True, "reason_codes": ["TAX_ID_DUMMY"], "message": "Dummy Tax ID"}
    assert evaluate_decision(**p1_tax)["outcome"] == OnboardingOutcome.blocked_ineligible

    # Priority 2: Missing doc
    p2_doc = _clean_inputs()
    p2_doc["completeness_result"] = {"complete": False, "missing_docs": ["bank_statement"], "reason_codes": ["MISSING_BANK_STATEMENT"]}
    res2 = evaluate_decision(**p2_doc)
    assert res2["outcome"] == OnboardingOutcome.needs_action
    assert res2["priority_matched"] == 2

    # Priority 2: Insufficient extraction confidence
    p2_conf = _clean_inputs()
    p2_conf["extractions"]["photo_id"]["confidence"] = 0.40
    res2_conf = evaluate_decision(**p2_conf)
    assert res2_conf["outcome"] == OnboardingOutcome.needs_action
    assert res2_conf["priority_matched"] == 2

    # Priority 2: Form Tax ID != Doc Tax ID
    p2_tax_diff = _clean_inputs()
    p2_tax_diff["identity_result"]["tax_id_check"] = {"status": "CONTRADICTED", "mismatch": True}
    assert evaluate_decision(**p2_tax_diff)["priority_matched"] == 2

    # Priority 3: Name MISMATCH
    p3 = _clean_inputs()
    p3["identity_result"]["name_checks"][2]["band"] = "MISMATCH"
    res3 = evaluate_decision(**p3)
    assert res3["outcome"] == OnboardingOutcome.needs_action
    assert res3["priority_matched"] == 3

    # Priority 4: Income > 15% off
    p4 = _clean_inputs()
    p4["financial_result"]["status"] = "CONTRADICTED"
    p4["financial_result"]["discrepancy_pct"] = 40.0
    res4 = evaluate_decision(**p4)
    assert res4["outcome"] == OnboardingOutcome.needs_action
    assert res4["priority_matched"] == 4

    # Priority 5 triggers: AMBIGUOUS name, duplicate, salary math, employer not found, injection, sanctions hit, AI unavailable
    for mutator in [
        lambda d: d["identity_result"]["name_checks"][0].update({"band": "AMBIGUOUS"}),
        lambda d: d["duplicate_result"].update({"is_duplicate": True}),
        lambda d: d["financial_result"]["arithmetic_check"].update({"valid": False}),
        lambda d: d["external_result"]["employer_check"].update({"employer_found": False, "employer_active": False}),
        lambda d: d.update({"injection_detected": True}),
        lambda d: d["external_result"]["sanctions_check"].update({"sanctions_hit": True}),
        lambda d: d.update({"ai_unavailable": True}),
    ]:
        p5 = _clean_inputs()
        mutator(p5)
        res5 = evaluate_decision(**p5)
        assert res5["outcome"] == OnboardingOutcome.manual_review
        assert res5["priority_matched"] == 5


def test_decision_priority_conflicts_first_match_wins():
    # Under 18 + missing documents -> BLOCKED_INELIGIBLE (1 beats 2)
    c1 = _clean_inputs()
    c1["eligibility_result"] = {"passed": False, "blocking": True, "reason_codes": ["UNDER_AGE"], "blocking_reasons": ["Under 18"]}
    c1["completeness_result"] = {"complete": False, "missing_docs": ["bank_statement"], "reason_codes": ["MISSING_BANK_STATEMENT"]}
    assert evaluate_decision(**c1)["outcome"] == OnboardingOutcome.blocked_ineligible

    # Missing document + name mismatch -> NEEDS_ACTION Priority 2 beats 3
    c2 = _clean_inputs()
    c2["completeness_result"] = {"complete": False, "missing_docs": ["bank_statement"], "reason_codes": ["MISSING_BANK_STATEMENT"]}
    c2["identity_result"]["name_checks"][0]["band"] = "MISMATCH"
    r2 = evaluate_decision(**c2)
    assert r2["outcome"] == OnboardingOutcome.needs_action
    assert r2["priority_matched"] == 2

    # Name mismatch + income mismatch -> NEEDS_ACTION Priority 3 beats 4
    c3 = _clean_inputs()
    c3["identity_result"]["name_checks"][0]["band"] = "MISMATCH"
    c3["financial_result"]["status"] = "CONTRADICTED"
    r3 = evaluate_decision(**c3)
    assert r3["outcome"] == OnboardingOutcome.needs_action
    assert r3["priority_matched"] == 3

    # Missing document + ambiguous name -> NEEDS_ACTION Priority 2 beats 5
    c4 = _clean_inputs()
    c4["completeness_result"] = {"complete": False, "missing_docs": ["salary_slip"], "reason_codes": ["MISSING_SALARY_SLIP"]}
    c4["identity_result"]["name_checks"][0]["band"] = "AMBIGUOUS"
    r4 = evaluate_decision(**c4)
    assert r4["outcome"] == OnboardingOutcome.needs_action
    assert r4["priority_matched"] == 2

    # Ambiguous name + duplicate flag -> MANUAL_REVIEW (Priority 5)
    c5 = _clean_inputs()
    c5["identity_result"]["name_checks"][0]["band"] = "AMBIGUOUS"
    c5["duplicate_result"]["is_duplicate"] = True
    r5 = evaluate_decision(**c5)
    assert r5["outcome"] == OnboardingOutcome.manual_review
    assert r5["priority_matched"] == 5
