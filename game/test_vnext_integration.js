/* PoliSim-DBE vNext — integration test harness
   Run: node test_vnext_integration.js
   Tests: cadence invariance, election timing, export/import determinism,
   era continuity, opposition flow, Big Cycle lag/hysteresis.
*/
'use strict';
global.window = {};

/* ---- canonical module load order (browser-aligned) ---- */
require('./js/data.js');
require('./js/acts_content.js');
require('./js/scenario_2016.js');
require('./js/realworld_events.js');
require('./js/weekly_events.js');
require('./js/scenario_2030.js');
require('./js/devolution.js');
require('./js/fiscal_data.js');
require('./js/fiscal_engine.js');
require('./js/det_rand.js');
require('./js/campaign_state.js');
require('./js/opposition.js');
require('./js/states.js');
require('./js/electoral_college.js');
require('./js/candidates.js');
require('./js/supreme_court.js');
require('./js/ai_rival.js');
require('./js/delayed_outcomes.js');
require('./js/attribution.js');
require('./js/media_control.js');
require('./js/vice_act.js');
require('./js/compass_axes.js');
require('./js/sector_matrix.js');
require('./js/time_kernel.js');
require('./js/macro_v1.js');
require('./js/big_cycle.js');
const ENGINE = require('./js/engine.js');
require('./js/compass_data.js');
require('./js/compass.js');

const TK = global.window.TIME_KERNEL;
const MV1 = global.window.MACRO_V1;
const BC = global.window.BIG_CYCLE;
const OP = global.window.OPPOSITION;
const ST = global.window.STATES;
const EC = global.window.ELECTORAL_COLLEGE;
const CS = global.window.CAMPAIGN_STATE;

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function f(x, d) { return Number(x).toFixed(d || 2); }
function deepEqual(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function approx(a, b, tol, msg) {
  var diff = Math.abs(a - b);
  if (diff > tol) failures.push(msg + ' | diff=' + f(diff, 6) + ' > tol=' + f(tol, 6));
}
function finite(st) {
  const keys = ['gdp_level','gdp_nominal','growth','unemployment','debt_gdp','deficit_bn','revenue_bn',
    'inflation','med_income','homelessness','overdoses','incarcerated','sentiment','legitimacy','pc','funds'];
  return keys.every(k => Number.isFinite(st[k])) &&
    Object.values(st.det).every(Number.isFinite) &&
    Object.values(st.approval).every(Number.isFinite);
}

/* ================================================================
   (1) GFC turn 1 Q1 2008 and Realignment turn 0 Q4 2016 / turn1 Q1 2017
   for weekly/monthly/quarterly
   ================================================================ */
console.log('\n=== TEST 1: Cadence period mapping ===');
{
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    check(g.turn === 0, 'T1-gfc ' + cadence + ': turn 0 at start');
    check(g.year === 2008, 'T1-gfc ' + cadence + ': year 2008 at start');
    check(g.quarter === 1, 'T1-gfc ' + cadence + ': quarter 1 at start');
    if (g.clock) {
      check(g.clock.cadence === cadence, 'T1-gfc ' + cadence + ': clock cadence matches');
      var p0 = g._calendar[0];
      check(p0 && p0.periodIndex === 0, 'T1-gfc ' + cadence + ': periodIndex 0');
    }
    ENGINE.advanceTurn(g);
    check(g.turn === 1, 'T1-gfc ' + cadence + ': turn 1 after advance');
    check(g.year === 2008, 'T1-gfc ' + cadence + ': year still 2008 after T1');
    check(g.quarter === 1, 'T1-gfc ' + cadence + ': quarter still 1 after T1');
    check(finite(g), 'T1-gfc ' + cadence + ': state finite after T1');

    var r0 = ENGINE.createGame('realign2016', 'govern', { cadence: cadence });
    check(r0.turn === 0, 'T1-realign ' + cadence + ': turn 0 at start');
    check(r0.year === 2016, 'T1-realign ' + cadence + ': year 2016 at start');
    check(r0.quarter === 4, 'T1-realign ' + cadence + ': quarter 4 at start');
    ENGINE.advanceTurn(r0);
    check(r0.turn === 1, 'T1-realign ' + cadence + ': turn 1 after advance');
    check(r0.year === 2017, 'T1-realign ' + cadence + ': year 2017 after T1');
    check(r0.quarter === 1, 'T1-realign ' + cadence + ': quarter 1 after T1');
    check(finite(r0), 'T1-realign ' + cadence + ': state finite after T1');
    console.log('  ' + cadence + ': GFC T0=2008 Q1 T1=' + g.year + ' Q' + g.quarter +
      ' | Realign T0=2016 Q4 T1=' + r0.year + ' Q' + r0.quarter);
  });
}

