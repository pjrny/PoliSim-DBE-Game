/* Cross-language fixture conformance for formal modules 1–5.
   Passing these checks does not prove empirical calibration or whole-runtime equivalence. */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const runtimeLib = require('../lib/diagnostic_runtime.js');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../formal/fixtures/refinement-v1.json'), 'utf8'));
const rt = runtimeLib.loadRuntime(path.resolve(__dirname, '../..'));
function near(actual, expected, tolerance, label) {
  assert(Number.isFinite(actual), label + ' is finite');
  assert(Math.abs(actual - Number(expected)) <= tolerance, label + ': ' + actual + ' != ' + expected);
  console.log('PASS: ' + label);
}

console.log('=== Module 1: budget aggregation fixtures ===');
const b = fixture.budgetAggregation;
const total = b.categories.reduce((sum, id) => sum + Number(b.amounts[id]), 0);
near(total, b.expectedTotal, 1e-12, 'independent category total');
b.categories.forEach(id => near(b.subcategories[id].reduce((a, v) => a + Number(v), 0), b.amounts[id], 1e-12, id + ' subcategory total'));
assert.strictEqual(new Set(b.overlappingCategoryControl).size === b.overlappingCategoryControl.length, b.overlapAllowedAsDisjoint);
console.log('PASS: overlapping category identifiers are a negative disjointness control');

console.log('=== Module 2: debt stock and closing nominal GDP ===');
const d = fixture.debtRatio;
const nominal = Number(d.realGdpBn) * Number(d.priceIndex);
near(nominal, d.expectedNominalGdpBn, 1e-12, 'closing nominal GDP denominator');
const update = rt.MACRO_V1.debtStockUpdate(Number(d.debtBn), nominal, Number(d.deficitBnAnnual), 0, 0, Number(d.dtYears));
near(update.debtBn, d.expectedNextDebtBn, 1e-10, 'MACRO_V1 debt stock update');
near(update.debtToGDP, d.expectedDebtToGDP, 1e-10, 'MACRO_V1 debt-to-GDP ratio');

console.log('=== Module 3: actual-day cadence fixtures ===');
const c = fixture.cadence;
const quarters = rt.TIME_KERNEL.generatePeriods(c.year, 'quarterly');
assert.strictEqual(quarters.length, c.quarters.length);
c.quarters.forEach((expected, i) => {
  const actual = quarters[i];
  assert.strictEqual(actual.periodStart, expected.start);
  assert.strictEqual(actual.periodEnd, expected.end);
  near(rt.TIME_KERNEL.daysBetween(actual.periodStart, actual.periodEnd), expected.days, 0, 'Q' + (i + 1) + ' actual days');
  near(rt.TIME_KERNEL.flowAnnual(Number(c.annualFlow), rt.TIME_KERNEL.yearsBetween(actual.periodStart, actual.periodEnd)), expected.expectedFlow, 1e-9, 'Q' + (i + 1) + ' flow');
});
['monthly', 'weekly'].forEach(cadence => {
  const periods = rt.TIME_KERNEL.generatePeriods(c.year, cadence);
  const days = periods.reduce((sum, p) => sum + rt.TIME_KERNEL.daysBetween(p.periodStart, p.periodEnd), 0);
  near(days, cadence === 'monthly' ? c.expectedMonthlyDaysSum : c.expectedWeeklyDaysSum, 0, cadence + ' actual-day sum');
  const flow = periods.reduce((sum, p) => sum + rt.TIME_KERNEL.flowAnnual(Number(c.annualFlow), p.dtYears), 0);
  near(flow, c.expectedYearFlow, 1e-8, cadence + ' annual flow additivity');
});
near(rt.TIME_KERNEL.daysBetween(c.yearStart, c.yearEnd), c.yearDays, 0, 'leap-year elapsed days');
near(rt.TIME_KERNEL.flowAnnual(Number(c.annualFlow), rt.TIME_KERNEL.yearsBetween(c.yearStart, c.yearEnd)), c.expectedYearFlow, 1e-9, 'full-year flow');

console.log('=== Module 4: actual post-clamp policy outcomes ===');
fixture.postClamp.requests.forEach(expected => {
  const g = rt.ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  g.pc = 10000;
  assert.strictEqual(g.pol[fixture.postClamp.policy].value, fixture.postClamp.before);
  const result = rt.ENGINE.applyPolicy(g, fixture.postClamp.policy, expected.requested);
  near(g.pol[fixture.postClamp.policy].value, expected.expectedRealized, 0, 'infra request ' + expected.requested + ' realized value');
  assert.strictEqual(result.ok, expected.expectedAccepted, 'accepted flag for ' + expected.requested);
});

console.log('=== Module 5: canonical fields and bounded replay fixture ===');
const r = fixture.replay;
assert.strictEqual(runtimeLib.canonical(r.canonicalInputA), r.expectedCanonical);
assert.strictEqual(runtimeLib.canonical(r.canonicalInputB), r.expectedCanonical);
assert.strictEqual(r.canonicalFields.join(','), r.expectedFields);
const first = rt.PERSONAS.runPersonaGame(r.scenario, r.persona, r.seed, { turns: r.turns });
const second = rt.PERSONAS.runPersonaGame(r.scenario, r.persona, r.seed, { turns: r.turns });
assert.strictEqual(first.turns, r.turns);
assert.strictEqual(JSON.stringify(first.trace), JSON.stringify(second.trace));
const hash = crypto.createHash('sha256').update(JSON.stringify(first.trace)).digest('hex');
assert.strictEqual(hash, r.expectedTraceSha256);
console.log('PASS: two-turn trace repeats with expected JSON serialization SHA-256 ' + hash);
assert.strictEqual(runtimeLib.assertCalibrationRestored(rt, runtimeLib.captureCalibration(rt), rt.hashesBefore)['js/engine.js'], rt.hashesBefore['js/engine.js']);
console.log('PASS: production sources remain unchanged');
console.log('Formal fixture conformance complete; empirical calibration and full JavaScript refinement remain unproven.');
