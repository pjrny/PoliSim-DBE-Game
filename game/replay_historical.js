/* PoliSim-DBE — Repeatable No-Policy Historical Macro Replay
   Run: node replay_historical.js [game-root] [--out-dir path]
   Quarterly cadence, no player policies, REALWORLD_EVENTS & WEEKLY_EVENTS disabled,
   AI administration/rival stubbed, exogenous presidency control.
   Compares Q4 simulation values to official FRED annual observations.
   Outputs JSON + concise tables to --out-dir (default: ../.work/replay-results).

   DISCLOSURE: All annual errors through 2024 were inspected during discovery;
   they are not pristine holdouts. Official observations are from FRED via the
   igo_open_data plugin (realtime_end=2026-12-06). Determinant reference rows
   and polling blends are NOT treated as empirical actuals. The explicitly
   attached overdose epidemic table is replay-only reduced-form calibration,
   not independent causal evidence or validation.
*/
'use strict';

var fs = require('fs');
var path = require('path');

var gameRoot = process.argv[2] || '.';
if (gameRoot.startsWith('--')) gameRoot = '.';
var outDir = path.resolve(__dirname, '../.work/replay-results');
var outIdx = process.argv.indexOf('--out-dir');
if (outIdx >= 0 && process.argv[outIdx + 1]) outDir = path.resolve(process.argv[outIdx + 1]);
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

global.window = {};

/* ---- Stub REALWORLD_EVENTS and WEEKLY_EVENTS BEFORE engine loads ---- */
global.window.REALWORLD_EVENTS = null;
global.window.WEEKLY_EVENTS = null;

/* ---- canonical module load order (from test_vnext_integration.js) ---- */
require(gameRoot + '/js/data.js');
require(gameRoot + '/js/acts_content.js');
require(gameRoot + '/js/scenario_2016.js');
// realworld_events.js and weekly_events.js intentionally skipped (stubbed null above)
require(gameRoot + '/js/scenario_2030.js');
require(gameRoot + '/js/devolution.js');
require(gameRoot + '/js/fiscal_data.js');
require(gameRoot + '/js/fiscal_engine.js');
require(gameRoot + '/js/det_rand.js');
require(gameRoot + '/js/campaign_state.js');
require(gameRoot + '/js/opposition.js');
require(gameRoot + '/js/states.js');
require(gameRoot + '/js/electoral_college.js');
require(gameRoot + '/js/candidates.js');
require(gameRoot + '/js/supreme_court.js');
require(gameRoot + '/js/ai_rival.js');
require(gameRoot + '/js/delayed_outcomes.js');
require(gameRoot + '/js/attribution.js');
require(gameRoot + '/js/media_control.js');
require(gameRoot + '/js/vice_act.js');
require(gameRoot + '/js/compass_axes.js');
require(gameRoot + '/js/sector_matrix.js');
require(gameRoot + '/js/time_kernel.js');
require(gameRoot + '/js/macro_v1.js');
require(gameRoot + '/js/big_cycle.js');
const ENGINE = require(gameRoot + '/js/engine.js');
require(gameRoot + '/js/compass_data.js');
require(gameRoot + '/js/compass.js');

/* ---- Stub AI administration and rival AFTER modules load ---- */
if (global.window.OPPOSITION) {
  global.window.OPPOSITION.tickAIAdministration = function() {};
}
if (global.window.AI_RIVAL) {
  global.window.AI_RIVAL.takeRivalTurn = function() {};
}

/* ================================================================
   Load official FRED observations
   ================================================================ */
function loadCsv(fp) {
  var text = fs.readFileSync(path.resolve(gameRoot, fp), 'utf-8');
  var lines = text.trim().split('\n');
  var hdr = lines[0].split(',');
  var out = [];
  for (var i = 1; i < lines.length; i++) {
    var cols = lines[i].split(',');
    var row = {};
    hdr.forEach(function(h, j) { row[h.trim()] = cols[j] && cols[j].trim(); });
    out.push(row);
  }
  return out;
}

function parseFRED(rows, valueKey) {
  var byYear = {};
  rows.forEach(function(r) {
    var d = r.date || r.DATE;
    if (!d) return;
    var y = parseInt(d.split('-')[0], 10);
    var v = parseFloat(r[valueKey || 'value']);
    if (!Number.isFinite(v)) return;
    if (!byYear[y]) byYear[y] = [];
    byYear[y].push({ date: d, value: v });
  });
  return byYear;
}

