#!/usr/bin/env node
/* Audit-only comparison of the December 13 nightly and Observatory outputs. */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PERSONAS = require('../../js/personas.js');

const GAME = path.resolve(__dirname, '../..');
const AUDIT = __dirname;
const DATE = '2026-12-13';
const PREVIOUS_DATE = '2026-12-12';
const failures = [];

function repoPath(...parts) { return path.join(GAME, ...parts); }
function relative(file) { return path.relative(path.dirname(GAME), file).replace(/\\/g, '/'); }
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { failures.push(`Unreadable JSON ${relative(file)}: ${error.message}`); return null; }
}
function sha256(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function manifest(file, role) {
  try {
    const bytes = fs.readFileSync(file);
    return { path: relative(file), role, readable: true, bytes: bytes.length, sha256: sha256(bytes) };
  } catch (error) {
    failures.push(`Required artifact ${relative(file)} is unreadable: ${error.message}`);
    return { path: relative(file), role, readable: false, bytes: null, sha256: null, error: error.message };
  }
}
function increment(object, key) { object[key] = (object[key] || 0) + 1; }
function sortedObject(object) {
  const result = {};
  Object.keys(object).sort().forEach(key => { result[key] = object[key]; });
  return result;
}
function runKey(run) { return `${run.scenarioId}/${run.personaId}/${run.seed}`; }

const scenarioIds = ['gfc2008', 'realign2016', 'dbe2030'];
const personaIds = ['humanitarian', 'statesman', 'nationalist', 'machine', 'machiavelli'];
const seedIds = Array.from({ length: 10 }, (_, index) => `s${index}`);
const expectedKeys = scenarioIds.flatMap(scenario => personaIds.flatMap(persona => seedIds.map(seed => `${scenario}/${persona}/${seed}`)));

const mainDir = repoPath('reports', DATE);
const repeatDir = repoPath('audits', DATE, 'reproducibility-reports', DATE);
const previousDir = repoPath('reports', PREVIOUS_DATE);
const observatoryDir = repoPath('observatory', 'reports', DATE);
const main = readJson(path.join(mainDir, 'traces.json'));
const repeat = readJson(path.join(repeatDir, 'traces.json'));
const previous = readJson(path.join(previousDir, 'traces.json'));

function reconcileRuns(payload, label) {
  const result = {
    label,
    date: payload && payload.date,
    expectedRuns: expectedKeys.length,
    observedRuns: payload && Array.isArray(payload.runs) ? payload.runs.length : 0,
    uniqueRunKeys: 0,
    duplicateKeys: [],
    missingKeys: [],
    unexpectedKeys: [],
    invalidTurnCounts: [],
    invalidSTrackLengths: [],
    nonNumericSTrackEntries: []
  };
  if (!payload || !Array.isArray(payload.runs)) {
    failures.push(`${label} has no runs array`);
    return result;
  }
  const keys = payload.runs.map(runKey);
  const counts = {};
  keys.forEach(key => increment(counts, key));
  result.uniqueRunKeys = Object.keys(counts).length;
  result.duplicateKeys = Object.keys(counts).filter(key => counts[key] !== 1).sort();
  result.missingKeys = expectedKeys.filter(key => !counts[key]);
  result.unexpectedKeys = Object.keys(counts).filter(key => !expectedKeys.includes(key)).sort();
  payload.runs.forEach(run => {
    const key = runKey(run);
    if (run.turns !== 60) result.invalidTurnCounts.push({ key, turns: run.turns });
    if (!Array.isArray(run.strack) || run.strack.length !== run.turns + 1) {
      result.invalidSTrackLengths.push({ key, turns: run.turns, length: Array.isArray(run.strack) ? run.strack.length : null });
    } else {
      run.strack.forEach((value, turn) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) result.nonNumericSTrackEntries.push({ key, turn, value });
      });
    }
  });
  if (result.observedRuns !== expectedKeys.length || result.uniqueRunKeys !== expectedKeys.length ||
      result.duplicateKeys.length || result.missingKeys.length || result.unexpectedKeys.length ||
      result.invalidTurnCounts.length || result.invalidSTrackLengths.length || result.nonNumericSTrackEntries.length) {
    failures.push(`${label} run/turn/S-track reconciliation failed`);
  }
  return result;
}

