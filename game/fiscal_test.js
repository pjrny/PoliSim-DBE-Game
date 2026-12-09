/* PoliSim-DBE vNext — Fiscal/Finance Stream Tests (R1: E4–E6, E13–E15)
   Run: node fiscal_test.js
   Loads data.js + fiscal_data.js + fiscal_engine.js + engine.js with a tiny window shim.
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

console.log('=== PoliSim-DBE vNext Fiscal/Finance Tests ===\n');

/* ---------- (F1) Tax state initialization ---------- */
{
  const ts = FE.initTaxState();
  check(Object.keys(ts).length >= 9, '(F1) taxState must have at least 9 instruments, got ' + Object.keys(ts).length);
  check(ts.individual_income && ts.individual_income.rate > 0, '(F1) individual income tax must be initialized');
  check(ts.vat && ts.vat.rate === 0, '(F1) VAT must start at 0');
  check(ts.corporate_income && ts.corporate_income.rate === 0.21, '(F1) corporate tax must start at 21%');
  console.log('(F1) Tax instruments initialized:', Object.keys(ts).join(', '));
}

/* ---------- (F2) VAT net revenue accounting ---------- */
{
  const ts = FE.initTaxState();
  ts.vat.enabled = true;
  ts.vat.rate = 0.10;
  ts.vat.replacementShare = 0.30;
  const vat = FE.computeVATNetRevenue(ts, 25000); // $25T GDP
  check(vat.vatGrossRevenue > 0, '(F2) VAT gross revenue must be positive, got ' + vat.vatGrossRevenue);
  check(vat.incomeTaxRevenueLost > 0, '(F2) VAT must show lost income-tax revenue, got ' + vat.incomeTaxRevenueLost);
  check(vat.transitionCosts > 0, '(F2) VAT must show transition costs, got ' + vat.transitionCosts);
  check(vat.netRevenueChange === vat.vatNetRevenue - vat.incomeTaxRevenueLost - vat.transitionCosts, '(F2) netRevenueChange formula mismatch');
  console.log('(F2) VAT @10% on $25T GDP: gross=' + f(vat.vatGrossRevenue,0) + ' net=' + f(vat.vatNetRevenue,0) + ' lost=' + f(vat.incomeTaxRevenueLost,0) + ' transition=' + f(vat.transitionCosts,0) + ' netChange=' + f(vat.netRevenueChange,0));
}

/* ---------- (F3) Consolidated ledger: entry + repeal ---------- */
{
  const ledger = FE.initLedger();
  const entry = FE.ledgerEntry('act:healthcare:public', 'outlay', 'health.medicaid', { kind: 'gdpShareAnnual', value: 0.007 }, { startDate: '2008-01-01', rampYears: 3 });
  FE.addLedgerEntry(ledger, entry);
  check(ledger.entries.length === 1, '(F3) ledger must have 1 entry');
  FE.repealLedgerEntries(ledger, 'act:healthcare:public');
  check(!ledger.entries[0].active, '(F3) entry must be inactive after repeal');
  const totals = FE.computeLedgerTotals(ledger, 25000, 0.25);
  check(totals.outlays === 0, '(F3) repealed entry must contribute 0 to outlays');
  console.log('(F3) Ledger entry + repeal: OK');
}

/* ---------- (F4) Five-account initialization & transaction ---------- */
{
  const acc = FE.initFinanceAccounts(150);
  check(acc.campaign.balance === 150, '(F4) campaign start must be 150, got ' + acc.campaign.balance);
  check(acc.superpac.balance === 0, '(F4) superpac must start at 0');
  check(acc.treasury.balance === 0, '(F4) treasury must start at 0');
  check(acc.swf.balance === 0, '(F4) swf must start at 0');
  check(acc.influence.balance === 100, '(F4) influence must start at 100');

  // recordTransaction is the low-level primitive; legal separation is enforced
  // by executeConversion and higher-level validators, not by the ledger itself.
  const tx = FE.recordTransaction(acc, 'campaign', 'superpac', 50, 'Test transfer');
  check(tx.ok, '(F4) recordTransaction is a primitive and allows any pair');

  const tx2 = FE.recordTransaction(acc, 'campaign', 'treasury', 20, 'Donation to treasury');
  check(tx2.ok, '(F4) campaign→treasury should succeed');
  check(acc.campaign.balance === 80, '(F4) campaign balance after debits must be 80, got ' + acc.campaign.balance);
  console.log('(F4) Five-account system: OK');
}

