/* PoliSim-DBE — Industrial Dynamics Test Harness
   Run: node test_industrial_dynamics.js [game-root] [--benchmark]
   Tests: groupQueue/eventFx/stmtFx partial-period prorating, debt identity,
   determinism, boundedness, cadence integration.
   Defects are exposed, not hidden. Passes on current (prorating fixed),
   fails on frozen baseline (no prorating).

   Test design follows the queue-boundary experiments in .work/replay-results:
   - groupQueue: remaining=0.25 quarter-turns, delta=4, total=1
   - eventFx: left=0.25 quarter-turns, outlay/demand=1
   - stmtFx: left=0.25 quarter-turns, sent=6
   Expected = natural rate * remaining/qs (current) vs full natural rate (baseline).
*/
'use strict';

var gameRoot = process.argv[2] || '.';
if (gameRoot === '--benchmark') gameRoot = '.';
var benchmarkMode = process.argv.indexOf('--benchmark') >= 0 || process.argv.indexOf('-b') >= 0;

var crypto = require('crypto');

global.window = {};

/* ---- canonical module load order (browser-aligned, from test_vnext_integration.js) ---- */
require(gameRoot + '/js/data.js');
require(gameRoot + '/js/acts_content.js');
require(gameRoot + '/js/scenario_2016.js');
require(gameRoot + '/js/realworld_events.js');
require(gameRoot + '/js/weekly_events.js');
require(gameRoot + '/js/scenario_2030.js');
require(gameRoot + '/js/devolution.js');
require(gameRoot + '/js/fiscal_data.js');
require(gameRoot + '/js/fiscal_engine.js');
require(gameRoot + '/js/det_rand.js');
require(gameRoot + '/js/campaign_state.js');
require(gameRoot + '/js/opposition.js');
require(gameRoot + '/js/states.js');
require(gameRoot + '/js/electoral_college.js');
require(gameRoot + '/js/candidates.js');
require(gameRoot + '/js/supreme_court.js');
require(gameRoot + '/js/ai_rival.js');
require(gameRoot + '/js/delayed_outcomes.js');
require(gameRoot + '/js/attribution.js');
require(gameRoot + '/js/media_control.js');
require(gameRoot + '/js/vice_act.js');
require(gameRoot + '/js/compass_axes.js');
require(gameRoot + '/js/sector_matrix.js');
require(gameRoot + '/js/time_kernel.js');
require(gameRoot + '/js/macro_v1.js');
require(gameRoot + '/js/big_cycle.js');
const ENGINE = require(gameRoot + '/js/engine.js');
require(gameRoot + '/js/compass_data.js');
require(gameRoot + '/js/compass.js');

let failures = [];
let diagnostics = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function diag(msg) { diagnostics.push(msg); console.log('  [diag] ' + msg); }
function f(x, d) { return Number(x).toFixed(d || 4); }
function approx(a, b, tol, msg) {
  var diff = Math.abs(a - b);
  if (diff > tol) failures.push(msg + ' | diff=' + f(diff, 6) + ' > tol=' + f(tol, 6));
}
function stateDigest(g) {
  return crypto.createHash('sha256').update(JSON.stringify(g, function(key, value) {
    return key === '_calendar' ? undefined : value;
  })).digest('hex');
}
function lastLogText(g) {
  var row = g.log[g.log.length - 1];
  return row && row.items ? row.items.join('\n') : '';
}
function forceOdEvent(g, pct) {
  var rec = { left: 1, total: 1, demand: 0, outlay: 0, revAdd: 0, homelessPct: 0,
    odPct: pct, incarcPct: 0, workersBonus: 0, det: {} };
  ENGINE.DET_IDS.forEach(function(d) { rec.det[d] = 0; });
  g.eventFx = [rec];
}
function advanceIsolated(g, turns, label) {
  withWeeklyEventsDisabled(function() {
    withAutonomousActorsDisabled(function() {
      for (var i = 0; i < turns; i++) {
        var debtOpen = g.debt_bn;
        ENGINE.advanceTurn(g);
        approx(g.debt_bn, debtOpen + g.total_deficit_bn * g.clock.dtYears, 0.000001,
          label + ': debt-stock identity at turn ' + g.turn);
        approx(g.debt_gdp, 100 * g.debt_bn / g.gdp_nominal, 0.000001,
          label + ': debt/GDP identity at turn ' + g.turn);
      }
    });
  });
}
function relativeSpread(vals) {
  return (Math.max.apply(null, vals) - Math.min.apply(null, vals)) /
    Math.max(1e-9, Math.abs(vals[0])) * 100;
}
function finite(st) {
  const keys = ['gdp_level','gdp_nominal','growth','unemployment','debt_gdp','deficit_bn','revenue_bn',
    'inflation','med_income','homelessness','overdoses','incarcerated','sentiment','legitimacy','pc','funds'];
  return keys.every(k => Number.isFinite(st[k])) &&
    Object.values(st.det).every(Number.isFinite) &&
    Object.values(st.approval).every(Number.isFinite);
}

/* ================================================================
   Helper: disable weekly events temporarily
   ================================================================ */
