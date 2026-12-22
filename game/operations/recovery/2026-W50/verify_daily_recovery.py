#!/usr/bin/env python3
"""Read-only verification of the December 8-18 daily diagnostic evidence."""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path
import shutil
import subprocess
import sys

WORKSPACE = Path(__file__).resolve().parent
REPO = WORKSPACE / "repo"
GAME = REPO / "game"
NODE = shutil.which("node") or "node"
DATES = [(dt.date(2026, 12, 8) + dt.timedelta(days=i)).isoformat() for i in range(11)]
FRESH = {"2026-12-09", "2026-12-10", "2026-12-11", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"}
PINS = json.loads((GAME / "audits" / "2026-12-13" / "source-pins.json").read_text(encoding="utf-8"))["files"]
PRODUCTION_KEYS = ("game/js/engine.js", "game/js/data.js", "game/run_nightly.js")


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> int:
    rows = []
    overall_ok = True
    for date in DATES:
        audit = GAME / "audits" / date
        log_path = audit / "run-log.json"
        errors = []
        if not log_path.is_file():
            rows.append({"date": date, "ok": False, "errors": ["missing run-log.json"]})
            overall_ok = False
            continue
        log = read_json(log_path)
        validation = subprocess.run(
            [NODE, "scripts/validate_research_log.js", str(log_path)],
            cwd=GAME, capture_output=True, text=True, check=False, timeout=30,
        )
        if validation.returncode != 0:
            errors.append("run-log schema validation failed: " + (validation.stdout + validation.stderr).strip())
        traces_path = GAME / "reports" / date / "traces.json"
        traces = read_json(traces_path) if traces_path.is_file() else {}
        actual_runs = len(traces.get("runs", []))
        if actual_runs != 150 or log.get("metrics", {}).get("run_count") != 150:
            errors.append(f"nightly batch incomplete: file={actual_runs}, log={log.get('metrics', {}).get('run_count')}")
        reproducibility = log.get("metrics", {}).get("reproducibility", {})
        if reproducibility.get("compared_runs") != 150:
            errors.append("repeat comparison did not cover 150 runs")
        for key in ("decision_trace_mismatches", "runs_with_scalar_end_state_differences"):
            if reproducibility.get(key) != 0:
                errors.append(f"repeat mismatch: {key}={reproducibility.get(key)}")
        hashes = log.get("code_hashes", {})
        for key in PRODUCTION_KEYS:
            if hashes.get(key) != PINS.get(key):
                errors.append(f"production hash differs from audited pin: {key}")
        if log.get("source", {}).get("matches_audited_candidate") is not True and date in FRESH:
            errors.append("fresh run does not confirm all audited source pins")
        tests = log.get("tests", [])
        test_counts = {status: sum(test.get("status") == status for test in tests) for status in ("passed", "failed", "blocked", "not_run")}
        failed_suites = [test.get("suite") for test in tests if test.get("status") != "passed"]
        mc_path = GAME / "observatory" / "reports" / date / "monte_carlo.json"
        mc = read_json(mc_path) if mc_path.is_file() else {}
        mc_config = mc.get("configuration", {})
        if date in FRESH:
            if mc_config.get("executedSamplePaths") != 1200:
                errors.append(f"Monte Carlo sampled paths != 1200: {mc_config.get('executedSamplePaths')}")
            if not mc.get("sourceIntegrity", {}).get("productionSourcesUnchanged"):
                errors.append("Monte Carlo source-integrity assertion absent or false")
        research = log.get("research", {})
        row = {
            "date": date,
            "freshly_executed": date in FRESH,
            "ok": not errors,
            "status": log.get("status"),
            "schema_validation_exit": validation.returncode,
            "nightly_runs": actual_runs,
            "repeat_runs_compared": reproducibility.get("compared_runs"),
            "decision_trace_mismatches": reproducibility.get("decision_trace_mismatches"),
            "scalar_different_runs": reproducibility.get("runs_with_scalar_end_state_differences"),
            "test_counts": test_counts,
            "failed_or_blocked_suites": failed_suites,
            "monte_carlo_sampled_paths": mc_config.get("executedSamplePaths"),
            "counterfactual_branches": log.get("metrics", {}).get("counterfactuals", {}).get("branch_count"),
            "new_pending_review": research.get("new_pending_review"),
            "metadata_screened_relevant": research.get("metadata_screened_relevant"),
            "approved": research.get("approved"),
            "query_errors": research.get("query_errors"),
            "deck_records": research.get("deck_records"),
            "flags_by_rule": log.get("metrics", {}).get("flags_by_rule"),
            "errors": errors,
        }
        rows.append(row)
        overall_ok = overall_ok and not errors
        print(f"{date}: {'OK' if not errors else 'CHECK'}; runs={actual_runs}; tests={test_counts}; research={research.get('new_pending_review')}; errors={errors}", flush=True)
    fresh_rows = [row for row in rows if row.get("freshly_executed")]
    summary = {
        "schema_version": "1.0.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "scope": {"start": DATES[0], "end": DATES[-1], "fresh_dates": sorted(FRESH)},
        "overall_ok": overall_ok,
        "daily": rows,
        "totals": {
            "daily_logs": len(rows),
            "fresh_daily_logs": len(fresh_rows),
            "nightly_runs_all_days": sum(row.get("nightly_runs") or 0 for row in rows),
            "nightly_runs_fresh_days": sum(row.get("nightly_runs") or 0 for row in fresh_rows),
            "repeat_runs_fresh_days": sum(row.get("repeat_runs_compared") or 0 for row in fresh_rows),
            "monte_carlo_sampled_paths_fresh_days": sum(row.get("monte_carlo_sampled_paths") or 0 for row in fresh_rows),
            "test_stages_passed_all_days": sum(row.get("test_counts", {}).get("passed", 0) for row in rows),
            "test_stages_not_passed_all_days": sum(sum(row.get("test_counts", {}).get(status, 0) for status in ("failed", "blocked", "not_run")) for row in rows),
            "new_pending_review_all_days": sum(row.get("new_pending_review") or 0 for row in rows),
            "metadata_screened_relevant_all_days": sum(row.get("metadata_screened_relevant") or 0 for row in rows),
            "query_errors_all_days": sum(row.get("query_errors") or 0 for row in rows),
            "approved_all_days": sum(row.get("approved") or 0 for row in rows),
        },
        "scope_note": "Structural and repeatability checks do not establish empirical accuracy, causal effects, release availability, or publication.",
    }
    output = WORKSPACE / "daily-recovery-verification.json"
    output.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary["totals"], indent=2), flush=True)
    print(f"Wrote {output}", flush=True)
    return 0 if overall_ok else 1


if __name__ == "__main__":
    sys.exit(main())
