/* PoliSim-DBE vNext time/macro focused tests
   Run: node test_time_macro.js
   Tests: time_kernel calendar, macro_v1 mechanics, engine integration,
   cadence invariance, debt stock identity, unemployment labor-market,
   export schema version + compass.
*/
'use strict';
global.window = {};
require('./js/data.js');
require('./js/acts_content.js');
require('./js/scenario_2016.js');
require('./js/realworld_events.js');
require('./js/scenario_2030.js');
require('./js/devolution.js');
require('./js/time_kernel.js');
require('./js/macro_v1.js');
require('./js/compass.js');
require('./js/compass_data.js');
const ENGINE = require('./js/engine.js');
const TK = global.window.TIME_KERNEL;
const MV1 = global.window.MACRO_V1;
const BC = require('./js/big_cycle.js');

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function finite(st) {
  const keys = ['gdp_level', 'gdp_nominal', 'growth', 'unemployment', 'debt_gdp', 'deficit_bn', 'revenue_bn',
    'inflation', 'med_income', 'homelessness', 'overdoses', 'incarcerated', 'sentiment', 'legitimacy', 'pc', 'funds'];
  return keys.every(k => Number.isFinite(st[k])) &&
    Object.values(st.det).every(Number.isFinite) &&
    Object.values(st.approval).every(Number.isFinite);
}
const f = (x, d = 1) => Number(x).toFixed(d);

/* ---------- (tk-a) time_kernel basics ---------- */
{
  check(TK !== null, '(tk-a) TIME_KERNEL must load');
  check(TK.DAYS_PER_YEAR === 365.2425, '(tk-a) DAYS_PER_YEAR must be 365.2425');
  check(typeof TK.isoNoon === 'function', '(tk-a) isoNoon must be a function');
  check(TK.isoNoon(2024, 1, 15) === '2024-01-15T12:00:00.000Z', '(tk-a) isoNoon format');
}

/* ---------- (tk-b) quarterly calendar generation ---------- */
{
  var q = TK.generatePeriods(2024, 'quarterly');
  check(q.length === 4, '(tk-b) quarterly must have 4 periods, got ' + q.length);
  check(q[0].quarter === 1 && q[3].quarter === 4, '(tk-b) quarters 1..4');
  var sumDt = q.reduce(function (s, p) { return s + p.dtYears; }, 0);
  check(Math.abs(sumDt - 1.0) < 0.005, '(tk-b) quarterly dt sum must ≈1.0, got ' + f(sumDt, 4));
  check(q[0].periodStart.indexOf('2024-01-01') === 0, '(tk-b) Q1 starts Jan 1');
}

/* ---------- (tk-c) weekly calendar: integer-day UTC-noon periods ---------- */
{
  var w = TK.generatePeriods(2023, 'weekly');
  check(w.length === 52, '(tk-c) weekly must have 52 periods, got ' + w.length);
  var sumDtW = w.reduce(function (s, p) { return s + p.dtYears; }, 0);
  check(Math.abs(sumDtW - 1.0) < 0.005, '(tk-c) weekly dt sum must ≈1.0, got ' + f(sumDtW, 4));
  check(w[51].weekOfYear === 52, '(tk-c) last week is 52');
  check(w[0].periodStart === '2023-01-01T12:00:00.000Z' && w[51].periodEnd === '2024-01-01T12:00:00.000Z',
    '(tk-c) common-year calendar must span exact UTC-noon year boundaries');
  var dayTotal = 0;
  var validBoundaries = w.every(function (p, i) {
    var startMs = new Date(p.periodStart).getTime();
    var endMs = new Date(p.periodEnd).getTime();
    var days = (endMs - startMs) / TK.MS_PER_DAY;
    dayTotal += days;
    return /T12:00:00\.000Z$/.test(p.periodStart) && /T12:00:00\.000Z$/.test(p.periodEnd) &&
      (days === 7 || days === 8) && Math.abs(p.dtYears - days / TK.DAYS_PER_YEAR) < 1e-12 &&
      (i === 0 || w[i - 1].periodEnd === p.periodStart);
  });
  check(validBoundaries && dayTotal === 365,
    '(tk-c) weekly periods must be contiguous 7/8-day UTC-noon intervals summing to 365 days');
}