function withWeeklyEventsDisabled(fn) {
  var weekly = global.window.WEEKLY_EVENTS;
  global.window.WEEKLY_EVENTS = null;
  try { return fn(); } finally { global.window.WEEKLY_EVENTS = weekly; }
}

/* Structural cadence tests must not compare different AI policy paths. */
function withAutonomousActorsDisabled(fn) {
  var opp = global.window.OPPOSITION;
  var rival = global.window.AI_RIVAL;
  var states = global.window.STATES;
  var old = {
    aiAdmin: opp && opp.tickAIAdministration,
    opposition: opp && opp.tickOpposition,
    rival: rival && rival.takeRivalTurn,
    states: states && states.tickStateEvents
  };
  if (opp) { opp.tickAIAdministration = function () {}; opp.tickOpposition = function () {}; }
  if (rival) rival.takeRivalTurn = function () {};
  if (states) states.tickStateEvents = function () {};
  try { return fn(); } finally {
    if (opp) { opp.tickAIAdministration = old.aiAdmin; opp.tickOpposition = old.opposition; }
    if (rival) rival.takeRivalTurn = old.rival;
    if (states) states.tickStateEvents = old.states;
  }
}

/* ================================================================
   (1) groupQueue final partial period prorating
   Inject queue with remaining=0.25 < qs. Control run without queue
   cancels background drift. On current: delta = 4 * 0.25 = 1.0.
   On baseline: delta = 4 * qs (overshoot).
   ================================================================ */
console.log('\n=== TEST 1: groupQueue final partial period prorating ===');
{
  var configs = [
    { cadence: 'quarterly', remaining: 0.25, delta: 4, expected: 1.0, tol: 0.3 },
    { cadence: 'monthly',   remaining: 0.25, delta: 4, expected: 1.0, tol: 0.3 }
  ];
  configs.forEach(function(cfg) {
    function run(withQueue) {
      var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cfg.cadence });
      if (withQueue) {
        g.groupQueue = [{ delta: { workers: cfg.delta }, remaining: cfg.remaining, total: 1.0 }];
      }
      withWeeklyEventsDisabled(function() { ENGINE.advanceTurn(g); });
      return g.approval.workers;
    }
    var withQ = run(true);
    var withoutQ = run(false);
    var actual = withQ - withoutQ;
    approx(actual, cfg.expected, cfg.tol,
      'T1 ' + cfg.cadence + ': groupQueue partial delta should be ~' + f(cfg.expected,4) +
      ', got ' + f(actual,4));
    diag('groupQueue ' + cfg.cadence + ': expected=' + f(cfg.expected,4) + ' actual=' + f(actual,4));
  });
}

/* ================================================================
   (2) eventFx final partial period prorating
   Use ENGINE.tickDecisionEventFx directly (isolated from background).
   left=0.25 < qs. On current: demand = 1 * 0.25/qs.
   On baseline: demand = 1 (no prorating).
   ================================================================ */
console.log('\n=== TEST 2: eventFx final partial period prorating ===');
{
  var configs = [
    { cadence: 'quarterly', left: 0.25, demand: 1, tol: 0.001 },
    { cadence: 'monthly',   left: 0.25, demand: 1, tol: 0.001 }
  ];
  configs.forEach(function(cfg) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cfg.cadence });
    var qs = g.clock.dtYears * 4;
    var expected = cfg.demand * cfg.left / qs;
    g.eventFx = [{ left: cfg.left, total: 1, demand: cfg.demand, outlay: 0, revAdd: 0,
      homelessPct: 0, odPct: 0, incarcPct: 0, workersBonus: 0, det: {} }];
    var fx = { demand: 0, outlay: 0, revAdd: 0, homelessPct: 0, odPct: 0, incarcPct: 0,
      workersBonus: 0, det: {} };
    ENGINE.DET_IDS.forEach(function(d) { fx.det[d] = 0; });
    ENGINE.tickDecisionEventFx(g, fx);
    approx(fx.demand, expected, cfg.tol,
      'T2 ' + cfg.cadence + ': eventFx partial demand should be ' + f(expected,4) +
      ', got ' + f(fx.demand,4));
    check(g.eventFx.length === 0,
      'T2 ' + cfg.cadence + ': eventFx should be consumed');
    diag('eventFx ' + cfg.cadence + ': qs=' + f(qs,4) + ' expected=' + f(expected,4) + ' actual=' + f(fx.demand,4));
  });
}

/* ================================================================
   (3) stmtFx partial period prorating
   Control run cancels background drift. left=0.25 < qs, sent=6.
   On current: sentiment boost = 6 * 0.25/qs.
   On baseline: sentiment boost = 6 (overshoot).
   ================================================================ */
console.log('\n=== TEST 3: stmtFx partial period prorating ===');
{
  var configs = [
    { cadence: 'quarterly', left: 0.25, sent: 6, tol: 1.0 },
    { cadence: 'monthly',   left: 0.25, sent: 6, tol: 1.0 }
  ];
  configs.forEach(function(cfg) {
    function run(withStmt) {
      var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cfg.cadence });
      if (withStmt) {
        g.stmtFx = [{ sent: cfg.sent, legit: 0, left: cfg.left }];
      }
      withWeeklyEventsDisabled(function() { ENGINE.advanceTurn(g); });
      return g.sentiment;
    }
    var withS = run(true);
    var withoutS = run(false);
    var actual = withS - withoutS;
    var qs = ENGINE.createGame('gfc2008', 'govern', { cadence: cfg.cadence }).clock.dtYears * 4;
    var expected = cfg.sent * cfg.left / qs;
    approx(actual, expected, cfg.tol,
      'T3 ' + cfg.cadence + ': stmtFx partial sentiment boost should be ~' + f(expected,4) +
      ', got ' + f(actual,4));
    diag('stmtFx ' + cfg.cadence + ': qs=' + f(qs,4) + ' expected=' + f(expected,4) + ' actual=' + f(actual,4));
  });
}

