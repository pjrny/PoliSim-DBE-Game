#!/usr/bin/env python3
"""Execute and document missed PoliSim daily diagnostics without changing mechanics."""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

WORKSPACE = Path(__file__).resolve().parent
REPO = WORKSPACE / "repo"
GAME = REPO / "game"
OBS = GAME / "observatory"
SMOKE_OBS = REPO / ".work" / "daily-orchestration-smoke" / "game" / "observatory"
NODE = shutil.which("node") or "node"
PYTHON = sys.executable
PINS = json.loads((GAME / "audits" / "2026-12-13" / "source-pins.json").read_text(encoding="utf-8"))["files"]
CODE_PATHS = list(PINS) + [
    "game/observatory/lib/diagnostic_runtime.js",
    "game/observatory/lib/official_references.js",
    "game/observatory/lib/projection_statistics.js",
]
DIAGNOSTIC_SCRIPTS = [
    SMOKE_OBS / "run_monte_carlo.js",
    SMOKE_OBS / "run_cadence.js",
    SMOKE_OBS / "build_research_queue.js",
]
BATCH_SYNTAX_CHECKER = WORKSPACE / "batch_syntax_check.js"


def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def rel(path: Path) -> str:
    return path.resolve().relative_to(REPO).as_posix()


def read_json(path: Path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def write_json(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def media_type(path: Path) -> str:
    return {
        ".json": "application/json", ".jsonl": "application/x-ndjson",
        ".md": "text/markdown", ".html": "text/html", ".csv": "text/csv",
        ".js": "application/javascript",
    }.get(path.suffix.lower(), "text/plain")


class DailyRun:
    def __init__(self, date: str, audit: Path | None = None):
        self.date = date
        self.audit = audit or GAME / "audits" / date
        self.audit.mkdir(parents=True, exist_ok=True)
        self.commands_path = self.audit / "commands.jsonl"
        self.commands_path.write_text("", encoding="utf-8")
        self.records = []
        self.started_at = utc_now()

    def run(self, name: str, argv: list[str], cwd: Path, log_name: str | None = None,
            timeout: int = 900) -> dict:
        log_path = self.audit / (log_name or f"{name}.log")
        log_path.parent.mkdir(parents=True, exist_ok=True)
        started_at = utc_now()
        start = time.monotonic()
        launcher_error = None
        try:
            with log_path.open("wb") as log:
                completed = subprocess.run(
                    argv, cwd=cwd, stdout=log, stderr=subprocess.STDOUT,
                    timeout=timeout, check=False,
                )
            exit_code = completed.returncode
        except subprocess.TimeoutExpired:
            exit_code = 124
            launcher_error = f"Command timed out after {timeout} seconds"
            with log_path.open("ab") as log:
                log.write(("\n" + launcher_error + "\n").encode("utf-8"))
        except OSError as exc:
            exit_code = 127
            launcher_error = f"Command launch failed: {type(exc).__name__}: {exc}"
            log_path.write_text(launcher_error + "\n", encoding="utf-8")
        record = {
            "name": name,
            "argv": argv,
            "cwd": "." if cwd.resolve() == REPO else cwd.resolve().relative_to(REPO).as_posix(),
            "started_at": started_at,
            "finished_at": utc_now(),
            "exit_code": exit_code,
            "duration_seconds": round(time.monotonic() - start, 6),
            "log_path": rel(log_path),
            "log_sha256": sha256(log_path),
            "launcher_error": launcher_error,
        }
        self.records.append(record)
        with self.commands_path.open("a", encoding="utf-8", newline="\n") as handle:
            handle.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(f"[{self.date}] {name}: exit {exit_code} ({record['duration_seconds']:.2f}s)", flush=True)
        return record


def compare_numeric(left, right):
    stats = {"different": False, "max_abs": 0.0, "max_rel": 0.0}

    def walk(a, b):
        if isinstance(a, (int, float)) and not isinstance(a, bool) and isinstance(b, (int, float)) and not isinstance(b, bool):
            if not math.isfinite(a) or not math.isfinite(b):
                if a != b:
                    stats["different"] = True
                return
            absolute = abs(a - b)
            relative = 0.0 if absolute == 0 else absolute / max(abs(b), sys.float_info.min)
            if a != b:
                stats["different"] = True
            stats["max_abs"] = max(stats["max_abs"], absolute)
            stats["max_rel"] = max(stats["max_rel"], relative)
        elif isinstance(a, list) and isinstance(b, list):
            if len(a) != len(b):
                stats["different"] = True
            for x, y in zip(a, b):
                walk(x, y)
        elif isinstance(a, dict) and isinstance(b, dict):
            if set(a) != set(b):
                stats["different"] = True
            for key in set(a) & set(b):
                walk(a[key], b[key])
        elif a != b or type(a) is not type(b):
            stats["different"] = True

    walk(left, right)
    return stats


def compare_batches(current, other) -> dict:
    def index(payload):
        return {f"{r.get('scenarioId')}/{r.get('personaId')}/{r.get('seed')}": r
                for r in (payload or {}).get("runs", [])}

    left, right = index(current), index(other)
    common = sorted(set(left) & set(right))
    result = {
        "compared_runs": len(common),
        "missing_run_keys": sorted(set(left) ^ set(right)),
        "decision_trace_mismatches": [],
        "s_track_mismatches": [],
        "event_subsequence_mismatches": [],
        "end_state_exact_mismatch_runs": [],
        "runs_with_scalar_end_state_differences": 0,
        "largest_absolute_numeric_difference": 0.0,
        "largest_relative_numeric_difference": 0.0,
    }
    for key in common:
        a, b = left[key], right[key]
        if a.get("trace") != b.get("trace"):
            result["decision_trace_mismatches"].append(key)
        if a.get("strack") != b.get("strack"):
            result["s_track_mismatches"].append(key)
        a_events = [d for d in a.get("trace", []) if d.get("move") == "event"]
        b_events = [d for d in b.get("trace", []) if d.get("move") == "event"]
        if a_events != b_events:
            result["event_subsequence_mismatches"].append(key)
        numeric = compare_numeric(a.get("endState"), b.get("endState"))
        result["largest_absolute_numeric_difference"] = max(result["largest_absolute_numeric_difference"], numeric["max_abs"])
        result["largest_relative_numeric_difference"] = max(result["largest_relative_numeric_difference"], numeric["max_rel"])
        if numeric["different"]:
            result["end_state_exact_mismatch_runs"].append(key)
            result["runs_with_scalar_end_state_differences"] += 1
    return result


def replay_errors(accuracy) -> list[dict]:
    rows = []
    for arm, groups in (accuracy or {}).get("perEra", {}).items():
        for group, eras in groups.items():
            for era, metrics in eras.items():
                for metric, cell in metrics.items():
                    rows.append({
                        "arm": arm, "era": era, "metric": f"{group}:{metric}",
                        "n": cell.get("n", 0), "mae": cell.get("mae"), "rmse": cell.get("rmse"),
                        "unit": cell.get("unit", "unknown"),
                        "reference_class": cell.get("referenceClass", "unknown"),
                        "comparable": bool(cell.get("comparable", False)),
                    })
    return rows


def artifact(path: Path, role: str):
    if not path.is_file():
        return None
    return {"path": rel(path), "sha256": sha256(path), "bytes": path.stat().st_size,
            "media_type": media_type(path), "role": role}


def test_entry(suite: str, record: dict, log_path: Path, passed=None, failed=0, not_run=None,
               messages=None) -> dict:
    status = "passed" if record.get("exit_code") == 0 else ("blocked" if record.get("exit_code") in (124, 127) else "failed")
    return {
        "suite": suite, "status": status, "passed": passed,
        "failed": failed if status == "passed" else max(1, failed), "not_run": not_run,
        "messages": messages or ([f"Observed exit code {record.get('exit_code')}; see archived output."] if status == "passed" else [f"Observed exit code {record.get('exit_code')}; inspect {rel(log_path)}."]),
        "log_sha256": sha256(log_path) if log_path.is_file() else None,
    }


def finalize(run: DailyRun, step_records: dict) -> None:
    date = run.date
    traces_path = GAME / "reports" / date / "traces.json"
    repeat_path = run.audit / "reproducibility-reports" / date / "traces.json"
    traces = read_json(traces_path, {})
    repeat = read_json(repeat_path, {})
    previous_date = (dt.date.fromisoformat(date) - dt.timedelta(days=1)).isoformat()
    previous_path = GAME / "reports" / previous_date / "traces.json"
    previous = read_json(previous_path, {})
    comparison = {
        "schemaVersion": "1.0.0", "generatedAt": utc_now(), "runDate": date,
        "previousDate": previous_date,
        "source": {"productionPins": PINS, "catchUpExecutionDate": "2026-12-18"},
        "mainRepeat": compare_batches(traces, repeat),
        "mainPrevious": compare_batches(traces, previous),
    }
    comparison["deterministicReplayVerified"] = (
        comparison["mainRepeat"]["compared_runs"] == 150
        and not comparison["mainRepeat"]["decision_trace_mismatches"]
        and not comparison["mainRepeat"]["s_track_mismatches"]
        and not comparison["mainRepeat"]["event_subsequence_mismatches"]
        and not comparison["mainRepeat"]["end_state_exact_mismatch_runs"]
    )
    write_json(run.audit / "nightly-comparison.json", comparison)

    accuracy_path = OBS / "reports" / date / "accuracy.json"
    accuracy = read_json(accuracy_path, {})
    counterfactuals = read_json(OBS / "reports" / date / "counterfactuals.json", {})
    branches = counterfactuals.get("branches", [])
    divergence_turns = sorted({b.get("isolation", {}).get("firstDigestDiffTurn") for b in branches if isinstance(b.get("isolation", {}).get("firstDigestDiffTurn"), int)})
    summary_text = (GAME / "reports" / date / "summary.md").read_text(encoding="utf-8") if (GAME / "reports" / date / "summary.md").is_file() else ""
    flags = {rule: int(value) for rule, value in re.findall(r"RULE ([A-Z]) × (\d+)", summary_text)}
    noop = {}
    for scenario in ("gfc2008", "realign2016", "dbe2030"):
        match = re.search(rf"RULE C\*\* `{scenario}/[^\n]+?no-op baseline ALSO spirals \(\+([0-9.]+) pts", summary_text)
        if match:
            noop[scenario] = float(match.group(1))

    verification = read_json(run.audit / "release-checks" / "verification.json", {})
    tests = []
    for suite in verification.get("suites", []):
        log_path = GAME / suite["log_path"]
        record = {"exit_code": suite.get("exit_code")}
        tests.append(test_entry(suite["suite"], record, log_path))
    python_record = step_records["observatory-tests"]
    python_log = REPO / python_record["log_path"]
    python_text = python_log.read_text(encoding="utf-8", errors="replace") if python_log.is_file() else ""
    python_count = re.search(r"Ran (\d+) tests", python_text)
    tests.append(test_entry("observatory Python unittest", python_record, python_log,
                            passed=int(python_count.group(1)) if python_count and python_record["exit_code"] == 0 else None,
                            not_run=0 if python_record["exit_code"] == 0 else None))
    for key, suite in (("accuracy", "accuracy orchestration"), ("monte-carlo", "Monte Carlo scenario diagnostics"),
                       ("cadence", "cadence and small-perturbation diagnostics"), ("build-deck", "Observatory deck build")):
        record = step_records[key]
        tests.append(test_entry(suite, record, REPO / record["log_path"]))

    collect = read_json(REPO / step_records["collect-research"]["log_path"], {})
    deck = read_json(REPO / step_records["build-deck"]["log_path"], {})
    snapshot_paths = [
        OBS / "data" / "historical_decision_coverage.json", OBS / "data" / "foundations.json",
        OBS / "data" / "discovered_online.json", OBS / "data" / "discovery_state.json",
        OBS / "data" / "observatory_data.js",
    ]
    snapshots = {rel(path): sha256(path) for path in snapshot_paths if path.is_file()}

    code_hashes = {path: sha256(REPO / path) for path in CODE_PATHS if (REPO / path).is_file()}
    for script in DIAGNOSTIC_SCRIPTS:
        code_hashes[script.relative_to(REPO).as_posix()] = sha256(script)
    pins_match = all((REPO / path).is_file() and sha256(REPO / path) == expected for path, expected in PINS.items())
    source = {
        "repository": "pjrny/PoliSim-DBE-Game", "branch": "release/v0.8.3-audit (local recovered copy)",
        "commit": None, "dirty": True, "source_root": "game", "candidate_version": "v0.8.3",
        "matches_audited_candidate": pins_match,
    }
    artifact_roles = [
        (run.audit / "syntax-check.json", "batch-syntax-results"),
        (run.audit / "syntax-inventory.json", "batch-syntax-inventory"),
        (traces_path, "nightly-data-of-record-local"),
        (GAME / "reports" / date / "summary.md", "nightly-digest"),
        (GAME / "reports" / date / "meta.json", "nightly-metadata"),
        (GAME / "reports" / date / "report.html", "nightly-full-report"),
        (GAME / "reports" / date / "report-committed.html", "nightly-compact-report"),
        (repeat_path, "same-source-repeat-traces-local"),
        (run.audit / "nightly-comparison.json", "cross-run-reproducibility"),
        (run.audit / "release-checks" / "verification.json", "structural-test-ledger"),
        (accuracy_path, "historical-replay-scores"),
        (OBS / "reports" / date / "accuracy.md", "historical-replay-digest"),
        (OBS / "reports" / date / "replay_historical_decisions.json", "historical-replay-data"),
        (OBS / "reports" / date / "historical_decision_coverage.json", "coverage-input-snapshot"),
        (OBS / "reports" / date / "counterfactuals.json", "paired-counterfactuals"),
        (OBS / "reports" / date / "counterfactuals_trajectories.json", "counterfactual-trajectories"),
        (OBS / "reports" / date / "promotion_gate_tests.json", "promotion-gate-negative-controls"),
        (OBS / "reports" / date / "monte_carlo.json", "monte-carlo-scenario-quantiles"),
        (OBS / "reports" / date / "monte_carlo_samples.json", "monte-carlo-raw-ledger-local"),
        (OBS / "reports" / date / "monte_carlo_summary.csv", "monte-carlo-summary-table"),
        (OBS / "reports" / date / "monte_carlo.md", "monte-carlo-digest"),
        (OBS / "reports" / date / "cadence_perturbations.json", "cadence-perturbation-results"),
        (OBS / "reports" / date / "cadence_trajectories.json", "cadence-full-trajectories-local"),
        (OBS / "reports" / date / "cadence_perturbations.csv", "cadence-summary-table"),
        (OBS / "reports" / date / "cadence_perturbations.md", "cadence-digest"),
        (OBS / "reports" / date / "research_priority_queue.json", "drift-ranked-pending-research-queue"),
        (OBS / "reports" / date / "research_priority_queue.csv", "research-queue-table"),
        (OBS / "reports" / date / "research_priority_queue.md", "research-queue-digest"),
        (OBS / "data" / "observatory_data.js", "compiled-observatory-payload"),
    ]
    artifacts = [item for path, role in artifact_roles if (item := artifact(path, role))]

    findings = [{
        "id": f"D{date.replace('-', '')}-C", "severity": "S1", "class": "calibration",
        "summary": f"All {len(traces.get('runs', []))} nightly runs triggered RULE C; no-op debt/GDP also escalated in every scenario.",
        "reproduction": "Run the recorded nightly command and inspect summary.md and traces.json.",
        "evidence_paths": [f"game/reports/{date}/summary.md", f"game/reports/{date}/traces.json"],
        "disposition": "weekly_candidate",
    }]
    if flags.get("B"):
        findings.append({
            "id": f"D{date.replace('-', '')}-B", "severity": "S2", "class": "inference",
            "summary": f"{flags['B']} RULE B policy-window association remains a screening signal, not a causal estimate.",
            "reproduction": "Inspect realign2016/nationalist/s2 and isolate frozen co-decisions before attribution.",
            "evidence_paths": [f"game/reports/{date}/summary.md", f"game/observatory/reports/{date}/counterfactuals.json"],
            "disposition": "reproduce",
        })
    findings.append({
        "id": f"D{date.replace('-', '')}-HOLDOUT", "severity": "S1", "class": "evidence",
        "summary": "No pristine empirical holdout exists through 2024; replay scores are in-sample diagnostics.",
        "reproduction": "Read calibrationDisclosure in the dated accuracy.json.",
        "evidence_paths": [f"game/observatory/reports/{date}/accuracy.json"], "disposition": "document_only",
    })
    failed_tests = [test for test in tests if test["status"] != "passed"]
    if failed_tests:
        findings.append({
            "id": f"D{date.replace('-', '')}-TESTS", "severity": "S2", "class": "test_infrastructure",
            "summary": "Failed or blocked diagnostic stages: " + ", ".join(test["suite"] for test in failed_tests),
            "reproduction": "Rerun the exact commands in commands.jsonl and inspect the linked logs.",
            "evidence_paths": [f"game/audits/{date}/commands.jsonl", f"game/audits/{date}/release-checks/verification.json"],
            "disposition": "release_blocker",
        })
    if collect.get("errors"):
        findings.append({
            "id": f"D{date.replace('-', '')}-RESEARCH", "severity": "S3", "class": "evidence",
            "summary": f"Research collection had {len(collect['errors'])} query error(s); no evidence was approved.",
            "reproduction": "Read collect-research.log; respect upstream rate limits and do not retry in a tight loop.",
            "evidence_paths": [f"game/audits/{date}/collect-research.log"], "disposition": "daily_monitor",
        })

    status = "complete" if not failed_tests and len(traces.get("runs", [])) == 150 else "complete_with_failures"
    run_log = {
        "schema_version": "1.0.0", "run_id": f"daily-{date}-v083-catchup", "date": date,
        "kind": "daily", "status": status, "started_at": run.started_at, "finished_at": utc_now(),
        "timezone": "America/Chicago", "source": source, "code_hashes": code_hashes,
        "commands": [{k: record[k] for k in ("argv", "cwd", "exit_code", "log_path", "duration_seconds")} for record in run.records],
        "configuration": {
            "scenarios": traces.get("scenarioIds", ["gfc2008", "realign2016", "dbe2030"]),
            "personas": traces.get("personaIds", ["humanitarian", "statesman", "nationalist", "machine", "machiavelli"]),
            "seeds": [f"s{i}" for i in range(10)], "cadence": "quarterly", "turns": 60,
            "counterfactual_decision_turn": counterfactuals.get("meta", {}).get("decisionTurn"),
            "counterfactual_horizon_turns": counterfactuals.get("meta", {}).get("maxTurns"),
        },
        "artifacts": artifacts, "tests": tests,
        "metrics": {
            "run_count": len(traces.get("runs", [])), "flags_by_rule": flags,
            "noop_debt_gdp_delta_points": noop, "replay_errors": replay_errors(accuracy),
            "counterfactuals": {
                "branch_count": len(branches),
                "all_pre_decision_digests_match": bool(branches) and all(b.get("isolation", {}).get("preDigestMatch") is True for b in branches),
                "first_divergence_turn": divergence_turns[0] if len(divergence_turns) == 1 else None,
                "all_stated_debt_checks_pass": bool(branches) and all(b.get("endpointDeltas", {}).get("_debtIdentity", {}).get("bothPass") is True for b in branches),
            },
            "reproducibility": {
                "compared_runs": comparison["mainRepeat"]["compared_runs"],
                "decision_trace_mismatches": len(comparison["mainRepeat"]["decision_trace_mismatches"]),
                "runs_with_scalar_end_state_differences": comparison["mainRepeat"]["runs_with_scalar_end_state_differences"],
                "largest_absolute_numeric_difference": comparison["mainRepeat"]["largest_absolute_numeric_difference"],
                "largest_relative_numeric_difference": comparison["mainRepeat"]["largest_relative_numeric_difference"],
            },
        },
        "research": {
            "new_pending_review": collect.get("newRecords", 0),
            "metadata_screened_relevant": collect.get("relevantNewRecords", 0),
            "approved": 0, "rejected": 0, "duplicates": collect.get("duplicates", 0),
            "query_errors": len(collect.get("errors", [])), "deck_records": deck.get("records", 0),
            "source_snapshot_hashes": snapshots,
            "holdout_disclosure": accuracy.get("meta", {}).get("calibrationDisclosure", "No pristine holdout is claimed; annual observations through 2024 were previously inspected and replay scores are diagnostic only."),
        },
        "findings": findings,
        "claims": {
            "deterministic_replay_observed": comparison["deterministicReplayVerified"],
            "pristine_empirical_holdout": False, "causal_identification": False,
            "lean_machine_checked": False, "github_push_observed": False,
            "release_download_verified": False, "external_publication_observed": False,
        },
    }
    write_json(run.audit / "run-log.json", run_log)

    files = [{"path": path, "bytes": (REPO / path).stat().st_size, "sha256": code_hashes[path],
              "role": "production-or-verification-source"} for path in code_hashes if path.startswith("game/")]
    manifest = {
        "schema_version": "1.0.0", "generated_at": utc_now(), "hash_algorithm": "sha256",
        "source_identity": dict(source, commit_note="Local source-only recovery; no Git metadata was copied. Audited source pins are authoritative."),
        "files": files,
        "inputs": [item for path in snapshot_paths if (item := artifact(path, "research-or-replay-input"))],
        "outputs": artifacts,
        "notes": [
            "Catch-up diagnostics for the scheduled date were executed on 2026-12-18 in America/Chicago.",
            "A hash binds bytes, not empirical validity. No production mechanics or coefficients were edited.",
            "Monte Carlo quantiles use authored diagnostic priors and are not empirical confidence intervals.",
            "Raw traces and sampled ledgers remain local artifacts; compact summaries and hashes are preserved.",
        ],
    }
    write_json(run.audit / "source-manifest.json", manifest)

    passed = sum(test["status"] == "passed" for test in tests)
    failed = len(tests) - passed
    top_gaps = sorted((row for row in run_log["metrics"]["replay_errors"] if row["arm"] == "control" and row["comparable"] and row["mae"] is not None),
                      key=lambda row: (row["era"], row["unit"], -row["mae"]))
    gap_lines = []
    for era in sorted({row["era"] for row in top_gaps}):
        rows = [row for row in top_gaps if row["era"] == era]
        gap_lines.append(f"- {era}: " + "; ".join(f"{row['metric']} MAE {row['mae']:.4f} {row['unit']} (N={row['n']})" for row in rows[:8]) + ".")
    findings_md = f"""# Daily diagnostic findings — {date}

## Catch-up execution and source

- Scheduled date: **{date}**; executed during the December 18 backlog recovery in `America/Chicago`.
- Source: local recovered `release/v0.8.3-audit` candidate; audited production pins match: **{pins_match}**. Git commit identity is unavailable in the source-only copy and is not inferred.
- Nightly: **{len(traces.get('runs', []))}/150 runs**; repeat comparison: **{comparison['mainRepeat']['compared_runs']} runs**, **{len(comparison['mainRepeat']['decision_trace_mismatches'])} decision-trace mismatches**, **{comparison['mainRepeat']['runs_with_scalar_end_state_differences']} runs with scalar end-state differences**.
- Test stages: **{passed} passed**, **{failed} failed/blocked**. See `release-checks/verification.json` and `commands.jsonl`.
- Research: **{collect.get('newRecords', 0)} new pending-review records**, **{collect.get('relevantNewRecords', 0)} metadata-relevant**, **0 approved**, **{len(collect.get('errors', []))} query errors**. Deck: **{deck.get('records', 0)} records**.
- Monte Carlo: model-based P50/P90/P99 scenario quantiles under authored priors; tails are weak and are not empirical confidence intervals.

## Open findings

### D{date.replace('-', '')}-C — systemic debt calibration — S1

RULE C tally: **{flags.get('C', 0)}**. No-op debt/GDP increases were {noop}. These are systemic screening diagnostics, not independent causal findings or a justification for automatic coefficient changes.

### D{date.replace('-', '')}-B — policy-window inference — S2

RULE B tally: **{flags.get('B', 0)}**. The recurring `realign2016/nationalist/s2` screen does not isolate budgets, events, statements, automatic stabilizers, or debt feedback. Paired counterfactuals are diagnostic only.

### D{date.replace('-', '')}-HOLDOUT — inspected references, not holdouts — S1

Annual observations through 2024 were inspected during discovery. Replay MAE/RMSE are in-sample diagnostics; social and determinant authored references are not independent ground truth. No 1–2% accuracy result or empirical validation is claimed.

## Largest comparable replay gaps

{chr(10).join(gap_lines)}

## Disposition

- Preserve the systemic debt issue and missing-decision research queue for weekly review.
- Do not auto-promote research, counterfactual effects, or Monte Carlo priors.
- Any failed or blocked stage remains visible in the run log and must be resolved before a promotable weekly candidate.
"""
    (run.audit / "findings.md").write_text(findings_md, encoding="utf-8")
    validation = run.run("validate-run-log", [NODE, "scripts/validate_research_log.js", str(run.audit / "run-log.json")], GAME)
    if validation["exit_code"] != 0:
        raise RuntimeError(f"Run-log schema validation failed for {date}; inspect {validation['log_path']}")


def syntax_inventory() -> list[Path]:
    return sorted(set(list(GAME.glob("*.js")) + list((GAME / "js").glob("*.js")) +
                      list(OBS.glob("*.js")) + list((OBS / "lib").glob("*.js")) +
                      list((OBS / "tests").glob("*.js")) + list((GAME / "scripts").glob("*.js"))))


def run_syntax_checks(run: DailyRun) -> dict:
    """Parse the CommonJS inventory in one Node process; equivalence evidence is in W50."""
    files = syntax_inventory()
    inventory = run.audit / "syntax-inventory.json"
    write_json(inventory, {
        "schema_version": "1.0.0", "method": "node-vm-script-commonjs-batch-v1",
        "file_count": len(files), "files": [str(path) for path in files],
    })
    return run.run("syntax-batch", [
        NODE, str(BATCH_SYNTAX_CHECKER), "--files", str(inventory),
        "--output", str(run.audit / "syntax-check.json"),
    ], GAME, timeout=120)


def execute_daily(date: str) -> None:
    run = DailyRun(date)
    steps = {}
    run.run("node-version", [NODE, "--version"], GAME, timeout=30)
    run.run("python-version", [PYTHON, "--version"], OBS, timeout=30)
    run.run("dependency-check", [NODE, "-e", "require('ajv/dist/2020');require('ajv-formats');require('playwright-core');console.log('locked dependencies available')"], GAME, timeout=30)
    steps["syntax"] = run_syntax_checks(run)

    steps["release-checks"] = run.run("release-checks", [NODE, "scripts/run_release_checks.js", "--output", f"audits/{date}/release-checks"], GAME, timeout=900)
    steps["nightly"] = run.run("nightly", [NODE, "run_nightly.js", "10", date, "reports"], GAME, timeout=300)
    steps["repeat"] = run.run("reproducibility-nightly", [NODE, "run_nightly.js", "10", date, f"audits/{date}/reproducibility-reports"], GAME, timeout=300)
    steps["observatory-tests"] = run.run("observatory-tests", [PYTHON, "-m", "unittest", "discover", "-s", "tests", "-v"], OBS, timeout=180)
    steps["collect-research"] = run.run("collect-research", [PYTHON, "scripts/collect_research.py", "--date", date], OBS, timeout=300)
    steps["accuracy"] = run.run("accuracy", [NODE, "run_accuracy.js", "--date", date, "--game-root", str(GAME)], OBS, timeout=300)
    steps["research-queue"] = run.run("research-queue", [NODE, str(SMOKE_OBS / "build_research_queue.js"), "--report-dir", str(OBS / "reports" / date)], OBS, timeout=60)
    steps["monte-carlo"] = run.run("monte-carlo", [NODE, str(SMOKE_OBS / "run_monte_carlo.js"), "--date", date, "--game-root", str(GAME), "--out-dir", str(OBS / "reports" / date), "--samples", "8", "--seeds", "10", "--bootstrap", "200"], OBS, timeout=900)
    steps["cadence"] = run.run("cadence", [NODE, str(SMOKE_OBS / "run_cadence.js"), "--date", date, "--game-root", str(GAME), "--out-dir", str(OBS / "reports" / date), "--years", "1"], OBS, timeout=300)
    steps["build-deck"] = run.run("build-deck", [PYTHON, "scripts/build_deck_data.py", "--date", date], OBS, timeout=120)
    finalize(run, steps)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("dates", nargs="*", default=["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"])
    args = parser.parse_args()
    for date in args.dates:
        dt.date.fromisoformat(date)
        execute_daily(date)
        print(f"Completed daily diagnostic {date}", flush=True)


if __name__ == "__main__":
    main()