/* ================================================================
   (2) One-year no-op cadence equivalence for dated shocks/macro
   Run one calendar year with no player actions; compare quarterly
   vs monthly vs weekly end-state. Distinguish event timing.
   ================================================================ */
console.log('\n=== TEST 2: One-year no-op cadence equivalence ===');
{
  function runYear(scenario, cadence) {
    var g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    var turns = cadence === 'weekly' ? 52 : (cadence === 'monthly' ? 12 : 4);
    // Isolate calendar/macro integration from the intentionally extra weekly
    // no-comment voter decisions. Weekly coverage/effects are tested separately.
    var weekly = global.window.WEEKLY_EVENTS;
    if (cadence === 'weekly') global.window.WEEKLY_EVENTS = null;
    try {
      for (var t = 0; t < turns; t++) ENGINE.advanceTurn(g);
    } finally {
      global.window.WEEKLY_EVENTS = weekly;
    }
    return g;
  }

  ['gfc2008','realign2016'].forEach(function(sc) {
    var q = runYear(sc, 'quarterly');
    var m = runYear(sc, 'monthly');
    var w = runYear(sc, 'weekly');

    // Macro metrics should be close after one calendar year of no-op.
    // PC differs across cadences because the AI rival's action timing and
    // House/Senate elections (which change seat counts and thus PC cap/regen)
    // occur at the same calendar dates but on different turn numbers.
    var metrics = ['gdp_level','unemployment','debt_gdp','inflation','med_income','homelessness','overdoses','incarcerated','sentiment','legitimacy'];
    metrics.forEach(function(k) {
      var tol = (k === 'gdp_level') ? 250 : (k === 'unemployment') ? 0.6 : (k === 'debt_gdp') ? 3.0 :
                (k === 'inflation') ? 0.5 : (k === 'med_income') ? 1500 : (k === 'homelessness') ? 40 :
                (k === 'overdoses') ? 2000 : (k === 'incarcerated') ? 0.08 : (k === 'sentiment' || k === 'legitimacy') ? 4.0 : 6.0;
      approx(q[k], m[k], tol, 'T2-' + sc + ' quarterly vs monthly ' + k + ': ' + f(q[k], 2) + ' vs ' + f(m[k], 2));
      approx(q[k], w[k], tol, 'T2-' + sc + ' quarterly vs weekly ' + k + ': ' + f(q[k], 2) + ' vs ' + f(w[k], 2));
    });

    // Determinants
    ENGINE.DET_IDS.forEach(function(d) {
      approx(q.det[d], m.det[d], 3.0, 'T2-' + sc + ' det.' + d + ' q vs m');
      approx(q.det[d], w.det[d], 3.0, 'T2-' + sc + ' det.' + d + ' q vs w');
    });

    // Approval groups
    ENGINE.GROUP_IDS.forEach(function(g_) {
      approx(q.approval[g_], m.approval[g_], 4.0, 'T2-' + sc + ' approval.' + g_ + ' q vs m');
      approx(q.approval[g_], w.approval[g_], 4.0, 'T2-' + sc + ' approval.' + g_ + ' q vs w');
    });

    // Report PC and election deltas explicitly (event-timing distinction)
    console.log('    ' + sc + ' PC deltas — q=' + f(q.pc,1) + ' m=' + f(m.pc,1) + ' w=' + f(w.pc,1));
    console.log('    ' + sc + ' election timing — q:pres=' + q.elections.length + ' mids=' + q.midterms.length +
      ' | m:pres=' + m.elections.length + ' mids=' + m.midterms.length +
      ' | w:pres=' + w.elections.length + ' mids=' + w.midterms.length);
  });
}