/* ================================================================
   (4) eventFx cadence-integrated consumption timing
   A 1-quarter eventFx should be fully consumed after approximately
   1/qs turns across cadences. This tests integration timing, not
   magnitude (baseline GDP already diverges across cadences).
   ================================================================ */
console.log('\n=== TEST 4: eventFx cadence consumption timing ===');
{
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var qs = g.clock.dtYears * 4;
    g.eventFx = [{ left: 1, total: 1, demand: 1, outlay: 0, revAdd: 0,
      homelessPct: 0, odPct: 0, incarcPct: 0, workersBonus: 0, det: {} }];
    var maxTurns = cadence === 'weekly' ? 20 : (cadence === 'monthly' ? 6 : 3);
    var consumedAt = -1;
    withWeeklyEventsDisabled(function() {
      for (var t = 0; t < maxTurns; t++) {
        ENGINE.advanceTurn(g);
        if (g.eventFx.length === 0 && consumedAt < 0) consumedAt = t + 1;
      }
    });
    check(consumedAt > 0,
      'T4 ' + cadence + ': eventFx should be consumed within ' + maxTurns + ' turns');
    diag('eventFx ' + cadence + ': qs=' + f(qs,4) + ' consumedAt=' + consumedAt);
  });
}

/* ================================================================
   (5) Debt accounting identity
   Verify over 8 quarterly turns: debt(t+dt) = debt(t) + totalDeficit*dt,
   debtToGDP = 100*debt/nominalGDP, totalDeficit = primary + interest.
   ================================================================ */
console.log('\n=== TEST 5: Debt accounting identity ===');
{
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  withWeeklyEventsDisabled(function() {
    for (var t = 1; t <= 8; t++) {
      var debtBefore = g.debt_bn;
      var gdpBefore = g.gdp_nominal;
      ENGINE.advanceTurn(g);
      var expectedDebt = debtBefore + g.total_deficit_bn * g.clock.dtYears;
      var expectedDebtToGDP = g.gdp_nominal > 0 ? 100 * g.debt_bn / g.gdp_nominal : 0;
      approx(g.debt_bn, expectedDebt, 0.001,
        'T5 turn ' + g.turn + ': debt_bn identity');
      approx(g.debt_gdp, expectedDebtToGDP, 0.001,
        'T5 turn ' + g.turn + ': debt_gdp identity');
      var primary = (g.outlays_bn - g.interest_bn) - g.revenue_bn;
      approx(g.primary_deficit_bn, primary, 0.001,
        'T5 turn ' + g.turn + ': primary_deficit identity');
      approx(g.total_deficit_bn, g.primary_deficit_bn + g.interest_bn, 0.001,
        'T5 turn ' + g.turn + ': total_deficit = primary + interest');
    }
  });
  diag('Debt identity verified over 8 quarterly turns');
}

/* ================================================================
   (6) Deterministic continuation
   Export/import round-trip must produce identical continuation.
   ================================================================ */
console.log('\n=== TEST 6: Deterministic full-state continuation ===');
{
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  g.keepPlayingOnLoss = true;
  g._odEpidemicDriver = {
    2013: 1000, 2014: 3000, 2015: 6000, 2016: 10000,
    2017: 14000, 2018: 12000, 2019: 13000, 2020: 25000,
    2021: 35000, 2022: 35000, 2023: 25000, 2024: -5000
  };
  withWeeklyEventsDisabled(function() {
    withAutonomousActorsDisabled(function() {
      for (var t = 0; t < 20; t++) ENGINE.advanceTurn(g);
    });
  });
  var exported = ENGINE.exportJSON(g);
  var imported = ENGINE.importJSON(exported);
  check(JSON.stringify(imported._odEpidemicDriver) === JSON.stringify(g._odEpidemicDriver),
    'T6 replay driver must survive full-state export/import');
  withWeeklyEventsDisabled(function() {
    withAutonomousActorsDisabled(function() {
      for (var i = 0; i < 12; i++) {
        ENGINE.advanceTurn(g);
        ENGINE.advanceTurn(imported);
        check(stateDigest(g) === stateDigest(imported),
          'T6 full serializable state digest mismatch at continuation step ' + (i + 1));
      }
    });
  });
  diag('Full-state deterministic continuation verified through driver-active 2013–2015');
}

/* ================================================================
   (7) Bounded homelessness and finite macro metrics
   Run 20 years no-policy; verify bounds and finiteness.
   ================================================================ */
