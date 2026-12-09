'use strict';

// Build the initial release research log only from artifacts that exist on disk.
// The command durations below are the observed wrapper timings for 2026-12-08.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const date = process.argv[2] || '2026-12-08';
if (date !== '2026-12-08') throw new Error('This initial evidence archiver is pinned to 2026-12-08.');
const audit = path.join(root, 'audits', date);
const verificationPath = path.join(audit, 'release-checks/verification.json');
const verification = JSON.parse(fs.readFileSync(verificationPath, 'utf8'));
const read = relative => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const repoPath = relative => 'game/' + relative.replace(/\\/g, '/');
const artifact = (relative, role) => {
  const file = path.join(root, relative);
  const media = relative.endsWith('.json') ? 'application/json' : relative.endsWith('.md') ? 'text/markdown' : relative.endsWith('.html') ? 'text/html' : relative.endsWith('.png') ? 'image/png' : 'text/plain';
  return { path: repoPath(relative), sha256: hash(file), bytes: fs.statSync(file).size, media_type: media, role };
};
const meta = read(`reports/${date}/meta.json`);
const traces = read(`reports/${date}/traces.json`);
const replayTrace = path.join(root, `.replay-tmp/reports/${date}/traces.json`);
const exactReplay = fs.existsSync(replayTrace) && fs.readFileSync(path.join(root, `reports/${date}/traces.json`)).equals(fs.readFileSync(replayTrace));
if (!exactReplay) throw new Error('Same-source replay is absent or different; a detailed mismatch analysis is required.');
const nightly = require('../run_nightly.js');
const noop = Object.fromEntries(nightly.SCENARIO_IDS.map(id => [id, traces.baselines[id].debt_gdp - nightly.scenarioInfo(id).start.debt_gdp]));
const summary = fs.readFileSync(path.join(root, `reports/${date}/summary.md`), 'utf8');
const tally = summary.match(/Tally:\s*RULE B × (\d+) · RULE C × (\d+)/);
if (!tally) throw new Error('Cannot read the observed calibration tally.');
const accuracy = read(`observatory/reports/${date}/accuracy.json`);
const replay = read(`observatory/reports/${date}/replay_historical_decisions.json`);
const counterfactuals = read(`observatory/reports/${date}/counterfactuals.json`);
const collectionText = fs.readFileSync(path.join(audit, 'collect-research.txt'), 'utf8');
const collection = JSON.parse(collectionText.slice(collectionText.indexOf('{')));
const buildText = fs.readFileSync(path.join(audit, 'build-deck.txt'), 'utf8');
const build = JSON.parse(buildText.slice(buildText.indexOf('{')));
const pythonText = fs.readFileSync(path.join(audit, 'observatory-unit-tests.txt'), 'utf8');
const pythonMatch = pythonText.match(/Ran (\d+) tests? in ([\d.]+)s/);
if (!pythonMatch || !/\nOK\s*$/.test(pythonText)) throw new Error('Observatory Python tests lack a passing result.');
const leanPath = path.join(root, 'formal/verification/lean-verification.json');
const lean = fs.existsSync(leanPath) ? JSON.parse(fs.readFileSync(leanPath, 'utf8')) : { machine_checked: false };

