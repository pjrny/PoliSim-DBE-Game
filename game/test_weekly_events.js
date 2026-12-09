/* PoliSim-DBE — weekly decision coverage, honesty, effects, and determinism */
'use strict';
global.window = {};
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
const WEEKLY = global.window.WEEKLY_EVENTS;

const failures = [];
function check(condition, message) { if (!condition) failures.push(message); }
function finiteTree(value, path, seen) {
  path = path || 'state'; seen = seen || new WeakSet();
  if (typeof value === 'number') { if (!Number.isFinite(value)) failures.push('Non-finite ' + path); return; }
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  Object.keys(value).forEach(function (key) {
    if (key !== '_calendar') finiteTree(value[key], path + '.' + key, seen);
  });
}
function withoutCalendar(st) {
  return JSON.stringify(st, function (key, value) { return key === '_calendar' ? undefined : value; });
}
function chooseOption(ev, turn) {
  if (ev.kind !== 'weekly_decision') return ev.options[0].id;
  return ev.options[turn % ev.options.length].id;
}
function playOneTurn(st) {
  ENGINE.advanceTurn(st);
  const pending = (st.pendingEvents || []).slice();
  pending.forEach(function (ev) {
    st.pc = Math.max(st.pc, 20); // test fixture: exercise every response branch
    const optionId = chooseOption(ev, st.turn);
    const result = ENGINE.respondToEvent(st, ev.id, optionId);
    check(result.ok, 'Response failed at turn ' + st.turn + ' for ' + ev.id + ': ' + result.msg);
  });
  return pending;
}

console.log('=== Weekly event unit contracts ===');
{
  const st = ENGINE.createGame('gfc2008', 'govern', { cadence: 'weekly' });
  ENGINE.advanceTurn(st);
  const weekly = st.pendingEvents.find(function (ev) { return ev.kind === 'weekly_decision'; });
  check(!!weekly, 'First weekly turn creates a weekly decision');
  if (weekly) {
    check(weekly.options.length === 4, 'Generated briefing has exactly four choices');
    check(['COUNTERFACTUAL WEEKLY RESPONSE', 'AUTHORED GOVERNANCE BRIEFING', 'PROJECTION / AUTHORED SCENARIO'].indexOf(weekly.honestLabel) >= 0,
      'Generated briefing has an explicit honesty label');
    check(!!weekly.dateBasis && !!weekly.actualReaction, 'Generated briefing has date basis and no-actual-reaction disclaimer');
    check(weekly.sources.some(function (s) { return s.url === 'MATH_AND_LOGIC.md'; }), 'Generated briefing links effect methodology');
    weekly.options.forEach(function (opt) {
      Object.keys(opt.groups || {}).forEach(function (g) {
        check(Math.abs(opt.groups[g]) <= 1, 'Weekly voter effect bounded: ' + weekly.id + '/' + opt.id + '/' + g);
      });
      check(Math.abs(opt.outlay || 0) <= 0.03, 'Weekly outlay bounded: ' + weekly.id + '/' + opt.id);
      check(Math.abs(opt.revAdd || 0) <= 0.005, 'Weekly revenue bounded: ' + weekly.id + '/' + opt.id);
      check(Math.abs(opt.demand || 0) <= 0.015, 'Weekly demand bounded: ' + weekly.id + '/' + opt.id);
      Object.keys(opt.det || {}).forEach(function (d) {
        check(Math.abs(opt.det[d]) <= 0.06, 'Weekly determinant drift bounded: ' + weekly.id + '/' + opt.id + '/' + d);
      });
    });
  }
}

console.log('=== Response effects are queued, bounded, and atomic ===');
{
  const base = ENGINE.createGame('gfc2008', 'govern', { cadence: 'weekly' });
  ENGINE.advanceTurn(base);
  const weekly = base.pendingEvents.find(function (ev) { return ev.kind === 'weekly_decision'; });
  base.pendingEvents = [weekly];
  base.weeklyEventConfigs = {}; base.weeklyEventConfigs[weekly.id] = weekly;
  weekly.options.forEach(function (opt, index) {
    const st = ENGINE.importJSON(ENGINE.exportJSON(base));
    st.pc = 20;
    const debtBefore = st.debt_bn;
    const outlayBefore = st.outlays_bn;
    const eventFxBefore = st.eventFx.length;
    const groupsBefore = st.groupQueue.length;
    const pcBefore = st.pc;
    const result = ENGINE.respondToEvent(st, weekly.id, opt.id);
    check(result.ok, 'Option ' + opt.id + ' responds successfully');
    check(st.debt_bn === debtBefore && st.outlays_bn === outlayBefore,
      'Option ' + opt.id + ' does not make an instant permanent debt/outlay edit');
    check(st.eventFx.length === eventFxBefore + ((opt.outlay || opt.revAdd || opt.demand || opt.det) ? 1 : 0),
      'Option ' + opt.id + ' queues its bounded budget/metric effect exactly once');
    check(st.groupQueue.length === groupsBefore + (Object.keys(opt.groups || {}).length ? 1 : 0),
      'Option ' + opt.id + ' queues its transition voter effect exactly once');
    check(st.pc === pcBefore - (opt.pc || 0), 'Option ' + opt.id + ' charges its stated PC cost');
    check(st.pendingEvents.length === 0, 'Option ' + opt.id + ' resolves the pending card');
    if (index === 0) {
      const snapshot = withoutCalendar(st);
      const repeat = ENGINE.respondToEvent(st, weekly.id, opt.id);
      check(!repeat.ok && withoutCalendar(st) === snapshot, 'Resolved event cannot be harvested repeatedly');
    }
  });
}

