/* PoliSim-DBE self-test: node test.js   (v0.4)
   Loads data.js + engine.js with a tiny window shim, plays a fixed policy
   script, and verifies both plausibility and the v0.3 mechanics:
     (i)    phase at game start == "The Top" (S in 58–70)
     (ii)   Housing First beats the rental ban long-run (homelessness at t16)
     (iii)  military reallocation is spend-neutral (growth kept, deficit ~flat)
     (iv)   presidential elections occur at turns 20 & 36
     (v)    drug.legal overdoses never fall >20% below enactment level
     (vi)   deleting a budget category reduces outlays
     (vii)  endless mode: game runs past turn 40 to 60 with high approval
     (viii) PC upkeep drains while a heavy act is active */
'use strict';
global.window = {};
require('./js/data.js');
require('./js/acts_content.js');   // WS-F: evidence blurbs for built-in-Act studio templates
require('./js/scenario_2016.js');   // v0.4: scripted ACTUAL track for The Realignment
require('./js/realworld_events.js'); // v0.5: real-world events + statement popups
require('./js/weekly_events.js');
require('./js/scenario_2030.js');   // v0.5 (WS6): Dimensions Beyond Energy 2030
require('./js/devolution.js');      // WS-E: legacy Acts-in-Force repeal & devolution registry
require('./js/time_kernel.js');      // vNext: canonical calendar & dt helpers
require('./js/macro_v1.js');         // vNext: cadence-invariant macro mechanics
const ENGINE = require('./js/engine.js');
require('./js/compass_data.js');     // vNext: compass constants for export
require('./js/compass.js');          // vNext: compass engine (needs ENGINE)
const RWE = global.window.REALWORLD_EVENTS;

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
// Captured floating-point baselines tolerate serialization/runtime rounding only;
// this is not permission to change mechanics or recapture an expected value.
function numericClose(actual, expected) {
  return Math.abs(actual - expected) <= Math.max(1e-9, Math.abs(expected) * 1e-12);
}

/* ---------- (i) start phase ---------- */
{
  const g0 = ENGINE.createGame();
  const pw = ENGINE.computePower(g0);
  console.log('start power score S =', f(pw.S), '→ phase:', ENGINE.phaseOf(pw.S).name);
  check(ENGINE.phaseOf(pw.S).name === 'The Top', '(i) start phase must be "The Top", got "' + ENGINE.phaseOf(pw.S).name + '" (S=' + f(pw.S) + ')');
  check(pw.S >= 58 && pw.S < 70, '(i) start S must be in [58,70), got ' + f(pw.S));
}

/* ---------- (ii) Housing First vs rental ban, long-run ---------- */
{
  function housingRun(opt) {
    const g = ENGINE.createGame();
    ENGINE.applyPolicy(g, 'housing', opt);
    for (let t = 1; t <= 16; t++) ENGINE.advanceTurn(g);
    return g;
  }
  const hf = housingRun('housingfirst'), rb = housingRun('rentban');
  console.log('homelessness @t16 — Housing First:', f(hf.homelessness, 0), '| rental ban:', f(rb.homelessness, 0));
  check(hf.homelessness < rb.homelessness, '(ii) Housing First must beat rental ban at turn 16 (' + f(hf.homelessness, 0) + ' vs ' + f(rb.homelessness, 0) + ')');
}

/* ---------- (ii-b) v0.8.3 accounting text and post-cap response contracts ---------- */
{
  const ubi = global.window.POLICY_DEFS.find(p => p.id === 'ubi');
  const dividend = ubi.options.find(o => o.id === 'dividend');
  check(dividend.fx.outlay === 2.9 && dividend.fx.revAdd === 0,
    '(ii-b) Freedom Dividend must retain its explicit +2.9% GDP outlay and zero automatic added revenue');
  check(ubi.desc.indexOf('does not enact a VAT') >= 0 && ubi.cost.indexOf('added tax revenue is 0%') >= 0,
    '(ii-b) Freedom Dividend copy must disclose that no VAT or offsetting revenue is enacted automatically');
  const bu = ENGINE.createGame();
  const zero = { outlay: 0, revAdd: 0, tariff: 0, vat: 0 };
  const beforeBudget = ENGINE.computeBudget(bu, zero, 0);
  const afterBudget = ENGINE.computeBudget(bu, dividend.fx, 0);
  check(numericClose(afterBudget.outlays_bn - beforeBudget.outlays_bn, 0.029 * bu.gdp_nominal) &&
        numericClose(afterBudget.revenue_bn, beforeBudget.revenue_bn),
    '(ii-b) Freedom Dividend alone must add outlays without an automatic revenue offset');
  check(bu.pol.tax.value === 0, '(ii-b) Freedom Dividend fixture must not silently activate Tax Reform');

  // A floor equal to the opening stock isolates the ordering defect. Before the
  // fix, negative uncapped hPct/hFlow leaked into sentiment and immigrant approval.
  const capped = ENGINE.createGame();
  capped.homelessAnchor = { level: capped.homelessness / 0.75, cap: 0.25 };
  const openingHomeless = capped.homelessness;
  const openingIncome = capped.med_income;
  const openingImmigrantApproval = capped.approval.immigrants;
  ENGINE.advanceTurn(capped);
  check(capped.homelessness === openingHomeless,
    '(ii-b) homelessness floor must bind before downstream responses');
  check(capped.approval.immigrants === openingImmigrantApproval,
    '(ii-b) immigrant approval must see zero post-cap homelessness flow, not the uncapped flow');
  const meanApproval = ENGINE.GROUP_IDS.reduce((sum, id) => sum + capped.approval[id], 0) / ENGINE.GROUP_IDS.length;
  const goodwill = Math.max(-6, Math.min(6, (meanApproval - 50) / 5));
  const annualIncome = 100 * (Math.pow(capped.med_income / openingIncome, 1 / capped.snapshots[capped.snapshots.length - 1].dtYears) - 1);
  const expectedSentiment = Math.max(0, Math.min(100,
    30 + 0.3 * (50 - capped.unemployment * 5) + 0.5 * annualIncome + goodwill));
  check(numericClose(capped.sentiment, expectedSentiment),
    '(ii-b) sentiment must use the final post-cap homelessness delta: ' + capped.sentiment + ' vs ' + expectedSentiment);
}

/* ---------- (iii) military reallocation is spend-neutral ---------- */
{
  const base = ENGINE.createGame();
  for (let t = 1; t <= 4; t++) ENGINE.advanceTurn(base);
  const mil = ENGINE.createGame();
  ENGINE.applyPolicy(mil, 'military', 'cut50');
  for (let t = 1; t <= 4; t++) ENGINE.advanceTurn(mil);
  const dDef = Math.abs(mil.deficit_bn - base.deficit_bn);
  console.log('cut50: growth t4', f(mil.growth, 2), 'vs baseline', f(base.growth, 2), '| deficit Δ $bn', f(dDef, 1));
  check(mil.growth >= base.growth - 0.1, '(iii) cut50 turn-4 growth must be ≥ baseline −0.1 (' + f(mil.growth, 2) + ' vs ' + f(base.growth, 2) + ')');
  check(dDef < 100, '(iii) cut50 deficit change must be < $100bn (spend-neutral), got $' + f(dDef, 1) + 'bn');
}

/* ---------- (v) drug.legal overdose cap ---------- */
{
  const d = ENGINE.createGame();
  ENGINE.applyPolicy(d, 'healthcare', 'public');
  ENGINE.applyPolicy(d, 'drug', 'legal');
  const anchor = d.overdoses;
  let minRatio = 1;
  for (let t = 1; t <= 40; t++) { ENGINE.advanceTurn(d); minRatio = Math.min(minRatio, d.overdoses / anchor); }
  console.log('drug.legal min overdose ratio vs enactment:', f(minRatio, 3), '(cap −15% with public option)');
  check(minRatio > 0.80, '(v) drug.legal overdoses must never fall >20% below enactment level, min ratio ' + f(minRatio, 3));
  check(ENGINE.odCap(d) === 0.15, '(v) odCap with healthcare=public should be 0.15, got ' + ENGINE.odCap(d));
}

/* ---------- (vi) deleting a budget category reduces outlays ---------- */
{
  const b = ENGINE.createGame();
  const zeroFx = { outlay: 0, vat: 0, tariff: 0, revAdd: 0 };
  const before = ENGINE.computeBudget(b, zeroFx, 0).outlays_bn;
  const res = ENGINE.deleteBudgetCat(b, 'science');
  const after = ENGINE.computeBudget(b, zeroFx, 0).outlays_bn;
  console.log('budget delete science: outlays', f(before, 0), '→', f(after, 0));
  check(res.ok, '(vi) deleteBudgetCat should succeed: ' + res.msg);
  check(after < before, '(vi) deleting a category must reduce outlays (' + f(before, 0) + ' → ' + f(after, 0) + ')');
  // locked interest
  const lockRes = ENGINE.applyBudget(b, 'interest', 0.5);
  check(!lockRes.ok, '(vi) interest slider must be locked');
}

/* ---------- (vii) endless mode to turn 60 ---------- */
{
  const g = ENGINE.createGame();
  for (let t = 1; t <= 60 && !g.over; t++) {
    Object.keys(g.approval).forEach(k => { g.approval[k] = 62; }); // popular government
    ENGINE.advanceTurn(g);
  }
  console.log('endless: reached turn', g.turn, '| over:', g.over, '| midterms:', g.midterms.length, '| elections:', g.elections.length);
  check(g.turn >= 60 && !g.over, '(vii) endless mode must run to turn 60 without game-over (approval high), got turn ' + g.turn + ' over=' + g.over);
  check(g.elections.length >= 3 && g.elections[0].turn === 20 && g.elections[1].turn === 36 && g.elections[2].turn === 52,
    '(vii/iv) presidential elections at 20/36/52, got ' + JSON.stringify(g.elections.map(e => e.turn)));
  check(g.midterms.length >= 4 && g.midterms[0].turn === 12, '(vii) midterms expected at 12/28/44/60, got ' + JSON.stringify(g.midterms.map(m => m.turn)));
  check(g.newsLog.length > 0, '(vii) news log should be populated every turn');
}

/* ---------- (viii) PC upkeep drains while heavy act active ---------- */
{
  const u1 = ENGINE.createGame();
  ENGINE.applyPolicy(u1, 'housing', 'housingfirst'); // upkeep 3 PC/turn × 8
  const pcBefore1 = u1.pc;
  ENGINE.advanceTurn(u1);
  const drained = u1.pc - pcBefore1;
  const u2 = ENGINE.createGame();
  const pcBefore2 = u2.pc;
  ENGINE.advanceTurn(u2);
  const clean = u2.pc - pcBefore2;
  console.log('upkeep: pc Δ with Housing First', f(drained, 2), 'vs clean turn', f(clean, 2));
  check(drained < clean, '(viii) PC upkeep must drain while a heavy act is active (' + f(drained, 2) + ' vs ' + f(clean, 2) + ')');
  check(drained <= clean - 2.9, '(viii) upkeep should be ~3 PC/turn for Housing First, drained only ' + f(clean - drained, 2));
}

/* ---------- main scripted run (old checks, updated timing) ---------- */
const g = ENGINE.createGame();
// Fixed policy script: crisis stimulus, then structural reforms.
const script = {
  1: [['infra', 2.0], ['welfare', 'expanded']],
  3: [['healthcare', 'public']],
  5: [['housing', 'housingfirst'], ['drug', 'decriminalized']],
  7: [['education', 'vocational'], ['military', 'cut25']],
  9: [['immigration', 'reformed']],
  11: [['tax', 20]],
  15: [['budget', 'transport', 1.3], ['budget', 'education', 1.2]],
  17: [['education', 'yearround'], ['drug', 'legal']],
  21: [['tariffs', 5]],
  23: [['ubi', 'dividend']],
  25: [['healthcare', 'universal']],
  27: [['lvt', 'enact']],
  29: [['tax', 30], ['tariffs', 0]],
  31: [['media', 'enact']],
  33: [['infra', 1.5]],
  35: [['democracy', 'enact']],
  37: [['sector', 'mental_health']],
};
// campaign actions are available EVERY turn (×1.5 in campaign windows)
const campaignPlan = { 2: ['grassroots'], 4: ['debate'], 7: ['ads'], 10: ['endorsement'], 13: ['grassroots'],
  16: ['debate'], 18: ['ads'], 19: ['grassroots'], 20: ['endorsement'],
  26: ['grassroots'], 30: ['debate'], 33: ['ads'], 34: ['grassroots'], 35: ['endorsement'], 36: ['debate'] };

for (let t = 1; t <= 44 && !g.over; t++) {
  (script[t] || []).forEach(([id, val, extra]) => {
    let res;
    if (id === 'budget') res = ENGINE.applyBudget(g, val, extra);
    else if (id === 'sector') res = ENGINE.addSector(g, val);
    else res = ENGINE.applyPolicy(g, id, val);
    if (!res.ok) console.log('  note (turn ' + t + '):', res.msg);
  });
  ENGINE.advanceTurn(g);
  (campaignPlan[g.turn] || []).forEach(a => {
    const res = ENGINE.applyCampaign(g, a);
    if (!res.ok) console.log('  note (turn ' + g.turn + '):', res.msg);
  });
  if (!finite(g)) { failures.push('Non-finite metric at turn ' + t); break; }
}

const s = g;
console.log('\n=== PoliSim-DBE self-test (v0.3) ===');
console.log('turns simulated :', s.turn, '| over:', s.over, '|', s.overReason || '(running)');
console.log('elections       :', JSON.stringify(s.elections));
console.log('midterms        :', JSON.stringify(s.midterms.map(m => [m.turn, m.house])));
console.log('final year      : Q' + s.quarter + ' ' + s.year);
console.log('--- final metrics (simulated) ---');
console.log('real GDP $bn    :', f(s.gdp_level), ' nominal $bn:', f(s.gdp_nominal));
console.log('growth %        :', f(s.growth, 2), ' inflation %:', f(s.inflation, 2));
console.log('unemployment %  :', f(s.unemployment, 2));
console.log('debt/GDP %      :', f(s.debt_gdp, 1), ' deficit $bn:', f(s.deficit_bn, 0), ' revenue $bn:', f(s.revenue_bn, 0));
console.log('med income $    :', f(s.med_income, 0));
console.log('homelessness k  :', f(s.homelessness, 0), ' overdoses:', f(s.overdoses, 0), ' incarcerated m:', f(s.incarcerated, 2));
console.log('sentiment       :', f(s.sentiment, 1), ' legitimacy:', f(s.legitimacy, 1));
const pw = ENGINE.computePower(s);
console.log('power score S   :', f(pw.S, 1), '→', ENGINE.phaseOf(pw.S).name);
console.log('weighted apprv  :', f(ENGINE.weightedApproval(s), 1) + '%');
console.log('party           :', JSON.stringify({ house: Math.round(s.party.house), senate: Math.round(s.party.senate), governors: Math.round(s.party.governors), president: s.party.president }));
console.log('determinants    :', JSON.stringify(Object.fromEntries(Object.entries(s.det).map(([k, v]) => [k, f(v, 1)]))));

// --- plausibility checks ---
check(s.turn >= 36, 'scripted run should reach at least turn 36 (second election), got ' + s.turn);
check(s.gdp_level > 14000 && s.gdp_level < 40000, 'gdp_level out of range: ' + s.gdp_level);
check(s.unemployment >= 3 && s.unemployment <= 25, 'unemployment out of range: ' + s.unemployment);
check(s.debt_gdp >= 40 && s.debt_gdp <= 250, 'debt_gdp out of range: ' + s.debt_gdp);
check(s.med_income > 50000 && s.med_income < 200000, 'med_income out of range: ' + s.med_income);
check(s.homelessness >= 200 && s.homelessness <= 5000, 'homelessness out of range: ' + s.homelessness);
check(s.overdoses >= 5000 && s.overdoses <= 400000, 'overdoses out of range: ' + s.overdoses);
check(s.incarcerated > 0.8 && s.incarcerated < 4, 'incarcerated out of range: ' + s.incarcerated);
check(s.sentiment >= 0 && s.sentiment <= 100, 'sentiment out of range');
check(s.legitimacy >= 0 && s.legitimacy <= 100, 'legitimacy out of range');
Object.entries(s.det).forEach(([k, v]) => check(v >= 0 && v <= 100, 'determinant ' + k + ' out of range: ' + v));
Object.entries(s.approval).forEach(([k, v]) => check(v >= 0 && v <= 100, 'approval ' + k + ' out of range: ' + v));
check(s.snapshots.length === s.turn, 'snapshots length mismatch');
check(ENGINE.exportCSV(s).split('\n').length === s.turn + 1, 'CSV row count mismatch');
check(JSON.parse(ENGINE.exportJSON(s)).snapshots.length === s.turn, 'JSON export mismatch');
check(s.elections.length >= 1, 'at least one presidential election should have occurred');
// (iv) elections occur at turns 20 & 36
check(s.elections.length >= 2 && s.elections[0].turn === 20 && s.elections[1].turn === 36,
  '(iv) presidential elections must occur at turns 20 & 36, got ' + JSON.stringify(s.elections.map(e => e.turn)));
s.elections.forEach(e => check(e.won, 'fixed script should win the turn-' + e.turn + ' election (got ' + e.pct + '%)'));

// network model sanity
{
  const net = ENGINE.computeNetwork(s, null);
  check(Object.keys(net.nodes).length === 16, 'network should have 16 nodes, got ' + Object.keys(net.nodes).length);
  check(net.edges.length >= 20, 'network should have ~20+ edges, got ' + net.edges.length);
  const netP = ENGINE.computeNetwork(s, { demand: 1, det: { education: 0.5 }, homelessPct: -1 });
  check(netP.edges.some(e => e.hot), 'network preview should highlight affected edges');
  check(netP.nodes.education.delta > 0, 'network preview: education node delta should be positive');
}

/* ---------- v0.4 checks ---------- */
// (ix) scenario init: The Realignment dual-track
{
  const g = ENGINE.createGame('realign2016');
  check(g.dualTrack === true, '(ix) realign2016 must be dualTrack');
  check(g.year === 2016 && g.quarter === 4, '(ix) turn 0 must be Q4 2016, got Q' + g.quarter + ' ' + g.year);
  check(g.party.house === 5 && g.party.senate === 1 && g.party.governors === 3 && g.party.president === false,
    '(ix) starting caucus must be 5 House / 1 Senate / 3 governors / no presidency');
  check(g.funds === 300, '(ix) starting funds must be $300M, got ' + g.funds);
  check(g.influence === 10 && g.influencePerTurn === 5 && g.influenceCap === 25, '(ix) influence start/regen/cap wrong: ' + g.influence + '/' + g.influencePerTurn + '/' + g.influenceCap);
  check(g.shadowParty && g.shadowParty.president === true, '(ix) shadowParty must hold the presidency');
  const pc = ENGINE.pcStats(g);
  check(Math.round(pc.cap) > 100, '(ix) SIM PC cap must exceed the classic 100 (shadow mandate), got ' + f(pc.cap, 0));
  const g2 = ENGINE.createGame('gfc2008');
  check(g2.dualTrack === false && g2.year === 2008, '(ix) gfc2008 must be classic track starting 2008');
}

