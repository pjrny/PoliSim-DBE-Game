/* PoliSim-DBE vNext — Vice Act Balance & Authority Tests
   Run: node test_vice_balance.js
   Covers: presidency/opposition authority; atomic rejection; side-effect-free previews;
   current-option-only effects; no repeated-click harvesting; financial consistency;
   bounded harm; voter transition deltas; queue duration & prorating.
*/
'use strict';
global.window = {};
require('./js/data.js');
require('./js/acts_content.js');
require('./js/scenario_2016.js');
require('./js/realworld_events.js');
require('./js/weekly_events.js');
require('./js/scenario_2030.js');
require('./js/devolution.js');
require('./js/time_kernel.js');
require('./js/macro_v1.js');
const ENGINE = require('./js/engine.js');
require('./js/vice_act.js');
const VICE = global.window.VICE_ACT;

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function f(x, d) { return Number(x).toFixed(d || 1); }
function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function snapshot(st) {
  return {
    pc: st.pc,
    vicePolicy: JSON.stringify(st.vicePolicy || {}),
    viceCooldowns: JSON.stringify(st.viceCooldowns || {}),
    pendingLogLen: (st.pendingLog || []).length,
    groupQueueLen: (st.groupQueue || []).length,
    viceFinancialHarm: JSON.stringify(st.viceFinancialHarm || [])
  };
}
function sameSnapshot(a, b) {
  return a.pc === b.pc && a.vicePolicy === b.vicePolicy && a.viceCooldowns === b.viceCooldowns &&
    a.pendingLogLen === b.pendingLogLen && a.groupQueueLen === b.groupQueueLen && a.viceFinancialHarm === b.viceFinancialHarm;
}

console.log('=== PoliSim-DBE vNext Vice Balance Tests ===\n');