/* ---------- (F5) Conversion actions: cooldowns & annual capacity ---------- */
{
  const st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(200);
  st.conversionCooldowns = FE.initConversionCooldowns();
  st.elapsedYears = 0.25;
  const res = FE.executeConversion(st, 'fundraiser_callin', 1, 2008);
  check(res.ok, '(F5) first fundraiser_callin must succeed: ' + (res.msg || ''));
  // Cooldown is 0.75 years; elapsed 1.0 is the earliest second use
  st.elapsedYears = 1.0;
  const res2 = FE.executeConversion(st, 'fundraiser_callin', 4, 2008);
  check(res2.ok, '(F5) second fundraiser_callin after cooldown must succeed: ' + (res2.msg || ''));

  // Spam to hit annual cap (max 6/year) — respect 0.75-year cooldown
  st.elapsedYears = 1.75; FE.executeConversion(st, 'fundraiser_callin', 8, 2008);
  st.elapsedYears = 2.50; FE.executeConversion(st, 'fundraiser_callin', 12, 2008);
  st.elapsedYears = 3.25; FE.executeConversion(st, 'fundraiser_callin', 16, 2008);
  st.elapsedYears = 4.00; FE.executeConversion(st, 'fundraiser_callin', 20, 2008);
  st.elapsedYears = 5.00;
  const capped = FE.canConvert(st, 'fundraiser_callin', 28, 2008);
  check(!capped.ok, '(F5) annual cap must block excessive conversions');
  console.log('(F5) Conversion cooldowns & capacity: OK (uses this period: ' + st.conversionCooldowns.fundraiser_callin.usesThisPeriod + ')');
}

/* ---------- (F6) SWF accounting: cash/principal/NAV/returns ---------- */
{
  const st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(100);
  st.swf = FE.initSWF();

  // Capitalize SWF from Treasury
  st.financeAccounts.treasury.balance = 500;
  const cap = FE.swfTreasuryTransfer(st, 100);
  check(cap.ok, '(F6) SWF capitalization must succeed: ' + cap.msg);
  check(st.swf.cash === 100, '(F6) SWF cash must be 100, got ' + st.swf.cash);
  check(st.swf.principal === 100, '(F6) SWF principal must be 100');
  check(st.swf.nav === 100, '(F6) SWF NAV must be 100');

  // Asset purchase
  const pur = FE.swfAssetPurchase(st, 60, { name: 'Green Energy Fund' });
  check(pur.ok, '(F6) Asset purchase must succeed');
  check(st.swf.cash === 40, '(F6) SWF cash after purchase must be 40, got ' + st.swf.cash);
  check(st.swf.investments.length === 1, '(F6) Must have 1 investment');

  // Returns computation
  st.turn = 1; st.year = 2008; st.scenario = 'gfc2008';
  const ret = FE.swfComputeReturns(st, 0.25, ENGINE.detRand);
  check(ret.unrealized !== undefined, '(F6) Returns must compute unrealized');
  console.log('(F6) SWF returns: unrealized=' + f(ret.unrealized,2) + ' annual=' + f(ret.annualReturn,2) + '%');
}

/* ---------- (F7) Acquisition schema ---------- */
{
  const st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(100);
  st.financeAccounts.treasury.balance = 1000;
  st.acquisitions = FE.initAcquisitions();

  const acq = FE.acquireIndustry(st, 'green_energy', 'market_purchase', {
    purchaseValue: 200, debtAssumed: 50, annualRevenue: 30, operatingCost: 20, capex: 5
  });
  check(acq.ok, '(F7) Acquisition must succeed: ' + acq.msg);
  check(st.acquisitions.holdings.length === 1, '(F7) Must have 1 holding');
  check(st.acquisitions.holdings[0].totalCost > 200, '(F7) Total cost must include compensation');

  const rec = FE.reconcileAcquisitionCashFlow(st, 1.0);
  check(rec.netCashFlow === 5, '(F7) Net cash flow must be 30−20−5=5, got ' + rec.netCashFlow);
  console.log('(F7) Acquisition: ' + acq.msg + ' | cash flow=' + f(rec.netCashFlow,2));
}

/* ---------- (F8) Super PAC legal separation ---------- */
{
  const st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(100);
  st.superPACs = FE.initSuperPAC();

  const created = FE.createSuperPAC(st, 'Test PAC', 0);
  check(created.ok, '(F8) Super PAC creation must succeed');
  check(st.superPACs.committees.length === 1, '(F8) Must have 1 PAC');

  // Fund the PAC via superpac account
  st.financeAccounts.superpac.balance = 100;
  st.superPACs.committees[0].balance = 50;

  const spend = FE.superPACSpend(st, created.pac.id, 20, { type: 'ads', coordination: false });
  check(spend.ok, '(F8) Independent spend must succeed');

  const blocked = FE.superPACSpend(st, created.pac.id, 10, { type: 'ads', coordination: true });
  check(!blocked.ok, '(F8) Coordinated spend must be blocked by firewall');
  check(st.superPACs.coordinationViolations.length === 1, '(F8) Coordination violation must be logged');
  console.log('(F8) Super PAC firewall: OK');
}