function compareEndStates(a, b, key) {
  const stats = {
    key,
    numericValuesCompared: 0,
    exactNumericMismatches: 0,
    nonNumericMismatches: 0,
    numericDifferencesBeyondTolerance: 0,
    maxAbsoluteDifference: 0,
    maxRelativeDifference: 0,
    tolerance: { absolute: 1e-9, relative: 1e-9 },
    mismatchExamples: []
  };
  function walk(left, right, jsonPath) {
    if (typeof left === 'number' && typeof right === 'number') {
      stats.numericValuesCompared += 1;
      const absolute = Math.abs(left - right);
      const relativeDifference = absolute === 0 ? 0 : absolute / Math.max(Math.abs(right), Number.MIN_VALUE);
      if (left !== right) {
        stats.exactNumericMismatches += 1;
        if (stats.mismatchExamples.length < 12) stats.mismatchExamples.push({ path: jsonPath, type: 'numeric', a: left, b: right, absolute, relative: relativeDifference });
      }
      if (absolute > stats.maxAbsoluteDifference) stats.maxAbsoluteDifference = absolute;
      if (relativeDifference > stats.maxRelativeDifference) stats.maxRelativeDifference = relativeDifference;
      if (absolute > stats.tolerance.absolute && relativeDifference > stats.tolerance.relative) stats.numericDifferencesBeyondTolerance += 1;
      return;
    }
    if (Array.isArray(left) && Array.isArray(right)) {
      if (left.length !== right.length) {
        stats.nonNumericMismatches += 1;
        if (stats.mismatchExamples.length < 12) stats.mismatchExamples.push({ path: jsonPath, type: 'array_length', a: left.length, b: right.length });
      }
      const length = Math.min(left.length, right.length);
      for (let index = 0; index < length; index += 1) walk(left[index], right[index], `${jsonPath}[${index}]`);
      return;
    }
    if (left && right && typeof left === 'object' && typeof right === 'object' && !Array.isArray(left) && !Array.isArray(right)) {
      const keys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)])).sort();
      keys.forEach(child => {
        if (!Object.prototype.hasOwnProperty.call(left, child) || !Object.prototype.hasOwnProperty.call(right, child)) {
          stats.nonNumericMismatches += 1;
          if (stats.mismatchExamples.length < 12) stats.mismatchExamples.push({ path: `${jsonPath}.${child}`, type: 'missing_property', aPresent: Object.prototype.hasOwnProperty.call(left, child), bPresent: Object.prototype.hasOwnProperty.call(right, child) });
        } else walk(left[child], right[child], `${jsonPath}.${child}`);
      });
      return;
    }
    if (left !== right || typeof left !== typeof right) {
      stats.nonNumericMismatches += 1;
      if (stats.mismatchExamples.length < 12) stats.mismatchExamples.push({ path: jsonPath, type: 'non_numeric', a: left, b: right });
    }
  }
  walk(a, b, '$');
  stats.endStatesExactlyMatch = stats.exactNumericMismatches === 0 && stats.nonNumericMismatches === 0;
  stats.numericDifferencesWithinTolerance = stats.exactNumericMismatches > 0 && stats.nonNumericMismatches === 0 && stats.numericDifferencesBeyondTolerance === 0;
  return stats;
}

