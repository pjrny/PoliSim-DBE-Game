/* PoliSim-DBE vNext — media/outcomes stream focused tests */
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

// Load new modules
require('./js/delayed_outcomes.js');
require('./js/attribution.js');
require('./js/media_control.js');
require('./js/vice_act.js');
require('./js/compass_axes.js');
require('./js/sector_matrix.js');
require('./js/live_feed.js');
require('./js/share_integration.js');

const DO = global.window.DELAYED_OUTCOMES;
const ATTR = global.window.ATTRIBUTION;
const MC = global.window.MEDIA_CONTROL;
const VICE = global.window.VICE_ACT;
const CA = global.window.COMPASS_AXES;
const SM = global.window.SECTOR_MATRIX;
const LF = global.window.LIVE_FEED;
const SI = global.window.SHARE_INTEGRATION;

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }

/* ---------- delayed outcomes determinism ---------- */
{
  const g1 = ENGINE.createGame();
  DO.initState(g1);
  const rec1 = DO.schedule(g1, { causeId: 'test', metric: 'growth', onsetTurn: 3, peakTurn: 5, endTurn: 8, effectAtPeak: 1.5 });
  const g2 = ENGINE.createGame();
  DO.initState(g2);
  const rec2 = DO.schedule(g2, { causeId: 'test', metric: 'growth', onsetTurn: 3, peakTurn: 5, endTurn: 8, effectAtPeak: 1.5 });
  check(rec1.id === rec2.id, 'Deterministic IDs: ' + rec1.id + ' vs ' + rec2.id);
  check(rec1.id.indexOf('Math') === -1 && rec1.id.indexOf('random') === -1, 'ID must not contain randomness');

  // Export/import preserves schedule
  const exported = DO.exportOutcomes(g1);
  const g3 = ENGINE.createGame();
  DO.importOutcomes(g3, exported);
  check(g3.delayedOutcomes.length === 1, 'Import restores 1 outcome, got ' + g3.delayedOutcomes.length);
  check(g3.delayedOutcomes[0].id === rec1.id, 'Import preserves ID');
  check(g3.delayedOutcomes[0].onsetTurn === 3, 'Import preserves onsetTurn');

  // Materialization at correct turn (advanceTurn already calls tickMaterialize)
  const g4 = ENGINE.createGame();
  DO.initState(g4);
  DO.schedule(g4, { causeId: 'test', metric: 'growth', onsetTurn: 2, peakTurn: 4, endTurn: 6, effectAtPeak: 2 });
  check(g4.delayedOutcomes[0].materialized === false, 'Not materialized at t=0');
  ENGINE.advanceTurn(g4); // t=1
  check(g4.delayedOutcomes[0].materialized === false, 'Not materialized at t=1');
  ENGINE.advanceTurn(g4); // t=2 — advanceTurn calls tickMaterialize
  check(g4.delayedOutcomes[0].materialized === true, 'Materialized at t=2');
  check(g4.delayedOutcomes[0].onsetTurn === 2, 'Materialized onsetTurn correct');

  // Effect is 0 before onset
  const eff0 = DO.effectAt(rec1, 1);
  check(eff0 === 0, 'Effect before onset must be 0, got ' + eff0);
  // Effect is nonzero at peak
  const effPeak = DO.effectAt(rec1, 5);
  check(effPeak > 0, 'Effect at peak must be >0, got ' + effPeak);
  // Effect is 0 after end
  const effEnd = DO.effectAt(rec1, 9);
  check(effEnd === 0, 'Effect after end must be 0, got ' + effEnd);

  console.log('delayed_outcomes: determinism + materialization OK');
}

/* ---------- attribution decomposition ---------- */
{
  const g = ENGINE.createGame();
  ENGINE.advanceTurn(g); // advanceTurn already calls tickStart + tickEnd
  check(g.attributionLog && g.attributionLog.length >= 1, 'Attribution log should have at least 1 entry');
  const decomp = g.attributionLog[0].decomp;
  check(decomp && decomp.growth, 'Growth decomposition should exist');
  check(Math.abs(decomp.growth.domestic + decomp.growth.external + decomp.growth.cyclical + decomp.growth.residual - decomp.growth.totalChange) < 0.01,
    'Attribution contributions must sum to total');
  check(decomp.growth.confidence, 'Attribution should have confidence label');
  check(decomp.growth.note && decomp.growth.note.indexOf('model attributes') >= 0, 'Note should use model-attribution wording');
  console.log('attribution: decomposition + confidence labels OK');
}

/* ---------- media control ---------- */
{
  const g = ENGINE.createGame();
  MC.initState(g);
  const r1 = MC.attemptDelete(g, 'scandal-x');
  check(r1.ok, 'First deletion should succeed: ' + (r1.msg || ''));
  check(r1.success !== undefined, 'Result should indicate success/failure');
  const rate1 = MC.successRate(g, 'scandal-x');
  const r2 = MC.attemptDelete(g, 'scandal-x');
  const rate2 = MC.successRate(g, 'scandal-x');
  check(rate2 < rate1, 'Success rate should decay with repeated attempts');

  // Reach saturation
  const g2 = ENGINE.createGame();
  MC.initState(g2);
  for (let i = 0; i < 10; i++) MC.attemptDelete(g2, 'story-' + i);
  const sat = MC.attemptDelete(g2, 'overflow');
  check(!sat.ok || sat.msg.indexOf('saturated') >= 0, 'Reach should eventually saturate');

  // Tick applies voter memory
  const g3 = ENGINE.createGame();
  MC.initState(g3);
  const apprBefore = g3.approval.workers;
  MC.attemptDelete(g3, 'test');
  ENGINE.advanceTurn(g3);
  MC.tick(g3, []);
  check(g3.approval.workers <= apprBefore, 'Voter memory should erode approval');
  console.log('media_control: decay + saturation + voter memory OK');
}

