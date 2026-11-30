"""
Stage 10: Simulated External Evidence Engine (Mock Employer Directory & Sanctions).
100% synthetic and deterministic — never connects to real government or sanctions APIs.
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Sequence

from backend.engines.identity_consistency import normalize_name

DEFAULT_MOCK_EMPLOYERS: List[Dict[str, Any]] = [
    {
        "companyName": "Northwind Logistics Ltd",
        "normalizedName": "northwind logistics ltd",
        "registrationId": "SYN-EMP-1001",
        "status": "ACTIVE",
    },
    {
        "companyName": "Apex Cloud Systems",
        "normalizedName": "apex cloud systems",
        "registrationId": "SYN-EMP-1002",
        "status": "ACTIVE",
    },
    {
        "companyName": "BluePeak Analytics",
        "normalizedName": "bluepeak analytics",
        "registrationId": "SYN-EMP-1003",
        "status": "ACTIVE",
    },
    {
        "companyName": "Horizon Retail Group",
        "normalizedName": "horizon retail group",
        "registrationId": "SYN-EMP-1004",
        "status": "ACTIVE",
    },
    {
        "companyName": "Summit Fintech Services",
        "normalizedName": "summit fintech services",
        "registrationId": "SYN-EMP-1005",
        "status": "ACTIVE",
    },
    {
        "companyName": "Dormant Holdings LLC",
        "normalizedName": "dormant holdings llc",
        "registrationId": "SYN-EMP-9001",
        "status": "INACTIVE",
    },
]

DEFAULT_SYNTHETIC_SANCTIONS: List[Dict[str, Any]] = [
    {
        "fullName": "Viktor Krum",
        "normalizedName": "viktor krum",
        "dob": "1980-01-01",
        "listName": "SYNTHETIC_TEST_WATCHLIST",
        "referenceId": "SYN-SANC-001",
    },
    {
        "fullName": "Soren Malice",
        "normalizedName": "soren malice",
        "dob": "1985-06-15",
        "listName": "SYNTHETIC_TEST_WATCHLIST",
        "referenceId": "SYN-SANC-002",
    },
    {
        "fullName": "Elena Rostova",
        "normalizedName": "elena rostova",
        "dob": None,
        "listName": "SYNTHETIC_TEST_WATCHLIST",
        "referenceId": "SYN-SANC-003",
    },
]


def normalize_company_name(name: Optional[str]) -> str:
    """Normalize a company/employer name deterministically."""
    if not name or not isinstance(name, str):
        return ""
    cleaned = re.sub(r"[^\w\s]", " ", name.lower())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def check_employer_directory(
    employer_name: Optional[str],
    *,
    mock_employers: Optional[Sequence[Dict[str, Any]]] = None,
    service_available: bool = True,
) -> Dict[str, Any]:
    """
    Stage 10a: Look up employer in synthetic mockEmployers records.
    """
    if not service_available:
        return {
            "status": "INCONCLUSIVE",
            "employer_found": False,
            "employer_active": False,
            "employer_status": None,
            "registration_id": None,
            "normalized_name": normalize_company_name(employer_name),
            "service_unavailable": True,
            "reason_codes": ["EMPLOYER_DIRECTORY_UNAVAILABLE"],
            "note": "Mock employer directory unavailable; routed to manual review.",
        }

    norm_emp = normalize_company_name(employer_name)
    if not norm_emp:
        return {
            "status": "INCONCLUSIVE",
            "employer_found": False,
            "employer_active": False,
            "employer_status": None,
            "registration_id": None,
            "normalized_name": "",
            "service_unavailable": False,
            "reason_codes": ["MISSING_EMPLOYER_NAME"],
            "note": "Employer name was not provided.",
        }

    directory = DEFAULT_MOCK_EMPLOYERS if mock_employers is None else list(mock_employers)
    if len(directory) == 0:
        return {
            "status": "INCONCLUSIVE",
            "employer_found": False,
            "employer_active": False,
            "employer_status": None,
            "registration_id": None,
            "normalized_name": norm_emp,
            "service_unavailable": False,
            "reason_codes": ["EMPLOYER_DIRECTORY_EMPTY"],
            "note": "Employer directory evidence is unavailable.",
        }

    matched_record: Optional[Dict[str, Any]] = None
    for rec in directory:
        rec_norm = normalize_company_name(
            rec.get("normalizedName")
            or rec.get("normalized_name")
            or rec.get("companyName")
            or rec.get("company_name")
        )
        if rec_norm == norm_emp:
            matched_record = rec
            break

    if not matched_record:
        return {
            "status": "NOT_FOUND",
            "employer_found": False,
            "employer_active": False,
            "employer_status": None,
            "registration_id": None,
            "normalized_name": norm_emp,
            "service_unavailable": False,
            "reason_codes": ["EMPLOYER_NOT_FOUND"],
            "note": "Employer was not found in synthetic directory; flagged for manual review.",
        }

    emp_status = str(matched_record.get("status") or "ACTIVE").strip().upper()
    is_active = emp_status == "ACTIVE"
    reg_id = matched_record.get("registrationId") or matched_record.get("registration_id")

    return {
        "status": "FOUND" if is_active else "INACTIVE",
        "employer_found": True,
        "employer_active": is_active,
        "employer_status": emp_status,
        "company_name": matched_record.get("companyName") or matched_record.get("company_name"),
        "registration_id": reg_id,
        "normalized_name": norm_emp,
        "service_unavailable": False,
        "reason_codes": ["EMPLOYER_ACTIVE"] if is_active else ["EMPLOYER_INACTIVE"],
        "note": (
            f"Employer verified as ACTIVE ({reg_id})."
            if is_active
            else f"Employer found in directory ({reg_id}) with status {emp_status}; flagged for manual review."
        ),
    }


def check_simulated_sanctions(
    applicant_name: Optional[str],
    *,
    dob: Optional[str] = None,
    sanctions_fixtures: Optional[Sequence[Dict[str, Any]]] = None,
    service_available: bool = True,
) -> Dict[str, Any]:
    """
    Stage 10b: Deterministic simulated sanctions screening against synthetic fixtures.
    """
    if not service_available:
        return {
            "status": "INCONCLUSIVE",
            "sanctions_hit": False,
            "service_unavailable": True,
            "matched_reference_id": None,
            "reason_codes": ["SANCTIONS_SERVICE_UNAVAILABLE"],
            "note": "Simulated sanctions service unavailable; manual review required.",
        }

    norm_applicant = normalize_name(applicant_name)
    if not norm_applicant:
        return {
            "status": "INCONCLUSIVE",
            "sanctions_hit": False,
            "service_unavailable": False,
            "matched_reference_id": None,
            "reason_codes": ["APPLICANT_NAME_MISSING"],
            "note": "Applicant name missing for simulated sanctions check.",
        }

    watchlist = DEFAULT_SYNTHETIC_SANCTIONS if sanctions_fixtures is None else list(sanctions_fixtures)
    for entry in watchlist:
        entry_norm = normalize_name(
            entry.get("normalizedName")
            or entry.get("normalized_name")
            or entry.get("fullName")
            or entry.get("full_name")
        )
        if not entry_norm or entry_norm != norm_applicant:
            continue

        entry_dob = entry.get("dob")
        if entry_dob and dob and str(entry_dob).strip() != str(dob).strip():
            continue

        ref_id = entry.get("referenceId") or entry.get("reference_id")
        return {
            "status": "HIT",
            "sanctions_hit": True,
            "service_unavailable": False,
            "matched_reference_id": ref_id,
            "list_name": entry.get("listName") or "SYNTHETIC_TEST_WATCHLIST",
            "reason_codes": ["SIMULATED_SANCTIONS_HIT"],
            "note": f"Simulated sanctions watchlist match ({ref_id}); route to manual review.",
        }

    return {
        "status": "CLEAR",
        "sanctions_hit": False,
        "service_unavailable": False,
        "matched_reference_id": None,
        "reason_codes": ["SIMULATED_SANCTIONS_CLEAR"],
        "note": "No match in synthetic sanctions watchlist.",
    }


def evaluate_external_evidence(
    employer_name: Optional[str],
    applicant_name: Optional[str],
    *,
    dob: Optional[str] = None,
    mock_employers: Optional[Sequence[Dict[str, Any]]] = None,
    sanctions_fixtures: Optional[Sequence[Dict[str, Any]]] = None,
    employer_service_available: bool = True,
    sanctions_service_available: bool = True,
) -> Dict[str, Any]:
    """Run both synthetic Stage 10 checks and return unified external evidence."""
    emp = check_employer_directory(
        employer_name,
        mock_employers=mock_employers,
        service_available=employer_service_available,
    )
    sanctions = check_simulated_sanctions(
        applicant_name,
        dob=dob,
        sanctions_fixtures=sanctions_fixtures,
        service_available=sanctions_service_available,
    )
    return {
        "employer_check": emp,
        "sanctions_check": sanctions,
        "employer_found_active": bool(emp.get("employer_found") and emp.get("employer_active")),
        "sanctions_hit": bool(sanctions.get("sanctions_hit")),
        "overall_status": "FOUND" if (emp.get("employer_found") and emp.get("employer_active")) else emp.get("status", "INCONCLUSIVE"),
    }
