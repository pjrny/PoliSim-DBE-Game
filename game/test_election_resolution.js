/* PoliSim-DBE — authoritative presidential election regression suite. */
'use strict';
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
require('./js/candidates.js');
require('./js/electoral_college.js');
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
global.window.HISTORY = require('./data/history.json');
require('./js/modes.js');
const E = require('./js/engine.js');
const EC = global.window.ELECTORAL_COLLEGE;
const C = global.window.CANDIDATES;
const OP = global.window.OPPOSITION;

let assertions = 0;
const failures = [];
function check(condition, message) {
  assertions++;
  if (!condition) failures.push(message);
}
function setApproval(st, value) { E.GROUP_IDS.forEach(function (g) { st.approval[g] = value; }); }
function setLeans(st, value) { Object.keys(st.states).forEach(function (id) { st.states[id].lean = value; }); }
function advanceToElection(st, approval, lean) {
  const target = st.scenario === 'realign2016' ? 16 : 20;
  while (st.turn < target && !st.over) {
    if (st.turn === target - 1) { setApproval(st, approval); setLeans(st, lean); }
    E.advanceTurn(st);
  }
  return st.elections[st.elections.length - 1];
}

console.log('=== EC authority: approval above 50 but EC loss ===');
{
  const g = E.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  const result = advanceToElection(g, 90, -100);
  check(result && result.pct > 50, 'Controlled approval is above 50');
  check(result && result.ecWon === false && result.won === false, 'EC loss overrides approval above 50');
  check(result && result.winner === 'R' && result.electoralCollege.playerEV === 0, 'Republican EC winner is recorded');
  check(g.opposition.active && !g.party.president && !g.over, 'Loss transfers presidency to opposition without ending campaign');
}

console.log('=== EC authority: approval below 50 but EC win ===');
{
  const g = E.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  const result = advanceToElection(g, 10, 100);
  check(result && result.pct < 50, 'Controlled approval is below 50');
  check(result && result.ecWon === true && result.won === true, 'EC win overrides approval below 50');
  check(result && result.winner === 'D' && result.electoralCollege.playerEV === 538, 'Democratic EC sweep is recorded');
  check(g.party.president && !g.opposition.active, 'EC winner holds presidency');
}

console.log('=== Republican player mapping ===');
{
  const g = E.createGame('gfc2008', 'govern', { cadence: 'quarterly', playerParty: 'R' });
  const result = advanceToElection(g, 90, -100);
  check(g.playerParty === 'R', 'R player party survives setup');
  check(result && result.winner === 'R' && result.won, 'R-player wins when R wins EC');
  check(g.party.president && !g.opposition.active, 'R-player victory is not mapped backwards');
}

console.log('=== New-party three-way ballot and candidate purity ===');
{
  const g = E.createGame('realign2016', 'govern', { cadence: 'quarterly' });
  g.year = 2020;
  setLeans(g, 0);
  const before = JSON.stringify(g.candidates);
  const preview = C.getRaceCandidates(g, 'president', 2020);
  check(preview && preview.D && preview.R && preview.N, 'N race has separately seeded D/R/N nominees');
  check(JSON.stringify(g.candidates) === before, 'N preview is pure');
  const sweep = EC.runElectoralCollege(g, 90, { persist: true });
  check(sweep.totalEV === 538 && sweep.totalN === 538 && sweep.winner === 'N', 'N can win a three-way EC race');
  check(sweep.candidateN === preview.N.id, 'Live N candidate persists deterministically');
  const pool = g.candidates.pool.length;
  C.prepareRaceCandidates(g, 'president', 2020);
  check(g.candidates.pool.length === pool, 'N live persistence is idempotent');
  const low = EC.runElectoralCollege(g, 0);
  check(low.totalN === 0 && low.winner !== 'N', 'Low-support N campaign does not inherit D votes');
}

console.log('=== 269–269 contingent election and House deadlock ===');
{
  const savedCandidates = global.window.CANDIDATES;
  global.window.CANDIDATES = null;
  const g = E.createGame('gfc2008');
  g.playerParty = 'D';
  g.year = 2012;
  g.sentiment = 50;
  const ids = Object.keys(g.states).sort();
  let subset = null;
  function findSubset(index, remaining, chosen) {
    if (remaining === 0) { subset = chosen.slice(); return true; }
    if (index >= ids.length || remaining < 0) return false;
    const id = ids[index], ev = g.states[id].electoralVotes;
    chosen.push(id);
    if (findSubset(index + 1, remaining - ev, chosen)) return true;
    chosen.pop();
    return findSubset(index + 1, remaining, chosen);
  }
  check(findSubset(0, 269, []), 'A 269-EV state subset exists');
  (subset || []).forEach(function (id) { g.states[id].lean = 100; });
  ids.forEach(function (id) { if ((subset || []).indexOf(id) < 0) g.states[id].lean = -100; });
  g.houseDelegations = {};
  let index = 0;
  ids.forEach(function (id) {
    if (id === 'DC') return;
    g.houseDelegations[id] = index++ < 26 ? { D: 1, R: 0, N: 0 } : { D: 0, R: 1, N: 0 };
  });
  const contingent = EC.runElectoralCollege(g, 50);
  check(contingent.totalD === 269 && contingent.totalR === 269, 'Fixture produces exact 269–269 tie');
  check(contingent.resolution === 'house_state_delegations' && contingent.winner === 'D', '26 House delegations elect D');
  check(contingent.contingentElection.votes.D === 26 && contingent.contingentElection.votes.R === 24, 'Contingent vote tally is 26–24');
  ids.forEach(function (id) {
    if (id === 'DC') return;
    g.houseDelegations[id] = { D: 1, R: 0, N: 0 };
  });
  let split = 0;
  ids.forEach(function (id) {
    if (id === 'DC') return;
    g.houseDelegations[id] = split++ < 25 ? { D: 1, R: 0, N: 0 } : { D: 0, R: 1, N: 0 };
  });
  const deadlock = EC.runElectoralCollege(g, 50);
  check(deadlock.winner === null && deadlock.resolution === 'house_deadlock', '25–25 House vote remains an explicit deadlock');
  global.window.CANDIDATES = savedCandidates;
}

