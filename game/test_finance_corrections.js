/* PoliSim-DBE v0.8.1 — Fiscal Engine Corrections Tests
   Run: node test_finance_corrections.js
   Tests: Super PAC caps, Treasury governance, VAT replacement.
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
require('./js/fiscal_data.js');
require('./js/fiscal_engine.js');
const ENGINE = require('./js/engine.js');
const FE = global.window.FISCAL_ENGINE;
const FD = global.window.FISCAL_DATA;

let failures = [];
function check(cond, msg) { if (!cond) failures.push(msg); }
function f(x, d) { return Number(x).toFixed(d || 1); }

console.log('=== PoliSim-DBE v0.8.1 Fiscal Corrections Tests ===\n');

/* ---------- (C1) Super PAC receipt caps: basic acceptance ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.financeAccounts.superpac.balance = 0;
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'CapTest PAC', 0);
  check(created.ok, '(C1) PAC creation must succeed');
  var pacId = created.pac.id;

  // Receipt under cap should succeed
  var r1 = FE.receiveSuperPACReceipt(st, pacId, 50, 'corporate');
  check(r1.ok, '(C1) $50M receipt under cap must succeed: ' + (r1.msg || ''));
  check(r1.receipt.amount === 50, '(C1) credited amount must be 50, got ' + r1.receipt.amount);
  check(st.superPACs.committees[0].balance === 50, '(C1) PAC balance must be 50, got ' + st.superPACs.committees[0].balance);

  // Capacity helper should reflect remaining
  var cap = FE.getSuperPACReceiptCapacity(st, pacId, 'corporate');
  check(cap.ok, '(C1) capacity helper must succeed');
  check(cap.remainingAnnual === 200, '(C1) remaining annual must be 200, got ' + cap.remainingAnnual);
  check(cap.scenarioSafeguard.indexOf('not a real US legal limit') >= 0, '(C1) safeguard disclaimer must be present');
  console.log('(C1) Basic PAC receipt: OK');
}

/* ---------- (C2) Super PAC: per-receipt cap rejection, atomic ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'PerReceipt PAC', 0);
  var pacId = created.pac.id;
  var beforeBal = st.superPACs.committees[0].balance;
  var beforeTxLen = st.superPACs.committees[0].transactions.length;

  // Receipt over per-receipt cap (100M base × 1.0 corporate = 100M)
  var r2 = FE.receiveSuperPACReceipt(st, pacId, 150, 'corporate');
  check(!r2.ok, '(C2) $150M receipt over per-receipt cap must fail');
  check(st.superPACs.committees[0].balance === beforeBal, '(C2) balance must be unchanged on rejection');
  check(st.superPACs.committees[0].transactions.length === beforeTxLen, '(C2) transactions must be unchanged on rejection');
  check(r2.remainingAnnual === 250, '(C2) rejection must report remainingAnnual=250');
  check(r2.scenarioSafeguard.indexOf('not a real US legal limit') >= 0, '(C2) safeguard disclaimer on rejection');
  console.log('(C2) Per-receipt cap atomic rejection: OK');
}

/* ---------- (C3) Super PAC: annual cap rejection, atomic ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'AnnualCap PAC', 0);
  var pacId = created.pac.id;
  st.year = 2024;

  // Fill up to near annual cap with multiple receipts
  var r3a = FE.receiveSuperPACReceipt(st, pacId, 100, 'corporate');
  check(r3a.ok, '(C3) first 100M receipt must succeed');
  var r3b = FE.receiveSuperPACReceipt(st, pacId, 100, 'corporate');
  check(r3b.ok, '(C3) second 100M receipt must succeed');
  var r3c = FE.receiveSuperPACReceipt(st, pacId, 50, 'corporate');
  check(r3c.ok, '(C3) third 50M receipt must succeed');
  check(st.superPACs.committees[0].balance === 250, '(C3) balance must be 250 after 3 receipts');

  // Next receipt must fail (annual cap 250 reached)
  var beforeBal = st.superPACs.committees[0].balance;
  var r3d = FE.receiveSuperPACReceipt(st, pacId, 1, 'corporate');
  check(!r3d.ok, '(C3) receipt after cap must fail');
  check(st.superPACs.committees[0].balance === beforeBal, '(C3) balance unchanged on annual-cap rejection');
  check(r3d.receivedThisYear === 250, '(C3) rejection must show receivedThisYear=250');
  console.log('(C3) Annual cap atomic rejection: OK');
}

/* ---------- (C4) Super PAC: cadence/year reset ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'YearReset PAC', 0);
  var pacId = created.pac.id;
  st.currentPeriod = { year: 2024, periodIndex: 0, cadence: 'quarterly' };

  var r4a = FE.receiveSuperPACReceipt(st, pacId, 80, 'corporate');
  check(r4a.ok, '(C4) first 80M receipt must succeed');
  check(st.superPACs.committees[0].receiptsByYear[2024] === 80, '(C4) 2024 receipts must be 80');

  // Same year: over-annual-cap (80 + 200 = 280 > 250)
  var blocked = FE.receiveSuperPACReceipt(st, pacId, 200, 'corporate');
  check(!blocked.ok, '(C4) same-year over-cap must fail');

  // Next year: cap resets
  st.currentPeriod = { year: 2025, periodIndex: 0, cadence: 'quarterly' };
  var nextYear = FE.receiveSuperPACReceipt(st, pacId, 60, 'corporate');
  check(nextYear.ok, '(C4) next-year receipt must succeed after reset');
  check(st.superPACs.committees[0].receiptsByYear[2025] === 60, '(C4) 2025 receipts must be 60');

  // currentPeriod.year takes precedence
  st.currentPeriod = { year: 2026, periodIndex: 0, cadence: 'quarterly' };
  var cpYear = FE.receiveSuperPACReceipt(st, pacId, 50, 'corporate');
  check(cpYear.ok, '(C4) currentPeriod.year receipt must succeed');
  check(st.superPACs.committees[0].receiptsByYear[2026] === 50, '(C4) 2026 receipts must be 50');
  console.log('(C4) Year/cadence reset: OK');
}

/* ---------- (C5) Super PAC: Court modifier only on external receipts ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'CourtMod PAC', 0);
  var pacId = created.pac.id;
  st.supremeCourt = { modifiers: { superPACReceipts: 1.5 } };

  // External receipt: court modifier applies
  var ext = FE.receiveSuperPACReceipt(st, pacId, 100, 'corporate');
  check(ext.ok, '(C5) external receipt with court mod must succeed');
  check(ext.receipt.courtModifier === 1.5, '(C5) external receipt must have courtModifier 1.5');
  check(ext.receipt.amount === 150, '(C5) external credited must be 150 (100 × 1.5)');

  // Internal transfer (from superpac_pool): court modifier does NOT apply
  st.financeAccounts.superpac.balance = 200;
  var internal = FE.receiveSuperPACReceipt(st, pacId, 100, 'superpac_pool');
  check(internal.ok, '(C5) internal receipt must succeed');
  check(internal.receipt.courtModifier === 1.0, '(C5) internal receipt must have courtModifier 1.0');
  check(internal.receipt.amount === 100, '(C5) internal credited must be 100 (no court mod)');
  console.log('(C5) Court modifier isolation: OK');
}

/* ---------- (C6) Super PAC: source-specific multipliers ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'SrcMult PAC', 0);
  var pacId = created.pac.id;

  // dark_money multiplier is 1.5, so per-receipt cap becomes 150
  var dm = FE.receiveSuperPACReceipt(st, pacId, 120, 'dark_money');
  check(dm.ok, '(C6) dark_money 120 under 150 effective cap must succeed');
  check(dm.receipt.sourceMultiplier === 1.5, '(C6) sourceMultiplier must be 1.5');
  check(dm.receipt.amount === 180, '(C6) dark_money credited must be 180 (120 × 1.5)');

  // union multiplier is 0.8, so per-receipt cap becomes 80
  var um = FE.receiveSuperPACReceipt(st, pacId, 90, 'union');
  check(!um.ok, '(C6) union 90 over 80 effective cap must fail');
  console.log('(C6) Source multipliers: OK');
}

/* ---------- (C7) Super PAC: nonfinite/invalid rejection ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'Invalid PAC', 0);
  var pacId = created.pac.id;
  var beforeBal = st.superPACs.committees[0].balance;

  check(!FE.receiveSuperPACReceipt(st, pacId, 0, 'corporate').ok, '(C7) zero amount must fail');
  check(!FE.receiveSuperPACReceipt(st, pacId, -5, 'corporate').ok, '(C7) negative amount must fail');
  check(!FE.receiveSuperPACReceipt(st, pacId, NaN, 'corporate').ok, '(C7) NaN amount must fail');
  check(!FE.receiveSuperPACReceipt(st, pacId, Infinity, 'corporate').ok, '(C7) Infinity amount must fail');
  check(!FE.receiveSuperPACReceipt(st, 'nonexistent', 10, 'corporate').ok, '(C7) missing committee must fail');
  check(st.superPACs.committees[0].balance === beforeBal, '(C7) balance must be unchanged after all rejections');
  console.log('(C7) Invalid input rejection: OK');
}

/* ---------- (C8) Super PAC: legacy PAC migration ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  // Simulate legacy PAC without receipt-year tracking
  var legacyPac = {
    id: 'pac_legacy',
    name: 'Legacy PAC',
    balance: 100,
    lifetimeIn: 100,
    lifetimeOut: 0,
    transactions: [],
    expenditures: []
  };
  st.superPACs.committees.push(legacyPac);
  FE.migrateState(st);
  check(legacyPac.receiptsByYear !== undefined, '(C8) legacy PAC must gain receiptsByYear');
  check(legacyPac.annualCap === 250, '(C8) legacy PAC must gain annualCap=250');
  check(legacyPac.perReceiptCap === 100, '(C8) legacy PAC must gain perReceiptCap=100');
  // After migration, receipt should work with year tracking
  st.currentPeriod = { year: 2024, periodIndex: 0, cadence: 'quarterly' };
  var leg = FE.receiveSuperPACReceipt(st, 'pac_legacy', 50, 'corporate');
  check(leg.ok, '(C8) legacy PAC receipt after migration must succeed');
  check(legacyPac.receiptsByYear[2024] === 50, '(C8) legacy PAC year tracking must work');
  console.log('(C8) Legacy PAC migration: OK');
}

/* ---------- (C9) Treasury: establishment and status ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };

  // Before establishment (fresh initFinanceAccounts, before migrateState)
  var fresh = FE.initFinanceAccounts(100);
  check(fresh.treasury.established === false, '(C9) fresh treasury must start unestablished');

  // After migrateState on a new game, it stays unestablished
  var beforeStatus = FE.getTreasuryStatus(st);
  check(beforeStatus.ok, '(C9) status before establishment must return');
  check(!beforeStatus.established, '(C9) treasury must start unestablished after migrateState');

  // Establish
  var est = FE.establishTreasury(st);
  check(est.ok, '(C9) establishment must succeed: ' + (est.msg || ''));
  check(st.financeAccounts.treasury.established === true, '(C9) treasury must be marked established');
  check(st.financeAccounts.treasury.establishedAt.turn === 0, '(C9) establishment turn recorded');

  // Duplicate establishment must fail
  var dup = FE.establishTreasury(st);
  check(!dup.ok, '(C9) duplicate establishment must fail');

  // Status after establishment
  var afterStatus = FE.getTreasuryStatus(st);
  check(afterStatus.established, '(C9) status must show established');
  check(afterStatus.annualDebtCap === 500000, '(C9) annual debt cap must be 500000 ($M)');
  console.log('(C9) Treasury establishment: OK');
}

/* ---------- (C10) Treasury: opposition gating ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };
  FE.establishTreasury(st);

  st.financeAccounts.treasury.balance = 0;
  st.financeAccounts.campaign.balance = 100;
  st.financeAccounts.treasury.debtStock = 0;

  // Switch to opposition
  st.party.president = false;
  st.opposition.active = true;

  var before = JSON.stringify({ bal: st.financeAccounts.treasury.balance, debt: st.financeAccounts.treasury.debtStock });
  check(!FE.fundTreasuryFromBudget(st, 10, 'campaign').ok, '(C10) funding in opposition must fail');
  check(!FE.issueTreasuryDebt(st, 10).ok, '(C10) debt issuance in opposition must fail');
  var after = JSON.stringify({ bal: st.financeAccounts.treasury.balance, debt: st.financeAccounts.treasury.debtStock });
  check(before === after, '(C10) no mutation on opposition rejection');
  console.log('(C10) Treasury opposition gating: OK');
}

/* ---------- (C11) Treasury: funding from budget, no free money ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.financeAccounts.campaign.balance = 100;
  st.financeAccounts.treasury.balance = 0;
  st.swf = FE.initSWF();
  st.swf.cash = 100; st.swf.nav = 100; st.swf.principal = 100;
  st.financeAccounts.swf.balance = 100;

  var illegal = FE.fundTreasuryFromBudget(st, 30, 'campaign');
  check(!illegal.ok, '(C11) campaign funds must be rejected as an illegal Treasury source');
  check(st.financeAccounts.campaign.balance === 100 && st.financeAccounts.treasury.balance === 0,
    '(C11) illegal source rejection must not move money');
  var fund = FE.fundTreasuryFromBudget(st, 30, 'swf');
  check(fund.ok, '(C11) SWF distribution must succeed: ' + (fund.msg || ''));
  check(st.financeAccounts.treasury.balance === 30, '(C11) treasury balance must be 30');
  check(st.financeAccounts.swf.balance === 70 && st.swf.cash === 70, '(C11) SWF ledgers must both retain 70');
  check(st.swf.nav === 70, '(C11) SWF NAV must fall by the distribution');
  check(st.financeAccounts.swf.lifetimeOut === 30, '(C11) SWF lifetimeOut must be 30');
  check(st.financeAccounts.treasury.lifetimeIn === 30, '(C11) treasury lifetimeIn must be 30');

  // Insufficient funds
  var fail = FE.fundTreasuryFromBudget(st, 100, 'swf');
  check(!fail.ok, '(C11) overdraft funding must fail');
  check(st.financeAccounts.swf.balance === 70 && st.swf.cash === 70, '(C11) SWF balances unchanged on rejection');
  check(st.financeAccounts.treasury.balance === 30, '(C11) treasury balance unchanged on rejection');

  // Invalid amount
  check(!FE.fundTreasuryFromBudget(st, 0, 'swf').ok, '(C11) zero funding must fail');
  check(!FE.fundTreasuryFromBudget(st, NaN, 'swf').ok, '(C11) NaN funding must fail');
  console.log('(C11) Treasury legal funding routes: OK');
}

/* ---------- (C12) Treasury: debt issuance increases debt by same amount ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.gdp_nominal = 20000; // $20T GDP
  st.financeAccounts.treasury.balance = 0;
  st.financeAccounts.treasury.debtStock = 0;
  st.year = 2024;

  var mainDebtBefore = st.debt_bn;
  var issue = FE.issueTreasuryDebt(st, 50000); // $50B in $M units
  check(issue.ok, '(C12) debt issuance must succeed: ' + (issue.msg || ''));
  check(st.financeAccounts.treasury.balance === 50000, '(C12) treasury cash must increase by 50000');
  check(st.financeAccounts.treasury.debtStock === 50000, '(C12) debt stock must increase by identical 50000');
  check(Math.abs(st.debt_bn - mainDebtBefore - 50) < 1e-8, '(C12) authoritative federal debt must increase by the same $50bn');
  check(issue.tx.debtIncrease === 50000, '(C12) tx must record debtIncrease=50000');

  // Annual cap check
  var capIssue = FE.issueTreasuryDebt(st, 460000); // would exceed 500000 cap
  check(!capIssue.ok, '(C12) annual cap must block excess issuance');
  check(capIssue.remaining === 450000, '(C12) remaining capacity must be 450000');
  check(st.financeAccounts.treasury.debtStock === 50000, '(C12) debt stock unchanged on cap rejection');

  // Debt-to-GDP ceiling check
  var st2 = ENGINE.createGame();
  FE.migrateState(st2);
  st2.party = { president: true };
  st2.opposition = { active: false };
  FE.establishTreasury(st2);
  st2.gdp_nominal = 10000; // $10T GDP
  st2.financeAccounts.treasury.debtStock = 24000000; // $24T already = 240% of GDP
  st2.year = 2024;
  var ceiling = FE.issueTreasuryDebt(st2, 2000000); // $2T more would breach 250%
  check(!ceiling.ok, '(C12) debt-to-GDP ceiling must block excess');
  check(st2.financeAccounts.treasury.debtStock === 24000000, '(C12) debt stock unchanged on ceiling rejection');
  console.log('(C12) Treasury debt issuance: OK');
}

/* ---------- (C13) Treasury: net cash-flow reconciliation ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.financeAccounts.treasury.balance = 0;
  st.turn = 1;

  // Positive net cash flow: $100bn annual, 0.25yr quarter => $25bn => 25000 $M
  var rec = FE.treasuryReconcileNetCashFlow(st, 100, 0.25);
  check(rec.ok, '(C13) positive reconciliation must succeed');
  check(Math.abs(st.financeAccounts.treasury.balance - 25000) < 0.01, '(C13) treasury balance must be 25000 ($25B), got ' + st.financeAccounts.treasury.balance);
  check(rec.tx.netCashFlowAnnualBn === 100, '(C13) tx must record annual net cash flow');

  // Negative net cash flow (deficit)
  var rec2 = FE.treasuryReconcileNetCashFlow(st, -50, 0.25);
  check(rec2.ok, '(C13) negative reconciliation must succeed');
  // 25000 + (-50 * 0.25 * 1000) = 25000 - 12500 = 12500
  check(Math.abs(st.financeAccounts.treasury.balance - 12500) < 0.01, '(C13) treasury balance after deficit must be 12500, got ' + st.financeAccounts.treasury.balance);

  // Nonfinite rejection
  var beforeBal = st.financeAccounts.treasury.balance;
  check(!FE.treasuryReconcileNetCashFlow(st, NaN, 0.25).ok, '(C13) NaN cash flow must fail');
  check(st.financeAccounts.treasury.balance === beforeBal, '(C13) balance unchanged on NaN rejection');
  console.log('(C13) Treasury net cash-flow reconciliation: OK');
}

/* ---------- (C14) Treasury: legacy save migration ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  // Simulate pre-v0.8.1 treasury without established flag
  st.financeAccounts.treasury.established = undefined;
  st.financeAccounts.treasury.debtStock = undefined;
  st.financeAccounts.treasury.annualDebtIssued = undefined;
  FE.migrateState(st);
  check(st.financeAccounts.treasury.established === true, '(C14) legacy treasury must be marked established');
  check(st.financeAccounts.treasury.debtStock === 0, '(C14) legacy treasury debtStock must be 0');
  check(typeof st.financeAccounts.treasury.annualDebtIssued === 'object', '(C14) legacy treasury must gain annualDebtIssued');
  console.log('(C14) Treasury legacy migration: OK');
}

/* ---------- (C15) VAT replacement: sync from Act, partial ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 50 } }; // 50% replacement
  st.turn = 1;

  var sync = FE.syncVATReplacementFromAct(st);
  check(sync.ok, '(C15) partial sync must succeed: ' + (sync.msg || ''));
  check(sync.changed, '(C15) first sync must report changed');
  check(FE.isVATReplacementActive(st.taxState), '(C15) replacement must be active');
  check(st.taxState.vat.enabled === true, '(C15) VAT must be enabled');
  check(Math.abs(st.taxState.vat.rate - 0.125) < 0.001, '(C15) VAT rate at slider 50 must be 12.5%, got ' + st.taxState.vat.rate);

  // Partial: non-VAT instruments should still be enabled
  check(st.taxState.individual_income.enabled === true, '(C15) individual income tax must remain enabled in partial mode');

  // Revenue: non-VAT scaled by 50%, VAT added
  var agg = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, 1, 1);
  check(agg.vatReplacementActive === true, '(C15) aggregate must flag vatReplacementActive');
  check(agg.vatReplacementFrac === 0.5, '(C15) aggregate must report frac=0.5');

  // VAT should have positive revenue
  check(agg.byInstrument.vat.vatNetRevenue > 0, '(C15) VAT net revenue must be positive');
  // Individual income tax should be scaled to 50%
  var baseInd = FE.computeTaxRevenue('individual_income', st.taxState, st.gdp_nominal, 1, 1);
  check(Math.abs(agg.byInstrument.individual_income.netRevenue - baseInd.netRevenue * 0.5) < 1,
    '(C15) individual income tax must be scaled to ~50%');

  // Idempotency: same value same turn must not change
  var sync2 = FE.syncVATReplacementFromAct(st);
  check(sync2.ok, '(C15) idempotent sync must succeed');
  check(!sync2.changed, '(C15) idempotent sync must report unchanged');
  console.log('(C15) VAT partial replacement: OK');
}

/* ---------- (C16) VAT replacement: full replacement (slider 100) ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 100 } };
  st.turn = 2;

  var sync = FE.syncVATReplacementFromAct(st);
  check(sync.ok, '(C16) full sync must succeed');
  check(FE.isVATReplacementActive(st.taxState), '(C16) replacement must be active');
  check(Math.abs(st.taxState.vat.rate - 0.25) < 0.001, '(C16) VAT rate at slider 100 must be 25%');

  // Full replacement: all non-VAT instruments disabled
  check(st.taxState.individual_income.enabled === false, '(C16) individual income tax must be disabled');
  check(st.taxState.corporate_income.enabled === false, '(C16) corporate income tax must be disabled');
  check(st.taxState.social_security.enabled === false, '(C16) social security must be disabled');
  check(st.taxState.medicare_payroll.enabled === false, '(C16) medicare payroll must be disabled');

  // Aggregate: only VAT revenue-positive
  var agg = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, 1, 1);
  check(agg.byInstrument.individual_income.netRevenue === 0, '(C16) individual income tax revenue must be 0');
  check(agg.byInstrument.corporate_income.netRevenue === 0, '(C16) corporate income tax revenue must be 0');
  check(agg.byInstrument.social_security.netRevenue === 0, '(C16) social security revenue must be 0');
  check(agg.byInstrument.vat.netRevenueChange > 0, '(C16) VAT must be the only positive revenue');
  check(agg.totalNetRevenue === agg.byInstrument.vat.netRevenueChange, '(C16) total net must equal VAT net');

  // Warning about dedicated payroll obligations
  var status = FE.getTaxReplacementStatus(st.taxState);
  check(status.warning && status.warning.indexOf('benefit obligations remain in outlays') >= 0,
    '(C16) warning must mention benefit obligations');
  console.log('(C16) VAT full replacement: OK');
}

/* ---------- (C17) VAT replacement: restoration on slider 0 ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  // First set some custom tax state
  st.taxState.corporate_income.rate = 0.30;
  st.taxState.corporate_income.enabled = true;

  // Activate full replacement
  st.pol = { tax: { value: 100 } };
  st.turn = 1;
  FE.syncVATReplacementFromAct(st);
  check(st.taxState.corporate_income.enabled === false, '(C17) corporate tax must be disabled during replacement');

  // Deactivate
  st.pol = { tax: { value: 0 } };
  st.turn = 2;
  var restore = FE.syncVATReplacementFromAct(st);
  check(restore.ok, '(C17) restoration must succeed');
  check(!FE.isVATReplacementActive(st.taxState), '(C17) replacement must be inactive');
  check(st.taxState.corporate_income.rate === 0.30, '(C17) corporate tax rate must be restored to 0.30');
  check(st.taxState.corporate_income.enabled === true, '(C17) corporate tax enabled must be restored');
  check(st.taxState.vat.enabled === false, '(C17) VAT must be disabled after restoration');
  check(st.taxState.vat.rate === 0, '(C17) VAT rate must be 0 after restoration');
  console.log('(C17) VAT restoration: OK');
}

/* ---------- (C18) VAT replacement: no double-counting of old replacementShare ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 100 } };
  st.turn = 1;
  FE.syncVATReplacementFromAct(st);

  // Old replacementShare should be ignored in full replacement mode
  st.taxState.vat.replacementShare = 0.40;
  var vat = FE.computeVATNetRevenue(st.taxState, st.gdp_nominal);
  check(vat.incomeTaxRevenueLost === 0, '(C18) incomeTaxRevenueLost must be 0 in full replacement mode');
  check(vat.transitionCosts === 0, '(C18) transitionCosts must be 0 in full replacement mode');
  check(vat.netRevenueChange === vat.vatNetRevenue, '(C18) netRevenueChange must equal vatNetRevenue');
  console.log('(C18) No double-counting in full replacement: OK');
}

/* ---------- (C19) VAT replacement: transition cost charged once ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 50 } };
  st.turn = 1;
  FE.syncVATReplacementFromAct(st);
  var tc1 = st.taxState._vatReplacement.transitionCostAmount;
  check(tc1 > 0, '(C19) transition cost must be positive on first activation');

  // Multiple syncs should not increase transition cost
  st.turn = 2;
  FE.syncVATReplacementFromAct(st);
  var tc2 = st.taxState._vatReplacement.transitionCostAmount;
  check(tc2 === tc1, '(C19) transition cost must not increase on re-sync');

  // Deactivate and reactivate: transition cost already charged, should stay same
  st.pol = { tax: { value: 0 } };
  st.turn = 3;
  FE.syncVATReplacementFromAct(st);
  st.pol = { tax: { value: 50 } };
  st.turn = 4;
  FE.syncVATReplacementFromAct(st);
  var tc3 = st.taxState._vatReplacement.transitionCostAmount;
  check(tc3 === tc1, '(C19) transition cost must not be charged again on reactivation');
  console.log('(C19) Transition cost once-only: OK');
}

/* ---------- (C20) VAT replacement: legacy backward compatibility ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.taxState.vat.enabled = true;
  st.taxState.vat.rate = 0.10;
  st.taxState.vat.replacementShare = 0.30;

  // Without _vatReplacement active, old behavior must be preserved
  var vat = FE.computeVATNetRevenue(st.taxState, st.gdp_nominal);
  check(vat.incomeTaxRevenueLost > 0, '(C20) legacy mode must show incomeTaxRevenueLost > 0');
  check(vat.transitionCosts > 0, '(C20) legacy mode must show transitionCosts > 0');

  var agg = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, 1, 1);
  check(agg.byInstrument.vat.netRevenueChange === vat.netRevenueChange, '(C20) aggregate VAT must match computeVATNetRevenue in legacy mode');
  check(!agg.vatReplacementActive, '(C20) aggregate must not flag vatReplacementActive in legacy mode');
  console.log('(C20) Legacy VAT backward compatibility: OK');
}

/* ---------- (C21) VAT replacement: getTaxReplacementStatus detail ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 100 } };
  st.turn = 1;
  FE.syncVATReplacementFromAct(st);

  var status = FE.getTaxReplacementStatus(st.taxState);
  check(status.active === true, '(C21) status.active must be true');
  check(status.replacementFrac === 1.0, '(C21) status.replacementFrac must be 1.0');
  check(status.vatRate === 0.25, '(C21) status.vatRate must be 0.25');
  check(status.instrumentsReplaced.length > 0, '(C21) status must list replaced instruments');
  check(status.preStateKeys.indexOf('individual_income') >= 0, '(C21) preState must include individual_income');
  console.log('(C21) Tax replacement status detail: OK');
}

/* ---------- (C22) Determinism and finite-value checks ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 100 } };
  st.turn = 1;
  FE.syncVATReplacementFromAct(st);

  var agg = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, 1, 1);
  check(Number.isFinite(agg.totalNetRevenue), '(C22) totalNetRevenue must be finite');
  check(Number.isFinite(agg.totalGrossRevenue), '(C22) totalGrossRevenue must be finite');
  check(agg.totalNetRevenue >= 0, '(C22) totalNetRevenue must be nonnegative');

  // Every numeric diagnostic must remain finite; disabled/replaced instruments
  // must expose explicit zero detail fields rather than scaled undefined NaNs.
  Object.keys(agg.byInstrument).forEach(function (id) {
    var r = agg.byInstrument[id];
    Object.keys(r).forEach(function (field) {
      if (typeof r[field] === 'number') {
        check(Number.isFinite(r[field]), '(C22) ' + id + '.' + field + ' must be finite');
      }
    });
    if (id !== 'vat') {
      ['deductions','credits','avoidance','complianceLoss'].forEach(function (field) {
        check(r[field] === 0, '(C22) replaced ' + id + '.' + field + ' must be exactly zero');
      });
    }
  });

  // Same inputs must produce same outputs (determinism)
  var agg2 = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, 1, 1);
  check(JSON.stringify(agg) === JSON.stringify(agg2), '(C22) aggregateTaxRevenue must be deterministic');
  console.log('(C22) Determinism and finite checks: OK');
}

/* ---------- (C23) Super PAC: repeated receipts eventually reject ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.superPACs = FE.initSuperPAC();
  var created = FE.createSuperPAC(st, 'SpamTest PAC', 0);
  var pacId = created.pac.id;
  st.year = 2024;

  var okCount = 0;
  for (var i = 0; i < 10; i++) {
    var r = FE.receiveSuperPACReceipt(st, pacId, 30, 'corporate');
    if (r.ok) okCount++;
  }
  check(okCount === 8, '(C23) only 8 of 10 $30M receipts should succeed (8×30=240 < 250, 9th would be 270 > 250), got ' + okCount);
  check(st.superPACs.committees[0].balance === 240, '(C23) final balance must be 240, got ' + st.superPACs.committees[0].balance);
  console.log('(C23) Repeated PAC receipt rejection: OK (succeeded ' + okCount + '/10)');
}

/* ---------- (C24) Treasury: debt issuance year cap reset ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.gdp_nominal = 20000;
  st.currentPeriod = { year: 2024, periodIndex: 0, cadence: 'quarterly' };
  st.financeAccounts.treasury.debtStock = 0;

  // Issue up to near annual cap
  FE.issueTreasuryDebt(st, 400000); // $400B
  FE.issueTreasuryDebt(st, 90000);  // $90B more = $490B total
  var blocked = FE.issueTreasuryDebt(st, 20000); // $20B more would exceed $500B
  check(!blocked.ok, '(C24) annual cap must block in same year');

  // Next year: cap resets
  st.currentPeriod = { year: 2025, periodIndex: 0, cadence: 'quarterly' };
  var nextYear = FE.issueTreasuryDebt(st, 100000);
  check(nextYear.ok, '(C24) debt issuance must succeed in next year');
  console.log('(C24) Treasury annual debt cap reset: OK');
}

/* ---------- (C25) Integration: baseline aggregateTaxRevenue total and units ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  var gdp = st.gdp_nominal || 14608;
  var agg = FE.aggregateTaxRevenue(st.taxState, gdp, 1, 1);
  console.log('(C25) Baseline aggregateTaxRevenue at $' + f(gdp, 0) + 'bn GDP:');
  console.log('      totalGrossRevenue=' + f(agg.totalGrossRevenue, 1) + 'bn');
  console.log('      totalNetRevenue=' + f(agg.totalNetRevenue, 1) + 'bn');
  console.log('      totalDedicated=' + f(agg.totalDedicated, 1) + 'bn');
  Object.keys(agg.byInstrument).forEach(function (id) {
    console.log('      ' + id + ': gross=' + f(agg.byInstrument[id].grossRevenue, 1) + ' net=' + f(agg.byInstrument[id].netRevenue, 1));
  });
  check(agg.totalNetRevenue > 0, '(C25) baseline totalNetRevenue must be positive');
  check(agg.totalNetRevenue < gdp, '(C25) baseline totalNetRevenue must be less than GDP');
  console.log('(C25) Baseline revenue documented (units: $bn)');
}

/* ---------- (C26) Treasury debt ceiling uses authoritative st.debt_bn ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.gdp_nominal = 10000; // $10T GDP
  st.debt_bn = 24000; // $24T debt = 240% of GDP
  st.financeAccounts.treasury.debtStock = 0; // Treasury-issued tracking starts at 0

  var issue = FE.issueTreasuryDebt(st, 2000000); // $2T more would hit 260%
  check(!issue.ok, '(C26) debt issuance must be blocked by total debt ceiling even when treasury.debtStock is zero');
  check(st.financeAccounts.treasury.debtStock === 0, '(C26) treasury debtStock must remain 0 on rejection');
  check(st.debt_bn === 24000, '(C26) authoritative debt must not change on rejection');

  // Smaller issuance within room should succeed
  var issue2 = FE.issueTreasuryDebt(st, 500000); // $500B more = 245%
  check(issue2.ok, '(C26) debt issuance within room must succeed');
  check(st.financeAccounts.treasury.debtStock === 500000, '(C26) treasury debtStock must track issued amount');
  check(st.debt_bn === 24500, '(C26) authoritative debt must increase by issued $500bn');
  console.log('(C26) Treasury debt ceiling uses authoritative debt: OK');
}

/* ---------- (C27) VAT transition cost is booked as a one-time ledger entry ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol = { tax: { value: 50 } };
  st.turn = 1;
  st.elapsedYears = 0.25;

  var sync = FE.syncVATReplacementFromAct(st);
  check(sync.ok, '(C27) sync must succeed');
  check(st.taxState._vatReplacement.transitionCostCharged, '(C27) transition cost must be charged');
  check(st.taxState._vatReplacement.transitionCostAmount > 0, '(C27) transition cost amount must be positive');

  var entries = st.ledger.entries.filter(function (e) { return e.sourceId === 'vat_replacement'; });
  check(entries.length === 1, '(C27) exactly one VAT transition ledger entry must exist');
  var entry = entries[0];
  check(entry.entryType === 'outlay', '(C27) entry must be an outlay');
  check(entry.amountModel.kind === 'oneTime', '(C27) entry must be oneTime');
  check(entry.amountModel.value > 0, '(C27) entry value must be positive');
  check(entry.timing.rampYears === (FD.TAX_MAP.vat.transitionCostYears || 3), '(C27) rampYears must match scenario');

  // Re-sync must not add another entry
  st.turn = 2;
  FE.syncVATReplacementFromAct(st);
  var entries2 = st.ledger.entries.filter(function (e) { return e.sourceId === 'vat_replacement'; });
  check(entries2.length === 1, '(C27) no duplicate entry on re-sync');

  // computeLedgerTotals should reflect a period-sized portion
  var led = FE.computeLedgerTotals(st.ledger, st.gdp_nominal, 0.25, st);
  check(led.outlays > 0, '(C27) ledger outlays must be positive');
  var expectedAnnual = entry.amountModel.value / entry.timing.rampYears;
  var expectedPeriod = expectedAnnual * 0.25;
  check(Math.abs(led.outlays - expectedPeriod) < 0.01, '(C27) period outlay must be annual * dtYears, expected ' + expectedPeriod + ' got ' + led.outlays);
  console.log('(C27) VAT transition cost ledger booking: OK');
}

/* ---------- (C28) oneTime ledger cadence and expiry ---------- */
{
  var ledger = FE.initLedger();
  var st = { turn: 1, elapsedYears: 0 };
  var e = FE.ledgerEntry(ledger, 'test', 'outlay', 'test', { kind: 'oneTime', value: 400 }, { rampYears: 1, startElapsedYears: 0 }, null, st);
  FE.addLedgerEntry(ledger, e);

  var t1 = FE.computeLedgerTotals(ledger, 1000, 0.25, st);
  check(Math.abs(t1.outlays - 100) < 0.01, '(C28) period outlay must be 400/1*0.25 = 100, got ' + t1.outlays);

  st.elapsedYears = 1.0;
  // Without tickBoundary, preview must stay pure (no expiry)
  var t2preview = FE.computeLedgerTotals(ledger, 1000, 0.25, st);
  check(t2preview.outlays === 0, '(C28) preview outlay must be zero after ramp expires, got ' + t2preview.outlays);
  check(e.active, '(C28) preview must not mutate entry');

  // With tickBoundary, entry expires
  var t2tick = FE.computeLedgerTotals(ledger, 1000, 0.25, st, { tickBoundary: true });
  check(t2tick.outlays === 0, '(C28) tick outlay must be zero after ramp expires, got ' + t2tick.outlays);
  check(!e.active, '(C28) entry must be deactivated at tick boundary');

  // Without state, no auto-expiry (backward compat)
  var ledger2 = FE.initLedger();
  var e2 = FE.ledgerEntry(ledger2, 'test', 'outlay', 'test', { kind: 'oneTime', value: 400 }, { rampYears: 1, startElapsedYears: 0 }, null, st);
  FE.addLedgerEntry(ledger2, e2);
  var t3 = FE.computeLedgerTotals(ledger2, 1000, 0.25);
  check(Math.abs(t3.outlays - 100) < 0.01, '(C28) without st, outlay still scales by dtYears');
  console.log('(C28) oneTime cadence and expiry: OK');
}