/* ================================================================
   (3) Statutory general elections exactly once per election date
   across cadences through at least 2012, including House/Senate
   ================================================================ */
console.log('\n=== TEST 3: Election timing across cadences ===');
{
  function collectElections(scenario, cadence, maxTurns) {
    var g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    var house = [], senate = [];
    for (var t = 1; t <= maxTurns && !g.over; t++) {
      ENGINE.advanceTurn(g);
      var log = g.log[g.log.length - 1];
      if (log && log.items) {
        log.items.forEach(function(item) {
          if (item.indexOf('HOUSE') >= 0) house.push({turn:t, year:g.year, text:item});
          if (item.indexOf('SENATE') >= 0) senate.push({turn:t, year:g.year, text:item});
        });
      }
    }
    return { pres: g.elections, mids: g.midterms, house: house, senate: senate, final: g };
  }

  // GFC: elections through 2012
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var maxT = cadence === 'weekly' ? 52*5 : (cadence === 'monthly' ? 12*5 : 20);
    var res = collectElections('gfc2008', cadence, maxT);

    var presYears = res.pres.map(function(e) { return e.year; });
    var midYears = res.mids.map(function(e) { return e.year; });
    var houseYears = res.house.map(function(e) { return e.year; });
    var senateYears = res.senate.map(function(e) { return e.year; });

    // Presidential: 2012 only in this window
    check(presYears.indexOf(2012) >= 0, 'T3-gfc ' + cadence + ': presidential 2012 present');
    check(presYears.filter(function(y) { return y === 2012; }).length === 1,
      'T3-gfc ' + cadence + ': exactly one 2012 presidential, got ' + presYears.filter(function(y){return y===2012;}).length);

    // Midterms: 2010 should appear exactly once
    check(midYears.indexOf(2010) >= 0, 'T3-gfc ' + cadence + ': midterm 2010 present');
    check(midYears.filter(function(y) { return y === 2010; }).length === 1,
      'T3-gfc ' + cadence + ': exactly one 2010 midterm, got ' + midYears.filter(function(y){return y===2010;}).length);

    // House/Senate should fire on general election years
    check(houseYears.indexOf(2010) >= 0 || houseYears.indexOf(2012) >= 0,
      'T3-gfc ' + cadence + ': House election fired by 2012');
    check(senateYears.indexOf(2010) >= 0 || senateYears.indexOf(2012) >= 0,
      'T3-gfc ' + cadence + ': Senate election fired by 2012');

    // Uniqueness: no duplicate years for House/Senate
    var houseUnique = houseYears.filter(function(y, i, arr) { return arr.indexOf(y) === i; });
    check(houseUnique.length === houseYears.length,
      'T3-gfc ' + cadence + ': no duplicate House election years');
    var senateUnique = senateYears.filter(function(y, i, arr) { return arr.indexOf(y) === i; });
    check(senateUnique.length === senateYears.length,
      'T3-gfc ' + cadence + ': no duplicate Senate election years');

    console.log('  gfc ' + cadence + ': pres=' + presYears.join(',') + ' mids=' + midYears.join(',') +
      ' house=' + houseYears.join(',') + ' senate=' + senateYears.join(','));
  });
}

/* ================================================================
   (4) campaignOpen true on election turn
   ================================================================ */
console.log('\n=== TEST 4: campaignOpen on election turn ===');
{
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var maxT = cadence === 'weekly' ? 52*6 : (cadence === 'monthly' ? 12*6 : 24);
    var foundElection = false;
    for (var t = 1; t <= maxT && !g.over; t++) {
      ENGINE.advanceTurn(g);
      if (g.elections.length > 0 && g.elections[g.elections.length - 1].turn === t) {
        foundElection = true;
        var open = ENGINE.campaignOpen(g);
        check(open === true, 'T4 ' + cadence + ': campaignOpen must be true on election turn ' + t + ' (year=' + g.year + '), got ' + open);
        break;
      }
    }
    check(foundElection, 'T4 ' + cadence + ': found an election turn within maxT=' + maxT);
    console.log('  ' + cadence + ': campaignOpen on election turn=' + (foundElection ? 'true' : 'NOT FOUND'));
  });
}

