'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const audit = path.join(root, 'audits/2026-12-08');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const compileLog = read('audits/2026-12-08/lean-compile.txt');
const axiomLog = read('audits/2026-12-08/lean-axioms.txt');
const environmentLog = read('audits/2026-12-08/lean-environment.txt');
if (!/lean_exit=0/.test(compileLog) || !/build_exit=0/.test(compileLog) || !/Build completed successfully\./.test(compileLog)) {
  throw new Error('Lean compile/build success was not observed.');
}
if (!/axiom_audit_exit=0/.test(axiomLog) || !/Lean \(version 4\.19\.0,/.test(environmentLog)) {
  throw new Error('Lean environment or axiom audit is incomplete.');
}

const declarations = [
  'totalDeficit_eq_primaryDeficit_add_interest',
  'nextDebt_eq_primary_plus_interest',
  'nextDebt_ge_of_deficit_nonneg',
  'nextDebt_le_of_deficit_nonpos',
  'debtToGDP_nonneg',
  'debtToGDP_pos',
  'logistic_pos',
  'logistic_lt_one',
  'effectiveAnnualRate_bounds',
  'debtGrowthDrag_bounds'
];
const expectedAxioms = ['propext', 'Classical.choice', 'Quot.sound'];
for (const declaration of declarations) {
  const line = `'PoliSimDBE.${declaration}' depends on axioms: [propext, Classical.choice, Quot.sound]`;
  if (!axiomLog.includes(line)) throw new Error('Missing or unexpected axiom audit for ' + declaration);
}
const declarationLines = axiomLog.split(/\r?\n/).filter(line => line.includes('depends on axioms:'));
if (declarationLines.length !== declarations.length) throw new Error('Unexpected declaration audit count.');

const sourceFiles = [
  'formal/PoliSimDBE/Core.lean',
  'formal/PoliSimDBE.lean',
  'formal/PrintAxioms.lean',
  'formal/lean-toolchain',
  'formal/lakefile.lean',
  'formal/lake-manifest.json'
];
const forbidden = [];
for (const relative of sourceFiles.filter(file => file.endsWith('.lean'))) {
  const text = read(relative);
  for (const match of text.matchAll(/\b(sorry|axiom|unsafe)\b|set_option\s+[^\n]*warning/gi)) {
    forbidden.push({ path: 'game/' + relative.replace(/\\/g, '/'), token: match[0] });
  }
}
if (forbidden.length) throw new Error('Placeholder, added axiom, unsafe declaration, or warning suppression found: ' + JSON.stringify(forbidden));

const artifactFiles = [
  'audits/2026-12-08/lean-compile.txt',
  'audits/2026-12-08/lean-environment.txt',
  'audits/2026-12-08/lean-axioms.txt',
  'audits/2026-12-08/lean-compile-attempt1.txt',
  'audits/2026-12-08/lean-compile-attempt2.txt'
];
const record = relative => ({
  path: 'game/' + relative.replace(/\\/g, '/'),
  bytes: fs.statSync(path.join(root, relative)).size,
  sha256: hash(path.join(root, relative))
});
const output = {
  schema_version: '1.0.0',
  generated_at: new Date().toISOString(),
  machine_checked: true,
  lean: {
    version: '4.19.0',
    commit: '6caaee842e9495688c1567e78c0e68dbb96942aa',
    lake_version: '5.0.0-6caaee8',
    platform: 'x86_64-w64-windows-gnu'
  },
  mathlib: {
    tag: 'v4.19.0',
    commit: 'c44e0c8ee63ca166450922a373c7409c5d26b00b'
  },
  commands: [
    { argv: ['lake', 'env', 'lean', 'PoliSimDBE/Core.lean'], cwd: 'game/formal', exit_code: 0 },
    { argv: ['lake', 'build'], cwd: 'game/formal', exit_code: 0 },
    { argv: ['lake', 'env', 'lean', 'PrintAxioms.lean'], cwd: 'game/formal', exit_code: 0 }
  ],
  declarations: declarations.map(name => ({ name: 'PoliSimDBE.' + name, kernel_accepted: true, axioms: expectedAxioms })),
  standard_foundational_axioms: expectedAxioms,
  custom_axioms_added: false,
  placeholders_or_unsafe_declarations: forbidden,
  noncomputable_definitions: ['debtToGDP', 'logistic', 'effectiveAnnualRate', 'debtGrowthDrag'],
  source_files: sourceFiles.map(record),
  evidence_files: artifactFiles.map(record),
  scope: [
    'Exact real-number deficit and debt-stock identities.',
    'Monotonicity of the debt update under signed deficit and nonnegative-duration assumptions.',
    'Debt/GDP nonnegativity and positivity under explicit sign assumptions.',
    'Strict logistic, effective-interest-rate, and growth-drag bounds.'
  ],
  not_proven: [
    'JavaScript floating-point or runtime equivalence.',
    'Empirical calibration or forecast accuracy.',
    'Economic elasticities, causal policy effects, or election behavior.',
    'Consistency of every policy, event, and report with the formal subset.'
  ]
};
const destination = path.join(root, 'formal/verification/lean-verification.json');
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ destination: 'game/formal/verification/lean-verification.json', machine_checked: output.machine_checked, declarations: declarations.length, custom_axioms_added: false }, null, 2));
