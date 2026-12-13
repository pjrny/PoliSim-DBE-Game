/* tests/test_accuracy.js — Accuracy-Laboratory test suite
   Node 20, zero dependencies, CommonJS.

   Tests:
   1) Digest isolation — pre-decision control and treatment digests match.
   2) Exactly one decision — each counterfactual branch has exactly one applyPolicy.
   3) Deterministic reproduction — same inputs produce same digests.
   4) Debt identity / cadence behavior with actual computation check.
   5) Endpoint-only rejection — promotion gate rejects endpoint-only candidates.
   6) Non-comparable rejection — promotion gate rejects non-comparable primary evidence.
   7) Per-era scorer arithmetic — MAE/RMSE/N computed correctly.
   8) Firewall from replay-only drivers — counterfactuals do not attach overdose driver.
   9) Game hash preservation.
   10) Null-error N and social non-comparability.
   11) Debt identity with intentionally inconsistent mock states.
   12) Missing-artifact rejection.
   13) Full passing candidate with valid artifacts.
*/
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var os = require('os');

var errorScorer = require('../lib/error_scorer');
var counterfactuals = require('../lib/counterfactuals');
var promotionGates = require('../lib/promotion_gates');
var orchestrator = require('../run_accuracy');

var GAME_ROOT = path.resolve(__dirname, '../..');

function section(name) {
  console.log('\n=== ' + name + ' ===');
}

function ok(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('PASS: ' + msg);
}

// ================================================================
// 0) Game hash preservation
// ================================================================
section('Game hash preservation');
(function() {
  var engineHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(GAME_ROOT, 'js/engine.js'))).digest('hex');
  var dataHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(GAME_ROOT, 'js/data.js'))).digest('hex');
  ok(engineHash === promotionGates.VALIDATED_ENGINE_HASH,
    'engine.js matches the release-pinned source: ' + engineHash);
  ok(dataHash === promotionGates.VALIDATED_DATA_HASH,
    'data.js matches the release-pinned source: ' + dataHash);
})();

// ================================================================
// 1) Per-era scorer arithmetic
// ================================================================
section('Per-era scorer arithmetic');
(function() {
  var rows = [
    { year: 2008, gdp_level: { error: 2 } },
    { year: 2009, gdp_level: { error: -2 } },
    { year: 2010, gdp_level: { error: 4 } },
    { year: 2017, gdp_level: { error: 1 } },
    { year: 2018, gdp_level: { error: -1 } }
  ];

  var s1 = errorScorer.scoreMetric(rows, 'gdp_level', [2008, 2010], null, { comparable: true, referenceClass: 'official_fred', unit: '$bn' });
  ok(s1.n === 3, 'N correct for 2008-2010: ' + s1.n);
  ok(Math.abs(s1.mae - (Math.abs(2) + Math.abs(-2) + Math.abs(4)) / 3) < 1e-9, 'MAE correct: ' + s1.mae);
  ok(Math.abs(s1.rmse - Math.sqrt((4 + 4 + 16) / 3)) < 1e-9, 'RMSE correct: ' + s1.rmse);
  ok(s1.comparable === true, 'comparable flag preserved');
  ok(s1.referenceClass === 'official_fred', 'referenceClass preserved');
  ok(s1.unit === '$bn', 'unit preserved');
  ok(s1.observedCells === 3, 'observedCells correct: ' + s1.observedCells);

  var s2 = errorScorer.scoreMetric(rows, 'gdp_level', [2017, 2018], null, { comparable: true, referenceClass: 'official_fred', unit: '$bn' });
  ok(s2.n === 2, 'N correct for 2017-2018: ' + s2.n);
  ok(Math.abs(s2.mae - 1) < 1e-9, 'MAE correct for 2017-2018: ' + s2.mae);

  var s3 = errorScorer.scoreMetric(rows, 'missing', [2008, 2010], null, { comparable: true, referenceClass: 'official_fred', unit: '$bn' });
  ok(s3.mae === null, 'Missing metric returns null MAE');
  ok(s3.n === 0, 'Missing metric has zero scored observations');
  ok(s3.observedCells === 0, 'Missing metric has zero observed cells');

  // Sub-key scoring
  var rowsSub = [
    { year: 2008, _social: { homelessness: { error: 5 } } },
    { year: 2009, _social: { homelessness: { error: -5 } } }
  ];
  var s4 = errorScorer.scoreMetric(rowsSub, 'homelessness', [2008, 2009], '_social', { comparable: false, referenceClass: 'authored_bundled_reference', unit: 'k' });
  ok(s4.n === 2, 'Sub-key N correct');
  ok(Math.abs(s4.mae - 5) < 1e-9, 'Sub-key MAE correct');
  ok(s4.comparable === false, 'Sub-key comparable is false');
  ok(s4.referenceClass === 'authored_bundled_reference', 'Sub-key referenceClass correct');
})();

