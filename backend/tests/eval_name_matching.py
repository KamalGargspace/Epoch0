"""
Evaluation script for Stage 7 Hybrid Name Consistency Engine against
data/synthetic/name_match_cases.json.

Targets from README:
- False-mismatch rate for harmless name variations: <= 5%
- Real mismatches passing (MATCH) without a flag: 0
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict

from backend.engines.identity_consistency import compare_name_pair

REPO_ROOT = Path(__file__).resolve().parents[2]
BENCHMARK_PATH = REPO_ROOT / "data" / "synthetic" / "name_match_cases.json"


def run_name_match_eval(benchmark_path: Path = BENCHMARK_PATH) -> Dict[str, Any]:
    cases = json.loads(benchmark_path.read_text(encoding="utf-8"))

    harmless_cases = [c for c in cases if c.get("harmless_variation")]
    true_mismatches = [c for c in cases if c.get("true_mismatch")]

    false_mismatches = []
    false_passes = []
    exact_expected_misses = []

    for case in cases:
        res = compare_name_pair(
            case["form_name"],
            case["doc_name"],
            pair_type="FORM_VS_ID",
            doc_type="photo_id",
            document_id=case["id"],
        )
        predicted = res["band"]
        if case.get("harmless_variation") and predicted == "MISMATCH":
            false_mismatches.append((case["id"], res))
        if case.get("true_mismatch") and predicted == "MATCH":
            false_passes.append((case["id"], res))
        if predicted != case["expected_band"]:
            exact_expected_misses.append((case["id"], case["expected_band"], predicted, res["score"]))

    false_mismatch_rate = (
        len(false_mismatches) / len(harmless_cases) if harmless_cases else 0.0
    )

    return {
        "total_cases": len(cases),
        "harmless_cases": len(harmless_cases),
        "true_mismatches": len(true_mismatches),
        "false_mismatch_count": len(false_mismatches),
        "false_mismatch_rate": false_mismatch_rate,
        "false_pass_count": len(false_passes),
        "exact_expected_misses": exact_expected_misses,
    }


if __name__ == "__main__":
    summary = run_name_match_eval()
    print(json.dumps(summary, indent=2))
    assert summary["false_mismatch_rate"] <= 0.05, "False-mismatch rate exceeded 5%"
    assert summary["false_pass_count"] == 0, "Real mismatch passed without flag"
    assert not summary["exact_expected_misses"], f"Unexpected misses: {summary['exact_expected_misses']}"