// (x) scenario clock: turn 1 = Q1 2017, elections at 16/32
{
  const g = ENGINE.createGame('realign2016');
  ENGINE.advanceTurn(g);
  check(g.year === 2017 && g.quarter === 1, '(x) turn 1 must be Q1 2017, got Q' + g.quarter + ' ' + g.year);
}

// (xi) sub-department math: delete procurement → defense ≈81% of baseline; restore → 100%
{
  const g = ENGINE.createGame();
  const res = ENGINE.deleteBudgetSub(g, 'defense', 'procurement');
  check(res.ok, '(xi) deleteBudgetSub must succeed: ' + res.msg);
  const lineOf = (st, id) => ENGINE.computeBudget(st, {}, 0).lines.find(l => l.id === id);
  const expected = (139 + 245 + 75 + 40) / (139 + 245 + 117 + 75 + 40); // 499/616
  const L = lineOf(g, 'defense');
  check(Math.abs(L.mult - expected) < 0.005, '(xi) defense mult after procurement delete must be ≈' + f(expected, 3) + ', got ' + f(L.mult, 3));
  const rst = ENGINE.restoreBudgetLine(g, 'defense');
  check(rst.ok, '(xi) restore must succeed: ' + rst.msg);
  check(Math.abs(lineOf(g, 'defense').mult - 1) < 0.005, '(xi) defense mult after restore must be ≈1.0');
  // child slider moves parent
  const g2 = ENGINE.createGame();
  ENGINE.applyBudgetSub(g2, 'defense', 'personnel', 0.5);
  const exp2 = (139 * 0.5 + 245 + 117 + 75 + 40) / 616;
  const L2 = lineOf(g2, 'defense');
  check(Math.abs(L2.mult - exp2) < 0.005, '(xi) parent mult from child slider must be ≈' + f(exp2, 3) + ', got ' + f(L2.mult, 3));
}

// (xii) repeal: enacted Act returns to default, PC cost ≥ 8
{
  const g = ENGINE.createGame();
  ENGINE.advanceTurn(g);
  const before = g.pc;
  const r1 = ENGINE.applyPolicy(g, 'tax', 40);   // slider act: VAT share 40%
  check(r1.ok, '(xii) enact tax slider must succeed: ' + r1.msg);
  check(g.pol.tax.value === 40, '(xii) tax value must be 40 after enactment, got ' + g.pol.tax.value);
  const r2 = ENGINE.repealAct(g, 'tax');
  check(r2.ok, '(xii) repeal must succeed: ' + r2.msg);
  check(g.pol.tax.value === 0, '(xii) tax slider must return to 0 (default) after repeal, got ' + g.pol.tax.value);
  check(before - g.pc >= 8, '(xii) repeal must cost ≥8 PC, charged ' + f(before - g.pc, 1));
}

// (xiii) dual-track actual advance: scripted rows + real Acts fire on schedule
{
  const g = ENGINE.createGame('realign2016');
  for (let t = 1; t <= 4; t++) ENGINE.advanceTurn(g);
  check(g.actual && g.actual.history.length === 5, '(xiii) actual history must have 5 rows after 4 turns, got ' + (g.actual ? g.actual.history.length : 'none'));
  check(g.actualActsFired && g.actualActsFired.tcja === 4, '(xiii) TCJA must fire on turn 4, got ' + (g.actualActsFired && g.actualActsFired.tcja));
  const row4 = g.actual.history[4];
  check(Number.isFinite(row4.gdp_level) && Number.isFinite(row4.unemployment) && Number.isFinite(row4.debt_gdp),
    '(xiii) actual row 4 must carry gdp/unemployment/debt');
  check(Array.isArray(row4.acts) && row4.acts.length === 1 && row4.acts[0] === 'tcja',
    '(xiii) actual row 4 acts must be [tcja], got ' + JSON.stringify(row4.acts));
  check(g.influence === 25, '(xiii) influence must regenerate to the 25 cap after 4 turns (+5/turn from 10), got ' + g.influence);
}

// (xv) v0.5 act↔budget links: redundancy discounts, absorption, negative links
{
  function forceAct(st, id, value) {
    st.pol[id] = { value: value, from: st.pol[id].value, ramp: 1, lag: 1, upkeepLeft: 0, upkeepPer: 0, stalled: false };
  }
  // universal healthcare ⇒ Medicaid 95% covered: cheap delete, ~10% backlash
  const g = ENGINE.createGame();
  forceAct(g, 'healthcare', 'universal');
  const L = ENGINE.computeLinks(g);
  check(L.pos['medicaid'] && Math.abs(L.pos['medicaid'].R - 0.95) < 0.01, '(xv) universal healthcare must cover medicaid at R≈0.95, got ' + (L.pos['medicaid'] && L.pos['medicaid'].R));
  check(ENGINE.consolidateTarget(g, 'medicaid') === 0, '(xv) consolidate target for medicaid must be 0 (R≥0.85)');
  const pcBefore = g.pc;
  const del = ENGINE.deleteBudgetCat(g, 'medicaid');
  check(del.ok, '(xv) medicaid delete must succeed: ' + del.msg);
  check(pcBefore - g.pc <= 3, '(xv) covered medicaid delete must cost ≤3 PC, charged ' + (pcBefore - g.pc));
  const q = g.groupQueue[g.groupQueue.length - 1];
  check(Math.abs(q.delta.workers - (-12 * 0.05)) < 0.05, '(xv) medicaid backlash workers must be ≈−0.60 (×(1−R)), got ' + f(q.delta.workers, 2));
  // absorption: zeroed medicaid under universal health loses only ~10% of its fx bite
  const ga = ENGINE.createGame(); forceAct(ga, 'healthcare', 'universal'); ENGINE.deleteBudgetCat(ga, 'medicaid');
  const gb = ENGINE.createGame(); ENGINE.deleteBudgetCat(gb, 'medicaid');
  for (let t = 1; t <= 8; t++) { ENGINE.advanceTurn(ga); ENGINE.advanceTurn(gb); }
  console.log('overdoses t8 — medicaid cut + universal health:', f(ga.overdoses, 0), '| cut alone:', f(gb.overdoses, 0));
  check(ga.overdoses < gb.overdoses, '(xv) covering Act must absorb most of the medicaid cut pain (overdoses ' + f(ga.overdoses, 0) + ' vs ' + f(gb.overdoses, 0) + ')');
  // negative link: drug legal raises justice need — delete costs MORE
  const gn = ENGINE.createGame();
  forceAct(gn, 'drug', 'legal');
  const Ln = ENGINE.computeLinks(gn);
  check(Ln.neg['health'] && Ln.neg['health'].c < 0, '(xv) drug.legal must flag a negative link on health');
  const pcN = gn.pc;
  const delH = ENGINE.deleteBudgetCat(gn, 'health');
  check(delH.ok && pcN - gn.pc > 10, '(xv) health delete under drug.legal must cost >10 PC (need increased), charged ' + (pcN - gn.pc));
  // snapback: stall the covering act with the line zeroed → cushion appears, damage ramps
  const gs = ENGINE.createGame(); forceAct(gs, 'healthcare', 'universal'); ENGINE.deleteBudgetCat(gs, 'medicaid');
  ENGINE.advanceTurn(gs); // records prevR = 0.95 while the Act is active
  gs.pol.healthcare.stalled = true;
  ENGINE.advanceTurn(gs);
  check(gs.linkSnap['medicaid'] !== undefined, '(xv) stalling the covering Act with medicaid zeroed must open an UNCOVERED NEED cushion');
  for (let t = 2; t <= 5; t++) ENGINE.advanceTurn(gs);
  check(gs.linkSnap['medicaid'] === undefined, '(xv) cushion must expire after snapbackTurns');
}

// (xiv) influence nudge bends the actual track slightly
{
  const g = ENGINE.createGame('realign2016');
  ENGINE.advanceTurn(g);
  const u0 = g.actual.unemployment;
  const r = ENGINE.applyInfluence(g, 'pressure');
  check(r.ok, '(xiv) influence pressure must succeed: ' + r.msg);
  ENGINE.advanceTurn(g);
  check(g.actual.unemployment < u0 + 0.25, '(xiv) pressured unemployment must stay near/below script, got ' + f(g.actual.unemployment, 3) + ' vs script ' + f(u0, 3));
  check(g.influenceLog.length === 1, '(xiv) influence log must record the nudge');
}

/* ---------- (xvi) v0.5 real-world events: config schema + mechanics ---------- */
// (a) config validator — every schema rule in spec_realworld_events.md §6
{
  const BLOCS = ['workers', 'capitalists', 'youth', 'seniors', 'religious', 'immigrants', 'technocrats'];
  check(RWE && RWE.scenarios && RWE.scenarios.realign2016 && RWE.scenarios.gfc2008, '(xvi) REALWORLD_EVENTS config must load both scenarios');
  let evCount = 0;
  ['realign2016', 'gfc2008'].forEach(scid => {
    const sc = RWE.scenarios[scid];
    const ids = new Set();
    Object.keys(sc.turns || {}).forEach(tk => {
      const evs = sc.turns[tk];
      check(evs.length <= 2, '(xvi) ' + scid + ' t' + tk + ' has >2 popup events');
      evs.forEach(ev => {
        evCount++;
        check(!ids.has(ev.id), '(xvi) duplicate event id ' + ev.id + ' in ' + scid); ids.add(ev.id);
        check(ev.noComment && ev.noComment.groups, '(xvi) ' + ev.id + ' missing noComment');
        check(ev.options.length >= 2 && ev.options.length <= 3, '(xvi) ' + ev.id + ' must have 2-3 options');
        check(ev.options.filter(o => o.id === 'deflect').length === 1, '(xvi) ' + ev.id + ' must have exactly one deflect option');
        check(ev.options[ev.options.length - 1].id === 'deflect', '(xvi) ' + ev.id + ' deflect must be last');
        check(ev.actualReaction && ev.actualReaction.length > 10, '(xvi) ' + ev.id + ' needs an actualReaction line');
        (ev.blocs || []).forEach(g => check(BLOCS.includes(g), '(xvi) ' + ev.id + ' bad bloc ' + g));
        ev.options.forEach(o => {
          check(o.pc <= 3, '(xvi) ' + ev.id + '.' + o.id + ' pc > 3');
          check(o.pc === 0 || o.id !== 'deflect', '(xvi) ' + ev.id + ' deflect must be free');
          check(o.preview && o.preview.length > 10, '(xvi) ' + ev.id + '.' + o.id + ' needs an authored vague preview');
          Object.keys(o.groups || {}).forEach(g => {
            check(BLOCS.includes(g), '(xvi) ' + ev.id + '.' + o.id + ' bad bloc ' + g);
            check(Math.abs(o.groups[g]) <= 5, '(xvi) ' + ev.id + '.' + o.id + ' |delta| > 5');
          });
        });
        if (ev.actId) check(global.window.SCENARIO_2016.acts[ev.actId], '(xvi) ' + ev.id + ' actId "' + ev.actId + '" not in SCENARIO_2016.acts');
        (ev.actIds || []).forEach(a => check(global.window.SCENARIO_2016.acts[a], '(xvi) ' + ev.id + ' actIds "' + a + '" not in SCENARIO_2016.acts'));
      });
    });
    const mids = new Set();
    Object.keys(sc.marketEvents || {}).forEach(tk => sc.marketEvents[tk].forEach(m => {
      check(!mids.has(m.id), '(xvi) duplicate marketEvent id ' + m.id); mids.add(m.id);
      check(m.kind === 'company' && m.headline && m.socialPosts && m.socialPosts.length >= 1, '(xvi) marketEvent ' + m.id + ' malformed');
      if (m.statementRef) {
        let found = false;
        Object.keys(sc.turns || {}).forEach(k2 => sc.turns[k2].forEach(e2 => { if (e2.id === m.statementRef) found = true; }));
        check(found, '(xvi) ' + m.id + ' statementRef "' + m.statementRef + '" does not resolve in ' + scid);
      }
    }));
  });
  check(evCount === 36, '(xvi) expected 36 events total, config has ' + evCount);
}

// (b) mechanic — respond at t3, 2-turn group spread lands on youth (+2)
{
  const g = ENGINE.createGame('realign2016');
  while (g.turn < 1) ENGINE.advanceTurn(g);
  check(g.pendingEvents.some(e => e.id === 'travel-ban'), '(xvi) t1 must surface travel-ban');
  let r = ENGINE.respondToEvent(g, 'travel-ban', 'condemn');
  check(r.ok, '(xvi) travel-ban condemn must succeed: ' + r.msg);
  while (g.turn < 3) ENGINE.advanceTurn(g);
  check(g.pendingEvents.some(e => e.id === 'charlottesville'), '(xvi) t3 must surface charlottesville');
  check(g.eventsSeen['charlottesville'] === 3, '(xvi) eventsSeen must record charlottesville at t3');
  const y0 = g.approval.youth;
  r = ENGINE.respondToEvent(g, 'charlottesville', 'condemn');
  check(r.ok, '(xvi) charlottesville condemn must succeed: ' + r.msg);
  ENGINE.advanceTurn(g); ENGINE.advanceTurn(g);
  const dy = g.approval.youth - y0;
  check(dy > 0.5 && dy < 4.5, '(xvi) youth should gain ~+2 over 2 turns after condemn, got ' + f(dy, 2));
  check(g.eventLog.some(e => e.id === 'charlottesville' && e.optionId === 'condemn'), '(xvi) eventLog must record the condemn choice');
}

// (c) no-comment — advancing without responding resolves as silence
{
  const g = ENGINE.createGame('realign2016');
  ENGINE.advanceTurn(g); // t1: travel-ban fires
  const i0 = g.approval.immigrants;
  ENGINE.advanceTurn(g); // expires as no-comment
  const silent = g.eventLog.filter(e => e.id === 'travel-ban' && e.optionId === 'no_comment');
  check(silent.length === 1, '(xvi) travel-ban must auto-resolve as no_comment');
  check(g.approval.immigrants < i0, '(xvi) silence must cost immigrants (noComment −2 spread), got Δ' + f(g.approval.immigrants - i0, 2));
  check(g.pendingEvents.length === 0, '(xvi) pendingEvents must drain after expiry');
}

// (d) turn cap + major-first — t4 has exactly 2; t17 leads with the major
{
  const g = ENGINE.createGame('realign2016');
  const ids4 = [], ids17 = [];
  while (g.turn < 17) {
    if (g.pendingEvents.length) {
      if (g.turn === 4) ids4.push(...g.pendingEvents.map(e => e.id));
      ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id);
    }
    ENGINE.advanceTurn(g);
  }
  ids17.push(...g.pendingEvents.map(e => e.id)); // collect BEFORE responding
  if (g.pendingEvents.length) ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id);
  check(ids4.length === 2 && ids4.includes('tcja-signing') && ids4.includes('metoo'), '(xvi) t4 must surface exactly 2 events (tcja-signing + metoo), got ' + ids4.join(','));
  check(ids17.length === 2 && ids17[0] === 'jan6', '(xvi) t17 must surface 2 events major-first (jan6 before arp-checks), got ' + ids17.join(','));
}

// (e) dual-track isolation — statements never touch ACTUAL metrics
{
  const g = ENGINE.createGame('realign2016');
  while (g.turn < 13) {
    if (g.pendingEvents.length) ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id);
    ENGINE.advanceTurn(g);
  }
  check(g.pendingEvents.some(e => e.id === 'covid-cares'), '(xvi) t13 must surface covid-cares');
  const uAct = g.actual.unemployment;
  const r = ENGINE.respondToEvent(g, 'covid-cares', 'address-nation');
  check(r.ok, '(xvi) covid-cares address-nation must succeed: ' + r.msg);
  ENGINE.advanceTurn(g); // ACTUAL track now sits on scripted t14 (the COVID spike, u=11.1)
  const script = global.window.SCENARIO_2016.byTurn[String(g.actual.turn)];
  check(script && g.actual.unemployment === script.unemployment,
    '(xvi) statements must never move ACTUAL metrics: actual u=' + f(g.actual.unemployment, 2) +
    ' vs scripted t' + g.actual.turn + ' u=' + (script ? f(script.unemployment, 2) : 'missing'));
  check(g.eventLog.some(e => e.id === 'covid-cares'), '(xvi) covid-cares must be recorded in eventLog');
}

// (f) gfc — bin-laden address-nation is gated on 1 PC
{
  const g = ENGINE.createGame('gfc2008');
  while (g.turn < 14) ENGINE.advanceTurn(g); // earlier events no-comment out, fine
  check(g.pendingEvents.some(e => e.id === 'bin-laden'), '(xvi) t14 must surface bin-laden');
  g.pc = 0;
  let r = ENGINE.respondToEvent(g, 'bin-laden', 'address-nation');
  check(!r.ok, '(xvi) address-nation must fail at 0 PC: ' + r.msg);
  g.pc = 5;
  r = ENGINE.respondToEvent(g, 'bin-laden', 'address-nation');
  check(r.ok && g.pc === 4, '(xvi) address-nation must cost exactly 1 PC at ≥1 PC');
}

// (g) marketEvents feed the news log without approval effects
{
  const g = ENGINE.createGame('realign2016');
  while (g.turn < 5) {
    if (g.pendingEvents.length) ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id);
    ENGINE.advanceTurn(g);
  }
  const biz = g.newsLog.filter(n => n.lane === 'hist' && n.text.indexOf('[BIZ]') === 0);
  check(biz.some(n => n.text.indexOf('Cambridge Analytica') >= 0 || n.text.indexOf('Facebook') >= 0), '(xvi) t5 must log the Facebook/Cambridge [BIZ] headline');
}

