#!/usr/bin/env python3
"""Independent Decimal validation of the refinement-v1 cross-language fixture."""
from datetime import datetime
from decimal import Decimal, getcontext
import hashlib
import json
from pathlib import Path
import unittest

getcontext().prec = 50
FIXTURE = Path(__file__).resolve().parents[2] / "formal/fixtures/refinement-v1.json"
D = Decimal


class IndependentRefinementFixtureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_budget_aggregation_and_disjoint_negative_control(self):
        b = self.f["budgetAggregation"]
        self.assertEqual(sum((D(b["amounts"][k]) for k in b["categories"]), D(0)), D(b["expectedTotal"]))
        for category in b["categories"]:
            self.assertEqual(sum(map(D, b["subcategories"][category]), D(0)), D(b["amounts"][category]))
        control = b["overlappingCategoryControl"]
        self.assertEqual(len(control) == len(set(control)), b["overlapAllowedAsDisjoint"])

    def test_debt_stock_and_ratio(self):
        d = self.f["debtRatio"]
        nominal = D(d["realGdpBn"]) * D(d["priceIndex"])
        next_debt = D(d["debtBn"]) + D(d["deficitBnAnnual"]) * D(d["dtYears"])
        self.assertEqual(nominal, D(d["expectedNominalGdpBn"]))
        self.assertEqual(next_debt, D(d["expectedNextDebtBn"]))
        self.assertEqual(D(100) * next_debt / nominal, D(d["expectedDebtToGDP"]))

    def test_actual_day_flow_and_additivity(self):
        c = self.f["cadence"]
        annual = D(c["annualFlow"])
        year = D(c["daysPerGregorianMeanYear"])
        flows = []
        for q in c["quarters"]:
            days = D((datetime.fromisoformat(q["end"].replace("Z", "+00:00")) - datetime.fromisoformat(q["start"].replace("Z", "+00:00"))).days)
            self.assertEqual(days, D(q["days"]))
            flow = annual * days / year
            self.assertEqual(flow, D(q["expectedFlow"]))
            flows.append(flow)
        # Division is rounded before summation at finite Decimal precision; exact rational additivity is checked to 45 places.
        self.assertLess(abs(sum(flows, D(0)) - D(c["expectedYearFlow"])), D("1e-45"))
        year_days = D((datetime.fromisoformat(c["yearEnd"].replace("Z", "+00:00")) - datetime.fromisoformat(c["yearStart"].replace("Z", "+00:00"))).days)
        self.assertEqual(year_days, D(c["yearDays"]))
        self.assertEqual(annual * year_days / year, D(c["expectedYearFlow"]))

    def test_independent_post_clamp_specification(self):
        p = self.f["postClamp"]
        low, high, step, before = map(D, map(str, [p["min"], p["max"], p["step"], p["before"]]))
        for row in p["requests"]:
            requested = D(str(row["requested"]))
            clamped = max(low, min(high, requested))
            # Independent non-negative-grid specification; JS uses Math.round/step.
            realized = ((clamped / step) + D("0.5")).to_integral_value(rounding="ROUND_FLOOR") * step
            accepted = realized != before
            self.assertEqual(realized, D(str(row["expectedRealized"])))
            self.assertEqual(accepted, row["expectedAccepted"])

    def test_replay_contract_and_serialization_hash(self):
        r = self.f["replay"]
        canonical_a = json.dumps(r["canonicalInputA"], sort_keys=True, separators=(",", ":"))
        canonical_b = json.dumps(r["canonicalInputB"], sort_keys=True, separators=(",", ":"))
        self.assertEqual(canonical_a, r["expectedCanonical"])
        self.assertEqual(canonical_b, r["expectedCanonical"])
        self.assertEqual(",".join(r["canonicalFields"]), r["expectedFields"])
        self.assertRegex(r["expectedTraceSha256"], r"^[0-9a-f]{64}$")
        self.assertEqual(len(hashlib.sha256(r["expectedCanonical"].encode()).hexdigest()), 64)
        self.assertEqual(r["traceSerialization"], "JSON.stringify(result.trace), without canonical key sorting; canonical key ordering is tested separately")

    def test_claim_gates_stay_separate(self):
        gates = self.f["gates"]
        self.assertEqual(gates["legalFormal"], "separate")
        self.assertEqual(gates["javascriptConformance"], "separate")
        self.assertEqual(gates["empiricalCalibration"], "not_established")


if __name__ == "__main__":
    unittest.main(verbosity=2)
