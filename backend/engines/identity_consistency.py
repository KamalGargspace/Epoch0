"""
Stage 7: Hybrid Name Consistency Engine and DOB / Tax ID cross-checks.
Deterministic, fairness-aware, and completely independent of LLM calls.
"""
from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Sequence, Tuple

from backend.engines.config_utils import (
    MANDATORY_DOC_TYPES,
    PAIR_TYPE_BY_DOC_TYPE,
    canonical_doc_type,
    extract_form_fields,
)
from backend.engines.intake_rules import mask_tax_id, normalize_tax_id
from backend.models.schemas import RuleConfig

_TITLES = frozenset({
    "mr", "mrs", "ms", "miss", "mx", "dr", "prof", "professor",
    "sir", "madam", "shri", "smt", "rev",
})

_CULTURAL_ALIASES = {
    "mohammed": "mohammed",
    "muhammad": "mohammed",
    "mohd": "mohammed",
    "mohamed": "mohammed",
    "muhammed": "mohammed",
    "abdul": "abdul",
    "abdel": "abdul",
    "krishna": "krishna",
    "krisna": "krishna",
    "lakshmi": "lakshmi",
    "laxmi": "lakshmi",
    "sandeep": "sandeep",
    "sandip": "sandeep",
    "pradeep": "pradeep",
    "pradip": "pradeep",
    "suresh": "suresh",
    "suresha": "suresh",
    "ashok": "ashok",
    "ashoke": "ashok",
    "jon": "john",
    "john": "john",
    "stephen": "stephen",
    "steven": "stephen",
    "geoffrey": "geoffrey",
    "jeffrey": "geoffrey",
    "catharine": "catherine",
    "katherine": "catherine",
    "kathryn": "catherine",
}

_MOHAMMED_VARIANTS = frozenset({"mohammed", "muhammad", "mohd", "mohamed", "muhammed"})