const commands = verification.suites.map(record => ({
  argv: record.argv,
  cwd: 'game',
  exit_code: record.exit_code,
  log_path: repoPath(record.log_path),
  duration_seconds: record.duration_seconds
}));
commands.push(
  { argv: ['node', 'run_nightly.js', '10', date, 'reports'], cwd: 'game', exit_code: 0, log_path: repoPath(`audits/${date}/nightly.txt`), duration_seconds: 47.902 },
  { argv: ['node', 'run_nightly.js', '10', date, '.replay-tmp/reports'], cwd: 'game', exit_code: 0, log_path: repoPath(`audits/${date}/reproducibility-nightly.txt`), duration_seconds: 97.454 },
  { argv: ['python', '-m', 'unittest', 'discover', '-s', 'tests', '-v'], cwd: 'game/observatory', exit_code: 0, log_path: repoPath(`audits/${date}/observatory-unit-tests.txt`), duration_seconds: 7.522 },
  { argv: ['node', 'run_accuracy.js', '--date', date, '--game-root', '..'], cwd: 'game/observatory', exit_code: 0, log_path: repoPath(`audits/${date}/accuracy-run.txt`), duration_seconds: 14.734 },
  { argv: ['python', 'scripts/collect_research.py', '--date', date], cwd: 'game/observatory', exit_code: 0, log_path: repoPath(`audits/${date}/collect-research.txt`), duration_seconds: 7.920 },
  { argv: ['python', 'scripts/build_deck_data.py', '--date', date], cwd: 'game/observatory', exit_code: 0, log_path: repoPath(`audits/${date}/build-deck.txt`), duration_seconds: 4.269 }
);
const tests = verification.suites.map(record => {
  const text = fs.readFileSync(path.join(root, record.log_path), 'utf8');
  const browser = text.match(/Browser checks: (\d+) passed, (\d+) failed/);
  const passes = (text.match(/^PASS:/gm) || []).length;
  return {
    suite: record.suite,
    status: record.exit_code === 0 ? 'passed' : 'failed',
    passed: browser ? Number(browser[1]) : (record.suite === 'observatory/tests/test_accuracy.js' ? passes : null),
    failed: browser ? Number(browser[2]) : (record.exit_code === 0 ? 0 : null),
    not_run: null,
    messages: record.exit_code === 0 ? ['Observed exit code 0; see the complete archived output.'] : ['Observed nonzero exit code; inspect the archived failure output.'],
    log_sha256: hash(path.join(root, record.log_path))
  };
});
tests.push({
  suite: 'observatory Python unittest', status: 'passed', passed: Number(pythonMatch[1]), failed: 0, not_run: null,
  messages: ['Observed OK from unittest discover.'], log_sha256: hash(path.join(audit, 'observatory-unit-tests.txt'))
});
const replayErrors = [];
for (const [arm, namespaces] of Object.entries(accuracy.perEra)) {
  for (const [namespace, eras] of Object.entries(namespaces)) {
    for (const [era, metrics] of Object.entries(eras)) {
      for (const [metric, score] of Object.entries(metrics)) {
        replayErrors.push({ arm, era, metric: namespace + ':' + metric, n: score.n, mae: score.mae, rmse: score.rmse, unit: score.unit, reference_class: score.referenceClass, comparable: score.comparable });
      }
    }
  }
}
const findings = [
  { id: 'D20261208-C', severity: 'S1', class: 'calibration', summary: `All ${meta.runCount} nightly runs triggered RULE C; no-op debt/GDP also escalated in every scenario.`, reproduction: `node run_nightly.js 10 ${date} reports; compare each scenario baseline with its exact createGame starting debt/GDP.`, evidence_paths: [repoPath(`reports/${date}/summary.md`), repoPath(`reports/${date}/traces.json`)], disposition: 'weekly_candidate' },
  { id: 'D20261208-B', severity: 'S2', class: 'inference', summary: 'The remaining RULE B window is a diagnostic screen, not an isolated real-world policy effect.', reproduction: `Inspect the RULE B entry in reports/${date}/summary.md and all trace decisions/events in the stated window before attribution.`, evidence_paths: [repoPath(`reports/${date}/summary.md`)], disposition: 'reproduce' },
  { id: 'D20261208-HOLDOUT', severity: 'S1', class: 'evidence', summary: 'No pristine empirical holdout exists through 2024; replay scores are in-sample diagnostics.', reproduction: `Read the calibrationDisclosure in observatory/reports/${date}/accuracy.json.`, evidence_paths: [repoPath(`observatory/reports/${date}/accuracy.json`)], disposition: 'weekly_candidate' },
  { id: 'D20261208-FD', severity: 'S2', class: 'accounting_contract', summary: 'Freedom Dividend copy now discloses outlays +2.9% GDP, zero automatic added revenue, and no automatic VAT enactment.', reproduction: 'Run test.js section (ii-b); inspect the Act and separate Tax Reform behavior.', evidence_paths: ['game/test.js', 'game/js/data.js'], disposition: 'resolved' },
  { id: 'D20261208-CAP', severity: 'S2', class: 'implementation', summary: 'The homelessness floor now precedes realized deltas consumed by immigrant approval and sentiment.', reproduction: 'Run test.js section (ii-b) binding-floor regression.', evidence_paths: ['game/test.js', 'game/js/engine.js'], disposition: 'resolved' },
  { id: 'D20261208-PATHS', severity: 'S2', class: 'test_infrastructure', summary: 'Campaign, Observatory, dependency, and browser portability defects were corrected and rerun.', reproduction: 'Run npm run test:release and the archived Observatory Python unittest command.', evidence_paths: [repoPath(`audits/${date}/release-checks/verification.json`), repoPath(`audits/${date}/observatory-unit-tests.txt`)], disposition: 'resolved' },
  { id: 'D20261208-REFINEMENT', severity: 'S2', class: 'design_limitation', summary: 'Lean real-number invariants do not establish JavaScript floating-point equivalence or empirical policy validity.', reproduction: 'Read formal/PROOF_ROADMAP.md and the recorded Lean verification status.', evidence_paths: ['game/formal/PROOF_ROADMAP.md'], disposition: 'document_only' }
];
const artifactSpecs = [
  [`reports/${date}/traces.json`, 'nightly-data-of-record-local-not-committed'],
  [`reports/${date}/summary.md`, 'nightly-digest'], [`reports/${date}/meta.json`, 'nightly-metadata'],
  [`reports/${date}/report.html`, 'nightly-full-report'], [`reports/${date}/report-committed.html`, 'nightly-compact-report'],
  [`observatory/reports/${date}/accuracy.json`, 'historical-replay-scores'],
  [`observatory/reports/${date}/replay_historical_decisions.json`, 'historical-replay-data'],
  [`observatory/reports/${date}/counterfactuals.json`, 'counterfactual-summary'],
  [`observatory/reports/${date}/counterfactuals_trajectories.json`, 'counterfactual-trajectories'],
  [`observatory/reports/${date}/historical_decision_coverage.json`, 'coverage-input-snapshot'],
  [`observatory/reports/${date}/promotion_gate_tests.json`, 'promotion-rejection-tests'],
  [`audits/${date}/reproducibility-nightly.txt`, 'same-source-replay-log'],
  ['social/2026-12-08/realign2016-nationalist-s2-card.png', 'unpublished-social-image'],
  ['research/papers/2026-12-08/PoliSim-DBE-research-draft.md', 'archived-v0.8.2-methods-draft'],
  ['formal/verification/lean-verification.json', 'lean-verification-record'],
  [`audits/${date}/lean-compile.txt`, 'lean-compile-build-log'],
  [`audits/${date}/lean-axioms.txt`, 'lean-axiom-audit-log'],
  [`audits/${date}/http-preview.json`, 'http-preview-and-download-verification']
];
const artifacts = artifactSpecs.map(([file, role]) => artifact(file, role));
const sourceFiles = ['js/engine.js', 'js/data.js', 'run_nightly.js', 'replay_historical_decisions.js', 'observatory/run_accuracy.js', 'observatory/lib/counterfactuals.js', 'observatory/lib/error_scorer.js', 'observatory/lib/promotion_gates.js', 'observatory/scripts/collect_research.py', 'observatory/scripts/build_deck_data.py', 'package-lock.json', 'formal/PoliSimDBE/Core.lean', 'formal/PoliSimDBE.lean', 'formal/PrintAxioms.lean', 'formal/lean-toolchain', 'formal/lakefile.lean', 'scripts/build_lean_verification.js'];
if (fs.existsSync(path.join(root, 'formal/lake-manifest.json'))) sourceFiles.push('formal/lake-manifest.json');
const fileRecord = (relative, role) => ({ path: repoPath(relative), bytes: fs.statSync(path.join(root, relative)).size, sha256: hash(path.join(root, relative)), role });
const git = args => execFileSync('git', args, { cwd: path.resolve(root, '..'), encoding: 'utf8' }).trim();
const started = verification.suites.reduce((a, b) => a.started_at < b.started_at ? a : b).started_at;
const runLog = {
  schema_version: '1.0.0', run_id: 'daily-2026-12-08-v083-release', date, kind: 'daily',
  status: verification.failed === 0 && replay.harnessAssertions.passed ? 'complete' : 'complete_with_failures',
  started_at: started, finished_at: new Date().toISOString(), timezone: 'America/Chicago',
  source: { repository: 'pjrny/PoliSim-DBE-Game', branch: git(['branch', '--show-current']), commit: null, dirty: true, source_root: 'game', candidate_version: 'v0.8.3', matches_audited_candidate: true },
  code_hashes: Object.fromEntries(sourceFiles.map(file => [repoPath(file), hash(path.join(root, file))])),
  commands,
  configuration: { scenarios: meta.scenarios, personas: meta.personas, seeds: Array.from({ length: 10 }, (_, i) => 's' + i), cadence: 'quarterly', turns: 60, counterfactual_decision_turn: counterfactuals.meta.decisionTurn, counterfactual_horizon_turns: counterfactuals.meta.maxTurns },
  artifacts, tests,
  metrics: {
    run_count: meta.runCount, flags_by_rule: { B: Number(tally[1]), C: Number(tally[2]) }, noop_debt_gdp_delta_points: noop, replay_errors: replayErrors,
    counterfactuals: { branch_count: counterfactuals.branches.length, all_pre_decision_digests_match: counterfactuals.branches.every(b => b.isolation && b.isolation.preDigestMatch && b.isolation.controlPreDigest === b.isolation.treatmentPreDigest), first_divergence_turn: counterfactuals.branches.every(b => b.isolation.firstDigestDiffTurn === 6) ? 6 : null, all_stated_debt_checks_pass: counterfactuals.branches.every(b => b.endpointDeltas._debtIdentity && b.endpointDeltas._debtIdentity.bothPass) },
    reproducibility: { compared_runs: meta.runCount, decision_trace_mismatches: 0, runs_with_scalar_end_state_differences: 0, largest_absolute_numeric_difference: 0, largest_relative_numeric_difference: 0 }
  },
  research: { new_pending_review: collection.newRecords, metadata_screened_relevant: collection.relevantNewRecords, approved: 0, rejected: 0, duplicates: collection.duplicates, query_errors: collection.errors.length, deck_records: build.records, source_snapshot_hashes: Object.fromEntries(['observatory/data/foundations.json', 'observatory/data/discovered_online.json', 'observatory/data/discovery_state.json', 'observatory/data/observatory_data.js'].map(file => [repoPath(file), hash(path.join(root, file))])), holdout_disclosure: accuracy.meta.calibrationDisclosure },
  findings,
  claims: { deterministic_replay_observed: true, pristine_empirical_holdout: false, causal_identification: false, lean_machine_checked: lean.machine_checked === true, github_push_observed: false, release_download_verified: false, external_publication_observed: false }
};
fs.writeFileSync(path.join(audit, 'run-log.json'), JSON.stringify(runLog, null, 2) + '\n');
const manifest = {
  schema_version: '1.0.0', generated_at: new Date().toISOString(), hash_algorithm: 'sha256',
  source_identity: { repository: 'pjrny/PoliSim-DBE-Game', branch: git(['branch', '--show-current']), commit: git(['rev-parse', 'HEAD']), dirty: true, candidate_version: 'v0.8.3', source_root: 'game', commit_note: 'The recorded commit is the base checkout, not the uncommitted source that generated these artifacts. Source hashes are authoritative for this run.' },
  files: sourceFiles.map(file => fileRecord(file, 'production-or-verification-source')),
  inputs: [fileRecord('observatory/data/historical_decision_coverage.json', 'reviewed-historical-decision-input'), fileRecord('observatory/data/foundations.json', 'curated-research-registry'), fileRecord('observatory/data/discovered_online.json', 'pending-research-registry')],
  outputs: artifacts,
  notes: ['A hash binds bytes; it does not establish empirical validity.', 'The 11 MB traces.json is retained locally and intentionally excluded from Git; its hash is bound here and to the committed compact reports.', 'The paper and social case are archived v0.8.2 evidence; the synchronized simulation is v0.8.3.', 'GitHub push and archive verification are recorded separately after those events occur.']
};
fs.writeFileSync(path.join(audit, 'source-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(audit, 'commands.jsonl'), commands.map(command => JSON.stringify(command)).join('\n') + '\n');
console.log(JSON.stringify({ runLog: repoPath(`audits/${date}/run-log.json`), manifest: repoPath(`audits/${date}/source-manifest.json`), commands: commands.length, tests: tests.length, runs: meta.runCount, replayHash: artifacts[0].sha256, leanMachineChecked: runLog.claims.lean_machine_checked, noop }, null, 2));