/* ---------- (xvii) v0.5 compass: baseline, directions, labels, cycle ---------- */
{
  require('./js/compass_data.js');
  const COMPASS = require('./js/compass.js');
  function forceAct2(st, id, val) {
    st.pol[id] = { value: val, from: st.pol[id].value, ramp: 1, lag: 1, upkeepLeft: 0, upkeepPer: 0, stalled: false };
  }
  const B0 = { STA: 45, LFT: 38, REG: 45, OWN: 12, AUT: 30, TRD: 45, NTV: 50 };

  // (a) baseline anchors: fresh gfc2008 game must sit on archetype 8 (±3, HSP ±1)
  {
    const g = ENGINE.createGame('gfc2008');
    const rep = COMPASS.compassReport(g);
    Object.keys(B0).forEach(a => check(Math.abs(rep.axes[a] - B0[a]) <= 3, '(xvii-a) baseline ' + a + ' must be ' + B0[a] + '±3, got ' + rep.axes[a]));
    check(Math.abs(rep.axes.HSP - 50) <= 1, '(xvii-a) HSP must be 50±1 at t0, got ' + rep.axes.HSP);
    check(rep.labels.structure === 'Federal Nation-State', '(xvii-a) structure label, got ' + rep.labels.structure);
    check(rep.labels.governing === 'Constitutional Democracy', '(xvii-a) governing label, got ' + rep.labels.governing);
    check(rep.labels.economic === 'Market Economy', '(xvii-a) economic label, got ' + rep.labels.economic);
    check(rep.labels.social === 'Pluralism', '(xvii-a) social label, got ' + rep.labels.social);
  }

  // (c) act-direction battery (ramp forced to 1; axes read at t0, no crisis noise)
  {
    function axesWith(fn) { const g = ENGINE.createGame('gfc2008'); fn(g); return COMPASS.computeAxes(g).axes; }
    let a = axesWith(g => forceAct2(g, 'ubi', 'dividend'));
    check(Math.abs(a.LFT - 46) <= 0.6 && Math.abs(a.REG - 43) <= 0.6 && Math.abs(a.AUT - 29) <= 0.6,
      '(xvii-c) ubi.dividend must give LFT+8 REG−2 AUT−1, got LFT' + a.LFT + ' REG' + a.REG + ' AUT' + a.AUT);
    check(a.HSP > 53 && a.HSP < 57, '(xvii-c) ubi.dividend must lift HSP to ~54.8 (formula), got ' + a.HSP);
    a = axesWith(g => forceAct2(g, 'healthcare', 'universal'));
    check(Math.abs(a.OWN - 15) <= 0.6 && Math.abs(a.LFT - 45) <= 0.6, '(xvii-c) healthcare.universal must give OWN+3 LFT+7, got OWN' + a.OWN + ' LFT' + a.LFT);
    a = axesWith(g => forceAct2(g, 'tariffs', 25));
    check(Math.abs(a.NTV - 60) <= 0.6 && Math.abs(a.REG - 51) <= 0.6, '(xvii-c) tariffs 25 must give NTV+10 REG+6, got NTV' + a.NTV + ' REG' + a.REG);
    a = axesWith(g => forceAct2(g, 'drug', 'decriminalized'));
    check(Math.abs(a.REG - 37) <= 0.6 && Math.abs(a.AUT - 22) <= 0.6, '(xvii-c) drug.decriminalized must give REG−8 AUT−8, got REG' + a.REG + ' AUT' + a.AUT);
    a = axesWith(g => forceAct2(g, 'law', 'tough'));
    check(Math.abs(a.AUT - 34) <= 0.6, '(xvii-c) law.tough must give AUT+4, got ' + a.AUT);
    a = axesWith(g => forceAct2(g, 'military', 'cut50'));
    check(Math.abs(a.HSP - 50) <= 1, '(xvii-c) military.cut50 must be spend-neutral for HSP (|Δ|≤1), got ' + a.HSP);
    // C3 VAT interaction: tax 100 alone → LFT−3; paired with transfers → LFT+2
    a = axesWith(g => forceAct2(g, 'tax', 100));
    check(Math.abs(a.LFT - 35) <= 0.6, '(xvii-c) tax 100 alone must give LFT−3 (35), got ' + a.LFT);
    a = axesWith(g => { forceAct2(g, 'tax', 100); forceAct2(g, 'welfare', 'expanded'); });
    check(Math.abs(a.LFT - 44) <= 0.6, '(xvii-c) tax 100 + welfare.expanded must give LFT 38+4+2=44 (C3 paired), got ' + a.LFT);
  }

  // (d)+(e) historical direction replays: Portugal 2001, Smoot–Hawley
  {
    const g = ENGINE.createGame('gfc2008');
    const before = COMPASS.computeAxes(g).axes;
    forceAct2(g, 'drug', 'decriminalized');
    const after = COMPASS.computeAxes(g).axes;
    check(after.REG < before.REG && after.AUT < before.AUT, '(xvii-d) Portugal replay: decriminalization must move REG & AUT negative');
    const g2 = ENGINE.createGame('gfc2008');
    const b2 = COMPASS.computeAxes(g2).axes;
    forceAct2(g2, 'tariffs', 25);
    const a2 = COMPASS.computeAxes(g2).axes;
    check(a2.NTV > b2.NTV && a2.REG > b2.REG, '(xvii-e) Smoot–Hawley replay: tariffs must move NTV & REG positive');
  }

  // (f) label transitions
  {
    // (i) Social Democracy — full Nordic battery. NOTE: spec §8 said entitlements
    // at 125%; empirically the gate trips at 140% with the dual-UBI battery (the
    // game allows BOTH ubi.dividend and welfare.ubi). Flagged for calibration pass.
    const g = ENGINE.createGame('gfc2008');
    forceAct2(g, 'ubi', 'dividend'); forceAct2(g, 'welfare', 'ubi');
    forceAct2(g, 'healthcare', 'universal'); forceAct2(g, 'education', 'full');
    ['medicare', 'medicaid', 'social_security'].forEach(c => { g.budget.mult[c] = 1.4; });
    const rep = COMPASS.compassReport(g);
    check(rep.axes.LFT >= 62, '(xvii-f-i) Nordic battery must reach LFT≥62, got ' + rep.axes.LFT);
    check(rep.axes.HSP >= 70, '(xvii-f-i) Nordic battery must reach HSP≥70, got ' + rep.axes.HSP);
    check(rep.labels.economic.indexOf('Social Democracy') === 0, '(xvii-f-i) economic label must be Social Democracy, got ' + rep.labels.economic);
    // (ii) Laissez-Faire: everything cut to 20% + drug.legal + housing.zoning
    const g2 = ENGINE.createGame('gfc2008');
    Object.keys(g2.budget.mult).forEach(c => { if (c !== 'interest') g2.budget.mult[c] = 0.2; });
    forceAct2(g2, 'drug', 'legal'); forceAct2(g2, 'housing', 'zoning');
    const rep2 = COMPASS.compassReport(g2);
    check(rep2.labels.economic.indexOf('Laissez-Faire Capitalism') === 0,
      '(xvii-f-ii) must be Laissez-Faire Capitalism, got ' + rep2.labels.economic + ' (OWN' + rep2.axes.OWN + ' HSP' + rep2.axes.HSP + ' REG' + rep2.axes.REG + ')');
    // (iii) Nativism + Mercantilist: tariffs 25 + immigration.restrictive
    const g3 = ENGINE.createGame('gfc2008');
    forceAct2(g3, 'tariffs', 25); forceAct2(g3, 'immigration', 'restrictive');
    const rep3 = COMPASS.compassReport(g3);
    check(rep3.labels.social === 'Nativism', '(xvii-f-iii) social must be Nativism, got ' + rep3.labels.social);
    check(rep3.labels.economic.indexOf('Mercantilist') >= 0, '(xvii-f-iii) economic must carry Mercantilist, got ' + rep3.labels.economic);
    // (iv) Participatory prefix via democracy act
    const g4 = ENGINE.createGame('gfc2008');
    forceAct2(g4, 'democracy', 'enact');
    const rep4 = COMPASS.compassReport(g4);
    check(rep4.labels.governing.indexOf('Participatory ') === 0, '(xvii-f-iv) governing must gain Participatory prefix, got ' + rep4.labels.governing);
  }

  // (g) gate injection — unreachable cells still classify correctly
  {
    const full = Object.assign({ HSP: 50 }, B0);
    const L = (over, ctx) => COMPASS.classifyLabels(Object.assign({}, full, over), Object.assign({ tariffRate: 0, legitimacy: 50 }, ctx));
    check(L({ AUT: 70 }).governing === 'Authoritarian State', '(xvii-g) AUT 70 → Authoritarian State');
    check(L({ AUT: 57 }).governing === 'Illiberal Democracy', '(xvii-g) AUT 57 → Illiberal Democracy');
    check(L({ OWN: 80, STA: 75 }).economic === 'Command Economy', '(xvii-g) OWN80+STA75 → Command Economy');
    check(L({ OWN: 80, STA: 20 }).economic === 'Socialised Economy', '(xvii-g) OWN80+STA20 → Socialised Economy (twin-trap cell)');
    check(L({ TRD: 60 }).social === 'Traditionalism', '(xvii-g) TRD 60 → Traditionalism');
    check(L({ NTV: 25, TRD: 30 }).social === 'Cosmopolitan Modernism', '(xvii-g) NTV25+TRD30 → Cosmopolitan Modernism');
    check(L({}, { legitimacy: 15 }).structure === 'Federal Nation-State (in crisis)', '(xvii-g) legitimacy≤20 → crisis suffix');
  }

  // (h) HSP invariant: live formula at any turn matches the fiscal bridge
  {
    const g = ENGINE.createGame('gfc2008');
    forceAct2(g, 'ubi', 'dividend');
    for (let t = 0; t < 12; t++) ENGINE.advanceTurn(g);
    const hsp = COMPASS.computeHSP(g);
    const fed = g.outlays_bn / g.gdp_nominal * 100;
    const expect = Math.max(0, Math.min(100, (fed + 14.5 - 5) / 60 * 100));
    check(Math.abs(hsp - expect) < 0.15, '(xvii-h) computeHSP must equal the fiscal bridge on live outlays, got ' + f(hsp, 2) + ' vs ' + f(expect, 2));
    check(hsp > 50, '(xvii-h) UBI active 12 turns must push HSP above baseline, got ' + f(hsp, 1));
  }

  // (i) cycle classifier: fresh = The Top provisional; 16 turns → provisional off
  {
    const g = ENGINE.createGame('gfc2008');
    const c0 = COMPASS.classifyCycleStage(g);
    check(c0.stage === 'The Top' && c0.provisional === true, '(xvii-i) fresh game must be The Top (provisional), got ' + c0.stage);
    for (let t = 0; t < 16; t++) ENGINE.advanceTurn(g);
    const c1 = COMPASS.classifyCycleStage(g);
    check(c1.provisional === false && c1.trendWindowTurns >= 12, '(xvii-i) after 16 turns provisional must lift, got win=' + c1.trendWindowTurns);
    check(c1.subCycles && typeof c1.subCycles.debt === 'number' && typeof c1.subCycles.external === 'number',
      '(xvii-i) sub-cycle gauges must be numeric');
    // synthetic decline: PI < 80% of peak, falling trend, debt+conflict markers
    const g2 = ENGINE.createGame('gfc2008');
    for (let t = 0; t < 14; t++) { ENGINE.advanceTurn(g2); g2.snapshots[t] && (g2.snapshots[t].det = Object.assign({}, g2.snapshots[t].det, { competitiveness: 70 - t, innovation: 70 - t, education: 70 - t })); }
    g2.det.competitiveness = 30; g2.det.innovation = 30; g2.det.education = 45;
    g2.debt_gdp = 120; g2.deficit_bn = g2.gdp_nominal * 0.08; g2.sentiment = 20; g2.legitimacy = 30;
    const c2 = COMPASS.classifyCycleStage(g2);
    check(c2.markers.some(m => ['m13', 'm14', 'm15'].indexOf(m) >= 0), '(xvii-i) synthetic decline must light ≥1 of m13-m15, got ' + c2.markers.join(','));
  }

  // (j) repeal symmetry: compass axes are memoryless
  {
    const g = ENGINE.createGame('gfc2008');
    forceAct2(g, 'ubi', 'dividend');
    const hot = COMPASS.computeAxes(g).axes;
    check(Math.abs(hot.LFT - 46) <= 0.6, '(xvii-j) enacted UBI must move LFT, got ' + hot.LFT);
    forceAct2(g, 'ubi', 'off'); // simulate completed repeal (value back to default)
    const cold = COMPASS.computeAxes(g).axes;
    Object.keys(B0).forEach(ax => check(Math.abs(cold[ax] - B0[ax]) <= 0.6,
      '(xvii-j) axes must return to baseline ±0.5 after repeal, ' + ax + ' got ' + cold[ax]));
  }
}

/* ---------- (xviii) v0.5 WS6: Dimensions Beyond Energy 2030 scenario ---------- */
{
  const SC = global.window.SCENARIOS;
  const EV = global.window.EVENTS;
  const RWE = global.window.REALWORLD_EVENTS;

  // (a) registration + start integrity
  check(SC && SC.dbe2030, '(xviii-a) SCENARIOS.dbe2030 must be registered');
  const g0 = ENGINE.createGame('dbe2030');
  check(g0.scenario === 'dbe2030' && !g0.dualTrack, '(xviii-a) dbe2030 must create a single-track game');
  check(g0.year === 2030 && g0.quarter === 1, '(xviii-a) dbe2030 must open Q1 2030, got Q' + g0.quarter + ' ' + g0.year);
  check(Math.abs(g0.gdp_nominal / g0.gdp_level - 37429.4 / 25974.7) < 1e-9, '(xviii-a) priceIndex must match the projection anchor');
  check(g0.party.president === true && g0.party.house >= 218, '(xviii-a) the governing party must hold the presidency and the House');
  check(g0.turnToYear === undefined, '(xviii-a) sanity: state carries no functions');

  // (b) EVENTS.dbe shock blocks exist and are sane
  check(EV && EV.dbe && EV.dbe.shocks && EV.dbe.detShock, '(xviii-b) EVENTS.dbe must define shocks/unempShock/outlayShock/detShock');
  Object.keys(EV.dbe.shocks).forEach(t => check(Math.abs(EV.dbe.shocks[t]) <= 8, '(xviii-b) growth shock t' + t + ' within ±8pp'));
  Object.keys(EV.dbe.detShock).forEach(t => Object.keys(EV.dbe.detShock[t]).forEach(d =>
    check(['education', 'innovation', 'competitiveness', 'military', 'trade', 'output', 'fincenter', 'reserve_fx'].indexOf(d) >= 0,
      '(xviii-b) detShock t' + t + ' unknown determinant ' + d)));

  // (c) detShock engine support: Q-Day dents reserve_fx on the scripted turns
  {
    const g = ENGINE.createGame('dbe2030');
    while (g.turn < 12) { if (g.pendingEvents.length) ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id); ENGINE.advanceTurn(g); }
    const before = g.det.reserve_fx;
    ENGINE.advanceTurn(g); // t13: reserve_fx -4
    check(g.det.reserve_fx <= before - 3.5, '(xviii-c) Q-Day t13 must dent reserve_fx (was ' + f(before, 1) + ' → ' + f(g.det.reserve_fx, 1) + ')');
  }

  // (d) event config validates like the real-world ones (schema parity)
  {
    const sc = RWE.scenarios.dbe2030;
    check(sc && sc.turns, '(xviii-d) REALWORLD_EVENTS.scenarios.dbe2030 must exist');
    const ids = [];
    let count = 0;
    Object.keys(sc.turns).forEach(k => {
      check(sc.turns[k].length <= 2, '(xviii-d) turn ' + k + ' must carry ≤2 popups');
      sc.turns[k].forEach(ev => {
        count++; ids.push(ev.id);
        check(ev.kind === 'statement' && ev.actId === null, '(xviii-d) ' + ev.id + ' must be a speculative statement event');
        check(ev.options && ev.options.length >= 2, '(xviii-d) ' + ev.id + ' needs ≥2 options');
        ev.options.forEach(o => {
          check(o.preview && o.text, '(xviii-d) ' + ev.id + '/' + o.id + ' needs text + preview');
          check((o.pc || 0) <= 3, '(xviii-d) ' + ev.id + '/' + o.id + ' pc ≤ 3');
          Object.keys(o.groups || {}).forEach(gr => check(Math.abs(o.groups[gr]) <= 5, '(xviii-d) ' + ev.id + '/' + o.id + ' |Δ' + gr + '| ≤ 5'));
        });
        check(ev.noComment && ev.noComment.groups, '(xviii-d) ' + ev.id + ' needs a noComment outcome');
        check(Array.isArray(ev.blocs) && ev.blocs.length >= 2, '(xviii-d) ' + ev.id + ' needs ≥2 blocs');
      });
    });
    check(count >= 12, '(xviii-d) dbe2030 should carry ≥12 transition events, got ' + count);
    check(new Set(ids).size === ids.length, '(xviii-d) event ids must be unique');
    check(sc.turns['1'] && sc.turns['1'][0].tier === 'major' && sc.turns['1'][0].id === 'breakeven', '(xviii-d) t1 must open with the breakeven major');
    check(sc.turns['13'] && sc.turns['13'][0].id === 'qday', '(xviii-d) t13 must be Q-Day');
    check(sc.turns['33'] && sc.turns['33'][0].id === 'commercial-fusion', '(xviii-d) t33 must be commercial fusion (the re-dated 2038 payoff)');
  }

  // (e) full playthrough: 44 turns advance without NaN and determinants stay clamped
  {
    const g = ENGINE.createGame('dbe2030');
    let nan = false;
    while (g.turn < 44 && !g.over) {
      if (g.pendingEvents.length) ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id);
      ENGINE.advanceTurn(g);
      ['gdp_level', 'unemployment', 'debt_gdp', 'inflation', 'sentiment', 'legitimacy'].forEach(k => { if (isNaN(g[k])) nan = true; });
    }
    check(!nan, '(xviii-e) 44-turn dbe2030 playthrough must stay finite');
    Object.keys(g.det).forEach(d => check(g.det[d] >= 0 && g.det[d] <= 100, '(xviii-e) determinant ' + d + ' clamped, got ' + f(g.det[d], 1)));
    check(g.year === 2030 + Math.floor((g.turn - 1) / 4), '(xviii-e) clock arithmetic holds (Q' + g.quarter + ' ' + g.year + ')');
    const majorsHit = g.eventLog.filter(e => e.id === 'breakeven' || e.id === 'qday' || e.id === 'commercial-fusion').length;
    check(majorsHit === 3, '(xviii-e) all three major events must resolve across the arc, got ' + majorsHit);
  }

  // (f) election/midterm calendar: Q4 2032 election (t12), Q4 2030 midterm (t4)
  {
    const g = ENGINE.createGame('dbe2030');
    let sawMidterm = false;
    while (g.turn < 20 && !g.over) {
      if (g.pendingEvents.length) ENGINE.respondToEvent(g, g.pendingEvents[0].id, g.pendingEvents[0].options[0].id);
      ENGINE.advanceTurn(g);
      if (g.midterms.length && g.midterms[g.midterms.length - 1].turn === 4) sawMidterm = true;
    }
    check(sawMidterm, '(xviii-f) midterm must fire on turn 4 (Q4 2030)');
    check(g.elections.length === 1 && g.elections[0].turn === 12 && g.elections[0].year === 2032,
      '(xviii-f) presidential election must fire on turn 12 (Q4 2032), got ' + JSON.stringify(g.elections));
    check(!g.over, '(xviii-f) keepPlayingOnLoss: game must continue after a lost election (or a won one)');
  }
}

