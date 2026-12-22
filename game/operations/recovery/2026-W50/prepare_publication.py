#!/usr/bin/env python3
"""Stage compact recovered W50 evidence in the cloned publication branch."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path
import shutil

WORKSPACE = Path(__file__).resolve().parent
SOURCE = WORKSPACE / "repo"
DEST = WORKSPACE / "publish"
DATES = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]
TARGET_BRANCH = "feature/2026-W50-calibration-observatory"
BASE_COMMIT = "96b01224ff39cd8f772c94d10dd515b8b363b7d8"
TOOLS = [
    "run_daily_backlog.py", "run_weekly_review.py", "batch_syntax_check.js",
    "verify_daily_recovery.py", "benchmark_syntax_optimization.py",
    "verify_syntax_integration.py", "finalize_optimization.py",
    "daily-recovery-verification.json", "prepare_publication.py",
]
SNAPSHOTS = [
    "historical_decision_coverage.json", "foundations.json", "discovered_online.json",
    "discovery_state.json", "observatory_data.js",
]


def sha256(path: Path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    if not (DEST / ".git").is_dir():
        raise SystemExit("Missing publication clone")
    copied = []
    excluded = []

    def copy(source: Path, destination: Path):
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
        copied.append(destination)

    def exclude(source: Path, reason: str):
        excluded.append({
            "source_path": source.relative_to(SOURCE).as_posix(),
            "bytes": source.stat().st_size,
            "sha256": sha256(source),
            "reason": reason,
        })

    for date in DATES:
        audit = SOURCE / "game" / "audits" / date
        for source in sorted(audit.rglob("*")):
            if not source.is_file():
                continue
            relative = source.relative_to(audit)
            if relative.name == "traces.json":
                exclude(source, "Raw nightly/repeat trace ledger; compact reports and hashes are published instead.")
                continue
            if relative.name.startswith("syntax-") and relative.suffix == ".log":
                exclude(source, "Empty per-file syntax log superseded by commands.jsonl and the batch equivalence evidence.")
                continue
            if relative.name == "final-processes.log":
                exclude(source, "Unrelated machine-process inventory; not required for diagnostic evidence and omitted from publication.")
                continue
            copy(source, DEST / "game" / "audits" / date / relative)

        reports = SOURCE / "game" / "reports" / date
        for source in sorted(reports.rglob("*")):
            if not source.is_file():
                continue
            if source.name == "traces.json":
                exclude(source, "Raw nightly trace ledger is excluded by game/reports/.gitignore.")
                continue
            copy(source, DEST / "game" / "reports" / date / source.relative_to(reports))

        observatory = SOURCE / "game" / "observatory" / "reports" / date
        for source in sorted(observatory.rglob("*")):
            if not source.is_file():
                continue
            if source.name in {"monte_carlo_samples.json", "cadence_trajectories.json"}:
                exclude(source, "Local raw diagnostic ledger; compact quantiles, summaries, and source hashes are published instead.")
                continue
            copy(source, DEST / "game" / "observatory" / "reports" / date / source.relative_to(observatory))

    weekly = SOURCE / "game" / "calibration" / "2026-W50"
    for source in sorted(weekly.rglob("*")):
        if source.is_file():
            copy(source, DEST / "game" / "calibration" / "2026-W50" / source.relative_to(weekly))

    for name in SNAPSHOTS:
        source = SOURCE / "game" / "observatory" / "data" / name
        if source.is_file():
            copy(source, DEST / "game" / "observatory" / "data" / name)

    for name in TOOLS:
        copy(WORKSPACE / name, DEST / "game" / "operations" / "recovery" / "2026-W50" / name)

    publication_md = f"""# Recovered daily and weekly evidence — 2026-W50

## Publication scope

- Target branch: `{TARGET_BRANCH}`
- Branch base before this recovery commit: `{BASE_COMMIT}`
- Recovered scheduled dates: {', '.join(DATES)}; existing December 8 and December 12 evidence is reused.
- All nine fresh `run-log.json` files passed JSON Schema validation. The aggregate verification is in `game/operations/recovery/2026-W50/daily-recovery-verification.json`.
- Weekly verdict: **needs_more_evidence**. No mechanics or coefficient candidate was promoted.
- Optimization: the archived recovery orchestrator uses equivalent batched syntax checks; the branch's existing Observatory production sources were not overwritten.

## Where to look

- Weekly narrative: `game/calibration/2026-W50/review.md`
- Gates: `game/calibration/2026-W50/gate-verdict.json`
- Daily evidence index: `game/calibration/2026-W50/evidence-index.json`
- Optimization digest: `game/calibration/2026-W50/optimization/optimization.md`
- Ddaily run logs: `game/audits/YYYY-MM-DD/run-log.json`
- Compact nightly reports: `game/reports/YYYY-MM-DD/`
- Observatory diagnostics: `game/observatory/reports/YYYY-MM-DD/`
- Recovery tools and verification: `game/operations/recovery/2026-W50/`

## Call or reproduce

From a fresh checkout, install the locked dependencies and validate a daily log:

```bash
cd game
npm ci
node scripts/validate_research_log.js audits/2026-12-18/run-log.json
```

Run the branch's current Observatory diagnostics for a new dated run:

```bash
cd game
node observatory/run_daily_diagnostics.js --date YYYY-MM-DD
```

That command uses the branch's current sources and creates new evidence; it does not rewrite the recovered historical records or claim byte-identical reproduction of their original workspace. The archived recovery scripts retain their original workspace paths and commands for auditability.

## Raw-data boundary

Large raw nightly traces, repeat traces, Monte Carlo sample ledgers, and full cadence trajectories are not republished. Their sizes and SHA-256 hashes are listed in `publication-manifest.json`; compact reports, counterfactuals, accuracy results, quantiles, CSV/Markdown summaries, and run manifests are included. This preserves retrievable evidence without bypassing the repository's raw-trace size policy.

No empirical accuracy, causal identification, Lean runtime verification, release availability, or external cloud deployment is implied by this branch publication.
""".replace("Ddaily", "Daily")
    publication_path = DEST / "game" / "calibration" / "2026-W50" / "PUBLICATION.md"
    publication_path.write_text(publication_md, encoding="utf-8")
    copied.append(publication_path)

    manifest = {
        "schema_version": "1.0.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "target": {"repository": "pjrny/PoliSim-DBE-Game", "branch": TARGET_BRANCH, "base_commit": BASE_COMMIT},
        "recovered_dates": DATES,
        "reused_dates": ["2026-12-08", "2026-12-12"],
        "published_files": [
            {
                "path": path.resolve().relative_to(DEST).as_posix(),
                "bytes": path.stat().st_size,
                "sha256": sha256(path),
            }
            for path in sorted(set(copied))
        ],
        "excluded_raw_artifacts": sorted(excluded, key=lambda row: row["source_path"]),
        "notes": [
            "Hashes bind the recovered local artifacts; they do not establish empirical or causal validity.",
            "No production mechanics or coefficients were copied into the publication branch.",
            "This manifest does not hash itself.",
        ],
    }
    (DEST / "game" / "calibration" / "2026-W50" / "publication-manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps({
        "published_files_hashed": len(set(copied)),
        "published_bytes": sum(row["bytes"] for row in manifest["published_files"]),
        "excluded_raw_files": len(excluded),
        "excluded_raw_bytes": sum(row["bytes"] for row in excluded),
        "destination": str(DEST),
    }, indent=2))


if __name__ == "__main__":
    main()
