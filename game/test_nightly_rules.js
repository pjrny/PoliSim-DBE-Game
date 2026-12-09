#!/usr/bin/env node
/* test_nightly_rules.js — focused tests for nightly RULES E–J
   Each rule: good fixture (current engine) should not flag;
   bad fixture (simulated bug via _testHooks.runNoOp) must be detected.
*/
'use strict';

/* ---- boot the headless game stack (same order as run_nightly.js) ---- */
global.window = {};
require('./js/data.js');
require('./js/acts_content.js');
require('./js/scenario_2016.js');
require('./js/realworld_events.js');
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

const N = require('./run_nightly.js');

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

/* ================================================================
   Helper: temporarily set _testHooks.runNoOp, run fn, restore
   ================================================================ */
function withRunNoOpMock(mockFn, fn) {
  const orig = N._testHooks.runNoOp;
  N._testHooks.runNoOp = mockFn;
  try { return fn(); } finally { N._testHooks.runNoOp = orig; }
}

/* ================================================================
   RULE E — Cadence equivalence
   ================================================================ */
console.log('--- RULE E: cadence equivalence ---');
(function() {
  const good = N.ruleE_cadenceEquivalence({});
  const goodE = good.filter(f => f.rule === 'E');
  check(goodE.length === 0, 'E-good: expected 0 flags, got ' + goodE.length);
  console.log('  good fixture: ' + goodE.length + ' E flags');

  // Bad fixture: corrupt quarterly gdp_level to force divergence
  const bad = withRunNoOpMock(function(scenario, cadence, turns) {
    const g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    for (let t = 0; t < turns && !g.over; t++) ENGINE.advanceTurn(g);
    if (cadence === 'quarterly') g.gdp_level += 5000;
    return g;
  }, function() { return N.ruleE_cadenceEquivalence({}); });
  const badE = bad.filter(f => f.rule === 'E');
  check(badE.length > 0, 'E-bad: expected >0 flags after injecting divergence, got ' + badE.length);
  console.log('  bad fixture:  ' + badE.length + ' E flags (injected +5000 gdp_level on quarterly)');
})();

/* ================================================================
   RULE F — Fiscal identities
   ================================================================ */
console.log('--- RULE F: fiscal identities ---');
(function() {
  const good = N.ruleF_fiscalIdentities({});
  const goodF = good.filter(f => f.rule === 'F');
  check(goodF.length === 0, 'F-good: expected 0 flags, got ' + goodF.length);
  console.log('  good fixture: ' + goodF.length + ' F flags');

  // Bad fixture: corrupt debt_bn to break debt/GDP identity
  const bad = withRunNoOpMock(function(scenario, cadence, turns) {
    const g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    for (let t = 0; t < turns && !g.over; t++) ENGINE.advanceTurn(g);
    if (g.debt_bn) g.debt_bn *= 2;
    return g;
  }, function() { return N.ruleF_fiscalIdentities({}); });
  const badF = bad.filter(f => f.rule === 'F');
  check(badF.length > 0, 'F-bad: expected >0 flags after corrupting debt_bn, got ' + badF.length);
  console.log('  bad fixture:  ' + badF.length + ' F flags (injected debt_bn*2)');
})();

/* ================================================================
   RULE G — Statutory elections
   ================================================================ */
console.log('--- RULE G: statutory elections ---');
(function() {
  const good = N.ruleG_statutoryElections({});
  const goodG = good.filter(f => f.rule === 'G');
  check(goodG.length === 0, 'G-good: expected 0 flags, got ' + goodG.length);
  console.log('  good fixture: ' + goodG.length + ' G flags');

  // Bad fixture: corrupt EC total to 537
  const bad = withRunNoOpMock(function(scenario, cadence, turns) {
    const g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    for (let t = 0; t < turns && !g.over; t++) ENGINE.advanceTurn(g);
    if (g.elections && g.elections[0] && g.elections[0].electoralCollege) {
      g.elections[0].electoralCollege.totalEV = 537;
    }
    return g;
  }, function() { return N.ruleG_statutoryElections({}); });
  const badG = bad.filter(f => f.rule === 'G');
  check(badG.length > 0, 'G-bad: expected >0 flags after corrupting totalEV, got ' + badG.length);
  console.log('  bad fixture:  ' + badG.length + ' G flags (injected totalEV=537)');
})();

