from backend.engines.identity_consistency import (
    compare_name_pair,
    evaluate_identity_consistency,
    normalize_name,
)
from backend.models.schemas import RuleConfig
from backend.tests.eval_name_matching import run_name_match_eval


def test_name_normalization_handles_titles_accents_and_comma_swaps():
    assert normalize_name("  Mr. Rahul   Kumar  Sharma ") == "rahul kumar sharma"
    assert normalize_name("Dr. Chandra Sekhar") == "chandra sekhar"
    assert normalize_name("Mr. Amrit Pal") == "amrit pal"
    assert normalize_name("José García") == "jose garcia"
    assert normalize_name("Sharma, Rahul Kumar") == "rahul kumar sharma"


def test_name_matching_required_variations():
    # Exact
    r_exact = compare_name_pair("Rahul Kumar Sharma", "Rahul Kumar Sharma")
    assert r_exact["band"] == "MATCH"
    assert "EXACT" in r_exact["reason_codes"]

    # Case-only
    r_case = compare_name_pair("Rahul Kumar Sharma", "RAHUL KUMAR SHARMA")
    assert r_case["band"] == "MATCH"
    assert "CASE_ONLY" in r_case["reason_codes"]

    # Extra spaces & punctuation
    r_punct = compare_name_pair("Ananya Verma", "  Ananya...   Verma  ")
    assert r_punct["band"] == "MATCH"

    # Comma-separated order swap
    r_comma = compare_name_pair("Rahul Kumar Sharma", "Sharma, Rahul Kumar")
    assert r_comma["band"] == "MATCH"
    assert "ORDER_SWAP" in r_comma["reason_codes"]

    # Token order swap without comma
    r_swap = compare_name_pair("Rahul Kumar Sharma", "SHARMA RAHUL KUMAR")
    assert r_swap["band"] == "MATCH"
    assert "ORDER_SWAP" in r_swap["reason_codes"]

    # Missing middle name
    r_mid = compare_name_pair("Rahul Kumar Sharma", "Rahul Sharma")
    assert r_mid["band"] == "MATCH"
    assert "MISSING_MIDDLE" in r_mid["reason_codes"]

    # Cultural aliases
    r_alias1 = compare_name_pair("Mohammed Asif Khan", "Muhammad Asif Khan")
    assert r_alias1["band"] == "MATCH"
    assert "ALIAS" in r_alias1["reason_codes"]

    r_alias2 = compare_name_pair("Mohammed Tariq", "Mohd Tariq")
    assert r_alias2["band"] == "MATCH"
    assert "ALIAS" in r_alias2["reason_codes"]

    # Initial-only MUST remain AMBIGUOUS
    for doc_name in ("R. K. Sharma", "SHARMA RAHUL K", "Rahul K. Sharma"):
        r_init = compare_name_pair("Rahul Kumar Sharma", doc_name)
        assert r_init["band"] == "AMBIGUOUS", f"Expected AMBIGUOUS for {doc_name}, got {r_init}"
        assert "INITIAL_ONLY" in r_init["reason_codes"]

    # Married / maiden or different surname with same first name -> AMBIGUOUS
    r_married = compare_name_pair("Anita Desai", "Anita Mehta")
    assert r_married["band"] == "AMBIGUOUS"

    # Different individuals -> MISMATCH
    r_diff = compare_name_pair("Rahul Sharma", "Amit Verma")
    assert r_diff["band"] == "MISMATCH"
    assert "DIFFERENT_PERSON" in r_diff["reason_codes"]

    # Initials with different surname must NOT trigger false INITIAL_ONLY ambiguity
    r_init_diff = compare_name_pair("Amit Verma", "R. K. Sharma")
    assert r_init_diff["band"] == "MISMATCH"