/* ---------- (C29) Integration: VAT transition cost hits budget/deficit/debt once ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true, house: 250, senate: 60, governors: 30 };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.gdp_nominal = 25000;
  st.gdp_level = 25000;
  st.priceIndex = 1.0;
  st.pol.tax.value = 50;

  // Baseline before VAT (compute at the same GDP the turn will use)
  var base = ENGINE.computeBudget(st, {}, 0);
  var baseLedgerOut = base.ledger_outlays_bn;

  // Advance one turn: VAT sync + budget + debt + treasury reconciliation
  ENGINE.advanceTurn(st);

  var after = ENGINE.computeBudget(st, {}, 0);
  var afterLedgerOut = after.ledger_outlays_bn;
  var afterDebt = st.debt_bn;

  // Ledger should contain exactly one VAT transition entry
  var vatEntries = st.ledger.entries.filter(function (e) { return e.sourceId === 'vat_replacement'; });
  check(vatEntries.length === 1, '(C29) exactly one VAT transition entry after first turn');
  var tcValue = vatEntries[0].amountModel.value;
  var tcRamp = vatEntries[0].timing.rampYears;

  // The ledger outlay should be a period-sized slice of the transition cost
  var dt = st.currentPeriod ? st.currentPeriod.dtYears : 0.25;
  var expectedSlice = (tcValue / tcRamp) * dt;
  check(Math.abs(afterLedgerOut - expectedSlice) < 0.1, '(C29) ledger outlays must equal transition cost slice, expected ' + expectedSlice + ', got ' + afterLedgerOut);
  check(afterLedgerOut > baseLedgerOut, '(C29) ledger outlays must increase after transition cost');
  // Debt must have increased because the deficit included the transition cost
  check(afterDebt > 0, '(C29) debt must be positive after turn');

  // Treasury should reflect the deficit (net cash flow = revenue - outlays = -deficit)
  if (st.financeAccounts && st.financeAccounts.treasury) {
    var tbal = st.financeAccounts.treasury.balance;
    check(tbal < 0, '(C29) treasury balance must be negative after deficit-funded turn');
  }

  console.log('(C29) VAT transition cost hits budget/deficit/debt: OK');
}

/* ---------- (C30) Integration: no post-expiry impact ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true, house: 250, senate: 60, governors: 30 };
  st.opposition = { active: false };
  FE.establishTreasury(st);
  st.gdp_nominal = 25000;
  st.pol.tax.value = 50;

  // Advance enough turns to exhaust the ramp (default 3 years ≈ 12 quarterly turns)
  var baseOut = null, baseDef = null;
  for (var i = 0; i < 14; i++) {
    ENGINE.advanceTurn(st);
    if (i === 0) {
      baseOut = ENGINE.computeBudget(st, {}, 0).outlays_bn;
      baseDef = ENGINE.computeBudget(st, {}, 0).deficit_bn;
    }
  }

  // After ramp expiry, the VAT transition entry should be inactive
  var vatEntries = st.ledger.entries.filter(function (e) { return e.sourceId === 'vat_replacement'; });
  check(vatEntries.length === 1, '(C30) one entry remains');
  check(!vatEntries[0].active, '(C30) entry must be inactive after ramp expires');

  // Budget should no longer include the transition cost
  var final = ENGINE.computeBudget(st, {}, 0);
  var finalOut = final.outlays_bn;
  var finalDef = final.deficit_bn;
  // The final outlays should be back to approximately the baseline (allowing for
  // other turn-to-turn dynamics, the ledger contribution must be zero).
  check(final.ledger_outlays_bn === 0, '(C30) ledger outlays must be zero after expiry, got ' + final.ledger_outlays_bn);
  console.log('(C30) No post-expiry impact: OK');
}

/* ---------- (C31) Integration: cadence conservation (total delivered = value) ---------- */
{
  var cadences = ['quarterly', 'monthly', 'weekly'];
  cadences.forEach(function (cad) {
    // Create game with the requested cadence so dt values are authentic
    var st = ENGINE.createGame(null, null, { cadence: cad });
    FE.migrateState(st);
    st.party = { president: true, house: 250, senate: 60, governors: 30 };
    st.opposition = { active: false };
    FE.establishTreasury(st);
    st.gdp_nominal = 25000;
    st.gdp_level = 25000;
    st.priceIndex = 1.0;
    st.pol.tax.value = 50;

    var delivered = 0;
    var rampYears = FD.TAX_MAP.vat.transitionCostYears || 3;
    // Run enough turns to cover rampYears + buffer (weekly ≈ 170, monthly ≈ 40, quarterly ≈ 14)
    var maxTurns = cad === 'weekly' ? 200 : (cad === 'monthly' ? 50 : 18);
    for (var i = 0; i < maxTurns; i++) {
      ENGINE.advanceTurn(st);
      var after = ENGINE.computeBudget(st, {}, 0);
      // Sum the full-precision ledger contribution directly from the budget object
      var slice = after.ledger_outlays_bn;
      delivered += slice;
      // Stop once the entry is inactive and a full clean period has passed
      var vatEntries = st.ledger.entries.filter(function (e) { return e.sourceId === 'vat_replacement'; });
      if (vatEntries.length && !vatEntries[0].active) {
        // One more turn to ensure no residual
        if (i < maxTurns - 1) {
          ENGINE.advanceTurn(st);
          var after2 = ENGINE.computeBudget(st, {}, 0);
          delivered += after2.ledger_outlays_bn;
        }
        break;
      }
    }

    var tc = st.taxState._vatReplacement.transitionCostAmount;
    var diff = Math.abs(delivered - tc);
    // With full-precision authoritative accounting, the accumulated delivered amount
    // must equal the authored value within floating-point epsilon (~1e-9 per period).
    check(diff < 0.001, '(C31) cadence=' + cad + ' delivered=' + delivered + ' vs value=' + tc + ' diff=' + diff);
    console.log('(C31) Cadence conservation (' + cad + '): delivered=' + delivered + ' vs value=' + tc + ' diff=' + diff);
  });
}