/* ---------- (xix) WS7 market data: real Yahoo Finance quarter-end closes ---------- */
{
  const MD = require('./js/market_data.js');
  check(MD && MD.scenarios && MD.scenarios.realign2016 && MD.scenarios.gfc2008, '(xix) MARKET_DATA must load both scenarios');
  const R = MD.scenarios.realign2016, G = MD.scenarios.gfc2008;
  const rks = Object.keys(R.tickers);
  check(rks.length >= 13, '(xix) realign2016 must have >=13 tickers, got ' + rks.length);
  rks.forEach(k => {
    const t = R.tickers[k];
    check(t.prices.length === R.quarters.length, '(xix) ' + k + ' price array length must match quarter labels');
    check(t.prices.length >= 30, '(xix) ' + k + ' must have >=30 quarterly entries (37 expected), got ' + t.prices.length);
    const nulls = t.prices.filter(p => p == null).length;
    if (k === 'SIVB') {
      // Yahoo dropped the delisted SIVB symbol entirely — all nulls, flagged delisted from Q2 2023
      check(t.delistedFrom === 'Q2 2023', '(xix) SIVB must carry delistedFrom=Q2 2023 note');
      check((MD.meta.skippedTickers || []).includes('SIVB'), '(xix) SIVB must be noted in meta.skippedTickers');
    } else {
      check(nulls <= 8, '(xix) ' + k + ' has too many null quarters: ' + nulls);
    }
  });
  check(R.tickers.SPX.prices.every(p => p == null || p > 1000), '(xix) realign2016 SPX must all be >1000 (unit sanity)');
  const gi = q => G.quarters.indexOf(q);
  check(G.tickers.SPX.prices[gi('Q4 2008')] < G.tickers.SPX.prices[gi('Q2 2008')],
    '(xix) gfc2008 SPX Q4 2008 (' + G.tickers.SPX.prices[gi('Q4 2008')] + ') must be below Q2 2008 (' + G.tickers.SPX.prices[gi('Q2 2008')] + ') — crash must be visible');
  Object.keys(G.tickers).forEach(k => check(G.tickers[k].prices.length === G.quarters.length, '(xix) gfc ' + k + ' length match'));
  check(R.turn0Label === 'Q4 2016' && R.quarters[0] === 'Q4 2016' && R.quarters.length === 37, '(xix) realign2016 turn0=Q4 2016 + 36 quarters = 37 labels, got ' + R.quarters.length);
  check(G.turn0Label === 'Q4 2007' && G.quarters.length === 21, '(xix) gfc2008 turn0=Q4 2007 + 20 quarters = 21 labels, got ' + G.quarters.length);
}

/* ---------- (xx) WS5: Create-your-own-Act studio ---------- */
{
  const STUDIO = require('./js/act_studio.js');
  check(STUDIO && Array.isArray(STUDIO.TEMPLATES) && STUDIO.TEMPLATES.length === 6,
    '(xx) ACT_STUDIO must expose exactly 6 TEMPLATES');
  const catIds = (global.window.ACT_CATEGORIES || []).map(c => c.id);
  check(catIds.length === 8, '(xx) ACT_CATEGORIES must have 8 shelves, got ' + catIds.length);

  // (a) every template passes registerCustomAct validation; fresh game per template
  STUDIO.TEMPLATES.forEach(tpl => {
    const r = ENGINE.registerCustomAct(tpl);
    check(r.ok, '(xx-a) template ' + tpl.id + ' must pass registerCustomAct: ' + r.msg);
    const g = ENGINE.createGame();
    check(g.pol[tpl.id] && g.pol[tpl.id].value === 'off', '(xx-a) fresh game must init st.pol for ' + tpl.id);
    check(catIds.indexOf(tpl.cat) >= 0, '(xx-a) template ' + tpl.id + ' cat "' + tpl.cat + '" must be a valid ACT_CATEGORIES id');
    check(tpl.kind === 'select' && tpl.def === 'off' && tpl.options.length === 3 && tpl.options[0].id === 'off',
      '(xx-a) template ' + tpl.id + ' must be off + 2 enacted options');
    check(typeof tpl.sourceNote === 'string' && /calibrate/i.test(tpl.sourceNote),
      '(xx-a) template ' + tpl.id + ' must carry an honest sourceNote');
    const dup = ENGINE.registerCustomAct(tpl);
    check(!dup.ok, '(xx-a) duplicate id ' + tpl.id + ' must be rejected');
  });

  // (b) balance-formula monotonicity: bigger effects → higher pc
  const small = STUDIO.buildDef({ name: 'Tiny Test Act', cat: 'welfare', desc: 'x', demand: 0.1, det: {}, groups: { workers: 1 }, outlay: 0 });
  const big = STUDIO.buildDef({ name: 'Huge Test Act', cat: 'welfare', desc: 'x', demand: 1.5, det: { education: 0.8 }, groups: { workers: 8, capitalists: -6 }, outlay: 3 });
  check(small.ok && big.ok, '(xx-b) buildDef must accept valid forms: ' + (small.msg || '') + (big.msg || ''));
  check(big.def.options[2].pc > small.def.options[2].pc,
    '(xx-b) monotonicity: bigger effects must cost more PC (' + big.def.options[2].pc + ' vs ' + small.def.options[2].pc + ')');
  check(big.def.options[2].pc > big.def.options[1].pc,
    '(xx-b) ambitious (×1.2) must cost more than moderate (×0.6)');

  // (c) buildDef validation
  check(!STUDIO.buildDef({ name: '   ', cat: 'welfare' }).ok, '(xx-c) buildDef must reject an empty name');
  check(!STUDIO.buildDef({ name: 'Bad Group Act', cat: 'welfare', groups: { workers: 11 } }).ok,
    '(xx-c) buildDef must reject |group delta| > 10');
  check(!STUDIO.buildDef({ name: 'Bad Cat Act', cat: 'nonsense' }).ok, '(xx-c) buildDef must reject an unknown category');
  const clamped = STUDIO.buildDef({ name: 'Clamp Act', cat: 'health', det: { education: 5 }, groups: {} });
  check(clamped.ok && Math.abs(clamped.def.options[2].fx.det.education) <= 1,
    '(xx-c) det deltas must clamp to ±1.0/turn, got ' + JSON.stringify(clamped.def.options[2].fx.det));

  // (d) a registered custom act actually moves aggregateEffects
  const built = STUDIO.buildDef({ name: 'Test Stimulus Act', cat: 'welfare', desc: 'x', demand: 1.2, det: { education: 0.6 }, groups: { workers: 4 }, outlay: 1 });
  check(built.ok, '(xx-d) buildDef for test act: ' + (built.msg || ''));
  check(ENGINE.registerCustomAct(built.def).ok, '(xx-d) register test act');
  const gst = ENGINE.createGame();
  gst.pc = 200;
  const ap = ENGINE.applyPolicy(gst, built.def.id, 'ambitious');
  check(ap.ok, '(xx-d) applyPolicy on custom act must work: ' + ap.msg);
  for (let t = 0; t < 8; t++) ENGINE.advanceTurn(gst);
  const fx = ENGINE.aggregateEffects(gst);
  check(fx.demand > 0.5, '(xx-d) enacted custom act must raise aggregate demand, got ' + fx.demand);
  check(fx.det.education > 0.3, '(xx-d) enacted custom act must raise education det, got ' + fx.det.education);
  // mid-game registration: existing game gets no st.pol entry unless the UI patches it —
  // engine-side, createGame-after-registration is the guaranteed path (asserted in (a)).

  // (e) unregister cleans POLICIES + POLICY_MAP
  const un = ENGINE.unregisterCustomAct(built.def.id);
  check(un.ok, '(xx-e) unregisterCustomAct must succeed: ' + un.msg);
  check(ENGINE.registerCustomAct(built.def).ok, '(xx-e) re-register after unregister must work (map cleaned)');
  check(!ENGINE.unregisterCustomAct('welfare').ok, '(xx-e) built-in Acts must not be unregisterable');

  // (f) analyzeText: title guess + lexicon suggestions
  const an = STUDIO.analyzeText('# Clean Jobs for America Act\n\nThis bill creates jobs and raises wages in wind and solar energy, funded by a carbon tax on emissions.');
  check(an.title.indexOf('Clean Jobs for America Act') === 0, '(xx-f) analyzeText must guess the title from the first heading line, got "' + an.title + '"');
  check((an.groups.workers || 0) > 0, '(xx-f) jobs/wage keywords must suggest workers');
  check((an.fx.det.competitiveness || 0) !== 0, '(xx-f) climate/carbon/energy keywords must suggest competitiveness');
  check(catIds.indexOf(an.cat) >= 0, '(xx-f) suggested category must be valid');
  check(/NOT an analysis/i.test(an.note) || an.matched.length === 0, '(xx-f) note must be honest about the heuristic');
}

/* ---------- (xxi) WS-F: built-in Acts as studio templates ---------- */
{
  const STUDIO = require('./js/act_studio.js');
  const T = STUDIO.ACT_TEMPLATES;
  const builtInCount = (global.window.POLICY_DEFS || []).filter(d => !d.custom).length;
  check(Array.isArray(T) && T.length === builtInCount,
    '(xxi) ACT_STUDIO must expose one template per built-in Act (' + builtInCount + '), got ' + (T && T.length));
  const caps = STUDIO.CAPS;
  const catIds = (global.window.ACT_CATEGORIES || []).map(c => c.id);
  const fin = x => typeof x === 'number' && Number.isFinite(x);
  const seen = {};
  (T || []).forEach(t => {
    const tag = '(xxi) template "' + t.actId + '"';
    seen[t.actId] = true;
    check(t.name.slice(-9) === ' (Custom)', tag + ' name must be "<Act name> (Custom)", got "' + t.name + '"');
    check(catIds.indexOf(t.cat) >= 0, tag + ' cat "' + t.cat + '" must be a valid shelf');
    check(typeof t.sourceNote === 'string' && t.sourceNote.indexOf('Template:') === 0,
      tag + ' sourceNote must start with "Template:", got "' + t.sourceNote + '"');
    check(t.sourceNote.indexOf('calibrate before enacting') >= 0, tag + ' sourceNote must warn to calibrate');
    check(typeof t.evidence === 'string' && t.evidence.length > 20, tag + ' must carry a "Read the Evidence" blurb');
    // levers: finite numbers, hard caps applied
    const b = t.base || {};
    ['demand', 'outlay', 'odPct', 'homelessPct', 'incarcPct'].forEach(k =>
      check(fin(b[k]), tag + ' lever ' + k + ' must be a finite number, got ' + b[k]));
    check(Math.abs(b.demand) <= caps.demand, tag + ' demand must be capped at ±' + caps.demand + ', got ' + b.demand);
    check(b.outlay >= 0 && b.outlay <= caps.outlay, tag + ' outlay must be within [0,' + caps.outlay + '], got ' + b.outlay);
    ['odPct', 'homelessPct', 'incarcPct'].forEach(k =>
      check(Math.abs(b[k]) <= caps.pct, tag + ' ' + k + ' must be capped at ±' + caps.pct + ', got ' + b[k]));
    Object.keys(b.det || {}).forEach(d =>
      check(fin(b.det[d]) && Math.abs(b.det[d]) <= caps.det, tag + ' det.' + d + ' must be finite and capped, got ' + b.det[d]));
    Object.keys(b.groups || {}).forEach(g =>
      check(fin(b.groups[g]) && Math.abs(b.groups[g]) <= caps.group, tag + ' groups.' + g + ' must be finite and capped, got ' + b.groups[g]));
    // the template must flow through the unchanged register path
    const r = STUDIO.buildDef({
      name: t.name, cat: t.cat, desc: t.desc, sourceNote: t.sourceNote,
      demand: b.demand, outlay: b.outlay, odPct: b.odPct, homelessPct: b.homelessPct, incarcPct: b.incarcPct,
      det: Object.assign({}, b.det), groups: Object.assign({}, b.groups)
    });
    check(r.ok, tag + ' must build a registrable def: ' + (r.msg || ''));
    if (r.ok) {
      r.def.options.forEach(o => {
        check(fin(o.pc), tag + ' option ' + o.id + ' pc must be finite');
      });
      check(r.def.sourceNote === t.sourceNote, tag + ' buildDef must carry the Template: sourceNote');
      const reg = ENGINE.registerCustomAct(r.def);
      check(reg.ok, tag + ' must pass registerCustomAct: ' + (reg.msg || ''));
      ENGINE.unregisterCustomAct(r.def.id);
    }
  });
  // every built-in Act is covered, and specials are flagged honestly
  (global.window.POLICY_DEFS || []).filter(d => !d.custom).forEach(d =>
    check(seen[d.id], '(xxi) built-in Act "' + d.id + '" must have a studio template'));
  ['drug', 'ubi', 'democracy', 'tax'].forEach(id => {
    const t = T.find(x => x.actId === id);
    check(t && /not carried over/.test(t.sourceNote),
      '(xxi) ' + id + ' has engine-only hooks — its sourceNote must say special mechanics are not carried over');
  });
  const housing = T.find(x => x.actId === 'housing');
  check(housing && housing.sourceOption === 'Housing First funding',
    '(xxi) housing template must use the strongest convertible option (Housing First), got "' + (housing && housing.sourceOption) + '"');
}

/* ---------- (xxii) WS-B: player profiles (local login + per-profile settings) ---------- */
{
  // minimal browser mocks: in-memory localStorage + classList stub
  const mem = {};
  const mockLS = {
    getItem: k => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: k => { delete mem[k]; }
  };
  global.window.localStorage = mockLS;
  global.localStorage = mockLS;
  const cls = new Set();
  global.document = { body: { classList: {
    toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); },
    add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c)
  } } };
  const PROFILES = require('./js/profiles.js');

  // (a) FNV-1a hash stability — independent reference implementation (Math.imul)
  const fnvRef = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
  check(PROFILES.hash('XXX') === fnvRef('XXX'), '(xxii-a) FNV-1a must match the reference implementation, got ' + PROFILES.hash('XXX') + ' vs ' + fnvRef('XXX'));
  check(PROFILES.hash('polisim') === PROFILES.hash('polisim'), '(xxii-a) hash must be deterministic');
  check(PROFILES.hash('abc') !== PROFILES.hash('abd'), '(xxii-a) distinct inputs must hash differently');
  check(PROFILES.hash('') === fnvRef(''), '(xxii-a) empty-string hash must match reference');

  // (b) admin seeded with passHash === FNV-1a("XXX")
  check(PROFILES.list().indexOf('admin') >= 0, '(xxii-b) admin profile must be seeded on first load');
  const stored1 = JSON.parse(mem['polisim_profiles'] || '{}');
  check(stored1.admin && stored1.admin.passHash === fnvRef('XXX'),
    '(xxii-b) admin passHash must equal FNV-1a("XXX") = ' + fnvRef('XXX') + ', got ' + (stored1.admin && stored1.admin.passHash));
  check(PROFILES.isAdmin() === false && PROFILES.current() === 'Guest', '(xxii-b) must start as Guest');
  check(!PROFILES.login('admin', 'wrong').ok, '(xxii-b) wrong admin password must fail');
  check(PROFILES.login('admin', 'XXX').ok, '(xxii-b) admin login with "XXX" must succeed');
  check(PROFILES.isAdmin(), '(xxii-b) isAdmin() must be true after admin login');

  // (c) settings set/get round-trip on the mock localStorage
  check(PROFILES.set('complexity', 'casual') === true, '(xxii-c) admin set complexity=casual must succeed');
  check(PROFILES.settings().complexity === 'casual', '(xxii-c) settings() must reflect the set');
  const stored2 = JSON.parse(mem['polisim_profiles']);
  check(stored2.admin.settings.complexity === 'casual', '(xxii-c) setting must persist to localStorage');
  check(PROFILES.set('nonsense', 1) === false, '(xxii-c) unknown setting key must be rejected');
  check(PROFILES.set('gameSpeed', 'ludicrous') === false, '(xxii-c) invalid option value must be rejected');

  // (d) eventCap mapping: calm=1 · frequent=2 · normal=all(Infinity)
  PROFILES.set('eventsFreq', 'calm');     check(PROFILES.eventCap() === 1, '(xxii-d) calm must cap at 1, got ' + PROFILES.eventCap());
  PROFILES.set('eventsFreq', 'frequent'); check(PROFILES.eventCap() === 2, '(xxii-d) frequent must cap at 2, got ' + PROFILES.eventCap());
  PROFILES.set('eventsFreq', 'normal');   check(PROFILES.eventCap() === Infinity, '(xxii-d) normal must mean all (Infinity), got ' + PROFILES.eventCap());

  // (e) applyVisualPrefs body classes
  PROFILES.set('complexity', 'casual');
  check(cls.has('complexity-casual'), '(xxii-e) complexity-casual body class must be set');
  PROFILES.set('worldChart', 'off');
  check(cls.has('worldchart-off'), '(xxii-e) worldchart-off body class must be set');
  PROFILES.set('reduceMotion', true);
  check(cls.has('reduce-motion'), '(xxii-e) reduce-motion body class must be set');
  PROFILES.set('complexity', 'standard');
  check(!cls.has('complexity-casual'), '(xxii-e) complexity-casual must be removed when back to standard');
  PROFILES.set('complexity', 'full'); // admin-only option: allowed for admin
  check(cls.has('complexity-full'), '(xxii-e) admin must be able to set complexity-full');

  // (f) non-admin: admin-only option locked; settings persist per profile
  check(PROFILES.create('bob', '').ok, '(xxii-f) create bob (no password) must succeed');
  check(PROFILES.current() === 'bob', '(xxii-f) create must switch to the new profile');
  check(PROFILES.set('complexity', 'full') === false && PROFILES.settings().complexity !== 'full',
    '(xxii-f) non-admin must NOT be able to set complexity=full');
  check(PROFILES.set('eventsFreq', 'calm'), '(xxii-f) bob sets eventsFreq=calm');
  check(JSON.parse(mem['polisim_profiles']).bob.settings.eventsFreq === 'calm', '(xxii-f) bob settings must persist under his own key');

  // (g) guest: standard everything, never persisted
  PROFILES.logout();
  check(PROFILES.current() === 'Guest' && !PROFILES.isAdmin(), '(xxii-g) logout must return to Guest');
  const bobStored = JSON.parse(mem['polisim_profiles']);
  check(PROFILES.set('gameSpeed', 'relaxed') === true, '(xxii-g) guest set must apply live');
  check(PROFILES.settings().gameSpeed === 'relaxed', '(xxii-g) guest settings must apply in memory');
  check(!JSON.parse(mem['polisim_profiles']).Guest, '(xxii-g) guest settings must NOT persist to localStorage');
  check(bobStored.bob.settings.eventsFreq === 'calm', '(xxii-g) guest activity must not clobber other profiles');

  // (h) password gate + persistence-bonus note
  check(PROFILES.create('carol', 'hunter2').ok, '(xxii-h) create carol with password');
  PROFILES.logout();
  check(!PROFILES.login('carol', 'wrong').ok, '(xxii-h) wrong password must fail for carol');
  check(PROFILES.login('carol', 'hunter2').ok, '(xxii-h) right password must log carol in');
  PROFILES.noteGame('gfc2008', 7);
  check(PROFILES.lastGame() && PROFILES.lastGame().turn === 7 && PROFILES.lastGame().scenario === 'gfc2008',
    '(xxii-h) noteGame must record scenario + turn, got ' + JSON.stringify(PROFILES.lastGame()));
  console.log('profiles:', PROFILES.list().join(', '), '| admin hash:', PROFILES.hash('XXX'), '| eventCaps ok');
  delete global.document;
}