def test_single_word_names_and_missing_or_low_confidence():
    # Single-word name exact
    r_single = compare_name_pair("Cher", "CHER")
    assert r_single["band"] == "MATCH"

    # Single-word vs full name is fair (AMBIGUOUS, never MISMATCH)
    r_partial = compare_name_pair("Anita Desai", "Anita")
    assert r_partial["band"] == "AMBIGUOUS"

    # Missing extracted name -> INCONCLUSIVE
    r_missing = compare_name_pair("Rahul Sharma", None)
    assert r_missing["band"] == "INCONCLUSIVE"
    assert "DOCUMENT_FIELD_MISSING" in r_missing["reason_codes"]

    # Low extraction confidence -> INCONCLUSIVE (not MISMATCH)
    r_low_conf = compare_name_pair("Rahul Sharma", "Amit Verma", confidence=0.40)
    assert r_low_conf["band"] == "INCONCLUSIVE"
    assert "LOW_EXTRACTION_CONFIDENCE" in r_low_conf["reason_codes"]


def test_exact_similarity_threshold_boundaries():
    # Verify exact 0.92 and 0.75 boundary behavior via configurable thresholds
    # "Anita Desai" vs "Anita Mehta" produces a deterministic score ~0.812
    baseline = compare_name_pair("Anita Desai", "Anita Mehta")
    exact_score = baseline["score"]
    assert 0.75 <= exact_score < 0.92

    # When match_threshold == exact_score -> MATCH (>= 0.92 semantics)
    at_match = compare_name_pair(
        "Anita Desai",
        "Anita Mehta",
        config=RuleConfig(match_threshold=exact_score, mismatch_threshold=0.75),
    )
    assert at_match["band"] == "MATCH"

    # Just above exact_score -> AMBIGUOUS (< match_threshold)
    below_match = compare_name_pair(
        "Anita Desai",
        "Anita Mehta",
        config=RuleConfig(match_threshold=round(exact_score + 0.0001, 4), mismatch_threshold=0.75),
    )
    assert below_match["band"] == "AMBIGUOUS"

    # When mismatch_threshold == exact_score -> AMBIGUOUS (>= 0.75 semantics)
    at_ambig = compare_name_pair(
        "Anita Desai",
        "Anita Mehta",
        config=RuleConfig(match_threshold=0.92, mismatch_threshold=exact_score),
    )
    assert at_ambig["band"] == "AMBIGUOUS"

    # Just below mismatch_threshold -> MISMATCH (< 0.75 semantics)
    below_ambig = compare_name_pair(
        "Anita Desai",
        "Anita Mehta",
        config=RuleConfig(match_threshold=0.92, mismatch_threshold=round(exact_score + 0.0001, 4)),
    )
    assert below_ambig["band"] == "MISMATCH"


def test_identity_consistency_four_pairs_dob_and_masked_tax_id():
    form = {
        "full_name": "Ananya Verma",
        "date_of_birth": "1994-05-14",
        "tax_id": "SYNTH-9012-A",
    }
    extractions = {
        "photo_id": {"full_name": "Ananya Verma", "date_of_birth": "1994-05-14", "confidence": 0.98},
        "tax_id": {"full_name": "Ananya Verma", "tax_id_number": "SYNTH9012A", "confidence": 0.99},
        "bank_statement": {"account_holder_name": "ANANYA VERMA", "confidence": 0.95},
        "salary_slip": {"employee_name": "Verma, Ananya", "confidence": 0.96},
    }
    res = evaluate_identity_consistency(form, extractions)
    pair_types = [nc["pair_type"] for nc in res["name_checks"]]
    assert pair_types == ["FORM_VS_ID", "FORM_VS_TAX", "FORM_VS_BANK", "FORM_VS_SLIP"]
    assert all(nc["band"] == "MATCH" for nc in res["name_checks"])
    assert res["dob_check"]["status"] == "VERIFIED"
    assert res["tax_id_check"]["status"] == "VERIFIED"
    assert res["tax_id_check"]["claimed_masked"] == "******012A"


def test_synthetic_name_match_benchmark():
    summary = run_name_match_eval()
    assert summary["false_mismatch_rate"] <= 0.05
    assert summary["false_pass_count"] == 0
    assert summary["exact_expected_misses"] == []