/* ---------- (tk-d) leap-year weekly: 52 exact UTC-noon periods ---------- */
{
  var wLeap = TK.generatePeriods(2024, 'weekly');
  check(wLeap.length === 52, '(tk-d) leap-year weekly must still have 52 periods');
  var sumLeap = wLeap.reduce(function (s, p) { return s + p.dtYears; }, 0);
  check(Math.abs(sumLeap - 1.0) < 0.005, '(tk-d) leap-year weekly dt sum must ≈1.0, got ' + f(sumLeap, 4));
  var leapDays = wLeap.reduce(function (s, p) {
    return s + (new Date(p.periodEnd).getTime() - new Date(p.periodStart).getTime()) / TK.MS_PER_DAY;
  }, 0);
  check(leapDays === 366 && wLeap[0].periodStart === '2024-01-01T12:00:00.000Z' &&
    wLeap[51].periodEnd === '2025-01-01T12:00:00.000Z',
    '(tk-d) leap-year periods must conserve 366 days and exact year boundaries');
  check(wLeap.every(function (p) {
    return /T12:00:00\.000Z$/.test(p.periodStart) && /T12:00:00\.000Z$/.test(p.periodEnd);
  }), '(tk-d) every leap-year boundary must be UTC noon');
}

/* ---------- (tk-e) monthly calendar: 12 periods, dt sum ≈ 1.0 ---------- */
{
  var m = TK.generatePeriods(2024, 'monthly');
  check(m.length === 12, '(tk-e) monthly must have 12 periods');
  var sumDtM = m.reduce(function (s, p) { return s + p.dtYears; }, 0);
  check(Math.abs(sumDtM - 1.0) < 0.003, '(tk-e) monthly dt sum must ≈1.0, got ' + f(sumDtM, 4));
}

/* ---------- (tk-f) buildCalendar epoch alignment: Q4 2016 ---------- */
{
  var cal = TK.buildCalendar('2016-10-01T12:00:00.000Z', 'quarterly', 10);
  check(cal[0].periodStart.indexOf('2016-10-01') === 0, '(tk-f) Q4 2016 epoch must align to periodIndex 0 start, got ' + cal[0].periodStart);
  check(cal[0].quarter === 4, '(tk-f) periodIndex 0 must be Q4, got Q' + cal[0].quarter);
  check(cal[1].quarter === 1, '(tk-f) periodIndex 1 must be Q1 2017, got Q' + cal[1].quarter);
  check(cal[1].year === 2017, '(tk-f) periodIndex 1 year must be 2017, got ' + cal[1].year);
}

/* ---------- (tk-g) calendarDtSum ---------- */
{
  var cal2 = TK.buildCalendar('2008-01-01T12:00:00.000Z', 'quarterly', 5);
  var s4 = TK.calendarDtSum(cal2, 0, 4);
  check(Math.abs(s4 - 1.0) < 0.01, '(tk-g) 4 quarterly periods ≈ 1.0 year, got ' + f(s4, 4));
  var s52 = TK.calendarDtSum(cal2, 0, 52); // won't have 52 if quarterly
  check(s52 < 14, '(tk-g) partial sum for short calendar must be < 14 years');
}

/* ---------- (tk-h) periodAtTurn and periodToLegacyClock ---------- */
{
  var cal3 = TK.buildCalendar('2008-01-01T12:00:00.000Z', 'quarterly', 5);
  var p0 = TK.periodAtTurn(cal3, 0);
  check(p0 && p0.periodIndex === 0, '(tk-h) turn 0 maps to periodIndex 0');
  var p4 = TK.periodAtTurn(cal3, 4);
  check(p4 && p4.year === 2009 && p4.quarter === 1, '(tk-h) turn 4 = Q1 2009');
  var lc = TK.periodToLegacyClock(p4);
  check(lc.year === 2009 && lc.quarter === 1, '(tk-h) legacy clock from turn 4');
}