def _strip_accents(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def normalize_name(name: Optional[str]) -> str:
    """
    Normalize a personal name:
    - Strip accents/diacritics
    - Handle `Last, First Middle` comma-separated order
    - Lowercase, remove apostrophes, convert punctuation/dots to spaces
    - Remove whole-word titles (`Mr`, `Mrs`, `Dr`, etc.) without corrupting substrings
    """
    if not name or not isinstance(name, str):
        return ""

    cleaned = _strip_accents(name).strip()
    if not cleaned:
        return ""

    # Handle single-comma "Last, First Middle" format before stripping punctuation
    if cleaned.count(",") == 1:
        last_part, first_part = [p.strip() for p in cleaned.split(",", 1)]
        if last_part and first_part:
            cleaned = f"{first_part} {last_part}"

    cleaned = cleaned.lower()
    cleaned = cleaned.replace("'", "").replace("\u2019", "")
    cleaned = re.sub(r"[^\w\s]", " ", cleaned)
    cleaned = re.sub(r"\b(" + "|".join(sorted(_TITLES)) + r")\b", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def tokenize_name(name: Optional[str], apply_aliases: bool = False) -> List[str]:
    """Tokenize a normalized name, optionally mapping known cultural aliases."""
    norm = normalize_name(name)
    if not norm:
        return []
    tokens = norm.split()
    if apply_aliases:
        return [_CULTURAL_ALIASES.get(tok, tok) for tok in tokens]
    return tokens


def _apply_contextual_aliases(tokens_a: List[str], tokens_b: List[str]) -> Tuple[List[str], List[str], bool]:
    """
    Apply cultural aliases and contextual 'md' -> 'mohammed' expansion when
    the counterpart explicitly contains a Mohammed variant.
    Returns (aliased_a, aliased_b, alias_applied).
    """
    base_a = [_CULTURAL_ALIASES.get(t, t) for t in tokens_a]
    base_b = [_CULTURAL_ALIASES.get(t, t) for t in tokens_b]

    has_mohammed_a = any(t in _MOHAMMED_VARIANTS for t in tokens_a)
    has_mohammed_b = any(t in _MOHAMMED_VARIANTS for t in tokens_b)

    if has_mohammed_a and "md" in base_b:
        base_b = ["mohammed" if t == "md" else t for t in base_b]
    if has_mohammed_b and "md" in base_a:
        base_a = ["mohammed" if t == "md" else t for t in base_a]

    alias_used = (base_a != tokens_a) or (base_b != tokens_b)
    return base_a, base_b, alias_used


def jaro_winkler_similarity(s1: str, s2: str, prefix_weight: float = 0.1) -> float:
    """Pure-Python Jaro-Winkler similarity returning 0.0 .. 1.0."""
    if s1 == s2:
        return 1.0
    len1, len2 = len(s1), len(s2)
    if len1 == 0 or len2 == 0:
        return 0.0

    match_distance = max(len1, len2) // 2 - 1
    if match_distance < 0:
        match_distance = 0

    s1_matches = [False] * len1
    s2_matches = [False] * len2
    matches = 0

    for i in range(len1):
        start = max(0, i - match_distance)
        end = min(i + match_distance + 1, len2)
        for j in range(start, end):
            if s2_matches[j] or s1[i] != s2[j]:
                continue
            s1_matches[i] = True
            s2_matches[j] = True
            matches += 1
            break

    if matches == 0:
        return 0.0

    transpositions = 0
    k = 0
    for i in range(len1):
        if not s1_matches[i]:
            continue
        while not s2_matches[k]:
            k += 1
        if s1[i] != s2[k]:
            transpositions += 1
        k += 1

    jaro = (
        (matches / len1)
        + (matches / len2)
        + ((matches - transpositions / 2.0) / matches)
    ) / 3.0

    prefix = 0
    for c1, c2 in zip(s1, s2):
        if c1 == c2 and prefix < 4:
            prefix += 1
        else:
            break

    return min(1.0, jaro + prefix * prefix_weight * (1.0 - jaro))


def token_set_similarity(tokens_a: Sequence[str], tokens_b: Sequence[str]) -> float:
    """
    Token-set similarity (RapidFuzz token_set_ratio formula in pure Python),
    handling token order swaps and subset matches cleanly. Returns 0.0 .. 1.0.
    """
    if not tokens_a or not tokens_b:
        return 0.0

    set_a = set(tokens_a)
    set_b = set(tokens_b)
    if set_a == set_b:
        return 1.0

    inter = sorted(set_a & set_b)
    diff_a = sorted(set_a - set_b)
    diff_b = sorted(set_b - set_a)

    sorted_inter = " ".join(inter)
    combined_a = " ".join(inter + diff_a).strip()
    combined_b = " ".join(inter + diff_b).strip()

    candidates = [
        SequenceMatcher(None, combined_a, combined_b).ratio(),
    ]
    if sorted_inter:
        candidates.append(SequenceMatcher(None, sorted_inter, combined_a).ratio())
        candidates.append(SequenceMatcher(None, sorted_inter, combined_b).ratio())

    return max(candidates)


def _detect_initial_only(tokens_a: Sequence[str], tokens_b: Sequence[str]) -> bool:
    """
    Detect cases like 'Rahul Kumar Sharma' vs 'R. K. Sharma' or 'SHARMA RAHUL K'
    where initials expand to full tokens on the counterpart and shared context aligns.
    """
    if not tokens_a or not tokens_b:
        return False

    def _one_way(short_side: Sequence[str], full_side: Sequence[str]) -> bool:
        initials = [t for t in short_side if len(t) == 1]
        if not initials:
            return False

        # Ignore if identical 1-letter token exists in the exact same role on both sides
        unmatched_initials = [t for t in initials if t not in full_side]
        if not unmatched_initials:
            return False

        full_multi = [t for t in full_side if len(t) > 1]
        short_multi = [t for t in short_side if len(t) > 1]

        # All unmatched initials must correspond to the starting letter of a full token
        available = list(full_multi)
        for init in unmatched_initials:
            match_idx = next((idx for idx, ft in enumerate(available) if ft.startswith(init)), None)
            if match_idx is None:
                return False
            available.pop(match_idx)

        # Require either at least one shared multi-letter token (e.g., surname)
        # or pure-initials representation of all full tokens (e.g., R. K. S. vs Rahul Kumar Sharma)
        shared_multi = set(short_multi) & set(full_multi)
        if shared_multi:
            return True
        if not short_multi and len(unmatched_initials) >= 2 and len(unmatched_initials) == len(full_multi):
            return True
        return False

    return _one_way(tokens_a, tokens_b) or _one_way(tokens_b, tokens_a)


def compare_name_pair(
    form_name: Optional[str],
    doc_name: Optional[str],
    *,
    pair_label: str = "Form vs document",
    pair_type: Optional[str] = None,
    doc_type: Optional[str] = None,
    document_id: Optional[str] = None,
    confidence: Optional[float] = None,
    config: Optional[RuleConfig] = None,
) -> Dict[str, Any]:
    """
    Stage 7 Hybrid Name Consistency comparison for one form-vs-document pair.
    """
    cfg = config or RuleConfig()
    canon_doc = canonical_doc_type(doc_type) if doc_type else None
    resolved_pair_type = pair_type or (PAIR_TYPE_BY_DOC_TYPE.get(canon_doc) if canon_doc else None)

    if not form_name or not str(form_name).strip():
        return {
            "pair": pair_label,
            "pair_type": resolved_pair_type,
            "doc_type": canon_doc,
            "document_id": document_id,
            "form_name": form_name or "",
            "document_name": doc_name or "N/A",
            "score": 0.0,
            "band": "INCONCLUSIVE",
            "severity": "medium",
            "reason_codes": ["FORM_NAME_MISSING"],
            "details": {"token_set_similarity": 0.0, "jaro_winkler_similarity": 0.0},
        }

    if doc_name is None or not str(doc_name).strip():
        return {
            "pair": pair_label,
            "pair_type": resolved_pair_type,
            "doc_type": canon_doc,
            "document_id": document_id,
            "form_name": form_name,
            "document_name": "N/A",
            "score": 0.0,
            "band": "INCONCLUSIVE",
            "severity": "medium",
            "reason_codes": ["DOCUMENT_FIELD_MISSING"],
            "details": {"token_set_similarity": 0.0, "jaro_winkler_similarity": 0.0},
        }

    raw_form = str(form_name).strip()
    raw_doc = str(doc_name).strip()

    # Low extraction confidence must yield INCONCLUSIVE, never false mismatch
    if confidence is not None and confidence < cfg.extraction_confidence_threshold:
        return {
            "pair": pair_label,
            "pair_type": resolved_pair_type,
            "doc_type": canon_doc,
            "document_id": document_id,
            "form_name": raw_form,
            "document_name": raw_doc,
            "score": 0.0,
            "band": "INCONCLUSIVE",
            "severity": "medium",
            "reason_codes": ["LOW_EXTRACTION_CONFIDENCE"],
            "details": {"confidence": confidence, "threshold": cfg.extraction_confidence_threshold},
        }

    tokens_form = tokenize_name(raw_form, apply_aliases=False)
    tokens_doc = tokenize_name(raw_doc, apply_aliases=False)
    aliased_form, aliased_doc, alias_used = _apply_contextual_aliases(tokens_form, tokens_doc)

    norm_form_str = " ".join(aliased_form)
    norm_doc_str = " ".join(aliased_doc)

    ts_sim = token_set_similarity(aliased_form, aliased_doc)
    jw_sim = jaro_winkler_similarity(norm_form_str, norm_doc_str)
    score = round(max(ts_sim, jw_sim), 4)

    is_initial_only = _detect_initial_only(aliased_form, aliased_doc)

    set_f = set(aliased_form)
    set_d = set(aliased_doc)
    single_token_subset = (
        len(set_f & set_d) == 1
        and max(len(set_f), len(set_d)) >= 2
        and (set_f.issubset(set_d) or set_d.issubset(set_f))
    )

    reason_codes: List[str] = []

    if is_initial_only:
        band = "AMBIGUOUS"
        severity = "medium"
        reason_codes.append("INITIAL_ONLY")
        if sorted(t[0] for t in aliased_form) != sorted(t[0] for t in aliased_doc):
            pass
        elif set(tokens_form) != set(tokens_doc) and len(tokens_form) == len(tokens_doc):
            # Check if order swapped too (e.g. SHARMA RAHUL K vs Rahul Kumar Sharma)
            if aliased_form[-1] != aliased_doc[-1]:
                reason_codes.append("ORDER_SWAP")
    elif single_token_subset:
        # Fairness: single-word name vs multi-word full name is AMBIGUOUS, not MISMATCH or blind MATCH
        band = "AMBIGUOUS"
        severity = "low"
        reason_codes.append("MISSING_MIDDLE" if min(len(set_f), len(set_d)) >= 2 else "PARTIAL_NAME")
    elif score >= cfg.match_threshold:
        band = "MATCH"
        if raw_form == raw_doc:
            severity = "info"
            reason_codes.append("EXACT")
        elif tokens_form == tokens_doc:
            severity = "info"
            if "," in raw_doc or "," in raw_form:
                reason_codes.append("ORDER_SWAP")
            else:
                reason_codes.append("CASE_ONLY")
        elif aliased_form == aliased_doc and alias_used:
            severity = "info"
            reason_codes.append("ALIAS")
        elif sorted(aliased_form) == sorted(aliased_doc):
            severity = "info"
            reason_codes.append("ORDER_SWAP")
            if alias_used:
                reason_codes.append("ALIAS")
        elif (set_f.issubset(set_d) or set_d.issubset(set_f)) and len(set_f & set_d) >= 2:
            severity = "low"
            reason_codes.append("MISSING_MIDDLE")
            if alias_used:
                reason_codes.append("ALIAS")
        else:
            severity = "info" if not alias_used else "info"
            if alias_used:
                reason_codes.append("ALIAS")
            else:
                reason_codes.append("TYPO")
    elif score >= cfg.mismatch_threshold:
        band = "AMBIGUOUS"
        severity = "medium"
        if alias_used:
            reason_codes.append("ALIAS")
        reason_codes.append("TYPO" if len(tokens_form) == len(tokens_doc) and jw_sim >= cfg.mismatch_threshold else "AMBIGUOUS_VARIATION")
    else:
        band = "MISMATCH"
        severity = "high"
        reason_codes.append("DIFFERENT_PERSON")

    return {
        "pair": pair_label,
        "pair_type": resolved_pair_type,
        "doc_type": canon_doc,
        "document_id": document_id,
        "form_name": raw_form,
        "document_name": raw_doc,
        "score": score,
        "band": band,
        "severity": severity,
        "reason_codes": reason_codes,
        "details": {
            "normalized_form": norm_form_str,
            "normalized_doc": norm_doc_str,
            "token_set_similarity": round(ts_sim, 4),
            "jaro_winkler_similarity": round(jw_sim, 4),
            "initial_only_detected": is_initial_only,
            "alias_applied": alias_used,
            "confidence": confidence,
        },
    }


def _extract_doc_name(doc_type: str, ext: Dict[str, Any]) -> Optional[str]:
    if not isinstance(ext, dict):
        return None
    if doc_type == "photo_id":
        return ext.get("full_name") or ext.get("extractedName")
    if doc_type == "tax_id":
        return ext.get("full_name") or ext.get("extractedName")
    if doc_type == "bank_statement":
        return ext.get("account_holder_name") or ext.get("full_name") or ext.get("extractedName")
    if doc_type == "salary_slip":
        return ext.get("employee_name") or ext.get("full_name") or ext.get("extractedName")
    return ext.get("full_name") or ext.get("extractedName")


def _name_field_for_doc(doc_type: str) -> str:
    return {
        "photo_id": "full_name",
        "tax_id": "full_name",
        "bank_statement": "account_holder_name",
        "salary_slip": "employee_name",
    }.get(doc_type, "full_name")


def evaluate_identity_consistency(
    form_or_app: Dict[str, Any],
    extractions: Dict[str, Dict[str, Any]],
    *,
    documents_meta: Optional[Sequence[Dict[str, Any]]] = None,
    config: Optional[RuleConfig] = None,
) -> Dict[str, Any]:
    """
    Stage 7: Compare all four name pairs plus DOB and Tax ID across documents.
    Returns structured name_checks, dob_check, tax_id_check, and traceable claims.
    """
    cfg = config or RuleConfig()
    fields = extract_form_fields(form_or_app)
    form_name = fields.get("full_name") or ""
    form_dob = fields.get("date_of_birth")
    form_tax_id = fields.get("tax_id")

    # Map canonical doc_type -> document_id
    doc_id_map: Dict[str, str] = {}
    for doc in documents_meta or []:
        dt = canonical_doc_type(doc.get("doc_type") or doc.get("docType"))
        if dt and dt not in doc_id_map:
            doc_id_map[dt] = str(doc.get("_id") or doc.get("document_id") or doc.get("id") or dt)

    # Normalize extraction keys
    norm_extractions: Dict[str, Dict[str, Any]] = {}
    for k, v in (extractions or {}).items():
        if isinstance(v, dict):
            norm_extractions[canonical_doc_type(k)] = v

    name_checks: List[Dict[str, Any]] = []
    name_evidence: List[Dict[str, Any]] = []

    for doc_type in MANDATORY_DOC_TYPES:
        ext = norm_extractions.get(doc_type, {})
        doc_id = str(ext.get("document_id") or ext.get("documentId") or doc_id_map.get(doc_type) or doc_type)
        doc_name = _extract_doc_name(doc_type, ext)
        conf = ext.get("confidence") if "confidence" in ext else ext.get("confidenceScore")

        res = compare_name_pair(
            form_name,
            doc_name,
            pair_label=f"Form vs {doc_type}",
            pair_type=PAIR_TYPE_BY_DOC_TYPE[doc_type],
            doc_type=doc_type,
            document_id=doc_id,
            confidence=float(conf) if conf is not None else None,
            config=cfg,
        )
        name_checks.append(res)

        if doc_name is not None:
            name_evidence.append({
                "source": doc_type,
                "document_id": doc_id,
                "field": _name_field_for_doc(doc_type),
                "extracted_value": str(doc_name),
                "confidence": float(conf) if conf is not None else 0.0,
            })

    # DOB consistency check
    dob_statuses: List[Dict[str, Any]] = []
    dob_mismatch = False
    for doc_type in ("photo_id", "tax_id"):
        ext = norm_extractions.get(doc_type, {})
        doc_dob = ext.get("date_of_birth") or ext.get("dob")
        conf = ext.get("confidence") if "confidence" in ext else ext.get("confidenceScore")
        if not doc_dob or not form_dob:
            continue
        if conf is not None and float(conf) < cfg.extraction_confidence_threshold:
            dob_statuses.append({
                "source": doc_type,
                "document_id": doc_id_map.get(doc_type, doc_type),
                "field": "date_of_birth",
                "matches": None,
                "status": "INCONCLUSIVE",
                "confidence": float(conf),
            })
            continue
        matches = str(form_dob).strip() == str(doc_dob).strip()
        if not matches:
            dob_mismatch = True
        dob_statuses.append({
            "source": doc_type,
            "document_id": doc_id_map.get(doc_type, doc_type),
            "field": "date_of_birth",
            "extracted_value": str(doc_dob).strip(),
            "matches": matches,
            "status": "VERIFIED" if matches else "CONTRADICTED",
            "confidence": float(conf) if conf is not None else 1.0,
        })

    if dob_mismatch:
        dob_status = "CONTRADICTED"
    elif any(d["matches"] is True for d in dob_statuses):
        dob_status = "VERIFIED"
    else:
        dob_status = "INCONCLUSIVE"

    # Tax ID cross-check (normalized, masked)
    norm_form_tax = normalize_tax_id(form_tax_id)
    tax_statuses: List[Dict[str, Any]] = []
    tax_mismatch = False

    for doc_type in ("tax_id", "photo_id", "salary_slip"):
        ext = norm_extractions.get(doc_type, {})
        raw_doc_tax = (
            ext.get("tax_id_number")
            or ext.get("tax_id_on_slip")
            or ext.get("extractedTaxId")
            or ext.get("tax_id")
        )
        conf = ext.get("confidence") if "confidence" in ext else ext.get("confidenceScore")
        if not raw_doc_tax or not norm_form_tax:
            continue
        doc_id = str(ext.get("document_id") or ext.get("documentId") or doc_id_map.get(doc_type) or doc_type)
        if conf is not None and float(conf) < cfg.extraction_confidence_threshold:
            tax_statuses.append({
                "doc_type": doc_type,
                "document_id": doc_id,
                "field": "tax_id_number",
                "matches": None,
                "status": "INCONCLUSIVE",
                "doc_value": mask_tax_id(str(raw_doc_tax)),
                "confidence": float(conf),
            })
            continue

        norm_doc_tax = normalize_tax_id(str(raw_doc_tax))
        matches = norm_form_tax == norm_doc_tax
        if not matches:
            tax_mismatch = True
        tax_statuses.append({
            "doc_type": doc_type,
            "document_id": doc_id,
            "field": "tax_id_number" if doc_type != "salary_slip" else "tax_id_on_slip",
            "matches": matches,
            "status": "VERIFIED" if matches else "CONTRADICTED",
            "doc_value": mask_tax_id(norm_doc_tax),
            "confidence": float(conf) if conf is not None else 1.0,
        })

    if tax_mismatch:
        tax_claim_status = "CONTRADICTED"
    elif any(s["matches"] is True for s in tax_statuses):
        tax_claim_status = "VERIFIED"
    else:
        tax_claim_status = "INCONCLUSIVE"

    return {
        "name_checks": name_checks,
        "name_evidence": name_evidence,
        "dob_check": {
            "status": dob_status,
            "mismatch": dob_mismatch,
            "evidence": dob_statuses,
        },
        "tax_id_check": {
            "status": tax_claim_status,
            "mismatch": tax_mismatch,
            "claimed_masked": mask_tax_id(form_tax_id),
            "evidence": tax_statuses,
        },
    }
