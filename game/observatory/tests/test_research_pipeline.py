#!/usr/bin/env python3
"""Offline integration tests for narrowing, targeting, deduplication and report discovery."""
import datetime as dt
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COLLECTOR = ROOT / "scripts/collect_research.py"
BUILD = ROOT / "scripts/build_deck_data.py"
QUERY = "public debt dynamics primary balance interest growth identity"


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def item(title, doi, abstract="", year=2020):
    return {
        "DOI": doi, "title": [title], "abstract": abstract,
        "author": [{"given": "Test", "family": "Author"}],
        "issued": {"date-parts": [[year]]}, "container-title": ["Test Journal"],
        "type": "journal-article", "URL": f"https://doi.org/{doi}",
        "is-referenced-by-count": 0
    }


class CollectorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.program = self.base / "program.json"
        self.output = self.base / "online.json"
        self.state = self.base / "state.json"
        self.foundations = self.base / "foundations.json"
        self.scholar = self.base / "scholar.json"
        self.fixture = self.base / "fixture.json"
        write_json(self.foundations, [])
        write_json(self.scholar, [])
        self.write_program()

    def tearDown(self):
        self.temp.cleanup()

    def write_program(self, targets=None):
        write_json(self.program, {
            "startDate": "2026-12-07", "foundationDays": 14,
            "foundationRotation": [{"day": 1, "domain": "debt_accounts", "queries": [QUERY], "pillars": ["macro_fiscal"]}],
            "targetedMode": {"reviewedTargets": targets or []},
            "narrowingRules": {"maxQueriesPerDomainPerRun": 1, "maxResultsPerQuery": 8, "stopAfterLowYieldRuns": 2}
        })

    def run_collector(self, *extra, expected=0):
        command = [
            sys.executable, str(COLLECTOR), "--program", str(self.program),
            "--output", str(self.output), "--state", str(self.state),
            "--foundations", str(self.foundations), "--discovery-catalog", str(self.scholar),
            "--fixture", str(self.fixture), *extra
        ]
        result = subprocess.run(command, text=True, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        return json.loads(result.stdout) if result.returncode == 0 else result

    def domain_state(self, domain="debt_accounts"):
        return json.loads(self.state.read_text())["domains"][domain]

    def test_irrelevant_new_metadata_is_low_yield_and_stops(self):
        write_json(self.fixture, {QUERY: [item("Visual lesions in pigeons", "10.1/pigeon-one")]})
        first = self.run_collector("--date", "2026-12-07")
        self.assertEqual(first["newRecords"], 1)
        self.assertEqual(first["relevantNewRecords"], 0)
        self.assertEqual(first["screenedOut"], 1)
        self.assertEqual(self.domain_state()["lowYieldRuns"], 1)

        write_json(self.fixture, {QUERY: [item("Delayed matching in bird vision", "10.1/pigeon-two")]})
        second = self.run_collector("--date", "2026-12-08")
        self.assertEqual(second["newRecords"], 1)
        self.assertEqual(second["relevantNewRecords"], 0)
        self.assertTrue(second["domainStopped"])
        self.assertEqual(self.domain_state()["lowYieldRuns"], 2)

        third = self.run_collector("--date", "2026-12-09")
        self.assertIn("Stopped by narrowing rule", third["skipped"])
        self.assertEqual(len(json.loads(self.state.read_text())["runs"]), 2)

    def test_duplicates_across_sources_do_not_reset_low_yield(self):
        write_json(self.foundations, [{"id": "curated", "title": "Known Debt Identity", "year": 2020, "doi": "10.1/known"}])
        write_json(self.fixture, {QUERY: [item("Known Debt Identity", "10.1/different-doi")]})
        first = self.run_collector("--date", "2026-12-07")
        self.assertEqual(first["duplicates"], 1)
        self.assertEqual(first["newRecords"], 0)
        self.assertEqual(self.domain_state()["lowYieldRuns"], 1)
        second = self.run_collector("--date", "2026-12-08")
        self.assertEqual(second["duplicates"], 1)
        self.assertTrue(second["domainStopped"])
        self.assertEqual(json.loads(self.output.read_text()), [])

    def test_relevant_candidate_resets_low_yield_without_approval(self):
        write_json(self.fixture, {QUERY: [item("Visual lesions in pigeons", "10.1/pigeon")]})
        self.run_collector("--date", "2026-12-07")
        self.assertEqual(self.domain_state()["lowYieldRuns"], 1)
        write_json(self.fixture, {QUERY: [item(
            "Public debt dynamics and the primary balance", "10.1/debt",
            "An accounting identity relating interest and growth to debt dynamics."
        )]})
        result = self.run_collector("--date", "2026-12-08")
        self.assertEqual(result["relevantNewRecords"], 1)
        self.assertEqual(self.domain_state()["lowYieldRuns"], 0)
        records = json.loads(self.output.read_text())
        accepted = [r for r in records if r["doi"] == "10.1/debt"][0]
        self.assertEqual(accepted["status"], "pending_review")
        self.assertFalse(accepted["review"]["methodology"])
        self.assertEqual(accepted["review"]["coefficientExtraction"], "prohibited")
        self.assertEqual(accepted["discovery"]["relevanceScreen"]["classification"], "methodologically_relevant")

    def test_targeted_mode_requires_reviewed_gap_and_auto_stops_safely(self):
        write_json(self.fixture, {QUERY: []})
        refused = self.run_collector("--mode", "targeted", "--domain", "debt_accounts", "--date", "2026-12-21", expected=1)
        self.assertIn("Targeted mode refused", refused.stderr)
        safe = self.run_collector("--mode", "auto", "--date", "2026-12-21")
        self.assertEqual(safe["mode"], "targeted")
        self.assertIn("No reviewed gap-specific target", safe["skipped"])

        target_query = "debt accounting identity reviewed gap"
        self.write_program([{
            "id": "reviewed-debt-gap", "domain": "debt_gap", "gap": "Debt-stock identity lacks a reviewed mechanism source.",
            "reviewStatus": "reviewed", "pillars": ["macro_fiscal"],
            "queries": [{"query": target_query, "topicAny": ["debt"], "methodAny": ["identity"]}]
        }])
        write_json(self.fixture, {target_query: [item("Debt stock accounting identity", "10.1/reviewed", "A debt accounting identity and validation framework.")]})
        allowed = self.run_collector("--mode", "auto", "--date", "2026-12-21")
        self.assertEqual(allowed["targetId"], "reviewed-debt-gap")
        self.assertEqual(allowed["relevantNewRecords"], 1)
        self.assertIn("reviewedGap", allowed)

    def test_production_files_remain_unchanged(self):
        production_paths = [ROOT.parent / "js" / name for name in ("engine.js", "data.js")]
        for path in production_paths:
            self.assertTrue(path.is_file(), f"Missing production source: {path}")
        before = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in production_paths}
        write_json(self.fixture, {QUERY: []})
        self.run_collector("--date", "2026-12-07")
        for path in production_paths:
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), before[path.name])


class BuildDataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("build_deck_data", BUILD)
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)

    def test_cross_source_deduplication_is_auditable(self):
        original = {"id": "a", "title": "Debt Dynamics", "year": 2000, "doi": "10.1/A"}
        doi_duplicate = {"id": "b", "title": "Alternate title", "year": 2001, "doi": "https://doi.org/10.1/a"}
        title_duplicate = {"id": "c", "title": "Debt Dynamics", "year": 2000, "doi": "10.1/C"}
        unique = {"id": "d", "title": "Different Work", "year": 2000, "doi": "10.1/D"}
        records, duplicates = self.module.deduplicate_records([
            ("foundations", [original]), ("discoveries", [doi_duplicate, title_duplicate, unique])
        ])
        self.assertEqual([r["id"] for r in records], ["a", "d"])
        self.assertEqual(len(duplicates), 2)
        self.assertTrue(any("doi:10.1/a" in d["matchKeys"] for d in duplicates))
        self.assertTrue(any(any(key.startswith("title-year:") for key in d["matchKeys"]) for d in duplicates))

    def test_newest_nonfuture_dated_report_directory_wins(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for date in ["2026-12-06", "2026-12-07", "2026-12-08"]:
                write_json(root / date / "accuracy.json", {"date": date})
            write_json(root / "latest" / "accuracy.json", {"date": "legacy"})
            selected = self.module.resolve_accuracy_dir(root, None, "2026-12-07")
            self.assertEqual(selected.name, "2026-12-07")
            explicit = root / "2026-12-06"
            self.assertEqual(self.module.resolve_accuracy_dir(root, explicit, "2026-12-07"), explicit)

    def test_latest_fallback_when_no_eligible_dated_report_exists(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            write_json(root / "2026-12-08" / "accuracy.json", {"date": "future"})
            write_json(root / "latest" / "accuracy.json", {"date": "legacy"})
            selected = self.module.resolve_accuracy_dir(root, None, "2026-12-07")
            self.assertEqual(selected.name, "latest")

    def test_replay_and_coverage_are_bound_to_the_selected_run(self):
        with tempfile.TemporaryDirectory() as temp:
            dated = Path(temp) / "2026-12-07"
            replay = dated / "replay_historical_decisions.json"
            coverage = dated / "historical_decision_coverage.json"
            write_json(replay, {"meta": {"timestamp": "current"}})
            write_json(coverage, {"entries": []})
            self.assertEqual(self.module.resolve_run_inputs(dated), (replay, coverage))
            replay.unlink()
            self.assertEqual(self.module.resolve_run_inputs(dated), (None, coverage))

    def test_monte_carlo_and_cadence_compaction_exclude_raw_paths(self):
        mc = self.module.compact_monte_carlo({
            "summaries": [{"metric": "gdp_level"}], "samples": [{"trace": [1, 2]}],
            "sourceIntegrity": {"gameRoot": "private/path", "productionSourcesUnchanged": True}
        })
        self.assertNotIn("samples", mc)
        self.assertNotIn("gameRoot", mc["sourceIntegrity"])
        cadence = self.module.compact_cadence({
            "comparisons": [{"pairedTrajectories": [{"secret": 1}], "sharedCalendarEndpoints": 1}],
            "perturbations": [{"result": {"pairedTrajectories": [{"secret": 2}], "metrics": {}}}]
        })
        self.assertNotIn("pairedTrajectories", cadence["comparisons"][0])
        self.assertNotIn("pairedTrajectories", cadence["perturbations"][0]["result"])

    def load_real_payload(self):
        text = (ROOT / "data/observatory_data.js").read_text(encoding="utf-8")
        match = re.fullmatch(r"/\* Generated file: no network access required\. \*/\nwindow\.OBSERVATORY_DATA=(.*);\n", text, re.DOTALL)
        self.assertIsNotNone(match)
        return json.loads(match.group(1))

    def test_selected_report_is_bound_to_every_new_view(self):
        payload = self.load_real_payload()
        self.assertEqual(payload["generatedOn"], "2026-12-12")
        self.assertEqual(payload["sourceIntegrity"]["accuracyDirectory"], "reports/2026-12-12")
        self.assertEqual(payload["dailyStatus"]["date"], "2026-12-12")
        self.assertEqual(payload["monteCarlo"]["date"], "2026-12-12")
        self.assertEqual(payload["cadencePerturbations"]["date"], "2026-12-12")
        self.assertEqual(len(payload["monteCarlo"]["summaries"]), 216)
        self.assertEqual(len(payload["cadencePerturbations"]["perturbations"]), 4)
        self.assertEqual(len(payload["externalEvents"]["entries"]), 10)
        self.assertEqual(len(payload["formalVerification"]["declarations"]), 20)
        serialized = json.dumps(payload)
        self.assertNotIn('"pairedTrajectories"', serialized)
        self.assertNotIn('"samples"', serialized)

    def test_every_download_exists_with_correct_metadata(self):
        payload = self.load_real_payload()
        downloads = payload["reportDownloads"]
        self.assertGreaterEqual(len(downloads), 29)
        for row in downloads:
            self.assertRegex(row["url"], r"^reports/2026-12-12/[A-Za-z0-9._-]+$")
            path = ROOT / row["url"]
            self.assertTrue(path.is_file(), row["url"])
            if row["bytes"] is not None:
                self.assertEqual(row["bytes"], path.stat().st_size, row["url"])
            if row["sha256"] is not None:
                self.assertEqual(row["sha256"], hashlib.sha256(path.read_bytes()).hexdigest(), row["url"])
            self.assertTrue(row["verifiedOnDisk"])
        self_row = next(row for row in downloads if row["url"].endswith("daily_status.json"))
        self.assertIsNone(self_row["bytes"])
        self.assertIsNone(self_row["sha256"])
        self.assertTrue(self_row["selfHashOmitted"])
        index_row = next(row for row in downloads if row["url"].endswith("ledger-index.csv"))
        self.assertIsNotNone(index_row["sha256"])
        self.assertFalse(index_row["selfHashOmitted"])

    def test_file_safe_assets_and_event_states(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for relative in re.findall(r'<script\s+src="([^"]+)"', html):
            self.assertFalse(re.match(r"^[a-z]+:", relative), relative)
            self.assertTrue((ROOT / relative).is_file(), relative)
        self.assertIn("location.protocol !== 'file:'", html)
        for name in ["app.js", "reports.js", "events.js"]:
            source = (ROOT / name).read_text(encoding="utf-8")
            self.assertNotRegex(source, r"\bfetch\s*\(")
        for event in self.load_real_payload()["externalEvents"]["entries"]:
            self.assertEqual(event["status"], "pending_review")
            self.assertEqual(event["execution"], "not_executed")
            self.assertEqual(event["testing"], "not_tested")
            self.assertEqual(event["promotionStatus"], "not_promoted")
            for source in event["sources"]:
                self.assertTrue(source["url"].startswith("https://"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
