"""
Stage 12: Pure Deterministic Decision Engine.
Evaluates the 6-priority onboarding decision matrix from top to bottom.
First matching priority wins. Never auto-approves or auto-rejects loans.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence

from backend.models.schemas import OnboardingOutcome, RuleConfig

_PRIORITY_1_ELIGIBILITY_CODES = frozenset({
    "UNDER_AGE",
    "INVALID_DOB",
    "LOAN_BELOW_MIN",
    "LOAN_ABOVE_MAX",
    "INVALID_LOAN_AMOUNT",
    "INCOME_BELOW_MIN",
})

_PRIORITY_1_TAX_CODES = frozenset({
    "TAX_ID_DUMMY",
    "TAX_ID_BLACKLISTED",
})


def evaluate_decision(
    *,
    eligibility_result: Dict[str, Any],
    tax_id_validation: Dict[str, Any],
    completeness_result: Dict[str, Any],
    identity_result: Dict[str, Any],
    financial_result: Dict[str, Any],
    duplicate_result: Dict[str, Any],
    signals_result: Optional[Dict[str, Any]] = None,
    external_result: Optional[Dict[str, Any]] = None,
    extractions: Optional[Dict[str, Dict[str, Any]]] = None,
    injection_detected: bool = False,
    ai_unavailable: bool = False,
    config: Optional[RuleConfig] = None,
) -> Dict[str, Any]:
    """
    Stage 12: Apply the deterministic 6-priority decision matrix.
    Returns outcome, matched priority (1-6), reason_codes, action_items, and findings.
    """
    cfg = config or RuleConfig()
    elig_codes = set(eligibility_result.get("reason_codes", []))
    tax_codes = set(tax_id_validation.get("reason_codes", []))

    # ── Priority 1: BLOCKED_INELIGIBLE ────────────────────────────────────────
    # Under 18, dummy/blacklisted Tax ID, or loan amount outside configured limits
    p1_reasons: List[str] = []
    p1_codes: List[str] = []

    p1_elig_hits = [c for c in eligibility_result.get("reason_codes", []) if c in _PRIORITY_1_ELIGIBILITY_CODES]
    if p1_elig_hits or eligibility_result.get("blocking"):
        p1_codes.extend(p1_elig_hits or ["ELIGIBILITY_BLOCKED"])
        p1_reasons.extend(eligibility_result.get("blocking_reasons") or eligibility_result.get("reasons") or ["Application failed blocking eligibility criteria."])

    p1_tax_hits = [c for c in tax_id_validation.get("reason_codes", []) if c in _PRIORITY_1_TAX_CODES]
    if p1_tax_hits or tax_id_validation.get("is_blocking"):
        p1_codes.extend(p1_tax_hits or ["TAX_ID_BLOCKED"])
        p1_reasons.append(tax_id_validation.get("message") or "Tax ID is dummy or blacklisted.")

    if p1_codes:
        return {
            "outcome": OnboardingOutcome.blocked_ineligible,
            "priority_matched": 1,
            "reason_codes": list(dict.fromkeys(p1_codes)),
            "action_items": list(dict.fromkeys(p1_reasons)),
        }

    # ── Priority 2: NEEDS_ACTION (Missing doc, low confidence, Tax ID issues) ─
    p2_codes: List[str] = []
    p2_actions: List[str] = []

    missing_docs = list(completeness_result.get("missing_docs", []))
    if not completeness_result.get("complete", True) or missing_docs:
        p2_codes.extend(completeness_result.get("reason_codes", ["MISSING_MANDATORY_DOCUMENT"]))
        p2_actions.append(
            f"Please upload the missing mandatory document(s): {', '.join(missing_docs)}."
        )

    # Malformed / empty Tax ID or form eligibility fields needing applicant fix
    if not tax_id_validation.get("valid", True):
        p2_codes.extend(tax_id_validation.get("reason_codes", ["TAX_ID_MALFORMED"]))
        p2_actions.append(
            tax_id_validation.get("message")
            or "Your Tax ID format appears invalid. Please verify and re-submit."
        )

    non_blocking_elig = [
        c for c in eligibility_result.get("reason_codes", [])
        if c not in _PRIORITY_1_ELIGIBILITY_CODES and c != "ELIGIBILITY_PASSED"
    ]
    if non_blocking_elig:
        p2_codes.extend(non_blocking_elig)
        p2_actions.extend(eligibility_result.get("reasons", []))

    # Insufficient extraction confidence (excluding injection-quarantined docs so Priority 5 handles injection)
    low_conf_docs: List[str] = []
    for dt, ext in (extractions or {}).items():
        if not isinstance(ext, dict):
            continue
        if ext.get("injection_flagged") or ext.get("injectionDetected"):
            continue
        conf = ext.get("confidence") if "confidence" in ext else ext.get("confidenceScore")
        if conf is not None and float(conf) < cfg.extraction_confidence_threshold:
            low_conf_docs.append(dt)
    if low_conf_docs:
        p2_codes.append("INSUFFICIENT_EXTRACTION_CONFIDENCE")
        p2_actions.append(
            f"Document quality/extraction confidence was too low for: {', '.join(low_conf_docs)}. "
            "Please upload clearer copies."
        )

    # Form Tax ID differs from document Tax ID
    tax_check = identity_result.get("tax_id_check") or {}
    if tax_check.get("mismatch") or tax_check.get("status") == "CONTRADICTED":
        p2_codes.append("TAX_ID_DOCUMENT_MISMATCH")
        p2_actions.append(
            "The Tax ID on your application form differs from the Tax ID extracted from your supporting documents. "
            "Please upload a matching Tax ID document or correct your form."
        )

    if p2_codes:
        return {
            "outcome": OnboardingOutcome.needs_action,
            "priority_matched": 2,
            "reason_codes": list(dict.fromkeys(p2_codes)),
            "action_items": list(dict.fromkeys(p2_actions)),
        }

    # ── Priority 3: NEEDS_ACTION (Any name pair MISMATCH) ─────────────────────
    name_checks: Sequence[Dict[str, Any]] = identity_result.get("name_checks", [])
    mismatch_pairs = [nc for nc in name_checks if nc.get("band") == "MISMATCH"]
    if mismatch_pairs:
        actions = [
            f"Name on {mp.get('pair', mp.get('pair_type'))} ({mp.get('document_name')}) does not match "
            f"your application ({mp.get('form_name')}). Please provide clarification or supporting name-change proof."
            for mp in mismatch_pairs
        ]
        return {
            "outcome": OnboardingOutcome.needs_action,
            "priority_matched": 3,
            "reason_codes": ["NAME_MISMATCH"],
            "action_items": actions,
        }

    # ── Priority 4: NEEDS_ACTION (Income discrepancy > tolerance) ─────────────
    if financial_result.get("status") == "CONTRADICTED":
        pct = financial_result.get("discrepancy_pct")
        pct_str = f"{pct:.1f}%" if isinstance(pct, (int, float)) else "above tolerance"
        return {
            "outcome": OnboardingOutcome.needs_action,
            "priority_matched": 4,
            "reason_codes": ["INCOME_MISMATCH"],
            "action_items": [
                f"Your declared income differs from your salary slip by {pct_str} "
                f"(exceeds {cfg.income_tolerance * 100:.0f}% tolerance). "
                "Please upload a corrected salary slip or provide an explanation."
            ],
        }

    # ── Priority 5: MANUAL_REVIEW ─────────────────────────────────────────────
    p5_codes: List[str] = []
    p5_actions: List[str] = []

    ambiguous_pairs = [nc for nc in name_checks if nc.get("band") == "AMBIGUOUS"]
    if ambiguous_pairs:
        p5_codes.append("NAME_AMBIGUOUS")
        p5_actions.append("Ambiguous name variations detected — human reviewer confirmation required.")

    if duplicate_result.get("is_duplicate"):
        p5_codes.append("DUPLICATE_APPLICATION")
        p5_actions.append("Duplicate salted Tax ID detected — possible duplicate application.")

    arithmetic = financial_result.get("arithmetic_check") or {}
    if (arithmetic.get("checked") and arithmetic.get("valid") is False) or (
        (signals_result or {}).get("has_salary_math_error")
    ):
        p5_codes.append("SALARY_ARITHMETIC_MISMATCH")
        p5_actions.append("Salary slip arithmetic discrepancy (Gross - Deductions != Net) requires manual review.")

    emp = (external_result or {}).get("employer_check") or {}
    if not emp or not emp.get("employer_found") or not emp.get("employer_active"):
        if emp.get("employer_status") == "INACTIVE":
            p5_codes.append("EMPLOYER_INACTIVE")
            p5_actions.append("Employer is marked INACTIVE in synthetic directory — manual review required.")
        elif emp.get("service_unavailable"):
            p5_codes.append("EMPLOYER_DIRECTORY_UNAVAILABLE")
            p5_actions.append("Employer directory unavailable — manual review required.")
        else:
            p5_codes.append("EMPLOYER_NOT_FOUND")
            p5_actions.append("Employer could not be verified in synthetic directory — manual review required.")

    if injection_detected:
        p5_codes.append("PROMPT_INJECTION_DETECTED")
        p5_actions.append("Prompt-injection attempt detected in document text — quarantined for manual review.")

    sanctions = (external_result or {}).get("sanctions_check") or {}
    if sanctions.get("sanctions_hit"):
        p5_codes.append("SIMULATED_SANCTIONS_HIT")
        p5_actions.append("Simulated sanctions check returned a hit — manual review required.")
    elif sanctions.get("service_unavailable"):
        p5_codes.append("SANCTIONS_SERVICE_UNAVAILABLE")
        p5_actions.append("Simulated sanctions check unavailable — manual review required.")

    if ai_unavailable:
        p5_codes.append("AI_UNAVAILABLE")
        p5_actions.append("AI assistance was unavailable during processing — manual review required.")

    dob_check = identity_result.get("dob_check") or {}
    if dob_check.get("mismatch") or dob_check.get("status") == "CONTRADICTED":
        p5_codes.append("DOB_MISMATCH")
        p5_actions.append("Date of birth discrepancy across documents requires manual review.")

    if (signals_result or {}).get("has_pdf_anomaly"):
        p5_codes.append("PDF_METADATA_ANOMALY")
        p5_actions.append("PDF metadata anomaly detected — human review recommended.")

    # Any inconclusive required name pair or inconclusive financial check prevents auto-ready
    inconclusive_names = [nc for nc in name_checks if nc.get("band") == "INCONCLUSIVE"]
    if inconclusive_names and not injection_detected:
        p5_codes.append("INCONCLUSIVE_NAME_EVIDENCE")
        p5_actions.append("One or more name comparisons could not be completed conclusively — manual review required.")

    if financial_result.get("status") != "VERIFIED":
        p5_codes.append("INCONCLUSIVE_FINANCIAL_EVIDENCE")
        p5_actions.append("Financial consistency could not be fully verified — manual review required.")

    if p5_codes:
        return {
            "outcome": OnboardingOutcome.manual_review,
            "priority_matched": 5,
            "reason_codes": list(dict.fromkeys(p5_codes)),
            "action_items": list(dict.fromkeys(p5_actions)),
        }

    # ── Priority 6: READY_FOR_CREDIT_REVIEW ───────────────────────────────────
    all_names_match = len(name_checks) >= 4 and all(nc.get("band") == "MATCH" for nc in name_checks)
    if all_names_match:
        return {
            "outcome": OnboardingOutcome.ready_for_credit_review,
            "priority_matched": 6,
            "reason_codes": ["ALL_CHECKS_PASSED"],
            "action_items": ["All verification checks passed. Ready for credit review."],
        }

    # Defensive fallback (never auto-approve)
    return {
        "outcome": OnboardingOutcome.manual_review,
        "priority_matched": 5,
        "reason_codes": ["INCOMPLETE_VERIFICATION_EVIDENCE"],
        "action_items": ["Insufficient evidence to confirm all checks — routed to manual review."],
    }