/* ================================================================
   RULE H — Save/import and era continuity
   ================================================================ */
console.log('--- RULE H: save/import and era continuity ---');
(function() {
  const good = N.ruleH_saveImportEra({});
  const goodH = good.filter(f => f.rule === 'H');
  check(goodH.length === 0, 'H-good: expected 0 flags, got ' + goodH.length);
  console.log('  good fixture: ' + goodH.length + ' H flags');

  // Bad fixture: corrupt importJSON to return different gdp_level
  const origImport = ENGINE.importJSON;
  ENGINE.importJSON = function(payload) {
    const g = origImport(payload);
    g.gdp_level += 1000;
    return g;
  };
  let bad;
  try { bad = N.ruleH_saveImportEra({}); } finally { ENGINE.importJSON = origImport; }
  const badH = bad.filter(f => f.rule === 'H');
  check(badH.length > 0, 'H-bad: expected >0 flags after corrupting importJSON, got ' + badH.length);
  console.log('  bad fixture:  ' + badH.length + ' H flags (injected importJSON gdp_level+1000)');
})();

/* ================================================================
   RULE I — Court provenance and AI rival fairness
   ================================================================ */
console.log('--- RULE I: court and AI rival ---');
(function() {
  const good = N.ruleI_courtAndAIRival({});
  const goodI = good.filter(f => f.rule === 'I');
  check(goodI.length === 0, 'I-good: expected 0 flags, got ' + goodI.length);
  console.log('  good fixture: ' + goodI.length + ' I flags');

  // Bad fixture: remove liberalVotes from a court case
  const bad = withRunNoOpMock(function(scenario, cadence, turns) {
    const g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    for (let t = 0; t < turns && !g.over; t++) ENGINE.advanceTurn(g);
    if (g.supremeCourt && g.supremeCourt.cases && g.supremeCourt.cases[0]) {
      delete g.supremeCourt.cases[0].liberalVotes;
    }
    return g;
  }, function() { return N.ruleI_courtAndAIRival({}); });
  const badI = bad.filter(f => f.rule === 'I');
  check(badI.length > 0, 'I-bad: expected >0 flags after removing liberalVotes, got ' + badI.length);
  console.log('  bad fixture:  ' + badI.length + ' I flags (deleted liberalVotes on case[0])');
})();

/* ================================================================
   RULE J — Finite long-run, no hard floors/clamps
   ================================================================ */
console.log('--- RULE J: finite long-run / bounds ---');
(function() {
  const good = N.ruleJ_longRunBounds({});
  const goodJ = good.filter(f => f.rule === 'J');
  check(goodJ.length === 0, 'J-good: expected 0 flags, got ' + goodJ.length);
  console.log('  good fixture: ' + goodJ.length + ' J flags');

  // Bad fixture: inject Infinity into a metric
  const bad = withRunNoOpMock(function(scenario, cadence, turns) {
    const g = ENGINE.createGame(scenario, 'govern', { cadence: cadence });
    for (let t = 0; t < turns && !g.over; t++) ENGINE.advanceTurn(g);
    g.gdp_level = Infinity;
    return g;
  }, function() { return N.ruleJ_longRunBounds({}); });
  const badJ = bad.filter(f => f.rule === 'J');
  check(badJ.length > 0, 'J-bad: expected >0 flags after injecting Infinity, got ' + badJ.length);
  console.log('  bad fixture:  ' + badJ.length + ' J flags (injected gdp_level=Infinity)');
})();

/* ================================================================
   Summary
   ================================================================ */
console.log('\n=== SUMMARY ===');
if (failures.length === 0) {
  console.log('All nightly rule tests PASSED');
  process.exit(0);
} else {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function(f) { console.log('  x ' + f); });
  process.exit(1);
}
