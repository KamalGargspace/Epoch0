"""
Stage 9: Deterministic Document Signals Engine.
Produces structured, traceable risk/review indicators with severity levels
(info | low | medium | high) without claiming proof of forgery.
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence

from backend.engines.config_utils import MANDATORY_DOC_TYPES, canonical_doc_type
from backend.models.schemas import RuleConfig

_SUSPICIOUS_PRODUCERS = (
    "photoshop",
    "gimp",
    "canva",
    "illustrator",
    "inkscape",
    "ms paint",
    "ilovepdf",
    "smallpdf",
    "sejda",
    "pdf24",
    "foxit phantompdf editor",
)

_EXPECTED_FIELDS_BY_DOC = {
    "photo_id": ("full_name", "date_of_birth"),
    "tax_id": ("full_name", "tax_id_number"),
    "bank_statement": ("account_holder_name",),
    "salary_slip": ("employee_name", "net_salary"),
}

_FIELD_ALIASES = {
    "full_name": ("full_name", "extractedName"),
    "date_of_birth": ("date_of_birth", "dob"),
    "tax_id_number": ("tax_id_number", "extractedTaxId", "tax_id"),
    "account_holder_name": ("account_holder_name", "full_name", "extractedName"),
    "employee_name": ("employee_name", "full_name", "extractedName"),
    "net_salary": ("net_salary", "netPay"),
}


def _parse_pdf_date(raw: Optional[str]) -> Optional[datetime]:
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    if s.startswith("D:"):
        s = s[2:]
    m = re.match(r"^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?", s)
    if m:
        year, month, day = int(m.group(1)), int(m.group(2)), int(m.group(3))
        hh = int(m.group(4) or 0)
        mm = int(m.group(5) or 0)
        ss = int(m.group(6) or 0)
        try:
            return datetime(year, month, day, hh, mm, ss)
        except ValueError:
            return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def _make_signal(
    *,
    code: str,
    severity: str,
    description: str,
    source: str,
    source_doc_id: str,
    field: Optional[str] = None,
) -> Dict[str, Any]:
    return {
        "code": code,
        "indicator_type": code,
        "severity": severity,
        "description": description,
        "source": source,
        "source_doc_id": source_doc_id,
        "field": field,
    }


def check_pdf_metadata_signals(
    documents_meta: Sequence[Dict[str, Any]],
    extractions: Dict[str, Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Inspect available PDF metadata for heuristic anomalies (never claiming forgery)."""
    signals: List[Dict[str, Any]] = []
    seen_docs = set()

    norm_ext: Dict[str, Dict[str, Any]] = {}
    for k, v in (extractions or {}).items():
        if isinstance(v, dict):
            norm_ext[canonical_doc_type(k)] = v

    for doc in documents_meta or []:
        dt = canonical_doc_type(doc.get("doc_type") or doc.get("docType"))
        doc_id = str(doc.get("_id") or doc.get("document_id") or doc.get("id") or dt or "unknown")
        content_type = str(doc.get("content_type") or doc.get("mimeType") or "").lower()
        is_pdf = "pdf" in content_type or str(doc.get("original_filename") or doc.get("fileName") or "").lower().endswith(".pdf")
        if not is_pdf or doc_id in seen_docs:
            continue
        seen_docs.add(doc_id)

        meta = doc.get("pdf_metadata") or doc.get("metadata") or norm_ext.get(dt, {}).get("pdf_metadata")
        if meta is None:
            continue
        if not isinstance(meta, dict) or not meta:
            signals.append(_make_signal(
                code="PDF_METADATA_MISSING",
                severity="info",
                description=f"PDF metadata was empty or stripped on {dt}; noted for reviewer awareness (not proof of tampering).",
                source=dt,
                source_doc_id=doc_id,
                field="pdf_metadata",
            ))
            continue

        producer_text = " ".join(
            str(meta.get(k) or "") for k in ("producer", "Producer", "creator", "Creator")
        ).lower()
        matched_tool = next((tool for tool in _SUSPICIOUS_PRODUCERS if tool in producer_text), None)
        if matched_tool:
            signals.append(_make_signal(
                code="PDF_PRODUCER_ANOMALY",
                severity="medium",
                description=(
                    f"PDF metadata on {dt} references image/PDF editing software ('{matched_tool}'); "
                    "flagged for human review (does not prove forgery)."
                ),
                source=dt,
                source_doc_id=doc_id,
                field="pdf_metadata.producer",
            ))

        created_dt = _parse_pdf_date(meta.get("creation_date") or meta.get("CreationDate"))
        mod_dt = _parse_pdf_date(meta.get("mod_date") or meta.get("ModDate"))
        if created_dt and mod_dt and (mod_dt - created_dt).total_seconds() > 3600:
            signals.append(_make_signal(
                code="PDF_MODIFICATION_TIMESTAMP_ANOMALY",
                severity="low",
                description=(
                    f"PDF on {dt} has a modification timestamp later than creation timestamp; "
                    "surface for reviewer check (does not prove tampering)."
                ),
                source=dt,
                source_doc_id=doc_id,
                field="pdf_metadata.mod_date",
            ))

    return signals