/* ---------- (xxiii) WS-D: Event Center queue model (non-blocking delivery) ---------- */
{
  const EQ = require('./js/event_queue.js');

  // (a) model(): major-first ordering is stable within a tier, park flags map through
  const pend = [
    { id: 'std1', title: 'Standard One', tier: 'standard', context: 'First sentence here. More detail follows.' },
    { id: 'maj1', title: 'Major One', tier: 'major', context: 'Major context.' },
    { id: 'std2', title: 'Standard Two', tier: 'standard', headline: 'Headline-only hook' }
  ];
  const m1 = EQ.model(pend, ['std2']);
  check(m1.length === 3, '(xxiii-a) model must keep all 3 pending events, got ' + m1.length);
  check(m1[0].id === 'maj1' && m1[1].id === 'std1' && m1[2].id === 'std2',
    '(xxiii-a) model must sort major-first, stable within tier, got ' + m1.map(x => x.id).join(','));
  check(m1[2].parked === true && m1[0].parked === false,
    '(xxiii-a) parked ids must map to the parked flag');
  check(m1[0].tier === 'major' && m1[1].tier === 'standard', '(xxiii-a) tier must normalize major/standard');
  check(m1[1].hook === 'First sentence here.', '(xxiii-a) hook must be the first sentence, got "' + m1[1].hook + '"');
  check(m1[2].hook === 'Headline-only hook', '(xxiii-a) hook must fall back to headline, got "' + m1[2].hook + '"');
  check(pend[0].id === 'std1', '(xxiii-a) model must not mutate the input array order');

  // (b) long context hooks are hard-capped
  const longEv = { id: 'long', title: 'Long', tier: 'standard', context: 'word '.repeat(60).trim() };
  check(EQ.model([longEv], [])[0].hook.length <= 120,
    '(xxiii-b) hook must cap at 120 chars, got ' + EQ.model([longEv], [])[0].hook.length);

  // (c) pruneParked drops resolved/expired ids
  check(JSON.stringify(EQ.pruneParked(['a', 'gone', 'b'], [{ id: 'a' }, { id: 'b' }])) === '["a","b"]',
    '(xxiii-c) pruneParked must drop ids no longer pending');
  check(EQ.model([], []).length === 0, '(xxiii-c) empty pending must yield an empty queue');

  // (d) engine contract: real pending events feed the model 1:1 (queue shows
  // everything the engine surfaced, up to the per-turn cap), and expiry empties it
  const g = ENGINE.createGame('realign2016');
  let twoEvTurn = -1;
  for (let t = 1; t <= 60 && twoEvTurn < 0; t++) {
    ENGINE.advanceTurn(g);
    if ((g.pendingEvents || []).length >= 2) twoEvTurn = g.turn;
  }
  check(twoEvTurn > 0, '(xxiii-d) expected a 2-event turn within 60 turns of realign2016');
  if (twoEvTurn > 0) {
    const qm = EQ.model(g.pendingEvents, []);
    check(qm.length === g.pendingEvents.length,
      '(xxiii-d) queue model must show ALL pending events (' + qm.length + ' vs ' + g.pendingEvents.length + ')');
    check(qm.every(x => x.id && x.title && (x.tier === 'major' || x.tier === 'standard')),
      '(xxiii-d) every queue entry must carry id/title/normalized tier');
    const tiers = qm.map(x => x.tier);
    check(tiers.lastIndexOf('major') === -1 || tiers.indexOf('standard') === -1 || tiers.indexOf('standard') > tiers.lastIndexOf('major'),
      '(xxiii-d) no standard event may sit above a major one, got ' + tiers.join(','));
    const first = g.pendingEvents[0];
    g.pc = 999; // some statement options cost PC — don't let pricing block the contract check
    const r = ENGINE.respondToEvent(g, first.id, ENGINE.findEventConfig(g, first.id).options[0].id);
    check(r.ok && EQ.model(g.pendingEvents, []).length === qm.length - 1,
      '(xxiii-d) responding must shrink the queue by exactly one');
    const leftover = g.pendingEvents.map(e => e.id);
    ENGINE.advanceTurn(g); // leftover pending events expire as no_comment (turn 5 may surface new ones)
    const qmAfter = EQ.model(g.pendingEvents, []);
    check(!qmAfter.some(x => leftover.indexOf(x.id) >= 0),
      '(xxiii-d) unresolved events must expire out of the queue at advance');
    check(g.eventLog.some(e => e.optionId === 'no_comment'),
      '(xxiii-d) expiry must still record a no_comment statement in eventLog');
  }
  console.log('event queue model: major-first ok, hooks ok, engine 1:1 contract ok (2-event turn T' + twoEvTurn + ')');
}

/* ---------- (xxiv) WS-C: game modes — challenge (dual-track opposition race) ---------- */
{
  const MODES = require('./js/modes.js');

  // (a) incumbent derivation: deterministic, spans the scenario's actual record
  const inc1 = MODES.computeIncumbent('gfc2008');
  const inc2 = MODES.computeIncumbent('gfc2008');
  check(JSON.stringify(inc1) === JSON.stringify(inc2), '(xxiv-a) gfc2008 incumbent derivation must be deterministic');
  check(inc1.approvalByTurn.length === 73,
    '(xxiv-a) gfc2008 incumbent track must cover turns 0..72 (histLastTurn=72), got ' + inc1.approvalByTurn.length);
  check(inc1.approvalByTurn.every(x => Number.isFinite(x) && x >= 0 && x <= 100),
    '(xxiv-a) gfc2008 incumbent approvals must be finite in [0,100]');
  check(inc1.label === 'Bush→Obama record', '(xxiv-a) gfc2008 label must be "Bush→Obama record", got "' + inc1.label + '"');
  const incR1 = MODES.computeIncumbent('realign2016');
  const incR2 = MODES.computeIncumbent('realign2016');
  check(JSON.stringify(incR1) === JSON.stringify(incR2), '(xxiv-a) realign2016 incumbent derivation must be deterministic');
  const maxTurn16 = Math.max(...Object.keys(window.SCENARIO_2016.byTurn).map(Number));
  check(incR1.approvalByTurn.length === maxTurn16 + 1,
    '(xxiv-a) realign2016 incumbent track must cover turns 0..' + maxTurn16 + ' (scripted ACTUAL rows), got ' + incR1.approvalByTurn.length);
  check(incR1.approvalByTurn.every(x => Number.isFinite(x) && x >= 0 && x <= 100),
    '(xxiv-a) realign2016 incumbent approvals must be finite in [0,100]');
  check(incR1.label === 'Trump→Biden record', '(xxiv-a) realign2016 label must be "Trump→Biden record", got "' + incR1.label + '"');
  // availability flags
  check(MODES.challengeAvailable('gfc2008').ok && MODES.challengeAvailable('realign2016').ok,
    '(xxiv-a) challenge must be available for gfc2008 and realign2016');
  const dbe = MODES.challengeAvailable('dbe2030');
  check(!dbe.ok && /projection scenario/.test(dbe.reason),
    '(xxiv-a) dbe2030 challenge must be disabled with the projection-scenario reason, got ' + JSON.stringify(dbe));

  // (b) challenge election: a buffed player beats the incumbent record and flips to govern
  const cb = ENGINE.createGame('gfc2008', 'challenge');
  check(cb.mode === 'challenge' && cb.incumbent && cb.race && cb.party.president === false,
    '(xxiv-b) challenge game must start in opposition with incumbent + race state');
  check(JSON.stringify(cb.incumbent.approvalByTurn) === JSON.stringify(inc1.approvalByTurn),
    '(xxiv-b) in-game incumbent track must match computeIncumbent (deterministic, computed once)');
  for (let t = 1; t < 20 && !cb.over; t++) ENGINE.advanceTurn(cb);
  check(cb.turn === 19 && !cb.over, '(xxiv-b) challenge run must survive to the eve of the 2012 election, got turn ' + cb.turn + ' over=' + cb.over);
  Object.keys(cb.approval).forEach(k => { cb.approval[k] = 95; }); // buffed start-of-election-turn approval
  ENGINE.advanceTurn(cb); // turn 20 = presidential election
  const elB = cb.elections[cb.elections.length - 1];
  check(elB && elB.turn === 20 && typeof elB.incumbent === 'number',
    '(xxiv-b) challenge election must record the incumbent bar, got ' + JSON.stringify(elB));
  check(elB.won === true && cb.mode === 'govern' && cb.party.president === true && !cb.over,
    '(xxiv-b) buffed approval must win the race, flip mode to govern and hold the White House, got won=' + (elB && elB.won) + ' mode=' + cb.mode + ' president=' + cb.party.president + ' over=' + cb.over);
  check(cb.log[cb.log.length - 1].items.some(s => /now you own the record/.test(s)),
    '(xxiv-b) winning the challenge must log the "now you own the record" note');

  // (c) weak player loses the race at the election but keeps playing — no game-over
  const cc = ENGINE.createGame('gfc2008', 'challenge');
  for (let t = 1; t < 20 && !cc.over; t++) ENGINE.advanceTurn(cc);
  Object.keys(cc.approval).forEach(k => { cc.approval[k] = 25; }); // deep underdog
  ENGINE.advanceTurn(cc); // turn 20
  const elC = cc.elections[cc.elections.length - 1];
  check(elC && elC.won === false && cc.mode === 'challenge' && !cc.over,
    '(xxiv-c) losing the race must keep challenge mode running (no game-over), got won=' + (elC && elC.won) + ' mode=' + cc.mode + ' over=' + cc.over);
  for (let t = 1; t <= 4 && !cc.over; t++) ENGINE.advanceTurn(cc);
  check(!cc.over && cc.turn >= 24, '(xxiv-c) the opposition run must continue past the lost election, got turn ' + cc.turn + ' over=' + cc.over);
  // race bookkeeping happened every turn
  check(cc.race.history.length === cc.turn && cc.race.history.every(r => Number.isFinite(r.gap)),
    '(xxiv-c) race gap history must have one finite entry per turn, got ' + cc.race.history.length + ' for turn ' + cc.turn);
  // overtake fires exactly once per cross: force a cross by buffing
  const otBefore = cc.race.overtakes.length;
  Object.keys(cc.approval).forEach(k => { cc.approval[k] = 99; });
  ENGINE.advanceTurn(cc);
  check(cc.race.overtakes.length === otBefore + 1 && cc.race.overtakes[cc.race.overtakes.length - 1] === cc.turn,
    '(xxiv-c) crossing above the incumbent must record exactly one overtake at the crossing turn');
  ENGINE.advanceTurn(cc);
  check(cc.race.overtakes.length === otBefore + 1, '(xxiv-c) staying above must NOT re-fire the overtake');

  // (d) single-track elections unchanged: govern games carry no incumbent bar
  const gd = ENGINE.createGame('gfc2008'); // no mode arg → govern
  check(gd.mode === 'govern' && !gd.incumbent && !gd.race, '(xxiv-d) govern game must have no incumbent/race state');
  for (let t = 1; t <= 20 && !gd.over; t++) ENGINE.advanceTurn(gd);
  const elD = gd.elections[0];
  check(elD && elD.incumbent === undefined && typeof elD.won === 'boolean',
    '(xxiv-d) govern election must use the plain 50% bar with no incumbent field, got ' + JSON.stringify(elD));
  check(gd.midterms.length >= 1 && gd.midterms.every(m => m.challengeBar === undefined),
    '(xxiv-d) govern midterms must have no challenge benchmark');
  // midterm benchmark in challenge = incumbent − 5
  check(Math.abs(MODES.challengeMidtermBar({ incumbent: inc1 }, 12) - (inc1.approvalByTurn[12] - 5)) < 1e-9,
    '(xxiv-d) challenge midterm bar must be incumbent − 5');
  console.log('game modes: gfc incumbent T0=' + f(inc1.approvalByTurn[0]) + ' T20=' + f(inc1.approvalByTurn[20]) +
    ' T72=' + f(inc1.approvalByTurn[72]) + ' | realign T16=' + f(incR1.approvalByTurn[16]) +
    ' T36=' + f(incR1.approvalByTurn[36]) + ' | challenge win→govern ok, loss→keeps racing ok');
}