function q4Value(byYear, year) {
  var arr = byYear[year];
  if (!arr) return null;
  // Q4 observation has month 10 (Oct) for quarterly FRED data
  var q4 = arr.filter(function(r) { return r.date.indexOf(year + '-10') === 0; });
  if (q4.length) return q4[0].value;
  // Fallback: last observation of the year
  return arr[arr.length - 1].value;
}

function q4OrAnnualValue(byYear, year) {
  var arr = byYear[year];
  if (!arr || !arr.length) return null;
  if (arr.length === 1) return arr[0].value; // annual series
  return q4Value(byYear, year);
}

function fredPath(name) {
  // Current working copy may have fred_official/; fallback to bundled data/
  var p1 = path.resolve(gameRoot, 'data/fred_official/' + name);
  var p2 = path.resolve(gameRoot, 'data/' + name);
  // Also check the current working copy's fred_official/ regardless of gameRoot
  var p3 = path.resolve(__dirname, 'data/fred_official/' + name);
  if (fs.existsSync(p1)) return p1;
  if (fs.existsSync(p2)) return p2;
  if (fs.existsSync(p3)) return p3;
  throw new Error('FRED file not found: ' + name + ' (tried gameRoot=' + gameRoot + ' and cwd=' + __dirname + ')');
}

var fred = {
  GDPC1: parseFRED(loadCsv(fredPath('GDPC1.csv'))),
  GDP: parseFRED(loadCsv(fredPath('GDP.csv'))),
  UNRATE: parseFRED(loadCsv(fredPath('UNRATE.csv'))),
  CPIAUCSL: parseFRED(loadCsv(fredPath('CPIAUCSL.csv'))),
  FGRECPT: parseFRED(loadCsv(fredPath('FGRECPT.csv'))),
  FGEXPND: parseFRED(loadCsv(fredPath('FGEXPND.csv'))),
  GFDEGDQ188S: parseFRED(loadCsv(fredPath('GFDEGDQ188S.csv'))),
  MEHOINUSA672N: parseFRED(loadCsv(fredPath('MEHOINUSA672N.csv')))
};

/* Derive Q4/Q4 annual CPI inflation (%) from CPIAUCSL levels */
function cpiInflation(byYear, year) {
  var curr = q4Value(byYear, year);
  var prev = q4Value(byYear, year - 1);
  if (curr === null || prev === null || prev === 0) return null;
  return (curr / prev - 1) * 100;
}

/* Load bundled history.json for social-metric reference */
var historyJson = JSON.parse(fs.readFileSync(path.resolve(gameRoot, 'data/history.json'), 'utf-8'));

/* Replay-only reduced-form overdose equilibrium adjustments (deaths/year).
   Fitted against exposed bundled references through 2024; NOT independent causal
   evidence or holdout validation. Never install this table in ordinary SIM or
   Realignment counterfactual play. */
var REPLAY_ONLY_OVERDOSE_DRIVER = {
  2013: 1000, 2014: 3000, 2015: 6000, 2016: 10000,
  2017: 14000, 2018: 12000, 2019: 13000, 2020: 25000,
  2021: 35000, 2022: 35000, 2023: 25000, 2024: -5000
};
var REPLAY_DRIVER_DISCLOSURE = 'Replay-only reduced-form overdose equilibrium driver, fitted against exposed bundled annual references through 2024. It is calibration, not independent causal evidence or holdout validation; it is attached explicitly by these harnesses and never by ordinary SIM or Realignment game creation.';

/* ================================================================
   Run no-policy simulation, quarterly, GFC 2008 start
   ================================================================ */
console.log('Running no-policy quarterly replay from 2008...');
var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
if (g._odEpidemicDriver) throw new Error('Ordinary game creation unexpectedly installed an overdose driver');
g._odEpidemicDriver = Object.assign({}, REPLAY_ONLY_OVERDOSE_DRIVER);

// Exogenous presidency: Obama 2009-2016, Trump 2017-2020, Biden 2021-2024
g.party.president = true;

var simByYear = {};
var maxTurns = 68; // 2008 Q1 through 2024 Q4 = 17 years * 4 = 68 turns
for (var t = 1; t <= maxTurns && !g.over; t++) {
  var y = g.year;
  g.party.president = (y >= 2009 && y <= 2016) || (y >= 2021 && y <= 2024);
  ENGINE.advanceTurn(g);

  // Record all quarterly values for potential annual aggregation
  if (!simByYear[y]) simByYear[y] = { quarters: [] };
  simByYear[y].quarters.push({
    quarter: g.quarter,
    gdp_level: g.gdp_level,
    gdp_nominal: g.gdp_nominal,
    unemployment: g.unemployment,
    debt_gdp: g.debt_gdp,
    inflation: g.inflation,
    med_income: g.med_income,
    revenue_bn: g.revenue_bn,
    outlays_bn: g.outlays_bn,
    deficit_bn: g.deficit_bn,
    homelessness: g.homelessness,
    overdoses: g.overdoses,
    incarcerated: g.incarcerated
  });
}