console.log('\n=== TEST 7: Boundedness and finiteness ===');
{
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  var maxHomelessness = g.homelessness;
  var minHomelessness = g.homelessness;
  withWeeklyEventsDisabled(function() {
    for (var t = 0; t < 80; t++) {
      ENGINE.advanceTurn(g);
      check(finite(g), 'T7 turn ' + g.turn + ': state not finite');
      check(g.homelessness >= 199 && g.homelessness <= 5001,
        'T7 turn ' + g.turn + ': homelessness out of bounds [' + g.homelessness + ']');
      maxHomelessness = Math.max(maxHomelessness, g.homelessness);
      minHomelessness = Math.min(minHomelessness, g.homelessness);
      check(g.overdoses >= 4999 && g.overdoses <= 400001,
        'T7 turn ' + g.turn + ': overdoses out of bounds [' + g.overdoses + ']');
      check(g.incarcerated >= 0.79 && g.incarcerated <= 4.01,
        'T7 turn ' + g.turn + ': incarcerated out of bounds [' + g.incarcerated + ']');
    }
  });
  diag('20-year bounds: homelessness [' + f(minHomelessness,0) + ', ' + f(maxHomelessness,0) +
       '] | overdoses ' + f(g.overdoses,0) + ' | incarcerated ' + f(g.incarcerated,2));
}

/* ================================================================
   (8) Diagnostic benchmark: 4-year no-policy across cadences
   ================================================================ */
console.log('\n=== TEST 8: Diagnostic benchmark (4-year no-policy) ===');
{
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var turns = cadence === 'weekly' ? 52 * 4 : (cadence === 'monthly' ? 12 * 4 : 4 * 4);
    withWeeklyEventsDisabled(function() {
      for (var t = 0; t < turns; t++) ENGINE.advanceTurn(g);
    });
    diag(cadence + ' 4-year: gdp=' + f(g.gdp_level,0) + ' u=' + f(g.unemployment,2) +
         ' debt=' + f(g.debt_gdp,2) + ' inf=' + f(g.inflation,2) + ' med=' + f(g.med_income,0) +
         ' homeless=' + f(g.homelessness,0) + ' od=' + f(g.overdoses,0) +
         ' incar=' + f(g.incarcerated,2));
  });
}

/* ================================================================
   (9) Selected structural package: long-run cadence invariance
   ================================================================ */
console.log('\n=== TEST 9: Long-run structural cadence invariance ===');
{
  var longStates = {};
  var driverStates = {};
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var d = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    d._odEpidemicDriver = {
      2013: 1000, 2014: 3000, 2015: 6000, 2016: 10000,
      2017: 14000, 2018: 12000, 2019: 13000, 2020: 25000,
      2021: 35000, 2022: 35000, 2023: 25000, 2024: -5000
    };
    var turns = cadence === 'weekly' ? 884 : (cadence === 'monthly' ? 204 : 68);
    withWeeklyEventsDisabled(function() {
      withAutonomousActorsDisabled(function() {
        for (var t = 0; t < turns; t++) {
          ENGINE.advanceTurn(g);
          ENGINE.advanceTurn(d);
        }
      });
    });
    longStates[cadence] = g;
    driverStates[cadence] = d;
    check(g.turn === turns && g.currentPeriod.periodEnd === '2025-01-01T12:00:00.000Z',
      'T9 ' + cadence + ': wrong final calendar boundary: turn=' + g.turn + ' end=' + g.currentPeriod.periodEnd);
    check(finite(g), 'T9 ' + cadence + ': non-finite long-run state');
  });
  function valuesOf(key) { return ['quarterly','monthly','weekly'].map(function(c) { return longStates[c][key]; }); }
  function rangeOf(key) { var v = valuesOf(key); return Math.max.apply(null, v) - Math.min.apply(null, v); }
  var gdpRangePct = rangeOf('gdp_level') / Math.min.apply(null, valuesOf('gdp_level')) * 100;
  var uRange = rangeOf('unemployment');
  var debtRange = rangeOf('debt_gdp');
  var hRangePct = rangeOf('homelessness') / Math.min.apply(null, valuesOf('homelessness')) * 100;
  var odRangePct = rangeOf('overdoses') / Math.min.apply(null, valuesOf('overdoses')) * 100;
  var miRangePct = rangeOf('med_income') / Math.min.apply(null, valuesOf('med_income')) * 100;
  var seniorVals = ['quarterly','monthly','weekly'].map(function(c) { return longStates[c].approval.seniors; });
  var seniorRange = Math.max.apply(null, seniorVals) - Math.min.apply(null, seniorVals);
  var driverOdVals = ['quarterly','monthly','weekly'].map(function(c) { return driverStates[c].overdoses; });
  var driverSeniorVals = ['quarterly','monthly','weekly'].map(function(c) { return driverStates[c].approval.seniors; });
  var driverOdRangePct = relativeSpread(driverOdVals);
  var driverSeniorRange = Math.max.apply(null, driverSeniorVals) - Math.min.apply(null, driverSeniorVals);
  check(gdpRangePct < 0.20, 'T9 GDP cadence range must stay <0.20%, got ' + gdpRangePct);
  check(uRange < 0.05, 'T9 unemployment cadence range must stay <0.05pp, got ' + uRange);
  check(debtRange < 1.50, 'T9 debt/GDP cadence range must stay <1.50pp, got ' + debtRange);
  check(hRangePct < 0.10, 'T9 homelessness cadence range must stay <0.10%, got ' + hRangePct);
  check(odRangePct < 0.05, 'T9 overdose cadence range must stay <0.05%, got ' + odRangePct);
  check(miRangePct < 0.10, 'T9 median-income cadence range must stay <0.10%, got ' + miRangePct);
  check(seniorRange < 0.20, 'T9 senior approval cadence range must stay <0.20 points, got ' + seniorRange);
  check(driverOdRangePct < 0.05, 'T9 replay-driver overdose cadence range must stay <0.05%, got ' + driverOdRangePct);
  check(driverSeniorRange < 0.20, 'T9 replay-driver senior cadence range must stay <0.20 points, got ' + driverSeniorRange);
  check(Math.abs(driverStates.quarterly.overdoses - longStates.quarterly.overdoses) > 1000,
    'T9 replay-only epidemic driver must materially alter the overdose path');
  approx(longStates.quarterly.gdp_level, 23248.525733570048, 0.000001, 'T9 accepted quarterly GDP control changed');
  approx(longStates.quarterly.unemployment, 5.783722845531, 0.000001, 'T9 accepted quarterly unemployment control changed');
  approx(longStates.quarterly.debt_gdp, 100.773553615512, 0.000001, 'T9 accepted quarterly debt/GDP control changed');
  diag('long-run cadence ranges: GDP=' + f(gdpRangePct,4) + '% U=' + f(uRange,4) +
       'pp debt=' + f(debtRange,4) + 'pp homelessness=' + f(hRangePct,4) + '%' +
       ' overdoses=' + f(odRangePct,4) + '% med_income=' + f(miRangePct,4) +
       '% seniors=' + f(seniorRange,4) + ' points');
  diag('replay-driver cadence ranges: overdoses=' + f(driverOdRangePct,4) +
       '% seniors=' + f(driverSeniorRange,4) + ' points');
}

