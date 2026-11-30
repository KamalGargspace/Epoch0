import math

from backend.engines.document_signals import evaluate_document_signals
from backend.engines.financial_consistency import (
    check_salary_slip_arithmetic,
    evaluate_financial_consistency,
)


def test_financial_income_tolerance_boundaries():
    # Exact match (monthly form + monthly slip)
    res_exact = evaluate_financial_consistency(
        {"declaredIncome": 5000},
        {"salary_slip": {"netPay": 5000, "grossPay": 6000, "deductions": 1000, "confidence": 0.97}},
    )
    assert res_exact["status"] == "VERIFIED"
    assert res_exact["discrepancy_pct"] == 0.0

    # Below 15% (10%)
    res_below = evaluate_financial_consistency(
        {"declaredIncome": 5500},
        {"salary_slip": {"netPay": 5000, "confidence": 0.97}},
    )
    assert res_below["status"] == "VERIFIED"
    assert res_below["discrepancy_pct"] == 10.0

    # Exactly 15% -> VERIFIED (<= 15%)
    res_at_15 = evaluate_financial_consistency(
        {"declaredIncome": 5750},
        {"salary_slip": {"netPay": 5000, "confidence": 0.97}},
    )
    assert res_at_15["status"] == "VERIFIED"
    assert res_at_15["discrepancy_pct"] == 15.0

    # Above 15% (16%) -> CONTRADICTED
    res_above = evaluate_financial_consistency(
        {"declaredIncome": 5800},
        {"salary_slip": {"netPay": 5000, "confidence": 0.97}},
    )
    assert res_above["status"] == "CONTRADICTED"
    assert "INCOME_MISMATCH" in res_above["reason_codes"]


def test_financial_annual_vs_monthly_and_inconsistent_periods():
    # Annual declared income (60,000) vs monthly salary slip (5,000) -> 0% difference
    res_annual = evaluate_financial_consistency(
        {"declared_annual_income": 60000},
        {"salary_slip": {"net_salary": 5000, "pay_period": "March 2026", "confidence": 0.96}},
    )
    assert res_annual["status"] == "VERIFIED"
    assert res_annual["salary_slip_annual"] == 60000.0

    # Unrecognized/inconsistent period -> INCONCLUSIVE
    res_bad_period = evaluate_financial_consistency(
        {"declared_annual_income": 60000},
        {"salary_slip": {"net_salary": 5000, "pay_period": "quarterly-bonus", "confidence": 0.96}},
    )
    assert res_bad_period["status"] == "INCONCLUSIVE"
    assert "INCONSISTENT_INCOME_PERIOD" in res_bad_period["reason_codes"]


def test_financial_edge_cases_zero_missing_nan():
    # Zero salary slip value -> INCONCLUSIVE (never ZeroDivisionError)
    res_zero = evaluate_financial_consistency(
        {"declaredIncome": 5000},
        {"salary_slip": {"netPay": 0, "confidence": 0.95}},
    )
    assert res_zero["status"] == "INCONCLUSIVE"
    assert "ZERO_OR_NEGATIVE_SALARY_SLIP_INCOME" in res_zero["reason_codes"]

    # Missing salary slip income -> INCONCLUSIVE
    res_missing = evaluate_financial_consistency(
        {"declaredIncome": 5000},
        {"salary_slip": {"employer_name": "Northwind", "confidence": 0.95}},
    )
    assert res_missing["status"] == "INCONCLUSIVE"
    assert "MISSING_SALARY_SLIP_INCOME" in res_missing["reason_codes"]

    # NaN / invalid numeric values -> INCONCLUSIVE
    res_nan = evaluate_financial_consistency(
        {"declaredIncome": 5000},
        {"salary_slip": {"netPay": float("nan"), "confidence": 0.95}},
    )
    assert res_nan["status"] == "INCONCLUSIVE"

    res_str = evaluate_financial_consistency(
        {"declaredIncome": 5000},
        {"salary_slip": {"netPay": "not-a-number", "confidence": 0.95}},
    )
    assert res_str["status"] == "INCONCLUSIVE"
    assert math.isfinite(res_str["declared_annual_income"])


def test_salary_slip_arithmetic_pass_and_fail():
    ok = check_salary_slip_arithmetic({"gross_salary": 6200, "total_deductions": 1000, "net_salary": 5200})
    assert ok["checked"] is True
    assert ok["valid"] is True

    bad = check_salary_slip_arithmetic({"gross_salary": 6200, "total_deductions": 1000, "net_salary": 5500})
    assert bad["checked"] is True
    assert bad["valid"] is False
    assert "SALARY_ARITHMETIC_MISMATCH" in bad["reason_codes"]


def test_document_signals_pdf_metadata_and_traceability():
    docs = [
        {
            "_id": "doc-slip-1",
            "doc_type": "salary_slip",
            "content_type": "application/pdf",
            "pdf_metadata": {
                "Producer": "Adobe Photoshop CC",
                "CreationDate": "D:20260101100000",
                "ModDate": "D:20260102120000",
            },
        }
    ]
    extractions = {
        "salary_slip": {
            "document_id": "doc-slip-1",
            "employee_name": "Ananya Verma",
            "gross_salary": 6200,
            "total_deductions": 1000,
            "net_salary": 5500,
            "confidence": 0.95,
        }
    }
    financial = evaluate_financial_consistency({"declaredIncome": 5200}, extractions, documents_meta=docs)
    signals = evaluate_document_signals(
        documents_meta=docs,
        extractions=extractions,
        financial_result=financial,
    )
    codes = {s["code"] for s in signals["signals"]}
    assert "SALARY_ARITHMETIC_MISMATCH" in codes
    assert "PDF_PRODUCER_ANOMALY" in codes
    assert "PDF_MODIFICATION_TIMESTAMP_ANOMALY" in codes

    # Every signal has required traceability fields and valid severity
    for sig in signals["signals"]:
        assert sig["severity"] in {"info", "low", "medium", "high"}
        assert sig["source_doc_id"] == "doc-slip-1"
        if sig["code"].startswith("PDF_"):
            assert "does not prove" in sig["description"].lower()
