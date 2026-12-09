'use strict';
/* Regression tests for calendar-quarter campaign limits and exact snapback duration. */
var path = require('path');
var gameRoot = path.resolve(__dirname);
global.window = {};
[
  'js/data.js','js/acts_content.js','js/scenario_2016.js','js/realworld_events.js',
  'js/weekly_events.js','js/scenario_2030.js','js/devolution.js','js/fiscal_data.js',
  'js/fiscal_engine.js','js/det_rand.js','js/campaign_state.js','js/opposition.js',
  'js/states.js','js/electoral_college.js','js/candidates.js','js/supreme_court.js',
  'js/ai_rival.js','js/delayed_outcomes.js','js/attribution.js','js/media_control.js',
  'js/vice_act.js','js/compass_axes.js','js/sector_matrix.js','js/time_kernel.js',
  'js/macro_v1.js','js/big_cycle.js'
].forEach(function (f) { require(gameRoot + '/' + f); });
var E = require(gameRoot + '/js/engine.js');
require(gameRoot + '/js/compass_data.js');
require(gameRoot + '/js/compass.js');
var failures = [], checks = 0;
function check(ok, msg) { checks++; if (!ok) { failures.push(msg); console.error('FAIL: ' + msg); } }
function close(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }
window.REALWORLD_EVENTS = null;
window.WEEKLY_EVENTS = null;
window.EVENTS.shocks = {}; window.EVENTS.outlayShock = {}; window.EVENTS.unempShock = {};
if (window.OPPOSITION) { window.OPPOSITION.tickAIAdministration = function () {}; window.OPPOSITION.tickOpposition = function () {}; }
if (window.AI_RIVAL) window.AI_RIVAL.takeRivalTurn = function () {};
if (window.STATES) window.STATES.tickStateEvents = function () {};

console.log('=== Campaign: atomic same-quarter rejection, independent actions, save migration ===');
['quarterly','monthly','weekly'].forEach(function (cadence) {
  var g = E.createGame('gfc2008', 'govern', { cadence: cadence });
  g.funds = 10000;
  var first = E.applyCampaign(g, 'ads');
  check(first.ok, cadence + ': first Ad Blitz must succeed');
  var funds = g.funds, used = g.campaignUsed.ads;
  var approval = JSON.stringify(g.approval);
  var rejected = E.applyCampaign(g, 'ads');
  check(!rejected.ok, cadence + ': same action in the same authored quarter must be rejected');
  check(g.funds === funds && g.campaignUsed.ads === used && JSON.stringify(g.approval) === approval,
    cadence + ': rejected campaign action must be atomic (no funds, counter, or approval mutation)');
  check(E.applyCampaign(g, 'debate').ok, cadence + ': a different action must have an independent quarter slot');
  var restored = E.importJSON(E.exportJSON(g));
  check(restored.campaignLastQuarter && restored.campaignLastQuarter.ads === E.campaignQuarterKey(restored),
    cadence + ': full save must preserve campaign quarter use');
  var beforeImportReject = restored.funds;
  check(!E.applyCampaign(restored, 'ads').ok && restored.funds === beforeImportReject,
    cadence + ': imported save must not reopen a used action or charge on rejection');
  var oldQuarter = E.campaignQuarterKey(restored), guard = 0;
  while (E.campaignQuarterKey(restored) === oldQuarter && guard++ < 20) E.advanceTurn(restored);
  check(E.campaignQuarterKey(restored) !== oldQuarter && E.campaignAvailability(restored, 'ads').ok,
    cadence + ': action must reopen only after the authored quarter changes');
});

console.log('=== Campaign: one-calendar-year head-to-head frequency gate ===');
var campaignRows = [];
['quarterly','monthly','weekly'].forEach(function (cadence) {
  var g = E.createGame('gfc2008', 'govern', { cadence: cadence });
  g.funds = 10000; // isolate action frequency from the starting-cash constraint
  var uses = 0, immediateApproval = 0, rejected = 0;
  while (g.clock.periodStart.slice(0, 4) === '2008' && !g.over) {
    var before = E.GROUP_IDS.map(function (id) { return g.approval[id]; });
    var r = E.applyCampaign(g, 'ads');
    if (r.ok) {
      uses++;
      E.GROUP_IDS.forEach(function (id, i) { immediateApproval += g.approval[id] - before[i]; });
    } else rejected++;
    E.advanceTurn(g);
  }
  var row = { cadence: cadence, uses: uses, rejected: rejected, spendM: uses * 25, immediateApproval: immediateApproval };
  campaignRows.push(row);
  check(uses === 4 && row.spendM === 100, cadence + ': exactly four Ad Blitz uses and $100M in one calendar year, got ' + JSON.stringify(row));
});
check(close(campaignRows[0].immediateApproval, campaignRows[1].immediateApproval, 1e-10) &&
      close(campaignRows[0].immediateApproval, campaignRows[2].immediateApproval, 1e-10),
  'immediate campaign voter effects must be cadence-invariant under the quarter gate: ' + JSON.stringify(campaignRows));

console.log('=== Snapback: exact linear area and post-expiry removal ===');
var snapRows = [];
['quarterly','monthly','weekly'].forEach(function (cadence) {
  var g = E.createGame('gfc2008', 'govern', { cadence: cadence });
  var duration = E.linkConsts().snapbackTurns;
  g.linkSnap = { test: { left: duration, actName: 'duration probe' } };
  var area = 0, periods = 0, guard = 0;
  while (g.linkSnap.test && guard++ < 100) {
    var open = g.linkSnap.test.left;
    E.advanceTurn(g);
    var remaining = g.linkSnap.test ? g.linkSnap.test.left : 0;
    var step = open - remaining;
    check(step >= -1e-12, cadence + ': snapback stock must not increase without a new uncovering event');
    // Integral of the linear average multiplier over this period. The qs factor
    // cancels, leaving open*step - step^2/2 in quarter units.
    area += (open * step - step * step / 2) / duration;
    if (step > 0) periods++;
  }
  var expectedPeriods = cadence === 'quarterly' ? 4 : cadence === 'monthly' ? 12 : 52;
  var row = { cadence: cadence, periods: periods, areaQuarterUnits: area, expired: !g.linkSnap.test };
  snapRows.push(row);
  check(periods === expectedPeriods, cadence + ': four authored quarters must include every period through the final boundary, got ' + periods);
  check(close(area, 2, 1e-9), cadence + ': exact linear snapback area must be 2 quarter-units, got ' + area);
  check(!g.linkSnap.test, cadence + ': snapback must be removed immediately after its final processed period');
});

console.log(JSON.stringify({ campaign: campaignRows, snapback: snapRows }, null, 2));
if (failures.length) {
  console.error('\n' + failures.length + ' failure(s), ' + checks + ' checks.');
  process.exit(1);
}
console.log('\nAll campaign/snapback cadence tests passed (' + checks + ' checks).');
