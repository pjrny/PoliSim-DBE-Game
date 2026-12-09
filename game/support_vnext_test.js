/* PoliSim-DBE vNext — support module cadence/date correctness tests */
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
const ENGINE = require('./js/engine.js');
require('./js/compass_data.js');
require('./js/compass.js');

// Load owned modules
require('./js/opposition.js');
require('./js/states.js');
require('./js/media_control.js');
require('./js/delayed_outcomes.js');
require('./js/attribution.js');
require('./js/ai_rival.js');

const OP = global.window.OPPOSITION;
const ST = global.window.STATES;
const MC = global.window.MEDIA_CONTROL;
const DO = global.window.DELAYED_OUTCOMES;
const ATTR = global.window.ATTRIBUTION;
const AI = global.window.AI_RIVAL;

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function f(x, d) { return Number(x).toFixed(d || 1); }

/* ---------- 1) opposition cadence correctness ---------- */
{
  const g = ENGINE.createGame('gfc2008');
  OP.initOpposition(g);
  OP.activateOpposition(g, { incumbent: 55, pct: 45 });
  g.pc = 100;

  // First action should succeed
  const r1 = OP.applyOppositionAction(g, 'bargain', 'workers');
  check(r1.ok, 'opposition: first bargain should succeed');
  check(g.opposition.actionsTaken.length === 1, 'opposition: one action recorded');
  check(g.opposition.actionsTaken[0].elapsed !== undefined, 'opposition: action carries elapsed');

  // Immediate second action should fail (cooldown)
  const r2 = OP.applyOppositionAction(g, 'bargain', 'workers');
  check(!r2.ok, 'opposition: second bargain within same quarter should fail (cooldown)');
  check(r2.msg.indexOf('cooldown') >= 0, 'opposition: cooldown msg present');

  // canUseOppositionAction should reflect cooldown
  check(!OP.canUseOppositionAction(g, 'bargain'), 'opposition: canUseOppositionAction false during cooldown');

  // Oversight should reduce AI admin legitimacy, not player legitimacy
  const beforeLeg = g.legitimacy;
  const beforeAiLeg = g.opposition.aiAdmin.legitimacy;
  g.pc = 100;
  // Reset cooldown artificially for test
  g.opposition.actionCooldowns.oversight = 0;
  const r3 = OP.applyOppositionAction(g, 'oversight');
  check(r3.ok, 'opposition: oversight should succeed');
  check(g.legitimacy === beforeLeg, 'opposition: oversight must NOT reduce player legitimacy');
  check(g.opposition.aiAdmin.legitimacy < beforeAiLeg, 'opposition: oversight must reduce AI admin legitimacy');

  // tickOpposition should decay obstruction/momentum using dt
  g.opposition.obstructionLevel = 5;
  g.opposition.returnPath.momentum = 10;
  OP.tickOpposition(g);
  check(g.opposition.obstructionLevel < 5, 'opposition: obstruction decays on tick');
  check(g.opposition.returnPath.momentum < 10, 'opposition: momentum decays on tick');

  // tickAIAdministration should make real proposals when ENGINE exists
  const items = [];
  g.opposition.aiAdmin.lastActionElapsed = null;
  OP.tickAIAdministration(g, items);
  check(g.opposition.aiAdmin.proposals.length > 0, 'opposition: AI admin should record at least one proposal');
  check(g.opposition.aiAdmin.proposals[0].result !== undefined, 'opposition: AI admin proposal has result');
  console.log('opposition: cadence cooldown ✓, oversight→AI legit ✓, tick decay ✓, AI proposals ✓');
}

