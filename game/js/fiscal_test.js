/* ============================================================================
   Fiscal Engine Test Suite
   Run with: node fiscal_test.js
   ========================================================================== */

// Load dependencies in Node environment
globalThis.FISCAL_DATA = require('./fiscal_data.js');
var FE = require('./fiscal_engine.js');

var testsRun = 0;
var testsPassed = 0;
var testsFailed = 0;
var failures = [];

function assert(condition, msg) {
  testsRun++;
  if (condition) {
    testsPassed++;
  } else {
    testsFailed++;
    failures.push('FAIL: ' + msg);
  }
}

function assertEq(actual, expected, msg) {
  var pass = actual === expected;
  if (!pass && typeof actual === 'number' && typeof expected === 'number') {
    pass = Math.abs(actual - expected) < 0.001;
  }
  testsRun++;
  if (pass) {
    testsPassed++;
  } else {
    testsFailed++;
    failures.push('FAIL: ' + msg + ' | expected: ' + expected + ', actual: ' + actual);
  }
}

function assertNear(actual, expected, tol, msg) {
  tol = tol || 0.001;
  var pass = Math.abs(actual - expected) < tol;
  testsRun++;
  if (pass) {
    testsPassed++;
  } else {
    testsFailed++;
    failures.push('FAIL: ' + msg + ' | expected: ' + expected + ', actual: ' + actual);
  }
}

function section(name) {
  failures.push('\n--- ' + name + ' ---');
}

/* ==========================================================================
   1) Deterministic IDs — no Math.random / Date.now
   ========================================================================== */
section('Deterministic IDs');

(function () {
  var ledger = FE.initLedger();
  var e1 = FE.ledgerEntry(ledger, 'src1', 'outlay', 'defense', { kind: 'fixedAnnual', value: 100 }, null, null, { turn: 5 });
  var e2 = FE.ledgerEntry(ledger, 'src2', 'revenue', 'taxes', { kind: 'gdpShareAnnual', value: 0.1 }, null, null, { turn: 6 });
  FE.addLedgerEntry(ledger, e1);
  FE.addLedgerEntry(ledger, e2);
  assert(e1.id === 'ledger_1', 'ledgerEntry first ID should be ledger_1');
  assert(e2.id === 'ledger_2', 'ledgerEntry second ID should be ledger_2');
  assert(e1.createdAt === 5, 'ledgerEntry createdAt should come from st.turn');
  assert(e2.createdAt === 6, 'ledgerEntry createdAt should come from st.turn');

  // Repeal with deterministic timestamp
  FE.repealLedgerEntries(ledger, 'src1', { turn: 10 });
  assert(ledger.entries[0].active === false, 'repealed entry should be inactive');
  assert(ledger.entries[0].repealedAt === 10, 'repealedAt should be st.turn');

  // Transaction IDs
  var acc = FE.initFinanceAccounts(1000);
  var tx1 = FE.recordTransaction(acc, 'campaign', 'treasury', 50, 'test', {}, { turn: 3 });
  var tx2 = FE.recordTransaction(acc, 'campaign', 'treasury', 25, 'test2', {}, { turn: 4 });
  assert(tx1.ok, 'tx1 should succeed');
  assert(tx2.ok, 'tx2 should succeed');
  assert(tx1.tx.id === 'tx_1', 'first tx id should be tx_1');
  assert(tx2.tx.id === 'tx_2', 'second tx id should be tx_2');
  assert(tx1.tx.timestamp === 3, 'tx timestamp should come from st.turn');
  assert(tx2.tx.timestamp === 4, 'tx timestamp should come from st.turn');
})();

/* ==========================================================================
   2) canConvert no mutation
   ========================================================================== */
section('canConvert no mutation');

