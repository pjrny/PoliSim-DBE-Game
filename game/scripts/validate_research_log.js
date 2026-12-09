'use strict';
const fs = require('fs');
const path = require('path');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const root = path.resolve(__dirname, '..');
const input = process.argv[2] || path.join(root, 'audits', 'research-log.example.json');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'audits', 'research-log.schema.json'), 'utf8'));
const document = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const validate = ajv.compile(schema);
if (!validate(document)) {
  console.error(JSON.stringify(validate.errors, null, 2));
  process.exit(1);
}
console.log('VALID JSON Schema 2020-12 with date/date-time formats: ' + path.relative(root, path.resolve(input)).replace(/\\/g, '/'));