/* ================================================================
   (10) Cyclical receipts: units, caps, purity, exposed assumptions
   ================================================================ */
console.log('\n=== TEST 10: Cyclical receipts mechanics ===');
{
  var rc = global.window.STRUCTURAL_CALIBRATION.revenueCycle;
  check(rc.evidenceTier === 'Evaluated—local/analogous' && rc.sourceIds.length >= 3,
    'T10 cyclical-receipts assumptions must expose evidence tier and sources');
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  var before = JSON.stringify(g);
  var lowU = ENGINE.computeBudget(g, {}, 0, 4);
  var highU = ENGINE.computeBudget(g, {}, 0, 8);
  var expectedDifference = -rc.unemploymentElasticity * (8 - 4);
  approx(highU.cyclical_revenue_share - lowU.cyclical_revenue_share, expectedDifference, 1e-10,
    'T10 unemployment-gap receipts coefficient/unit mismatch');
  check(highU.revenue_bn < lowU.revenue_bn, 'T10 higher unemployment must reduce cyclical receipts');
  check(JSON.stringify(g) === before, 'T10 computeBudget preview must not mutate state');
  var capLowA = ENGINE.computeBudget(g, {}, 0, 20);
  var capLowB = ENGINE.computeBudget(g, {}, 0, 100);
  var capHigh = ENGINE.computeBudget(g, {}, 0, 0);
  approx(capLowA.cyclical_revenue_share, -rc.maxLoss, 1e-12, 'T10 maximum receipts loss cap failed');
  approx(capLowB.cyclical_revenue_share, -rc.maxLoss, 1e-12, 'T10 maximum receipts loss cap must be flat');
  approx(capHigh.cyclical_revenue_share, rc.maxGain, 1e-12, 'T10 maximum receipts gain cap failed');
  diag('cyclical receipts: U4=' + f(lowU.cyclical_revenue_share,4) + 'pp U8=' +
       f(highU.cyclical_revenue_share,4) + 'pp caps=[' + f(-rc.maxLoss,2) + ',' + f(rc.maxGain,2) + ']');
}

/* ================================================================
   (11) Bounded homelessness: policy direction, cost, UBI floor, cadence
   ================================================================ */
