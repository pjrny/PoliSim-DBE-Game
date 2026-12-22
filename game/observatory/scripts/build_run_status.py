#!/usr/bin/env python3
"""Build downloadable daily evidence inventory and the incomplete weekly balance.

Artifacts are listed only after they exist and pass JSON parsing. Raw samples and
full trajectories stay separate from the compact browser payload. Self-referential
manifest rows deliberately omit their own byte count and digest.
"""
import argparse
import csv
import datetime as dt
import hashlib
import io
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT.parent


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def artifact(root, path, label=None):
    relative = path.relative_to(root).as_posix()
    return {"label": label or path.name, "url": relative, "bytes": path.stat().st_size, "sha256": digest(path), "verifiedOnDisk": True}


def self_omitted(root, path, label=None):
    row = artifact(root, path, label) if path.exists() else {"label": label or path.name, "url": path.relative_to(root).as_posix(), "verifiedOnDisk": False}
    row.update({"bytes": None, "sha256": None, "selfHashOmitted": True, "selfSizeOmitted": True, "verifiedOnDisk": True})
    return row


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", default=dt.date.today().isoformat())
    args = parser.parse_args()
    directory = ROOT / "reports" / args.date
    required = {
        "accuracy": "accuracy.json", "replay": "replay_historical_decisions.json",
        "counterfactuals": "counterfactuals.json", "monteCarlo": "monte_carlo.json",
        "cadence": "cadence_perturbations.json", "researchQueue": "research_priority_queue.json"
    }
    data = {key: load(directory / filename) for key, filename in required.items()}
    nightly_dir = GAME / "reports" / args.date
    nightly_meta = load(nightly_dir / "meta.json") if (nightly_dir / "meta.json").exists() else None
    records = []
    upstream_ledger = GAME / "reports/calibration-ledger.jsonl"
    if upstream_ledger.exists():
        for line in upstream_ledger.read_text(encoding="utf-8").splitlines():
            if line.strip():
                record = json.loads(line)
                if record.get("date") == args.date:
                    records.append(record)
    nightly_ledger_count = len(records)
    (directory / "nightly-ledger.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in records), encoding="utf-8")
    for source, target in [("summary.md", "nightly-summary.md"), ("report-committed.html", "nightly-report.html"), ("meta.json", "nightly-meta.json")]:
        if (nightly_dir / source).exists():
            shutil.copyfile(nightly_dir / source, directory / target)
    shutil.copyfile(ROOT / "data/external_events.json", directory / "external-events.json")

    mc = data["monteCarlo"]
    cadence = data["cadence"]
    replay = data["replay"]
    cf = data["counterfactuals"]
    queue = data["researchQueue"]
    accuracy = data["accuracy"]
    native_gaps = []
    # Native units are never ranked against one another. Keep the recent era in
    # metric order; the separate research queue supplies within-metric ratios.
    metrics = accuracy["perEra"]["control"]["fred"].get("2017-2024", {})
    for metric in sorted(metrics):
        score = metrics[metric]
        if score.get("n"):
            native_gaps.append({"era": "2017-2024", "metric": metric, "mae": score["mae"], "rmse": score["rmse"], "n": score["n"], "unit": score["unit"], "comparable": score["comparable"]})
    gates = {
        "nightlyAvailable": nightly_meta is not None,
        "replayHarnessPassed": replay.get("harnessAssertions", {}).get("passed") is True,
        "counterfactualBranches": cf.get("meta", {}).get("branchCount", len(cf.get("branches", []))),
        "productionSourcesUnchanged": mc["sourceIntegrity"]["productionSourcesUnchanged"] and cadence["gates"]["productionSourcesUnchanged"],
        "calibrationRestored": mc["sourceIntegrity"]["calibrationRestored"] and cadence["gates"]["calibrationRestored"],
        "cadenceRepeatabilityPassed": cadence["gates"]["repeatabilityPassed"],
        "cadenceDebtIdentityPassed": cadence["gates"]["debtIdentityPassed"],
        "oneToTwoPercentErrorAchieved": False,
        "campaignPartyVoterDriftMeasured": False,
        "mechanicsPromoted": False,
        "weeklyRegressionOrCausalAttributionCompleted": False
    }
    status = "diagnostics_complete_empirical_and_weekly_gates_blocked" if all(gates[key] for key in ["nightlyAvailable", "replayHarnessPassed", "productionSourcesUnchanged", "calibrationRestored", "cadenceRepeatabilityPassed", "cadenceDebtIdentityPassed"]) else "diagnostic_gate_failure"
    generated_at = dt.datetime.now(dt.timezone.utc).isoformat()
    daily = {
        "schemaVersion": 1, "date": args.date, "generatedAt": generated_at, "status": status,
        "disclosure": "Diagnostics are complete only for the listed artifacts. Inspected through-2024 observations are not holdouts; Monte Carlo tails are conditional scenario quantiles; no production mechanics were promoted.",
        "nightly": {**(nightly_meta or {"runCount": 0, "flags": 0}), "datedLedgerEntries": nightly_ledger_count, "source": "existing dated nightly batch; not re-executed by this inventory builder"},
        "replay": {"arms": 2, "calendar": "GFC control and bounded proxy through 2024 Q4; GFC 2008–2016 N=9 and Realignment 2017–2024 N=8 summaries", "harnessAssertions": replay.get("harnessAssertions"), "coverage": replay.get("meta", {}).get("coverageSummary")},
        "monteCarlo": mc["configuration"], "cadence": cadence["executionCounts"], "cadenceGates": cadence["gates"],
        "research": {"metricRequests": len(queue["metricResearchRequests"]), "determinantMappingRequests": len(queue["determinantMappingRequests"]), "historicalCoverageGaps": len(queue["historicalDecisionCoverageGaps"]), "allPendingReview": True, "reviewedTargetsAdded": 0},
        "largestNativeUnitGaps": native_gaps,
        "nativeUnitGapBasis": "2017–2024 control MAE/RMSE in each metric's own unit, sorted by metric identifier only; magnitudes are not compared across units.",
        "campaignPartyVoters": {"status": "not_measured", "reason": "No validated like-for-like mapping to observed party/voter outcomes; campaign/party/voter drift is not claimed."},
        "unsupportedClaims": ["1–2% historical error achieved", "validated all-decisions historical replay", "empirical confidence intervals or posterior probabilities", "causal effects from paired within-engine branches", "validated voter-drift measurement"],
        "gates": gates
    }

    week_dates = [(dt.date(2026, 12, 8) + dt.timedelta(days=i)).isoformat() for i in range(7)]
    days = []
    for date in week_dates:
        path = ROOT / "reports" / date
        available = date == args.date or (path / "daily_status.json").exists()
        historical = (path / "accuracy.json").exists()
        days.append({"date": date, "status": "complete" if available else "historical_accuracy_only" if historical else "missing", "dailyStatusAvailable": available, "historicalAccuracyAvailable": historical})
    weekly = {
        "schemaVersion": 1, "weekId": "2026-W50", "window": {"start": "2026-12-08", "end": "2026-12-14"},
        "generatedAt": generated_at, "status": "blocked_incomplete_daily_inputs", "days": days,
        "availableDailyRuns": sum(d["dailyStatusAvailable"] for d in days), "missingDailyRuns": sum(not d["dailyStatusAvailable"] for d in days),
        "nextEligibleFullReview": "2026-12-15",
        "cadenceEvidence": {"sourceDate": args.date, "comparisons": len(cadence["comparisons"]), "perturbations": len(cadence["perturbations"]), "status": "exploratory_only"},
        "regression": {"status": "not_executed", "reason": "There is no complete set of independent daily treatments or exogenous historical identification. Paired branches are not causal regression."},
        "optimizationAndPromotion": {"status": "not_executed", "productionChanges": 0, "reason": "No candidate passed the multi-era, cadence, debt-identity, policy-behavior, counterfactual and disclosed-holdout gates."},
        "legalFormalConformance": {"externalLegalTaxGate": "not_applicable_no_legal_or_tax_mechanics_changed", "empiricalCalibration": "separate_and_not_proven"},
        "interpretation": "A blocked weekly review, not a weekly optimization success. Missing days remain missing rather than backfilled with invented runs."
    }
    write_json(directory / "weekly_balance_2026-W50.json", weekly)
    weekly_md = ["# Weekly balance — 2026-W50", "", "**Blocked: incomplete daily inputs.**", "", "| Date | Status |", "|---|---|"] + [f"| {d['date']} | {d['status']} |" for d in days]
    weekly_md += ["", f"Complete daily records: {weekly['availableDailyRuns']}; missing or incomplete: {weekly['missingDailyRuns']}. Next eligible full review: 2026-12-15.", "", "Cadence and small-perturbation evidence is exploratory only. No causal regression, weekly optimization, or mechanics promotion was executed."]
    (directory / "weekly_balance_2026-W50.md").write_text("\n".join(weekly_md) + "\n", encoding="utf-8")
    ledger = [{"type": "daily_evidence", "date": args.date, "status": status, "runCounts": {"nightly": daily["nightly"]["runCount"], "monteCarloSamples": mc["configuration"]["executedSamplePaths"], "cadencePaths": cadence["executionCounts"]["executedPaths"]}, "productionChanges": 0}, {"type": "weekly_balance", "weekId": "2026-W50", "status": weekly["status"], "availableDailyRuns": weekly["availableDailyRuns"], "missingDailyRuns": weekly["missingDailyRuns"]}]
    (directory / "evidence_ledger.jsonl").write_text("".join(json.dumps(row, separators=(",", ":")) + "\n" for row in ledger), encoding="utf-8")

    artifact_names = [
        "daily_status.json", "daily_status.md", "ledger-index.csv", "evidence_ledger.jsonl",
        "weekly_balance_2026-W50.json", "weekly_balance_2026-W50.md", "external-events.json",
        "accuracy.json", "accuracy.md", "replay_historical_decisions.json", "historical_decision_coverage.json",
        "counterfactuals.json", "counterfactuals_trajectories.json", "promotion_gate_tests.json",
        "monte_carlo.json", "monte_carlo_samples.json", "monte_carlo_summary.csv", "monte_carlo.md",
        "cadence_perturbations.json", "cadence_perturbations.csv", "cadence_perturbations.md", "cadence_trajectories.json",
        "research_priority_queue.json", "research_priority_queue.csv", "research_priority_queue.md",
        "nightly-summary.md", "nightly-report.html", "nightly-meta.json", "nightly-ledger.jsonl",
        "formal-verification.json", "monte_carlo_reproduction.json"
    ]
    formal_verification = GAME / "formal/verification/lean-verification.json"
    if formal_verification.exists():
        shutil.copyfile(formal_verification, directory / "formal-verification.json")

    md = ["# Daily evidence ledger — " + args.date, "", "**Status: " + status + "**", "",
          f"Nightly: {daily['nightly']['runCount']} runs, {daily['nightly']['flags']} flags; dated ledger entries: {nightly_ledger_count}.",
          f"Monte Carlo: {mc['configuration']['executedSamplePaths']} sampled persona paths across {mc['configuration']['executedCells']} cells, plus {mc['configuration']['internalNoOpBaselinePathsAlsoExecuted']} internal no-op baselines.",
          f"Cadence/perturbations: {cadence['executionCounts']['executedPaths']} executed paths; {cadence['executionCounts']['repeatPairs']} repeat pairs.",
          f"Research: {len(queue['metricResearchRequests'])} metric + {len(queue['determinantMappingRequests'])} determinant requests; all pending review.", "",
          "## Native-unit gaps — 2017–2024 control", "", "Metrics are listed in identifier order, not ranked across incompatible units.", "", "| Metric | N | MAE | Unit |", "|---|---:|---:|---|"]
    md += [f"| {r['metric']} | {r['n']} | {r['mae']:.6f} | {r['unit']} |" for r in native_gaps]
    md += ["", "The 1–2% target is **not achieved or established**. Voter drift is **not measured**. No mechanics were promoted.", "", "## Verified downloads", ""]
    md += [f"- [{name}]({name})" for name in artifact_names if (directory / name).exists() or name == "ledger-index.csv"]
    (directory / "daily_status.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    artifacts = []
    for name in artifact_names:
        path = directory / name
        if name in ("daily_status.json", "ledger-index.csv"):
            if path.exists() or name == "ledger-index.csv":
                artifacts.append(self_omitted(ROOT, path))
        elif path.exists():
            if path.suffix == ".json":
                load(path)
            artifacts.append(artifact(ROOT, path))
    daily["artifacts"] = artifacts
    write_json(directory / "daily_status.json", daily)

    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["date", "artifact", "url", "bytes", "sha256"])
    for row in artifacts:
        writer.writerow([args.date, row["label"], row["url"], "" if row["bytes"] is None else row["bytes"], row["sha256"] or "self-hash-omitted"])
    (directory / "ledger-index.csv").write_text(output.getvalue(), encoding="utf-8")
    for row in daily["artifacts"]:
        if row["url"].endswith("ledger-index.csv"):
            row.update({"bytes": (directory / "ledger-index.csv").stat().st_size, "sha256": digest(directory / "ledger-index.csv"), "verifiedOnDisk": True, "selfHashOmitted": False, "selfSizeOmitted": False})
    write_json(directory / "daily_status.json", daily)
    for row in daily["artifacts"]:
        path = ROOT / row["url"]
        assert path.is_file() and path.stat().st_size > 0, row["url"]
        if row["sha256"]:
            assert digest(path) == row["sha256"], row["url"]
    print(json.dumps({"date": args.date, "status": status, "verifiedArtifacts": len(artifacts), "weeklyStatus": weekly["status"], "availableDailyRuns": weekly["availableDailyRuns"]}, indent=2))


if __name__ == "__main__":
    main()