function indexRuns(payload) {
  const index = {};
  if (payload && Array.isArray(payload.runs)) payload.runs.forEach(run => { index[runKey(run)] = run; });
  return index;
}
function compareBatches(a, b, label) {
  const aIndex = indexRuns(a);
  const bIndex = indexRuns(b);
  const comparison = {
    label,
    comparedRuns: 0,
    missingRunKeys: [],
    decisionTraceMismatches: [],
    nativeTraceHashMismatches: [],
    sTrackMismatches: [],
    eventSubsequenceMismatches: [],
    endStateExactMismatchRuns: [],
    endStateNumericDifferencesBeyondToleranceRuns: [],
    runsWithScalarEndStateDifferences: 0,
    largestAbsoluteNumericDifference: 0,
    largestRelativeNumericDifference: 0,
    endStateComparisons: []
  };
  expectedKeys.forEach(key => {
    const left = aIndex[key];
    const right = bIndex[key];
    if (!left || !right) { comparison.missingRunKeys.push(key); return; }
    comparison.comparedRuns += 1;
    const leftTrace = JSON.stringify(left.trace);
    const rightTrace = JSON.stringify(right.trace);
    const leftHash = PERSONAS.hashTrace(left.trace);
    const rightHash = PERSONAS.hashTrace(right.trace);
    const leftEvents = left.trace.filter(decision => decision.move === 'event');
    const rightEvents = right.trace.filter(decision => decision.move === 'event');
    if (leftTrace !== rightTrace) comparison.decisionTraceMismatches.push(key);
    if (leftHash !== rightHash) comparison.nativeTraceHashMismatches.push({ key, a: leftHash, b: rightHash });
    if (JSON.stringify(left.strack) !== JSON.stringify(right.strack)) comparison.sTrackMismatches.push(key);
    if (JSON.stringify(leftEvents) !== JSON.stringify(rightEvents)) comparison.eventSubsequenceMismatches.push(key);
    const end = compareEndStates(left.endState, right.endState, key);
    comparison.largestAbsoluteNumericDifference = Math.max(comparison.largestAbsoluteNumericDifference, end.maxAbsoluteDifference);
    comparison.largestRelativeNumericDifference = Math.max(comparison.largestRelativeNumericDifference, end.maxRelativeDifference);
    if (end.exactNumericMismatches > 0) comparison.runsWithScalarEndStateDifferences += 1;
    if (!end.endStatesExactlyMatch) comparison.endStateExactMismatchRuns.push(key);
    if (end.numericDifferencesBeyondTolerance > 0) comparison.endStateNumericDifferencesBeyondToleranceRuns.push(key);
    comparison.endStateComparisons.push(end);
  });
  comparison.semanticMismatchCount = comparison.missingRunKeys.length + comparison.decisionTraceMismatches.length +
    comparison.nativeTraceHashMismatches.length + comparison.sTrackMismatches.length +
    comparison.eventSubsequenceMismatches.length + comparison.endStateExactMismatchRuns.length;
  if (comparison.semanticMismatchCount) failures.push(`${label} has ${comparison.semanticMismatchCount} semantic mismatch categories`);
  return comparison;
}

const reconciliation = [
  reconcileRuns(main, 'main'),
  reconcileRuns(repeat, 'same-source-repeat'),
  reconcileRuns(previous, 'previous-day')
];
const mainRepeat = compareBatches(main, repeat, 'main-vs-same-source-repeat');
const mainPrevious = compareBatches(main, previous, 'main-vs-previous-day');

const artifactNames = ['traces.json', 'summary.md', 'meta.json', 'report.html', 'report-committed.html'];
const artifactManifest = [];
artifactNames.forEach(name => artifactManifest.push(manifest(path.join(mainDir, name), 'main-nightly')));
artifactNames.forEach(name => artifactManifest.push(manifest(path.join(repeatDir, name), 'same-source-repeat-nightly')));
artifactNames.forEach(name => artifactManifest.push(manifest(path.join(previousDir, name), 'previous-day-nightly')));
[
  'accuracy.json', 'accuracy.md', 'replay_historical_decisions.json', 'historical_decision_coverage.json',
  'counterfactuals.json', 'counterfactuals_trajectories.json', 'promotion_gate_tests.json'
].forEach(name => artifactManifest.push(manifest(path.join(observatoryDir, name), 'observatory-output')));
[
  [repoPath('observatory', 'data', 'observatory_data.js'), 'final-observatory-payload'],
  [path.join(AUDIT, 'release-checks', 'verification.json'), 'release-verification-manifest'],
  [path.join(AUDIT, 'nightly-diagnostics.json'), 'nightly-diagnostics'],
  [path.join(AUDIT, 'rule-b-counterfactual.json'), 'paired-rule-b-diagnostic'],
  [path.join(AUDIT, 'rule-b-counterfactual-initial.json'), 'preserved-initial-invalid-audit-harness'],
  [path.join(AUDIT, 'collect-research.log'), 'research-collection-summary'],
  [repoPath('reports', 'calibration-ledger.jsonl'), 'main-append-only-calibration-ledger'],
  [path.join(AUDIT, 'reproducibility-reports', 'calibration-ledger.jsonl'), 'repeat-append-only-calibration-ledger']
].forEach(([file, role]) => artifactManifest.push(manifest(file, role)));

