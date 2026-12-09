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
const E = require('./js/engine.js');
const SC = global.window.SUPREME_COURT;
let n = 0;
function check(x, msg) { if (!x) throw new Error(msg); n++; }

const g = E.createGame('gfc2008');
SC.retireJustice(g, 'John Paul Stevens');
const beforeIdeology = SC.courtIdeology(g);
const beforePC = g.pc;
const appointed = SC.nominateJustice(g, 'Integration Nominee', 'D');
check(appointed.ok, 'presidential party fills vacancy');
check(g.pc === beforePC - SC.NOMINATION_PC, 'nomination charges PC exactly once');
check(SC.courtIdeology(g) < beforeIdeology, 'liberal nominee changes live Court ideology');
check(g.supremeCourt.appointments[0].appointedBy === 'D', 'appointment provenance persisted');
const full = SC.nominateJustice(g, 'Tenth Justice', 'D');
check(!full.ok && g.pc === beforePC - SC.NOMINATION_PC, 'full Court rejects appointment without charging again');

function courtWithIdeology(ideology, party) {
  const s = E.createGame('gfc2008');
  s.supremeCourt.justices = s.supremeCourt.justices.map((j, i) => SC.makeJustice('J' + i, party, 2000, ideology));
  return s;
}
const liberal = courtWithIdeology(0, 'D');
const conservative = courtWithIdeology(1, 'R');
const cl = SC.decideCase(liberal, 'voting_rights');
const cc = SC.decideCase(conservative, 'voting_rights');
check(cl.ruling === 'liberal', 'liberal justice ideologies drive liberal ruling');
check(cc.ruling === 'conservative', 'conservative justice ideologies drive conservative ruling');
check(cl.votes.length === 9 && cl.conservativeVotes + cl.liberalVotes === 9, 'individual justice votes tally to nine');
check(cl.determinants.majorityDAppointed === cl.majority, 'majority D-appointed provenance recorded');
check(cc.determinants.majorityRAppointed === cc.majority, 'majority R-appointed provenance recorded');
check(cl.effectsApplied && cc.effectsApplied, 'rulings apply live effects');
const sentimentAfter = liberal.sentiment;
SC.applyCaseEffects(liberal, cl);
check(liberal.sentiment === sentimentAfter, 'same case cannot apply effects twice');
const modifierCase = SC.decideCase(conservative, 'campaign_finance');
check(conservative.supremeCourt.modifiers.superPACReceipts === 1.15 && modifierCase.effects.modifiers.superPACReceipts === 1.15,
  'campaign-finance ruling changes live institutional modifier');

const FE = global.window.FISCAL_ENGINE;
conservative.financeAccounts.superpac.balance = 100;
const pacMade = FE.createSuperPAC(conservative, 'Court Test PAC', 10);
check(pacMade.ok && pacMade.pac.balance === 10 && conservative.financeAccounts.superpac.balance === 90,
  'Court modifier does not create money on internal PAC funding transfers');
const receipt = FE.receiveSuperPACReceipt(conservative, pacMade.pac.id, 100, 'test_donors');
check(receipt.ok && receipt.receipt.amount === 115 && receipt.receipt.courtModifier === 1.15 && pacMade.pac.balance === 125,
  'conservative campaign-finance ruling increases external PAC receipts by 15%');
const liberalPACGame = courtWithIdeology(0, 'D');
SC.decideCase(liberalPACGame, 'campaign_finance');
const liberalPAC = FE.createSuperPAC(liberalPACGame, 'Restricted PAC', 0);
const restrictedReceipt = FE.receiveSuperPACReceipt(liberalPACGame, liberalPAC.pac.id, 100, 'test_donors');
check(restrictedReceipt.ok && restrictedReceipt.receipt.amount === 90 && liberalPAC.pac.balance === 90,
  'liberal campaign-finance ruling reduces external PAC receipts by 10%');