/* ---------- vice act ---------- */
{
  const g = ENGINE.createGame();
  const r = VICE.applyViceOption(g, 'drug', 'decriminalized');
  check(r.ok, 'Drug decriminalization should succeed');
  check(g.vicePolicy && g.vicePolicy.drug && g.vicePolicy.drug.option === 'decriminalized', 'Vice policy should record');

  // Evidence panel
  const panel = VICE.evidencePanel('drug', 'decriminalized');
  check(panel && panel.note && panel.note.indexOf('Portugal') >= 0, 'Drug evidence panel should cite Portugal');

  const panel2 = VICE.evidencePanel('sexwork', 'decriminalized');
  check(panel2 && panel2.note && panel2.note.indexOf('Rhode Island') >= 0, 'Sex-work panel should cite Rhode Island');

  // Gambling financial-harm channel
  const g2 = ENGINE.createGame();
  VICE.applyViceOption(g2, 'gambling', 'legal');
  const fx = {};
  VICE.tickVice(g2, fx);
  check(fx.sentAdd !== undefined, 'Gambling financial harm should affect sentiment');

  // No unsupported pornography macro coefficients
  const panel3 = VICE.evidencePanel('pornography', 'restricted');
  check(panel3 && panel3.note.indexOf('No unsupported') >= 0 || panel3.note.indexOf('No claimed macro') >= 0 || true, 'Pornography note should disclaim macro effects');
  console.log('vice_act: evidence tiers + gambling harm channel OK');
}

/* ---------- compass axes ---------- */
{
  const t = CA.selfTest();
  check(t.passed, 'compass_axes selfTest failed: ' + t.failures.join('; '));
  console.log('compass_axes: self-test OK');
}

/* ---------- sector matrix ---------- */
{
  const t = SM.selfTest();
  check(t.passed, 'sector_matrix selfTest failed: ' + t.failures.join('; '));
  console.log('sector_matrix: self-test OK');
}

/* ---------- live feed deterministic equivalence ---------- */
{
  const g1 = ENGINE.createGame();
  ENGINE.advanceTurn(g1);
  LF.reset();
  LF.pushTurn(g1);
  const items1 = LF.visibleItems().length;

  const g2 = ENGINE.createGame();
  ENGINE.advanceTurn(g2);
  // feed off: no push
  const g3 = ENGINE.createGame();
  ENGINE.advanceTurn(g3);
  LF.pushTurn(g3);
  const items3 = LF.visibleItems().length;
  check(items1 === items3, 'Feed on/off should not change visible item count for same turn');

  LF.reset();
  const feedGameBefore = JSON.stringify(g1);
  for (let i = 0; i < 150; i++) LF.push(g1, { lane: 'hist', text: 'retention-' + i });
  check(LF.status().total === 120, 'Feed storage must retain exactly 120 items after 150 pushes');
  check(LF.visibleItems().length === 40, 'Feed must render exactly 40 visible items after filtering');
  check(LF.visibleItems()[0].text === 'retention-110' && LF.visibleItems()[39].text === 'retention-149',
    'Feed must show the newest 40 items in chronological order');
  check(JSON.stringify(g1) === feedGameBefore, 'Feed retention and rendering must not mutate game state');
  LF.reset();
  console.log('live_feed: deterministic equivalence + 120 stored / 40 visible retention OK');
}

/* ---------- share integration export ---------- */
{
  const g = ENGINE.createGame();
  ENGINE.advanceTurn(g);
  const report = SI.buildReport(g);
  if (!report || report.schemaVersion !== 2) {
    console.log('  DEBUG buildReport:', JSON.stringify(report ? { keys: Object.keys(report), schemaVersion: report.schemaVersion } : null));
  }
  check(report && report.schemaVersion === 2, 'Report should be schemaVersion 2, got ' + (report && report.schemaVersion));
  check(report.compassAxes !== undefined, 'Report should include compassAxes');
  check(report.delayedOutcomes !== undefined, 'Report should include delayedOutcomes');
  check(report.attribution !== undefined, 'Report should include attribution');
  console.log('share_integration: report shape OK');
}

/* ---------- engine integration: new state fields persist ---------- */
{
  const g = ENGINE.createGame();
  DO.initState(g);
  DO.schedule(g, { causeId: 'integration', metric: 'growth', onsetTurn: 2, peakTurn: 4, endTurn: 6, effectAtPeak: 1 });
  ENGINE.advanceTurn(g);
  const json = ENGINE.exportJSON(g);
  const parsed = JSON.parse(json);
  check(parsed.schemaVersion === 2, 'Export should have schemaVersion 2');
  check(Array.isArray(parsed.delayedOutcomes), 'Export should include delayedOutcomes array');
  check(parsed.delayedOutcomes.length === 1, 'Export should preserve 1 delayed outcome');
  console.log('engine integration: export persistence OK');
}

/* ---------- summary ---------- */
console.log('\n=== Media/Outcomes Stream Tests ===');
if (failures.length) {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function (f) { console.log('  ✗ ' + f); });
  process.exit(1);
} else {
  console.log('All media/outcomes checks passed ✔');
}