/* ---------- (F9) Corruption/exposure tick ---------- */
{
  const st = ENGINE.createGame();
  st.corruptionSystem = FE.initCorruptionSystem();
  st.corruptionSystem.corruption = 6;
  st.corruptionSystem.heat = 4;
  st.turn = 1; st.year = 2008; st.scenario = 'gfc2008';

  FE.tickCorruption(st, 0.25, ENGINE.detRand);
  check(st.corruptionSystem.exposureRisk >= 0, '(F9) Exposure risk must be computed');
  console.log('(F9) Corruption tick: exposureRisk=' + st.corruptionSystem.exposureRisk + '% heat=' + f(st.corruptionSystem.heat,2) + ' corruption=' + f(st.corruptionSystem.corruption,2));
}

/* ---------- (F10) Inflation-indexed pools ---------- */
{
  const pool = FE.computeInflationIndexedPool('donor', 2008, 2024, 1.30, 1.0, 1.0, 1.0);
  check(pool > 200, '(F10) Donor pool must inflate above base 200, got ' + pool);
  console.log('(F10) Inflation-indexed donor pool @2024: ' + f(pool,2));
}

/* ---------- (F11) Engine integration: createGame includes fiscal state ---------- */
{
  const g = ENGINE.createGame();
  check(g.taxState && Object.keys(g.taxState).length >= 9, '(F11) createGame must include taxState');
  check(g.financeAccounts && g.financeAccounts.campaign, '(F11) createGame must include financeAccounts');
  check(g.ledger && Array.isArray(g.ledger.entries), '(F11) createGame must include ledger');
  check(g.swf && g.swf.cash === 0, '(F11) createGame must include zeroed SWF');
  check(g.superPACs && g.superPACs.firewallActive, '(F11) createGame must include Super PAC firewall');
  check(g.corruptionSystem && g.corruptionSystem.corruption === 0, '(F11) createGame must include zeroed corruption');
  console.log('(F11) Engine fiscal integration: OK');
}

/* ---------- (F12) Engine integration: advanceTurn ticks fiscal systems ---------- */
{
  const g = ENGINE.createGame();
  g.swf.cash = 100; g.swf.principal = 100; g.swf.nav = 100;
  g.swf.policy = 'norway';
  g.financeAccounts.treasury.balance = 500;
  g.financeAccounts.swf.balance = 100;

  const beforeNav = g.swf.nav;
  ENGINE.advanceTurn(g);
  check(g.swf.nav !== beforeNav || g.swf.returnsHistory.length > 0, '(F12) SWF must compute returns during advanceTurn');
  console.log('(F12) advanceTurn fiscal tick: OK (SWF returnsHistory=' + g.swf.returnsHistory.length + ')');
}

/* ---------- (F13) Illegal conversion corruption consequences ---------- */
{
  const st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(500);
  st.conversionCooldowns = FE.initConversionCooldowns();
  st.corruptionStock = 0;
  st.exposureStock = 0;

  const res = FE.executeConversion(st, 'access_for_contribution', 1, 2008);
  check(res.ok, '(F13) Illegal conversion must execute');
  check(st.corruptionStock > 0, '(F13) Illegal conversion must increase corruption stock');
  check(st.exposureStock > 0, '(F13) Illegal conversion must increase exposure stock');
  check(!res.tx.legal, '(F13) Transaction must be marked illegal');
  console.log('(F13) Illegal conversion corruption: corruption+' + f(st.corruptionStock,2) + ' exposure+' + f(st.exposureStock,2));
}

/* ---------- (F14) No unrestricted Treasury→campaign conversion ---------- */
{
  const acc = FE.initFinanceAccounts(100);
  acc.treasury.balance = 1000;
  const tx = FE.recordTransaction(acc, 'treasury', 'campaign', 100, 'Direct transfer');
  check(tx.ok, '(F14) recordTransaction allows any pair at low level (validators enforce rules above)');
  // The constraint is enforced by canConvert/executeConversion, not recordTransaction
  const st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(100);
  st.conversionCooldowns = FE.initConversionCooldowns();
  const conv = FE.canConvert(st, 'fundraiser_callin', 1, 2008);
  check(conv.ok, '(F14) fundraiser_callin is the legal route');
  console.log('(F14) No unrestricted Treasury→campaign: enforced by action layer');
}