console.log('\n=== TEST 11: Bounded homelessness policy integration ===');
{
  var customDef = {
    id: 'custom_housing_relief', name: 'Custom Housing Relief Act', kind: 'select', cat: 'housing', def: 'off', lag: 2,
    options: [
      { id: 'off', label: 'Not enacted', pc: 0, fx: {}, groups: {} },
      { id: 'enact', label: 'Enact relief', pc: 10, fx: { outlay: 0.1, homelessPct: -1.0 }, groups: { immigrants: 2 } }
    ]
  };
  var registered = ENGINE.registerCustomAct(customDef);
  check(registered.ok, 'T11 custom housing Act registration failed: ' + registered.msg);
  function runHousing(cadence, policyId, value) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    g.party.president = true;
    if (policyId) {
      var result = ENGINE.applyPolicy(g, policyId, value);
      check(result.ok, 'T11 ' + cadence + ' ' + policyId + '/' + value + ' failed: ' + result.msg);
    }
    var turns = cadence === 'weekly' ? 260 : (cadence === 'monthly' ? 60 : 20);
    withWeeklyEventsDisabled(function() {
      withAutonomousActorsDisabled(function() {
        for (var t = 0; t < turns; t++) ENGINE.advanceTurn(g);
      });
    });
    return { homelessness: g.homelessness, outlays: g.outlays_bn, end: g.currentPeriod.periodEnd };
  }
  try {
    var housingRuns = {};
    ['quarterly','monthly','weekly'].forEach(function(cadence) {
      var control = runHousing(cadence);
      var hf = runHousing(cadence, 'housing', 'housingfirst');
      var ban = runHousing(cadence, 'housing', 'rentban');
      var zoning = runHousing(cadence, 'housing', 'zoning');
      var ubi = runHousing(cadence, 'ubi', 'dividend');
      var custom = runHousing(cadence, customDef.id, 'enact');
      housingRuns[cadence] = { control: control, hf: hf, ban: ban, zoning: zoning, ubi: ubi, custom: custom };
      check(hf.homelessness < control.homelessness && hf.outlays > control.outlays,
        'T11 ' + cadence + ': Housing First must reduce homelessness and cost money');
      check(ban.homelessness > control.homelessness,
        'T11 ' + cadence + ': rental-market ban must exceed control homelessness');
      check(zoning.homelessness < control.homelessness,
        'T11 ' + cadence + ': zoning reform must reduce homelessness');
      approx(ubi.homelessness, 498, 0.01, 'T11 ' + cadence + ': UBI −25% anchor floor not preserved');
      check(custom.homelessness < control.homelessness && custom.outlays > control.outlays,
        'T11 ' + cadence + ': custom housing Act must reduce homelessness and cost money');
      [control,hf,ban,zoning,ubi,custom].forEach(function(r) {
        check(r.end === '2013-01-01T12:00:00.000Z', 'T11 ' + cadence + ': policy horizon ended at ' + r.end);
      });
      diag(cadence + ' homelessness control/HF/ban/zoning/UBI/custom=' +
        [control,hf,ban,zoning,ubi,custom].map(function(r) { return f(r.homelessness,3); }).join('/'));
    });
    function housingSpreadPct(key) {
      var vals = ['quarterly','monthly','weekly'].map(function(c) { return housingRuns[c][key].homelessness; });
      return (Math.max.apply(null, vals) - Math.min.apply(null, vals)) / Math.min.apply(null, vals) * 100;
    }
    var policySpreadLimits = { control: 0.05, hf: 1.25, ban: 0.10, zoning: 0.50, ubi: 0.001, custom: 0.50 };
    Object.keys(policySpreadLimits).forEach(function(key) {
      var spread = housingSpreadPct(key);
      check(spread < policySpreadLimits[key], 'T11 ' + key + ' cadence spread ' + spread + '% exceeds ' + policySpreadLimits[key] + '%');
    });
  } finally {
    ENGINE.unregisterCustomAct(customDef.id);
  }
}

/* ================================================================
   (12) Overdose policy cap: force binding, expand, repeal, recover
   ================================================================ */
console.log('\n=== TEST 12: Binding overdose caps and repeal recovery ===');
{
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  g.party.president = true;
  g.pc = 1000;
  g.overdoses = 30000;
  g.odAnchor = { level: 30000, opt: 'legal' };
  g.pol.drug.value = 'legal';
  g.pol.healthcare.value = 'statusquo';

  forceOdEvent(g, -99);
  advanceIsolated(g, 1, 'T12 7% cap');
  approx(g.overdoses, 27900, 0.000001, 'T12 legal-drug 7% cap must bind exactly');
  var capLog = lastLogText(g);
  check(capLog.indexOf('policy cap') >= 0 && capLog.indexOf('7%') >= 0 &&
    capLog.indexOf('expand Healthcare') >= 0,
    'T12 7% cap must explain the binding constraint and healthcare remedy');

  g.pol.healthcare.value = 'public';
  forceOdEvent(g, -99);
  advanceIsolated(g, 1, 'T12 15% cap');
  approx(g.overdoses, 25500, 0.000001, 'T12 public healthcare must expand the cap to 15%');
  check(lastLogText(g).indexOf('policy cap') >= 0 && lastLogText(g).indexOf('15%') >= 0,
    'T12 15% cap message missing');

  var repeal = ENGINE.applyPolicy(g, 'drug', 'prohibited');
  check(repeal.ok && g.odAnchor === null, 'T12 repeal must execute and clear odAnchor: ' + repeal.msg);
  var repealLevel = g.overdoses;
  advanceIsolated(g, 4, 'T12 post-repeal');
  check(g.overdoses > repealLevel, 'T12 overdoses must recover after the cap anchor is repealed');
  diag('binding cap path: 30000 -> 27900 -> 25500 -> post-repeal ' + f(g.overdoses,3));
}

/* ================================================================
   (13) Treated drug-policy cadence and voter-response signs
   ================================================================ */
