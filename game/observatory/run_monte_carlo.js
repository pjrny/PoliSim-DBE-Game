#!/usr/bin/env node
/* Genuine deterministic Monte Carlo over decision paths, explicitly authored parameter
   priors, temporary authored-shock scaling, and a discrete structural debt-drag variant.
   No empirical probability or confidence claim; no production source writes. */
'use strict';
var fs = require('fs');
var path = require('path');
var runtimeLib = require('./lib/diagnostic_runtime.js');
var refsLib = require('./lib/official_references.js');
var stats = require('./lib/projection_statistics.js');
var VERSION = 'mc-scenario-priors-v1';
var PRIORS = {
  provenance: 'Versioned diagnostic assumptions authored for uncertainty exploration on 2026-12-12; not estimated empirical distributions.',
  method: 'Two independent deterministic uniform draws are averaged for a symmetric triangular variate on each documented interval. Sample zero is the nominal authored configuration.',
  parameters: {
    'LABOR.okunGap': { min: 0.3, mode: 0.4, max: 0.5 },
    'LABOR.laborReversion': { min: 0.2, mode: 0.3, max: 0.4 },
    'LABOR.naturalUnemployment': { min: 4, mode: 5, max: 6 },
    'DEBT.riskFree': { min: 0.5, mode: 1.5, max: 2.5 },
    'DEBT.termPremium': { min: 0, mode: 1, max: 2 },
    'DEBT.debtDragMax': { min: 0.75, mode: 1.5, max: 2.25 },
    'DEBT.dragMid': { min: 80, mode: 100, max: 120 },
    'DEBT.dragSteep': { min: 0.03, mode: 0.06, max: 0.09 }
  },
  shockScale: { min: 0.75, mode: 1, max: 1.25, tables: ['shocks', 'unempShock', 'outlayShock', 'detShock'], scenarios: ['gfc2008', 'dbe2030'], note: 'Realignment has deliberately empty SIM shock tables; its separately scripted ACTUAL track is not historical validation.' },
  structuralVariant: { id: 'debt-growth-drag', choices: ['authored', 'zero'], diagnosticWeights: [0.5, 0.5], note: 'Equal weights are a scenario-design choice, not evidence about real-world probabilities. Zero drag is implemented by setting debtDragMax to zero within the sample only.' },
  decisionPaths: 'The original cell seed is nominal sample zero; other samples use deterministic alternative persona decision seeds. Decision-seed variation alone is not Monte Carlo; all non-nominal samples additionally draw parameters, shocks, and structure.'
};
var METRICS = [
  { key: 'gdp_level', label: 'Real GDP', unit: '$bn chained 2017' },
  { key: 'gdp_nominal', label: 'Nominal GDP', unit: '$bn SAAR' },
  { key: 'unemployment', label: 'Unemployment', unit: 'percentage points' },
  { key: 'debt_gdp', label: 'Debt/GDP', unit: 'percentage points' },
  { key: 'inflation', label: 'Inflation', unit: 'percentage points' },
  { key: 'med_income', label: 'Median household income', unit: 'dollars' },
  { key: 'revenue_bn', label: 'Federal receipts', unit: '$bn SAAR' },
  { key: 'outlays_bn', label: 'Federal outlays', unit: '$bn SAAR' },
  { key: 'homelessness', label: 'Homelessness', unit: 'thousands' },
  { key: 'overdoses', label: 'Overdose deaths', unit: 'annual deaths' },
  { key: 'incarcerated', label: 'Incarcerated population', unit: 'millions' },
  { key: 'weightedApproval', label: 'Player-party weighted approval', unit: 'percentage points' }
];
var SCENARIOS = ['gfc2008', 'realign2016', 'dbe2030'];
var DEFAULT_TURNS = { gfc2008: 68, realign2016: 32, dbe2030: 60 };
function parseArgs(argv) {
  var out = { date: '2026-12-12', samples: 8, seeds: 10, bootstrap: 200, scenarios: SCENARIOS.slice(), personas: null, turns: null };
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i], next = argv[i + 1];
    if (a === '--date') out.date = next;
    else if (a === '--game-root') out.gameRoot = next;
    else if (a === '--out-dir' || a === '--outDir') out.outDir = next;
    else if (a === '--samples') out.samples = Number(next);
    else if (a === '--seeds') out.seeds = Number(next);
    else if (a === '--bootstrap') out.bootstrap = Number(next);
    else if (a === '--turns') out.turns = Number(next);
    else if (a === '--scenarios') out.scenarios = next.split(',');
    else if (a === '--personas') out.personas = next.split(',');
    if (a.indexOf('--') === 0 && next !== undefined && next.indexOf('--') !== 0) i++;
  }
  if (!Number.isInteger(out.samples) || out.samples < 1) throw new Error('--samples must be a positive integer');
  if (!Number.isInteger(out.seeds) || out.seeds < 1) throw new Error('--seeds must be a positive integer');
  if (!Number.isInteger(out.bootstrap) || out.bootstrap < 0) throw new Error('--bootstrap must be nonnegative');
  return out;
}
function triangular(random, key, range) {
  return range.min + (range.max - range.min) * 0.5 * (random(key + '|a') + random(key + '|b'));
}
function makeDraw(rt, scenario, persona, seed, sample, nominal) {
  var key = VERSION + '|' + scenario + '|' + persona + '|' + seed + '|' + sample;
  var draw = { sampleKind: nominal ? 'nominal' : 'monte_carlo', parameters: {}, shockScale: 1, structuralVariant: 'authored' };
  if (nominal) {
    Object.keys(PRIORS.parameters).forEach(function (id) {
      var parts = id.split('.'); draw.parameters[id] = rt.MACRO_V1[parts[0]][parts[1]];
    });
    return draw;
  }
  Object.keys(PRIORS.parameters).forEach(function (id) { draw.parameters[id] = triangular(rt.ENGINE.detRand, key + '|' + id, PRIORS.parameters[id]); });
  draw.shockScale = triangular(rt.ENGINE.detRand, key + '|shock-scale', PRIORS.shockScale);
  draw.structuralVariant = rt.ENGINE.detRand(key + '|structure') < 0.5 ? 'authored' : 'zero';
  if (draw.structuralVariant === 'zero') draw.parameters['DEBT.debtDragMax'] = 0;
  return draw;
}
function writeJson(filename, value) { fs.writeFileSync(filename, JSON.stringify(value, null, 2) + '\n'); }
function csvCell(value) {
  if (value === null || value === undefined) return '';
  var s = String(value);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function main(argv) {
  var args = parseArgs(argv || process.argv.slice(2));
  var rt = runtimeLib.loadRuntime(args.gameRoot || path.join(__dirname, '..'));
  var saved = runtimeLib.captureCalibration(rt);
  var outDir = path.resolve(args.outDir || path.join(__dirname, 'reports', args.date));
  fs.mkdirSync(outDir, { recursive: true });
  var samples = [], groups = {}, started = new Date(), cells = 0, nominalMismatches = [];
  var personas = args.personas || rt.PERSONAS.presets;
  try {
    args.scenarios.forEach(function (scenario) {
      if (SCENARIOS.indexOf(scenario) < 0) throw new Error('Unknown scenario: ' + scenario);
      var turns = args.turns || DEFAULT_TURNS[scenario];
      var endpoint = runtimeLib.calendarEndpoint(rt, scenario, turns, 'quarterly');
      var referenceSet = refsLib.endpointReferences(rt.gameRoot, scenario, endpoint);
      personas.forEach(function (persona) {
        if (rt.PERSONAS.presets.indexOf(persona) < 0) throw new Error('Unknown persona: ' + persona);
        for (var seedIndex = 0; seedIndex < args.seeds; seedIndex++) {
          var baseSeed = 's' + seedIndex, cell = scenario + '|' + persona + '|' + baseSeed;
          for (var sampleIndex = 0; sampleIndex < args.samples; sampleIndex++) {
            var nominal = sampleIndex === 0;
            var decisionSeed = nominal ? baseSeed : baseSeed + '~mc' + sampleIndex;
            var draw = makeDraw(rt, scenario, persona, baseSeed, sampleIndex, nominal);
            runtimeLib.applyDraw(rt, scenario, draw);
            var result;
            try {
              result = rt.PERSONAS.runPersonaGame(scenario, persona, decisionSeed, { turns: turns });
            } finally {
              runtimeLib.restoreCalibration(rt, saved);
            }
            var endState = {};
            METRICS.forEach(function (m) { endState[m.key] = result.endState[m.key]; });
            var referenceCells = {};
            refsLib.DEFINITIONS.forEach(function (def) {
              var ref = referenceSet.observations[def.key] || { value: null, status: 'unavailable' };
              var sim = endState[def.key], error = ref.value !== null && Number.isFinite(ref.value) && Number.isFinite(sim) ? sim - ref.value : null;
              var absPct = error !== null && ref.value !== 0 ? Math.abs(error) / Math.abs(ref.value) * 100 : null;
              referenceCells[def.key] = {
                reference: ref.value, referenceStatus: ref.status || 'unavailable', error: error,
                absPercentError: absPct,
                exclusionReason: absPct !== null ? null : ref.value === 0 ? 'zero_reference_denominator' : 'missing_or_nonfinite_reference'
              };
            });
            var record = {
              id: cell + '|mc' + sampleIndex, scenario: scenario, persona: persona,
              baseSeed: baseSeed, decisionSeed: decisionSeed, sampleIndex: sampleIndex,
              turnsRequested: turns, turnsExecuted: result.turns, period: endpoint,
              referenceYear: referenceSet.year || null, referenceClass: referenceSet.status,
              draw: draw, endState: endState, references: referenceCells,
              decisionTraceCount: result.trace.length,
              scriptedActual: result.actual ? { turn: result.actual.turn, note: 'Bundled dual-track ACTUAL values are scripted and may include projections; not used as independent FRED validation.' } : null
            };
            samples.push(record);
            if (nominal && (result.turns !== turns || draw.shockScale !== 1 || draw.structuralVariant !== 'authored')) nominalMismatches.push(record.id);
            [scenario + '|' + persona, scenario].forEach(function (group) {
              groups[group] || (groups[group] = []);
              groups[group].push(record);
            });
          }
          cells++;
          if (cells % 10 === 0) console.log('Monte Carlo cells: ' + cells + '; executed sample paths: ' + samples.length);
        }
      });
    });
  } finally {
    runtimeLib.restoreCalibration(rt, saved);
  }
  var hashesAfter = runtimeLib.assertCalibrationRestored(rt, saved, rt.hashesBefore);
  var summaries = [];
  Object.keys(groups).sort().forEach(function (key) {
    var records = groups[key], parts = key.split('|');
    METRICS.forEach(function (metric) {
      var summary = stats.summarize(records, metric.key, rt.ENGINE.detRand, args.bootstrap);
      summary.groupType = parts.length === 2 ? 'scenario_persona' : 'scenario';
      summary.scenario = parts[0]; summary.persona = parts[1] || null;
      summary.samplePaths = records.length; summary.unit = metric.unit; summary.label = metric.label;
      summary.referenceYear = records[0].referenceYear; summary.periodEnd = records[0].period.periodEnd;
      summary.referenceClass = records[0].referenceClass;
      summaries.push(summary);
    });
  });
  var report = {
    schemaVersion: 1, uncertaintyModelVersion: VERSION, generatedAt: new Date().toISOString(),
    date: args.date, startedAt: started.toISOString(), completedAt: new Date().toISOString(),
    configuration: {
      scenarios: args.scenarios, personas: personas, baseSeedsPerScenarioPersona: args.seeds,
      samplesPerCell: args.samples, turns: args.turns || DEFAULT_TURNS,
      cadence: 'quarterly', bootstrapReplicates: args.bootstrap,
      quantileMethod: 'type-7: sorted index h=(N-1)p with linear interpolation',
      executedCells: cells, executedSamplePaths: samples.length,
      internalNoOpBaselinePathsAlsoExecuted: samples.length,
      note: 'Historical endpoints are 2024 Q4 for both crisis scenarios (GFC 68 turns; Realignment 32 turns). DBE uses 60 turns and has no observed endpoint reference. Shorter or overridden runs are smoke diagnostics only.'
    },
    priors: PRIORS, metrics: METRICS,
    sourceIntegrity: {
      gameRoot: rt.gameRoot, moduleLoadOrder: rt.moduleLoadOrder,
      hashesBefore: rt.hashesBefore, hashesAfter: hashesAfter,
      productionSourcesUnchanged: true, calibrationRestored: true,
      nominalConfigurationMismatches: nominalMismatches
    },
    interpretation: {
      quantiles: 'P50/P90/P99 are model-based scenario quantiles, conditional on authored diagnostic priors. They are not empirical confidence intervals, posterior probabilities, or guarantees of real-world coverage.',
      errors: 'Absolute percentage errors use the simulation endpoint and bundled official FRED reference on the existing historical-replay time basis. Missing and zero references are excluded from error denominators and counted separately in the raw ledger.',
      tailPrecision: 'With the daily default, each scenario/persona/base-seed cell has only 8 sampled paths (P99 extremely weak), each scenario/persona group has 80, and each all-persona scenario group has 400. Tails remain weak. Bootstrap standard errors measure Monte Carlo resampling variability only, not model or data uncertainty.',
      historicalDecisions: 'Alternative persona paths are not reconstructions of unknown actual decisions. The historical replay covers only one bounded IIJA proxy; no full all-decisions replay is claimed.',
      campaignPartyVoters: 'Not measured: no validated like-for-like mapping from simulated player-party/bloc approval to observed voter behavior is available.'
    },
    summaries: summaries
  };
  var raw = {
    schemaVersion: 1, uncertaintyModelVersion: VERSION, date: args.date,
    disclosure: report.interpretation, referenceDefinitions: refsLib.DEFINITIONS,
    samples: samples
  };
  writeJson(path.join(outDir, 'monte_carlo.json'), report);
  writeJson(path.join(outDir, 'monte_carlo_samples.json'), raw);
  var columns = ['groupType', 'scenario', 'persona', 'metric', 'unit', 'samplePaths', 'referenceN', 'value_p50', 'value_p90', 'value_p99', 'abs_error_pct_p50', 'abs_error_pct_p90', 'abs_error_pct_p99', 'p50_bootstrap_se', 'p90_bootstrap_se', 'p99_bootstrap_se', 'above_1_pct', 'above_2_pct', 'above_5_pct', 'above_10_pct', 'referenceYear', 'periodEnd', 'tailWarning'];
  var lines = [columns.join(',')];
  summaries.forEach(function (s) {
    var e = s.absolutePercentError, se = e.bootstrapStandardErrors || {};
    var row = [s.groupType, s.scenario, s.persona, s.metric, s.unit, s.samplePaths, s.referenceN,
      s.valueQuantiles.p50, s.valueQuantiles.p90, s.valueQuantiles.p99, e.p50, e.p90, e.p99,
      se.p50, se.p90, se.p99];
    [1, 2, 5, 10].forEach(function (threshold) { var share = e.exceedanceShares['above' + threshold + 'Pct']; row.push(share ? share.percent : null); });
    row.push(s.referenceYear, s.periodEnd, s.tailWarning); lines.push(row.map(csvCell).join(','));
  });
  fs.writeFileSync(path.join(outDir, 'monte_carlo_summary.csv'), lines.join('\n') + '\n');
  var md = ['# Monte Carlo scenario diagnostics — ' + args.date, '',
    '**' + samples.length + ' executed sampled persona paths across ' + cells + ' cells**, plus the same number of internal no-op baseline paths. These are scenario quantiles under explicit diagnostic priors, not confidence intervals or posterior probabilities.', '',
    '| Group | Metric | N | Error P50 % | Error P90 % | Error P99 % | >1% | >2% | >5% | >10% |', '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
  summaries.forEach(function (s) {
    var e = s.absolutePercentError;
    function f(v) { return v === null ? 'n/a' : v.toFixed(3); }
    function share(t) { var v = e.exceedanceShares['above' + t + 'Pct']; return v ? v.percent.toFixed(1) + '%' : 'n/a'; }
    md.push('| ' + s.scenario + (s.persona ? ' / ' + s.persona : '') + ' | ' + s.metric + ' | ' + s.referenceN + ' | ' + f(e.p50) + ' | ' + f(e.p90) + ' | ' + f(e.p99) + ' | ' + share(1) + ' | ' + share(2) + ' | ' + share(5) + ' | ' + share(10) + ' |');
  });
  md.push('', 'Default tails are extremely weak at N=8 per scenario/persona/base-seed cell, weak at N=80 per scenario/persona group and N=400 per all-persona scenario group. No production coefficient or mechanism was promoted.');
  fs.writeFileSync(path.join(outDir, 'monte_carlo.md'), md.join('\n') + '\n');
  console.log(JSON.stringify({ outDir: outDir, cells: cells, executedSamplePaths: samples.length, internalNoOpBaselinePathsAlsoExecuted: samples.length, summaryRows: summaries.length, productionSourcesUnchanged: true }, null, 2));
  return report;
}
if (require.main === module) {
  try { main(); } catch (error) { console.error(error.stack || error); process.exitCode = 1; }
}
module.exports = { main: main, parseArgs: parseArgs, makeDraw: makeDraw, PRIORS: PRIORS, METRICS: METRICS };