/* ================================================================
   (5) Full export/import round trip and deterministic continuation
   for each cadence
   ================================================================ */
console.log('\n=== TEST 5: Export/import round trip ===');
{
  ['quarterly','monthly','weekly'].forEach(function(cadence) {
    var g = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    var turnsBefore = cadence === 'weekly' ? 10 : (cadence === 'monthly' ? 4 : 2);
    for (var t = 0; t < turnsBefore; t++) ENGINE.advanceTurn(g);

    var exported = ENGINE.exportJSON(g);
    check(typeof exported === 'string' && exported.length > 100,
      'T5 ' + cadence + ': exportJSON produces string');

    var imported = ENGINE.importJSON(exported);
    check(imported.turn === g.turn, 'T5 ' + cadence + ': import turn matches (' + imported.turn + ' vs ' + g.turn + ')');
    var importedCadence = imported.clock ? imported.clock.cadence : null;
    check(importedCadence === cadence,
      'T5 ' + cadence + ': import cadence preserved (' + importedCadence + ' vs ' + cadence + ')');

    var contTurns = cadence === 'weekly' ? 5 : (cadence === 'monthly' ? 2 : 1);
    for (var i = 0; i < contTurns; i++) {
      ENGINE.advanceTurn(g);
      ENGINE.advanceTurn(imported);
    }

    var authOriginal = JSON.parse(ENGINE.exportJSON(g));
    var authImported = JSON.parse(ENGINE.exportJSON(imported));

    check(authOriginal.state.turn === authImported.state.turn,
      'T5 ' + cadence + ': continuation turn match (' + authOriginal.state.turn + ' vs ' + authImported.state.turn + ')');
    approx(authOriginal.state.gdp_level, authImported.state.gdp_level, 0.01,
      'T5 ' + cadence + ': continuation gdp_level match');
    approx(authOriginal.state.unemployment, authImported.state.unemployment, 0.001,
      'T5 ' + cadence + ': continuation unemployment match');
    approx(authOriginal.state.debt_gdp, authImported.state.debt_gdp, 0.01,
      'T5 ' + cadence + ': continuation debt_gdp match');
    approx(authOriginal.state.pc, authImported.state.pc, 0.01,
      'T5 ' + cadence + ': continuation pc match');

    console.log('  ' + cadence + ': round-trip OK, continuation ' + g.turn + ' turns');
  });
}

/* ================================================================
   (6) Continuous 2008->2016->2030 era transitions without reset
   of party/Acts/policies/metrics/funds/history
   ================================================================ */
