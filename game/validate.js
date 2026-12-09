/* PoliSim-DBE vNext — validate.js
   Validation protocol runner (Node). Four gates:
     V1 determinism     — two fresh games, same seed → bit-for-bit identical state
     V2 archetype replay— all 15 compass archetypes classify at canonical vectors
     V3 label gates     — Filteries-style ordered threshold gates beat nearest-archetype
     V4 historical replay— gfc2008 no-op anchors: 2012 election at turn 20, debt trajectory sane
   Usage: node validate.js   (exit 0 = all gates pass) */
'use strict';
global.window = global; // same shim convention as test.js
require('./js/data.js');
require('./js/det_rand.js');
require('./js/time_kernel.js');
require('./js/macro_v1.js');
require('./js/fiscal_data.js');
require('./js/fiscal_engine.js');
require('./js/news.js');
require('./js/glossary.js');
require('./js/acts_content.js');
require('./js/act_timeline.js');
require('./js/scenario_2016.js');
require('./js/realworld_events.js');
require('./js/scenario_2030.js');
require('./js/market_data.js');
require('./js/act_studio.js');
require('./js/event_queue.js');
require('./js/world_powers.js');
require('./js/devolution.js');
require('./js/campaign_state.js');
require('./js/opposition.js');
require('./js/states.js');
require('./js/electoral_college.js');
require('./js/candidates.js');
require('./js/supreme_court.js');
require('./js/ai_rival.js');
require('./js/legacy_acts.js');
require('./js/delayed_outcomes.js');
require('./js/attribution.js');
require('./js/media_control.js');
require('./js/vice_act.js');
require('./js/compass_axes.js');
require('./js/sector_matrix.js');
require('./js/live_feed.js');
require('./js/share_integration.js');
const ENGINE = require('./js/engine.js');
require('./js/compass_data.js');
require('./js/compass.js');
require('./js/profiles.js');
require('./js/modes.js');
const CA = require('./js/compass_axes.js');

let failures = 0;
function check(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else { failures++; console.log('  ✗ ' + msg); }
}

/* ---------- V1: determinism ---------- */
console.log('V1 determinism');
function runFresh() {
  const g = ENGINE.createGame('gfc2008');
  const trace = [];
  for (let i = 0; i < 24 && !g.over; i++) { ENGINE.advanceTurn(g); trace.push([g.gdp_level, g.unemployment, g.debt_gdp, g.inflation].join(',')); }
  return trace.join('|');
}
const t1 = runFresh(), t2 = runFresh();
check(t1 === t2, 'two fresh gfc2008 runs (24 turns) are bit-for-bit identical');

/* ---------- V2: archetype replay ---------- */
console.log('V2 archetype replay (15 canonical vectors)');
let v2ok = true;
CA.ARCHETYPES.forEach(function (a) {
  const nearest = CA.archetypeDistances(a.vec)[0];
  if (nearest.name !== a.name) { v2ok = false; console.log('  ✗ archetype "' + a.name + '" nearest is "' + nearest.name + '"'); }
});
check(v2ok, 'each of the 15 archetypes is its own nearest neighbour in 8-D');

/* ---------- V3: label gates ---------- */
console.log('V3 label gates (ordered thresholds)');
const zero = { econ: 0, auth: 0, glob: 0, green: 0, reform: 0, seclib: 0, welfare: 0, dove: 0 };
const centrist = CA.classifyLabel(zero);
check(centrist.label === 'Technocratic Centrist', 'all-zero vector → Technocratic Centrist (gate 1, not nearest-archetype)');
function vec(p) { return Object.assign({}, zero, p); }
check(CA.classifyLabel(vec({ welfare: -65, econ: -55 })).label === 'Social Democracy', 'Welfare−65 & EconLeft−55 → Social Democracy gate');
check(CA.classifyLabel(vec({ econ: 65, welfare: 50 })).label === 'Neoliberal / Market Liberal', 'Market+65 & Austerity+50 → Neoliberal gate');
check(CA.classifyLabel(vec({ auth: 65, seclib: -55 })).label === 'Authoritarian Security State', 'Auth+65 & Sec−55 → Authoritarian Security State gate');
check(CA.classifyLabel(vec({ green: -65 })).label === 'Eco-Social / Degrowth', 'Green−65 → Eco-Social gate');
check(CA.classifyLabel(vec({ glob: 65, dove: -45 })).label === 'Nationalist', 'Nat+65 & Hawk−45 → Nationalist gate');
check(CA.classifyLabel(vec({ auth: -65, seclib: 65 })).label === 'Libertarian', 'Libertarian gate (civil & economic liberty)');
check(CA.classifyLabel(vec({ reform: -65 })).label === 'Revolutionary Reformist', 'Reform−65 → Revolutionary Reformist gate');
// gate ordering: a vector qualifying for TWO gates must return the EARLIER gate
const order = CA.classifyLabel(vec({ welfare: -65, econ: -55, auth: 65, seclib: -55 }));
check(order.gate === 2, 'gate ordering: Social Democracy (gate 2) beats Authoritarian (gate 4), got gate ' + order.gate);

/* ---------- V4: historical replay ---------- */
console.log('V4 historical replay (gfc2008 no-op anchors)');
{
  const g = ENGINE.createGame('gfc2008');
  let election = null;
  for (let i = 0; i < 40 && !g.over; i++) {
    ENGINE.advanceTurn(g);
    if (g.elections && g.elections.length && !election) election = g.elections[g.elections.length - 1];
  }
  check(!!election, 'a presidential election occurred within 40 no-op turns');
  if (election) {
    check(election.turn === 20, 'election at turn 20 (2012 cycle), got turn ' + election.turn);
    check(election.year === 2012, 'election labeled 2012, got ' + election.year);
  }
  check(g.unemployment >= 0 && g.unemployment <= 30, 'unemployment stays in [0,30] without the old hard floor: ' + g.unemployment.toFixed(2));
  check(g.debt_gdp > 20 && g.debt_gdp < 150, 'debt/GDP stays in a sane band without the old 250% clamp: ' + g.debt_gdp.toFixed(1));
  const snap = JSON.parse(ENGINE.exportJSON(g));
  check(snap.clock && snap.clock.cadence === 'quarterly', 'export carries the schema-v1 clock');
  check(typeof snap.schemaVersion === 'number' && snap.schemaVersion >= 1, 'export carries schemaVersion');
  check(snap.compassAxes && snap.compassAxes.axes && typeof snap.compassAxes.axes.econ === 'number', 'export carries the 8-axis compass snapshot');
}

console.log(failures === 0 ? '\nVALIDATION: ALL GATES PASS ✔' : '\nVALIDATION: ' + failures + ' FAILURE(S) ✗');
process.exit(failures === 0 ? 0 : 1);