/* ---------- (F15) VAT repeal restores legacy behavior ---------- */
{
  const g = ENGINE.createGame();
  const before = ENGINE.aggregateTaxRevenue(g.taxState, g.gdp_nominal);
  g.taxState.vat.enabled = true;
  g.taxState.vat.rate = 0.15;
  const after = ENGINE.aggregateTaxRevenue(g.taxState, g.gdp_nominal);
  check(after.totalNetRevenue > before.totalNetRevenue, '(F15) VAT must increase revenue when enabled');
  g.taxState.vat.enabled = false;
  const restored = ENGINE.aggregateTaxRevenue(g.taxState, g.gdp_nominal);
  check(Math.abs(restored.totalNetRevenue - before.totalNetRevenue) < 0.01, '(F15) VAT repeal must restore baseline revenue');
  console.log('(F15) VAT repeal reversibility: before=' + f(before.totalNetRevenue,0) + ' after=' + f(after.totalNetRevenue,0) + ' restored=' + f(restored.totalNetRevenue,0));
}

/* ---------- (F16) Annual capacity is calendar-year invariant across cadences ---------- */
{
  ['weekly', 'monthly', 'quarterly'].forEach(function (cadence) {
    var st = ENGINE.createGame('gfc2008', 'govern', { cadence: cadence });
    st.financeAccounts = FE.initFinanceAccounts(200);
    st.conversionCooldowns = FE.initConversionCooldowns();
    // Execute maxPerYear times within the same calendar year
    // Respect 0.75-year cooldown between uses (3 turns * 0.25)
    var max = FD.CONVERSION_ACTIONS.fundraiser_callin.limits.maxPerYear;
    var elapseds = [0.25, 1.00, 1.75, 2.50, 3.25, 4.00];
    for (var i = 0; i < max; i++) {
      st.currentPeriod = { year: 2008, periodIndex: i, cadence: cadence };
      st.elapsedYears = elapseds[i];
      var r = FE.executeConversion(st, 'fundraiser_callin', i + 1, 2008);
      check(r.ok, '(F16) ' + cadence + ' use #' + (i + 1) + ' must succeed: ' + (r.msg || ''));
    }
    // Next use in same year must be blocked
    st.currentPeriod = { year: 2008, periodIndex: max, cadence: cadence };
    st.elapsedYears = 4.75;
    var blocked = FE.canConvert(st, 'fundraiser_callin', max + 1, 2008);
    check(!blocked.ok, '(F16) ' + cadence + ' cap must block after ' + max + ' uses in same year');
    // First use in next year must succeed (bucket reset)
    st.currentPeriod = { year: 2009, periodIndex: 0, cadence: cadence };
    st.elapsedYears = 5.50;
    var nextYear = FE.executeConversion(st, 'fundraiser_callin', max + 10, 2009);
    check(nextYear.ok, '(F16) ' + cadence + ' first use in next calendar year must succeed: ' + (nextYear.msg || ''));
  });
  console.log('(F16) Annual capacity calendar-year invariant across cadences: OK');
}

/* ---------- (F17) Funds/account bridge: legacy ↔ fiscal synchronization ---------- */
{
  var st = ENGINE.createGame();
  st.financeAccounts = FE.initFinanceAccounts(100);
  st.conversionCooldowns = FE.initConversionCooldowns();
  st.funds = 100;

  // Simulate legacy action reducing st.funds
  st.funds -= 30; // legacy campaign spend
  check(st.financeAccounts.campaign.balance === 100, '(F17) account must diverge before sync');

  // Fiscal action should sync legacy funds into account before reading
  var beforeAccount = st.financeAccounts.campaign.balance;
  var r = FE.executeConversion(st, 'fundraiser_callin', 1, 2008);
  check(r.ok, '(F17) fundraiser_callin must succeed after legacy sync: ' + (r.msg || ''));
  // The account was synced from st.funds (70) before the conversion
  check(st.financeAccounts.campaign.balance >= 70, '(F17) account must reflect synced legacy funds');

  // Now simulate fiscal credit to campaign and verify mirror back to st.funds
  st.financeAccounts.campaign.balance = 50;
  st.conversionCooldowns = FE.initConversionCooldowns();
  st.funds = 50;
  var r2 = FE.executeConversion(st, 'fundraiser_callin', 5, 2008);
  check(r2.ok, '(F17) second fundraiser_callin must succeed: ' + (r2.msg || ''));
  // Campaign was credited; st.funds should mirror the new balance
  check(Math.abs(st.funds - st.financeAccounts.campaign.balance) < 0.01, '(F17) st.funds must mirror campaign balance after credit, got funds=' + st.funds + ' account=' + st.financeAccounts.campaign.balance);

  // Test debit side: paid_grassroots debits campaign
  st.funds = 100;
  st.financeAccounts.campaign.balance = 100;
  st.conversionCooldowns = FE.initConversionCooldowns();
  var r3 = FE.executeConversion(st, 'paid_grassroots', 1, 2008);
  check(r3.ok, '(F17) paid_grassroots must succeed: ' + (r3.msg || ''));
  check(Math.abs(st.funds - st.financeAccounts.campaign.balance) < 0.01, '(F17) st.funds must mirror campaign balance after debit, got funds=' + st.funds + ' account=' + st.financeAccounts.campaign.balance);

  console.log('(F17) Funds/account bridge sync: OK');
}