/* ---------- (V1) Authority: presidential party can enact ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  st.opposition = { active: false };
  const r = VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(r.ok, '(V1) presidential party should be able to enact vice act: ' + (r.msg || ''));
  console.log('(V1) Presidential enactment:', r.ok ? 'OK' : 'FAIL');
}

/* ---------- (V2) Authority: opposition party denied ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = false;
  st.opposition = { active: true };
  const r = VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(!r.ok, '(V2) opposition party must be denied vice act');
  check(r.msg && r.msg.indexOf('opposition') >= 0, '(V2) denial reason must mention opposition');
  console.log('(V2) Opposition denial:', !r.ok ? 'OK' : 'FAIL');
}

/* ---------- (V3) Authority: non-presidential governing party denied ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = false;
  st.opposition = { active: false };
  const r = VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(!r.ok, '(V3) non-presidential governing party must be denied vice act');
  check(r.msg && r.msg.indexOf('presidency') >= 0, '(V3) denial reason must mention presidency');
  console.log('(V3) Non-presidential governing-party denial:', !r.ok ? 'OK' : 'FAIL');
}

/* ---------- (V4) Authority: AI admin action bypasses opposition ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = false;
  st.opposition = { active: true };
  st._aiAdminAction = true;
  const r = VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(r.ok, '(V4) AI admin action must bypass opposition block: ' + (r.msg || ''));
  console.log('(V4) AI admin bypass (opposition):', r.ok ? 'OK' : 'FAIL');
}

/* ---------- (V5) Authority: AI admin action bypasses non-presidential ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = false;
  st.opposition = { active: false };
  st._aiAdminAction = true;
  const r = VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(r.ok, '(V5) AI admin action must bypass non-presidential block: ' + (r.msg || ''));
  console.log('(V5) AI admin bypass (non-presidential):', r.ok ? 'OK' : 'FAIL');
}

/* ---------- (V6) Atomic rejection: opposition leaves state untouched ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = false;
  st.opposition = { active: true };
  const before = snapshot(st);
  VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(sameSnapshot(before, snapshot(st)), '(V6) opposition rejection must be atomic');
  console.log('(V6) Atomic opposition rejection:', sameSnapshot(before, snapshot(st)) ? 'OK' : 'FAIL');
}

/* ---------- (V7) Atomic rejection: non-presidential leaves state untouched ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = false;
  st.opposition = { active: false };
  const before = snapshot(st);
  VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(sameSnapshot(before, snapshot(st)), '(V7) non-presidential rejection must be atomic');
  console.log('(V7) Atomic non-presidential rejection:', sameSnapshot(before, snapshot(st)) ? 'OK' : 'FAIL');
}

/* ---------- (V8) Atomic rejection: same-option leaves state untouched ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  VICE.applyViceOption(st, 'drug', 'prohibited');
  const before = snapshot(st);
  const r = VICE.applyViceOption(st, 'drug', 'prohibited');
  check(!r.ok, '(V8) same-option reselection must be denied');
  check(sameSnapshot(before, snapshot(st)), '(V8) same-option rejection must be atomic');
  console.log('(V8) Atomic same-option rejection:', sameSnapshot(before, snapshot(st)) ? 'OK' : 'FAIL');
}

/* ---------- (V9) Atomic rejection: cooldown leaves state untouched ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  VICE.applyViceOption(st, 'drug', 'prohibited');
  const before = snapshot(st);
  const r = VICE.applyViceOption(st, 'drug', 'decriminalized');
  check(!r.ok, '(V9) cooldown reselection must be denied');
  check(sameSnapshot(before, snapshot(st)), '(V9) cooldown rejection must be atomic');
  console.log('(V9) Atomic cooldown rejection:', sameSnapshot(before, snapshot(st)) ? 'OK' : 'FAIL');
}

/* ---------- (V10) Side-effect-free preview ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  const before = snapshot(st);
  const p = VICE.previewViceOption(st, 'drug', 'decriminalized');
  check(p && Number.isFinite(p.revenueBnAnnual), '(V10) preview must return revenue');
  check(sameSnapshot(before, snapshot(st)), '(V10) preview must be side-effect-free');
  // Multiple previews identical
  const p2 = VICE.previewViceOption(st, 'drug', 'decriminalized');
  check(deepEq(p, p2), '(V10) repeated preview must be identical');
  console.log('(V10) Side-effect-free preview:', sameSnapshot(before, snapshot(st)) ? 'OK' : 'FAIL');
}

/* ---------- (V11) Current-option-only tickVice effects ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  VICE.applyViceOption(st, 'gambling', 'restricted');
  const fx1 = {};
  VICE.tickVice(st, fx1);
  check(fx1.revAdd === 0.15, '(V11) tickVice must use current option revAdd');
  check(fx1.sentAdd === -0.3 * 0.25, '(V11) tickVice must use current option sentiment');

  // Switch to legal
  st.viceCooldowns = {}; // clear cooldown for test
  VICE.applyViceOption(st, 'gambling', 'legal');
  const fx2 = {};
  VICE.tickVice(st, fx2);
  check(fx2.revAdd === 0.30, '(V11) tickVice must reflect new option revAdd');
  check(fx2.sentAdd === -0.8 * 0.25, '(V11) tickVice must reflect new option sentiment');
  console.log('(V11) Current-option-only effects: OK');
}

/* ---------- (V12) No repeated-click revenue/harm harvesting ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  VICE.applyViceOption(st, 'gambling', 'legal');
  const fx1 = {};
  VICE.tickVice(st, fx1);
  const rev1 = fx1.revAdd;
  const sent1 = fx1.sentAdd;

  // tick again — same values, no accumulation
  const fx2 = {};
  VICE.tickVice(st, fx2);
  check(fx2.revAdd === rev1, '(V12) repeated tick must not accumulate revenue');
  check(fx2.sentAdd === sent1, '(V12) repeated tick must not accumulate sentiment loss');

  // normalizeFinancialHarm must produce exactly one record
  check(st.viceFinancialHarm.length === 1, '(V12) normalizeFinancialHarm must produce exactly 1 record');
  check(st.viceFinancialHarm[0].rate === 0.8, '(V12) harm rate must match current option');
  console.log('(V12) No repeated-click harvesting: OK');
}

/* ---------- (V13) Switching A→B→A produces cancelling voter deltas ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  st.groupQueue = [];

  VICE.applyViceOption(st, 'drug', 'prohibited');
  st.viceCooldowns = {}; // clear for test
  VICE.applyViceOption(st, 'drug', 'legal');
  const q1 = st.groupQueue[st.groupQueue.length - 1];
  const d1 = q1.delta;

  st.viceCooldowns = {};
  VICE.applyViceOption(st, 'drug', 'prohibited');
  const q2 = st.groupQueue[st.groupQueue.length - 1];
  const d2 = q2.delta;

  const groups = Object.keys(d1).concat(Object.keys(d2));
  let cancels = true;
  groups.forEach(function (g) {
    if ((d1[g] || 0) + (d2[g] || 0) !== 0) cancels = false;
  });
  check(cancels, '(V13) A→B→A voter deltas must cancel');
  console.log('(V13) Cancelling voter deltas:', cancels ? 'OK' : 'FAIL');
}

/* ---------- (V14) Financial $M/$bn consistency ---------- */
{
  const st = ENGINE.createGame();
  st.gdp_nominal = 25000; // $25T
  const p = VICE.previewViceOption(st, 'drug', 'legal');
  const expectedRev = 0.08 * 25000 / 100; // revAdd * gdp / 100 = $20bn
  const expectedOut = 0.035 * 25000 / 100; // outlayAdd * gdp / 100 = $8.75bn
  check(Math.abs(p.revenueBnAnnual - expectedRev) < 1e-9, '(V14) revenueBn must equal revAdd*gdp/100');
  check(Math.abs(p.outlayBnAnnual - expectedOut) < 1e-9, '(V14) outlayBn must equal outlayAdd*gdp/100');
  check(Math.abs(p.netBnAnnual - (expectedRev - expectedOut)) < 1e-9, '(V14) netBn must equal revenue − outlay');
  console.log('(V14) Financial consistency: OK');
}

