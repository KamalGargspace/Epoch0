"""
Stage 8: Deterministic Financial Consistency Engine.
Compares declared income against salary slip net income (with reporting-period
normalization), incorporates bank statement credits as supporting evidence, and
verifies salary slip arithmetic (Gross - Deductions = Net).
"""
from __future__ import annotations

import math
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence, Tuple

from backend.engines.config_utils import canonical_doc_type, extract_form_fields
from backend.models.schemas import RuleConfig

_MONTH_NAME_RE = re.compile(
    r"\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b",
    re.IGNORECASE,
)
_YYYY_MM_RE = re.compile(r"^\d{4}[-/]\d{1,2}$")
_MM_YYYY_RE = re.compile(r"^\d{1,2}[-/]\d{4}$")


def _safe_float(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, str):
        cleaned = value.strip().replace(",", "").replace("$", "").replace("£", "").replace("₹", "")
        if not cleaned:
            return None
        value = cleaned
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return num


def _infer_slip_period(slip: Dict[str, Any], default_period: str = "monthly") -> Tuple[Optional[str], Optional[float]]:
    """
    Determine the reporting period of a salary slip and its multiplier to convert to monthly.
    Returns (period_name, multiplier_to_monthly). Returns (None, None) if unrecognized/inconsistent.
    """
    explicit = slip.get("pay_frequency") or slip.get("income_period") or slip.get("period_type")
    raw_period = explicit if explicit is not None else slip.get("pay_period")

    if raw_period is None or (isinstance(raw_period, str) and not raw_period.strip()):
        if default_period == "annual":
            return "annual", 1.0 / 12.0
        return "monthly", 1.0

    p = str(raw_period).strip().lower()
    if p in {"monthly", "month", "per month", "pm"} or _MONTH_NAME_RE.search(p) or _YYYY_MM_RE.match(p) or _MM_YYYY_RE.match(p):
        return "monthly", 1.0
    if p in {"annual", "annually", "yearly", "year", "pa", "per annum"} or p.startswith("fy"):
        return "annual", 1.0 / 12.0
    if p in {"biweekly", "bi-weekly", "fortnightly"}:
        return "biweekly", 26.0 / 12.0
    if p in {"semimonthly", "semi-monthly"}:
        return "semimonthly", 2.0
    if p in {"weekly", "week"}:
        return "weekly", 52.0 / 12.0

    return None, None


def _statement_months(bank_ext: Dict[str, Any]) -> Optional[float]:
    start_s = bank_ext.get("statement_period_start")
    end_s = bank_ext.get("statement_period_end")
    if not start_s or not end_s:
        return None
    try:
        start_d = datetime.strptime(str(start_s).strip(), "%Y-%m-%d").date()
        end_d = datetime.strptime(str(end_s).strip(), "%Y-%m-%d").date()
    except ValueError:
        return None
    days = (end_d - start_d).days + 1
    if days <= 0:
        return None
    return max(1.0, round(days / 30.0))