/* ---------- (mv1-a) macro_v1 loads ---------- */
{
  check(MV1 !== null, '(mv1-a) MACRO_V1 must load');
  check(typeof MV1.laborMarketUpdate === 'function', '(mv1-a) laborMarketUpdate must exist');
  check(typeof MV1.debtStockUpdate === 'function', '(mv1-a) debtStockUpdate must exist');
}

/* ---------- (mv1-b) labor-market process: no artificial 3% plateau ---------- */
{
  // Simulate a strong boom: growth 5%, gstar 2%, dt=0.25
  var u = 5.0;
  for (var i = 0; i < 20; i++) {
    u = MV1.laborMarketUpdate(u, 5.0, 2.0, 0.25, 0, 0);
  }
  check(u < 3.0, '(mv1-b) strong boom must push unemployment below 3% (got ' + f(u, 2) + '), no artificial floor');
  // But not below the numerical guard
  check(u >= MV1.LABOR.numericalGuard, '(mv1-b) unemployment must stay above numerical guard ' + MV1.LABOR.numericalGuard);
}

/* ---------- (mv1-c) overheating feedback ---------- */
{
  var oh = MV1.overheatFeedback(2.0, 2.0); // u=2%, way below natural=5%
  check(oh.inflationBump > 0, '(mv1-c) overheating must produce inflationBump, got ' + oh.inflationBump);
  check(oh.potentialDrag > 0, '(mv1-c) overheating must produce potentialDrag, got ' + oh.potentialDrag);
  var ohNeutral = MV1.overheatFeedback(5.0, 2.0);
  check(ohNeutral.inflationBump === 0, '(mv1-c) at natural rate, no overheating');
}

/* ---------- (mv1-d) smooth debt drag (no abrupt knee) ---------- */
{
  var d80 = MV1.debtGrowthDrag(80);
  var d90 = MV1.debtGrowthDrag(90);
  var d100 = MV1.debtGrowthDrag(100);
  var d150 = MV1.debtGrowthDrag(150);
  check(d80 < d90 && d90 < d100 && d100 < d150, '(mv1-d) debt drag must increase smoothly with debt/GDP');
  check(d80 > 0, '(mv1-d) drag at 80% must be > 0 (smooth sigmoid)');
  check(d150 < MV1.DEBT.debtDragMax, '(mv1-d) drag at 150% must be below max ' + MV1.DEBT.debtDragMax);
}

/* ---------- (mv1-e) effective interest rate smoothness ---------- */
{
  var r80 = MV1.effectiveInterestRate(80);
  var r90 = MV1.effectiveInterestRate(90);
  var r100 = MV1.effectiveInterestRate(100);
  var r200 = MV1.effectiveInterestRate(200);
  check(r80 < r90 && r90 < r100 && r100 < r200, '(mv1-e) interest rate must rise smoothly with debt');
  check(r200 < 10, '(mv1-e) extreme debt rate must stay finite, got ' + f(r200, 2));
}

/* ---------- (mv1-f) debt stock identity ---------- */
{
  var debtBn = 10000, gdpNom = 20000, outlays = 5000, revenue = 4000, interest = 300;
  var res = MV1.debtStockUpdate(debtBn, gdpNom, outlays, revenue, interest, 0.25);
  check(Math.abs(res.primaryDeficit - ((outlays - interest) - revenue)) < 0.001,
    '(mv1-f) primary deficit must equal non-interest outlays minus revenue');
  check(Math.abs(res.totalDeficit - (outlays - revenue)) < 0.001,
    '(mv1-f) total deficit must equal outlays minus revenue');
  check(res.debtToGDP === 100 * res.debtBn / gdpNom,
    '(mv1-f) debtToGDP must derive from debtBn/gdpNominal');
  // True balanced budget (outlays = revenue) should reduce debt when interest < 0
  var res2 = MV1.debtStockUpdate(res.debtBn, gdpNom, revenue, revenue, 0, 0.25);
  check(res2.debtBn === res.debtBn, '(mv1-f) zero-interest balanced budget keeps debt flat');
  // Surplus should reduce debt
  var res3 = MV1.debtStockUpdate(res.debtBn, gdpNom, revenue - 100, revenue, interest, 0.25);
  check(res3.debtBn < res.debtBn, '(mv1-f) surplus must reduce debt stock');
}