console.log('\n=== TEST 6: Era transitions ===');
{
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  ENGINE.applyPolicy(g, 'housing', 'housingfirst');
  ENGINE.applyPolicy(g, 'healthcare', 'public');

  for (var t = 0; t < 32 && !g.over; t++) ENGINE.advanceTurn(g);

  var preTrans = {
    party: JSON.parse(JSON.stringify(g.party)),
    funds: g.funds,
    det: JSON.parse(JSON.stringify(g.det)),
    pol: JSON.parse(JSON.stringify(g.pol)),
    logLen: g.log.length,
    newsLen: g.newsLog.length,
    era: g.campaign.era
  };

  if (g.campaign && g.campaign.era === 'gfc2008' && g.year >= 2015) {
    var tr = CS.transitionEra(g, 'realign2016');
    check(tr.ok, 'T6: manual transition to realign2016 ok');
    check(tr.continuityCheck === 'PASS', 'T6: continuity check PASS');
  }

  check(g.party.house === preTrans.party.house, 'T6: house seats preserved across transition');
  check(g.party.senate === preTrans.party.senate, 'T6: senate seats preserved across transition');
  check(g.funds === preTrans.funds, 'T6: funds preserved across transition');
  check(g.det.education === preTrans.det.education, 'T6: det.education preserved across transition');
  check(g.log.length === preTrans.logLen, 'T6: history length unchanged across transition');
  check(g.newsLog.length === preTrans.newsLen, 'T6: newsLog length unchanged across transition');
  check(g.pol.housing.value === preTrans.pol.housing.value,
    'T6: housing policy preserved across transition (' + g.pol.housing.value + ' vs ' + preTrans.pol.housing.value + ')');
  check(g.pol.healthcare.value === preTrans.pol.healthcare.value,
    'T6: healthcare policy preserved across transition (' + g.pol.healthcare.value + ' vs ' + preTrans.pol.healthcare.value + ')');
  check(g.campaign.era === 'realign2016', 'T6: era changed to realign2016');

  for (var t2 = 0; t2 < 60 && !g.over; t2++) ENGINE.advanceTurn(g);

  var preTrans2 = {
    party: JSON.parse(JSON.stringify(g.party)),
    funds: g.funds,
    det: JSON.parse(JSON.stringify(g.det)),
    pol: JSON.parse(JSON.stringify(g.pol)),
    era: g.campaign.era
  };

  if (g.campaign && g.campaign.era === 'realign2016' && g.year >= 2029) {
    var tr2 = CS.transitionEra(g, 'dbe2030');
    check(tr2.ok, 'T6: manual transition to dbe2030 ok');
  }

  check(g.party.house === preTrans2.party.house, 'T6-2: house seats preserved across 2030 transition');
  check(g.party.senate === preTrans2.party.senate, 'T6-2: senate seats preserved across 2030 transition');
  check(g.funds === preTrans2.funds, 'T6-2: funds preserved across 2030 transition');
  check(g.pol.housing.value === preTrans2.pol.housing.value,
    'T6-2: housing policy preserved across 2030 transition (' + g.pol.housing.value + ' vs ' + preTrans2.pol.housing.value + ')');
  check(g.pol.healthcare.value === preTrans2.pol.healthcare.value,
    'T6-2: healthcare policy preserved across 2030 transition (' + g.pol.healthcare.value + ' vs ' + preTrans2.pol.healthcare.value + ')');
  check(g.campaign.era === 'dbe2030', 'T6: era changed to dbe2030');

  console.log('  era=' + g.campaign.era + ' year=' + g.year + ' turn=' + g.turn +
    ' party=' + JSON.stringify(g.party) + ' funds=' + g.funds);
}

/* ================================================================
   (7) Opposition activates on presidential loss and can return to power
   using real election flow, with clearly documented controlled setup.
   We disable continuous mode to prevent era transitions from shifting
   the election calendar mid-test.
   ================================================================ */
console.log('\n=== TEST 7: Opposition flow ===');
{
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  // Disable era transitions so the GFC election calendar stays intact
  g.continuous = false;
  OP.initOpposition(g);
  check(!g.opposition.active, 'T7: opposition inactive at start');

  // Advance to first presidential election (turn 20 = Q4 2012).
  // Tank approval right before the election to guarantee loss.
  for (var t = 0; t < 20 && !g.over; t++) {
    if (t === 19) ENGINE.GROUP_IDS.forEach(function(grp) { g.approval[grp] = 30; });
    ENGINE.advanceTurn(g);
  }

  var hadLoss = g.elections.length > 0 && !g.elections[g.elections.length - 1].won;
  check(hadLoss, 'T7: election loss occurred at turn 20');
  check(g.opposition && g.opposition.active, 'T7: opposition active after loss');
  check(!g.party.president, 'T7: president false after loss');

  // Advance to next presidential election (turn 36 = Q4 2016).
  // Keep approval high from turn 32 onward to guarantee a win.
  while (g.turn < 36 && !g.over) {
    if (g.turn >= 32) ENGINE.GROUP_IDS.forEach(function(grp) { g.approval[grp] = 80; });
    ENGINE.advanceTurn(g);
  }

  var hadWin = g.elections.length > 1 && g.elections[g.elections.length - 1].won;
  check(hadWin, 'T7: won back presidency at turn 36');
  check(!g.opposition.active, 'T7: opposition deactivated after return to power');
  check(g.party.president, 'T7: president true after return to power');
  check(g.opposition.returnPath.consecutiveWins >= 1, 'T7: consecutiveWins incremented');

  console.log('  active=' + g.opposition.active + ' president=' + g.party.president +
    ' turn=' + g.turn + ' elections=' + JSON.stringify(g.elections.map(function(e) {
      return { turn: e.turn, year: e.year, pct: e.pct, won: e.won };
    })));
}