const artifactByPath = Object.fromEntries(artifactManifest.map(item => [item.path, item]));
const byteComparisons = artifactNames.map(name => {
  const left = artifactByPath[relative(path.join(mainDir, name))];
  const right = artifactByPath[relative(path.join(repeatDir, name))];
  return {
    artifact: name,
    mainBytes: left.bytes,
    repeatBytes: right.bytes,
    mainSha256: left.sha256,
    repeatSha256: right.sha256,
    byteIdentical: left.readable && right.readable && left.bytes === right.bytes && left.sha256 === right.sha256
  };
});
const tracesByteIdentical = byteComparisons.find(item => item.artifact === 'traces.json').byteIdentical;
if (!tracesByteIdentical) failures.push('Main and repeat traces are not byte-identical');
if (mainRepeat.semanticMismatchCount !== 0) failures.push('Deterministic replay claim blocked by semantic mismatches');
const deterministicReplayVerified = tracesByteIdentical && mainRepeat.semanticMismatchCount === 0;

const accuracy = readJson(path.join(observatoryDir, 'accuracy.json'));
const replayErrors = [];
if (accuracy && accuracy.perEra) {
  Object.keys(accuracy.perEra).sort().forEach(arm => {
    Object.keys(accuracy.perEra[arm]).sort().forEach(group => {
      Object.keys(accuracy.perEra[arm][group]).sort().forEach(era => {
        const metrics = accuracy.perEra[arm][group][era];
        Object.keys(metrics).sort().forEach(metric => {
          const value = metrics[metric];
          replayErrors.push(Object.assign({
            arm, group, era,
            metric: `${group}:${metric}`,
            nativeMetric: metric
          }, value));
        });
      });
    });
  });
} else failures.push('Accuracy perEra scores unavailable');
const replayNullRows = replayErrors.filter(row => row.mae === null || row.rmse === null || row.n === 0);

const counterfactuals = readJson(path.join(observatoryDir, 'counterfactuals.json'));
const branches = counterfactuals && Array.isArray(counterfactuals.branches) ? counterfactuals.branches : [];
const firstDivergenceTurns = Array.from(new Set(branches.map(branch => branch.isolation && branch.isolation.firstDigestDiffTurn))).sort((a, b) => a - b);
const counterfactualChecks = {
  branchCount: branches.length,
  declaredBranchCount: counterfactuals && counterfactuals.meta && counterfactuals.meta.branchCount,
  uniqueBranchIds: new Set(branches.map(branch => branch.id)).size,
  everyPreDigestMatch: branches.length > 0 && branches.every(branch => branch.isolation && branch.isolation.preDigestMatch === true),
  preDigestFailures: branches.filter(branch => !branch.isolation || branch.isolation.preDigestMatch !== true).map(branch => branch.id),
  firstDivergenceTurns,
  everyFirstDivergenceAtDecisionTurn: branches.length > 0 && branches.every(branch => branch.isolation && branch.isolation.firstDigestDiffTurn === counterfactuals.meta.decisionTurn),
  everyDebtIdentityBothPass: branches.length > 0 && branches.every(branch => branch.endpointDeltas && branch.endpointDeltas._debtIdentity && branch.endpointDeltas._debtIdentity.bothPass === true),
  debtIdentityFailures: branches.filter(branch => !branch.endpointDeltas || !branch.endpointDeltas._debtIdentity || branch.endpointDeltas._debtIdentity.bothPass !== true).map(branch => branch.id)
};
if (counterfactualChecks.branchCount !== counterfactualChecks.declaredBranchCount || counterfactualChecks.uniqueBranchIds !== branches.length ||
    !counterfactualChecks.everyPreDigestMatch || !counterfactualChecks.everyFirstDivergenceAtDecisionTurn || !counterfactualChecks.everyDebtIdentityBothPass) {
  failures.push('Counterfactual branch/isolation/debt-identity reconciliation failed');
}