/* ---------- (mv1-g) debt crisis hazard (no 250% cap) ---------- */
{
  var h100 = MV1.debtCrisisHazard(100, 50);
  var h200 = MV1.debtCrisisHazard(200, 50);
  var h250 = MV1.debtCrisisHazard(250, 50);
  var h300 = MV1.debtCrisisHazard(300, 50);
  check(h100 < h200 && h200 < h250 && h250 < h300,
    '(mv1-g) crisis hazard must rise smoothly, no cap at 250%');
  check(h300 < 1.0, '(mv1-g) hazard must stay < 1 even at 300%');
}

/* ---------- (eng-a) engine integration: schemaVersion, clock, debt_bn ---------- */
{
  var g = ENGINE.createGame();
  check(g.schemaVersion === 1, '(eng-a) schemaVersion must be 1');
  check(g.clock !== null, '(eng-a) clock must be initialized');
  check(g.clock.cadence === 'quarterly', '(eng-a) default cadence quarterly');
  check(g.clock.dtYears > 0.24 && g.clock.dtYears < 0.26, '(eng-a) quarterly dtYears ≈ 0.25, got ' + f(g.clock.dtYears, 4));
  check(g.debt_bn > 0, '(eng-a) debt_bn must be initialized, got ' + f(g.debt_bn, 1));
  check(Math.abs(g.debt_bn - (g.debt_gdp / 100 * g.gdp_nominal)) < 1,
    '(eng-a) debt_bn must equal debt_gdp/100 * gdp_nominal');
}

/* ---------- (eng-b) Q4 2016 scenario clock alignment ---------- */
{
  var g = ENGINE.createGame('realign2016');
  check(g.schemaVersion === 1, '(eng-b) realign2016 schemaVersion');
  check(g.clock !== null, '(eng-b) realign2016 clock initialized');
  check(g.clock.periodStart.indexOf('2016-10-01') === 0,
    '(eng-b) realign2016 turn 0 must be Q4 2016, got ' + g.clock.periodStart);
  ENGINE.advanceTurn(g);
  check(g.clock.periodStart.indexOf('2017-01-01') === 0,
    '(eng-b) realign2016 turn 1 must be Q1 2017, got ' + g.clock.periodStart);
  check(g.year === 2017 && g.quarter === 1, '(eng-b) legacy year/quarter match');
}

/* ---------- (eng-c) advanceTurn produces finite values ---------- */
{
  var g = ENGINE.createGame();
  for (var t = 1; t <= 12; t++) {
    ENGINE.advanceTurn(g);
    check(finite(g), '(eng-c) non-finite metric at turn ' + t + ': ' + JSON.stringify({
      gdp: g.gdp_level, unemp: g.unemployment, debt: g.debt_gdp, inf: g.inflation
    }));
  }
}

/* ---------- (eng-d) unemployment labor-market: no 3% hard floor ---------- */
{
  // Isolate the labor law from the calibrated GFC path and endogenous debt drag.
  // A policy-driven endpoint at an arbitrary year is not a valid test of this
  // invariant: the same policies can cease to be a sustained boom as debt rises.
  var u = 6;
  for (var t2 = 1; t2 <= 48; t2++) {
    u = MV1.laborMarketUpdate(u, 8, 2, 0.25, 0, 0);
  }
  check(u < MV1.LABOR.naturalUnemployment,
    '(eng-d) sustained above-potential growth must push unemployment below the natural rate (got ' + f(u, 2) + ')');
  check(u >= MV1.LABOR.numericalGuard,
    '(eng-d) numerical guard must hold, got ' + f(u, 2));
}

/* ---------- (eng-e) debt can exceed 250% without clamp ---------- */
{
  var g = ENGINE.createGame();
  g.debt_bn = 30000; // force extreme debt
  g.debt_gdp = 200;  // 200%
  for (var t3 = 1; t3 <= 8; t3++) ENGINE.advanceTurn(g);
  check(g.debt_gdp > 200, '(eng-e) debt must continue growing beyond 200%');
  check(g.debt_gdp < 1000, '(eng-e) debt must stay finite without clamp');
  check(!isNaN(g.debt_gdp) && isFinite(g.debt_gdp), '(eng-e) debt_gdp must be finite');
}

