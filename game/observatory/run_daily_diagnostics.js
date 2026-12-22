#!/usr/bin/env node
/* One local daily evidence run. Existing nightly artifacts for the same date are
   reused rather than duplicating the append-only upstream calibration ledger. */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');
function parse(argv) {
  var out = { date: new Date().toISOString().slice(0, 10), samples: 8, seeds: 10, bootstrap: 200, years: 1 };
  for (var i = 0; i < argv.length; i++) {
    var key = argv[i], value = argv[i + 1];
    if (key === '--date') out.date = value;
    else if (key === '--samples') out.samples = Number(value);
    else if (key === '--seeds') out.seeds = Number(value);
    else if (key === '--bootstrap') out.bootstrap = Number(value);
    else if (key === '--years') out.years = Number(value);
    else if (key === '--game-root') out.gameRoot = value;
    else if (key === '--skip-nightly') out.skipNightly = true;
    else if (key === '--skip-accuracy') out.skipAccuracy = true;
    if (key.indexOf('--') === 0 && value && value.indexOf('--') !== 0) i++;
  }
  return out;
}
function execute(command, args, cwd, log) {
  var started = new Date();
  console.log('RUN ' + command + ' ' + args.join(' '));
  var r = cp.spawnSync(command, args, { cwd: cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 900000 });
  var record = { command: command, args: args, startedAt: started.toISOString(), completedAt: new Date().toISOString(), exitCode: r.status, stdout: r.stdout, stderr: r.stderr };
  log.push(record);
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.error || r.status !== 0) throw new Error('Daily diagnostic step failed: ' + args[0] + (r.error ? ': ' + r.error.message : ''));
}
function main(argv) {
  var args = parse(argv || process.argv.slice(2));
  var gameRoot = path.resolve(args.gameRoot || path.join(__dirname, '..'));
  var outDir = path.join(__dirname, 'reports', args.date), log = [];
  fs.mkdirSync(outDir, { recursive: true });
  var nightlyMeta = path.join(gameRoot, 'reports', args.date, 'meta.json');
  if (!args.skipNightly && !fs.existsSync(nightlyMeta)) {
    execute(process.execPath, [path.join(gameRoot, 'run_nightly.js'), '10', args.date, path.join(gameRoot, 'reports')], gameRoot, log);
  } else {
    log.push({ step: 'nightly', status: fs.existsSync(nightlyMeta) ? 'reused_existing_dated_run' : 'skipped_unavailable', exitCode: 0 });
  }
  if (!args.skipAccuracy) execute(process.execPath, [path.join(__dirname, 'run_accuracy.js'), '--date', args.date, '--game-root', gameRoot, '--out-dir', path.join(__dirname, 'reports')], __dirname, log);
  execute(process.execPath, [path.join(__dirname, 'build_research_queue.js'), '--report-dir', outDir], __dirname, log);
  execute(process.execPath, [path.join(__dirname, 'run_monte_carlo.js'), '--date', args.date, '--game-root', gameRoot, '--out-dir', outDir, '--samples', String(args.samples), '--seeds', String(args.seeds), '--bootstrap', String(args.bootstrap)], __dirname, log);
  execute(process.execPath, [path.join(__dirname, 'run_cadence.js'), '--date', args.date, '--game-root', gameRoot, '--out-dir', outDir, '--years', String(args.years)], __dirname, log);
  var python = process.env.PYTHON || 'python';
  execute(python, [path.join(__dirname, 'scripts', 'build_run_status.py'), '--date', args.date], __dirname, log);
  execute(python, [path.join(__dirname, 'scripts', 'build_deck_data.py'), '--date', args.date, '--accuracy-dir', outDir], __dirname, log);
  fs.writeFileSync(path.join(outDir, 'daily_execution_log.json'), JSON.stringify({ schemaVersion: 1, date: args.date, steps: log }, null, 2) + '\n');
  console.log('Daily evidence run complete: ' + outDir);
}
if (require.main === module) { try { main(); } catch (error) { console.error(error.stack || error); process.exitCode = 1; } }
module.exports = { parse: parse, main: main };