console.log('\n=== TEST 13: Treated overdose policy and voter response ===');
{
  var drugRuns = {};
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var control = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var legal = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    control.party.president = true;
    legal.party.president = true;
    legal.pc = 1000;
    var applied = ENGINE.applyPolicy(legal, 'drug', 'legal');
    check(applied.ok, 'T13 ' + cadence + ' drug legalization failed: ' + applied.msg);
    var turns = cadence === 'weekly' ? 208 : (cadence === 'monthly' ? 48 : 16);
    advanceIsolated(control, turns, 'T13 ' + cadence + ' control');
    advanceIsolated(legal, turns, 'T13 ' + cadence + ' legal');
    check(legal.overdoses < control.overdoses,
      'T13 ' + cadence + ': legalization must reduce overdoses');
    drugRuns[cadence] = {
      delta: control.overdoses - legal.overdoses,
      seniorDelta: legal.approval.seniors - control.approval.seniors
    };
  });
  var drugDeltas = ['quarterly','monthly','weekly'].map(function(c) { return drugRuns[c].delta; });
  var drugDeltaSpread = relativeSpread(drugDeltas);
  check(drugDeltaSpread <= 1.0,
    'T13 treated overdose-reduction cadence spread must stay <=1%, got ' + drugDeltaSpread);

  var base = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  var rising = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  var falling = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  forceOdEvent(rising, 10);
  forceOdEvent(falling, -3);
  advanceIsolated(base, 1, 'T13 voter control');
  advanceIsolated(rising, 1, 'T13 voter rising');
  advanceIsolated(falling, 1, 'T13 voter falling');
  check(rising.overdoses > base.overdoses && rising.approval.seniors < base.approval.seniors,
    'T13 rising overdoses must reduce senior approval relative to control');
  check(falling.overdoses < base.overdoses && falling.approval.seniors > base.approval.seniors,
    'T13 falling overdoses must raise senior approval relative to control');
  diag('treated overdose-reduction cadence spread=' + f(drugDeltaSpread,5) + '%');
}

/* ================================================================
   (14) Treated median-income cadence (exercises exact Act ramps)
   ================================================================ */
console.log('\n=== TEST 14: Treated median-income cadence ===');
{
  var incomeRuns = {};
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var control = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var ubi = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    control.party.president = true;
    ubi.party.president = true;
    ubi.pc = 1000;
    var applied = ENGINE.applyPolicy(ubi, 'welfare', 'ubi');
    check(applied.ok, 'T14 ' + cadence + ' UBI failed: ' + applied.msg);
    var turns = cadence === 'weekly' ? 208 : (cadence === 'monthly' ? 48 : 16);
    advanceIsolated(control, turns, 'T14 ' + cadence + ' control');
    advanceIsolated(ubi, turns, 'T14 ' + cadence + ' UBI');
    var delta = ubi.med_income - control.med_income;
    check(delta > 0, 'T14 ' + cadence + ': UBI must increase median income');
    incomeRuns[cadence] = {
      delta: delta,
      outlayDelta: ubi.outlays_bn - control.outlays_bn,
      debtDelta: ubi.debt_gdp - control.debt_gdp,
      gdpDelta: ubi.gdp_level - control.gdp_level
    };
  });
  var incomeDeltas = ['quarterly','monthly','weekly'].map(function(c) { return incomeRuns[c].delta; });
  var incomeDeltaSpread = relativeSpread(incomeDeltas);
  var outlayDeltaSpread = relativeSpread(['quarterly','monthly','weekly'].map(function(c) { return incomeRuns[c].outlayDelta; }));
  var debtDeltaSpread = relativeSpread(['quarterly','monthly','weekly'].map(function(c) { return incomeRuns[c].debtDelta; }));
  var gdpDeltaSpread = relativeSpread(['quarterly','monthly','weekly'].map(function(c) { return incomeRuns[c].gdpDelta; }));
  check(incomeDeltaSpread <= 2.0,
    'T14 UBI median-income delta cadence spread must stay <=2%, got ' + incomeDeltaSpread);
  check(outlayDeltaSpread <= 0.55,
    'T14 UBI outlay cadence must not regress beyond 0.55%, got ' + outlayDeltaSpread);
  check(debtDeltaSpread <= 2.20,
    'T14 UBI debt/GDP delta cadence must not regress beyond 2.20%, got ' + debtDeltaSpread);
  check(gdpDeltaSpread <= 3.50,
    'T14 UBI GDP delta cadence must not regress beyond 3.50%, got ' + gdpDeltaSpread);
  diag('UBI median-income deltas Q/M/W=' + incomeDeltas.map(function(x) { return f(x,3); }).join('/') +
    ' | spread=' + f(incomeDeltaSpread,5) + '%');
  diag('UBI fiscal/macro delta spreads: outlay=' + f(outlayDeltaSpread,5) +
    '% debt=' + f(debtDeltaSpread,5) + '% GDP=' + f(gdpDeltaSpread,5) + '%');
}

/* ================================================================
   (15) Social calibration provenance and ordinary-SIM isolation
   ================================================================ */