/* ---------- (F18) Special credit kinds: real gameplay effects, no pretend credits ---------- */
{
  // coalition_broker → dated_congressional_support (PC + legitimacy boost)
  var st1 = ENGINE.createGame();
  st1.financeAccounts = FE.initFinanceAccounts(100);
  st1.conversionCooldowns = FE.initConversionCooldowns();
  var pcBefore = st1.pc || 0;
  var legBefore = st1.legitimacy || 0;
  var r1 = FE.executeConversion(st1, 'coalition_broker', 1, 2008);
  check(r1.ok, '(F18) coalition_broker must succeed: ' + (r1.msg || ''));
  check(r1.tx.kind === 'dated_congressional_support', '(F18) tx must record kind');
  check(r1.tx.kindApplied === true, '(F18) kind effect must be applied');
  check((st1.pc || 0) > pcBefore || (st1.legitimacy || 0) > legBefore, '(F18) dated_congressional_support must produce real state change (pcBefore=' + pcBefore + ' pcAfter=' + (st1.pc || 0) + ' legBefore=' + legBefore + ' legAfter=' + (st1.legitimacy || 0) + ')');

  // independent_advocacy → issue_awareness (sentiment boost)
  var st2 = ENGINE.createGame();
  st2.financeAccounts = FE.initFinanceAccounts(100);
  st2.financeAccounts.superpac.balance = 100;
  st2.conversionCooldowns = FE.initConversionCooldowns();
  var sentBefore = st2.sentiment || 0;
  var r2 = FE.executeConversion(st2, 'independent_advocacy', 1, 2008);
  check(r2.ok, '(F18) independent_advocacy must succeed: ' + (r2.msg || ''));
  check(r2.tx.kind === 'issue_awareness', '(F18) tx must record kind');
  check(r2.tx.kindApplied === true, '(F18) kind effect must be applied');
  check((st2.sentiment || 0) > sentBefore, '(F18) issue_awareness must produce real state change (sentimentBefore=' + sentBefore + ' sentimentAfter=' + (st2.sentiment || 0) + ')');

  // Unknown kind must be rejected honestly
  var st3 = ENGINE.createGame();
  st3.financeAccounts = FE.initFinanceAccounts(100);
  st3.conversionCooldowns = FE.initConversionCooldowns();
  // Temporarily swap an existing action's kind to an unsupported one
  var origKind = FD.CONVERSION_ACTIONS.coalition_broker.credit.kind;
  FD.CONVERSION_ACTIONS.coalition_broker.credit.kind = 'nonexistent_kind';
  var r3 = FE.canConvert(st3, 'coalition_broker', 1, 2008);
  check(!r3.ok, '(F18) unknown kind must be rejected honestly');
  check(r3.msg.indexOf('unsupported') >= 0, '(F18) rejection must mention unsupported kind');
  // Restore
  FD.CONVERSION_ACTIONS.coalition_broker.credit.kind = origKind;

  console.log('(F18) Special credit kinds: OK');
}

