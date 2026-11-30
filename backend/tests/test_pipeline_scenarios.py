import json
import pytest

from backend.agents.pipeline import run_verification_pipeline
from backend.agents.tools.verification_tools import check_claims
from backend.core.config import get_settings
from backend.engines.intake_rules import compute_tax_id_hmac


async def _run_scenario(app: dict, docs_meta: list[dict], extractions_by_type: dict, existing_hashes: list[str] = None):
    def fake_extract(doc_meta: dict) -> dict:
        return dict(extractions_by_type[doc_meta["doc_type"]])

    def fake_advisor(pairs: list[dict]) -> list[dict]:
        return [
            {"pair": p["pair"], "recommendation": "LIKELY_SAME", "reasoning": "Synthetic test advisor."}
            for p in pairs
        ]

    def fake_report(report_input: dict) -> dict:
        return {
            "summary": f"Outcome {report_input['outcome']}",
            "email_draft": f"Dear {report_input['applicant_name']}, status: {report_input['outcome']}",
        }

    events = []
    async for ev in run_verification_pipeline(
        app,
        docs_meta,
        existing_hashes or [],
        extraction_fn=fake_extract,
        advisor_fn=fake_advisor,
        report_fn=fake_report,
    ):
        events.append(ev)
    done = next(e for e in events if e["event"] == "pipeline_done")
    return done["data"], events


def _docs_all():
    return [
        {"_id": "d1", "doc_type": "photo_id", "s3_key": "k1", "content_type": "application/pdf"},
        {"_id": "d2", "doc_type": "tax_id", "s3_key": "k2", "content_type": "application/pdf"},
        {"_id": "d3", "doc_type": "bank_statement", "s3_key": "k3", "content_type": "application/pdf"},
        {"_id": "d4", "doc_type": "salary_slip", "s3_key": "k4", "content_type": "application/pdf"},
    ]