def check_salary_slip_arithmetic(
    salary_slip: Optional[Dict[str, Any]],
    *,
    tolerance: float = 1.0,
    document_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Verify Gross Pay - Deductions = Net Pay on the salary slip.
    """
    if not isinstance(salary_slip, dict) or not salary_slip:
        return {
            "checked": False,
            "valid": None,
            "status": "INCONCLUSIVE",
            "reason_codes": ["SALARY_SLIP_MISSING"],
            "document_id": document_id,
        }

    gross = _safe_float(salary_slip.get("gross_salary") if "gross_salary" in salary_slip else salary_slip.get("grossPay"))
    deductions = _safe_float(
        salary_slip.get("total_deductions") if "total_deductions" in salary_slip else salary_slip.get("deductions")
    )
    net = _safe_float(salary_slip.get("net_salary") if "net_salary" in salary_slip else salary_slip.get("netPay"))

    if gross is None or deductions is None or net is None:
        return {
            "checked": False,
            "valid": None,
            "status": "INCONCLUSIVE",
            "reason_codes": ["SALARY_ARITHMETIC_FIELDS_MISSING"],
            "document_id": document_id,
        }

    expected_net = round(gross - deductions, 2)
    diff = abs(expected_net - net)
    valid = diff <= tolerance

    return {
        "checked": True,
        "valid": valid,
        "status": "VERIFIED" if valid else "CONTRADICTED",
        "gross_pay": gross,
        "deductions": deductions,
        "net_pay": net,
        "expected_net": expected_net,
        "difference": round(diff, 2),
        "tolerance": tolerance,
        "reason_codes": ["SALARY_ARITHMETIC_VALID"] if valid else ["SALARY_ARITHMETIC_MISMATCH"],
        "document_id": document_id,
    }


def evaluate_financial_consistency(
    form_or_app: Dict[str, Any],
    extractions: Dict[str, Dict[str, Any]],
    *,
    documents_meta: Optional[Sequence[Dict[str, Any]]] = None,
    config: Optional[RuleConfig] = None,
) -> Dict[str, Any]:
    """
    Stage 8: Deterministic Financial Consistency Engine.
    """
    cfg = config or RuleConfig()
    fields = extract_form_fields(form_or_app)

    doc_id_map: Dict[str, str] = {}
    for doc in documents_meta or []:
        dt = canonical_doc_type(doc.get("doc_type") or doc.get("docType"))
        if dt and dt not in doc_id_map:
            doc_id_map[dt] = str(doc.get("_id") or doc.get("document_id") or doc.get("id") or dt)

    norm_extractions: Dict[str, Dict[str, Any]] = {}
    for k, v in (extractions or {}).items():
        if isinstance(v, dict):
            norm_extractions[canonical_doc_type(k)] = v

    slip = norm_extractions.get("salary_slip", {})
    bank = norm_extractions.get("bank_statement", {})

    slip_doc_id = str(slip.get("document_id") or slip.get("documentId") or doc_id_map.get("salary_slip") or "salary_slip")
    bank_doc_id = str(bank.get("document_id") or bank.get("documentId") or doc_id_map.get("bank_statement") or "bank_statement")

    declared_raw = _safe_float(fields.get("declared_income"))
    form_period = fields.get("income_period", "annual")
    if form_period == "monthly" and declared_raw is not None:
        declared_monthly = declared_raw
        declared_annual = declared_raw * 12.0
    elif form_period == "annual" and declared_raw is not None:
        declared_annual = declared_raw
        declared_monthly = declared_raw / 12.0
    else:
        declared_monthly = None
        declared_annual = None

    slip_conf = _safe_float(slip.get("confidence") if "confidence" in slip else slip.get("confidenceScore"))
    raw_net = _safe_float(slip.get("net_salary") if "net_salary" in slip else slip.get("netPay"))

    # Bank credits supporting evidence
    raw_bank_credits = _safe_float(
        bank.get("salary_credits")
        if bank.get("salary_credits") is not None
        else (bank.get("total_credits") if bank.get("total_credits") is not None else bank.get("extractedIncome"))
    )
    bank_monthly: Optional[float] = None
    bank_annual: Optional[float] = None
    if raw_bank_credits is not None and raw_bank_credits > 0:
        months = _statement_months(bank)
        if months is not None:
            bank_monthly = raw_bank_credits / months
            bank_annual = bank_monthly * 12.0
        elif bank.get("income_period") == "annual":
            bank_annual = raw_bank_credits
            bank_monthly = raw_bank_credits / 12.0
        else:
            bank_monthly = raw_bank_credits
            bank_annual = raw_bank_credits * 12.0

    arithmetic = check_salary_slip_arithmetic(
        slip,
        tolerance=cfg.salary_math_tolerance,
        document_id=slip_doc_id,
    )

    source_doc_ids: List[str] = []
    if slip:
        source_doc_ids.append(slip_doc_id)
    if bank:
        source_doc_ids.append(bank_doc_id)

    base_result: Dict[str, Any] = {
        "declared_income": declared_raw,
        "declared_income_period": form_period,
        "declared_annual_income": round(declared_annual, 2) if declared_annual is not None else 0.0,
        "extracted_net_income": raw_net,
        "salary_slip_annual": None,
        "salary_slip_monthly": None,
        "bank_credits_annual": round(bank_annual, 2) if bank_annual is not None else None,
        "bank_credits_monthly": round(bank_monthly, 2) if bank_monthly is not None else None,
        "calculated_difference": None,
        "discrepancy_pct": None,
        "tolerance": cfg.income_tolerance,
        "tolerance_pct": round(cfg.income_tolerance * 100.0, 2),
        "status": "INCONCLUSIVE",
        "reason_codes": [],
        "source_document_ids": source_doc_ids,
        "arithmetic_check": arithmetic,
        "bank_supporting_status": "UNAVAILABLE" if bank_monthly is None else "AVAILABLE",
        "note": "",
    }

    if declared_monthly is None or declared_monthly <= 0:
        base_result["reason_codes"] = ["INVALID_DECLARED_INCOME"]
        base_result["note"] = "Declared income is missing or non-positive."
        return base_result

    if not slip:
        base_result["reason_codes"] = ["MISSING_SALARY_SLIP"]
        base_result["note"] = "Salary slip evidence is missing; financial check marked inconclusive."
        return base_result

    if slip_conf is not None and slip_conf < cfg.extraction_confidence_threshold:
        base_result["reason_codes"] = ["LOW_EXTRACTION_CONFIDENCE"]
        base_result["note"] = "Salary slip extraction confidence is below threshold; marked inconclusive."
        return base_result

    if raw_net is None:
        base_result["reason_codes"] = ["MISSING_SALARY_SLIP_INCOME"]
        base_result["note"] = "Net salary could not be extracted from salary slip."
        return base_result

    if raw_net <= 0:
        base_result["reason_codes"] = ["ZERO_OR_NEGATIVE_SALARY_SLIP_INCOME"]
        base_result["note"] = "Extracted salary slip net income is zero or negative; cannot compute ratio safely."
        return base_result

    slip_period, to_monthly_factor = _infer_slip_period(slip, default_period="monthly")
    if slip_period is None or to_monthly_factor is None:
        base_result["reason_codes"] = ["INCONSISTENT_INCOME_PERIOD"]
        base_result["note"] = "Salary slip reporting period is unsupported or inconsistent with declared income."
        return base_result

    slip_monthly = raw_net * to_monthly_factor
    slip_annual = slip_monthly * 12.0

    # Formula: abs(declaredIncome - salarySlipNetIncome) / salarySlipNetIncome
    difference_ratio = abs(declared_monthly - slip_monthly) / slip_monthly
    discrepancy_pct = round(difference_ratio * 100.0, 2)

    base_result["salary_slip_monthly"] = round(slip_monthly, 2)
    base_result["salary_slip_annual"] = round(slip_annual, 2)
    base_result["calculated_difference"] = round(difference_ratio, 4)
    base_result["discrepancy_pct"] = discrepancy_pct

    reason_codes: List[str] = []
    if difference_ratio <= cfg.income_tolerance + 1e-12:
        base_result["status"] = "VERIFIED"
        reason_codes.append("INCOME_WITHIN_TOLERANCE")
        base_result["note"] = (
            f"Declared income is within {discrepancy_pct:.1f}% of salary slip net pay "
            f"(tolerance {cfg.income_tolerance * 100:.0f}%)."
        )
    else:
        base_result["status"] = "CONTRADICTED"
        reason_codes.append("INCOME_MISMATCH")
        base_result["note"] = (
            f"Declared income differs by {discrepancy_pct:.1f}% from salary slip net pay "
            f"(exceeds {cfg.income_tolerance * 100:.0f}% tolerance)."
        )

    if bank_monthly is not None and slip_monthly > 0:
        bank_diff = abs(bank_monthly - slip_monthly) / slip_monthly
        if bank_diff <= cfg.income_tolerance + 1e-12:
            base_result["bank_supporting_status"] = "CONSISTENT"
            reason_codes.append("BANK_CREDITS_CONSISTENT")
        else:
            base_result["bank_supporting_status"] = "DIVERGENT"
            reason_codes.append("BANK_CREDITS_DIVERGENT")

    base_result["reason_codes"] = reason_codes
    return base_result