(function () {
  var st = FE.migrateState({
    turn: 10, year: 2020, elapsedYears: 2.5, currentPeriod: 2020,
    financeAccounts: FE.initFinanceAccounts(1000),
    party: { president: true }
  });
  st.financeAccounts.influence.balance = 100;

  var actionId = 'coalition_broker';
  var cd = st.conversionCooldowns[actionId];
  var origPeriod = cd.period;
  var origUses = cd.usesThisPeriod;
  var origLast = cd.lastElapsedYears;

  var result = FE.canConvert(st, actionId, 10, 2020);
  assert(result.ok, 'canConvert should succeed with enough influence');
  assert(cd.period === origPeriod, 'canConvert must not mutate cd.period');
  assert(cd.usesThisPeriod === origUses, 'canConvert must not mutate cd.usesThisPeriod');
  assert(cd.lastElapsedYears === origLast, 'canConvert must not mutate cd.lastElapsedYears');
})();

/* ==========================================================================
   3) Cooldowns elapsed-years/cadence-invariant
   ========================================================================== */
section('Cooldowns elapsed-years invariant');

(function () {
  var st = FE.migrateState({
    turn: 16, year: 2020, elapsedYears: 4.0, currentPeriod: 2020,
    financeAccounts: FE.initFinanceAccounts(1000)
  });
  st.financeAccounts.influence.balance = 100;

  var actionId = 'coalition_broker'; // cooldownTurns: 4 → 1.0 year cooldown
  // Execute once at elapsedYears = 4.0
  var r1 = FE.executeConversion(st, actionId, 16, 2020);
  assert(r1.ok, 'first execution should succeed');

  // Same period, before cooldown expires → should fail
  var r2 = FE.executeConversion(st, actionId, 17, 2020);
  assert(!r2.ok, 'second execution should fail (still on 1-year cooldown)');

  // Advance past cooldown (1 year), same period → should succeed (capacity 3/year)
  st.elapsedYears = 5.0;
  var r3 = FE.executeConversion(st, actionId, 20, 2020);
  assert(r3.ok, 'execution after cooldown should succeed');
  st.elapsedYears = 6.0;
  var r4 = FE.executeConversion(st, actionId, 24, 2020);
  assert(r4.ok, 'third execution should succeed (capacity 3)');
  st.elapsedYears = 7.0;
  var r5 = FE.executeConversion(st, actionId, 28, 2020);
  assert(!r5.ok, 'fourth execution should fail (annual capacity 3 reached)');

  // New period should reset annual capacity; advance past cooldown to verify
  st.currentPeriod = 2021;
  st.elapsedYears = 7.0;
  var r6 = FE.canConvert(st, actionId, 28, 2021);
  assert(r6.ok, 'new period should reset annual capacity');

  // Cooldown check: lastElapsedYears = 6.0, cooldown = 1.0 year
  // elapsedYears = 6.5 (< 7.0) → should fail
  st.currentPeriod = 2020;
  st.elapsedYears = 6.5;
  var r7 = FE.canConvert(st, actionId, 26, 2020);
  assert(!r7.ok, 'should be on cooldown at elapsedYears 6.5 (last=6.0, cooldown=1.0)');
})();

/* ==========================================================================
   4) VAT counted once
   ========================================================================== */
section('VAT counted once');

(function () {
  var taxState = FE.initTaxState();
  // Enable VAT at 10% rate
  taxState.vat.enabled = true;
  taxState.vat.rate = 0.10;
  taxState.vat.replacementShare = 0.3;

  var gdp = 10000;
  var result = FE.aggregateTaxRevenue(taxState, gdp, 1.0, 1.0);

  // VAT gross should be 0.55 * 10000 * 0.10 = 550
  assertNear(result.byInstrument.vat.vatGrossRevenue, 550, 1, 'VAT gross should be ~550');

  // Total gross should include VAT gross once
  var expectedGross = 0;
  Object.keys(taxState).forEach(function (id) {
    if (id === 'vat') return;
    var t = FE.computeTaxRevenue(id, taxState, gdp, 1.0, 1.0);
    expectedGross += t.grossRevenue;
  });
  expectedGross += result.byInstrument.vat.vatGrossRevenue;
  assertNear(result.totalGrossRevenue, expectedGross, 0.1, 'totalGross should include VAT exactly once');

  // If VAT is disabled, total should not include VAT
  taxState.vat.enabled = false;
  var result2 = FE.aggregateTaxRevenue(taxState, gdp, 1.0, 1.0);
  assert(result2.byInstrument.vat === undefined || result2.byInstrument.vat.vatGrossRevenue === 0,
    'disabled VAT should not appear in aggregate');
})();

