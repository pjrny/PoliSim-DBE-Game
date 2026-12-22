/* run_accuracy.js — Accuracy-Laboratory Orchestrator
   Node 20, zero dependencies, CommonJS.

   Usage:
     node run_accuracy.js [--date YYYY-MM-DD] [--out-dir path] [--skip-replay] [--game-root path]

   Flow:
   1. Run replay_historical_decisions.js as child process (unless --skip-replay).
   2. Locate its JSON output.
   3. Normalize compact accuracy summary -> reports/YYYY-MM-DD/accuracy.json
   4. Run counterfactuals -> reports/YYYY-MM-DD/counterfactuals.json
   5. Split raw trajectories -> reports/YYYY-MM-DD/counterfactuals_trajectories.json
   6. Write human-readable accuracy.md
   7. Write promotion_gate_tests.json with rejection verdicts
*/
'use strict';

var fs = require('fs');
var path = require('path');
var child_process = require('child_process');

var errorScorer = require('./lib/error_scorer');
var counterfactuals = require('./lib/counterfactuals');
var promotionGates = require('./lib/promotion_gates');

function parseArgs(argv) {
  var args = {};
  for (var i = 2; i < argv.length; i++) {
    var a = argv[i];
    if (a === '--date' && argv[i + 1]) { args.date = argv[i + 1]; i++; }
    else if (a === '--out-dir' && argv[i + 1]) { args.outDir = argv[i + 1]; i++; }
    else if (a === '--game-root' && argv[i + 1]) { args.gameRoot = argv[i + 1]; i++; }
    else if (a === '--skip-replay') { args.skipReplay = true; }
    else if (a === '--cf-max-turns' && argv[i + 1]) { args.cfMaxTurns = parseInt(argv[i + 1], 10); i++; }
    else if (a === '--cf-decision-turn' && argv[i + 1]) { args.cfDecisionTurn = parseInt(argv[i + 1], 10); i++; }
  }
  return args;
}

function ensureDir(dp) {
  if (!fs.existsSync(dp)) fs.mkdirSync(dp, { recursive: true });
}

function runReplayHarness(gameRoot, replayOutDir) {
  var harnessPath = path.resolve(gameRoot, 'replay_historical_decisions.js');
  if (!fs.existsSync(harnessPath)) {
    throw new Error('Replay harness not found: ' + harnessPath);
  }
  ensureDir(replayOutDir);

  var args = [harnessPath, path.resolve(gameRoot), '--out-dir', replayOutDir];
  console.log('Running replay harness: node ' + args.join(' '));
  var result = child_process.spawnSync(process.execPath, args, {
    encoding: 'utf-8',
    stdio: 'pipe',
    timeout: 120000
  });

  if (result.error) {
    throw new Error('Replay harness spawn error: ' + result.error.message);
  }
  if (result.status !== 0) {
    var errMsg = 'Replay harness exited with code ' + result.status +
      (result.stderr ? '\nSTDERR: ' + result.stderr.substring(0, 2000) : '');
    throw new Error(errMsg);
  }
  if (result.stdout) {
    console.log(result.stdout);
  }

  var jsonPath = path.join(replayOutDir, 'replay_historical_decisions.json');
  if (!fs.existsSync(jsonPath)) {
    throw new Error('Replay harness did not produce expected JSON: ' + jsonPath);
  }
  return JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
}

function findExistingReplay(replayOutDir) {
  var jsonPath = path.join(replayOutDir, 'replay_historical_decisions.json');
  if (fs.existsSync(jsonPath)) {
    return JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  }
  throw new Error('No existing replay JSON found at ' + jsonPath);
}

function ensureCoverageInput(gameRoot) {
  var target = path.resolve(gameRoot, '../.work/replay-results/historical-decision-coverage.json');
  if (fs.existsSync(target)) return target;
  var source = path.resolve(__dirname, 'data/historical_decision_coverage.json');
  if (!fs.existsSync(source)) {
    throw new Error('Historical decision coverage input is missing from both ' + target + ' and ' + source);
  }
  ensureDir(path.dirname(target));
  fs.copyFileSync(source, target);
  console.log('Bootstrapped read-only replay coverage input: ' + target);
  return target;
}

function writeRunProvenance(reportDir, replayJson, coveragePath) {
  var replayPath = path.join(reportDir, 'replay_historical_decisions.json');
  var coverageSnapshot = path.join(reportDir, 'historical_decision_coverage.json');
  fs.writeFileSync(replayPath, JSON.stringify(replayJson, null, 2));
  fs.copyFileSync(coveragePath, coverageSnapshot);
  console.log('Wrote matched replay provenance: ' + replayPath);
  console.log('Wrote coverage input snapshot: ' + coverageSnapshot);
}