/* ---------- (V15) Bounded harm ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  const opts = VICE.MODULES.find(function (m) { return m.id === 'gambling'; }).options;
  Object.keys(opts).forEach(function (k) {
    const rate = opts[k].financialHarm || 0;
    check(rate >= 0 && rate <= 0.8, '(V15) gambling harm for ' + k + ' must be in [0,0.8], got ' + rate);
  });

  VICE.applyViceOption(st, 'gambling', 'legal');
  check(st.viceFinancialHarm.length <= 1, '(V15) viceFinancialHarm must never exceed 1 record');
  check((st.viceFinancialHarm[0] && st.viceFinancialHarm[0].rate) <= 0.8, '(V15) stored harm rate must be <= 0.8');
  console.log('(V15) Bounded harm: OK');
}

/* ---------- (V16) Voter transition delta semantics ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  st.groupQueue = [];

  // prohibited → legal: delta should be new − old
  VICE.applyViceOption(st, 'drug', 'prohibited');
  st.viceCooldowns = {};
  VICE.applyViceOption(st, 'drug', 'legal');
  const q = st.groupQueue[st.groupQueue.length - 1];
  const mod = VICE.MODULES.find(function (m) { return m.id === 'drug'; });
  const oldGroups = mod.options.prohibited.groups || {};
  const newGroups = mod.options.legal.groups || {};
  check(q.delta.religious === (newGroups.religious || 0) - (oldGroups.religious || 0),
    '(V16) religious delta must equal new−old');
  check(q.delta.youth === (newGroups.youth || 0) - (oldGroups.youth || 0),
    '(V16) youth delta must equal new−old');
  console.log('(V16) Voter transition deltas: OK');
}

/* ---------- (V17) Two-quarter queue structure ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  st.groupQueue = [];
  VICE.applyViceOption(st, 'drug', 'legal');
  const q = st.groupQueue[st.groupQueue.length - 1];
  check(q.remaining === 2, '(V17) queue remaining must be 2');
  check(q.total === 2, '(V17) queue total must be 2');
  check(q.source === 'vice:drug', '(V17) queue source must be vice:drug');
  console.log('(V17) Queue structure: OK');
}

/* ---------- (V18) Queue duration: quarterly cadence (dt=0.25, qs=1) ---------- */
{
  const st = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  st.party.president = true;
  st.groupQueue = [];
  VICE.applyViceOption(st, 'drug', 'legal');

  // Simulate engine ticking for 3 quarters
  for (let i = 0; i < 3; i++) ENGINE.advanceTurn(st);
  const qLeft = st.groupQueue.filter(function (q) { return q.source === 'vice:drug'; });
  check(qLeft.length === 0, '(V18) quarterly: queue must be exhausted after 2 ticks (3rd tick gone)');
  console.log('(V18) Quarterly queue exhaustion:', qLeft.length === 0 ? 'OK' : 'FAIL');
}

/* ---------- (V19) Queue integration: monthly treatment versus control ---------- */
{
  const treatment = ENGINE.createGame('gfc2008', 'govern', { cadence: 'monthly' });
  const control = ENGINE.createGame('gfc2008', 'govern', { cadence: 'monthly' });
  treatment.party.president = control.party.president = true;
  treatment.groupQueue = [];
  control.groupQueue = [];
  const initialDifference = treatment.approval.youth - control.approval.youth;
  const deltaRel = -4;
  treatment.groupQueue.push({ delta: { youth: deltaRel }, remaining: 2, total: 2, source: 'test:monthly' });

  for (let i = 0; i < 7; i++) {
    ENGINE.advanceTurn(treatment);
    ENGINE.advanceTurn(control);
  }
  const qLeft = treatment.groupQueue.filter(function (q) { return q.source === 'test:monthly'; });
  const isolatedChange = (treatment.approval.youth - control.approval.youth) - initialDifference;
  check(qLeft.length === 0, '(V19) monthly queue must be exhausted after its two-quarter duration');
  check(Math.abs(isolatedChange - deltaRel) <= 0.02,
    '(V19) isolated monthly queue change must equal its authored delta (expected=' + f(deltaRel, 4) + ', actual=' + f(isolatedChange, 4) + ')');
  console.log('(V19) Monthly treatment/control queue integration:', Math.abs(isolatedChange - deltaRel) <= 0.02 ? 'OK' : 'FAIL');
}