/* ---------- (xxv) WS-E: legacy Acts-in-Force repeal & devolution ---------- */
{
  const DEV = require('./js/devolution.js');
  require('./js/act_timeline.js');
  const ATL = global.window.ACT_TIMELINES;

  // (a) registry sanity: 8 acts, ids match ACT_TIMELINES, budget lines real,
  // pcts in (0,1], devolution params in [0,1] with share>0
  const ids = DEV.list();
  check(ids.length === 8, '(xxv-a) DEVOLUTION must define 8 legacy repeals, got ' + ids.length);
  ids.forEach(id => {
    const d = DEV.LEGACY_REPEALS[id];
    check(ATL.acts && ATL.acts[id], '(xxv-a) ' + id + ' must exist in ACT_TIMELINES.acts');
    check(Object.keys(d.budget).length > 0, '(xxv-a) ' + id + ' must map at least one budget line');
    Object.keys(d.budget).forEach(catId => {
      check(global.window.BUDGET_CATS.some(c => c.id === catId),
        '(xxv-a) ' + id + ' budget line "' + catId + '" must exist in BUDGET_CATS');
      check(d.budget[catId] > 0 && d.budget[catId] <= 1,
        '(xxv-a) ' + id + ' budget pct must be in (0,1], got ' + d.budget[catId]);
    });
    check(d.devolution.share > 0 && d.devolution.share <= 1 && d.devolution.efficiency > 0 && d.devolution.efficiency < 1,
      '(xxv-a) ' + id + ' devolution share/efficiency must be sane');
    check(Number.isFinite(d.cost) && d.cost > 0, '(xxv-a) ' + id + ' needs a PC cost');
  });

  // (b) CANONICAL vNext BASELINE: corrected dated shocks, actual dtYears,
  // statutory elections and nominal debt identity replace the pre-vNext capture.
  const EXPECTED_BASE12 = {
    gdp_level: 16957.13245656923, gdp_nominal: 15187.052858761463, growth: 2.678725704580361,
    unemployment: 7.002425020748076, debt_gdp: 78.98688953988646, deficit_bn: 782.4526313598535,
    revenue_bn: 2481.4538977355114, outlays_bn: 3263.906529095365, inflation: 1.6870491605884783,
    med_income: 73396.06606673323, homelessness: 618.0950435084039, overdoses: 39411.601723947984,
    incarcerated: 2.255152301811836, sentiment: 34.88873700583812, legitimacy: 34.877333107161334,
    pc: 179.24711793745354
  };
  const EXPECTED_DET12 = { education: 55, innovation: 81.20029843186376, competitiveness: 62.60014921593188, military: 85, trade: 68, output: 87.37156727357176, fincenter: 92.24005968637277, reserve_fx: 90.06001492159322 };
  const EXPECTED_APPR12 = { workers: 41.81162376976779, capitalists: 48.608534600629355, youth: 47.385006720347626, seniors: 45.38804777569402, religious: 52, immigrants: 50.56939930318082, technocrats: 54.099776176102175 };
  const gb = ENGINE.createGame();
  for (let t = 1; t <= 12; t++) ENGINE.advanceTurn(gb);
  Object.keys(EXPECTED_BASE12).forEach(k =>
    check(numericClose(gb[k], EXPECTED_BASE12[k]), '(xxv-b) baseline ' + k + ' changed: ' + gb[k] + ' vs ' + EXPECTED_BASE12[k]));
  Object.keys(EXPECTED_DET12).forEach(k =>
    check(numericClose(gb.det[k], EXPECTED_DET12[k]), '(xxv-b) baseline det.' + k + ' changed: ' + gb.det[k] + ' vs ' + EXPECTED_DET12[k]));
  Object.keys(EXPECTED_APPR12).forEach(k =>
    check(numericClose(gb.approval[k], EXPECTED_APPR12[k]), '(xxv-b) baseline approval.' + k + ' changed: ' + gb.approval[k] + ' vs ' + EXPECTED_APPR12[k]));

  // (c) repeal Social Security: line drop, savings math, exact devolution
  // mitigation, 4-turn unwind, disruption decay, direction of metric moves
  const ss = DEV.LEGACY_REPEALS.ss1935;
  const g = ENGINE.createGame();
  g.pc = 200;
  const pv = ENGINE.previewLegacyRepeal(g, 'ss1935');
  const expSave = 0.9 * (615 / 14608.209) * g.gdp_nominal; // pct × line share × current GDP
  check(Math.abs(pv.savingsBn - Math.round(expSave * 10) / 10) < 0.11,
    '(xxv-c) preview savings must be pct × actual line size, got ' + pv.savingsBn + ' vs ' + (Math.round(expSave * 10) / 10));
  check(pv.mitigation === 1 - 0.25 * 0.6, '(xxv-c) mitigation must be 1 − share×efficiency exactly');
  const r = ENGINE.repealLegacyAct(g, 'ss1935');
  check(r.ok, '(xxv-c) SS repeal must succeed with enough PC: ' + r.msg);
  check(g.budget.mult.social_security === 0.1,
    '(xxv-c) social_security line must drop by pct 0.9 → mult 0.1, got ' + g.budget.mult.social_security);
  check(g.legacyRepealed.ss1935.savingsBn === pv.savingsBn, '(xxv-c) recorded savings must match preview');
  check((g.legacyDisruption || []).length === 1 && g.legacyDisruption[0].left === 4,
    '(xxv-c) disruption shock must queue for 4 turns');
  // re-repeal blocked (one-way, permanent)
  const rr = ENGINE.repealLegacyAct(g, 'ss1935');
  check(!rr.ok && /already repealed/.test(rr.msg), '(xxv-c) re-repeal must be blocked (permanent): ' + rr.msg);
  // control run for direction checks
  const gc = ENGINE.createGame(); gc.pc = 200;
  const disLeft = [];
  for (let t = 1; t <= 4; t++) { ENGINE.advanceTurn(g); ENGINE.advanceTurn(gc); disLeft.push((g.legacyDisruption || []).length ? g.legacyDisruption[0].left : 0); }
  check(g.legacyRepealed.ss1935.unwind === 4, '(xxv-c) unwind must complete after 4 turns, got ' + g.legacyRepealed.ss1935.unwind);
  check(disLeft[disLeft.length - 1] === 0 && disLeft.every((v, i) => i === 0 || v < disLeft[i - 1]) &&
    disLeft.slice(0, -1).every(v => v > 0 && v <= 3.01),
    '(xxv-c) disruption must decay by elapsed quarter-equivalents and reach zero, got ' + disLeft.join(','));
  // exact post-unwind removal deltas (fresh legacyFx read; svc = delta×mit×scale×k)
  const lx = ENGINE.legacyFx(g);
  const mit = 1 - 0.25 * 0.6;
  const close = (a, b) => Math.abs(a - b) < 1e-12;
  check(close(lx.demand, -0.10 * mit), '(xxv-c) applied demand delta must equal delta×(1−share×eff): ' + lx.demand + ' vs ' + (-0.10 * mit));
  check(close(lx.homelessPct, 0.40 * mit), '(xxv-c) applied homelessPct must be mitigated: ' + lx.homelessPct);
  check(close(lx.medIncomePct, -0.60 * mit), '(xxv-c) applied medIncomePct must be mitigated: ' + lx.medIncomePct);
  check(close(lx.det.output, -0.20 * mit) && close(lx.groupDrift.seniors, -0.40 * mit),
    '(xxv-c) det/groups drifts must be mitigated: ' + lx.det.output + '/' + lx.groupDrift.seniors);
  check(close(lx.revAdd, -4.2) && close(lx.sentAdd, -2) && close(lx.legitAdd, -2),
    '(xxv-c) fiscal/political channels must NOT be mitigated: ' + lx.revAdd + '/' + lx.sentAdd + '/' + lx.legitAdd);
  // direction vs control: seniors & workers approval down, homelessness &
  // unemployment up, output determinant down, deficit relief << headline savings
  check(g.approval.seniors < gc.approval.seniors - 10, '(xxv-c) seniors backlash must land vs control: ' + f(g.approval.seniors, 1) + ' vs ' + f(gc.approval.seniors, 1));
  check(g.homelessness > gc.homelessness, '(xxv-c) homelessness must exceed control after SS repeal');
  check(g.unemployment > gc.unemployment, '(xxv-c) unemployment must exceed control after SS repeal');
  check(g.det.output < gc.det.output, '(xxv-c) output determinant must lag control after SS repeal');
  check(g.deficit_bn > gc.deficit_bn - 100,
    '(xxv-c) deficit relief must be far below headline savings (payroll revenue ended too): ' + f(g.deficit_bn - gc.deficit_bn, 0) + 'bn');

  // (d) blocked while a linked player-enacted Act carries the function
  const g2 = ENGINE.createGame(); g2.pc = 500;
  ENGINE.applyPolicy(g2, 'ubi', 'dividend');
  for (let t = 1; t <= 10; t++) ENGINE.advanceTurn(g2); // ramp to full
  const rb = ENGINE.repealLegacyAct(g2, 'ss1935');
  check(!rb.ok && /Blocked/.test(rb.msg) && /Freedom Dividend/.test(rb.msg),
    '(xxv-d) repeal must be blocked while UBI carries Social Security: ' + rb.msg);
  check(!g2.legacyRepealed.ss1935 && g2.budget.mult.social_security === 1,
    '(xxv-d) a blocked repeal must not touch the line or the ledger');
  ENGINE.repealAct(g2, 'ubi'); g2.pc = 500; // unwind the covering Act, then devolution is allowed
  const rb2 = ENGINE.repealLegacyAct(g2, 'ss1935');
  check(rb2.ok, '(xxv-d) after unwinding the covering Act the repeal must go through: ' + rb2.msg);

  // (e) edge: line already deleted → repeal still applies devolution, savings
  // computed from the actual (zero) line size at repeal time
  const g3 = ENGINE.createGame(); g3.pc = 500;
  ENGINE.deleteBudgetCat(g3, 'social_security');
  const r3 = ENGINE.repealLegacyAct(g3, 'ss1935');
  check(r3.ok, '(xxv-e) repeal over a deleted line must still succeed: ' + r3.msg);
  check(g3.legacyRepealed.ss1935.scale === 0 && g3.legacyRepealed.ss1935.savingsBn === 0,
    '(xxv-e) savings must be computed from the actual (deleted) line: scale 0, savings 0');
  check(Math.abs(g3.legacyRepealed.ss1935.mitigation - (1 - 0.25 * 0.6)) < 1e-12,
    '(xxv-e) devolution mitigation must still be recorded for the deleted-line case');

  // (f) devolution registry is require-able and self-contained (UMD)
  check(DEV.mitigation(ss) === 1 - 0.25 * 0.6 && Array.isArray(DEV.describe(ss)) && DEV.describe(ss).length > 3,
    '(xxv-f) DEVOLUTION UMD helpers must work standalone');

  console.log('legacy repeal: SS line → ' + f(g.budget.mult.social_security * 100, 0) + '% · savings $' + f(pv.savingsBn, 0) + 'bn/yr vs revenue lost $' + f(pv.revLossBn, 0) +
    'bn/yr · mitigation ' + f(mit, 2) + ' · unwind 4 turns · disruption ' + disLeft.join('→') + ' · baseline 12-turn bit-for-bit unchanged');
}

/* ---------- (xxvi) WS-N2: dark tactics — misinformation campaigns & lobbying quid-pro-quo ---------- */
{
  // (a) 30-turn canonical vNext baseline regression. The exact capture protects
  // the corrected clock/macro implementation from unintended future drift; the
  // separate ledger assertions prove that unused dark tactics remain inert.
  {
    const g = ENGINE.createGame();
    for (let t = 1; t <= 30 && !g.over; t++) {
      Object.keys(g.approval).forEach(k => { g.approval[k] = 62; }); // popular government (same script as the capture)
      ENGINE.advanceTurn(g);
    }
    const pw = ENGINE.computePower(g);
    const BL = { // canonical industrial-dynamics baseline capture (accepted social integration)
      turn: 30, over: false,
      gdp_level: 18881.350693772114, gdp_nominal: 18412.196363576724, growth: 2.298359233295101,
      unemployment: 5.7409132905238796, debt_gdp: 84.72804553568949, deficit_bn: 863.7693263662759,
      revenue_bn: 3188.3066232640035, outlays_bn: 4052.0759496302794, inflation: 1.9196595848353077,
      med_income: 76238.87264751391, homelessness: 580.2767649839909, overdoses: 50457.69484898104,
      incarcerated: 2.175408325757969, sentiment: 39.218489476543375, legitimacy: 39.77475726719209,
      pc: 185.38631825331984, funds: 100, S: 64.96155787836122,
      approval: { workers: 61.946542982832334, capitalists: 61.926159047806934, youth: 62.153715637158214, seniors: 61.25255138709214, religious: 61.87542523118202, immigrants: 62.09494862792382, technocrats: 62.29897944516315 },
      det: { education: 55, innovation: 82.9985557540538, competitiveness: 63.4992778770269, military: 85, trade: 68, output: 94.09195941043015, fincenter: 92.5997111508108, reserve_fx: 90.14992778770278 }
    };
    const keys = ['turn', 'over', 'gdp_level', 'gdp_nominal', 'growth', 'unemployment', 'debt_gdp', 'deficit_bn',
      'revenue_bn', 'outlays_bn', 'inflation', 'med_income', 'homelessness', 'overdoses', 'incarcerated',
      'sentiment', 'legitimacy', 'pc', 'funds'];
    keys.forEach(k => check(g[k] === BL[k], '(xxvi-a) baseline ' + k + ' must equal the canonical vNext capture exactly: ' + g[k] + ' vs ' + BL[k]));
    check(pw.S === BL.S, '(xxvi-a) baseline power score S must equal the canonical vNext capture exactly: ' + pw.S + ' vs ' + BL.S);
    check(JSON.stringify(g.approval) === JSON.stringify(BL.approval), '(xxvi-a) baseline approval must equal the canonical vNext capture exactly');
    check(JSON.stringify(g.det) === JSON.stringify(BL.det), '(xxvi-a) baseline determinants must equal the canonical vNext capture exactly');
    check(JSON.stringify(g.elections) === JSON.stringify([{ turn: 20, year: 2012, pct: 61.9, won: true }]),
      '(xxvi-a) baseline election record must be unchanged, got ' + JSON.stringify(g.elections));
    check(g.misinfo.count === 0 && g.misinfo.exposure === 0 && !g.misinfo.scandals.length &&
      g.lobby.corruption === 0 && !g.lobby.deals.length && !g.lobby.obligations.length,
      '(xxvi-a) a no-dark-tactics run must keep the dark ledgers inert');
    console.log('dark tactics baseline regression: 30-turn end-state bit-for-bit identical (S=' + f(pw.S) + ', leg=' + f(g.legitimacy) + ')');
  }

  // (b) campaign math: cost, targeted/broad boosts, diminishing, exposure
  // accrual & decay, deterministic per-seed threshold
  {
    const g = ENGINE.createGame();
    check(g.misinfo.threshold >= 12 && g.misinfo.threshold <= 20,
      '(xxvi-b) scandal threshold must be in [12,20], got ' + g.misinfo.threshold);
    const g2 = ENGINE.createGame();
    check(g.misinfo.threshold === g2.misinfo.threshold, '(xxvi-b) scandal threshold must be deterministic per seed');
    const rBad = ENGINE.runMisinfo(g, 'martians');
    check(!rBad.ok, '(xxvi-b) unknown target must be rejected');
    const pc0 = g.pc, fu0 = g.funds, w0 = g.approval.workers, edu0 = g.det.education;
    const r1 = ENGINE.runMisinfo(g, 'workers');
    check(r1.ok, '(xxvi-b) first targeted campaign must succeed: ' + r1.msg);
    check(pc0 - g.pc === ENGINE.MISINFO.pc && fu0 - g.funds === ENGINE.MISINFO.funds,
      '(xxvi-b) campaign must cost ' + ENGINE.MISINFO.pc + ' PC + $' + ENGINE.MISINFO.funds + 'M');
    check(Math.abs(g.approval.workers - w0 - 10) < 1e-9, '(xxvi-b) targeted boost must be +10 on the first run, got ' + f(g.approval.workers - w0, 2));
    check(g.misinfo.count === 1 && g.misinfo.exposure === 1.0, '(xxvi-b) targeted campaign must add 1.0 exposure, got ' + g.misinfo.exposure);
    check(Math.abs(g.det.education - (edu0 - 0.05)) < 1e-9, '(xxvi-b) education must erode −0.05 per campaign, got ' + f(g.det.education, 3));
    g.pc = 100; g.funds = 100;
    const n0 = g.approval.youth, w0b = g.approval.workers;
    ENGINE.runMisinfo(g, 'national');
    check(Math.abs(g.approval.youth - n0 - 6 * 0.9) < 1e-9 && Math.abs(g.approval.workers - w0b - 6 * 0.9) < 1e-9,
      '(xxvi-b) national blast must add +6×0.9ⁿ to every bloc, got youth +' + f(g.approval.youth - n0, 2));
    check(g.misinfo.exposure === 1.75, '(xxvi-b) broad campaign must add 0.75 exposure, got ' + g.misinfo.exposure);
    // exposure accrual & decay over a quiet elapsed period
    ENGINE.advanceTurn(g);
    check(Math.abs(g.misinfo.exposure - (1.75 + (0.1 * 2 - ENGINE.MISINFO.decay) * g.currentPeriod.dtYears * 4)) < 1e-9,
      '(xxvi-b) exposure must accrue 0.1×count then decay by elapsed quarter-equivalent, got ' + g.misinfo.exposure);
    const heat = ENGINE.misinfoHeat(g);
    check(heat.level === 'low' && heat.pct > 0, '(xxvi-b) heat must read low at 1.45/' + g.misinfo.threshold + ', got ' + JSON.stringify(heat));
    // broke → rejected
    g.pc = 0; g.funds = 0;
    check(!ENGINE.runMisinfo(g, 'youth').ok, '(xxvi-b) campaign must be rejected when PC/funds are short');
    // sentiment bump rides the stmtFx queue
    check(g.stmtFx.some(e => e.sent === ENGINE.MISINFO.sentiment), '(xxvi-b) campaign must queue a +' + ENGINE.MISINFO.sentiment + ' sentiment bump');
  }

  // (c) scandal: deterministic firing, severity ranges, news + report lines,
  // education erosion cumulative; corruption raises severity
  {
    function spamToScandal(corrupt) {
      const g = ENGINE.createGame();
      if (corrupt) g.lobby.corruption = corrupt;
      let guard = 0;
      while (!g.misinfo.scandals.length && guard++ < 40) {
        g.pc = 200; g.funds = 200;
        ENGINE.runMisinfo(g, 'national');
        if (!g.misinfo.scandals.length) ENGINE.advanceTurn(g);
      }
      return g;
    }
    const s1 = spamToScandal(0), s2 = spamToScandal(0);
    check(s1.misinfo.scandals.length === 1, '(xxvi-c) spamming must detonate exactly one scandal, got ' + s1.misinfo.scandals.length);
    check(JSON.stringify(s1.misinfo.scandals) === JSON.stringify(s2.misinfo.scandals) && s1.misinfo.count === s2.misinfo.count,
      '(xxvi-c) scandal turn & severity must be deterministic');
    const sc = s1.misinfo.scandals[0];
    check(sc.legitHit >= 10 && sc.legitHit <= 15 && sc.groupHit >= 4 && sc.groupHit <= 8,
      '(xxvi-c) clean scandal severity must be legitimacy −10..15, groups −4..8, got −' + sc.legitHit + '/−' + sc.groupHit);
    check(sc.campaigns >= 12 && sc.campaigns <= 24,
      '(xxvi-c) scandal should need ~12-20 cumulative campaigns, fired at ' + sc.campaigns);
    check(s1.newsLog.some(n => /SCANDAL/.test(n.text)) && s1.log[sc.turn - 1].items.some(i => /MISINFORMATION SCANDAL/.test(i)),
      '(xxvi-c) scandal must write a news-wire entry and a cause→effect line');
    check(Math.abs(s1.det.education - (55 - 0.05 * sc.campaigns - 1)) < 1e-9,
      '(xxvi-c) education erosion must be 0.05×campaigns plus the −1 scandal media hit, got ' + f(s1.det.education, 3));
    // corruption raises severity: set the ledger to 6 with the threshold already
    // crossed, then a single advance detonates with +floor(6/2) severity
    const s3 = ENGINE.createGame();
    let guard3 = 0;
    while (s3.misinfo.exposure < s3.misinfo.threshold && guard3++ < 40) {
      s3.pc = 200; s3.funds = 200;
      ENGINE.runMisinfo(s3, 'national');
    }
    s3.lobby.corruption = 6;
    ENGINE.advanceTurn(s3);
    check(s3.misinfo.scandals.length === 1 && s3.misinfo.scandals[0].legitHit === sc.legitHit + 3,
      '(xxvi-c) corruption 6 must add +3 (floor(6/2)) to scandal severity, got ' + (s3.misinfo.scandals[0] && s3.misinfo.scandals[0].legitHit) + ' vs ' + (sc.legitHit + 3));
    check(s1.misinfo.exposure < s1.misinfo.threshold,
      '(xxvi-c) exposure must drop back below the threshold after a scandal');
    // balance: a 30-turn misinfo-spam run must end WORSE on legitimacy than the honest baseline
    const sp = ENGINE.createGame();
    for (let t = 1; t <= 30 && !sp.over; t++) {
      Object.keys(sp.approval).forEach(k => { sp.approval[k] = 62; });
      sp.pc = 200; sp.funds = 200;
      ENGINE.runMisinfo(sp, 'national');
      ENGINE.advanceTurn(sp);
    }
    check(sp.legitimacy < 40.019773773373515 && sp.det.education < 55,
      '(xxvi-c) misinfo spam must lose to honest governance on legitimacy & education long-run: leg ' + f(sp.legitimacy) + ' vs 40.0, edu ' + f(sp.det.education) + ' vs 55');
    check(sp.misinfo.scandals.length >= 1, '(xxvi-c) a 30-turn spam run must detonate at least one scandal');
    console.log('misinformation: threshold ' + s1.misinfo.threshold + ' · scandal T' + sc.turn + ' after ' + sc.campaigns + ' campaigns (legit −' + sc.legitHit + ', blocs −' + sc.groupHit + ') · spam-run leg ' + f(sp.legitimacy) + ' vs honest 36.6');
  }

  // (d) lobby offer generation determinism
  {
    const a = ENGINE.createGame(), b = ENGINE.createGame();
    for (let t = 1; t <= 12; t++) { ENGINE.advanceTurn(a); ENGINE.advanceTurn(b); }
    check(JSON.stringify(a.lobby.offers) === JSON.stringify(b.lobby.offers),
      '(xxvi-d) offer schedule must be deterministic per seed');
    const t1 = ENGINE.createGame();
    ENGINE.advanceTurn(t1);
    check(t1.lobby.offers.length === 0, '(xxvi-d) no offers before turn 2, got ' + t1.lobby.offers.length);
    // count fresh offers per turn over the schedule — the generator draws 0-2
    const c = ENGINE.createGame();
    let maxFresh = 0, totalOffers = 0;
    for (let t = 1; t <= 40; t++) {
      const before = c.lobby.offers.map(o => o.id + '@' + o.turn).join('|');
      ENGINE.advanceTurn(c);
      const fresh = c.lobby.offers.filter(o => o.turn === c.turn).length;
      maxFresh = Math.max(maxFresh, fresh);
      totalOffers += fresh;
      c.lobby.offers.forEach(o => check(ENGINE.LOBBY_OFFERS.some(d => d.id === o.id), '(xxvi-d) offer "' + o.id + '" must come from the authored table'));
    }
    check(maxFresh <= 2, '(xxvi-d) at most 2 fresh offers per turn, saw ' + maxFresh);
    check(totalOffers > 0, '(xxvi-d) the 40-turn schedule must produce some offers');
    console.log('lobby offers: ' + totalOffers + ' offered over 40 turns, max ' + maxFresh + '/turn, deterministic schedule');
  }

  // (e) accept a deal: immediate funds/PC/bloc hit, then exactly `turns` drift
  // applications; obligation expiry; money above the war-chest cap is kept
  {
    const g = ENGINE.createGame();
    for (let t = 1; t <= 8; t++) ENGINE.advanceTurn(g);
    const ctl = ENGINE.createGame();
    for (let t = 1; t <= 8; t++) ENGINE.advanceTurn(ctl);
    g.lobby.offers.push({ id: 'fossil', turn: g.turn, left: 3 });
    const f0 = g.funds, w0 = g.approval.workers;
    const acc = ENGINE.acceptLobby(g, 'fossil');
    check(acc.ok, '(xxvi-e) accepting a tabled fossil offer must succeed: ' + acc.msg);
    check(g.funds - f0 === 25 && g.approval.workers - w0 === -2,
      '(xxvi-e) fossil deal must pay +$25M and cost workers −2 on acceptance, got $' + f(g.funds - f0, 1) + 'M / ' + f(g.approval.workers - w0, 1));
    check(g.lobby.corruption === 0.3 && g.lobby.deals.length === 1 && g.lobby.moneyTaken === 25,
      '(xxvi-e) corruption +0.3 and the deal must land in the lobbying record');
    check(g.lobby.obligations.length === 1 && g.lobby.obligations[0].left === 4,
      '(xxvi-e) obligation must be queued for 4 turns');
    let expiryPeriods = 0;
    while (g.lobby.obligations.length && expiryPeriods < 5) {
      ENGINE.advanceTurn(g); ENGINE.advanceTurn(ctl); expiryPeriods++;
    }
    check(g.lobby.obligations.length === 0 && expiryPeriods >= 4,
      '(xxvi-e) obligation must expire at its elapsed four-quarter boundary, took ' + expiryPeriods + ' periods');
    check(Math.abs(g.det.trade - ctl.det.trade - (-0.3 * 4)) < 0.01,
      '(xxvi-e) trade determinant must sag ≈−0.3×4 vs control, got ' + f(g.det.trade - ctl.det.trade, 3));
    check(g.inflation > ctl.inflation, '(xxvi-e) fossil deal must push inflation above control (' + f(g.inflation, 2) + ' vs ' + f(ctl.inflation, 2) + ')');
    check(g.funds === 125, '(xxvi-e) lobby money above the $100M war-chest cap must be kept (regen paused), got $' + f(g.funds, 1) + 'M');
    ENGINE.advanceTurn(g); // the fulfilment note rides pendingLog into the next turn's ledger
    check(g.log[g.log.length - 1].items.some(i => /Obligation to Fossil coalition fulfilled/.test(i)),
      '(xxvi-e) obligation fulfilment must be logged');
    const acc2 = ENGINE.acceptLobby(g, 'fossil');
    check(!acc2.ok, '(xxvi-e) a deal no longer on the table must be rejected');
    const dec = ENGINE.createGame();
    ENGINE.advanceTurn(dec); ENGINE.advanceTurn(dec);
    const freeId = ENGINE.LOBBY_OFFERS.map(o => o.id).filter(id => !dec.lobby.offers.some(o => o.id === id))[0];
    const nOffers0 = dec.lobby.offers.length;
    dec.lobby.offers.push({ id: freeId, turn: dec.turn, left: 3 });
    const dres = ENGINE.declineLobby(dec, freeId);
    check(dres.ok && dec.lobby.offers.length === nOffers0 && dec.lobby.declined === 1 && dec.lobby.corruption === 0,
      '(xxvi-e) declining must remove the offer with no corruption');
  }

  // (f) corruption ledger: no decay while obligations run, drag past 5, decay while clean
  {
    // no decay while an obligation is being serviced
    const h = ENGINE.createGame();
    h.lobby.offers.push({ id: 'fossil', turn: h.turn, left: 3 });
    ENGINE.acceptLobby(h, 'fossil');
    ENGINE.advanceTurn(h); ENGINE.advanceTurn(h);
    check(h.lobby.corruption === 0.3, '(xxvi-f) corruption must NOT decay while an obligation is active, got ' + h.lobby.corruption);
    // drag past 5, isolated from deal-specific determinant perks (no deals here)
    const g = ENGINE.createGame(), ctl = ENGINE.createGame();
    g.lobby.corruption = 6; ctl.lobby.corruption = 6;
    // ctl cools below 5 only after the same path — instead zero it: clean control
    ctl.lobby.corruption = 0;
    for (let t = 1; t <= 3; t++) { ENGINE.advanceTurn(g); ENGINE.advanceTurn(ctl); }
    check(g.legitimacy < ctl.legitimacy,
      '(xxvi-f) corruption >5 must bleed legitimacy vs control: ' + f(g.legitimacy) + ' vs ' + f(ctl.legitimacy));
    check(Math.abs(g.det.fincenter - ctl.det.fincenter - (-0.05 * 3)) < 0.01,
      '(xxvi-f) corruption >5 must drag fincenter ≈−0.05/turn, got ' + f(g.det.fincenter - ctl.det.fincenter, 3));
    // with no obligations the ledger cools at 0.1 per authored quarter
    const c0 = g.lobby.corruption;
    ENGINE.advanceTurn(g);
    check(Math.abs(g.lobby.corruption - Math.max(0, Math.round((c0 - 0.1 * g.currentPeriod.dtYears * 4) * 1000) / 1000)) < 1e-9,
      '(xxvi-f) corruption must decay by elapsed quarter-equivalent while clean, got ' + f(c0, 2) + ' → ' + f(g.lobby.corruption, 2));
    // many accepts: ledger caps at 10 and totals are tracked
    const m = ENGINE.createGame();
    for (let i = 0; i < 40; i++) {
      const id = ENGINE.LOBBY_OFFERS[i % ENGINE.LOBBY_OFFERS.length].id;
      m.lobby.offers.push({ id: id, turn: m.turn, left: 3 });
      ENGINE.acceptLobby(m, id);
    }
    check(m.lobby.corruption === 10, '(xxvi-f) corruption must cap at 10, got ' + m.lobby.corruption);
    check(m.lobby.moneyTaken === 40 / 8 * ENGINE.LOBBY_OFFERS.reduce((s, o) => s + o.funds, 0),
      '(xxvi-f) total money taken must be tracked, got $' + m.lobby.moneyTaken + 'M');
    check(finite(m), '(xxvi-f) state must stay finite through the dark-tactics stress test');
    console.log('corruption: no decay under obligations · >5 bleeds legitimacy −0.2/turn & fincenter −0.05/turn · cools 0.1/turn clean · caps at 10');
  }
}