console.log('\n=== TEST 15: Social calibration exposure and replay firewall ===');
{
  var calibration = global.window.STRUCTURAL_CALIBRATION;
  var od = calibration && calibration.overdoseStock;
  var mi = calibration && calibration.medianIncome;
  check(!!od && !!mi, 'T15 overdose and median-income calibration entries must be exposed');
  if (od) {
    approx(od.equilibriumBase, 36000, 1e-12, 'T15 overdose equilibrium base drifted');
    approx(od.equilibriumAnnualDrift, 2500, 1e-12, 'T15 overdose equilibrium drift changed');
    approx(od.kappa, 0.80, 1e-12, 'T15 overdose mean-reversion speed changed');
    check(od.evidenceTier === 'Evaluated—local/analogous' && Array.isArray(od.sourceIds) &&
      od.sourceIds.indexOf('HISTORY.overdose_deaths') >= 0,
      'T15 overdose calibration must disclose local evaluation and its bundled reference series');
    check(/not causal|not a causal/i.test(od.note) && /not.*holdout|holdout.*not/i.test(od.note),
      'T15 overdose note must disclose non-causal calibration and lack of holdout validation');
  }
  if (mi) {
    approx(mi.baseTrend, 0.95, 1e-12, 'T15 median-income base trend drifted');
    approx(mi.growthCoeff, 0.5, 1e-12, 'T15 median-income GDP-gap coefficient drifted');
    check(mi.evidenceTier === 'Evaluated—local/analogous' && Array.isArray(mi.sourceIds) &&
      mi.sourceIds.indexOf('HISTORY.real_median_hh_income_usd') >= 0,
      'T15 median-income calibration must disclose local evaluation and reference series');
    check(/not causal|not a causal/i.test(mi.note) && /not.*holdout|holdout.*not/i.test(mi.note),
      'T15 median-income note must disclose non-causal calibration and lack of holdout validation');
  }
  var ordinary = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  check(!ordinary._odEpidemicDriver,
    'T15 ordinary SIM must not silently receive the replay-only epidemic driver');
  var realignEvents = global.window.EVENTS && global.window.EVENTS.realign;
  check(realignEvents && Object.keys(realignEvents.shocks).length === 0 &&
    Object.keys(realignEvents.unempShock).length === 0 &&
    Object.keys(realignEvents.outlayShock).length === 0,
    'T15 ordinary Realignment SIM exogenous shock tables must remain empty');
}

/* ================================================================
   (16) Simultaneous linked Acts: social gains without fiscal regression
   ================================================================ */
console.log('\n=== TEST 16: Linked-Act cadence and fiscal non-regression ===');
{
  var linkedCases = [
    {
      name: 'universal+mental',
      actions: [['healthcare','universal'], ['mental_health','enact']],
      limits: { outlayDelta: 1.85, debtDelta: 2.70, gdpDelta: 0.55, odDelta: 0.10, miDelta: 0.60 }
    },
    {
      name: 'education+prek',
      actions: [['education','full'], ['universal_prek','enact']],
      limits: { outlayDelta: 1.20, debtDelta: 3.90, gdpDelta: 0.55, odDelta: 0.10, miDelta: 0.10 }
    }
  ];
  linkedCases.forEach(function(testCase) {
    var runs = {};
    ['quarterly','monthly','weekly'].forEach(function(cadence) {
      var control = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
      var treated = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
      control.party.president = true;
      treated.party.president = true;
      treated.pc = 10000;
      testCase.actions.forEach(function(action) {
        var applied = ENGINE.applyPolicy(treated, action[0], action[1]);
        check(applied.ok, 'T16 ' + testCase.name + ' ' + cadence + ' ' + action[0] + ' failed: ' + applied.msg);
      });
      var turns = cadence === 'weekly' ? 208 : (cadence === 'monthly' ? 48 : 16);
      advanceIsolated(control, turns, 'T16 ' + testCase.name + ' ' + cadence + ' control');
      advanceIsolated(treated, turns, 'T16 ' + testCase.name + ' ' + cadence + ' treated');
      runs[cadence] = {
        outlayDelta: treated.outlays_bn - control.outlays_bn,
        debtDelta: treated.debt_gdp - control.debt_gdp,
        gdpDelta: treated.gdp_level - control.gdp_level,
        odDelta: treated.overdoses - control.overdoses,
        miDelta: treated.med_income - control.med_income
      };
    });
    var spreads = {};
    Object.keys(testCase.limits).forEach(function(key) {
      var vals = ['quarterly','monthly','weekly'].map(function(c) { return runs[c][key]; });
      spreads[key] = relativeSpread(vals);
      check(spreads[key] <= testCase.limits[key],
        'T16 ' + testCase.name + ' ' + key + ' cadence spread ' + spreads[key] +
        '% exceeds non-regression limit ' + testCase.limits[key] + '%');
    });
    check(runs.quarterly.outlayDelta > 0, 'T16 ' + testCase.name + ' must have a fiscal cost');
    if (testCase.name === 'universal+mental') {
      check(runs.quarterly.odDelta < 0, 'T16 universal+mental must reduce overdoses');
    } else {
      check(runs.quarterly.miDelta > 0, 'T16 education+prek must raise median income');
    }
    diag(testCase.name + ' cadence spreads=' + JSON.stringify(spreads));
  });
}

/* ================================================================
   Summary
   ================================================================ */
console.log('\n=== SUMMARY ===');
if (failures.length === 0) {
  console.log('All tests PASSED. (' + diagnostics.length + ' diagnostics)');
  process.exit(0);
} else {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function(m) { console.log('  * ' + m); });
  if (benchmarkMode) {
    console.log('Benchmark mode: continuing despite failures.');
    process.exit(0);
  }
  process.exit(1);
}