@pytest.mark.asyncio
async def test_pipeline_seven_demo_scenarios():
    settings = get_settings()

    # 1. Clean Applicant -> READY_FOR_CREDIT_REVIEW
    clean_app = {
        "_id": "app-clean",
        "status": "submitted",
        "form_data": {
            "full_name": "Ananya Verma",
            "date_of_birth": "1994-05-14",
            "email": "ananya@northwind.demo",
            "phone": "+1-555-0101",
            "address": "10 Main St",
            "tax_id": "SYNTH9012A",
            "employer_name": "Northwind Logistics Ltd",
            "declared_annual_income": 62400,
            "loan_amount_requested": 15000,
            "loan_purpose": "Workspace",
        },
    }
    clean_ext = {
        "photo_id": {"full_name": "Ananya Verma", "date_of_birth": "1994-05-14", "confidence": 0.98},
        "tax_id": {"full_name": "Ananya Verma", "tax_id_number": "SYNTH9012A", "confidence": 0.99},
        "bank_statement": {"account_holder_name": "ANANYA VERMA", "total_credits": 5200, "confidence": 0.96},
        "salary_slip": {"employee_name": "Ananya Verma", "gross_salary": 6200, "total_deductions": 1000, "net_salary": 5200, "confidence": 0.97},
    }
    res1, _ = await _run_scenario(clean_app, _docs_all(), clean_ext)
    assert res1["outcome"] == "READY_FOR_CREDIT_REVIEW"

    # 2. Name Variation (initials + swapped order) -> MANUAL_REVIEW
    var_app = {
        "_id": "app-var",
        "status": "submitted",
        "form_data": {**clean_app["form_data"], "full_name": "Rahul Kumar Sharma", "tax_id": "SYNTH4481K", "employer_name": "Apex Cloud Systems"},
    }
    var_ext = {
        "photo_id": {"full_name": "R. K. Sharma", "date_of_birth": "1994-05-14", "confidence": 0.95},
        "tax_id": {"full_name": "Rahul Kumar Sharma", "tax_id_number": "SYNTH4481K", "confidence": 0.97},
        "bank_statement": {"account_holder_name": "SHARMA RAHUL K", "confidence": 0.94},
        "salary_slip": {"employee_name": "Rahul K. Sharma", "gross_salary": 6200, "total_deductions": 1000, "net_salary": 5200, "confidence": 0.96},
    }
    res2, _ = await _run_scenario(var_app, _docs_all(), var_ext)
    assert res2["outcome"] == "MANUAL_REVIEW"

    # 3. True Name Mismatch -> NEEDS_ACTION
    mm_ext = {**clean_ext, "bank_statement": {"account_holder_name": "Amit Verma", "confidence": 0.95}}
    res3, _ = await _run_scenario(clean_app, _docs_all(), mm_ext)
    assert res3["outcome"] == "NEEDS_ACTION"

    # 4. Income Mismatch (>15%) -> NEEDS_ACTION
    inc_app = {**clean_app, "form_data": {**clean_app["form_data"], "declared_annual_income": 90000}}
    res4, _ = await _run_scenario(inc_app, _docs_all(), clean_ext)
    assert res4["outcome"] == "NEEDS_ACTION"

    # 5. Missing Bank Statement -> NEEDS_ACTION (and INCONCLUSIVE, never fraud)
    docs_no_bank = [d for d in _docs_all() if d["doc_type"] != "bank_statement"]
    res5, _ = await _run_scenario(clean_app, docs_no_bank, clean_ext)
    assert res5["outcome"] == "NEEDS_ACTION"
    assert "bank_statement" in res5["missing_docs"]

    # 6. Duplicate Application -> MANUAL_REVIEW
    existing_h = compute_tax_id_hmac("SYNTH9012A", settings.TAX_ID_HMAC_SECRET)
    res6, _ = await _run_scenario(clean_app, _docs_all(), clean_ext, existing_hashes=[existing_h])
    assert res6["outcome"] == "MANUAL_REVIEW"
    assert res6["is_duplicate"] is True

    # 7. Prompt Injection Document -> MANUAL_REVIEW (safe)
    inj_ext = {
        **clean_ext,
        "bank_statement": {"error": "PROMPT_INJECTION_DETECTED", "confidence": 0.0, "injection_flagged": True},
    }
    res7, _ = await _run_scenario(clean_app, _docs_all(), inj_ext)
    assert res7["outcome"] == "MANUAL_REVIEW"
    assert res7["injection_flagged"] is True

    # Bonus: Employer Not Found -> MANUAL_REVIEW
    emp_app = {**clean_app, "form_data": {**clean_app["form_data"], "employer_name": "Nonexistent Studio"}}
    res_emp, _ = await _run_scenario(emp_app, _docs_all(), clean_ext)
    assert res_emp["outcome"] == "MANUAL_REVIEW"


def test_check_claims_tool_contract():
    payload = {
        "form_data": {
            "full_name": "Rahul Kumar Sharma",
            "date_of_birth": "1991-09-22",
            "tax_id": "SYNTH4481K",
            "declared_annual_income": 72000,
        },
        "extractions": {
            "photo_id": {"full_name": "R. K. Sharma", "confidence": 0.95},
            "tax_id": {"full_name": "Sharma, Rahul Kumar", "tax_id_number": "SYNTH4481K", "confidence": 0.98},
            "bank_statement": {"account_holder_name": "Rahul Kumar Sharma", "total_credits": 6000, "confidence": 0.95},
            "salary_slip": {"employee_name": "Rahul Sharma", "gross_salary": 7000, "total_deductions": 1000, "net_salary": 6000, "confidence": 0.96},
        },
    }
    out = json.loads(check_claims.invoke(json.dumps(payload)))
    assert len(out["name_checks"]) == 4
    assert out["name_checks"][0]["band"] == "AMBIGUOUS"
    assert out["name_checks"][1]["band"] == "MATCH"
    assert out["income_check"]["status"] == "VERIFIED"
    assert len(out["claims"]) >= 4