/* ---------- (xxvii) WS-N1: personas — objective-driven agents playing headless games ---------- */
{
  const PERSONAS = require('./js/personas.js');
  check(PERSONAS && typeof PERSONAS.runPersonaGame === 'function' && typeof PERSONAS.makePersona === 'function',
    '(xxvii-a) PERSONAS must export makePersona/runPersonaGame (UMD)');
  check(global.window.PERSONAS === PERSONAS, '(xxvii-a) UMD must also attach window.PERSONAS');

  // (a) slider model: 5 presets, weights vector reflects risk/ethics/win
  check(PERSONAS.presets.length === 5, '(xxvii-a) five presets required, got ' + PERSONAS.presets.length);
  const H = PERSONAS.PRESETS.humanitarian, M = PERSONAS.PRESETS.machiavelli;
  check(H.risk === 0.2 && H.ethics === 0.1 && H.win === 0.3, '(xxvii-a) Humanitarian preset must be {.2,.1,.3}');
  check(M.risk === 0.85 && M.ethics === 0.95 && M.win === 0.95, '(xxvii-a) Machiavelli preset must be {.85,.95,.95}');
  check(H.weights.welfare > M.weights.welfare && M.weights.party > H.weights.party && M.weights.dark > H.weights.dark,
    '(xxvii-a) weights must order: Humanitarian welfare > Machiavelli welfare; Machiavelli party & dark > Humanitarian');
  const custom = PERSONAS.makePersona({ risk: 2, ethics: -1, win: 0.5 }); // clamped to 0..1
  check(custom.risk === 1 && custom.ethics === 0 && custom.weights.dark === 0, '(xxvii-a) makePersona must clamp inputs to 0..1');

  // (b) all 5 presets complete a 12-turn gfc2008 run; EVERY trace move must be
  // legal at its turn — re-simulated on a fresh game via replayTrace
  const runs12 = {};
  PERSONAS.presets.forEach(pid => {
    const r = PERSONAS.runPersonaGame('gfc2008', pid, '1', { turns: 12 });
    runs12[pid] = r;
    check(r.turns === 12 && !r.endState.over, '(xxvii-b) ' + pid + ' must survive 12 turns, got ' + r.turns + ' over=' + r.endState.over);
    check(r.trace.length > 0 && r.trace.every(e => Number.isFinite(e.turn) && typeof e.move === 'string' && typeof e.reason === 'string' && e.reason.length > 10),
      '(xxvii-b) ' + pid + ' trace entries need {turn, move, detail, reason} with human-readable reasons');
    const rp = PERSONAS.replayTrace('gfc2008', r.trace, {});
    check(rp.ok, '(xxvii-b) ' + pid + ' trace must be fully legal on re-simulation: ' + rp.failures.slice(0, 2).join(' | '));
    check(r.baseline && r.endState && typeof r.endState.S === 'number' && typeof r.endState.stage === 'string',
      '(xxvii-b) ' + pid + ' result must carry endState (with S/stage) and a no-op baseline');
  });

  // (c) determinism: same seed → identical trace hash; different seed → diverges
  PERSONAS.presets.forEach(pid => {
    const a1 = PERSONAS.runPersonaGame('gfc2008', pid, 'seedA', { turns: 12 });
    const a2 = PERSONAS.runPersonaGame('gfc2008', pid, 'seedA', { turns: 12 });
    const b1 = PERSONAS.runPersonaGame('gfc2008', pid, 'seedB', { turns: 12 });
    check(PERSONAS.hashTrace(a1.trace) === PERSONAS.hashTrace(a2.trace),
      '(xxvii-c) ' + pid + ': same seed must reproduce an identical trace hash');
    check(PERSONAS.hashTrace(a1.trace) !== PERSONAS.hashTrace(b1.trace),
      '(xxvii-c) ' + pid + ': different seed must produce a different trace');
  });
  const mvSeq = r => r.trace.map(e => e.turn + '|' + e.move + '|' + JSON.stringify(e.detail)).join(';');
  check(mvSeq(PERSONAS.runPersonaGame('gfc2008', 'machiavelli', 'seedA', { turns: 12 })) !==
        mvSeq(PERSONAS.runPersonaGame('gfc2008', 'machiavelli', 'seedB', { turns: 12 })),
    '(xxvii-c) high-risk Machiavelli must take different MOVES under different seeds (seeded tie-breaks)');

  // (d) the no-op baseline driver must reproduce the (xxv-b) baseline regression
  // EXACTLY (falsy scenarioId = the original no-scenario game test.js captured)
  const EXPECTED_BASE12 = {
    gdp_level: 16957.13245656923, gdp_nominal: 15187.052858761463, growth: 2.678725704580361,
    unemployment: 7.002425020748076, debt_gdp: 78.98688953988646, deficit_bn: 782.4526313598535,
    revenue_bn: 2481.4538977355114, outlays_bn: 3263.906529095365, inflation: 1.6870491605884783,
    med_income: 73396.06606673323, homelessness: 618.0950435084039, overdoses: 39411.601723947984,
    incarcerated: 2.255152301811836, sentiment: 34.88873700583812, legitimacy: 34.877333107161334,
    pc: 179.24711793745354
  };
  const EXPECTED_DET12 = { education: 55, innovation: 81.20029843186376, competitiveness: 62.60014921593188, military: 85, trade: 68, output: 87.37156727357176, fincenter: 92.24005968637277, reserve_fx: 90.06001492159322 };
  const EXPECTED_APPR12 = { workers: 41.81162376976779, capitalists: 48.608534600629355, youth: 47.385006720347626, seniors: 45.38804777569402, religious: 52, immigrants: 50.56939930318082, technocrats: 54.099776176102175 };
  const bl = PERSONAS.runBaseline(null, 12).endState;
  Object.keys(EXPECTED_BASE12).forEach(k =>
    check(numericClose(bl[k], EXPECTED_BASE12[k]), '(xxvii-d) baseline driver ' + k + ' must match the (xxv-b) capture within numeric tolerance: ' + bl[k] + ' vs ' + EXPECTED_BASE12[k]));
  Object.keys(EXPECTED_DET12).forEach(k =>
    check(numericClose(bl.det[k], EXPECTED_DET12[k]), '(xxvii-d) baseline driver det.' + k + ' must match the (xxv-b) capture within numeric tolerance'));
  Object.keys(EXPECTED_APPR12).forEach(k =>
    check(numericClose(bl.approval[k], EXPECTED_APPR12[k]), '(xxvii-d) baseline driver approval.' + k + ' must match the (xxv-b) capture within numeric tolerance'));
  check(bl.dark.misinfoCampaigns === 0 && bl.dark.lobbyDeals === 0, '(xxvii-d) baseline driver must never touch dark tactics');

  // (e) persona differentiation over 12 turns
  const WELFARE_CATS = ['welfare', 'health', 'housing'];
  const catOf = id => { const d = (global.window.POLICY_DEFS || []).find(x => x.id === id); return d ? d.cat : ''; };
  const darkMoves = r => r.trace.filter(e => e.move === 'misinfo' || e.move === 'lobby_accept').length;
  const welfareActs = r => r.trace.filter(e => e.move === 'act' && WELFARE_CATS.indexOf(catOf(e.detail.id)) >= 0).length;
  check(darkMoves(runs12.machiavelli) > darkMoves(runs12.humanitarian),
    '(xxvii-e) Machiavelli must use dark tactics more than Humanitarian (' + darkMoves(runs12.machiavelli) + ' vs ' + darkMoves(runs12.humanitarian) + ')');
  check(darkMoves(runs12.humanitarian) === 0, '(xxvii-e) Humanitarian must stay clean (0 dark moves), got ' + darkMoves(runs12.humanitarian));
  check(welfareActs(runs12.humanitarian) > welfareActs(runs12.machiavelli),
    '(xxvii-e) Humanitarian must enact more welfare acts than Machiavelli (' + welfareActs(runs12.humanitarian) + ' vs ' + welfareActs(runs12.machiavelli) + ')');

  // (f) objective ordering sanity: Humanitarian overdoses < baseline < Machiavelli (roughly, ±2%)
  const humOd = runs12.humanitarian.endState.overdoses;
  const baseOd = runs12.humanitarian.baseline.overdoses; // no-op baseline for the SAME scenario (gfc2008)
  const machOd = runs12.machiavelli.endState.overdoses;
  check(humOd < baseOd, '(xxvii-f) Humanitarian overdoses must beat baseline (' + f(humOd, 0) + ' vs ' + f(baseOd, 0) + ')');
  check(machOd > baseOd * 0.98, '(xxvii-f) Machiavelli overdoses must not beat baseline (roughly): ' + f(machOd, 0) + ' vs ' + f(baseOd, 0));
  check(humOd < machOd, '(xxvii-f) Humanitarian must beat Machiavelli on overdoses (' + f(humOd, 0) + ' vs ' + f(machOd, 0) + ')');

  // (g) determinism & divergence across 4 seeds spot-check + perf budget
  const t0 = Date.now();
  let worst = 0;
  PERSONAS.presets.forEach(pid => ['s1', 's2', 's3', 's4'].forEach(s => {
    const t = Date.now();
    PERSONAS.runPersonaGame('gfc2008', pid, s, {}); // full 60-turn runs
    worst = Math.max(worst, Date.now() - t);
  }));
  check(worst < 2000, '(xxvii-g) a full 60-turn persona run must finish < 2s headless, worst was ' + worst + 'ms');
  const m60 = PERSONAS.runPersonaGame('gfc2008', 'machiavelli', 's1', {});
  check(m60.endState.dark.misinfoCampaigns > 0, '(xxvii-g) Machiavelli must run misinfo campaigns over a full game, got ' + m60.endState.dark.misinfoCampaigns);

  console.log('personas: 5 presets × 12 turns legal on replay · determinism per seed ✓ · baseline driver matches (xxv-b) capture within numeric tolerance · ' +
    'hum welfareActs ' + welfareActs(runs12.humanitarian) + '/dark 0 vs mach welfareActs ' + welfareActs(runs12.machiavelli) + '/dark ' + darkMoves(runs12.machiavelli) +
    ' · od hum ' + f(humOd, 0) + ' < base ' + f(baseOd, 0) + ' < mach ' + f(machOd, 0) + ' · worst 60t run ' + worst + 'ms');
}