def evaluate_document_signals(
    *,
    documents_meta: Sequence[Dict[str, Any]],
    extractions: Dict[str, Dict[str, Any]],
    identity_result: Optional[Dict[str, Any]] = None,
    financial_result: Optional[Dict[str, Any]] = None,
    duplicate_result: Optional[Dict[str, Any]] = None,
    external_result: Optional[Dict[str, Any]] = None,
    injection_detected: bool = False,
    injection_doc_type: Optional[str] = None,
    config: Optional[RuleConfig] = None,
) -> Dict[str, Any]:
    """
    Stage 9: Aggregate all deterministic document-level and consistency signals.
    """
    cfg = config or RuleConfig()
    signals: List[Dict[str, Any]] = []

    doc_id_map: Dict[str, str] = {}
    for doc in documents_meta or []:
        dt = canonical_doc_type(doc.get("doc_type") or doc.get("docType"))
        if dt and dt not in doc_id_map:
            doc_id_map[dt] = str(doc.get("_id") or doc.get("document_id") or doc.get("id") or dt)

    norm_ext: Dict[str, Dict[str, Any]] = {}
    for k, v in (extractions or {}).items():
        if isinstance(v, dict):
            norm_ext[canonical_doc_type(k)] = v

    # 1. Salary slip arithmetic signal
    arithmetic = (financial_result or {}).get("arithmetic_check") or {}
    if arithmetic.get("checked") and arithmetic.get("valid") is False:
        signals.append(_make_signal(
            code="SALARY_ARITHMETIC_MISMATCH",
            severity="medium",
            description=(
                f"Salary slip arithmetic check failed: gross ({arithmetic.get('gross_pay')}) "
                f"- deductions ({arithmetic.get('deductions')}) = {arithmetic.get('expected_net')} "
                f"!= net pay ({arithmetic.get('net_pay')})."
            ),
            source="salary_slip",
            source_doc_id=str(arithmetic.get("document_id") or doc_id_map.get("salary_slip") or "salary_slip"),
            field="net_salary",
        ))

    # 2. PDF metadata anomaly signals
    signals.extend(check_pdf_metadata_signals(documents_meta, norm_ext))

    # 3. Missing or low-confidence extracted fields (for uploaded documents)
    for dt in MANDATORY_DOC_TYPES:
        if dt not in doc_id_map and dt not in norm_ext:
            continue
        ext = norm_ext.get(dt)
        doc_id = str((ext or {}).get("document_id") or doc_id_map.get(dt) or dt)
        if not ext or ext.get("error"):
            signals.append(_make_signal(
                code="EXTRACTION_UNUSABLE",
                severity="medium",
                description=f"Extracted fields for {dt} are missing or unreadable.",
                source=dt,
                source_doc_id=doc_id,
                field=None,
            ))
            continue

        conf = ext.get("confidence") if "confidence" in ext else ext.get("confidenceScore")
        if conf is not None and float(conf) < cfg.extraction_confidence_threshold:
            signals.append(_make_signal(
                code="LOW_EXTRACTION_CONFIDENCE",
                severity="medium",
                description=f"Extraction confidence ({float(conf):.2f}) on {dt} is below threshold ({cfg.extraction_confidence_threshold:.2f}).",
                source=dt,
                source_doc_id=doc_id,
                field="confidence",
            ))

        for req_field in _EXPECTED_FIELDS_BY_DOC.get(dt, ()):
            aliases = _FIELD_ALIASES.get(req_field, (req_field,))
            val = next((ext.get(a) for a in aliases if ext.get(a) is not None and str(ext.get(a)).strip() != ""), None)
            if val is None:
                signals.append(_make_signal(
                    code="EXTRACTION_FIELD_MISSING",
                    severity="low",
                    description=f"Expected field '{req_field}' was missing or unreadable on {dt}.",
                    source=dt,
                    source_doc_id=doc_id,
                    field=req_field,
                ))

    # 4. Deterministic consistency signals
    for nc in (identity_result or {}).get("name_checks", []):
        band = nc.get("band")
        reasons = set(nc.get("reason_codes", []))
        dt = nc.get("doc_type") or "document"
        doc_id = str(nc.get("document_id") or doc_id_map.get(dt) or dt)
        if band == "MISMATCH":
            signals.append(_make_signal(
                code="NAME_MISMATCH",
                severity="high",
                description=f"{nc.get('pair_type') or nc.get('pair')}: extracted name differs from form ({nc.get('score', 0):.2f}).",
                source=dt,
                source_doc_id=doc_id,
                field="full_name",
            ))
        elif band == "AMBIGUOUS":
            code = "NAME_INITIAL_ONLY" if "INITIAL_ONLY" in reasons else "NAME_AMBIGUOUS"
            signals.append(_make_signal(
                code=code,
                severity="medium",
                description=f"{nc.get('pair_type') or nc.get('pair')}: name variation requires human confirmation ({', '.join(nc.get('reason_codes', []))}).",
                source=dt,
                source_doc_id=doc_id,
                field="full_name",
            ))
        elif band == "MATCH":
            if "MISSING_MIDDLE" in reasons:
                signals.append(_make_signal(
                    code="NAME_MISSING_MIDDLE",
                    severity="low",
                    description=f"{nc.get('pair_type') or nc.get('pair')}: middle name omitted on document.",
                    source=dt,
                    source_doc_id=doc_id,
                    field="full_name",
                ))
            elif reasons & {"CASE_ONLY", "ORDER_SWAP", "ALIAS"}:
                signals.append(_make_signal(
                    code="NAME_FORMAT_VARIATION",
                    severity="info",
                    description=f"{nc.get('pair_type') or nc.get('pair')}: harmless formatting/order/alias variation ({', '.join(nc.get('reason_codes', []))}).",
                    source=dt,
                    source_doc_id=doc_id,
                    field="full_name",
                ))

    tax_check = (identity_result or {}).get("tax_id_check") or {}
    for ev in tax_check.get("evidence", []):
        if ev.get("matches") is False:
            dt = ev.get("doc_type", "tax_id")
            signals.append(_make_signal(
                code="TAX_ID_MISMATCH",
                severity="high",
                description=f"Tax ID on {dt} ({ev.get('doc_value')}) does not match application form.",
                source=dt,
                source_doc_id=str(ev.get("document_id") or doc_id_map.get(dt) or dt),
                field=ev.get("field", "tax_id_number"),
            ))

    dob_check = (identity_result or {}).get("dob_check") or {}
    for ev in dob_check.get("evidence", []):
        if ev.get("matches") is False:
            dt = ev.get("source", "photo_id")
            signals.append(_make_signal(
                code="DOB_MISMATCH",
                severity="high",
                description=f"Date of birth on {dt} does not match application form.",
                source=dt,
                source_doc_id=str(ev.get("document_id") or doc_id_map.get(dt) or dt),
                field="date_of_birth",
            ))

    if (financial_result or {}).get("status") == "CONTRADICTED":
        signals.append(_make_signal(
            code="INCOME_MISMATCH",
            severity="high",
            description=(financial_result or {}).get("note") or "Declared income exceeds 15% tolerance against salary slip.",
            source="salary_slip",
            source_doc_id=doc_id_map.get("salary_slip", "salary_slip"),
            field="net_salary",
        ))

    if (duplicate_result or {}).get("is_duplicate"):
        signals.append(_make_signal(
            code="DUPLICATE_TAX_ID",
            severity="medium",
            description="Salted Tax ID HMAC hash matches an existing application record.",
            source="tax_id",
            source_doc_id=doc_id_map.get("tax_id", "tax_id"),
            field="tax_id",
        ))

    emp = (external_result or {}).get("employer_check") or {}
    if emp.get("status") == "NOT_FOUND" or emp.get("employer_found") is False and emp.get("status") not in ("INCONCLUSIVE", None):
        signals.append(_make_signal(
            code="EMPLOYER_NOT_FOUND",
            severity="medium",
            description="Employer name was not found in the synthetic employer directory.",
            source="salary_slip",
            source_doc_id=doc_id_map.get("salary_slip", "salary_slip"),
            field="employer_name",
        ))
    elif emp.get("employer_status") == "INACTIVE":
        signals.append(_make_signal(
            code="EMPLOYER_INACTIVE",
            severity="medium",
            description="Employer exists in synthetic directory but is marked INACTIVE.",
            source="salary_slip",
            source_doc_id=doc_id_map.get("salary_slip", "salary_slip"),
            field="employer_name",
        ))

    sanctions = (external_result or {}).get("sanctions_check") or {}
    if sanctions.get("sanctions_hit"):
        signals.append(_make_signal(
            code="SIMULATED_SANCTIONS_HIT",
            severity="high",
            description="Synthetic sanctions check returned a simulated hit — route to manual review.",
            source="simulated_sanctions",
            source_doc_id="simulated_sanctions",
            field="full_name",
        ))

    if injection_detected:
        src_dt = canonical_doc_type(injection_doc_type) or "document"
        signals.append(_make_signal(
            code="PROMPT_INJECTION_DETECTED",
            severity="high",
            description="Prompt-injection pattern detected by AI guardrail in uploaded document; escalated to manual review.",
            source=src_dt,
            source_doc_id=doc_id_map.get(src_dt, src_dt),
            field="raw_text",
        ))

    return {
        "signals": signals,
        "has_low_confidence": any(s["code"] in {"LOW_EXTRACTION_CONFIDENCE", "EXTRACTION_UNUSABLE"} for s in signals),
        "has_salary_math_error": any(s["code"] == "SALARY_ARITHMETIC_MISMATCH" for s in signals),
        "has_pdf_anomaly": any(s["code"].startswith("PDF_") and s["severity"] in {"medium", "high"} for s in signals),
    }
