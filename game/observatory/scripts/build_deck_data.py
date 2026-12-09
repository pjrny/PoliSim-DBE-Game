#!/usr/bin/env python3
"""Build the file://-safe JavaScript payload consumed by the static observation deck."""
import argparse
import datetime as dt
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT_ROOT = ROOT.parent


def load(path, default=None):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return [] if default is None else default


def sha256(path):
    if not path.exists():
        return None
    return hashlib.sha256(path.read_bytes()).hexdigest()


def normalize_title(value):
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def normalize_doi(value):
    value = (value or "").strip().lower()
    return re.sub(r"^https?://(?:dx\.)?doi\.org/", "", value) or None


def record_keys(record):
    keys = set()
    doi = normalize_doi(record.get("doi"))
    if doi:
        keys.add("doi:" + doi)
    title = normalize_title(record.get("title"))
    if title and record.get("year"):
        keys.add(f"title-year:{title}|{record['year']}")
    return keys


def deduplicate_records(groups):
    """Keep curated-source precedence and expose every cross-source match.

    groups is an ordered list of (source_name, records). Raw catalog files remain
    untouched; only the combined deck payload is deduplicated.
    """
    records = []
    duplicates = []
    seen = {}
    for source_name, items in groups:
        for record in items:
            keys = record_keys(record)
            matching_keys = sorted(key for key in keys if key in seen)
            if matching_keys:
                kept = seen[matching_keys[0]]
                duplicates.append({
                    "keptId": kept.get("id"), "keptTitle": kept.get("title"),
                    "duplicateId": record.get("id"), "duplicateTitle": record.get("title"),
                    "duplicateSource": source_name, "matchKeys": matching_keys,
                    "resolution": "kept the earlier curated-source record; raw files unchanged"
                })
                continue
            records.append(record)
            for key in keys:
                seen[key] = record
    return records, duplicates


def resolve_accuracy_dir(reports_root, explicit=None, on_date=None):
    if explicit is not None:
        return explicit
    on_date = on_date or dt.date.today().isoformat()
    dated = []
    if reports_root.exists():
        for path in reports_root.iterdir():
            if not path.is_dir() or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", path.name):
                continue
            if not (path / "accuracy.json").exists() and not (path / "counterfactuals.json").exists():
                continue
            if path.name <= on_date:
                dated.append(path)
    if dated:
        return max(dated, key=lambda path: path.name)
    latest = reports_root / "latest"
    return latest if latest.exists() else None


def compact_replay(raw):
    if not raw:
        return None
    return {
        "meta": raw.get("meta"),
        "coverage": raw.get("coverage") or raw.get("historicalDecisionCoverage"),
        "control": {k: raw.get("control", {}).get(k) for k in ["decisions", "generatedWeeklyEventsUsed", "annualRows", "errorsByEra"]},
        "bounded_decisions": {k: raw.get("bounded_decisions", {}).get(k) for k in ["decisions", "generatedWeeklyEventsUsed", "annualRows", "errorsByEra"]},
        "iijaEndpointImpact": raw.get("iijaEndpointImpact"),
        "harnessAssertions": raw.get("harnessAssertions")
    }