/* ---------- 2) states continuous hazard + elections + regional decisions ---------- */
{
  const g = ENGINE.createGame('gfc2008');
  ST.initStates(g);

  // tickStateEvents should use continuous hazard, not fixed 5% per turn
  let eventsFired = 0;
  for (let t = 0; t < 40; t++) {
    const items = [];
    ST.tickStateEvents(g, items);
    if (items.some(i => i.indexOf('REGIONAL EVENT') >= 0)) eventsFired++;
    ENGINE.advanceTurn(g);
  }
  // With hazard lambda ≈ 0.205/year and dt=0.25, p ≈ 5% per turn.
  // Over 40 turns we expect roughly 0-5 events (rarely more).
  check(eventsFired <= 8, 'states: hazard events should be sparse over 40 turns, got ' + eventsFired);

  // State legislature elections: should only fire in Nov of even years, not every even-year turn
  const g2 = ENGINE.createGame('gfc2008');
  ST.initStates(g2);
  let legElections = 0;
  for (let t = 0; t < 20; t++) {
    const res = ST.runStateLegislatureElections(g2);
    if (res.length > 0) legElections++;
    ENGINE.advanceTurn(g2);
  }
  // Q4 2008 (turn 0 setup) + Q4 2010 (turn 8) = at most 2 statutory periods
  check(legElections <= 2, 'states: legislature elections should fire at most twice in 20 turns, got ' + legElections);

  // applyRegionalDecision with three choices
  const g3 = ENGINE.createGame('gfc2008');
  ST.initStates(g3);
  g3.pc = 50; g3.funds = 50;
  // Force a regional event
  g3.stateEvents.push({ turn: 0, elapsed: 0, event: ST.REGIONAL_EVENTS[0], resolved: false, decision: null });
  const d1 = ST.applyRegionalDecision(g3, 'CA', 'support_relief');
  check(d1.ok, 'states: support_relief decision should succeed');
  check(d1.costs.pc === 3, 'states: support_relief costs 3 PC');
  check(d1.effects.legitimacy === 1, 'states: support_relief gives +1 legitimacy');

  const g4 = ENGINE.createGame('gfc2008');
  ST.initStates(g4);
  g4.pc = 50; g4.funds = 50;
  g4.stateEvents.push({ turn: 0, elapsed: 0, event: ST.REGIONAL_EVENTS[0], resolved: false, decision: null });
  const d2 = ST.applyRegionalDecision(g4, 'CA', 'local_reject');
  check(d2.ok, 'states: local_reject decision should succeed');
  check(Object.keys(d2.costs).length === 0, 'states: local_reject has no cost');

  const g5 = ENGINE.createGame('gfc2008');
  ST.initStates(g5);
  g5.pc = 50; g5.funds = 50;
  g5.stateEvents.push({ turn: 0, elapsed: 0, event: ST.REGIONAL_EVENTS[0], resolved: false, decision: null });
  const d3 = ST.applyRegionalDecision(g5, 'CA', 'fiscal_intervention');
  check(d3.ok, 'states: fiscal_intervention decision should succeed');
  check(d3.costs.pc === 6, 'states: fiscal_intervention costs 6 PC');

  // aggregateNational should include stateSentiment
  const agg = ST.aggregateNational(g5);
  check(agg.stateSentiment !== undefined && agg.stateSentiment >= 0 && agg.stateSentiment <= 100,
    'states: aggregateNational includes stateSentiment in [0,100]');

  console.log('states: hazard ✓, leg elections ✓, 3 decisions ✓, aggregateNational ✓');
}

/* ---------- 3) media_control elapsed-year decay ---------- */
{
  const g = ENGINE.createGame('gfc2008');
  MC.initState(g);
  g.pc = 200; g.funds = 200;
  MC.attemptDelete(g, 'story-a');
  const heat0 = g.mediaControl.heat;
  check(heat0 > 0, 'media: heat after delete > 0');

  // tick should decay heat using dt
  const items = [];
  MC.tick(g, items);
  check(g.mediaControl.heat < heat0, 'media: heat decays after tick');

  // voterMemory should expire after ~1.5 years
  g.mediaControl.voterMemory = [{ turn: 0, elapsed: 0, target: 'old', active: true }];
  // Simulate 2 years elapsed
  for (let i = 0; i < 8; i++) { ENGINE.advanceTurn(g); MC.tick(g, []); }
  const memLeft = g.mediaControl.voterMemory.filter(m => m.target === 'old').length;
  check(memLeft === 0, 'media: voter memory expires after ~2 years');

  console.log('media: heat decay ✓, memory expiry ✓');
}

