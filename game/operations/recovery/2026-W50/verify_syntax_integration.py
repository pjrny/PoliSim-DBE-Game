#!/usr/bin/env python3
"""Smoke-test the integrated daily batch syntax path against recorded baseline evidence."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path

import run_daily_backlog as daily

WORKSPACE = Path(__file__).resolve().parent
OUT = daily.GAME / "calibration" / "2026-W50" / "optimization"
SMOKE = OUT / "integrated-smoke"


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def statuses(rows):
    return {str(Path(row["path"]).resolve()): row["status"] for row in rows}


def main():
    run = daily.DailyRun("2026-W50-syntax-integration", SMOKE)
    record = daily.run_syntax_checks(run)
    report_path = SMOKE / "syntax-check.json"
    if not report_path.is_file():
        raise SystemExit("Integrated syntax checker did not create its report")
    report = json.loads(report_path.read_text(encoding="utf-8"))
    baseline = json.loads((OUT / "baseline-equivalence.json").read_text(encoding="utf-8"))["results"]
    baseline_map = statuses(baseline)
    integrated_map = statuses(report["results"])
    expected_paths = {str(path.resolve()) for path in daily.syntax_inventory()}
    mismatches = [
        {"path": path, "baseline": baseline_map.get(path), "integrated": integrated_map.get(path)}
        for path in sorted(expected_paths)
        if baseline_map.get(path) != integrated_map.get(path)
    ]
    production_hashes = {}
    production_hash_mismatches = []
    for path, expected in daily.PINS.items():
        actual = daily.sha256(daily.REPO / path)
        production_hashes[path] = {"expected": expected, "actual": actual, "matches": actual == expected}
        if actual != expected:
            production_hash_mismatches.append(path)
    passed = (
        record["exit_code"] == 0 and report["fileCount"] == len(expected_paths)
        and report["failed"] == 0 and set(integrated_map) == expected_paths
        and not mismatches and not production_hash_mismatches
    )
    result = {
        "schema_version": "1.0.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "passed": passed,
        "integrated_command_exit_code": record["exit_code"],
        "integrated_duration_seconds": record["duration_seconds"],
        "file_count": report["fileCount"],
        "expected_file_count": len(expected_paths),
        "failed_files": report["failed"],
        "baseline_status_mismatches": mismatches,
        "production_pin_mismatches": production_hash_mismatches,
        "production_hashes": production_hashes,
        "integrated_orchestrator": {
            "path": str(WORKSPACE / "run_daily_backlog.py"),
            "sha256": daily.sha256(WORKSPACE / "run_daily_backlog.py"),
        },
        "batch_checker": {"path": str(daily.BATCH_SYNTAX_CHECKER), "sha256": daily.sha256(daily.BATCH_SYNTAX_CHECKER)},
        "commands": run.records,
        "scope": "The integrated function was smoke-tested in isolation; daily diagnostics were not rerun and dated evidence was not overwritten.",
    }
    write_json(OUT / "integration-verification.json", result)
    print(json.dumps({key: result[key] for key in ("passed", "integrated_duration_seconds", "file_count", "failed_files", "baseline_status_mismatches", "production_pin_mismatches")}, indent=2))
    raise SystemExit(0 if passed else 1)


if __name__ == "__main__":
    main()