console.log('=== Full 2008–2030 weekly coverage ===');
{
  const st = ENGINE.createGame('gfc2008', 'govern', { cadence: 'weekly' });
  let generated = 0, historical = 0;
  const focuses = new Set(), states = new Set(), years = new Set();
  let savedAtYearOne = null;
  while (!st.over && st.turn < 1300 && !(st.campaign.era === 'dbe2030' && st.year >= 2030)) {
    const pending = playOneTurn(st);
    check(pending.length >= 1, 'Turn ' + st.turn + ' (' + st.year + ' Q' + st.quarter + ') has at least one decision');
    const weeklyCards = pending.filter(function (ev) { return ev.kind === 'weekly_decision'; });
    check(weeklyCards.length <= 1, 'Turn ' + st.turn + ' creates at most one generated weekly card');
    weeklyCards.forEach(function (ev) {
      generated++;
      years.add(st.year);
      const match = ev.id.match(/-(state|congress|company|social|world|disaster)-([A-Z]{2})$/);
      check(!!match, 'Weekly id exposes focus/state rotation: ' + ev.id);
      if (match) { focuses.add(match[1]); states.add(match[2]); }
      check(ev.options.length === 4, 'Full-run card has four options: ' + ev.id);
      if (st.year >= 2026) {
        check(ev.honestLabel === 'PROJECTION / AUTHORED SCENARIO' && ev.dateBasis === 'projection-weekly',
          'Future card is labeled projection: ' + ev.id);
      } else {
        check(ev.honestLabel !== 'PROJECTION / AUTHORED SCENARIO', 'Historical-era card is not mislabeled projection: ' + ev.id);
        check(/does NOT claim|No specific historical incident is claimed/.test(ev.context),
          'Historical-era generated card expressly limits its event claim: ' + ev.id);
      }
      check(ev.sources.every(function (s) { return s && s.name && s.url; }), 'Every generated source has a label and URL: ' + ev.id);
    });
    historical += pending.length - weeklyCards.length;
    if (st.turn === 52) savedAtYearOne = ENGINE.exportJSON(st);
  }
  check(!st.over && st.campaign.era === 'dbe2030' && st.year >= 2030, 'Full event-driven campaign reaches 2030');
  check(generated >= 1000, 'Generated weekly coverage is pervasive, got ' + generated);
  check(historical > 0, 'Original historical event cards remain active, got ' + historical);
  check(focuses.size === 6, 'All six briefing categories occur: ' + Array.from(focuses).join(','));
  check(states.size === 50, 'All 50 states occur in explicitly authored implementation rotation, got ' + states.size);
  [2008, 2016, 2025, 2026, 2029, 2030].forEach(function (year) {
    check(years.has(year), 'Weekly decisions continue through ' + year);
  });
  check(st.eventLog.length >= generated, 'Event log retains the full decision history');
  finiteTree(st);
  console.log('  turns=' + st.turn + ' generated=' + generated + ' historical=' + historical +
    ' focuses=' + focuses.size + ' states=' + states.size + ' eventLog=' + st.eventLog.length);

  check(!!savedAtYearOne, 'Year-one deterministic save captured');
  if (savedAtYearOne) {
    const a = ENGINE.importJSON(savedAtYearOne);
    const b = ENGINE.importJSON(savedAtYearOne);
    for (let i = 0; i < 26; i++) { playOneTurn(a); playOneTurn(b); }
    check(withoutCalendar(a) === withoutCalendar(b), 'Two imports produce identical 26-turn event-driven continuations');
    const continued = ENGINE.importJSON(ENGINE.exportJSON(a));
    const direct = b;
    for (let i = 0; i < 13; i++) { playOneTurn(continued); playOneTurn(direct); }
    check(withoutCalendar(continued) === withoutCalendar(direct), 'Export/import continuation is bit-for-bit deterministic with weekly configs and effects');
  }
}

if (failures.length) {
  console.error('\nFAILURES (' + failures.length + '):');
  failures.slice(0, 80).forEach(function (message) { console.error(' ✗ ' + message); });
  if (failures.length > 80) console.error(' … ' + (failures.length - 80) + ' more');
  process.exit(1);
}
console.log('\nAll weekly-event checks passed ✔');