/* ---------- (V20) Queue integration: weekly treatment versus control ---------- */
{
  const treatment = ENGINE.createGame('gfc2008', 'govern', { cadence: 'weekly' });
  const control = ENGINE.createGame('gfc2008', 'govern', { cadence: 'weekly' });
  treatment.party.president = control.party.president = true;
  treatment.groupQueue = [];
  control.groupQueue = [];
  const initialDifference = treatment.approval.youth - control.approval.youth;
  const deltaRel = -4;
  treatment.groupQueue.push({ delta: { youth: deltaRel }, remaining: 2, total: 2, source: 'test:weekly' });

  for (let i = 0; i < 27; i++) {
    ENGINE.advanceTurn(treatment);
    ENGINE.advanceTurn(control);
  }
  const qLeft = treatment.groupQueue.filter(function (q) { return q.source === 'test:weekly'; });
  const isolatedChange = (treatment.approval.youth - control.approval.youth) - initialDifference;
  check(qLeft.length === 0, '(V20) weekly queue must be exhausted after its two-quarter duration');
  check(Math.abs(isolatedChange - deltaRel) <= 0.02,
    '(V20) isolated weekly queue change must equal its authored delta (expected=' + f(deltaRel, 4) + ', actual=' + f(isolatedChange, 4) + ')');
  console.log('(V20) Weekly treatment/control queue integration:', Math.abs(isolatedChange - deltaRel) <= 0.02 ? 'OK' : 'FAIL');
}

/* ---------- (V21) getViceOptionStatus returns correct authority label ---------- */
{
  const stPres = ENGINE.createGame();
  stPres.party.president = true;
  stPres.opposition = { active: false };
  const s1 = VICE.getViceOptionStatus(stPres, 'drug', 'decriminalized');
  check(s1.authority === 'governing party / presidency', '(V21) authority label for president');

  const stOpp = ENGINE.createGame();
  stOpp.party.president = false;
  stOpp.opposition = { active: true };
  const s2 = VICE.getViceOptionStatus(stOpp, 'drug', 'decriminalized');
  check(!s2.canSelect, '(V21) opposition cannot select');

  const stNp = ENGINE.createGame();
  stNp.party.president = false;
  stNp.opposition = { active: false };
  const s3 = VICE.getViceOptionStatus(stNp, 'drug', 'decriminalized');
  check(!s3.canSelect, '(V21) non-presidential cannot select');
  console.log('(V21) Authority labels: OK');
}

/* ---------- (V22) normalizeFinancialHarm collapses old stacks ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  // Simulate old save with stacked harm records
  st.viceFinancialHarm = [
    { turn: 1, rate: 0.3, module: 'gambling' },
    { turn: 2, rate: 0.3, module: 'gambling' },
    { turn: 3, rate: 0.8, module: 'gambling' }
  ];
  st.vicePolicy = { gambling: { option: 'restricted' } };
  VICE.normalizeFinancialHarm(st);
  check(st.viceFinancialHarm.length === 1, '(V22) stacked harm must collapse to 1 record');
  check(st.viceFinancialHarm[0].rate === 0.3, '(V22) collapsed rate must match current option');
  console.log('(V22) Harm stack collapse: OK');
}

/* ---------- (V23) Voter delta is repeatable only as net change ---------- */
{
  const st = ENGINE.createGame();
  st.party.president = true;
  st.groupQueue = [];

  // Same switch twice (with cooldown cleared) must not double-reward
  VICE.applyViceOption(st, 'drug', 'prohibited');
  st.viceCooldowns = {};
  VICE.applyViceOption(st, 'drug', 'legal');
  const len1 = st.groupQueue.length;

  st.viceCooldowns = {};
  VICE.applyViceOption(st, 'drug', 'prohibited');
  st.viceCooldowns = {};
  VICE.applyViceOption(st, 'drug', 'legal');
  const len2 = st.groupQueue.length;

  // Each cycle adds 2 queue items; total voter effect over full cycles is zero
  check(len2 === len1 + 2, '(V23) repeated switch must add exactly 2 queue items per cycle');
  console.log('(V23) Repeatable delta semantics: OK');
}

/* ---------- Summary ---------- */
console.log('\n=== Vice Balance Test Summary ===');
if (failures.length) {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function (m) { console.log('  - ' + m); });
  process.exit(1);
} else {
  console.log('All vice balance checks passed ✔');
  process.exit(0);
}