def resolve_run_inputs(accuracy_dir):
    """Return only the replay/coverage pair snapshotted for this exact run."""
    if accuracy_dir is None:
        return None, None
    replay = accuracy_dir / "replay_historical_decisions.json"
    coverage = accuracy_dir / "historical_decision_coverage.json"
    return replay if replay.exists() else None, coverage if coverage.exists() else None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", default=dt.date.today().isoformat())
    parser.add_argument("--accuracy-dir", type=Path, default=None, help="Explicit report directory; otherwise select the newest dated run not later than --date, then reports/latest.")
    parser.add_argument("--output", type=Path, default=ROOT / "data/observatory_data.js")
    args = parser.parse_args()

    foundations = load(ROOT / "data/foundations.json")
    discoveries = load(ROOT / "data/discovery_scholar.json") + load(ROOT / "data/discovered_online.json")
    datasets = load(ROOT / "data/official_datasets.json")
    repositories = load(ROOT / "data/repositories.json")
    raw_counts = {"foundations": len(foundations), "discoveries": len(discoveries), "datasets": len(datasets), "repositories": len(repositories)}
    records, duplicate_matches = deduplicate_records([
        ("foundations", foundations), ("discoveries", discoveries),
        ("official_datasets", datasets), ("repositories", repositories)
    ])
    for record in records:
        record.setdefault("qualityTier", "U")
        record.setdefault("cautions", [])
        record.setdefault("review", {"bibliographic": False, "methodology": False, "mapping": False, "coefficientExtraction": "prohibited"})

    accuracy_dir = resolve_accuracy_dir(ROOT / "reports", args.accuracy_dir, args.date)
    accuracy = load(accuracy_dir / "accuracy.json", None) if accuracy_dir else None
    counterfactuals = load(accuracy_dir / "counterfactuals.json", None) if accuracy_dir else None
    replay_path, coverage_path = resolve_run_inputs(accuracy_dir)
    legacy_replay = compact_replay(load(replay_path, {})) if replay_path else None
    if coverage_path is None:
        bundled_coverage = ROOT / "data/historical_decision_coverage.json"
        coverage_path = bundled_coverage if bundled_coverage.exists() else None
    coverage = load(coverage_path, {}) if coverage_path else {}
    engine_hash = sha256(OUTPUT_ROOT / "js/engine.js")
    data_hash = sha256(OUTPUT_ROOT / "js/data.js")
    # Release-pinned source identity; historical v0.8.2 hashes remain in its archived reports.
    expected_engine = "ff4605c1c8eafc7bb058c5724409fc7a7a66ba555438d18369cfc5218b3decfb"
    expected_data = "a49404b1cfd491db52229a412a409e552e1b2607594ff1bf6769ff8a3130fb6b"
    payload = {
        "schemaVersion": 1,
        "generatedOn": args.date,
        "project": {"name": "PoliSim Evidence Observatory", "release": "0.1.0", "productionWrites": False},
        "contract": {
            "promotion": "Research may propose changes, but only reproducible multi-era benchmarks may promote them.",
            "mergeGate": "Do not merge a social or exogenous candidate that only improves 2024 while worsening other eras, policy behavior, debt identity, or cadence invariance.",
            "calibrationDisclosure": "Through-2024 observations are inspected calibration references, not pristine holdouts.",
            "determinantDisclosure": "Authored determinant and polling references are diagnostic until construct, scale, direction and time-basis mappings are reviewed.",
            "localStorageDisclosure": "Shortlists are stored only in this browser. They are not server-backed or synchronized."
        },
        "sourceIntegrity": {
            "gameEngineSha256": engine_hash, "gameDataSha256": data_hash,
            "expectedEngineSha256": expected_engine, "expectedDataSha256": expected_data,
            "gameEngineMatchesExpected": engine_hash == expected_engine,
            "gameDataMatchesExpected": data_hash == expected_data,
            "productionAccess": "read-only hashing and pure-consumer benchmark execution",
            "rawRecordCounts": raw_counts, "uniqueRecordCount": len(records),
            "duplicateMatches": duplicate_matches,
            "accuracyDirectory": str(accuracy_dir.relative_to(ROOT)) if accuracy_dir and accuracy_dir.is_relative_to(ROOT) else (str(accuracy_dir) if accuracy_dir else None),
            "replayRunDirectory": str(replay_path.parent.relative_to(ROOT)) if replay_path and replay_path.parent.is_relative_to(ROOT) else (str(replay_path.parent) if replay_path else None),
            "historicalCoverageSource": str(coverage_path.relative_to(ROOT)) if coverage_path and coverage_path.is_relative_to(ROOT) else (str(coverage_path) if coverage_path else None)
        },
        "taxonomy": load(ROOT / "data/taxonomy.json", {}),
        "program": load(ROOT / "data/research_program.json", {}),
        "qualityGates": load(ROOT / "data/quality_gates.json", {}),
        "discoveryState": load(ROOT / "data/discovery_state.json", {"domains": {}, "runs": []}),
        "rejectedMatches": load(ROOT / "data/rejected_matches.json"),
        "records": records,
        "historicalDecisionCoverage": coverage,
        "legacyReplay": legacy_replay,
        "accuracy": accuracy,
        "counterfactuals": counterfactuals
    }
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text("/* Generated file: no network access required. */\nwindow.OBSERVATORY_DATA=" + serialized + ";\n", encoding="utf-8")
    print(json.dumps({
        "output": str(args.output), "records": len(records), "rawCounts": raw_counts,
        "duplicatesRemoved": len(duplicate_matches), "accuracyDirectory": str(accuracy_dir) if accuracy_dir else None,
        "accuracyRun": bool(accuracy), "counterfactualRun": bool(counterfactuals),
        "productionHashesMatch": engine_hash == expected_engine and data_hash == expected_data
    }, indent=2))


if __name__ == "__main__":
    main()
