#!/usr/bin/env python3
"""Aggregate the December 8–14 evidence week and record a conservative gate verdict."""
from __future__ import annotations

import collections
import datetime as dt
import hashlib
import json
from pathlib import Path
import statistics
import subprocess
import shutil

WORKSPACE = Path(__file__).resolve().parent
REPO = WORKSPACE / "repo"
GAME = REPO / "game"
WEEK = "2026-W50"
DATES = [f"2026-12-{day:02d}" for day in range(8, 15)]
OUT = GAME / "calibration" / WEEK
RESULTS = OUT / "results"
NODE = shutil.which("node") or "node"


def utc_now():
    return dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def sha256(path: Path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def rel(path: Path):
    return path.resolve().relative_to(REPO).as_posix()


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def artifact(path: Path, role: str):
    return {"path": rel(path), "sha256": sha256(path), "bytes": path.stat().st_size, "role": role}


def finding_key(findings):
    """Group the same dated issue even when its wording or tally changes."""
    suffix = findings["id"].split("-", 1)[1] if "-" in findings["id"] else findings["id"]
    return suffix, findings["class"], findings["severity"]


def main():
    RESULTS.mkdir(parents=True, exist_ok=True)
    daily = []
    missing = []
    for date in DATES:
        audit = GAME / "audits" / date
        required = [audit / "run-log.json", audit / "source-manifest.json", audit / "findings.md"]
        if not all(path.is_file() for path in required):
            missing.append(date)
            continue
        log = read_json(audit / "run-log.json")
        daily.append((date, audit, log))
    if missing or len(daily) != 7:
        raise SystemExit(f"Weekly evidence is incomplete; missing or invalid daily logs: {missing}")

    reference_hashes = {key: daily[-1][2]["code_hashes"].get(key) for key in ("game/js/engine.js", "game/js/data.js", "game/run_nightly.js")}
    evidence_entries = []
    finding_groups = {}
    for date, audit, log in daily:
        hashes = {key: log["code_hashes"].get(key) for key in reference_hashes}
        nightly_comparable = hashes == reference_hashes
        traces = GAME / "reports" / date / "traces.json"
        accuracy = GAME / "observatory" / "reports" / date / "accuracy.json"
        entry = {
            "date": date,
            "run_log": artifact(audit / "run-log.json", "daily-run-log"),
            "source_manifest": artifact(audit / "source-manifest.json", "daily-source-manifest"),
            "findings": artifact(audit / "findings.md", "daily-findings"),
            "nightly_traces": artifact(traces, "nightly-data-of-record") if traces.is_file() else None,
            "accuracy": artifact(accuracy, "historical-replay-scores") if accuracy.is_file() else None,
            "status": log["status"],
            "run_count": log["metrics"]["run_count"],
            "production_hashes": hashes,
            "nightly_comparable_to_latest": nightly_comparable,
            "observatory_orchestration_hash": log["code_hashes"].get("game/observatory/run_accuracy.js"),
            "counterfactual_branch_count": log["metrics"]["counterfactuals"]["branch_count"],
            "deterministic_replay_observed": log["claims"]["deterministic_replay_observed"],
            "tests": {
                "passed": sum(test["status"] == "passed" for test in log["tests"]),
                "failed": sum(test["status"] == "failed" for test in log["tests"]),
                "blocked": sum(test["status"] == "blocked" for test in log["tests"]),
                "not_run": sum(test["status"] == "not_run" for test in log["tests"]),
            },
            "quarantine_notes": [],
        }
        if not nightly_comparable:
            entry["quarantine_notes"].append("Nightly source hashes differ from the latest daily candidate; excluded from pooled nightly comparisons.")
        if entry["observatory_orchestration_hash"] != daily[-1][2]["code_hashes"].get("game/observatory/run_accuracy.js"):
            entry["quarantine_notes"].append("Observatory orchestration version differs; retained as dated evidence but excluded from cross-day counterfactual trend claims.")
        if log["metrics"]["counterfactuals"]["branch_count"] == 0:
            entry["quarantine_notes"].append("Counterfactual evidence unavailable; zero branches is not a passed gate.")
        evidence_entries.append(entry)
        for findings in log["findings"]:
            key = finding_key(findings)
            group = finding_groups.setdefault(key, {
                "key": key[0], "class": findings["class"], "severity": findings["severity"],
                "occurrence_count": 0, "dates": [], "representative_summary": findings["summary"],
                "representative_reproduction": findings["reproduction"], "disposition": findings["disposition"],
                "summary_variants": [], "reproduction_variants": [], "dispositions": [],
            })
            group["occurrence_count"] += 1
            group["dates"].append(date)
            for field, source in (("summary_variants", "summary"), ("reproduction_variants", "reproduction"), ("dispositions", "disposition")):
                if findings[source] not in group[field]:
                    group[field].append(findings[source])

    deduplicated = sorted(finding_groups.values(), key=lambda item: (item["severity"], -item["occurrence_count"], item["key"]))
    write_json(RESULTS / "deduplicated-findings.json", {"week": WEEK, "distinct_issue_count": len(deduplicated), "issues": deduplicated})

    nightly = {
        "week": WEEK, "daily_count": len(daily), "total_runs": sum(log["metrics"]["run_count"] for _, _, log in daily),
        "expected_runs": 7 * 150, "reference_production_hashes": reference_hashes,
        "all_nightly_sources_comparable": all(entry["nightly_comparable_to_latest"] for entry in evidence_entries),
        "all_daily_batches_complete": all(log["metrics"]["run_count"] == 150 for _, _, log in daily),
        "all_repeat_comparisons_150": all(log["metrics"]["reproducibility"]["compared_runs"] == 150 for _, _, log in daily),
        "decision_trace_mismatches": sum(log["metrics"]["reproducibility"]["decision_trace_mismatches"] for _, _, log in daily),
        "runs_with_scalar_end_state_differences": sum(log["metrics"]["reproducibility"]["runs_with_scalar_end_state_differences"] for _, _, log in daily),
        "largest_absolute_numeric_difference": max(log["metrics"]["reproducibility"]["largest_absolute_numeric_difference"] for _, _, log in daily),
        "largest_relative_numeric_difference": max(log["metrics"]["reproducibility"]["largest_relative_numeric_difference"] for _, _, log in daily),
        "noop_debt_gdp_delta_points": {date: log["metrics"]["noop_debt_gdp_delta_points"] for date, _, log in daily},
        "flags_by_date": {date: log["metrics"]["flags_by_rule"] for date, _, log in daily},
    }
    nightly["deterministic_nightly_replay_established"] = all((nightly[key] for key in ("all_nightly_sources_comparable", "all_daily_batches_complete", "all_repeat_comparisons_150"))) and nightly["decision_trace_mismatches"] == 0 and nightly["runs_with_scalar_end_state_differences"] == 0
    write_json(RESULTS / "nightly-reproducibility.json", nightly)

    replay = {
        "week": WEEK,
        "holdout_disclosure": daily[-1][2]["research"]["holdout_disclosure"],
        "latest_date": DATES[-1],
        "latest_replay_errors": daily[-1][2]["metrics"]["replay_errors"],
        "cross_day_claim": "Per-era errors are reported as dated diagnostics. Different Observatory orchestration versions and the December 12 counterfactual failure are not pooled as a homogeneous counterfactual sample.",
        "empirical_validation": False,
    }
    write_json(RESULTS / "replay-gaps.json", replay)

    runtime_rows = []
    for date, _, log in daily:
        for command in log["commands"]:
            argv = command["argv"]
            if len(argv) >= 2 and any(token in argv[1] for token in ("run_nightly.js", "run_accuracy.js", "run_monte_carlo.js", "run_cadence.js", "run_release_checks.js")):
                runtime_rows.append({"date": date, "step": Path(argv[1]).name, "duration_seconds": command["duration_seconds"], "exit_code": command["exit_code"]})
    grouped = collections.defaultdict(list)
    for row in runtime_rows:
        if row["exit_code"] == 0:
            grouped[row["step"]].append(row["duration_seconds"])
    runtime = {"week": WEEK, "commands": runtime_rows, "successful_step_summaries": {}}
    for step, values in sorted(grouped.items()):
        runtime["successful_step_summaries"][step] = {"n": len(values), "mean_seconds": statistics.mean(values), "median_seconds": statistics.median(values), "min_seconds": min(values), "max_seconds": max(values)}
    write_json(RESULTS / "runtime-summary.json", runtime)

    latest_log = daily[-1][2]
    latest_tests = {test["suite"]: test["status"] for test in latest_log["tests"]}
    latest_browser = latest_tests.get("test_browser_controls.js") == "passed"
    latest_counterfactual = latest_log["metrics"]["counterfactuals"]
    latest_cadence = latest_tests.get("cadence and small-perturbation diagnostics") == "passed"
    gates = {
        "seven_complete_daily_logs": {"status": "passed", "evidence": "evidence-index.json"},
        "comparable_nightly_sources": {"status": "passed" if nightly["all_nightly_sources_comparable"] else "failed", "evidence": "results/nightly-reproducibility.json"},
        "nightly_reproducibility": {"status": "passed" if nightly["deterministic_nightly_replay_established"] else "failed", "evidence": "results/nightly-reproducibility.json"},
        "latest_structural_suites": {"status": "passed" if all(status == "passed" for suite, status in latest_tests.items() if suite not in ("accuracy orchestration", "Monte Carlo scenario diagnostics", "cadence and small-perturbation diagnostics", "Observatory deck build")) else "failed", "evidence": f"game/audits/{DATES[-1]}/release-checks/verification.json"},
        "counterfactual_isolation_and_debt_checks": {"status": "passed" if latest_counterfactual["all_pre_decision_digests_match"] and latest_counterfactual["all_stated_debt_checks_pass"] else "failed", "limitation": "The diagnostic horizon is 12 turns, not a full-lag policy evaluation.", "evidence": f"game/observatory/reports/{DATES[-1]}/counterfactuals.json"},
        "cadence_and_small_perturbations": {"status": "passed" if latest_cadence else "failed", "evidence": f"game/observatory/reports/{DATES[-1]}/cadence_perturbations.json"},
        "real_browser_offline_controls": {"status": "passed" if latest_browser else "blocked", "evidence": f"game/audits/{DATES[-1]}/release-checks/test_browser_controls.txt"},
        "multi_era_candidate_improvement": {"status": "not_applicable", "reason": "No mechanics candidate was implemented."},
        "untouched_empirical_holdout": {"status": "blocked", "reason": "Annual observations through 2024 were inspected; no pristine holdout exists."},
        "full_lag_counterfactual_horizon": {"status": "blocked", "reason": "Only the 12-turn diagnostic window ran; full-lag promotion evidence is absent."},
        "candidate_patch": {"status": "not_applicable", "reason": "No production change is justified by the current evidence."},
        "legal_formal": {"status": "not_applicable", "reason": "No legal, statutory, tax, or formal module changed."},
        "runtime_conformance": {"status": "not_applicable", "reason": "No runtime mechanic changed."},
        "empirical_calibration": {"status": "blocked", "reason": "Inspected references and missing full-lag/holdout evidence block promotion."},
    }
    verdict = {
        "schema_version": "1.0.0", "week": WEEK, "generated_at": utc_now(),
        "overall": "needs_more_evidence", "candidate": None,
        "gates": gates,
        "unsupported_claims": ["empirical validation", "causal identification", "release availability", "Lean verification of empirical or runtime behavior", "GitHub synchronization or publication"],
    }
    write_json(OUT / "gate-verdict.json", verdict)

    evidence_index = {
        "schema_version": "1.0.0", "week": WEEK, "period": {"start": DATES[0], "end": DATES[-1], "timezone": "America/Chicago"},
        "generated_at": utc_now(), "daily": evidence_entries,
        "totals": {
            "daily_logs": len(daily), "nightly_runs": nightly["total_runs"],
            "new_pending_review": sum(log["research"]["new_pending_review"] for _, _, log in daily),
            "metadata_screened_relevant": sum(log["research"]["metadata_screened_relevant"] for _, _, log in daily),
            "approved": sum(log["research"]["approved"] for _, _, log in daily),
            "query_errors": sum(log["research"]["query_errors"] for _, _, log in daily),
            "distinct_findings": len(deduplicated),
        },
        "quarantine_policy": "Only identical engine/data/nightly hashes support pooled nightly claims. Observatory version changes and missing counterfactuals remain explicitly scoped rather than hidden.",
    }
    write_json(OUT / "evidence-index.json", evidence_index)

    proposal = f"""# Weekly proposal — {WEEK}

## Primary decision

**Do not change simulator mechanics or coefficients.** The primary candidate is a diagnostic program for systemic no-op debt dynamics and an untouched evaluation design, not a calibration patch.

## Objective and hypothesis

Decompose primary balance, interest, nominal GDP, events, automatic stabilizers, and stock-flow reconciliation in the no-op paths before selecting any mechanism change. The falsifiable hypothesis for a future candidate must identify one accounting or structural mechanism, its expected direction and horizon, and the result that would reject it.

## Evidence and ranking

- Seven complete daily logs cover {DATES[0]} through {DATES[-1]} with **{nightly['total_runs']} completed nightly runs**.
- The systemic RULE C finding recurs on every day; no-op debt/GDP crosses the screening threshold in all three scenarios.
- Nightly engine/data/runner hashes are stable: **{nightly['all_nightly_sources_comparable']}**. Repeat comparisons show **{nightly['decision_trace_mismatches']} decision-trace mismatches** and **{nightly['runs_with_scalar_end_state_differences']} scalar-different runs**.
- No pristine empirical holdout exists through 2024. Historical replay is inspected, in-sample evidence; social and determinant references are not independent ground truth.
- The counterfactual window is diagnostic only and does not cover all lags and debt feedback.

This issue outranks coefficient tuning because it is systemic, reproducible, and decision-relevant. It also outranks a new policy or scenario branch because the existing no-op baseline is not yet understood well enough to attribute incremental policy effects.

## Exact change and rejection criteria

No production patch is authorized. A future mechanics proposal will be rejected or deferred if it lacks an identified mechanism, comparable per-era metrics, naive/rolling benchmarks, sourced ranges, full-lag paired branches, and an untouched evaluation period or an explicit promotion block.

## Limitations

Deterministic replay establishes engineering repeatability, not empirical accuracy. Monte Carlo intervals are conditional on authored priors and are not confidence intervals. No causal, legal/formal, release, or publication claim follows from this review.
"""
    (OUT / "proposal.md").write_text(proposal, encoding="utf-8")

    review = f"""# Weekly review — {WEEK}

## What the week established

All seven required daily logs are present. The nightly laboratory completed **{nightly['total_runs']}/1050 runs** with stable production hashes and no observed repeat decision-trace or scalar end-state mismatches. Systemic no-op debt escalation is recurring, not a one-day or single-persona anomaly. Collection recorded **{evidence_index['totals']['new_pending_review']} new pending-review records**, **{evidence_index['totals']['metadata_screened_relevant']} metadata-relevant records**, and **{evidence_index['totals']['query_errors']} query error**; **{evidence_index['totals']['approved']} records were approved automatically**.

## What it did not establish

The week did not establish empirical accuracy, causal policy effects, a full-lag counterfactual evaluation, an untouched holdout, a justified coefficient update, or a release/publication decision. Different Observatory orchestration versions and the December 12 counterfactual failure remain scoped in `evidence-index.json`.

## Candidate and exact changes

No mechanics candidate was implemented. The selected diagnostic objective and rejection criteria are in `proposal.md`. There is no `candidate.diff` because there is no production patch.

## Gate verdict

**needs_more_evidence**. Structural and reproducibility gates are reported separately from blocked empirical and full-lag gates in `gate-verdict.json`. Legal/formal and runtime-conformance tracks are not applicable because no mechanic or legal rule changed; empirical calibration remains blocked.

## Worse or regressed outcomes

No candidate was run, so no candidate improvement or regression is claimed. Existing large per-era replay errors and all failed/blocked daily stages remain preserved rather than averaged away.

## Source and publication status

Outputs are local to the recovered workspace. No branch/head or push is inferred from the source-only copy. No release, empirical, causal, Lean, or external-publication claim is supported.

## Highest-value diagnostic for next week

Reproduce one no-op path per scenario and reconcile quarterly primary balance, interest, nominal growth, events, automatic stabilizers, and debt stock-flow identity over the full horizon; pair that with a documented future untouched evaluation vintage before proposing any coefficient change.
"""
    (OUT / "review.md").write_text(review, encoding="utf-8")

    output_paths = [OUT / "proposal.md", OUT / "evidence-index.json", RESULTS / "deduplicated-findings.json", RESULTS / "nightly-reproducibility.json", RESULTS / "replay-gaps.json", RESULTS / "runtime-summary.json", OUT / "gate-verdict.json", OUT / "review.md"]
    source_manifest = {
        "schema_version": "1.0.0", "generated_at": utc_now(), "hash_algorithm": "sha256",
        "source_identity": latest_log["source"], "base_candidate": reference_hashes,
        "candidate": None, "outputs": [artifact(path, "weekly-review-output") for path in output_paths],
        "notes": ["No production source changed; candidate.diff is intentionally absent.", "Weekly evidence does not establish empirical or causal validity."],
    }
    write_json(OUT / "source-manifest.json", source_manifest)
    print(json.dumps({"week": WEEK, "daily_logs": len(daily), "nightly_runs": nightly["total_runs"], "distinct_findings": len(deduplicated), "overall": verdict["overall"], "output": str(OUT)}, indent=2))


if __name__ == "__main__":
    main()