/* ==========================================================================
   5) Synchronized st.swf and financeAccounts.swf
   ========================================================================== */
section('Synchronized st.swf and financeAccounts.swf');

(function () {
  var st = FE.migrateState({ turn: 1, year: 2020, gdp_nominal: 10000 });
  st.financeAccounts.treasury.balance = 1000;

  // Capitalize SWF
  var r1 = FE.swfTreasuryTransfer(st, 500);
  assert(r1.ok, 'SWF transfer should succeed');
  assertEq(st.swf.cash, 500, 'st.swf.cash should be 500 after transfer');
  assertEq(st.financeAccounts.swf.balance, 500, 'financeAccounts.swf.balance should match st.swf.cash');

  // Purchase asset
  var r2 = FE.swfAssetPurchase(st, 200);
  assert(r2.ok, 'Asset purchase should succeed');
  assertEq(st.swf.cash, 300, 'st.swf.cash should be 300 after purchase');
  assertEq(st.financeAccounts.swf.balance, 300, 'financeAccounts.swf.balance should match after purchase');
  assert(st.financeAccounts.swf.lifetimeOut >= 200, 'financeAccounts.swf.lifetimeOut should track outflows');

  // Compute returns with distribution
  st.swf.policy = 'alaska'; // 5% of MV distribution
  st.swf.nav = 500;
  var r3 = FE.swfComputeReturns(st, 0.25);
  assert(r3.distribution >= 0, 'distribution should be non-negative');
  assertEq(st.swf.cash, st.financeAccounts.swf.balance, 'cash and balance must stay synchronized after returns');
  assert(st.swf.cash >= 0, 'SWF cash should never go negative');
})();

/* ==========================================================================
   6) No negative cash / unrealized distributions
   ========================================================================== */
section('No negative cash / unrealized distributions');

(function () {
  var st = FE.migrateState({ turn: 1, year: 2020 });
  st.swf.cash = 10;
  st.swf.nav = 100;
  st.swf.unrealizedReturns = 5;
  st.swf.policy = 'alaska'; // 5% of MV → 5.0 * 0.25 = 1.25

  var r = FE.swfComputeReturns(st, 0.25);
  assert(r.distribution <= 15, 'distribution should not exceed cash + unrealized');
  assert(st.swf.cash >= 0, 'SWF cash should never go negative after distribution');

  // Edge case: zero cash, positive nav — distribution capped at cash
  st.swf.cash = 0;
  st.swf.nav = 1000;
  st.swf.unrealizedReturns = 0;
  st.swf.distributions = [];
  st.swf.returnsHistory = [];
  st.financeAccounts.swf.balance = 0;
  var r2 = FE.swfComputeReturns(st, 0.25);
  assertEq(r2.distribution, 0, 'distribution should be 0 when cash is 0');
  assertEq(st.swf.cash, 0, 'cash should remain 0');
  assert(st.swf.cash >= 0, 'SWF cash must never go negative');
  assert(st.financeAccounts.swf.balance >= 0, 'financeAccounts.swf.balance must never go negative');
})();

/* ==========================================================================
   7) Acquisitions and PAC accounting balance
   ========================================================================== */
section('Acquisitions accounting balance');