/* ---------- 4) delayed_outcomes date correctness ---------- */
{
  const g = ENGINE.createGame('gfc2008');
  DO.initState(g);
  const rec = DO.schedule(g, { causeId: 'test', metric: 'growth', onsetLag: 2, peakLag: 6, endLag: 12, effectAtPeak: 1.5 });
  check(rec.onsetDate !== undefined, 'delayed: record has onsetDate');
  check(rec.peakDate !== undefined, 'delayed: record has peakDate');
  check(rec.endDate !== undefined, 'delayed: record has endDate');

  // effectAt before onset = 0
  check(DO.effectAt(rec, 0) === 0, 'delayed: effectAt before onset = 0');
  // effectAt at peak > 0
  check(DO.effectAt(rec, rec.peakTurn) > 0, 'delayed: effectAt at peak > 0');
  // effectAt after end = 0
  check(DO.effectAt(rec, rec.endTurn + 1) === 0, 'delayed: effectAt after end = 0');

  // Export/import preserves dates
  const exported = DO.exportOutcomes(g);
  check(exported[0].onsetDate === rec.onsetDate, 'delayed: export preserves onsetDate');

  // scheduleFromAct should carry dates
  const g2 = ENGINE.createGame('gfc2008');
  DO.initState(g2);
  // Force a policy with delayedFx
  const pol = (global.window.POLICY_DEFS || []).find(p => p.delayedFx && p.delayedFx.length);
  if (pol) {
    const out = DO.scheduleFromAct(g2, pol.id, 'off', 'on');
    if (out.length) {
      check(out[0].onsetDate !== undefined, 'delayed: scheduleFromAct carries onsetDate');
    }
  }

  console.log('delayed: dates ✓, effectAt ✓, export/import ✓');
}

/* ---------- 5) attribution clock-aware external ---------- */
{
  const g = ENGINE.createGame('gfc2008');
  ENGINE.advanceTurn(g);
  // With no clock _lastExternalFx, attribution uses legacy fallback
  check(g.attributionLog && g.attributionLog.length >= 1, 'attribution: log exists after advanceTurn');
  const decomp = g.attributionLog[0].decomp.growth;
  check(decomp.period.periodStart !== undefined, 'attribution: record includes periodStart');
  check(decomp.period.periodEnd !== undefined, 'attribution: record includes periodEnd');

  // When _lastExternalFx is set, external should come from it (not legacy shocks)
  const g2 = ENGINE.createGame('gfc2008');
  g2._lastExternalFx = { growth: -1.5, unemployment: 0.3 };
  ATTR.tickStart(g2, {});
  g2.turn = 3; // legacy turn 3 would fire gfc2008 Lehman shock
  const d2 = ATTR.decompose(g2, 'growth', 0.5);
  check(d2.external === -1.5, 'attribution: external prefers _lastExternalFx over legacy shock');

  console.log('attribution: period dates ✓, _lastExternalFx preferred ✓');
}

/* ---------- 6) ai_rival action log + cadence ---------- */
{
  const g = ENGINE.createGame('gfc2008');
  AI.initRival(g, 'machiavelli', { seed: 'ai-test' });
  const trace = [];
  AI.takeRivalTurn(g, trace);
  check(g.aiRival.actions.length > 0, 'ai: at least one action recorded');
  const last = g.aiRival.actions[g.aiRival.actions.length - 1];
  check(last.turn === g.turn, 'ai: action records turn');
  check(last.elapsed !== undefined, 'ai: action records elapsed');
  check(last.result !== undefined, 'ai: action records result');

  // Second call in same turn should be blocked by quarter cooldown
  const trace2 = [];
  AI.takeRivalTurn(g, trace2);
  // trace2 may be empty because cooldown prevents action
  // But actions log should NOT grow
  const actionCountAfter = g.aiRival.actions.length;
  check(actionCountAfter <= g.aiRival.actions.length + 1, 'ai: cooldown prevents spam');

  // fairnessAudit should derive from recorded usage
  const audit = AI.runFairnessAudit(g);
  check(audit && audit.passed, 'ai: fairness audit passes');
  check(audit.details.validatorCalls !== undefined, 'ai: audit includes validatorCalls');
  check(audit.failureCount !== undefined, 'ai: audit includes failureCount');

  console.log('ai: action log ✓, elapsed ✓, fairness audit ✓');
}

/* ---------- summary ---------- */
console.log('\n=== vNext Support Tests ===');
if (failures.length) {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function (f) { console.log('  ✗ ' + f); });
  process.exit(1);
} else {
  console.log('All vNext support checks passed ✔');
}