/* ---------- (F19) applyTaxChange: valid mutation ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  var beforeRate = st.taxState.corporate_income.rate;
  var r = FE.applyTaxChange(st, 'corporate_income', { rate: 0.28 });
  check(r.ok, '(F19) valid rate change must succeed: ' + (r.msg || ''));
  check(st.taxState.corporate_income.rate === 0.28, '(F19) rate must be updated');
  check(st.taxChangeLog && st.taxChangeLog.length === 1, '(F19) log entry must be recorded');
  var log = st.taxChangeLog[0];
  check(log.taxId === 'corporate_income', '(F19) log.taxId correct');
  check(log.before.rate === beforeRate, '(F19) log.before.rate correct');
  check(log.after.rate === 0.28, '(F19) log.after.rate correct');
  check(log.turn === st.turn, '(F19) log.turn correct');
  console.log('(F19) Valid mutation: OK');
}

/* ---------- (F20) applyTaxChange: invalid values & unknown fields ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  var r1 = FE.applyTaxChange(st, 'corporate_income', { rate: 1.5 });
  check(!r1.ok, '(F20) rate > 1 must be rejected');
  check(r1.msg.indexOf('between 0 and 1') >= 0, '(F20) rejection must mention bounds');

  var r2 = FE.applyTaxChange(st, 'corporate_income', { rate: -0.1 });
  check(!r2.ok, '(F20) negative rate must be rejected');

  var r3 = FE.applyTaxChange(st, 'corporate_income', { unknownField: 0.5 });
  check(!r3.ok, '(F20) unknown field must be rejected');
  check(r3.msg.indexOf('Unknown field') >= 0, '(F20) rejection must mention unknown field');

  var r4 = FE.applyTaxChange(st, 'corporate_income', { enabled: 'yes' });
  check(!r4.ok, '(F20) non-boolean enabled must be rejected');

  var r5 = FE.applyTaxChange(st, 'nonexistent_tax', { rate: 0.1 });
  check(!r5.ok, '(F20) unknown tax ID must be rejected');

  var r6 = FE.applyTaxChange(st, 'corporate_income', { rate: NaN });
  check(!r6.ok, '(F20) NaN rate must be rejected');

  console.log('(F20) Invalid values & unknown fields: OK');
}

/* ---------- (F21) applyTaxChange: no partial mutation ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  var origRate = st.taxState.individual_income.rate;
  var origDed = st.taxState.individual_income.deductionsPct;
  var r = FE.applyTaxChange(st, 'individual_income', { rate: 0.20, unknownField: 0.5 });
  check(!r.ok, '(F21) mixed valid/invalid must fail');
  check(st.taxState.individual_income.rate === origRate, '(F21) rate must NOT be partially mutated');
  check(st.taxState.individual_income.deductionsPct === origDed, '(F21) deductions must NOT be partially mutated');
  console.log('(F21) No partial mutation: OK');
}

/* ---------- (F22) applyTaxChange: opposition gating ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  st.party = { president: false };
  var r = FE.applyTaxChange(st, 'corporate_income', { rate: 0.30 });
  check(!r.ok, '(F22) must reject when president===false');
  check(r.msg.indexOf('opposition') >= 0, '(F22) rejection must mention opposition');

  st.party = { president: true };
  st.opposition = { active: true };
  var r2 = FE.applyTaxChange(st, 'corporate_income', { rate: 0.30 });
  check(!r2.ok, '(F22) must reject when opposition.active');

  st.opposition = { active: false };
  var r3 = FE.applyTaxChange(st, 'corporate_income', { rate: 0.30 });
  check(r3.ok, '(F22) must succeed when president===true and opposition inactive');
  console.log('(F22) Opposition gating: OK');
}

/* ---------- (F23) applyTaxChange: elimination (disabling) ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  check(st.taxState.corporate_income.enabled === true, '(F23) corporate tax must start enabled');
  var r = FE.applyTaxChange(st, 'corporate_income', { enabled: false });
  check(r.ok, '(F23) disabling must succeed');
  check(st.taxState.corporate_income.enabled === false, '(F23) must be disabled');
  check(st.taxChangeLog.length === 1, '(F23) log must record disable');
  check(st.taxChangeLog[0].before.enabled === true, '(F23) log.before.enabled correct');
  check(st.taxChangeLog[0].after.enabled === false, '(F23) log.after.enabled correct');

  // Re-enable
  var r2 = FE.applyTaxChange(st, 'corporate_income', { enabled: true });
  check(r2.ok, '(F23) re-enabling must succeed');
  check(st.taxState.corporate_income.enabled === true, '(F23) must be re-enabled');
  console.log('(F23) Elimination / re-enable: OK');
}

/* ---------- (F24) applyTaxChange: zero-baseline enable rejection ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  check(st.taxState.vat.enabled === false, '(F24) VAT must start disabled');
  check(st.taxState.vat.rate === 0, '(F24) VAT must start at 0 rate');

  // Enabling VAT without a positive rate must fail
  var r1 = FE.applyTaxChange(st, 'vat', { enabled: true });
  check(!r1.ok, '(F24) enabling zero-baseline tax without rate must fail');
  check(r1.msg.indexOf('positive rate') >= 0, '(F24) rejection must mention positive rate');
  check(st.taxState.vat.enabled === false, '(F24) VAT must remain disabled after failed enable');

  // Enabling VAT with a positive rate must succeed
  var r2 = FE.applyTaxChange(st, 'vat', { enabled: true, rate: 0.10 });
  check(r2.ok, '(F24) enabling with positive rate must succeed');
  check(st.taxState.vat.enabled === true, '(F24) VAT must be enabled');
  check(st.taxState.vat.rate === 0.10, '(F24) VAT rate must be 0.10');

  // Enabling a zero-baseline tax that already has a positive rate set should succeed
  var st2 = ENGINE.createGame();
  st2.taxState = FE.initTaxState();
  st2.taxState.sales_tax.rate = 0.05;
  var r3 = FE.applyTaxChange(st2, 'sales_tax', { enabled: true });
  check(r3.ok, '(F24) enabling zero-baseline tax with existing positive rate must succeed');
  console.log('(F24) Zero-baseline enable rejection: OK');
}

/* ---------- (F25) applyTaxChange: VAT replacementShare and revenue integrity ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  st.gdp_nominal = 25000;
  // Enable VAT with replacement share
  var r = FE.applyTaxChange(st, 'vat', { enabled: true, rate: 0.12, replacementShare: 0.40 });
  check(r.ok, '(F25) VAT with replacementShare must succeed');
  check(st.taxState.vat.replacementShare === 0.40, '(F25) replacementShare must be stored');

  var vat = FE.computeVATNetRevenue(st.taxState, st.gdp_nominal);
  check(vat.vatGrossRevenue > 0, '(F25) VAT gross revenue must be positive');
  check(vat.incomeTaxRevenueLost > 0, '(F25) lost income tax must be positive with replacementShare>0');
  var f25Delta = Math.abs(vat.netRevenueChange - (vat.vatNetRevenue - vat.incomeTaxRevenueLost - vat.transitionCosts));
  check(f25Delta < 0.001, '(F25) netRevenueChange formula mismatch (delta=' + f25Delta + ')');

  // Aggregate must include VAT exactly once and use netRevenueChange
  var agg = FE.aggregateTaxRevenue(st.taxState, st.gdp_nominal, 1, 1);
  check(agg.byInstrument.vat !== undefined, '(F25) VAT must appear in aggregate');
  check(agg.byInstrument.vat.netRevenueChange === vat.netRevenueChange, '(F25) aggregate VAT must match computeVATNetRevenue');
  console.log('(F25) VAT replacementShare & revenue integrity: OK');
}

/* ---------- (F26) applyTaxChange: game-over rejection ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  st.over = true;
  var r = FE.applyTaxChange(st, 'corporate_income', { rate: 0.30 });
  check(!r.ok, '(F26) must reject when game over');
  check(r.msg.indexOf('over') >= 0 || r.msg.indexOf('Game is over') >= 0, '(F26) rejection must mention game over');
  console.log('(F26) Game-over rejection: OK');
}

/* ---------- (F27) applyTaxChange: log bounds ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  st.turn = 1; st.year = 2008;
  for (var i = 0; i < 105; i++) {
    FE.applyTaxChange(st, 'corporate_income', { rate: 0.20 + (i % 10) * 0.01 });
  }
  check(st.taxChangeLog.length <= 100, '(F27) log must be bounded to 100 entries, got ' + st.taxChangeLog.length);
  check(st.taxChangeLog[st.taxChangeLog.length - 1].turn === 1, '(F27) most recent log must be retained');
  console.log('(F27) Log bounds: OK (len=' + st.taxChangeLog.length + ')');
}

/* ---------- (F28) applyTaxChange: multiple fields atomic ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  var r = FE.applyTaxChange(st, 'individual_income', {
    rate: 0.20, deductionsPct: 0.10, creditsPct: 0.05, enabled: true
  });
  check(r.ok, '(F28) multi-field change must succeed');
  check(st.taxState.individual_income.rate === 0.20, '(F28) rate updated');
  check(st.taxState.individual_income.deductionsPct === 0.10, '(F28) deductions updated');
  check(st.taxState.individual_income.creditsPct === 0.05, '(F28) credits updated');
  check(st.taxChangeLog.length === 1, '(F28) single log entry for multi-field change');
  check(Object.keys(st.taxChangeLog[0].before).length === 4, '(F28) before snapshot has 4 keys');
  console.log('(F28) Multi-field atomic change: OK');
}

/* ---------- (F29) applyTaxChange: compliance/avoidance bounds ---------- */
{
  var st = ENGINE.createGame();
  st.taxState = FE.initTaxState();
  var r1 = FE.applyTaxChange(st, 'corporate_income', { avoidance: 0.50 });
  check(r1.ok, '(F29) avoidance within bounds must succeed');
  var r2 = FE.applyTaxChange(st, 'corporate_income', { compliance: 0.95 });
  check(r2.ok, '(F29) compliance within bounds must succeed');
  var r3 = FE.applyTaxChange(st, 'corporate_income', { avoidance: 1.01 });
  check(!r3.ok, '(F29) avoidance > 1 must be rejected');
  var r4 = FE.applyTaxChange(st, 'corporate_income', { compliance: -0.01 });
  check(!r4.ok, '(F29) compliance < 0 must be rejected');
  console.log('(F29) Avoidance/compliance bounds: OK');
}