const electionTallies = {};
const electionTotals = { elections: 0, playerWins: 0, playerLosses: 0, missingWinnerOrMethod: 0 };
if (main && Array.isArray(main.runs)) main.runs.forEach(run => {
  (run.endState.elections || []).forEach(election => {
    const scenario = run.scenarioId;
    const year = String(election.year);
    const winner = String(election.winner);
    const method = String(election.method);
    if (!electionTallies[scenario]) electionTallies[scenario] = {};
    if (!electionTallies[scenario][year]) electionTallies[scenario][year] = {};
    if (!electionTallies[scenario][year][winner]) electionTallies[scenario][year][winner] = {};
    increment(electionTallies[scenario][year][winner], method);
    electionTotals.elections += 1;
    if (election.won === true) electionTotals.playerWins += 1;
    else if (election.won === false) electionTotals.playerLosses += 1;
    if (election.winner == null || election.method == null) electionTotals.missingWinnerOrMethod += 1;
  });
});
Object.keys(electionTallies).forEach(scenario => {
  Object.keys(electionTallies[scenario]).forEach(year => {
    Object.keys(electionTallies[scenario][year]).forEach(winner => {
      electionTallies[scenario][year][winner] = sortedObject(electionTallies[scenario][year][winner]);
    });
  });
});

const diagnostics = readJson(path.join(AUDIT, 'nightly-diagnostics.json'));
const noOpDebt = diagnostics && diagnostics.noOpDebt ? diagnostics.noOpDebt.map(row => ({
  scenarioId: row.scenarioId,
  opening: row.opening,
  closing: row.closing,
  decomposition: row.decomposition,
  hazard: row.hazard,
  crisisOutlays: row.events.crisisOutlays
})) : null;
const ruleB = readJson(path.join(AUDIT, 'rule-b-counterfactual.json'));
const promotion = readJson(path.join(observatoryDir, 'promotion_gate_tests.json'));

const output = {
  schemaVersion: '1.0.0',
  generatedAt: new Date().toISOString(),
  runDate: DATE,
  previousDate: PREVIOUS_DATE,
  source: {
    nightly: 'game/run_nightly.js',
    nativeTraceHashFunction: 'game/js/personas.js hashTrace (FNV-1a)',
    previousObservatorySourceIdentical: false,
    caveat: 'Cross-date comparison covers observed outputs, not source equivalence for Observatory components.'
  },
  reconciliation,
  deterministicReplayVerified,
  mainRepeat,
  mainPrevious,
  artifactManifest,
  byteComparisons,
  replayErrorExtraction: {
    entries: replayErrors.length,
    comparableEntries: replayErrors.filter(row => row.comparable === true).length,
    diagnosticOnlyEntries: replayErrors.filter(row => row.comparable === false).length,
    nullOrZeroSampleRows: replayNullRows.length,
    aggregation: 'none; native units and reference classes preserved',
    errors: replayErrors
  },
  counterfactualChecks,
  electionTallies,
  electionTotals,
  noOpDebt,
  ruleBPairedDiagnostic: ruleB ? {
    runKey: ruleB.runKey,
    target: ruleB.target,
    isolation: ruleB.isolation,
    observedOriginal: ruleB.observedOriginal,
    pairedResult: ruleB.pairedResult,
    limitation: ruleB.limitation
  } : null,
  promotionGateTests: promotion,
  interpretationLimits: [
    'Byte identity and semantic equality establish repeatability for these inputs and this source, not empirical validity.',
    'Cross-date comparisons are not byte-identity claims because the top-level date differs.',
    'Replay observations through 2024 were inspected during calibration and are not a pristine holdout.',
    'Paired and counterfactual results are within-engine diagnostics, not real-world causal identification.',
    'Election tallies are simulated outcomes, not empirical election validation.',
    'Replay errors are never aggregated across incompatible units.'
  ],
  failures
};
const outPath = path.join(AUDIT, 'nightly-comparison.json');
fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({
  output: relative(outPath),
  deterministicReplayVerified,
  mainRepeatSemanticMismatchCount: mainRepeat.semanticMismatchCount,
  mainPreviousSemanticMismatchCount: mainPrevious.semanticMismatchCount,
  byteComparisons: byteComparisons.map(row => ({ artifact: row.artifact, byteIdentical: row.byteIdentical })),
  replayErrorEntries: replayErrors.length,
  nullOrZeroSampleRows: replayNullRows.length,
  counterfactualChecks,
  electionTotals,
  failures
}, null, 2));
process.exitCode = failures.length ? 1 : 0;
