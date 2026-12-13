/* Dependency-free regression tests for Monte Carlo, cadence and fixture integrity. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const stats = require('../lib/projection_statistics.js');
const runtimeLib = require('../lib/diagnostic_runtime.js');
const monteCarlo = require('../run_monte_carlo.js');
const cadence = require('../run_cadence.js');
const gameRoot = path.resolve(__dirname, '../..');
const work = path.resolve(__dirname, '../../../.work/observatory-diagnostic-tests-' + process.pid);
fs.mkdirSync(work, { recursive: true });
function read(dir, name) { return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); }
function near(a, b, tolerance, message) { assert(Math.abs(a - b) <= tolerance, message + ': ' + a + ' != ' + b); }

console.log('=== Type-7 quantiles and deterministic bootstrap ===');
const vector = [40, 0, 30, 10, 20];
near(stats.quantile(vector, 0.5), 20, 1e-12, 'type-7 P50');
near(stats.quantile(vector, 0.9), 36, 1e-12, 'type-7 P90');
near(stats.quantile(vector, 0.99), 39.6, 1e-12, 'type-7 P99');
near(stats.quantile([0, 100], 0.5), 50, 1e-12, 'two-point interpolation');
assert.strictEqual(stats.quantile([null, NaN], 0.5), null);
const random = key => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h >>>= 0; h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
  return h / 4294967296;
};
const bootA = stats.bootstrapStandardErrors(vector, 40, random, 'same-seed');
const bootB = stats.bootstrapStandardErrors(vector, 40, random, 'same-seed');
const bootC = stats.bootstrapStandardErrors(vector, 40, random, 'other-seed');
assert.deepStrictEqual(bootA, bootB);
assert.notDeepStrictEqual(bootA, bootC);
assert.strictEqual(bootA.replicates, 40);
assert.strictEqual(stats.bootstrapStandardErrors([10], 20, random, 'one').p99, 0);
assert(stats.tailWarning(8).includes('Extremely weak'));
console.log('PASS: known quantiles, 40-repeat deterministic bootstrap, and weak-tail labels');

console.log('=== Scoped parameter/shock mutation restoration ===');
const rt = runtimeLib.loadRuntime(gameRoot);
const saved = runtimeLib.captureCalibration(rt);
const draw = monteCarlo.makeDraw(rt, 'gfc2008', 'statesman', 's0', 1, false);
runtimeLib.applyDraw(rt, 'gfc2008', draw);
assert.notStrictEqual(rt.MACRO_V1.LABOR.okunGap, saved.parameters['LABOR.okunGap']);
assert.notStrictEqual(rt.EVENTS.gfc.shocks['1'], saved.events.gfc.shocks['1']);
runtimeLib.restoreCalibration(rt, saved);
assert.deepStrictEqual(runtimeLib.captureCalibration(rt), saved);
runtimeLib.assertCalibrationRestored(rt, saved, rt.hashesBefore);
const structures = new Set();
for (let i = 1; i <= 16; i++) {
  const d = monteCarlo.makeDraw(rt, 'gfc2008', 'statesman', 's0', i, false);
  structures.add(d.structuralVariant);
  assert(d.shockScale >= 0.75 && d.shockScale <= 1.25);
  if (d.structuralVariant === 'zero') assert.strictEqual(d.parameters['DEBT.debtDragMax'], 0);
}
assert.deepStrictEqual(Array.from(structures).sort(), ['authored', 'zero']);
console.log('PASS: parameters/shocks differ, structural variants execute as draws, calibration and source hashes restore');

console.log('=== Small complete Monte Carlo run ===');
const common = ['--game-root', gameRoot, '--date', '2026-12-12', '--scenarios', 'gfc2008', '--personas', 'statesman', '--seeds', '1', '--samples', '3', '--turns', '2', '--bootstrap', '40'];
const mcDirA = path.join(work, 'mc-a'), mcDirB = path.join(work, 'mc-b');
const mcA = monteCarlo.main(common.concat(['--out-dir', mcDirA]));
monteCarlo.main(common.concat(['--out-dir', mcDirB]));
const rawA = read(mcDirA, 'monte_carlo_samples.json');
const rawB = read(mcDirB, 'monte_carlo_samples.json');
assert.strictEqual(mcA.configuration.executedCells, 1);
assert.strictEqual(mcA.configuration.executedSamplePaths, 3);
assert.strictEqual(mcA.configuration.internalNoOpBaselinePathsAlsoExecuted, 3);
assert.strictEqual(rawA.samples.length, 3);
assert.deepStrictEqual(rawA, rawB);
assert.strictEqual(rawA.samples[0].sampleIndex, 0);
assert.strictEqual(rawA.samples[0].decisionSeed, 's0');
assert.strictEqual(rawA.samples[0].draw.sampleKind, 'nominal');
assert.notDeepStrictEqual(rawA.samples[0].endState, rawA.samples[1].endState);
assert.notStrictEqual(rawA.samples[1].draw.shockScale, 1);
assert.strictEqual(mcA.summaries.length, 24);
assert(mcA.summaries.every(s => s.samplePaths === 3));
['monte_carlo.json', 'monte_carlo_samples.json', 'monte_carlo_summary.csv', 'monte_carlo.md'].forEach(name => {
  assert(fs.statSync(path.join(mcDirA, name)).size > 0, name + ' exists and is nonempty');
});
const errorSummary = mcA.summaries.find(s => s.groupType === 'scenario' && s.metric === 'gdp_level');
assert.strictEqual(errorSummary.referenceN, 3);
assert.strictEqual(errorSummary.absolutePercentError.bootstrapStandardErrors.replicates, 40);
assert.strictEqual(Object.keys(errorSummary.absolutePercentError.exceedanceShares).length, 4);
assert(errorSummary.interpretation.includes('not empirical confidence intervals'));
console.log('PASS: exactly three sampled paths plus three internal baselines; raw draws reproduce byte-for-byte');

console.log('=== Shared-calendar cadence and small perturbations ===');
const cadenceDir = path.join(work, 'cadence');
const cadenceReport = cadence.main(['--game-root', gameRoot, '--out-dir', cadenceDir, '--date', '2026-12-12', '--scenarios', 'gfc2008', '--years', '1']);
assert.strictEqual(cadenceReport.executionCounts.executedPaths, 14);
assert.strictEqual(cadenceReport.executionCounts.repeatPairs, 3);
assert.strictEqual(cadenceReport.perturbations.length, 4);
assert(cadenceReport.repeats.every(r => r.identical));
assert(cadenceReport.gates.repeatabilityPassed && cadenceReport.gates.debtIdentityPassed);
assert(cadenceReport.gates.maximumDebtRatioIdentityResidual < 1e-8);
assert(cadenceReport.comparisons.every(c => c.sharedCalendarEndpoints > 0));
assert(cadenceReport.comparisons.every(c => c.pairedTrajectories.length === new Set(c.pairedTrajectories.map(r => r.periodEnd)).size));
assert(cadenceReport.comparisons.every(c => c.pairedTrajectories.every(r => r.baselineTurn > 0)));
assert.strictEqual(cadenceReport.gates.minimumSharedCalendarEndpoints, 1);
assert(cadenceReport.gates.sparseSharedDateComparisons.some(c => c.cadence === 'weekly'));
const substep = cadenceReport.perturbations.find(p => p.id === 'infra-substep-request');
const rounded = cadenceReport.perturbations.find(p => p.id === 'infra-small-rounded-request');
assert.strictEqual(substep.perturbationDenominator, 0);
assert.strictEqual(substep.realizedPolicy.accepted, false);
assert.strictEqual(rounded.perturbationDenominator, 0.25);
assert.strictEqual(rounded.realizedPolicy.accepted, true);
['okun-small-perturbation', 'gfc-first-shock-small-perturbation'].forEach(id => {
  const p = cadenceReport.perturbations.find(row => row.id === id);
  assert(p.result.metrics.gdp_level.maxAbsDelta > 0, id + ' changes real GDP path');
  assert(p.interpretation.includes('not a causal regression'));
});
['cadence_perturbations.json', 'cadence_trajectories.json', 'cadence_perturbations.csv', 'cadence_perturbations.md'].forEach(name => {
  assert(fs.statSync(path.join(cadenceDir, name)).size > 0, name + ' exists and is nonempty');
});
const trajectories = read(cadenceDir, 'cadence_trajectories.json');
assert.strictEqual(trajectories.fullTrajectories.length, 3);
assert.deepStrictEqual(trajectories.fullTrajectories.map(r => r.cadence), ['quarterly', 'monthly', 'weekly']);
console.log('PASS: 14 paths, three exact repeat pairs, four perturbations, complete artifacts');

console.log('=== Short requested horizon uses a disclosed shared endpoint ===');
const shortDir = path.join(work, 'cadence-short-request');
const shortReport = cadence.main(['--game-root', gameRoot, '--out-dir', shortDir, '--date', '2026-12-12', '--scenarios', 'gfc2008', '--years', '0.25', '--skip-perturbations']);
const shortHorizon = shortReport.configuration.horizons.gfc2008;
assert.strictEqual(shortHorizon.requestedTargetEnd, '2008-04-01T12:00:00.000Z');
assert.strictEqual(shortHorizon.targetEnd, '2009-01-01T12:00:00.000Z');
assert.strictEqual(shortHorizon.extendedToSharedEndpoint, true);
assert(shortHorizon.realizedElapsedYears > shortHorizon.requestedElapsedYears);
assert.strictEqual(shortReport.executionCounts.executedPaths, 6);
assert(shortReport.repeats.every(r => r.identical && r.sharedCalendarEndpoint === shortHorizon.targetEnd));
assert(shortReport.comparisons.every(c => c.sharedCalendarEndpoints > 0));
assert(shortReport.configuration.horizonRule.includes('earliest actual UTC-noon endpoint shared'));
console.log('PASS: quarter-year request extends explicitly to the shared one-year endpoint; six paths remain repeatable');

console.log('=== Daily orchestration executable and argument contract ===');
const childProcess = require('child_process');
const dailyRunnerPath = path.join(work, 'daily-runner.js');
fs.copyFileSync(path.resolve(__dirname, '../run_daily_diagnostics.js'), dailyRunnerPath);
const daily = require(dailyRunnerPath);
const originalSpawnSync = childProcess.spawnSync;
const calls = [];
childProcess.spawnSync = (command, args, options) => {
  calls.push({ command, args, options });
  return { status: 0, stdout: '', stderr: '' };
};
try {
  daily.main(['--date', '2099-01-01', '--game-root', gameRoot, '--skip-nightly', '--skip-accuracy', '--samples', '2', '--seeds', '1', '--bootstrap', '10', '--years', '0.25']);
} finally {
  childProcess.spawnSync = originalSpawnSync;
}
assert.strictEqual(calls.length, 5);
assert(calls.slice(0, 3).every(call => call.command === process.execPath));
const python = process.env.PYTHON || 'python';
assert.strictEqual(calls[3].command, python);
assert.strictEqual(calls[4].command, python);
assert(calls[3].args[0].endsWith(path.join('scripts', 'build_run_status.py')));
assert(calls[4].args[0].endsWith(path.join('scripts', 'build_deck_data.py')));
assert(calls.slice(3).every(call => call.args[1] === '--date' && call.args[2] === '2099-01-01'));
const dailyLog = read(path.join(work, 'reports', '2099-01-01'), 'daily_execution_log.json');
assert.strictEqual(dailyLog.steps.filter(step => step.command).length, 5);
assert.strictEqual(dailyLog.steps[0].status, 'skipped_unavailable');
console.log('PASS: daily runner invokes three Node steps and two Python steps with executable-specific arguments');
console.log('Diagnostic regression tests complete. No empirical promotion or causal claim was made.');