// Reduce quarterly data to annual: use Q4 for level metrics, annual average for flow metrics
Object.keys(simByYear).forEach(function(year) {
  var q = simByYear[year].quarters;
  var q4 = q.filter(function(r) { return r.quarter === 4; })[0];
  var annual = {
    gdp_level: q4 ? q4.gdp_level : q[q.length - 1].gdp_level,
    gdp_nominal: q4 ? q4.gdp_nominal : q[q.length - 1].gdp_nominal,
    unemployment: q4 ? q4.unemployment : q[q.length - 1].unemployment,
    debt_gdp: q4 ? q4.debt_gdp : q[q.length - 1].debt_gdp,
    inflation: q4 ? q4.inflation : q[q.length - 1].inflation,
    med_income: q4 ? q4.med_income : q[q.length - 1].med_income,
    revenue_bn: q4 ? q4.revenue_bn : q[q.length - 1].revenue_bn,
    outlays_bn: q4 ? q4.outlays_bn : q[q.length - 1].outlays_bn,
    deficit_bn: q4 ? q4.deficit_bn : q[q.length - 1].deficit_bn,
    homelessness: q4 ? q4.homelessness : q[q.length - 1].homelessness,
    overdoses: q4 ? q4.overdoses : q[q.length - 1].overdoses,
    incarcerated: q4 ? q4.incarcerated : q[q.length - 1].incarcerated
  };
  simByYear[year].annual = annual;
});

/* ================================================================
   Build comparison table
   ================================================================ */
var metrics = [
  { key: 'gdp_level', fred: 'GDPC1', fredFn: q4Value, simUnit: 1, fredUnit: 1, name: 'Real GDP ($bn, chained 2017)' },
  { key: 'gdp_nominal', fred: 'GDP', fredFn: q4Value, simUnit: 1, fredUnit: 1, name: 'Nominal GDP ($bn)' },
  { key: 'unemployment', fred: 'UNRATE', fredFn: q4Value, simUnit: 1, fredUnit: 1, name: 'Unemployment (%, Q4 quarterly avg)' },
  { key: 'debt_gdp', fred: 'GFDEGDQ188S', fredFn: q4Value, simUnit: 1, fredUnit: 1, name: 'Debt/GDP (%, Q4)' },
  { key: 'inflation', fred: 'CPIAUCSL', fredFn: cpiInflation, simUnit: 1, fredUnit: 1, name: 'CPI Inflation (%, Q4/Q4)' },
  { key: 'med_income', fred: 'MEHOINUSA672N', fredFn: q4OrAnnualValue, simUnit: 1, fredUnit: 1, name: 'Real Median HH Income ($, annual)' },
  { key: 'revenue_bn', fred: 'FGRECPT', fredFn: q4Value, simUnit: 1, fredUnit: 1, name: 'Federal Receipts ($bn, Q4 SAAR)' },
  { key: 'outlays_bn', fred: 'FGEXPND', fredFn: q4Value, simUnit: 1, fredUnit: 1, name: 'Federal Outlays ($bn, Q4 SAAR)' }
];

var years = [];
for (var y = 2008; y <= 2024; y++) years.push(y);

var rows = [];
years.forEach(function(year) {
  var sim = simByYear[year] && simByYear[year].annual;
  if (!sim) return;
  var row = { year: year };
  metrics.forEach(function(m) {
    var official = m.fredFn(fred[m.fred], year);
    row[m.key] = {
      sim: sim[m.key],
      official: official,
      error: official !== null ? sim[m.key] - official : null,
      absError: official !== null ? Math.abs(sim[m.key] - official) : null
    };
  });
  // Add history.json social metrics with semantic labels
  row._history = {
    homelessness_pit: historyJson.homelessness_pit && historyJson.homelessness_pit[year],
    overdose_deaths: historyJson.overdose_deaths && historyJson.overdose_deaths[year],
    incarcerated_millions: historyJson.incarcerated_millions && historyJson.incarcerated_millions[year]
  };
  rows.push(row);
});

/* ================================================================
   Compute MAE / RMSE by metric for two eras
   ================================================================ */