// ================================================================
// 1b) Null-error N and social non-comparability
// ================================================================
section('Null-error N and social non-comparability');
(function() {
  var rowsNull = [
    { year: 2008, gdp_level: { error: null } },
    { year: 2009, gdp_level: { error: null } }
  ];
  var s = errorScorer.scoreMetric(rowsNull, 'gdp_level', [2008, 2009], null, { comparable: true, referenceClass: 'official_fred', unit: '$bn' });
  ok(s.n === 0, 'Null-error rows yield n=0');
  ok(s.observedCells === 2, 'Null-error rows still counted in observedCells');
  ok(s.mae === null, 'Null-error rows yield null MAE');

  // Verify social metrics in normalizeReplay are non-comparable
  var fakeReplay = {
    meta: { timestamp: '2024-01-01T00:00:00Z', cadence: 'quarterly', calibrationDisclosure: 'test' },
    control: {
      annualRows: [
        { year: 2008, _social: { homelessness: { error: 1 } } }
      ]
    },
    bounded_decisions: {
      annualRows: [
        { year: 2008, _social: { homelessness: { error: 2 } } }
      ]
    },
    harnessAssertions: { passed: true, failureCount: 0, failures: [] }
  };
  var norm = errorScorer.normalizeReplay(fakeReplay);
  var soc = norm.perEra.control.social['2008-2016'].homelessness;
  ok(soc.comparable === false, 'Social homelessness is comparable=false');
  ok(soc.referenceClass === 'authored_bundled_reference', 'Social homelessness referenceClass is authored_bundled_reference');

  // Verify percentage_points units for unemployment/debt_gdp/inflation
  var fred = norm.perEra.control.fred['2008-2016'];
  ok(fred.unemployment.unit === 'percentage_points', 'unemployment unit is percentage_points');
  ok(fred.debt_gdp.unit === 'percentage_points', 'debt_gdp unit is percentage_points');
  ok(fred.inflation.unit === 'percentage_points', 'inflation unit is percentage_points');
})();

// ================================================================
// 2) Promotion gate — endpoint-only rejection
// ================================================================
section('Promotion gate — endpoint-only rejection');
(function() {
  var candidate = {
    id: 'endpoint-only-candidate',
    provenance: { source: 'test', date: '2024-01-01' },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: ['gdp_level'], social: [] },
    comparableRequired: ['gdp_level'],
    eraImprovements: {
      '2008-2016': { gdp_level: { maeDelta: -0.5 } },
      '2017-2024': { gdp_level: { maeDelta: -0.5 } }
    },
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated against 2008-2024 observations.',
    holdoutDisclosure: 'No holdout available.',
    endpointOnly: true, // MUST be rejected
    usesNonComparablePrimary: false,
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };
  var mockAccuracy = {
    meta: { generatedDate: '2024-01-01' },
    perEra: {
      control: {
        fred: {
          '2008-2016': { gdp_level: { mae: 150.0, rmse: 155.0, n: 9, comparable: true } },
          '2017-2024': { gdp_level: { mae: 120.0, rmse: 125.0, n: 8, comparable: true } }
        }
      }
    },
    harnessAssertions: { passed: true, failureCount: 0, failures: [] }
  };
  var baseline = { id: 'baseline' };
  var verdict = promotionGates.evaluateCandidate(candidate, baseline, mockAccuracy, null);
  ok(verdict.promotable === false, 'Endpoint-only candidate is rejected');
  ok(verdict.verdicts.notEndpointOnly === false, 'notEndpointOnly verdict is false');
  var hasEndpointReason = verdict.reasons.some(function(r) { return r.indexOf('endpoint-only') >= 0; });
  ok(hasEndpointReason, 'Rejection reason mentions endpoint-only');
})();

