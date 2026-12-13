#!/usr/bin/env node
/* Exploratory within-engine cadence and perturbation diagnostics.
   Associations across deterministic paired paths are not causal regression. */
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var lib = require('./lib/diagnostic_runtime.js');
var CADENCES = ['quarterly', 'monthly', 'weekly'];
var METRICS = ['gdp_level', 'gdp_nominal', 'unemployment', 'debt_gdp', 'inflation', 'med_income', 'revenue_bn', 'outlays_bn', 'deficit_bn', 'homelessness', 'overdoses', 'incarcerated'];
function parseArgs(argv) {
  var out = { date: '2026-12-12', scenarios: ['gfc2008', 'realign2016', 'dbe2030'], years: 1 };
  for (var i = 0; i < argv.length; i++) {
    if (argv[i] === '--date') out.date = argv[++i];
    else if (argv[i] === '--game-root') out.gameRoot = argv[++i];
    else if (argv[i] === '--out-dir' || argv[i] === '--outDir') out.outDir = argv[++i];
    else if (argv[i] === '--scenarios') out.scenarios = argv[++i].split(',');
    else if (argv[i] === '--years') out.years = Number(argv[++i]);
    else if (argv[i] === '--skip-perturbations') out.skipPerturbations = true;
  }
  if (!(out.years > 0)) throw new Error('--years must be positive');
  return out;
}
function targetFor(g, years) {
  var first = g._calendar[g.clock.firstPlayPeriodIndex];
  var d = new Date(first.periodStart);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Math.round(years * 12), 1, 12)).toISOString();
}
function sharedTargetFor(rt, scenario, years) {
  var games = CADENCES.map(function (cadence) {
    return rt.ENGINE.createGame(scenario, 'govern', { cadence: cadence });
  });
  var requestedTargetEnd = targetFor(games[0], years);
  var endpointSets = games.map(function (g) {
    return new Set(g._calendar.map(function (period) { return period.periodEnd; }));
  });
  var targetEnd = Array.from(endpointSets[0]).filter(function (date) {
    return date >= requestedTargetEnd && endpointSets.every(function (dates) { return dates.has(date); });
  }).sort()[0];
  if (!targetEnd) throw new Error('No shared cadence endpoint on or after requested horizon for ' + scenario);
  return {
    requestedElapsedYears: years, requestedTargetEnd: requestedTargetEnd,
    targetEnd: targetEnd, extendedToSharedEndpoint: targetEnd !== requestedTargetEnd,
    realizedElapsedYears: (new Date(targetEnd) - new Date(games[0]._calendar[games[0].clock.firstPlayPeriodIndex].periodStart)) / (365.2425 * 86400000)
  };
}
function snap(g) {
  var out = {
    turn: g.turn, over: g.over, periodStart: g.currentPeriod.periodStart,
    periodEnd: g.currentPeriod.periodEnd, dtYears: g.currentPeriod.dtYears,
    debt_bn: g.debt_bn, stateDigest: lib.stateDigest(g)
  };
  METRICS.forEach(function (key) { out[key] = g[key]; });
  out.debtRatioIdentityResidual = g.gdp_nominal > 0 ? g.debt_gdp - 100 * g.debt_bn / g.gdp_nominal : null;
  return out;
}
function runPath(rt, scenario, cadence, years, treatment, sharedTargetEnd) {
  var g = rt.ENGINE.createGame(scenario, 'govern', { cadence: cadence });
  var target = sharedTargetEnd || targetFor(g, years);
  var policy = null;
  if (treatment && treatment.kind === 'policy') {
    var before = g.pol[treatment.policy].value;
    var result = rt.ENGINE.applyPolicy(g, treatment.policy, treatment.requestedValue);
    policy = {
      requestedValue: treatment.requestedValue, before: before,
      realizedValue: g.pol[treatment.policy].value,
      realizedDelta: g.pol[treatment.policy].value - before,
      accepted: result.ok, message: result.msg
    };
  }
  var trajectory = [snap(g)], guard = 0;
  while (!g.over && g.currentPeriod.periodEnd < target && guard++ < 10000) {
    (g.lobby.offers || []).slice().forEach(function (offer) { rt.ENGINE.declineLobby(g, offer.id); });
    rt.ENGINE.advanceTurn(g); trajectory.push(snap(g));
  }
  if (g.currentPeriod.periodEnd !== target) throw new Error('Calendar endpoint mismatch for ' + scenario + ' ' + cadence + ': ' + g.currentPeriod.periodEnd + ' != ' + target);
  return { scenario: scenario, cadence: cadence, targetEnd: target, periods: g.turn, policy: policy, trajectory: trajectory };
}
function deltaStats(baseline, treatment, label) {
  // Opening and first-advance snapshots can share a period endpoint. Pair the
  // latest state at each unique actual date, never the opening state against a
  // later cadence's completed period. Sparse weekly intersections stay visible.
  function latestByDate(run) {
    var byDate = {};
    run.trajectory.forEach(function (row) { byDate[row.periodEnd] = row; });
    return byDate;
  }
  var baselineByDate = latestByDate(baseline), treatmentByDate = latestByDate(treatment);
  var baselineDates = baseline.trajectory.map(function (row) { return row.periodEnd; });
  var treatmentDates = treatment.trajectory.map(function (row) { return row.periodEnd; });
  var shared = Object.keys(baselineByDate).filter(function (date) { return !!treatmentByDate[date]; }).sort();
  var rows = [];
  shared.forEach(function (date) {
    var a = baselineByDate[date];
    var b = treatmentByDate[date];
    var row = { periodEnd: date, baselineTurn: a.turn, treatmentTurn: b.turn, deltas: {} };
    METRICS.forEach(function (key) { row.deltas[key] = b[key] - a[key]; });
    rows.push(row);
  });
  var summaries = {};
  METRICS.forEach(function (key) {
    var values = rows.map(function (r) { return r.deltas[key]; });
    var nonzero = values.filter(function (v) { return Math.abs(v) > 1e-12; });
    var signs = 0;
    for (var i = 1; i < nonzero.length; i++) if (Math.sign(nonzero[i]) !== Math.sign(nonzero[i - 1])) signs++;
    summaries[key] = {
      n: values.length,
      meanDelta: values.length ? values.reduce(function (a, b) { return a + b; }, 0) / values.length : null,
      maxAbsDelta: values.length ? Math.max.apply(null, values.map(Math.abs)) : null,
      endpointDelta: values.length ? values[values.length - 1] : null,
      signChangesAmongNonzeroDeltas: signs
    };
  });
  return {
    label: label, sharedCalendarEndpoints: rows.length, pairedTrajectories: rows, metrics: summaries,
    pairingRule: 'Latest snapshot at each unique actual UTC-noon endpoint, sorted by date.',
    duplicateBaselineEndpointsRemoved: baselineDates.length - Object.keys(baselineByDate).length,
    duplicateTreatmentEndpointsRemoved: treatmentDates.length - Object.keys(treatmentByDate).length,
    sparseSharedDateCoverage: rows.length < 2
  };
}
function traceHash(run) {
  return crypto.createHash('sha256').update(lib.canonical(run.trajectory)).digest('hex');
}
function maxIdentityResidual(run) {
  return Math.max.apply(null, run.trajectory.map(function (r) { return Math.abs(r.debtRatioIdentityResidual); }));
}
function main(argv) {
  var args = parseArgs(argv || process.argv.slice(2));
  var rt = lib.loadRuntime(args.gameRoot || path.join(__dirname, '..'));
  var saved = lib.captureCalibration(rt), outDir = path.resolve(args.outDir || path.join(__dirname, 'reports', args.date));
  fs.mkdirSync(outDir, { recursive: true });
  var runs = [], comparisons = [], repeats = [], perturbations = [], executedPaths = 0, horizons = {};
  try {
    args.scenarios.forEach(function (scenario) {
      var byCadence = {};
      horizons[scenario] = sharedTargetFor(rt, scenario, args.years);
      CADENCES.forEach(function (cadence) {
        var first = runPath(rt, scenario, cadence, args.years, null, horizons[scenario].targetEnd);
        var second = runPath(rt, scenario, cadence, args.years, null, horizons[scenario].targetEnd);
        executedPaths += 2; runs.push(first); byCadence[cadence] = first;
        repeats.push({
          scenario: scenario, cadence: cadence,
          firstSha256: traceHash(first), secondSha256: traceHash(second),
          identical: traceHash(first) === traceHash(second),
          firstPeriods: first.periods, secondPeriods: second.periods,
          sharedCalendarEndpoint: first.targetEnd
        });
      });
      CADENCES.filter(function (c) { return c !== 'quarterly'; }).forEach(function (cadence) {
        comparisons.push(Object.assign({ scenario: scenario, baselineCadence: 'quarterly', treatmentCadence: cadence }, deltaStats(byCadence.quarterly, byCadence[cadence], cadence + ' minus quarterly')));
      });
    });
    if (!args.skipPerturbations) {
      var scenario = args.scenarios[0];
      var treatments = [
        { id: 'infra-substep-request', kind: 'policy', policy: 'infra', requestedValue: 0.0125, parameter: 'infra', expected: 'clamps to zero; no accepted change' },
        { id: 'infra-small-rounded-request', kind: 'policy', policy: 'infra', requestedValue: 0.26, parameter: 'infra', expected: 'clamps and rounds to 0.25' },
        { id: 'okun-small-perturbation', kind: 'parameter', path: ['LABOR', 'okunGap'], delta: 0.001, parameter: 'MACRO_V1.LABOR.okunGap' },
        { id: 'gfc-first-shock-small-perturbation', kind: 'shock', event: 'gfc', table: 'shocks', turn: '1', delta: 0.01, parameter: 'EVENTS.gfc.shocks[1]' }
      ];
      treatments.forEach(function (treatment) {
        if (scenario !== 'gfc2008' && treatment.kind === 'shock') return;
        var baseline = runPath(rt, scenario, 'quarterly', args.years, null, horizons[scenario].targetEnd); executedPaths++;
        var original = null;
        if (treatment.kind === 'parameter') original = rt.MACRO_V1[treatment.path[0]][treatment.path[1]];
        if (treatment.kind === 'shock') original = rt.EVENTS[treatment.event][treatment.table][treatment.turn];
        var treatmentRun;
        try {
          if (treatment.kind === 'parameter') rt.MACRO_V1[treatment.path[0]][treatment.path[1]] = original + treatment.delta;
          if (treatment.kind === 'shock') rt.EVENTS[treatment.event][treatment.table][treatment.turn] = original + treatment.delta;
          treatmentRun = runPath(rt, scenario, 'quarterly', args.years, treatment, horizons[scenario].targetEnd); executedPaths++;
        } finally {
          lib.restoreCalibration(rt, saved);
        }
        var statsResult = deltaStats(baseline, treatmentRun, treatment.id);
        var denominator = treatment.kind === 'policy' ? treatmentRun.policy.realizedDelta : treatment.delta;
        var slopes = {};
        METRICS.forEach(function (key) { slopes[key] = denominator ? statsResult.metrics[key].endpointDelta / denominator : null; });
        perturbations.push({
          id: treatment.id, scenario: scenario, treatment: treatment,
          realizedPolicy: treatmentRun.policy || null, perturbationDenominator: denominator,
          result: statsResult, endpointLocalResponseSlopes: slopes,
          candidateOnly: true, empiricalPromotion: 'not_promoted',
          interpretation: denominator === 0 ? 'No realized treatment; effect is not identified.' : 'Exploratory within-engine local association, not a causal regression or calibrated coefficient.'
        });
      });
    }
  } finally {
    lib.restoreCalibration(rt, saved);
  }
  var hashesAfter = lib.assertCalibrationRestored(rt, saved, rt.hashesBefore);
  var failedRepeats = repeats.filter(function (r) { return !r.identical; });
  var maxDebtResidual = Math.max.apply(null, runs.map(maxIdentityResidual));
  var report = {
    schemaVersion: 1, date: args.date, generatedAt: new Date().toISOString(),
    configuration: { scenarios: args.scenarios, elapsedYears: args.years, requestedElapsedYears: args.years, cadences: CADENCES, actualUtcNoonCalendar: true, horizons: horizons, horizonRule: 'The requested elapsed time is a minimum. Every cadence for a scenario extends to the earliest actual UTC-noon endpoint shared by all three calendars on or after that request.', perturbationsSkipped: !!args.skipPerturbations },
    status: failedRepeats.length ? 'failed_repeatability' : 'diagnostics_complete',
    executionCounts: { executedPaths: executedPaths, cadencePathsIncludingRepeats: args.scenarios.length * 6, perturbationPaths: executedPaths - args.scenarios.length * 6, repeatPairs: repeats.length },
    interpretation: 'Exploratory within-engine associations at identical actual calendar endpoints. Any horizon extension to a shared endpoint is disclosed in configuration.horizons. Quarterly/monthly/weekly paths are not independent evidence, causal regression, or historical validation. Small perturbations are diagnostic candidates only; no coefficient was updated or promoted.',
    campaignPartyVoters: { status: 'not_measured', reason: 'No validated mapping from party/bloc approval to observed voter outcomes is available.' },
    repeats: repeats, comparisons: comparisons, perturbations: perturbations,
    gates: {
      allCadenceEndpointsMatch: comparisons.every(function (c) { return c.sharedCalendarEndpoints > 0; }),
      minimumSharedCalendarEndpoints: comparisons.length ? Math.min.apply(null, comparisons.map(function (c) { return c.sharedCalendarEndpoints; })) : 0,
      sparseSharedDateComparisons: comparisons.filter(function (c) { return c.sparseSharedDateCoverage; }).map(function (c) { return { scenario: c.scenario, cadence: c.treatmentCadence, sharedCalendarEndpoints: c.sharedCalendarEndpoints }; }),
      endpointPairingRule: 'Latest snapshot at each unique shared actual date; duplicate opening endpoints are not double-counted.',
      repeatabilityPassed: failedRepeats.length === 0,
      maximumDebtRatioIdentityResidual: maxDebtResidual,
      debtIdentityPassed: maxDebtResidual < 1e-8,
      calibrationRestored: true, productionSourcesUnchanged: true,
      externalLegalTaxGate: 'not_applicable_no_legal_or_tax_mechanics_changed'
    },
    sourceIntegrity: { hashesBefore: rt.hashesBefore, hashesAfter: hashesAfter, gameRoot: rt.gameRoot, moduleLoadOrder: rt.moduleLoadOrder }
  };
  var trajectoryPayload = { schemaVersion: 1, date: args.date, disclosure: report.interpretation, fullTrajectories: runs };
  fs.writeFileSync(path.join(outDir, 'cadence_perturbations.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(outDir, 'cadence_trajectories.json'), JSON.stringify(trajectoryPayload, null, 2) + '\n');
  var lines = ['scenario,comparison,metric,n,mean_delta,max_abs_delta,endpoint_delta,sign_changes'];
  comparisons.forEach(function (c) { METRICS.forEach(function (key) { var s = c.metrics[key]; lines.push([c.scenario, c.treatmentCadence + '-minus-quarterly', key, s.n, s.meanDelta, s.maxAbsDelta, s.endpointDelta, s.signChangesAmongNonzeroDeltas].join(',')); }); });
  perturbations.forEach(function (p) { METRICS.forEach(function (key) { var s = p.result.metrics[key]; lines.push([p.scenario, p.id, key, s.n, s.meanDelta, s.maxAbsDelta, s.endpointDelta, s.signChangesAmongNonzeroDeltas].join(',')); }); });
  fs.writeFileSync(path.join(outDir, 'cadence_perturbations.csv'), lines.join('\n') + '\n');
  var md = ['# Cadence and small-perturbation diagnostics — ' + args.date, '', report.interpretation, '', '- Executed paths: **' + executedPaths + '** (including exact repeats and perturbation arms).', '- Repeat pairs: **' + repeats.length + '**; failures: **' + failedRepeats.length + '**.', '- Maximum debt-ratio identity residual: **' + maxDebtResidual.toExponential(4) + '**.', '', '| Treatment | Realized delta | Endpoint real-GDP delta | Endpoint debt/GDP delta | Interpretation |', '|---|---:|---:|---:|---|'];
  perturbations.forEach(function (p) { md.push('| ' + p.id + ' | ' + p.perturbationDenominator + ' | ' + p.result.metrics.gdp_level.endpointDelta + ' | ' + p.result.metrics.debt_gdp.endpointDelta + ' | ' + p.interpretation + ' |'); });
  md.push('', 'No production mechanics changed; empirical promotion remains **not_promoted**.');
  fs.writeFileSync(path.join(outDir, 'cadence_perturbations.md'), md.join('\n') + '\n');
  console.log(JSON.stringify({ outDir: outDir, executedPaths: executedPaths, repeatPairs: repeats.length, failedRepeats: failedRepeats.length, perturbations: perturbations.length, maxDebtRatioIdentityResidual: maxDebtResidual }, null, 2));
  return report;
}
if (require.main === module) { try { main(); } catch (error) { console.error(error.stack || error); process.exitCode = 1; } }
module.exports = { main: main, runPath: runPath, deltaStats: deltaStats, METRICS: METRICS };