/* ================================================================
   (8) Big Cycle lag/hysteresis elapsed-time behavior
   ================================================================ */
console.log('\n=== TEST 8: Big Cycle lag/hysteresis ===');
{
  // (a) Deterministic init
  var d1 = BC.initDeterminants('gfc2008');
  var d2 = BC.initDeterminants('gfc2008');
  check(deepEqual(d1, d2), 'T8a: deterministic init for same seed');

  // (b) Hysteresis: rapid flip-flop should be suppressed
  var detH = BC.initDeterminants('test-hyst');
  var stateH = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
  var memH = {};
  var flips = 0;
  for (var j = 0; j < 20; j++) {
    detH = BC.tickDeterminants(detH, {}, 0.25, memH);
    var prev = stateH.stage;
    stateH = BC.classifyStage(detH, stateH, 0.25);
    if (stateH.stage !== prev) flips++;
  }
  check(flips <= 2, 'T8b: hysteresis prevents rapid flip-flop (flips=' + flips + '/20)');

  // (c) Elapsed-time invariance: same total elapsed years should produce
  // the same stage classification regardless of cadence (quarterly vs weekly)
  var detQ = BC.initDeterminants('test-elapsed');
  var stateQ = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
  var memQ = {};
  for (var q = 0; q < 4; q++) {
    detQ = BC.tickDeterminants(detQ, {}, 0.25, memQ);
    stateQ = BC.classifyStage(detQ, stateQ, 0.25);
  }

  var detW = BC.initDeterminants('test-elapsed');
  var stateW = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
  var memW = {};
  for (var w = 0; w < 52; w++) {
    detW = BC.tickDeterminants(detW, {}, 1/52, memW);
    stateW = BC.classifyStage(detW, stateW, 1/52);
  }
  check(stateQ.stage === stateW.stage,
    'T8c: quarterly vs weekly same elapsed stage: ' + stateQ.stage + ' vs ' + stateW.stage);

  // (d) Coupling lag: education->innovation with 5-year lag
  var detC = BC.initDeterminants('test-coupling');
  detC.education = 90;
  var memC = {};
  var innovStart = detC.innovation;
  for (var k = 0; k < 20; k++) {
    detC = BC.tickDeterminants(detC, {}, 0.25, memC);
  }
  check(detC.innovation > innovStart,
    'T8d: education->innovation coupling raises innovation over 5yr (' + f(innovStart,2) + ' -> ' + f(detC.innovation,2) + ')');

  // (e) Engine-integrated Big Cycle: determinants drift by elapsed time,
  // not turn count. After 1 year, the Big Cycle determinants should have
  // changed measurably, and the coupling memory should reflect elapsed time.
  var gBC = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  var detBefore = JSON.parse(JSON.stringify(gBC.bigCycle.det));
  for (var e = 0; e < 4; e++) ENGINE.advanceTurn(gBC);
  var detAfter = gBC.bigCycle.det;
  var changed = ENGINE.DET_IDS.some(function(d) {
    return Math.abs(detAfter[d] - detBefore[d]) > 0.001;
  });
  check(changed, 'T8e: Big Cycle determinants changed after 1 year of engine turns');
  check(gBC.bigCycle.stage.stageElapsedYears > 0.99,
    'T8e: Big Cycle stage elapsed years > 0.99 after 4 quarters, got ' + f(gBC.bigCycle.stage.stageElapsedYears,2));
  // Verify coupling memory accumulated elapsed time
  var memKeys = Object.keys(gBC.bigCycle.couplingMemory);
  check(memKeys.length > 0, 'T8e: coupling memory has entries after 1 year');
  var hasElapsed = memKeys.some(function(k) {
    return gBC.bigCycle.couplingMemory[k].elapsed > 0.99;
  });
  check(hasElapsed, 'T8e: coupling memory elapsed > 0.99 after 1 year');

  console.log('  init deterministic=' + deepEqual(d1,d2) + ' hysteresis flips=' + flips +
    '/20 elapsed stage q=' + stateQ.stage + ' w=' + stateW.stage +
    ' coupling innov ' + f(innovStart,2) + '->' + f(detC.innovation,2) +
    ' engine stage=' + gBC.bigCycle.stage.stage + ' elapsed=' + f(gBC.bigCycle.stage.stageElapsedYears,2));
}