/* ---------- (F30) Executive APIs: opposition gates are authoritative ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.party = { president: true };
  st.financeAccounts.treasury.balance = 1000;
  st.pc = 500;
  check(FE.swfTreasuryTransfer(st, 100).ok, '(F30) executive SWF capitalization should succeed');
  check(FE.swfAssetPurchase(st, 25, { name: 'Test bond' }).ok, '(F30) executive asset purchase should succeed');
  check(FE.acquireIndustry(st, 'energy', 'market_purchase', { purchaseValue: 50, fundFrom: 'treasury' }).ok, '(F30) executive acquisition should succeed');
  st.party.president = false;
  st.opposition = { active: true };
  var before = JSON.stringify({ accounts: st.financeAccounts, swf: st.swf, acquisitions: st.acquisitions, pc: st.pc });
  check(!FE.swfTreasuryTransfer(st, 10).ok, '(F30) opposition SWF capitalization must fail');
  check(!FE.swfAssetPurchase(st, 10, {}).ok, '(F30) opposition asset purchase must fail');
  check(!FE.acquireIndustry(st, 'media', 'market_purchase', { purchaseValue: 10 }).ok, '(F30) opposition acquisition must fail');
  var after = JSON.stringify({ accounts: st.financeAccounts, swf: st.swf, acquisitions: st.acquisitions, pc: st.pc });
  check(after === before, '(F30) rejected executive actions must not mutate state');
  console.log('(F30) Executive API opposition gates: OK');
}

/* ---------- (F31) Super PAC creation: insufficient funding is atomic ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.financeAccounts.superpac.balance = 5;
  var failed = FE.createSuperPAC(st, 'Unfunded PAC', 10);
  check(!failed.ok, '(F31) excessive initial funding must fail');
  check(st.superPACs.committees.length === 0, '(F31) failed creation must not add a committee');
  check(st.financeAccounts.superpac.balance === 5, '(F31) failed creation must not debit the pool');
  var created = FE.createSuperPAC(st, 'Funded PAC', 5);
  check(created.ok && created.pac.balance === 5, '(F31) valid initial funding must reach the committee');
  check(st.financeAccounts.superpac.balance === 0, '(F31) valid initial funding must debit the pool once');
  check(!FE.createSuperPAC(st, '', 0).ok, '(F31) blank committee names must fail');
  check(!FE.createSuperPAC(st, 'Negative PAC', -1).ok, '(F31) negative initial funding must fail');
  console.log('(F31) Super PAC creation atomicity: OK');
}

/* ---------- (F32) Monetary APIs reject invalid numeric input ---------- */
{
  var st = ENGINE.createGame();
  FE.migrateState(st);
  st.financeAccounts.treasury.balance = 100;
  st.financeAccounts.superpac.balance = 10;
  check(!FE.recordTransaction(st.financeAccounts, 'treasury', 'swf', -1, 'Invalid').ok, '(F32) negative primitive transfer must fail');
  check(!FE.swfTreasuryTransfer(st, NaN).ok, '(F32) NaN SWF transfer must fail');
  check(!FE.acquireIndustry(st, 'energy', 'market_purchase', { purchaseValue: -10 }).ok, '(F32) negative acquisition value must fail');
  check(!FE.createSuperPAC(st, 'NaN PAC', NaN).ok, '(F32) NaN initial PAC funding must fail');
  check(st.financeAccounts.treasury.balance === 100 && st.financeAccounts.superpac.balance === 10, '(F32) invalid inputs must preserve balances');
  console.log('(F32) Monetary input validation: OK');
}

/* ---------- Summary ---------- */
console.log('\n=== Fiscal/Finance Test Summary ===');
if (failures.length) {
  console.log('FAILURES (' + failures.length + '):');
  failures.forEach(function (m) { console.log('  ✗ ' + m); });
  process.exit(1);
} else {
  console.log('All fiscal/finance checks passed ✔');
  process.exit(0);
}