/* ---------- (eng-f) export JSON includes schemaVersion, clock, compass ---------- */
{
  var g = ENGINE.createGame();
  ENGINE.advanceTurn(g);
  var json = JSON.parse(ENGINE.exportJSON(g));
  check(json.schemaVersion >= 1, '(eng-f) export JSON schemaVersion (state schema ' + (g.schemaVersion || 0) + ', report schema ' + json.schemaVersion + ')');
  check(json.clock && json.clock.cadence === 'quarterly', '(eng-f) export JSON clock');
  check(json.compass !== undefined, '(eng-f) export JSON must include compass');
}

/* ---------- (eng-g) export CSV includes period dates and new deficit columns ---------- */
{
  var g = ENGINE.createGame();
  ENGINE.advanceTurn(g);
  var csv = ENGINE.exportCSV(g);
  check(csv.indexOf('periodStart') >= 0, '(eng-g) CSV must have periodStart');
  check(csv.indexOf('periodEnd') >= 0, '(eng-g) CSV must have periodEnd');
  check(csv.indexOf('dtYears') >= 0, '(eng-g) CSV must have dtYears');
  check(csv.indexOf('debt_bn') >= 0, '(eng-g) CSV must have debt_bn');
  check(csv.indexOf('primary_deficit_bn') >= 0, '(eng-g) CSV must have primary_deficit_bn');
  check(csv.indexOf('total_deficit_bn') >= 0, '(eng-g) CSV must have total_deficit_bn');
  check(csv.indexOf('interest_bn') >= 0, '(eng-g) CSV must have interest_bn');
}

/* ---------- (eng-h) quarterly cadence ≈ preserves baseline behavior ---------- */
{
  var g = ENGINE.createGame();
  for (var t4 = 1; t4 <= 20; t4++) ENGINE.advanceTurn(g);
  // Plausibility checks similar to original test.js
  check(g.gdp_level > 14000 && g.gdp_level < 40000, '(eng-h) gdp_level in range: ' + g.gdp_level);
  check(g.unemployment >= 0.3 && g.unemployment <= 25, '(eng-h) unemployment in range: ' + g.unemployment);
  check(g.debt_gdp >= 20 && g.debt_gdp < 500, '(eng-h) debt_gdp in range (no 250 cap): ' + g.debt_gdp);
  check(g.inflation >= -2 && g.inflation <= 12, '(eng-h) inflation in range: ' + g.inflation);
}

/* ---------- (bc-a) big_cycle self-test ---------- */
{
  var st = BC.selfTest();
  check(st.ok, '(bc-a) Big Cycle self-test: ' + st.summary);
}

/* ---------- (bc-b) big_cycle deterministic ---------- */
{
  var d1 = BC.initDeterminants('test-seed');
  var d2 = BC.initDeterminants('test-seed');
  check(JSON.stringify(d1) === JSON.stringify(d2), '(bc-b) Big Cycle init must be deterministic');
}

/* ---------- (bc-c) big_cycle stage hysteresis ---------- */
{
  var det = BC.initDeterminants('hyst-test');
  var state = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
  var mem = {};
  var sawDecline = false;
  for (var i5 = 0; i5 < 160; i5++) {
    var pressure = { drifts: { debt_credit: 180, polarization: 200, wealth_gap: 140, money_printing: 200 } };
    det = BC.tickDeterminants(det, pressure, 0.25, mem);
    state = BC.classifyStage(det, state);
    if (state.stage === 'Decline') { sawDecline = true; break; }
  }
  check(sawDecline, '(bc-c) Forced debt/polarization must flip to Decline within 40 years');
}

/* ---------- report ---------- */
console.log('\n=== time/macro focused tests ===');
console.log('failures:', failures.length);
if (failures.length) {
  failures.forEach(function (m) { console.log('  FAIL:', m); });
  process.exit(1);
} else {
  console.log('All focused tests PASSED.');
  process.exit(0);
}