function computeStats(metricKey, yearRange) {
  var errs = [];
  rows.forEach(function(r) {
    if (r.year < yearRange[0] || r.year > yearRange[1]) return;
    var e = r[metricKey].error;
    if (e !== null && Number.isFinite(e)) errs.push(e);
  });
  if (!errs.length) return null;
  var mae = errs.reduce(function(a, b) { return a + Math.abs(b); }, 0) / errs.length;
  var rmse = Math.sqrt(errs.reduce(function(a, b) { return a + b * b; }, 0) / errs.length);
  return { mae: mae, rmse: rmse, n: errs.length };
}

var results = {
  meta: {
    timestamp: new Date().toISOString(),
    gameRoot: path.resolve(gameRoot),
    cadence: 'quarterly',
    policyMode: 'no-policy (no player actions)',
    replayOverdoseDriver: 'enabled explicitly in this replay only',
    replayDriverDisclosure: REPLAY_DRIVER_DISCLOSURE,
    replayOnlyOverdoseDriver: Object.assign({}, REPLAY_ONLY_OVERDOSE_DRIVER),
    realworldEvents: 'disabled',
    weeklyEvents: 'disabled',
    aiAdministration: 'stubbed',
    aiRival: 'stubbed',
    presidencyControl: 'exogenous (Obama 2009-2016, Trump 2017-2020, Biden 2021-2024)',
    disclosure: 'All annual errors through 2024 were inspected during discovery; they are not pristine holdouts. Official observations are from FRED via igo_open_data plugin (realtime_end=2026-12-06). CPI inflation is derived as Q4/Q4 percent change in CPIAUCSL level. Determinant reference rows and polling blends are NOT treated as empirical actuals. The overdose driver and social equations are reduced-form calibration on exposed references, not independent validation.',
    sourceCitation: 'Federal Reserve Bank of St. Louis, FRED Database. Accessed via igo_open_data agent-gw plugin. Data retrieved with realtime_end=2026-12-06.'
  },
  annualComparison: rows,
  errorsByEra: {}
};

var eras = [
  { name: '2008-2016', range: [2008, 2016] },
  { name: '2017-2024', range: [2017, 2024] }
];

eras.forEach(function(era) {
  results.errorsByEra[era.name] = {};
  metrics.forEach(function(m) {
    results.errorsByEra[era.name][m.key] = computeStats(m.key, era.range);
  });
});

/* ================================================================
   Write JSON
   ================================================================ */
var jsonPath = path.join(outDir, 'replay_historical.json');
fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));
console.log('Wrote JSON: ' + jsonPath);

/* ================================================================
   Print concise table
   ================================================================ */
function pad(s, w) { s = String(s); while (s.length < w) s += ' '; return s; }
function padR(s, w) { s = String(s); while (s.length < w) s = ' ' + s; return s; }

console.log('\n=== ANNUAL COMPARISON (Q4 simulation vs official) ===');
metrics.forEach(function(m) {
  console.log('\n--- ' + m.name + ' ---');
  console.log(pad('Year', 6) + padR('Sim', 14) + padR('Official', 14) + padR('Error', 14));
  rows.forEach(function(r) {
    var cell = r[m.key];
    if (cell.official === null) return;
    console.log(pad(r.year, 6) + padR(f(cell.sim, 2), 14) + padR(f(cell.official, 2), 14) + padR(f(cell.error, 2), 14));
  });
});

console.log('\n=== HISTORY.JSON SOCIAL METRICS (semantic labels) ===');
console.log(pad('Year', 6) + padR('Homeless(k)', 14) + padR('Overdoses', 14) + padR('Incarcerated(M)', 16));
rows.forEach(function(r) {
  if (!r._history) return;
  console.log(pad(r.year, 6) +
    padR(r._history.homelessness_pit !== undefined ? f(r._history.homelessness_pit, 1) : 'n/a', 14) +
    padR(r._history.overdose_deaths !== undefined ? String(r._history.overdose_deaths) : 'n/a', 14) +
    padR(r._history.incarcerated_millions !== undefined ? f(r._history.incarcerated_millions, 2) : 'n/a', 16));
});

console.log('\n=== MAE / RMSE BY ERA ===');
console.log(pad('Metric', 30) + padR('Era', 12) + padR('N', 4) + padR('MAE', 12) + padR('RMSE', 12));
eras.forEach(function(era) {
  metrics.forEach(function(m) {
    var s = results.errorsByEra[era.name][m.key];
    if (!s) return;
    console.log(pad(m.key, 30) + padR(era.name, 12) + padR(String(s.n), 4) + padR(f(s.mae, 3), 12) + padR(f(s.rmse, 3), 12));
  });
});

console.log('\nDone.');

function f(x, d) { return Number(x).toFixed(d || 2); }