console.log('=== Dual-track loss and challenge EC interaction ===');
{
  const dual = E.createGame('realign2016', 'govern', { cadence: 'quarterly' });
  const dualResult = advanceToElection(dual, 0, 100);
  check(dualResult && !dualResult.won && dualResult.winner === 'D', 'Dual-track N player loses to D EC winner');
  check(dual.opposition.active && !dual.party.president && !dual.over, 'Dual-track loss activates opposition and clears presidency');
  const blocked = E.applyPolicy(dual, 'healthcare', 'public_option');
  check(blocked && blocked.ok === false, 'Dual-track opposition cannot use executive Act action');

  const challenge = E.createGame('gfc2008', 'challenge', { cadence: 'quarterly' });
  check(challenge.opposition.active && !challenge.party.president, 'Challenge begins in playable opposition');
  const challengeResult = advanceToElection(challenge, 0, 100);
  check(challengeResult && challengeResult.ecWon && challengeResult.won, 'Challenge EC win is authoritative');
  check(challengeResult && challengeResult.raceBarMet === false, 'Fixture is below incumbent race bar');
  check(challenge.mode === 'govern' && challenge.party.president && !challenge.opposition.active, 'Challenge EC win returns player to governing');
}

console.log('=== Congressional totals, party seats, and save round trip ===');
{
  ['D','R','N'].forEach(function (party) {
    const scenario = party === 'N' ? 'realign2016' : 'gfc2008';
    const g = E.createGame(scenario, 'govern', { playerParty: party });
    g.year = 2018;
    const h = EC.runHouseElection(g, { persist: true });
    const s = EC.runSenateElection(g, { persist: true });
    check(h.total === 435 && h.seatsD + h.seatsR + h.seatsN === 435, party + ': House remains exactly 435');
    check(s.total === 100 && s.seatsD + s.seatsR + s.seatsN === 100, party + ': Senate remains exactly 100');
    check(h.playerSeats === h['seats' + party] && s.playerSeats === s['seats' + party], party + ': player congressional seats use correct ballot line');
  });
  const g = E.createGame('gfc2008', 'govern', { cadence: 'quarterly', playerParty: 'R' });
  advanceToElection(g, 90, -100);
  const restored = E.importJSON(E.exportJSON(g));
  check(restored.playerParty === 'R' && restored.elections[0].winner === 'R', 'Save preserves party and EC result');
  check(restored.congressElections.length === g.congressElections.length && !!restored.houseDelegations, 'Save preserves congressional history and delegations');
  E.advanceTurn(g); E.advanceTurn(restored);
  check(JSON.stringify(g.snapshots[g.snapshots.length - 1]) === JSON.stringify(restored.snapshots[restored.snapshots.length - 1]), 'Restored campaign continues deterministically');
}

console.log('=== Institutional membership persists between statutory elections ===');
{
  const g = E.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  check(global.window.STATES.runGovernorElections(g).length === 0, 'Governor races do not resolve before the November period');
  const expectedGovRaces = { 2008: 11, 2009: 2, 2010: 36, 2011: 3 };
  Object.keys(expectedGovRaces).forEach(function (year) {
    const count = global.window.STATES.STATE_NAMES.filter(function (id) {
      return global.window.STATES.isGovernorElectionYear(Number(year), id);
    }).length;
    check(count === expectedGovRaces[year], year + ' regular governor calendar has ' + expectedGovRaces[year] + ' races');
  });
  while (g.turn < 12 && !g.over) E.advanceTurn(g);
  const house = g.congressElections.filter(function (e) { return e.type === 'house' && e.year === 2010; })[0];
  const senate = g.congressElections.filter(function (e) { return e.type === 'senate' && e.year === 2010; })[0];
  const midterm = g.midterms[g.midterms.length - 1];
  check(house && senate && midterm && midterm.year === 2010, '2010 statutory federal elections and one midterm report resolve');
  check(g.stateElections.governors.filter(function (r) { return r.year === 2010; }).length === 36,
    'All 36 regular 2010 governor races resolve once in the November period');
  check(midterm.house === house.result.playerSeats && midterm.senate === senate.result.playerSeats,
    'Midterm report matches authoritative congressional membership');
  const actualGovernors = Object.keys(g.states).filter(function (id) {
    return id !== 'DC' && g.states[id].governorParty === g.playerParty;
  }).length;
  check(midterm.governors === actualGovernors && Number.isInteger(g.party.governors),
    'Midterm governor total matches persisted state officeholders');
  const snap = g.snapshots[g.snapshots.length - 1];
  check(snap.house === g.party.house && snap.senate === g.party.senate && snap.governors === g.party.governors,
    'Election-night snapshot matches authoritative membership');
  const membership = JSON.stringify(g.party);
  E.advanceTurn(g);
  check(JSON.stringify(g.party) === membership, 'Non-election turn cannot drift or fractionalize elected membership');
}

console.log('\n=== Election resolution summary ===');
if (failures.length) {
  console.error(failures.length + ' failures / ' + assertions + ' assertions');
  failures.forEach(function (f) { console.error('✗ ' + f); });
  process.exit(1);
}
console.log('All authoritative election checks passed (' + assertions + ' assertions).');