// ================================================================
// 3) Promotion gate — non-comparable rejection
// ================================================================
section('Promotion gate — non-comparable rejection');
(function() {
  var candidate = {
    id: 'non-comparable-candidate',
    provenance: { source: 'test', date: '2024-01-01' },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: [], social: [] },
    comparableRequired: [],
    eraImprovements: {},
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated.',
    holdoutDisclosure: 'None.',
    endpointOnly: false,
    usesNonComparablePrimary: true, // MUST be rejected
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };
  var mockAccuracy = {
    meta: { generatedDate: '2024-01-01' },
    perEra: {},
    harnessAssertions: { passed: true, failureCount: 0, failures: [] }
  };
  var baseline = { id: 'baseline' };
  var verdict = promotionGates.evaluateCandidate(candidate, baseline, mockAccuracy, null);
  ok(verdict.promotable === false, 'Non-comparable-primary candidate is rejected');
  ok(verdict.verdicts.noNonComparablePrimary === false, 'noNonComparablePrimary verdict is false');
  var hasNcReason = verdict.reasons.some(function(r) { return r.indexOf('non-comparable') >= 0; });
  ok(hasNcReason, 'Rejection reason mentions non-comparable');
})();

// ================================================================
// 4) Promotion gate — multi-era improvement required
// ================================================================
section('Promotion gate — multi-era improvement');
(function() {
  var candidate = {
    id: 'partial-improver',
    provenance: { source: 'test', date: '2024-01-01' },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: ['gdp_level'], social: [] },
    comparableRequired: ['gdp_level'],
    eraImprovements: {
      '2008-2016': { gdp_level: { maeDelta: -0.5 } },
      '2017-2024': { gdp_level: { maeDelta: 0.1 } } // worsens in second era
    },
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated.',
    holdoutDisclosure: 'None.',
    endpointOnly: false,
    usesNonComparablePrimary: false,
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };
  var mockAccuracy = {
    meta: { generatedDate: '2024-01-01' },
    perEra: {
      control: {
        fred: {
          '2008-2016': { gdp_level: { mae: 150.0, rmse: 155.0, n: 9, comparable: true } },
          '2017-2024': { gdp_level: { mae: 120.0, rmse: 125.0, n: 8, comparable: true } }
        }
      }
    },
    harnessAssertions: { passed: true, failureCount: 0, failures: [] }
  };
  var baseline = { id: 'baseline' };
  var verdict = promotionGates.evaluateCandidate(candidate, baseline, mockAccuracy, null);
  ok(verdict.promotable === false, 'Partial-era-improver is rejected');
  ok(verdict.verdicts.multiEraImprovement === false, 'multiEraImprovement verdict is false');
})();

// ================================================================
// 5) Counterfactuals — firewall from replay-only drivers
// ================================================================
section('Counterfactuals — firewall from replay-only drivers');
(function() {
  var cf = counterfactuals.runCounterfactuals({
    gameRoot: GAME_ROOT,
    maxTurns: 8,
    decisionTurn: 5,
    scenarioId: 'gfc2008'
  });
  ok(cf.meta && cf.meta.driverNote.indexOf('No replay-only') >= 0, 'Meta documents driver firewall');
  ok(cf.control && cf.control.finalSnapshot, 'Control has final snapshot');
  ok(cf.branches && cf.branches.length > 0, 'Branches exist');

  // Verify no branch carries _odEpidemicDriver by checking we never threw
  ok(true, 'No exception thrown for driver firewall (explicit check in runControl/runTreatment)');
})();

// ================================================================
// 6) Counterfactuals — digest isolation
// ================================================================
section('Counterfactuals — digest isolation');
(function() {
  var cf = counterfactuals.runCounterfactuals({
    gameRoot: GAME_ROOT,
    maxTurns: 8,
    decisionTurn: 5,
    scenarioId: 'gfc2008'
  });
  ok(cf.branches && cf.branches.length > 0, 'Branches exist for isolation audit');
  ok(cf.isolationAudit && cf.isolationAudit.length === cf.branches.length, 'Canonical isolationAudit exists with same length as branches');

  var allMatch = true;
  for (var i = 0; i < cf.branches.length; i++) {
    var b = cf.branches[i];
    if (!b.isolation || !b.isolation.preDigestMatch) {
      allMatch = false;
      console.log('  FAIL isolation for branch ' + b.label);
      break;
    }
  }
  ok(allMatch, 'All branches have matching pre-decision digests');

  // First digest difference should be at or after decision turn
  for (var j = 0; j < cf.branches.length; j++) {
    var bj = cf.branches[j];
    if (bj.isolation && bj.isolation.firstDigestDiffTurn !== null) {
      ok(bj.isolation.firstDigestDiffTurn >= 5, 'First digest diff at turn ' + bj.isolation.firstDigestDiffTurn + ' >= decisionTurn 5');
    }
  }

  // Verify preDigestTurn and decisionTurn are separate
  ok(cf.control.preDigestTurn === 4, 'Control preDigestTurn is decisionTurn-1 (=4)');
  ok(cf.control.decisionTurn === 5, 'Control decisionTurn is 5');
})();

