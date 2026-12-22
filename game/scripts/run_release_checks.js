'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const oi = args.indexOf('--output');
const output = path.resolve(root, oi >= 0 && args[oi + 1] ? args[oi + 1] : 'audits/release-verification');
fs.mkdirSync(output, { recursive: true });
const suites = [
  'test.js', 'test_time_macro.js', 'fiscal_test.js', 'test_finance_corrections.js',
  'test_media_outcomes.js', 'test_industrial_dynamics.js', 'test_campaign_cadence.js',
  'test_vnext_integration.js', 'test_nightly_rules.js', 'test_ai_isolation.js',
  'test_candidate_elections.js', 'test_election_resolution.js', 'test_court.js',
  'support_vnext_test.js', 'test_theme_static.js', 'test_vice_balance.js',
  'test_weekly_events.js', 'validate.js', 'observatory/tests/test_accuracy.js',
  'observatory/tests/test_diagnostics.js', 'observatory/tests/test_formal_fixtures.js',
  'observatory/tests/test_static_server.js', 'observatory/tests/test_browser_observatory.js',
  'test_browser_controls.js'
];
const records = [];
for (const suite of suites) {
  const started = new Date();
  const log = suite.replace(/[\\/]/g, '-').replace(/\.js$/i, '') + '.txt';
  const result = spawnSync(process.execPath, [path.join(root, suite)], {
    cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 300000,
    env: { ...process.env, NO_COLOR: '1' }
  });
  const finished = new Date();
  const text = (result.stdout || '') + (result.stderr || '') + (result.error ? '\n' + result.error.stack : '');
  fs.writeFileSync(path.join(output, log), text);
  const record = { suite, argv: [process.execPath, suite], cwd: root, started_at: started.toISOString(), finished_at: finished.toISOString(), duration_seconds: (finished - started) / 1000, exit_code: result.status, signal: result.signal, log_path: path.relative(root, path.join(output, log)).replace(/\\/g, '/') };
  records.push(record);
  console.log((result.status === 0 ? 'PASS ' : 'FAIL ') + suite + ' · ' + record.duration_seconds.toFixed(3) + 's');
}
const schemaStart = new Date();
const schemaResult = spawnSync(process.execPath, [path.join(root, 'scripts', 'validate_research_log.js'), path.join(root, 'operations', 'research-log.example.json')], { cwd: root, encoding: 'utf8' });
const schemaEnd = new Date();
const schemaText = (schemaResult.stdout || '') + (schemaResult.stderr || '');
fs.writeFileSync(path.join(output, 'research-log-schema.txt'), schemaText);
records.push({ suite: 'research-log.schema.json + example', argv: [process.execPath, 'scripts/validate_research_log.js', 'operations/research-log.example.json'], cwd: root, started_at: schemaStart.toISOString(), finished_at: schemaEnd.toISOString(), duration_seconds: (schemaEnd - schemaStart) / 1000, exit_code: schemaResult.status, signal: schemaResult.signal, log_path: path.relative(root, path.join(output, 'research-log-schema.txt')).replace(/\\/g, '/') });
console.log((schemaResult.status === 0 ? 'PASS ' : 'FAIL ') + 'research-log.schema.json + example');
const summary = { generated_at: new Date().toISOString(), node: process.version, platform: process.platform, suites: records, passed: records.filter(r => r.exit_code === 0).length, failed: records.filter(r => r.exit_code !== 0).length };
fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('Release checks: ' + summary.passed + ' passed, ' + summary.failed + ' failed.');
process.exitCode = summary.failed ? 1 : 0;
