#!/usr/bin/env node
/* Batch equivalent of node --check for the CommonJS diagnostic source inventory. */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--files') args.files = argv[++i];
    else if (argv[i] === '--output') args.output = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  if (!args.files || !args.output) throw new Error('Usage: node batch_syntax_check.js --files inventory.json --output report.json');
  return args;
}

function checkFile(filename) {
  const absolute = path.resolve(filename);
  try {
    let source = fs.readFileSync(absolute, 'utf8');
    // Node accepts a Unix hashbang. Replace it with a same-length comment so
    // line/column locations stay aligned with the original file.
    if (source.startsWith('#!')) source = '//' + source.slice(2);
    new vm.Script(source, { filename: absolute, displayErrors: true });
    return { path: absolute, status: 'passed', error: null };
  } catch (error) {
    return {
      path: absolute,
      status: 'failed',
      error: { name: error.name || 'Error', message: error.message || String(error) },
    };
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const inventory = JSON.parse(fs.readFileSync(args.files, 'utf8'));
  const files = Array.isArray(inventory) ? inventory : inventory.files;
  if (!Array.isArray(files) || files.some(file => typeof file !== 'string')) {
    throw new Error('The inventory must be a JSON array or an object with a files array.');
  }
  const started = process.hrtime.bigint();
  const results = files.map(checkFile);
  const failed = results.filter(result => result.status === 'failed').length;
  const report = {
    schemaVersion: '1.0.0',
    checker: 'node-vm-script-commonjs-batch-v1',
    node: process.version,
    fileCount: results.length,
    passed: results.length - failed,
    failed,
    elapsedMilliseconds: Number(process.hrtime.bigint() - started) / 1e6,
    maxRssKilobytes: process.resourceUsage().maxRSS,
    results,
  };
  fs.mkdirSync(path.dirname(path.resolve(args.output)), { recursive: true });
  fs.writeFileSync(args.output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ fileCount: report.fileCount, passed: report.passed, failed: report.failed, elapsedMilliseconds: report.elapsedMilliseconds, maxRssKilobytes: report.maxRssKilobytes }));
  process.exitCode = failed ? 1 : 0;
}

try {
  main();
} catch (error) {
  console.error(error.stack || error);
  process.exitCode = 2;
}
