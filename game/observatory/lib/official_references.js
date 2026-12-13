/* Official FRED endpoint references aligned to the historical replay convention. */
'use strict';
var fs = require('fs');
var path = require('path');
var DEFINITIONS = [
  { key: 'gdp_level', label: 'Real GDP', unit: '$bn chained 2017', series: 'GDPC1', basis: 'Q4 / final-quarter observation' },
  { key: 'gdp_nominal', label: 'Nominal GDP', unit: '$bn SAAR', series: 'GDP', basis: 'Q4 / final-quarter observation' },
  { key: 'unemployment', label: 'Unemployment', unit: 'percentage points', series: 'UNRATE', basis: 'October monthly observation used by the existing replay q4Value helper' },
  { key: 'debt_gdp', label: 'Debt/GDP', unit: 'percentage points', series: 'GFDEGDQ188S', basis: 'Q4 / final-quarter observation' },
  { key: 'inflation', label: 'CPI inflation', unit: 'percentage points', series: 'CPIAUCSL', basis: 'Q4/Q4 using the existing replay q4Value helper' },
  { key: 'med_income', label: 'Real median household income', unit: 'dollars', series: 'MEHOINUSA672N', basis: 'Annual observation; not a quarterly average' },
  { key: 'revenue_bn', label: 'Federal receipts', unit: '$bn SAAR', series: 'FGRECPT', basis: 'Q4 / final-quarter observation' },
  { key: 'outlays_bn', label: 'Federal outlays', unit: '$bn SAAR', series: 'FGEXPND', basis: 'Q4 / final-quarter observation' }
];
function loadCsv(filename) {
  var lines = fs.readFileSync(filename, 'utf8').trim().split(/\r?\n/);
  var headers = lines[0].split(',').map(function (s) { return s.trim(); });
  return lines.slice(1).map(function (line) {
    var cells = line.split(','); var row = {};
    headers.forEach(function (h, i) { row[h] = cells[i] && cells[i].trim(); });
    return row;
  });
}
function byYear(rows) {
  var out = {};
  rows.forEach(function (row) {
    var date = row.date || row.DATE; var value = parseFloat(row.value);
    if (!date || !Number.isFinite(value)) return;
    var year = Number(date.slice(0, 4));
    (out[year] || (out[year] = [])).push({ date: date, value: value });
  });
  return out;
}
function q4(series, year) {
  var rows = series[year] || [];
  if (!rows.length) return null;
  var october = rows.filter(function (r) { return r.date.indexOf(year + '-10') === 0; });
  return (october[0] || rows[rows.length - 1]).value;
}
function annual(series, year) {
  var rows = series[year] || [];
  return rows.length === 1 ? rows[0].value : q4(series, year);
}
function loadReferences(gameRoot) {
  var data = {};
  DEFINITIONS.forEach(function (def) {
    var filename = path.join(gameRoot, 'data', 'fred_official', def.series + '.csv');
    if (!fs.existsSync(filename)) filename = path.join(gameRoot, 'data', def.series + '.csv');
    data[def.series] = byYear(loadCsv(filename));
  });
  return data;
}
function observation(data, def, year) {
  if (def.key === 'inflation') {
    var current = q4(data[def.series], year), previous = q4(data[def.series], year - 1);
    return current === null || previous === null || previous === 0 ? null : (current / previous - 1) * 100;
  }
  return def.key === 'med_income' ? annual(data[def.series], year) : q4(data[def.series], year);
}
function endpointReferences(gameRoot, scenarioId, period) {
  if (scenarioId !== 'gfc2008' && scenarioId !== 'realign2016') {
    return { status: 'unavailable', reason: 'No observed reference is assigned to this fictional future scenario.', observations: {} };
  }
  var end = new Date(period.periodEnd);
  var year = end.getUTCFullYear();
  if (end.getUTCMonth() === 0 && end.getUTCDate() === 1) year -= 1;
  if (year < 2008 || year > 2024) {
    return { status: 'unavailable', reason: 'Endpoint lies outside the bundled 2008–2024 official comparison window.', observations: {} };
  }
  var data = loadReferences(gameRoot), observations = {};
  DEFINITIONS.forEach(function (def) {
    var value = observation(data, def, year);
    observations[def.key] = {
      value: value, status: value === null ? 'unavailable' : 'official_fred', year: year,
      label: def.label, unit: def.unit, series: def.series, timeBasis: def.basis,
      source: 'Federal Reserve Bank of St. Louis FRED, bundled ' + def.series + '.csv'
    };
  });
  return { status: 'official_fred', year: year, periodEnd: period.periodEnd, observations: observations };
}
module.exports = { DEFINITIONS: DEFINITIONS, loadReferences: loadReferences, observation: observation, endpointReferences: endpointReferences };