/* ================================================================
   (9) Full weekly campaign: 2008 -> 2015 report -> 2016 ->
       2029 report -> 2030, with automatic transitions, complete
       reportable news history, bounded runtime, and save continuation.
   ================================================================ */
console.log('\n=== TEST 9: Full weekly 2008-2030 campaign ===');
{
  var gLong = ENGINE.createGame('gfc2008', 'govern', { cadence: 'weekly' });
  ENGINE.applyPolicy(gLong, 'housing', 'housingfirst');
  ENGINE.applyPolicy(gLong, 'healthcare', 'public');

  function continuitySnapshot(st) {
    return JSON.stringify({
      party: st.party,
      pol: st.pol,
      budget: st.budget,
      sectors: st.sectors,
      det: st.det,
      approval: st.approval,
      financeAccounts: st.financeAccounts,
      swf: st.swf,
      acquisitions: st.acquisitions,
      superPACs: st.superPACs,
      funds: st.funds,
      gdp_level: st.gdp_level,
      debt_gdp: st.debt_gdp,
      unemployment: st.unemployment,
      logLength: st.log.length,
      firstLog: st.log[0] || null,
      newsLength: st.newsLog.length,
      firstNews: st.newsLog[0] || null,
      lastNews: st.newsLog[st.newsLog.length - 1] || null
    });
  }

  var transitionEvidence = [];
  var originalTransition = CS.transitionEra;
  CS.transitionEra = function (st, next) {
    var before = continuitySnapshot(st);
    var beforeClock = { year: st.year, quarter: st.quarter };
    var result = originalTransition(st, next);
    var boundary = st.campaign.boundaries[st.campaign.boundaries.length - 1];
    transitionEvidence.push({
      next: next,
      result: result,
      preserved: before === continuitySnapshot(st),
      clockPreserved: beforeClock.year === st.year && beforeClock.quarter === st.quarter,
      boundaryClockPreserved: boundary && boundary.type === 'transition' &&
        boundary.year === beforeClock.year && boundary.quarter === beforeClock.quarter
    });
    return result;
  };

  var started = process.hrtime.bigint();
  try {
    while (!gLong.over && gLong.turn < 1300 &&
           !(gLong.campaign.era === 'dbe2030' && gLong.year >= 2030)) {
      ENGINE.advanceTurn(gLong);
    }
  } finally {
    CS.transitionEra = originalTransition;
  }
  var elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;

  check(!gLong.over, 'T9: weekly campaign remains playable through 2030 (' + (gLong.overReason || 'not over') + ')');
  check(gLong.campaign.era === 'dbe2030' && gLong.year >= 2030,
    'T9: reaches 2030 DBE era automatically, got ' + gLong.campaign.era + '/' + gLong.year);
  check(gLong.campaign.eraHistory.length === 2,
    'T9: generates exactly two era reports, got ' + gLong.campaign.eraHistory.length);
  check(gLong.campaign.eraHistory.map(function (r) { return r.era; }).join(',') === 'gfc2008,realign2016',
    'T9: era reports cover GFC and Realignment in order');
  check(gLong.campaign.eraHistory.map(function (r) { return r.yearEnd; }).join(',') === '2015,2029',
    'T9: automatic era reports summarize completed 2015 and 2029 eras, not the following transition year');
  check(gLong.campaign.eraHistory.map(function (r) { return r.yearStart; }).join(',') === '2008,2016',
    'T9: later-era reports start at their transition year rather than the following report year');
  var transitionBoundaries = gLong.campaign.boundaries.filter(function (b) { return b.type === 'transition'; });
  check(transitionBoundaries.length === 2 && gLong.campaign.eraHistory[0].turnStart === 0 &&
    gLong.campaign.eraHistory[1].turnStart === transitionBoundaries[0].turn &&
    gLong.campaign.eraHistory[0].turnEnd + 1 === gLong.campaign.eraHistory[1].turnStart,
    'T9: era-report turn intervals start at the actual start/transition boundaries without overlap');
  gLong.campaign.eraHistory.forEach(function (r) {
    var expectedElections = gLong.elections.filter(function (e) {
      return e.turn >= r.turnStart && e.turn <= r.turnEnd;
    }).map(function (e) { return e.turn; });
    var expectedMidterms = gLong.midterms.filter(function (m) {
      return m.turn >= r.turnStart && m.turn <= r.turnEnd;
    }).map(function (m) { return m.turn; });
    check(JSON.stringify(r.elections.map(function (e) { return e.turn; })) === JSON.stringify(expectedElections) &&
      JSON.stringify(r.midterms.map(function (m) { return m.turn; })) === JSON.stringify(expectedMidterms),
      'T9: ' + r.era + ' report includes exactly its own elections and midterms');
  });
  check(gLong.campaign.eraHistory.map(function (r) {
    return r.elections.map(function (e) { return e.year; }).join(',');
  }).join('|') === '2012|2020,2024,2028' && gLong.campaign.eraHistory.map(function (r) {
    return r.midterms.map(function (m) { return m.year; }).join(',');
  }).join('|') === '2010,2014|2018,2022,2026',
    'T9: Realignment report excludes GFC-era 2010/2012/2014 contests');
  check(transitionEvidence.length === 2 && transitionEvidence.every(function (e) {
    return e.result.ok && e.result.continuityCheck === 'PASS' && e.preserved;
  }), 'T9: both automatic transitions preserve party, Acts, policies, metrics, funds, finance, and history');
  check(transitionEvidence.length === 2 && transitionEvidence.every(function (e) {
    return e.clockPreserved && e.boundaryClockPreserved;
  }), 'T9: transitions preserve the canonical date and record the actual activation quarter');
  check(gLong.pol.housing && typeof gLong.pol.housing.value === 'string' &&
    gLong.pol.healthcare && typeof gLong.pol.healthcare.value === 'string',
    'T9: policy state remains defined after the complete campaign (transition snapshots above prove no era reset)');
  check(gLong.newsLog.length > 600, 'T9: authoritative news history grows beyond the old 600-item cap');
  check(gLong.newsLog.length && gLong.newsLog[0].turn === 1,
    'T9: earliest news record remains available for Report/export');
  check(gLong.log.length === gLong.turn && gLong.snapshots.length === gLong.turn,
    'T9: turn log and snapshots retain one record per played period');
  check(finite(gLong), 'T9: full-campaign state remains finite');
  check(Number.isInteger(gLong.party.house) && Number.isInteger(gLong.party.senate) &&
    Number.isInteger(gLong.party.governors), 'T9: institutional membership remains integer');

  var exportedLong = ENGINE.exportJSON(gLong);
  var importedLong = ENGINE.importJSON(exportedLong);
  for (var c = 0; c < 3 && !gLong.over; c++) {
    ENGINE.advanceTurn(gLong);
    ENGINE.advanceTurn(importedLong);
  }
  check(importedLong.turn === gLong.turn && importedLong.gdp_level === gLong.gdp_level &&
    importedLong.debt_gdp === gLong.debt_gdp && importedLong.newsLog.length === gLong.newsLog.length,
    'T9: full-campaign import continues deterministically with complete history');

  console.log('  era=' + gLong.campaign.era + ' year=' + gLong.year + ' turns=' + gLong.turn +
    ' reports=' + gLong.campaign.eraHistory.length + ' news=' + gLong.newsLog.length +
    ' exportKB=' + Math.round(exportedLong.length / 1024) + ' runtimeMs=' + elapsedMs.toFixed(1));
}

/* ================================================================
   Summary
   ================================================================ */
console.log('\n=== SUMMARY ===');
if (failures.length === 0) {
  console.log('All vNext integration tests PASSED');
  process.exit(0);
} else {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function(f) { console.log('  ✗ ' + f); });
  process.exit(1);
}