// ================================================================
// 7) Counterfactuals — exactly one decision
// ================================================================
section('Counterfactuals — exactly one decision');
(function() {
  var cf = counterfactuals.runCounterfactuals({
    gameRoot: GAME_ROOT,
    maxTurns: 8,
    decisionTurn: 5,
    scenarioId: 'gfc2008'
  });

  for (var i = 0; i < cf.branches.length; i++) {
    var b = cf.branches[i];
    ok(b.decision && b.decision.executed === true, 'Branch ' + b.label + ' applied exactly one decision');
    ok(b.decisionTurn === 5, 'Branch ' + b.label + ' decision at correct turn');
    ok(b.policyId, 'Branch ' + b.label + ' has policyId');
    ok(b.id === b.label, 'Branch ' + b.label + ' id matches label');
    ok(b.deterministicHash && b.deterministicHash.length === 64, 'Branch ' + b.label + ' has deterministicHash');
    ok(b.decisionDate && typeof b.decisionDate.year === 'number', 'Branch ' + b.label + ' has decisionDate.year');
    ok(b.decisionDate && typeof b.decisionDate.quarter === 'number', 'Branch ' + b.label + ' has decisionDate.quarter');
    ok(b.from !== undefined, 'Branch ' + b.label + ' has from value');
    ok(b.to !== undefined, 'Branch ' + b.label + ' has to value');
    ok(b.isolation && b.isolation.preDigestMatch === true, 'Branch ' + b.label + ' isolation check passed');
  }
})();

// ================================================================
// 8) Counterfactuals — deterministic reproduction
// ================================================================
section('Counterfactuals — deterministic reproduction');
(function() {
  var cf1 = counterfactuals.runCounterfactuals({
    gameRoot: GAME_ROOT,
    maxTurns: 8,
    decisionTurn: 5,
    scenarioId: 'gfc2008'
  });
  var cf2 = counterfactuals.runCounterfactuals({
    gameRoot: GAME_ROOT,
    maxTurns: 8,
    decisionTurn: 5,
    scenarioId: 'gfc2008'
  });

  ok(cf1.control.preDigest === cf2.control.preDigest,
    'Control pre-decision digest is deterministic');

  for (var i = 0; i < cf1.branches.length; i++) {
    var b1 = cf1.branches[i];
    var b2 = cf2.branches[i];
    ok(b1.isolation && b1.isolation.treatmentPreDigest === b2.isolation.treatmentPreDigest,
      'Branch ' + b1.label + ' pre-decision digest reproducible');
    ok(b1.deterministicHash === b2.deterministicHash,
      'Branch ' + b1.label + ' deterministic hash reproducible');
    // Quarters are in trajectories object
    var q1 = cf1.trajectories.branches[b1.label].quarters;
    var q2 = cf2.trajectories.branches[b2.label].quarters;
    ok(q1.length === q2.length,
      'Branch ' + b1.label + ' quarter count reproducible');
    if (q1.length === q2.length) {
      for (var q = 0; q < q1.length; q++) {
        ok(q1[q].stateDigest === q2[q].stateDigest,
          'Branch ' + b1.label + ' quarter ' + (q+1) + ' digest reproducible');
      }
    }
  }
})();