(function () {
  var st = FE.migrateState({ turn: 5, year: 2020, pc: 50 });
  st.financeAccounts.treasury.balance = 1000;

  var r = FE.acquireIndustry(st, 'steel', 'market_purchase', {
    purchaseValue: 100, debtAssumed: 20, annualRevenue: 10, operatingCost: 5
  });
  assert(r.ok, 'acquisition should succeed');
  assertEq(st.financeAccounts.treasury.balance, 880, 'treasury should be debited by total cost (100 + 20)');
  assertEq(st.financeAccounts.treasury.lifetimeOut, 120, 'treasury lifetimeOut should track acquisition cost');
  assert(st.financeAccounts.treasury.transactions.length > 0, 'acquisition should record a transaction');
  assert(st.acquisitions.holdings.length === 1, 'holding should be recorded');

  // Cash flow reconciliation
  var cf = FE.reconcileAcquisitionCashFlow(st, 1.0);
  assertNear(cf.netCashFlow, 5, 0.1, 'net cash flow should be revenue - cost = 10 - 5 = 5');
  assert(st.financeAccounts.treasury.transactions.some(function (tx) {
    return tx.memo && tx.memo.indexOf('Acquisition net cash flow') !== -1;
  }), 'acquisition CF should record transaction');
})();

section('Super PAC accounting balance');

(function () {
  var st = FE.migrateState({ turn: 5, year: 2020 });
  st.financeAccounts.superpac.balance = 500;

  // Create PAC with funding
  var r1 = FE.createSuperPAC(st, 'Test PAC', 200);
  assert(r1.ok, 'PAC creation should succeed');
  assertEq(st.financeAccounts.superpac.balance, 300, 'superpac balance should decrease by funding');
  assertEq(st.financeAccounts.superpac.lifetimeOut, 200, 'superpac lifetimeOut should track funding');
  assert(r1.pac.balance === 200, 'PAC balance should be 200');
  assert(r1.pac.transactions.length > 0, 'PAC should have transaction record');
  assert(st.financeAccounts.superpac.transactions.length > 0, 'superpac should have transaction record');

  // Spend from PAC
  var pacId = r1.pac.id;
  var r2 = FE.superPACSpend(st, pacId, 50, { type: 'attack_ad' });
  assert(r2.ok, 'PAC spend should succeed');
  var pac = st.superPACs.committees.find(function (p) { return p.id === pacId; });
  assertEq(pac.balance, 150, 'PAC balance should be 150 after spend');
  assertEq(pac.lifetimeOut, 50, 'PAC lifetimeOut should track spend');
  assert(pac.transactions.length > 1, 'PAC should have spend transaction');

  // Coordination blocked — no money should move
  var r3 = FE.superPACSpend(st, pacId, 50, { type: 'coordination', coordination: true });
  assert(!r3.ok, 'Coordination spend should be blocked');
  assertEq(pac.balance, 150, 'PAC balance should remain 150 after blocked spend');
})();

/* ==========================================================================
   8) Corruption tick deterministic (no Math.random)
   ========================================================================== */
section('Corruption tick deterministic');

(function () {
  var st = FE.migrateState({ turn: 1, year: 2020, scenario: 'test' });
  st.corruptionSystem.corruption = 5;
  st.corruptionSystem.heat = 3;

  function detRand(seed) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  // Run twice with same seed — should be identical
  var st1 = JSON.parse(JSON.stringify(st));
  var st2 = JSON.parse(JSON.stringify(st));
  FE.tickCorruption(st1, 0.25, detRand);
  FE.tickCorruption(st2, 0.25, detRand);
  assertEq(st1.corruptionSystem.scandals.length, st2.corruptionSystem.scandals.length,
    'deterministic corruption tick should produce identical scandal count');
  assertEq(st1.corruptionSystem.exposureRisk, st2.corruptionSystem.exposureRisk,
    'deterministic corruption tick should produce identical exposureRisk');
})();

/* ==========================================================================
   9) Ledger totals
   ========================================================================== */
section('Ledger totals');