function writeAccuracyJson(reportDir, accuracyJson) {
  var p = path.join(reportDir, 'accuracy.json');
  fs.writeFileSync(p, JSON.stringify(accuracyJson, null, 2));
  console.log('Wrote accuracy.json: ' + p);
}

function writeCounterfactualsJson(reportDir, cfJson) {
  // Compact counterfactuals.json without raw trajectories
  var compact = {};
  for (var k in cfJson) {
    if (k !== 'trajectories') compact[k] = cfJson[k];
  }
  var p = path.join(reportDir, 'counterfactuals.json');
  fs.writeFileSync(p, JSON.stringify(compact, null, 2));
  console.log('Wrote counterfactuals.json: ' + p);

  // Raw trajectories in separate file
  if (cfJson.trajectories) {
    var tp = path.join(reportDir, 'counterfactuals_trajectories.json');
    fs.writeFileSync(tp, JSON.stringify(cfJson.trajectories, null, 2));
    console.log('Wrote counterfactuals_trajectories.json: ' + tp);
  }
}

function writePromotionGateTests(reportDir, cfJson) {
  // Generate canonical rejection verdicts for documentation
  var endpointOnlyCandidate = {
    id: 'endpoint-only-test',
    provenance: { source: 'test', date: new Date().toISOString().split('T')[0] },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: ['gdp_level'], social: [] },
    comparableRequired: ['gdp_level'],
    eraImprovements: {
      '2008-2016': { gdp_level: { maeDelta: -0.5 } },
      '2017-2024': { gdp_level: { maeDelta: -0.5 } }
    },
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated against official sources with full disclosure.',
    holdoutDisclosure: 'Holdout period 2025+ reserved.',
    endpointOnly: true,
    usesNonComparablePrimary: false,
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };

  var nonComparableCandidate = {
    id: 'non-comparable-test',
    provenance: { source: 'test', date: new Date().toISOString().split('T')[0] },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: [], social: [] },
    comparableRequired: [],
    eraImprovements: {},
    debtIdentityCheck: true,
    cadenceInvarianceCheck: true,
    calibrationDisclosure: 'Calibrated.',
    holdoutDisclosure: 'None.',
    endpointOnly: false,
    usesNonComparablePrimary: true,
    autoEdit: false,
    reproducibility: {
      command: 'node run_accuracy.js --date 2026-12-07',
      engineHash: promotionGates.VALIDATED_ENGINE_HASH,
      dataHash: promotionGates.VALIDATED_DATA_HASH
    }
  };

  var missingArtifactCandidate = {
    id: 'missing-artifact-test',
    provenance: { source: 'test', date: new Date().toISOString().split('T')[0] },
    methodologicalRelevance: { scenarioMatch: true, cadenceMatch: true, decisionWindowDocumented: true },
    metricMapping: { fred: ['gdp_level'], social: [] },
    comparableRequired: ['gdp_level'],
    eraImprovements: {
      '2008-2016': { gdp_level: { maeDelta: -0.5 } },
      '2017-2024': { gdp_level: { maeDelta: -0.5 } }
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

  var mockAccuracy = {
    meta: { generatedDate: new Date().toISOString() },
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

  var verdicts = {
    endpointOnly: promotionGates.evaluateCandidate(endpointOnlyCandidate, { id: 'baseline' }, mockAccuracy, cfJson),
    nonComparable: promotionGates.evaluateCandidate(nonComparableCandidate, { id: 'baseline' }, mockAccuracy, cfJson),
    missingArtifact: promotionGates.evaluateCandidate(missingArtifactCandidate, { id: 'baseline' }, null, cfJson)
  };

  var p = path.join(reportDir, 'promotion_gate_tests.json');
  fs.writeFileSync(p, JSON.stringify({
    meta: {
      generatedAt: new Date().toISOString(),
      note: 'Canonical rejection verdicts. All three candidates should be non-promotable.'
    },
    verdicts: verdicts
  }, null, 2));
  console.log('Wrote promotion_gate_tests.json: ' + p);
}

function writeAccuracyMd(reportDir, accuracyJson, cfJson) {
  var lines = [];
  lines.push('# Accuracy Laboratory Report');
  lines.push('');
  lines.push('Generated: ' + new Date().toISOString());
  lines.push('');
  lines.push('## Meta');
  lines.push('');
  lines.push('- Source: ' + (accuracyJson.meta && accuracyJson.meta.source || 'unknown'));
  lines.push('- Generated date: ' + (accuracyJson.meta && accuracyJson.meta.generatedDate || 'unknown'));
  lines.push('- Cadence: ' + (accuracyJson.meta && accuracyJson.meta.cadence || 'unknown'));
  lines.push('- Normalization note: ' + (accuracyJson.meta && accuracyJson.meta.normalizationNote || ''));
  if (accuracyJson.meta && accuracyJson.meta.paths) {
    lines.push('- Related files:');
    for (var pk in accuracyJson.meta.paths) {
      lines.push('  - ' + pk + ': ' + accuracyJson.meta.paths[pk]);
    }
  }
  lines.push('');
  lines.push('### Disclosures');
  lines.push('');
  lines.push(accuracyJson.meta && accuracyJson.meta.calibrationDisclosure || '');
  lines.push('');
  lines.push('## Isolation Audit');
  lines.push('');
  lines.push('- Compared pre-decision quarters: ' + (accuracyJson.isolation && accuracyJson.isolation.comparedPreDecisionQuarters || 'N/A'));
  lines.push('- First digest difference turn: ' + (accuracyJson.isolation && accuracyJson.isolation.firstDigestDifferenceTurn || 'N/A'));
  lines.push('- Expected first difference turn: ' + (accuracyJson.isolation && accuracyJson.isolation.expectedFirstDigestDifferenceTurn || 'N/A'));
  lines.push('');
  lines.push('## Harness Assertions');
  lines.push('');
  var ha = accuracyJson.harnessAssertions || {};
  lines.push('- Passed: ' + ha.passed);
  lines.push('- Failure count: ' + ha.failureCount);
  if (ha.failures && ha.failures.length) {
    ha.failures.forEach(function(f) { lines.push('  - FAIL: ' + f); });
  }
  lines.push('');

  function emitScores(title, scores) {
    lines.push('## ' + title);
    lines.push('');
    var eras = Object.keys(scores || {});
    eras.forEach(function(era) {
      lines.push('### Era: ' + era);
      lines.push('');
      lines.push('| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |');
      lines.push('|--------|---|-----|------|------------|-----------------|------|');
      var metrics = Object.keys(scores[era] || {});
      metrics.forEach(function(m) {
        var s = scores[era][m];
        lines.push('| ' + m + ' | ' + s.n + ' | ' + (s.mae !== null ? s.mae.toFixed(4) : 'N/A') +
          ' | ' + (s.rmse !== null ? s.rmse.toFixed(4) : 'N/A') +
          ' | ' + s.comparable + ' | ' + s.referenceClass + ' | ' + s.unit + ' |');
      });
      lines.push('');
    });
  }

  var perEra = accuracyJson.perEra || {};
  emitScores('Control — FRED Macro', perEra.control && perEra.control.fred);
  emitScores('Control — Social (diagnostic only, authored bundled references)', perEra.control && perEra.control.social);
  emitScores('Control — Determinants (diagnostic only)', perEra.control && perEra.control.determinants);
  emitScores('Bounded — FRED Macro', perEra.bounded && perEra.bounded.fred);
  emitScores('Bounded — Social (diagnostic only, authored bundled references)', perEra.bounded && perEra.bounded.social);
  emitScores('Bounded — Determinants (diagnostic only)', perEra.bounded && perEra.bounded.determinants);

  // Counterfactual summary
  if (cfJson) {
    lines.push('## Counterfactuals');
    lines.push('');
    lines.push('- Window: ' + (cfJson.meta && cfJson.meta.windowNote || 'N/A'));
    lines.push('- Branches: ' + (cfJson.meta && cfJson.meta.branchCount || 0));
    lines.push('- Driver note: ' + (cfJson.meta && cfJson.meta.driverNote || ''));
    lines.push('');
    lines.push('### Branch Summary');
    lines.push('');
    lines.push('| Branch | Policy | Decision Turn | From | To | Isolated | Deterministic Hash |');
    lines.push('|--------|--------|---------------|------|----|----------|--------------------|');
    var branches = cfJson.branches || [];
    branches.forEach(function(b) {
      lines.push('| ' + b.label + ' | ' + b.policyId + ' | ' + b.decisionTurn +
        ' | ' + (b.from !== null ? b.from : 'N/A') +
        ' | ' + (b.to !== null ? b.to : 'N/A') +
        ' | ' + (b.isolation && b.isolation.preDigestMatch) +
        ' | ' + (b.deterministicHash ? b.deterministicHash.substring(0, 16) + '...' : 'N/A') + ' |');
    });
    lines.push('');
    lines.push('### Isolation Audit Detail');
    lines.push('');
    lines.push('| Branch | Pre-digest match | Control digest (prefix) | Treatment digest (prefix) | First diff turn |');
    lines.push('|--------|------------------|------------------------|---------------------------|-----------------|');
    branches.forEach(function(b) {
      var iso = b.isolation || {};
      lines.push('| ' + b.label + ' | ' + iso.preDigestMatch +
        ' | ' + (iso.controlPreDigest ? iso.controlPreDigest.substring(0, 16) + '...' : 'N/A') +
        ' | ' + (iso.treatmentPreDigest ? iso.treatmentPreDigest.substring(0, 16) + '...' : 'N/A') +
        ' | ' + (iso.firstDigestDiffTurn || 'N/A') + ' |');
    });
    lines.push('');
  }

  lines.push('---');
  lines.push('This report is generated by the accuracy-laboratory backend. It does not claim historical validation; through-2024 observations are inspected calibration references, not pristine holdouts.');

  var mdPath = path.join(reportDir, 'accuracy.md');
  fs.writeFileSync(mdPath, lines.join('\n'));
  console.log('Wrote accuracy.md: ' + mdPath);
}

function main() {
  var args = parseArgs(process.argv);
  var date = args.date || new Date().toISOString().split('T')[0];
  var outDir = path.resolve(args.outDir || path.resolve(__dirname, 'reports'));
  var gameRoot = path.resolve(args.gameRoot || path.resolve(__dirname, '..'));
  var skipReplay = !!args.skipReplay;
  var reportDir = path.join(outDir, date);
  ensureDir(reportDir);

  var replayOutDir = path.join(outDir, '.replay-tmp');
  ensureDir(replayOutDir);
  var coveragePath = ensureCoverageInput(gameRoot);

  // Step 1: Replay harness
  var replayJson;
  if (skipReplay) {
    console.log('Skipping replay harness (--skip-replay); loading existing JSON...');
    replayJson = findExistingReplay(replayOutDir);
  } else {
    replayJson = runReplayHarness(gameRoot, replayOutDir);
  }
  writeRunProvenance(reportDir, replayJson, coveragePath);

  // Step 2: Normalize accuracy
  var accuracyJson = errorScorer.normalizeReplay(replayJson);
  accuracyJson.meta.paths = {
    accuracyJson: path.join(reportDir, 'accuracy.json'),
    counterfactualsJson: path.join(reportDir, 'counterfactuals.json'),
    counterfactualsTrajectoriesJson: path.join(reportDir, 'counterfactuals_trajectories.json'),
    accuracyMd: path.join(reportDir, 'accuracy.md'),
    promotionGateTestsJson: path.join(reportDir, 'promotion_gate_tests.json')
  };
  writeAccuracyJson(reportDir, accuracyJson);

  // Step 3: Counterfactuals
  var cfOpts = {
    gameRoot: gameRoot,
    maxTurns: args.cfMaxTurns || 12,
    decisionTurn: args.cfDecisionTurn || 6,
    scenarioId: 'gfc2008'
  };
  console.log('Running counterfactuals (maxTurns=' + cfOpts.maxTurns + ', decisionTurn=' + cfOpts.decisionTurn + ')...');
  console.log('Note: This is a diagnostic 12-turn window for speed. Full replay uses 68 turns (2008 Q1 through 2024 Q4).');
  var cfJson = counterfactuals.runCounterfactuals(cfOpts);
  writeCounterfactualsJson(reportDir, cfJson);

  // Step 4: Promotion gate test verdicts
  writePromotionGateTests(reportDir, cfJson);

  // Step 5: Markdown
  writeAccuracyMd(reportDir, accuracyJson, cfJson);

  console.log('Accuracy laboratory run complete. Report directory: ' + reportDir);
}

if (require.main === module) {
  main();
}

module.exports = {
  parseArgs: parseArgs,
  runReplayHarness: runReplayHarness,
  findExistingReplay: findExistingReplay,
  ensureCoverageInput: ensureCoverageInput,
  writeRunProvenance: writeRunProvenance,
  writeAccuracyJson: writeAccuracyJson,
  writeCounterfactualsJson: writeCounterfactualsJson,
  writePromotionGateTests: writePromotionGateTests,
  writeAccuracyMd: writeAccuracyMd,
  main: main
};