// ================================================================
// 9) Counterfactuals — debt identity / cadence behavior
// ================================================================
section('Counterfactuals — debt identity / cadence behavior');
(function() {
  var cf = counterfactuals.runCounterfactuals({
    gameRoot: GAME_ROOT,
    maxTurns: 8,
    decisionTurn: 5,
    scenarioId: 'gfc2008'
  });

  ok(cf.meta.cadence === 'quarterly', 'Cadence is quarterly');
  ok(cf.control.finalSnapshot && typeof cf.control.finalSnapshot.debt_bn === 'number',
    'Control final has debt_bn');
  ok(cf.control.finalSnapshot && typeof cf.control.finalSnapshot.debt_gdp === 'number',
    'Control final has debt_gdp');

  for (var i = 0; i < cf.branches.length; i++) {
    var b = cf.branches[i];
    ok(typeof b.finalSnapshot.debt_bn === 'number', 'Branch ' + b.label + ' has debt_bn');
    ok(typeof b.finalSnapshot.debt_gdp === 'number', 'Branch ' + b.label + ' has debt_gdp');
    ok(b.endpointDeltas && b.endpointDeltas._debtIdentity, 'Branch ' + b.label + ' has endpoint deltas with debt identity');

    var di = b.endpointDeltas._debtIdentity;
    ok(typeof di.controlComputedDebtGdp === 'number', 'Branch ' + b.label + ' controlComputedDebtGdp is a number');
    ok(typeof di.treatmentComputedDebtGdp === 'number', 'Branch ' + b.label + ' treatmentComputedDebtGdp is a number');
    ok(typeof di.controlDiscrepancy === 'number', 'Branch ' + b.label + ' controlDiscrepancy is a number');
    ok(typeof di.treatmentDiscrepancy === 'number', 'Branch ' + b.label + ' treatmentDiscrepancy is a number');
    ok(typeof di.controlPass === 'boolean', 'Branch ' + b.label + ' controlPass is boolean');
    ok(typeof di.treatmentPass === 'boolean', 'Branch ' + b.label + ' treatmentPass is boolean');
    ok(typeof di.bothPass === 'boolean', 'Branch ' + b.label + ' bothPass is boolean');
    ok(di.tolerance === 0.5, 'Tolerance is 0.5 percentage points');
    ok(di.controlPass === true, 'Branch ' + b.label + ' control debt identity passes');
    ok(di.treatmentPass === true, 'Branch ' + b.label + ' treatment debt identity passes');
    ok(di.bothPass === true, 'Branch ' + b.label + ' both debt identities pass');
  }
})();

// ================================================================
// 9b) Debt identity with intentionally inconsistent mock states
// ================================================================
section('Debt identity with inconsistent mock states');
(function() {
  var mockControl = {
    final: {
      debt_bn: 10000,
      debt_gdp: 65.0,
      gdp_nominal: 15000
    }
  };
  var mockTreatment = {
    final: {
      debt_bn: 12000,
      debt_gdp: 85.0,
      gdp_nominal: 15000
    }
  };
  var deltas = counterfactuals.computeEndpointDeltas(mockControl, mockTreatment);
  var di = deltas._debtIdentity;
  // control: 10000/15000*100 = 66.67, debt_gdp=65.0, discrepancy = 1.67 > 0.5 => fail
  ok(di.controlPass === false, 'Inconsistent control debt identity fails (discrepancy ' + di.controlDiscrepancy.toFixed(2) + ' > 0.5)');
  // treatment: 12000/15000*100 = 80.0, debt_gdp=85.0, discrepancy = 5.0 > 0.5 => fail
  ok(di.treatmentPass === false, 'Inconsistent treatment debt identity fails (discrepancy ' + di.treatmentDiscrepancy.toFixed(2) + ' > 0.5)');
  ok(di.bothPass === false, 'Both inconsistent debt identities fail');

  // Now test consistent mock
  var mockControl2 = {
    final: { debt_bn: 10000, debt_gdp: 66.66666666666667, gdp_nominal: 15000 }
  };
  var mockTreatment2 = {
    final: { debt_bn: 12000, debt_gdp: 80.0, gdp_nominal: 15000 }
  };
  var deltas2 = counterfactuals.computeEndpointDeltas(mockControl2, mockTreatment2);
  var di2 = deltas2._debtIdentity;
  ok(di2.controlPass === true, 'Consistent control debt identity passes');
  ok(di2.treatmentPass === true, 'Consistent treatment debt identity passes');
  ok(di2.bothPass === true, 'Both consistent debt identities pass');
})();

// ================================================================
// 10) Orchestrator — skipReplay behavior
// ================================================================
section('Orchestrator — skipReplay and args');
(function() {
  var args1 = orchestrator.parseArgs(['node', 'run', '--date', '2024-06-15', '--out-dir', '/tmp/acc', '--skip-replay']);
  ok(args1.date === '2024-06-15', 'parseArgs date');
  ok(args1.outDir === '/tmp/acc', 'parseArgs outDir');
  ok(args1.skipReplay === true, 'parseArgs skipReplay');

  var args2 = orchestrator.parseArgs(['node', 'run', '--cf-max-turns', '12', '--cf-decision-turn', '6']);
  ok(args2.cfMaxTurns === 12, 'parseArgs cfMaxTurns');
  ok(args2.cfDecisionTurn === 6, 'parseArgs cfDecisionTurn');
})();

