"""
Traceable claims builder compatible with Stage 11 and VerificationReport schemas.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence

from backend.engines.config_utils import canonical_doc_type, extract_form_fields


def build_claims_table(
    form_or_app: Dict[str, Any],
    *,
    completeness_result: Dict[str, Any],
    identity_result: Dict[str, Any],
    financial_result: Dict[str, Any],
    external_result: Optional[Dict[str, Any]] = None,
    documents_meta: Optional[Sequence[Dict[str, Any]]] = None,
    extractions: Optional[Dict[str, Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """
    Build structured, source-traceable claims for Stage 11 and VerificationReport.
    """
    fields = extract_form_fields(form_or_app)
    doc_id_map: Dict[str, str] = {}
    for doc in documents_meta or []:
        dt = canonical_doc_type(doc.get("doc_type") or doc.get("docType"))
        if dt and dt not in doc_id_map:
            doc_id_map[dt] = str(doc.get("_id") or doc.get("document_id") or doc.get("id") or dt)

    norm_ext: Dict[str, Dict[str, Any]] = {}
    for k, v in (extractions or {}).items():
        if isinstance(v, dict):
            norm_ext[canonical_doc_type(k)] = v

    claims: List[Dict[str, Any]] = []

    # 1. Identity Name Claim
    name_checks = identity_result.get("name_checks", [])
    if any(nc.get("band") == "MISMATCH" for nc in name_checks):
        name_status = "CONTRADICTED"
    elif not completeness_result.get("complete", True) or any(nc.get("band") == "INCONCLUSIVE" for nc in name_checks):
        name_status = "INCONCLUSIVE"
    elif any(nc.get("band") == "AMBIGUOUS" for nc in name_checks):
        name_status = "UNVERIFIED"
    else:
        name_status = "VERIFIED"

    claims.append({
        "claim_type": "FULL_NAME",
        "claimed_value": str(fields.get("full_name") or ""),
        "status": name_status,
        "evidence": identity_result.get("name_evidence", []),
        "rule_result": ", ".join(f"{nc.get('pair_type') or nc.get('pair')}:{nc.get('band')}" for nc in name_checks),
    })

    # 2. Tax ID Claim (always masked)
    tax_check = identity_result.get("tax_id_check") or {}
    claims.append({
        "claim_type": "TAX_ID",
        "claimed_value": tax_check.get("claimed_masked", "****"),
        "status": tax_check.get("status", "INCONCLUSIVE"),
        "evidence": [
            {
                "source": ev.get("doc_type", "tax_id"),
                "document_id": str(ev.get("document_id") or doc_id_map.get(ev.get("doc_type", ""), "tax_id")),
                "field": ev.get("field", "tax_id_number"),
                "extracted_value": str(ev.get("doc_value", "****")),
                "confidence": float(ev.get("confidence", 1.0)),
            }
            for ev in tax_check.get("evidence", [])
        ],
        "rule_result": f"Checked against {len(tax_check.get('evidence', []))} document(s).",
    })

    # 3. Date of Birth Claim
    dob_check = identity_result.get("dob_check") or {}
    claims.append({
        "claim_type": "DATE_OF_BIRTH",
        "claimed_value": str(fields.get("date_of_birth") or ""),
        "status": dob_check.get("status", "INCONCLUSIVE"),
        "evidence": [
            {
                "source": ev.get("source", "photo_id"),
                "document_id": str(ev.get("document_id") or doc_id_map.get(ev.get("source", ""), "photo_id")),
                "field": ev.get("field", "date_of_birth"),
                "extracted_value": str(ev.get("extracted_value", "")),
                "confidence": float(ev.get("confidence", 1.0)),
            }
            for ev in dob_check.get("evidence", [])
            if ev.get("extracted_value") is not None
        ],
        "rule_result": f"DOB check status: {dob_check.get('status', 'INCONCLUSIVE')}",
    })

    # 4. Income Claim
    slip_ext = norm_ext.get("salary_slip", {})
    bank_ext = norm_ext.get("bank_statement", {})
    income_evidence: List[Dict[str, Any]] = []
    if financial_result.get("extracted_net_income") is not None:
        slip_conf = slip_ext.get("confidence") if "confidence" in slip_ext else slip_ext.get("confidenceScore")
        income_evidence.append({
            "source": "salary_slip",
            "document_id": str(slip_ext.get("document_id") or doc_id_map.get("salary_slip") or "salary_slip"),
            "field": "net_salary",
            "extracted_value": str(financial_result.get("extracted_net_income")),
            "confidence": float(slip_conf) if slip_conf is not None else 0.0,
        })
    if financial_result.get("bank_credits_monthly") is not None:
        bank_conf = bank_ext.get("confidence") if "confidence" in bank_ext else bank_ext.get("confidenceScore")
        income_evidence.append({
            "source": "bank_statement",
            "document_id": str(bank_ext.get("document_id") or doc_id_map.get("bank_statement") or "bank_statement"),
            "field": "total_credits",
            "extracted_value": str(financial_result.get("bank_credits_monthly")),
            "confidence": float(bank_conf) if bank_conf is not None else 0.0,
        })

    claims.append({
        "claim_type": "INCOME",
        "claimed_value": str(financial_result.get("declared_income") or ""),
        "status": financial_result.get("status", "INCONCLUSIVE"),
        "evidence": income_evidence,
        "rule_result": financial_result.get("note", ""),
        "financial_detail": financial_result,
    })

    # 5. Document Completeness Claim
    comp_evidence = [
        {
            "source": canonical_doc_type(d.get("doc_type") or d.get("docType")),
            "document_id": str(d.get("_id") or d.get("document_id") or d.get("id") or canonical_doc_type(d.get("doc_type") or d.get("docType"))),
            "field": "doc_type",
            "extracted_value": str(d.get("original_filename") or d.get("fileName") or canonical_doc_type(d.get("doc_type") or d.get("docType"))),
            "confidence": 1.0,
        }
        for d in (documents_meta or [])
    ]
    claims.append({
        "claim_type": "DOCUMENT_COMPLETENESS",
        "claimed_value": "4 Mandatory Documents",
        "status": completeness_result.get("status", "INCONCLUSIVE"),
        "evidence": comp_evidence,
        "rule_result": ", ".join(completeness_result.get("reason_codes", [])),
    })

    # 6. Employer Directory Claim (if external_result provided)
    if external_result:
        emp = external_result.get("employer_check") or {}
        emp_status = (
            "VERIFIED" if emp.get("employer_found") and emp.get("employer_active")
            else "INCONCLUSIVE"
        )
        claims.append({
            "claim_type": "EMPLOYER",
            "claimed_value": str(fields.get("employer_name") or ""),
            "status": emp_status,
            "evidence": [
                {
                    "source": "mock_employers",
                    "document_id": str(emp.get("registration_id") or "mock_employers"),
                    "field": "companyName",
                    "extracted_value": str(emp.get("company_name") or emp.get("normalized_name") or "NOT_FOUND"),
                    "confidence": 1.0 if emp.get("employer_found") else 0.0,
                }
            ],
            "rule_result": ", ".join(emp.get("reason_codes", [])),
        })

    return claims
