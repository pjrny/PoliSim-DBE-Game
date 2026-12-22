#!/usr/bin/env node
/* Verify full raw-ledger reproduction and align nominal paths to the dated nightly. */
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var runtimeLib = require('../lib/diagnostic_runtime.js');

function args(argv) {
  var out = {};
  for (var i = 0; i < argv.length; i += 2) {
    if (!/^--/.test(argv[i]) || argv[i + 1] == null) throw new Error('Expected paired command arguments');
    out[argv[i].slice(2)] = argv[i + 1];
  }
  ['baseline', 'reproduction', 'nightly', 'output'].forEach(function (key) { if (!out[key]) throw new Error('Missing --' + key); });
  return out;
}
function readJson(pathname) { return JSON.parse(fs.readFileSync(pathname, 'utf8')); }
function digest(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function fileDigest(pathname) { return digest(fs.readFileSync(pathname)); }
function reportCore(report) {
  var copy = JSON.parse(JSON.stringify(report));
  delete copy.generatedAt;
  delete copy.startedAt;
  delete copy.completedAt;
  return copy;
}

function main() {
  var cli = args(process.argv.slice(2));
  var baselineDir = path.resolve(cli.baseline);
  var reproductionDir = path.resolve(cli.reproduction);
  var baselineRawPath = path.join(baselineDir, 'monte_carlo_samples.json');
  var reproductionRawPath = path.join(reproductionDir, 'monte_carlo_samples.json');
  var baselineRawBytes = fs.readFileSync(baselineRawPath);
  var reproductionRawBytes = fs.readFileSync(reproductionRawPath);
  var baselineRaw = JSON.parse(baselineRawBytes.toString('utf8'));
  var reproductionRaw = JSON.parse(reproductionRawBytes.toString('utf8'));
  var rawIdentical = baselineRawBytes.equals(reproductionRawBytes);
  var baselineReport = readJson(path.join(baselineDir, 'monte_carlo.json'));
  var reproductionReport = readJson(path.join(reproductionDir, 'monte_carlo.json'));
  var baselineCore = JSON.stringify(reportCore(baselineReport));
  var reproductionCore = JSON.stringify(reportCore(reproductionReport));
  var summariesIdentical = baselineCore === reproductionCore;
  var nightlyPath = path.resolve(cli.nightly);
  var nightly = readJson(nightlyPath);
  var nightlyById = {};
  nightly.runs.forEach(function (run) { nightlyById[run.scenarioId + '|' + run.personaId + '|' + run.seed] = run; });
  var nominal = baselineRaw.samples.filter(function (sample) { return sample.sampleIndex === 0; });
  var rt = runtimeLib.loadRuntime(path.join(__dirname, '..', '..'));
  var mismatches = [];
  var traceMatches = 0, stateMatches = 0, strackMatches = 0;
  nominal.forEach(function (sample) {
    var id = sample.scenario + '|' + sample.persona + '|' + sample.baseSeed;
    var night = nightlyById[id];
    if (!night) { mismatches.push({ id: id, kind: 'missing_nightly_run' }); return; }
    // Align the actual nightly endpoint explicitly: the full Monte Carlo GFC
    // horizon is 68 turns, while the dated nightly GFC horizon is 60.
    var result = rt.PERSONAS.runPersonaGame(sample.scenario, sample.persona, sample.baseSeed, { turns: night.turns, strack: true });
    var traceMatch = JSON.stringify(result.trace) === JSON.stringify(night.trace) && result.turns === night.turns;
    var stateMatch = JSON.stringify(result.endState) === JSON.stringify(night.endState);
    var strackMatch = JSON.stringify(result.strack || null) === JSON.stringify(night.strack || null);
    if (traceMatch) traceMatches++;
    if (stateMatch) stateMatches++;
    if (strackMatch) strackMatches++;
    if (!traceMatch || !stateMatch || !strackMatch) mismatches.push({
      id: id, traceMatch: traceMatch, stateMatch: stateMatch, strackMatch: strackMatch,
      reproducedTraceSha256: digest(JSON.stringify(result.trace)), nightlyTraceSha256: digest(JSON.stringify(night.trace))
    });
  });
  var hashesAfter = runtimeLib.productionHashes(rt.gameRoot);
  var productionUnchanged = JSON.stringify(hashesAfter) === JSON.stringify(rt.hashesBefore);
  var passed = rawIdentical && summariesIdentical && nominal.length === 150 && nightly.runs.length === 150 &&
    traceMatches === 150 && stateMatches === 150 && strackMatches === 150 && mismatches.length === 0 && productionUnchanged;
  var report = {
    schemaVersion: 1,
    date: baselineRaw.date,
    status: passed ? 'passed' : 'failed',
    rawSampleLedger: {
      baseline: path.relative(path.join(__dirname, '..'), baselineRawPath).replace(/\\/g, '/'),
      reproduction: path.relative(path.join(__dirname, '..'), reproductionRawPath).replace(/\\/g, '/'),
      byteIdentical: rawIdentical,
      fieldsExcluded: [],
      sampleCount: baselineRaw.samples.length,
      baselineSha256: fileDigest(baselineRawPath),
      reproductionSha256: fileDigest(reproductionRawPath)
    },
    summaryReport: {
      deterministicFieldsMatch: summariesIdentical,
      timestampsExcluded: ['generatedAt', 'startedAt', 'completedAt'],
      summaryRows: baselineReport.summaries.length,
      baselineDeterministicSha256: digest(baselineCore),
      reproductionDeterministicSha256: digest(reproductionCore)
    },
    nominalNightlyAlignment: {
      nightly: path.relative(path.join(__dirname, '..'), nightlyPath).replace(/\\/g, '/'),
      alignmentRule: 'Replay each nominal sample-zero persona/seed at the exact dated-nightly turn count. The full Monte Carlo GFC horizon is 68 turns; the dated nightly GFC horizon is 60.',
      nominalPathsExecuted: nominal.length,
      decisionTraceMatches: traceMatches,
      scalarStateMatches: stateMatches,
      sTrajectoryMatches: strackMatches,
      mismatches: mismatches
    },
    productionSourcesUnchanged: productionUnchanged,
    productionHashes: hashesAfter,
    interpretation: 'Byte reproduction establishes deterministic implementation behavior only. It is not empirical accuracy, a holdout result, or evidence for promoting mechanics.'
  };
  fs.writeFileSync(path.resolve(cli.output), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, rawSamples: baselineRaw.samples.length, rawByteIdentical: rawIdentical, summaryRows: baselineReport.summaries.length, nominalTraceMatches: traceMatches, scalarStateMatches: stateMatches, sTrajectoryMatches: strackMatches, productionSourcesUnchanged: productionUnchanged }, null, 2));
  if (!passed) process.exitCode = 1;
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.stack || error); process.exitCode = 1; }
}