['quarterly', 'monthly', 'weekly'].forEach(cadence => {
  const s = E.createGame('gfc2008', 'govern', { cadence });
  let guard = cadence === 'weekly' ? 110 : cadence === 'monthly' ? 25 : 9;
  while (guard-- > 0 && s.year <= 2009 && !s.over) E.advanceTurn(s);
  const years = s.supremeCourt.cases.map(c => c.year);
  check(years.filter(y => y === 2008).length === 1, cadence + ': exactly one 2008 annual docket');
  check(years.filter(y => y === 2009).length === 1, cadence + ': exactly one 2009 annual docket');
  check(s.supremeCourt.lastDocketYear === 2009, cadence + ': docket year key prevents duplicate weekly/monthly rulings');
  check(s.supremeCourt.cases.every(c => c.effectsApplied && c.votes.length === 9), cadence + ': automatic cases have votes and live effects');
});

const saved = E.importJSON(E.exportJSON(conservative));
check(saved.supremeCourt.cases.length === conservative.supremeCourt.cases.length, 'full save preserves cases');
check(saved.supremeCourt.modifiers.superPACReceipts === 1.15, 'full save preserves Court modifiers');

// --- Party N nomination path regression assertions ---
{
  // N succeeds under valid conditions (presidency + vacancy + PC)
  const gN = E.createGame('gfc2008', 'govern', { playerParty: 'N' });
  gN.party.president = true;
  SC.retireJustice(gN, 'John Paul Stevens');
  const beforePC = gN.pc;
  const appointedN = SC.nominateJustice(gN, 'Centrist Nominee', 'N');
  check(appointedN.ok, 'N presidential party fills vacancy');
  check(gN.pc === beforePC - SC.NOMINATION_PC, 'N nomination charges PC exactly once');
  check(appointedN.justice.appointedBy === 'N', 'N appointment provenance recorded on justice');
  check(appointedN.justice.ideology >= 0.35 && appointedN.justice.ideology <= 0.65, 'N nominee ideology is centrist with bounded variation');
  check(gN.supremeCourt.appointments.some(function (a) { return a.appointedBy === 'N'; }), 'N appointment provenance persisted in appointments log');

  // N provenance persists in subsequent case votes and determinants
  const caseN = SC.decideCase(gN, 'voting_rights');
  check(caseN.votes.some(function (v) { return v.appointedBy === 'N'; }), 'N provenance appears in case vote records');
  check(caseN.determinants.majorityNAppointed >= 0, 'case determinants track N-appointed majority count');
  check(caseN.explanation.indexOf('N-appointed') !== -1, 'case explanation includes N-appointed provenance');

  // N ideology is deterministic for identical name + seed
  const gN2 = E.createGame('gfc2008', 'govern', { playerParty: 'N' });
  gN2.party.president = true;
  SC.retireJustice(gN2, 'John Paul Stevens');
  const appointedN2 = SC.nominateJustice(gN2, 'Centrist Nominee', 'N');
  check(appointedN2.justice.ideology === appointedN.justice.ideology, 'N nominee ideology is deterministic');

  // Invalid parties still fail
  const gInvalid = E.createGame('gfc2008', 'govern', { playerParty: 'N' });
  gInvalid.party.president = true;
  SC.retireJustice(gInvalid, 'John Paul Stevens');
  const invalid = SC.nominateJustice(gInvalid, 'Fake Nominee', 'X');
  check(!invalid.ok, 'invalid party X is rejected');

  // Existing D/R behavior unchanged and deterministic
  const gD = E.createGame('gfc2008');
  SC.retireJustice(gD, 'John Paul Stevens');
  const appointedD = SC.nominateJustice(gD, 'Liberal Nominee', 'D');
  check(appointedD.ok, 'D nomination still succeeds');
  check(appointedD.justice.ideology < 0.35, 'D nominee ideology remains liberal');
  const gR = E.createGame('gfc2008');
  SC.retireJustice(gR, 'John Paul Stevens');
  const appointedR = SC.nominateJustice(gR, 'Conservative Nominee', 'R');
  check(appointedR.ok, 'R nomination still succeeds');
  check(appointedR.justice.ideology > 0.65, 'R nominee ideology remains conservative');
}

console.log('Supreme Court live-integration checks passed (' + n + ' assertions).');