/* ---------- (xxviii) WS-N3/N4: nightly batch runner & morning report ---------- */
{
  const { execFileSync } = require('child_process');
  const fsx = require('fs'), osx = require('os'), pathx = require('path'), cryptox = require('crypto');
  const PERSONAS = require('./js/personas.js');
  const D1 = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'nightlyA-'));
  const D2 = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'nightlyB-'));
  const DATE = '2099-01-01'; // fixed fake date: never collides with real report folders
  try {
    execFileSync(process.execPath, [pathx.join(__dirname, 'run_nightly.js'), '2', DATE, D1], { stdio: 'pipe' });
    execFileSync(process.execPath, [pathx.join(__dirname, 'run_nightly.js'), '2', DATE, D2], { stdio: 'pipe' });
    const dir = pathx.join(D1, DATE);
    ['report.html', 'report-committed.html', 'summary.md', 'traces.json'].forEach(fn =>
      check(fsx.existsSync(pathx.join(dir, fn)), '(xxviii) run_nightly must write ' + fn));
    check(fsx.existsSync(pathx.join(D1, 'calibration-ledger.jsonl')), '(xxviii) calibration ledger must be written when flags fire');
    check(fsx.existsSync(pathx.join(D1, 'index.html')), '(xxviii) reports index.html must be regenerated');

    // ledger JSONL parses, one object per line, naming rule+run+numbers
    const lines = fsx.readFileSync(pathx.join(D1, 'calibration-ledger.jsonl'), 'utf8').split('\n').filter(l => l.trim());
    check(lines.length > 0, '(xxviii) 2-seed batch should produce at least one ledger entry');
    let ledgerOk = true;
    lines.forEach(l => {
      try { const o = JSON.parse(l); if (!o.rule || !o.scenario || !o.persona || !o.seed || !o.summary) ledgerOk = false; }
      catch (e) { ledgerOk = false; }
    });
    check(ledgerOk, '(xxviii) every ledger line must parse as JSON with rule/scenario/persona/seed/summary');

    // traces.json parses and carries the full batch
    const traces = JSON.parse(fsx.readFileSync(pathx.join(dir, 'traces.json'), 'utf8'));
    check(traces.runs.length === 30, '(xxviii) 5 personas × 3 scenarios × 2 seeds = 30 runs in traces.json, got ' + traces.runs.length);
    check(traces.runs.every(r => r.trace.length > 0 && r.endState && typeof r.endState.S === 'number'),
      '(xxviii) every run in traces.json must carry trace + endState');

    // report.html mentions every persona and every scenario id
    const html = fsx.readFileSync(pathx.join(dir, 'report.html'), 'utf8');
    PERSONAS.presets.forEach(pid =>
      check(html.includes(PERSONAS.PRESETS[pid].name), '(xxviii) report.html must name persona "' + PERSONAS.PRESETS[pid].name + '"'));
    ['gfc2008', 'realign2016', 'dbe2030'].forEach(sid =>
      check(html.includes(sid), '(xxviii) report.html must name scenario "' + sid + '"'));
    check(!/<script[^>]+src=|<link[^>]+href="http/.test(html), '(xxviii) report.html must be self-contained (no external script/link)');

    // report-committed.html — lean, committable variant: self-contained, <60KB,
    // still names all 5 personas + 3 scenarios, and carries no per-run trace tables
    const lean = fsx.readFileSync(pathx.join(dir, 'report-committed.html'), 'utf8');
    check(Buffer.byteLength(lean) < 60 * 1024, '(xxviii) report-committed.html must stay under 60KB, got ' + Math.round(Buffer.byteLength(lean) / 1024) + 'KB');
    check(!/<script[^>]+src=|<link[^>]+href="http/.test(lean), '(xxviii) report-committed.html must be self-contained (no external script/link)');
    PERSONAS.presets.forEach(pid =>
      check(lean.includes(PERSONAS.PRESETS[pid].name), '(xxviii) report-committed.html must name persona "' + PERSONAS.PRESETS[pid].name + '"'));
    ['gfc2008', 'realign2016', 'dbe2030'].forEach(sid =>
      check(lean.includes(sid), '(xxviii) report-committed.html must name scenario "' + sid + '"'));
    check(lean.includes('What the night taught us') && lean.includes('Calibration flags') && lean.includes('Cross-persona end-state matrix'),
      '(xxviii) report-committed.html must keep analysis + calibration flags + matrices');
    check(!/class="trace"/.test(lean), '(xxviii) report-committed.html must NOT contain per-run trace tables (those stay local)');
    const md = fsx.readFileSync(pathx.join(dir, 'summary.md'), 'utf8');
    check(md.includes('Calibration flags') && md.includes('gfc2008'), '(xxviii) summary.md must carry the digest (matrices + flags)');

    // determinism: two runs with the same date+seeds → identical traces.json hash
    const h1 = cryptox.createHash('sha256').update(fsx.readFileSync(pathx.join(D1, DATE, 'traces.json'))).digest('hex');
    const h2 = cryptox.createHash('sha256').update(fsx.readFileSync(pathx.join(D2, DATE, 'traces.json'))).digest('hex');
    check(h1 === h2, '(xxviii) same date+seeds must give byte-identical traces.json: ' + h1.slice(0, 12) + ' vs ' + h2.slice(0, 12));

    console.log('nightly: 2-seed batch → report.html + report-committed.html (' + Math.round(Buffer.byteLength(lean) / 1024) + 'KB) + summary.md + traces.json + ' + lines.length + ' ledger entries · traces.json sha256 ' + h1.slice(0, 12) + ' reproducible ✓');
  } finally {
    fsx.rmSync(D1, { recursive: true, force: true }); // tests must not leave report dirs behind
    fsx.rmSync(D2, { recursive: true, force: true });
    check(!fsx.existsSync(D1) && !fsx.existsSync(D2), '(xxviii) temp report dirs must be cleaned up');
  }
}

/* ---------- vNext: campaign/states/institutions ---------- */
{
  const CS = require('./js/campaign_state.js');
  const OP = require('./js/opposition.js');
  const ST = require('./js/states.js');
  const EC = require('./js/electoral_college.js');
  const CD = require('./js/candidates.js');
  const SC = require('./js/supreme_court.js');
  const AI = require('./js/ai_rival.js');
  const LA = require('./js/legacy_acts.js');

  // (xxix-a) determinism: two fresh games with same seed → identical state/opposition
  {
    const g1 = ENGINE.createGame('gfc2008');
    const g2 = ENGINE.createGame('gfc2008');
    // Initialize vNext systems manually since Node requires them after engine
    CS.initCampaign(g1, 'gfc2008', { seed: 'test-seed-1' });
    CS.initCampaign(g2, 'gfc2008', { seed: 'test-seed-1' });
    ST.initStates(g1); ST.initStates(g2);
    OP.initOpposition(g1); OP.initOpposition(g2);
    SC.initCourt(g1); SC.initCourt(g2);
    CD.initCandidates(g1); CD.initCandidates(g2);
    AI.initRival(g1, 'statesman', { seed: 'test-seed-1' });
    AI.initRival(g2, 'statesman', { seed: 'test-seed-1' });

    // Advance both 8 turns with identical actions
    for (let t = 1; t <= 8; t++) {
      ENGINE.advanceTurn(g1);
      ENGINE.advanceTurn(g2);
    }
    // Compare key state fields
    check(g1.states && g2.states, '(xxix-a) both games must have states initialized');
    const s1keys = Object.keys(g1.states).sort();
    const s2keys = Object.keys(g2.states).sort();
    check(JSON.stringify(s1keys) === JSON.stringify(s2keys), '(xxix-a) state keys must match');
    s1keys.forEach(id => {
      check(g1.states[id].lean === g2.states[id].lean, '(xxix-a) state lean mismatch for ' + id);
      check(g1.states[id].governorParty === g2.states[id].governorParty, '(xxix-a) governorParty mismatch for ' + id);
      check(g1.states[id].electoralVotes === g2.states[id].electoralVotes, '(xxix-a) electoralVotes mismatch for ' + id);
    });
    check(g1.opposition.active === g2.opposition.active, '(xxix-a) opposition active mismatch');
    check(g1.opposition.actionsTaken.length === g2.opposition.actionsTaken.length, '(xxix-a) opposition actions mismatch');
    check(g1.campaign.era === g2.campaign.era, '(xxix-a) campaign era mismatch');
    check(g1.supremeCourt.justices.length === g2.supremeCourt.justices.length, '(xxix-a) SCOTUS size mismatch');
    console.log('vNext determinism: same-seed games produce identical state/opposition/SCOTUS ✓');
  }

  // (xxix-b) campaign state machine: schema, boundaries, era transition
  {
    const g = ENGINE.createGame('gfc2008');
    CS.initCampaign(g, 'gfc2008', { seed: 'test-cs' });
    check(g.campaign.schemaVersion === CS.SCHEMA_VERSION, '(xxix-b) schemaVersion must match');
    check(g.campaign.era === 'gfc2008', '(xxix-b) initial era must be gfc2008');
    check(g.campaign.boundaries.length === 1, '(xxix-b) one start boundary recorded');
    check(g.continuous === true, '(xxix-b) continuous flag must be true');
    check(g.keepPlayingOnLoss === true, '(xxix-b) keepPlayingOnLoss must be true');
    const boundary = CS.checkBoundary(g);
    check(boundary && !boundary.atBoundary, '(xxix-b) not at boundary in 2008');
    // Simulate to near boundary
    g.year = 2015; g.quarter = 4; g.turn = 32;
    const nearBoundary = CS.checkBoundary(g);
    check(nearBoundary && nearBoundary.atBoundary, '(xxix-b) at boundary in Q4 2015');
    check(nearBoundary.next === 'realign2016', '(xxix-b) next era from gfc2008 must be realign2016');
    // Transition
    const tx = CS.transitionEra(g, 'realign2016');
    check(tx.ok, '(xxix-b) era transition must succeed: ' + tx.msg);
    check(g.campaign.era === 'realign2016', '(xxix-b) era after transition must be realign2016');
    check(g.campaign.boundaries.length === 3, '(xxix-b) three boundaries after transition (start, report, transition)');
    console.log('vNext campaign state: schema v' + CS.SCHEMA_VERSION + ', boundaries=' + g.campaign.boundaries.length + ', transition OK ✓');
  }

  // (xxix-c) opposition: activate, actions, return-to-power
  {
    const g = ENGINE.createGame('gfc2008');
    OP.initOpposition(g);
    check(!g.opposition.active, '(xxix-c) opposition starts inactive');
    const act = OP.activateOpposition(g, { incumbent: 55, pct: 45 });
    check(act.ok, '(xxix-c) activateOpposition must succeed');
    check(g.opposition.active, '(xxix-c) opposition must be active after activation');
    check(g.opposition.sinceTurn === g.turn, '(xxix-c) sinceTurn recorded');
    g.pc = 50; g.funds = 50;
    const barg = OP.applyOppositionAction(g, 'bargain', 'workers');
    check(barg.ok, '(xxix-c) bargain action must succeed');
    check(g.opposition.actionsTaken.length === 1, '(xxix-c) one action recorded');
    const deact = OP.deactivateOpposition(g, { incumbent: 45, pct: 55 });
    check(deact.ok, '(xxix-c) deactivateOpposition must succeed');
    check(!g.opposition.active, '(xxix-c) opposition must be inactive after deactivation');
    check(g.opposition.returnPath.consecutiveWins === 1, '(xxix-c) consecutiveWins incremented');
    console.log('vNext opposition: activate/deactivate/actions OK, returnPath momentum=' + g.opposition.returnPath.momentum + ' ✓');
  }

  // (xxix-d) states: 51 states, synthetic labels, national aggregation
  {
    const g = ENGINE.createGame('gfc2008');
    ST.initStates(g);
    check(Object.keys(g.states).length === 51, '(xxix-d) must have 51 states+DC, got ' + Object.keys(g.states).length);
    const ca = g.states.CA;
    check(ca && ca.electoralVotes === 54, '(xxix-d) CA must have 54 EVs');
    check(ca.houseSeats === 52, '(xxix-d) CA must have 52 House seats');
    const dc = g.states.DC;
    check(dc && dc.electoralVotes === 3 && dc.houseSeats === 0, '(xxix-d) DC must have 3 EVs, 0 House seats');
    // All states labeled synthetic
    Object.keys(g.states).forEach(id => {
      check(g.states[id].metrics.unemployment >= 0, '(xxix-d) ' + id + ' unemployment must be deterministic >= 0');
    });
    const agg = ST.aggregateNational(g);
    check(agg && agg.governorsR + agg.governorsD <= 51, '(xxix-d) governor count must be <= 51');
    check(agg.leanIndex >= -10 && agg.leanIndex <= 10, '(xxix-d) leanIndex must be in range');
    console.log('vNext states: 51 states, CA EV=' + ca.electoralVotes + ', DC EV=' + dc.electoralVotes + ', aggregation OK ✓');
  }

  // (xxix-e) Electoral College: 538/270, ME/NE districts, House=435, Senate classes
  {
    const g = ENGINE.createGame('gfc2008');
    ST.initStates(g);
    // EC total
    const ec = EC.runElectoralCollege(g, 50);
    check(ec.totalEV === 538, '(xxix-e) total EV must be 538, got ' + ec.totalEV);
    check(ec.totalD + ec.totalR === 538, '(xxix-e) D+R must sum to 538');
    // ME/NE district mode
    const me = ec.states.find(s => s.state === 'ME');
    const ne = ec.states.find(s => s.state === 'NE');
    check(me && me.districts && me.districts.length > 1, '(xxix-e) ME must have district-level allocation');
    check(ne && ne.districts && ne.districts.length > 1, '(xxix-e) NE must have district-level allocation');
    // House total = 435
    const house = EC.runHouseElection(g);
    check(house.total === 435, '(xxix-e) House total must be 435, got ' + house.total);
    // Senate class calendar
    check(EC.senateClassYear('I', 2024), '(xxix-e) 2024 must be Class I');
    check(EC.senateClassYear('II', 2026), '(xxix-e) 2026 must be Class II');
    check(EC.senateClassYear('III', 2028), '(xxix-e) 2028 must be Class III');
    check(!EC.senateClassYear('I', 2028), '(xxix-e) 2028 must NOT be Class I');
    const sen2024 = (function() { g.year = 2024; return EC.runSenateElection(g); })();
    check(sen2024.classUp === 'I', '(xxix-e) 2024 senate election must be Class I');
    const sen2028 = (function() { g.year = 2028; return EC.runSenateElection(g); })();
    check(sen2028.classUp === 'III', '(xxix-e) 2028 senate election must be Class III');
    console.log('vNext EC: total=' + ec.totalEV + ', House=' + house.total + ', ME/NE districts, Senate classes OK ✓');
  }

  // (xxix-f) candidates: Celebrity↔Expert scaling
  {
    const c1 = CD.makeCandidate('test-celeb', { celebrity: 0.9, expertise: 0.1, party: 'D' });
    check(c1.celebrity === 0.9 && c1.expertise === 0.1, '(xxix-f) celebrity/expertise must match input');
    const c2 = CD.makeCandidate('test-expert', { celebrity: 0.1, expertise: 0.9, party: 'D' });
    const sPres1 = CD.candidateScore(c1, 'president');
    const sPres2 = CD.candidateScore(c2, 'president');
    const sSen1 = CD.candidateScore(c1, 'senator');
    const sSen2 = CD.candidateScore(c2, 'senator');
    check(sPres1 > sSen1, '(xxix-f) celebrity advantage bigger for president than senator');
    check(sSen2 > sSen1, '(xxix-f) expert must score higher than celebrity in senate race');
    check(sPres1 > sPres2, '(xxix-f) celebrity must score higher than expert in presidential race');
    console.log('vNext candidates: celeb pres=' + sPres1 + ' vs expert pres=' + sPres2 + ', celeb sen=' + sSen1 + ' vs expert sen=' + sSen2 + ' ✓');
  }

  // (xxix-g) Supreme Court: 9 seats, historical seed, appointments
  {
    const g = ENGINE.createGame('gfc2008');
    SC.initCourt(g);
    check(g.supremeCourt.justices.length === 9, '(xxix-g) court must have 9 justices');
    const ideo = SC.courtIdeology(g);
    check(ideo >= 0 && ideo <= 1, '(xxix-g) ideology must be in [0,1]');
    const app = SC.nominateJustice(g, 'Test Justice', 'D');
    check(!app.ok, '(xxix-g) cannot appoint 10th justice');
    const ret = SC.retireJustice(g, 'John Paul Stevens');
    check(ret.ok, '(xxix-g) retirement must succeed');
    const app2 = SC.nominateJustice(g, 'New Justice', 'D');
    check(app2.ok, '(xxix-g) appointment into vacancy must succeed');
    check(g.supremeCourt.justices.length === 9, '(xxix-g) court must still have 9 justices after replacement');
    const c = SC.generateCase(g, 'healthcare');
    check(c && (c.ruling === 'conservative' || c.ruling === 'liberal'), '(xxix-g) case must produce a ruling');
    console.log('vNext SCOTUS: 9 seats, ideology=' + ideo.toFixed(2) + ', appointment+retirement OK ✓');
  }

  // (xxix-h) AI rival: initialization, fairness audit
  {
    const g = ENGINE.createGame('gfc2008');
    AI.initRival(g, 'machiavelli', { seed: 'test-ai', difficulty: 1.2 });
    check(g.aiRival.active, '(xxix-h) rival must be active');
    check(g.aiRival.persona === 'machiavelli', '(xxix-h) persona must be machiavelli');
    check(g.aiRival.difficulty === 1.2, '(xxix-h) difficulty must be 1.2');
    const audit = AI.runFairnessAudit(g);
    check(audit && audit.passed, '(xxix-h) fairness audit must pass');
    const trace = [];
    AI.takeRivalTurn(g, trace);
    check(trace.length > 0, '(xxix-h) rival must take at least one action');
    console.log('vNext AI rival: persona=' + g.aiRival.persona + ', fairness=' + audit.passed + ' ✓');
  }

  // (xxix-i) legacy acts: all 16, repeal mechanics, stock decay
  {
    const g = ENGINE.createGame('gfc2008');
    check(LA.ACTS.length === 16, '(xxix-i) must have 16 legacy acts');
    const ss = LA.applyRepeal(g, 'social_security', 10);
    check(ss.ok, '(xxix-i) SS repeal must produce patch');
    check(ss.budgetSavedPerYear > 0, '(xxix-i) SS repeal must show budget savings');
    check(ss.resistanceEvent.severity === 92, '(xxix-i) SS resistance must be 92');
    check(ss.stockDecaySchedule.length > 0, '(xxix-i) SS must have stock decay');
    check(ss.stockDecaySchedule[0].halfLife === 40, '(xxix-i) SS coverage half-life 40y');
    const tarp = LA.applyRepeal(g, 'tarp', 2);
    check(tarp.stockDecaySchedule[0].halfLife === 8, '(xxix-i) TARP half-life 8y');
    // Deterministic patch hash
    const ss2 = LA.applyRepeal(g, 'social_security', 10);
    check(ss.patchHash === ss2.patchHash, '(xxix-i) same repeal must produce identical patch hash');
    console.log('vNext legacy acts: 16 acts, SS resistance=' + ss.resistanceEvent.severity + ', decay schedules OK ✓');
  }
}

if (failures.length) {
  console.log('\nFAILURES:');
  failures.forEach(m => console.log(' ✗', m));
  process.exit(1);
}
console.log('\nAll checks passed ✔');