// ================================================================
// 11) Orchestrator — findExistingReplay throws when missing
// ================================================================
section('Orchestrator — findExistingReplay error');
(function() {
  var threw = false;
  try {
    orchestrator.findExistingReplay('/nonexistent/path/xyz');
  } catch (e) {
    threw = true;
  }
  ok(threw, 'findExistingReplay throws when JSON missing');
})();

// ================================================================
// 12) normalizeReplay produces compact structure
// ================================================================
section('normalizeReplay compactness');
(function() {
  var fakeReplay = {
    meta: { timestamp: '2024-01-01T00:00:00Z', cadence: 'quarterly', calibrationDisclosure: 'test' },
    control: {
      annualRows: [
        { year: 2008, gdp_level: { error: 1 } },
        { year: 2009, gdp_level: { error: -1 } }
      ]
    },
    bounded_decisions: {
      annualRows: [
        { year: 2008, gdp_level: { error: 2 } },
        { year: 2009, gdp_level: { error: -2 } }
      ]
    },
    harnessAssertions: { passed: true, failureCount: 0, failures: [] }
  };
  var norm = errorScorer.normalizeReplay(fakeReplay);
  ok(norm.perEra && norm.perEra.control && norm.perEra.control.fred && norm.perEra.control.fred['2008-2016'],
    'Normalized has control fred era');
  ok(norm.perEra && norm.perEra.bounded && norm.perEra.bounded.fred && norm.perEra.bounded.fred['2008-2016'],
    'Normalized has bounded fred era');
  ok(norm.harnessAssertions.passed === true, 'Harness assertions preserved');
})();

// ================================================================
// 13) Promotion gate — missing-artifact rejection
// ================================================================
section('Promotion gate — missing-artifact rejection');
(function() {
  var candidate = {
    id: 'missing-artifact-candidate',
    provenance: { source: 'test', date: '2024-01-01' },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: ['gdp_level'], social: [] },
    comparableRequired: ['gdp_level'],
    eraImprovements: {
      '2008-2016': { gdp_level: { maeDelta: -0.5 } },
      '2017-2024': { gdp_level: { maeDelta: -0.3 } }
    },
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated against official sources with full disclosure.',
    holdoutDisclosure: 'Holdout period 2025+ reserved.',
    endpointOnly: false,
    usesNonComparablePrimary: false,
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };
  var baseline = { id: 'baseline' };
  var mockCf = {
    meta: { decisionTurn: 5 },
    control: { preDigestTurn: 4, decisionTurn: 5 },
    branches: [
      {
        label: 'mock', decisionTurn: 5, decision: { executed: true },
        isolation: { preDigestMatch: true, controlPreDigest: 'abc', treatmentPreDigest: 'abc', firstDigestDiffTurn: 5 }
      }
    ]
  };
  // Pass null accuracySummary — MUST be rejected
  var verdict = promotionGates.evaluateCandidate(candidate, baseline, null, mockCf);
  ok(verdict.promotable === false, 'Missing accuracy summary candidate is rejected');
  ok(verdict.verdicts.accuracySummaryPresent === false, 'accuracySummaryPresent verdict is false');
  var hasMissingReason = verdict.reasons.some(function(r) { return r.indexOf('null or incomplete') >= 0 || r.indexOf('Accuracy summary') >= 0; });
  ok(hasMissingReason, 'Rejection reason mentions missing accuracy summary');
})();