(function () {
  var ledger = FE.initLedger();
  var st = { turn: 1 };
  var e1 = FE.ledgerEntry(ledger, 'a1', 'outlay', 'defense', { kind: 'fixedAnnual', value: 100 }, null, null, st);
  var e2 = FE.ledgerEntry(ledger, 'a2', 'revenue', 'taxes', { kind: 'gdpShareAnnual', value: 0.2 }, null, null, st);
  var e3 = FE.ledgerEntry(ledger, 'a3', 'assetTransfer', 'stimulus', { kind: 'oneTime', value: 400 }, { rampYears: 2 }, null, st);
  FE.addLedgerEntry(ledger, e1);
  FE.addLedgerEntry(ledger, e2);
  FE.addLedgerEntry(ledger, e3);

  var totals = FE.computeLedgerTotals(ledger, 1000, 0.25);
  assertEq(totals.outlays, 25, 'outlay scaled by dt (100 * 0.25)');
  assertEq(totals.revenue, 50, 'revenue scaled by dt (0.2 * 1000 * 0.25)');
  assertEq(totals.assetTransfers, 50, 'oneTime spread over rampYears (400 / 2 * 0.25)');
})();

/* ==========================================================================
   10) Budget & Tax integration
   ========================================================================== */
section('Budget & Tax integration');

(function () {
  // Mock BUDGET_CATS for Node test environment
  globalThis.BUDGET_CATS = [
    { id: 'defense', name: 'Defense', base_bn: 800, locked: false },
    { id: 'health', name: 'Health', base_bn: 1200, locked: false },
    { id: 'interest', name: 'Interest', base_bn: 500, locked: true }
  ];
  var st = FE.migrateState({ turn: 1, year: 2020, gdp_nominal: 20000, debt_gdp: 90 });
  var result = FE.computeBudgetAndTax(st, null, null, 0.25);
  assert(result.revenue_bn > 0, 'revenue should be positive');
  assert(result.outlays_bn > 0, 'outlays should be positive');
  assert(result.taxRevenue, 'taxRevenue should be present');
  assert(result.taxRevenue.totalNetRevenue > 0, 'totalNetRevenue should be positive');
  delete globalThis.BUDGET_CATS;
})();

/* ==========================================================================
   11) Migration helper
   ========================================================================== */
section('Migration helper');

(function () {
  var st = FE.migrateState({ turn: 1, year: 2020 });
  assert(st.taxState, 'taxState should be initialized');
  assert(st.financeAccounts, 'financeAccounts should be initialized');
  assert(st.ledger, 'ledger should be initialized');
  assert(st.conversionCooldowns, 'conversionCooldowns should be initialized');
  assert(st.swf, 'swf should be initialized');
  assert(st.acquisitions, 'acquisitions should be initialized');
  assert(st.superPACs, 'superPACs should be initialized');
  assert(st.corruptionSystem, 'corruptionSystem should be initialized');

  // Old-format cooldown migration
  var stOld = {
    turn: 1, year: 2020,
    conversionCooldowns: {
      coalition_broker: { lastTurn: 10, usesThisYear: 2, year: 2020 }
    }
  };
  FE.migrateState(stOld);
  assertEq(stOld.conversionCooldowns.coalition_broker.lastElapsedYears, 2.5, 'old lastTurn should migrate to lastElapsedYears');
  assertEq(stOld.conversionCooldowns.coalition_broker.usesThisPeriod, 2, 'old usesThisYear should migrate to usesThisPeriod');
  assertEq(stOld.conversionCooldowns.coalition_broker.period, 2020, 'old year should migrate to period');
})();

/* ==========================================================================
   Summary
   ========================================================================== */

console.log('\n=== Fiscal Engine Test Results ===');
console.log('Tests run:    ' + testsRun);
console.log('Tests passed: ' + testsPassed);
console.log('Tests failed: ' + testsFailed);

if (testsFailed > 0) {
  console.log('\nFailures:');
  failures.forEach(function (f) { console.log('  ' + f); });
  process.exit(1);
} else {
  console.log('\nAll tests passed!');
  process.exit(0);
}