/* ---------- (C32) Preview purity: repeated computeBudget does not expire/mutate ledger ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.gdp_nominal = 25000;
  st.pol.tax.value = 50;
  FE.syncVATReplacementFromAct(st);

  var vatEntry = st.ledger.entries.find(function (e) { return e.sourceId === 'vat_replacement'; });
  check(vatEntry && vatEntry.active, '(C32) entry must start active');

  // Call computeBudget multiple times without advancing turns
  var r1 = ENGINE.computeBudget(st, {}, 0);
  var r2 = ENGINE.computeBudget(st, {}, 0);
  var r3 = ENGINE.computeBudget(st, {}, 0);

  check(vatEntry.active, '(C32) entry must still be active after preview calls');
  check(Math.abs(r1.outlays_bn - r2.outlays_bn) < 1e-9, '(C32) repeated preview must give identical outlays');
  check(Math.abs(r2.outlays_bn - r3.outlays_bn) < 1e-9, '(C32) repeated preview must give identical outlays');
  check(Math.abs(r1.ledger_outlays_bn - r2.ledger_outlays_bn) < 1e-9, '(C32) ledger outlays must be identical across previews');
  console.log('(C32) Preview purity: OK');
}

/* ---------- (C33) Sub-year one-time entry: exact delivery and expiry ---------- */
{
  // A sub-year ramp (0.25 years) should deliver the full value in a single quarter
  // and expire cleanly at the next tick boundary.
  var ledger = FE.initLedger();
  var st = { turn: 1, elapsedYears: 0 };
  var e = FE.ledgerEntry(ledger, 'subyear', 'outlay', 'test',
    { kind: 'oneTime', value: 100 },
    { rampYears: 0.25, startElapsedYears: 0 },
    null, st);
  FE.addLedgerEntry(ledger, e);

  // First period (dt = 0.25) fully overlaps the 0.25-year ramp
  var t1 = FE.computeLedgerTotals(ledger, 1000, 0.25, st);
  check(Math.abs(t1.outlays - 100) < 1e-9, '(C33) sub-year ramp must deliver full value in one period, got ' + t1.outlays);

  // Tick boundary: entry expires
  st.elapsedYears = 0.25;
  var t2 = FE.computeLedgerTotals(ledger, 1000, 0.25, st, { tickBoundary: true });
  check(t2.outlays === 0, '(C33) outlay must be zero after expiry, got ' + t2.outlays);
  check(!e.active, '(C33) entry must be inactive after tick-boundary expiry');

  // A 0.5-year ramp across two 0.25-year periods should deliver exactly 50 per period
  var ledger2 = FE.initLedger();
  var st2 = { turn: 1, elapsedYears: 0 };
  var e2 = FE.ledgerEntry(ledger2, 'halfyear', 'outlay', 'test',
    { kind: 'oneTime', value: 100 },
    { rampYears: 0.5, startElapsedYears: 0 },
    null, st2);
  FE.addLedgerEntry(ledger2, e2);

  var t3 = FE.computeLedgerTotals(ledger2, 1000, 0.25, st2);
  check(Math.abs(t3.outlays - 50) < 1e-9, '(C33) half-year ramp period 1 must deliver 50, got ' + t3.outlays);

  st2.elapsedYears = 0.25;
  var t4 = FE.computeLedgerTotals(ledger2, 1000, 0.25, st2, { tickBoundary: true });
  check(Math.abs(t4.outlays - 50) < 1e-9, '(C33) half-year ramp period 2 must deliver 50, got ' + t4.outlays);

  st2.elapsedYears = 0.5;
  var t5 = FE.computeLedgerTotals(ledger2, 1000, 0.25, st2, { tickBoundary: true });
  check(t5.outlays === 0, '(C33) half-year ramp must be zero after 2 periods, got ' + t5.outlays);
  check(!e2.active, '(C33) half-year entry must be inactive after 2 periods');

  console.log('(C33) Sub-year one-time entry: OK');
}

/* ---------- Summary ---------- */
console.log('\n=== Fiscal Corrections Test Summary ===');
if (failures.length) {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function (m) { console.log('  ✗ ' + m); });
  process.exit(1);
} else {
  console.log('All fiscal correction checks passed ✔');
  process.exit(0);
}