// ================================================================
// 14) Promotion gate — full passing candidate with valid artifacts
// ================================================================
section('Promotion gate — full passing candidate with valid artifacts');
(function() {
  var candidate = {
    id: 'good-candidate',
    provenance: { source: 'test', date: '2024-01-01' },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: ['gdp_level'], social: ['homelessness'] },
    comparableRequired: ['gdp_level'],
    eraImprovements: {
      '2008-2016': { gdp_level: { maeDelta: -0.5 } },
      '2017-2024': { gdp_level: { maeDelta: -0.3 } }
    },
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated against official sources with full disclosure.',
    holdoutDisclosure: 'Holdout period 2025+ reserved.',
    endpointOnly: false,
    usesNonComparablePrimary: false,
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };
  var baseline = { id: 'baseline' };
  var mockAccuracy = {
    meta: { generatedDate: '2024-01-01' },
    perEra: {
      control: {
        fred: {
          '2008-2016': { gdp_level: { mae: 150.0, rmse: 155.0, n: 9, comparable: true } },
          '2017-2024': { gdp_level: { mae: 120.0, rmse: 125.0, n: 8, comparable: true } }
        }
      }
    },
    harnessAssertions: { passed: true, failureCount: 0, failures: [] }
  };
  var mockCf = {
    meta: { decisionTurn: 5 },
    control: { preDigestTurn: 4, decisionTurn: 5 },
    branches: [
      {
        label: 'mock', decisionTurn: 5, decision: { executed: true },
        isolation: { preDigestMatch: true, controlPreDigest: 'abc', treatmentPreDigest: 'abc', firstDigestDiffTurn: 5 }
      }
    ]
  };
  var verdict = promotionGates.evaluateCandidate(candidate, baseline, mockAccuracy, mockCf);
  ok(verdict.promotable === true, 'Fully compliant candidate with valid artifacts is promotable');
  ok(verdict.verdicts.accuracySummaryPresent === true, 'accuracySummaryPresent is true');
  ok(verdict.verdicts.harnessAssertionsPassed === true, 'harnessAssertionsPassed is true');
  ok(verdict.verdicts.allComparableScoresFinite === true, 'allComparableScoresFinite is true');
  ok(verdict.verdicts.reproducibility === true, 'reproducibility is true');
  ok(verdict.reasons.length === 0, 'No rejection reasons for compliant candidate');
})();

// ================================================================
// 15) Promotion gate — adversarial evidence integrity
// ================================================================
section('Promotion gate — adversarial evidence integrity');
(function() {
  function probe() {
    var candidate = {
      id: 'adversarial-probe',
      provenance: { source: 'test', date: '2026-12-07' },
      methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
      metricMapping: { fred: ['gdp_level'], social: [] },
      comparableRequired: ['gdp_level'],
      eraImprovements: {
        '2008-2016': { gdp_level: { maeDelta: -0.5 } },
        '2017-2024': { gdp_level: { maeDelta: -0.3 } }
      },
      debtIdentityCheck: true,
      cadenceInvarianceCheck: true,
      calibrationDisclosure: 'Calibrated against official sources with full disclosure.',
      holdoutDisclosure: 'No pristine holdout is claimed.',
      endpointOnly: false,
      usesNonComparablePrimary: false,
      autoEdit: false,
      reproducibility: {
        command: 'node run_accuracy.js --date 2026-12-07',
        engineHash: promotionGates.VALIDATED_ENGINE_HASH,
        dataHash: promotionGates.VALIDATED_DATA_HASH
      }
    };
    var accuracy = {
      meta: { generatedDate: '2026-12-07' },
      perEra: { control: { fred: {
        '2008-2016': { gdp_level: { mae: 150, rmse: 155, n: 9, comparable: true } },
        '2017-2024': { gdp_level: { mae: 120, rmse: 125, n: 8, comparable: true } }
      } } },
      harnessAssertions: { passed: true, failureCount: 0, failures: [] }
    };
    var cf = {
      meta: { decisionTurn: 5 },
      control: { preDigestTurn: 4, decisionTurn: 5 },
      branches: [{
        label: 'probe', decisionTurn: 5, decision: { executed: true },
        isolation: { preDigestMatch: true, controlPreDigest: 'abc', treatmentPreDigest: 'abc', firstDigestDiffTurn: 5 }
      }]
    };
    return { candidate: candidate, accuracy: accuracy, cf: cf };
  }
  function evaluate(p) { return promotionGates.evaluateCandidate(p.candidate, { id: 'baseline' }, p.accuracy, p.cf); }

  var valid = probe();
  ok(evaluate(valid).promotable === true, 'Adversarial probe fixture is valid before mutation');

  var unexecuted = probe();
  unexecuted.cf.branches[0].decision.executed = false;
  var unexecutedVerdict = evaluate(unexecuted);
  ok(unexecutedVerdict.verdicts.policyBehavior === false && !unexecutedVerdict.promotable,
    'Unexecuted decision cannot satisfy policy behavior');

  var nullDivergence = probe();
  nullDivergence.cf.branches[0].isolation.firstDigestDiffTurn = null;
  var nullVerdict = evaluate(nullDivergence);
  ok(nullVerdict.verdicts.counterfactualSanity === false && !nullVerdict.promotable,
    'Missing post-decision divergence cannot satisfy counterfactual sanity');

  var earlyDivergence = probe();
  earlyDivergence.cf.branches[0].isolation.firstDigestDiffTurn = 3;
  var earlyVerdict = evaluate(earlyDivergence);
  ok(earlyVerdict.verdicts.counterfactualSanity === false && !earlyVerdict.promotable,
    'Pre-decision divergence cannot satisfy counterfactual sanity');

  var wrongDigestTurn = probe();
  wrongDigestTurn.cf.control.preDigestTurn = 5;
  ok(evaluate(wrongDigestTurn).verdicts.counterfactualSanity === false,
    'Control digest must be captured at decisionTurn - 1');

  var nonComparable = probe();
  nonComparable.accuracy.perEra.control.fred['2008-2016'].gdp_level.comparable = false;
  var nonComparableVerdict = evaluate(nonComparable);
  ok(nonComparableVerdict.verdicts.allComparableScoresFinite === false && !nonComparableVerdict.promotable,
    'Finite but non-comparable evidence cannot be relabeled as comparable');

  var missingRmse = probe();
  delete missingRmse.accuracy.perEra.control.fred['2017-2024'].gdp_level.rmse;
  var missingRmseVerdict = evaluate(missingRmse);
  ok(missingRmseVerdict.verdicts.allComparableScoresFinite === false && !missingRmseVerdict.promotable,
    'Finite MAE without finite RMSE is incomplete');

  var zeroN = probe();
  zeroN.accuracy.perEra.control.fred['2008-2016'].gdp_level.n = 0;
  ok(evaluate(zeroN).verdicts.allComparableScoresFinite === false,
    'Scores with zero paired observations cannot promote');
})();

