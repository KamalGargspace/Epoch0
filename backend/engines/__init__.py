"""
Track 2 Deterministic Rule Engines for LoanFlow.
All engines in this package are deterministic, explainable, unit-testable,
and completely independent of LLM calls.
"""
from backend.engines.claims_builder import build_claims_table
from backend.engines.config_utils import (
    MANDATORY_DOC_TYPES,
    PAIR_TYPE_BY_DOC_TYPE,
    build_rule_config,
    canonical_doc_type,
    extract_form_fields,
)
from backend.engines.decision_engine import evaluate_decision
from backend.engines.document_signals import check_pdf_metadata_signals, evaluate_document_signals
from backend.engines.external_evidence import (
    DEFAULT_MOCK_EMPLOYERS,
    DEFAULT_SYNTHETIC_SANCTIONS,
    check_employer_directory,
    check_simulated_sanctions,
    evaluate_external_evidence,
    normalize_company_name,
)
from backend.engines.financial_consistency import (
    check_salary_slip_arithmetic,
    evaluate_financial_consistency,
)
from backend.engines.identity_consistency import (
    compare_name_pair,
    evaluate_identity_consistency,
    jaro_winkler_similarity,
    normalize_name,
    token_set_similarity,
    tokenize_name,
)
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

__all__ = [
    "MANDATORY_DOC_TYPES",
    "PAIR_TYPE_BY_DOC_TYPE",
    "DEFAULT_MOCK_EMPLOYERS",
    "DEFAULT_SYNTHETIC_SANCTIONS",
    "build_claims_table",
    "build_rule_config",
    "calculate_age",
    "canonical_doc_type",
    "check_document_completeness",
    "check_employer_directory",
    "check_pdf_metadata_signals",
    "check_salary_slip_arithmetic",
    "check_simulated_sanctions",
    "compare_name_pair",
    "compute_tax_id_hmac",
    "detect_duplicate_application",
    "evaluate_decision",
    "evaluate_document_signals",
    "evaluate_external_evidence",
    "evaluate_financial_consistency",
    "evaluate_identity_consistency",
    "extract_form_fields",
    "jaro_winkler_similarity",
    "mask_tax_id",
    "normalize_company_name",
    "normalize_name",
    "normalize_tax_id",
    "token_set_similarity",
    "tokenize_name",
    "validate_eligibility",
    "validate_submission_preconditions",
    "validate_tax_id",
]
