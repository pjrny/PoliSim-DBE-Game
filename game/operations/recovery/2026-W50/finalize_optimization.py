#!/usr/bin/env python3
"""Write the optimization digest and hash manifest from verified measurements."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent
REPO = WORKSPACE / "repo"
OUT = REPO / "game" / "calibration" / "2026-W50" / "optimization"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def artifact(path):
    return {
        "path": path.resolve().relative_to(WORKSPACE).as_posix(),
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
    }


def main():
    results = read_json(OUT / "results.json")
    integration = read_json(OUT / "integration-verification.json")
    assert results["integration_decision"] == "integrate"
    assert results["equivalence"]["identical_pass_fail"] is True
    assert integration["passed"] is True and not integration["production_pin_mismatches"]
    summary = results["benchmark"]["summary"]
    baseline = summary["baseline"]
    optimized = summary["optimized"]
    memory = results["memory"]
    report = f"""# Diagnostic syntax-check optimization — 2026-W50

## Decision

**Integrated.** The daily orchestrator now parses the existing CommonJS JavaScript inventory in one Node `vm.Script` process instead of launching one `node --check` process per file. This is diagnostic orchestration only; no simulator mechanics, coefficients, research records, or dated daily evidence were changed.

## Equivalence

- Production inventory: **{results['production_file_count']} files**, with identical pass/fail results and no mismatches.
- Controls: a valid shebang file passed in both implementations; an invalid-syntax file failed in both.
- The optimized equivalence run intentionally exited **{results['optimized_equivalence_exit_code']}** because the invalid negative control was included. The production-only integrated smoke test exited **{integration['integrated_command_exit_code']}**.
- Integration smoke: **{integration['file_count']}/{integration['expected_file_count']} files passed**, **{len(integration['baseline_status_mismatches'])} baseline mismatches**, and **{len(integration['production_pin_mismatches'])} production-pin mismatches**.

## Five-run alternating benchmark

| Metric | Baseline: per-file `node --check` | Optimized: one batch process |
|---|---:|---:|
| Mean | {baseline['mean_seconds']:.3f} s | {optimized['mean_seconds']:.3f} s |
| Median | {baseline['median_seconds']:.3f} s | {optimized['median_seconds']:.3f} s |
| Minimum | {baseline['min_seconds']:.3f} s | {optimized['min_seconds']:.3f} s |
| Maximum | {baseline['max_seconds']:.3f} s | {optimized['max_seconds']:.3f} s |
| Standard deviation | {baseline['stdev_seconds']:.3f} s | {optimized['stdev_seconds']:.3f} s |

Mean speedup: **{summary['mean_speedup']:.1f}×**. Mean saving: **{summary['mean_seconds_saved_per_daily_run']:.3f} s per daily syntax stage**, a **{summary['mean_percent_runtime_reduction']:.1f}%** reduction for that stage. These are local wall-time measurements under Node {results['node']}, not a guarantee for other machines.

## Memory

- One baseline parser process: **{memory['baseline_single_file_process']['peak_working_set_bytes']:,} bytes** sampled peak working set.
- One optimized batch process: **{memory['optimized_batch_process']['peak_working_set_bytes']:,} bytes** sampled peak working set.
- Optimized Node-reported maximum RSS across benchmark iterations: **{min(results['memory']['optimized_max_rss_kilobytes_by_iteration']):,}–{max(results['memory']['optimized_max_rss_kilobytes_by_iteration']):,} KB**.

No memory reduction is claimed. The baseline memory figure covers one representative parser process, not the sum or peak of the full sequential fleet; RSS and working-set measurements are different metrics.

## Integration and limitations

The integrated function completed in **{integration['integrated_duration_seconds']:.3f} s** and preserved all audited production hashes. Dated daily logs were not overwritten. The checker targets the current CommonJS inventory and is not a general ECMAScript-module validator. Syntax equivalence does not establish runtime correctness, empirical accuracy, causal effects, release readiness, GitHub synchronization, or publication.
"""
    (OUT / "optimization.md").write_text(report, encoding="utf-8")

    evidence = [path for path in sorted(OUT.rglob("*")) if path.is_file() and path.name != "source-manifest.json"]
    scripts = [WORKSPACE / name for name in (
        "batch_syntax_check.js", "benchmark_syntax_optimization.py",
        "run_daily_backlog.py", "verify_syntax_integration.py", "finalize_optimization.py",
    )]
    manifest = {
        "schema_version": "1.0.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "hash_algorithm": "sha256",
        "scope": "Post-weekly diagnostic orchestration optimization; no simulator candidate.",
        "decision": "integrated",
        "equivalent": results["equivalence"]["identical_pass_fail"],
        "integration_passed": integration["passed"],
        "production_pins_unchanged": not integration["production_pin_mismatches"],
        "production_hashes": integration["production_hashes"],
        "scripts": [artifact(path) for path in scripts],
        "evidence_files": [artifact(path) for path in evidence],
        "unsupported_claims": [
            "memory reduction", "runtime correctness from syntax checks alone",
            "empirical or causal validation", "release availability",
            "GitHub synchronization or publication",
        ],
    }
    (OUT / "source-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "decision": manifest["decision"], "equivalent": manifest["equivalent"],
        "integration_passed": manifest["integration_passed"],
        "production_pins_unchanged": manifest["production_pins_unchanged"],
        "evidence_files": len(evidence), "report": str(OUT / "optimization.md"),
    }, indent=2))


if __name__ == "__main__":
    main()