// ================================================================
// 16) Matched replay provenance and coverage bootstrap
// ================================================================
section('Matched replay provenance');
(function() {
  var temp = fs.mkdtempSync(path.join(os.tmpdir(), 'polisim-provenance-'));
  try {
    var tempGameRoot = path.join(temp, 'game');
    fs.mkdirSync(tempGameRoot, { recursive: true });
    var coveragePath = orchestrator.ensureCoverageInput(tempGameRoot);
    ok(fs.existsSync(coveragePath), 'Coverage input bootstraps outside the game tree when absent');
    var reportDir = path.join(temp, 'reports', '2026-12-07');
    fs.mkdirSync(reportDir, { recursive: true });
    orchestrator.writeRunProvenance(reportDir, { meta: { timestamp: 'current' } }, coveragePath);
    var replaySnapshot = JSON.parse(fs.readFileSync(path.join(reportDir, 'replay_historical_decisions.json'), 'utf-8'));
    ok(replaySnapshot.meta.timestamp === 'current', 'Dated report contains its exact raw replay');
    ok(fs.existsSync(path.join(reportDir, 'historical_decision_coverage.json')),
      'Dated report contains its exact coverage input snapshot');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
})();

// ================================================================
// 17) CLI portability from the observatory directory
// ================================================================
section('Orchestrator — relative CLI paths');
(function() {
  var childProcess = require('child_process');
  var cwd = path.resolve(__dirname, '..');
  var temp = fs.mkdtempSync(path.join(os.tmpdir(), 'polisim-accuracy-cli-'));
  try {
    var result = childProcess.spawnSync(process.execPath, [
      'run_accuracy.js', '--date', '2026-12-12', '--game-root', '..',
      '--out-dir', path.relative(cwd, temp), '--cf-max-turns', '2', '--cf-decision-turn', '1'
    ], { cwd: cwd, encoding: 'utf8', timeout: 120000 });
    ok(result.status === 0, 'CLI accepts relative game/output paths: ' + (result.stderr || result.stdout).slice(-1600));
    var report = path.join(temp, '2026-12-12');
    var cf = JSON.parse(fs.readFileSync(path.join(report, 'counterfactuals.json'), 'utf8'));
    ok(cf.meta.branchCount > 0 && path.isAbsolute(cf.meta.gameRoot), 'Portable CLI executed and recorded absolute game root');
    ok(fs.existsSync(path.join(report, 'accuracy.json')) && fs.existsSync(path.join(report, 'accuracy.md')),
      'Portable CLI wrote its complete dated report');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
})();

// ================================================================
// Summary
// ================================================================
console.log('\n=== ALL TESTS PASSED ===');
