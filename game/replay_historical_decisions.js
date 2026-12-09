/* PoliSim-DBE — Historical-Decision Replay Harness (two-arm)
   Run: node replay_historical_decisions.js [game-root] [--out-dir path]

   Two arms in one output:
     - control:     no-policy quarterly replay (identical to replay_historical.js)
     - bounded_decisions: same control environment + one bounded IIJA decision
                          at 2021 Q4 via ENGINE.applyPolicy(g,'infra',0.25)

   REALWORLD_EVENTS/WEEKLY_EVENTS disabled, AI administration/rival stubbed,
   exogenous presidency control. No authored/generated weekly briefings used
   as historical decisions.

   DISCLOSURE: Annual observations through 2024 were inspected during discovery;
   corrected GFC growth and early cyclical receipts are calibration targets,
   so there is no pristine holdout through 2024 and internal determinism is
   not empirical accuracy.

   Homelessness, overdose, incarceration, determinant and polling references are
   authored values bundled with the simulation, NOT independent empirical ground
   truth. Median income has both an official annual FRED series and a separate
   authored history.json series; they are reported as distinct evidence classes.
   Polling is approximate/generic-ballot reference and not directly comparable to
   player-party weighted approval without a validated mapping. The GFC starting
   institutions and fixed playerParty are authored, so elections are diagnostics.
   Both arms explicitly receive the same replay-only fitted overdose driver;
   ordinary SIM and Realignment game creation remain driver-free.
*/
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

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

/* ---- canonical module load order ---- */
require(gameRoot + '/js/data.js');
require(gameRoot + '/js/acts_content.js');
require(gameRoot + '/js/scenario_2016.js');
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
   Helper: load CSV / FRED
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
  var q4 = arr.filter(function(r) { return r.date.indexOf(year + '-10') === 0; });
  if (q4.length) return q4[0].value;
  return arr[arr.length - 1].value;
}

function q4OrAnnualValue(byYear, year) {
  var arr = byYear[year];
  if (!arr || !arr.length) return null;
  if (arr.length === 1) return arr[0].value;
  return q4Value(byYear, year);
}

function fredPath(name) {
  var p1 = path.resolve(gameRoot, 'data/fred_official/' + name);
  var p2 = path.resolve(gameRoot, 'data/' + name);
  var p3 = path.resolve(__dirname, 'data/fred_official/' + name);
  if (fs.existsSync(p1)) return p1;
  if (fs.existsSync(p2)) return p2;
  if (fs.existsSync(p3)) return p3;
  throw new Error('FRED file not found: ' + name);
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

function cpiInflation(byYear, year) {
  var curr = q4Value(byYear, year);
  var prev = q4Value(byYear, year - 1);
  if (curr === null || prev === null || prev === 0) return null;
  return (curr / prev - 1) * 100;
}

/* Load bundled references */
var historyJson = JSON.parse(fs.readFileSync(path.resolve(gameRoot, 'data/history.json'), 'utf-8'));
var SCENARIO_2016 = global.window.SCENARIO_2016;
var coveragePath = path.resolve(__dirname, '../.work/replay-results/historical-decision-coverage.json');
var coverage = JSON.parse(fs.readFileSync(coveragePath, 'utf-8'));

function coverageSummary() {
  var entries = coverage.entries || [];
  var summary = {
    totalReviewed: entries.length,
    inWindowReviewed: 0,
    inWindowByClassification: { direct: 0, partial: 0, unrepresented: 0, 'exogenous-only': 0 },
    outsideWindow: 0,
    executedCoverageIds: ['iija-2021q4'],
    executedCount: 1,
    interpretation: 'No in-window decision is an exact/near-exact direct reconstruction. ' +
      'Exactly one bounded partial proxy (IIJA 2021 Q4) is executed; all other entries are excluded.'
  };
  entries.forEach(function(e) {
    var match = String(e.date || '').match(/^(\d{4})/);
    var year = match ? Number(match[1]) : null;
    if (year !== null && year >= 2008 && year <= 2024) {
      summary.inWindowReviewed++;
      if (summary.inWindowByClassification[e.classification] !== undefined) {
        summary.inWindowByClassification[e.classification]++;
      }
    } else summary.outsideWindow++;
  });
  return summary;
}
var coverageStats = coverageSummary();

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

function stateDigest(g) {
  // Full serializable game-state digest; _calendar is derived and intentionally excluded.
  var serialized = JSON.stringify(g, function(key, value) {
    return key === '_calendar' ? undefined : value;
  });
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

/* ================================================================
   Run a single arm
   ================================================================ */
function runArm(label, opts) {
  opts = opts || {};
  console.log('Running arm: ' + label + ' ...');
  var g = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
  if (g._odEpidemicDriver) throw new Error('Ordinary game creation unexpectedly installed an overdose driver');
  g._odEpidemicDriver = Object.assign({}, REPLAY_ONLY_OVERDOSE_DRIVER);

  // Exogenous presidency control
  g.party.president = true;

  var quarters = [];
  var maxTurns = 68; // 2008 Q1 through 2024 Q4
  var decisions = [];
  var generatedWeeklyEventsUsed = 0;

  for (var t = 1; t <= maxTurns && !g.over; t++) {
    var y = g.year;
    g.party.president = (y >= 2009 && y <= 2016) || (y >= 2021 && y <= 2024);

    ENGINE.advanceTurn(g);

    // Apply bounded decision after advanceTurn so the date reflects the correct quarter
    // Turn mapping: after advanceTurn, t=1 => 2008 Q1, t=4 => 2008 Q4, t=56 => 2021 Q4
    if (opts.applyIIJA && t === 56) {
      var beforePc = g.pc;
      var beforeInfra = g.pol.infra ? g.pol.infra.value : null;
      // Ensure enough PC for the bounded replay; fully disclosed override
      var neededPc = 5; // infra slider 0 -> 0.25 costs minPc=5
      var pcBoosted = false;
      if (g.pc < neededPc) {
        g.pc = neededPc;
        pcBoosted = true;
      }
      // Narrow replay-only override: _aiAdminAction bypasses opposition gate
      var savedAiAdmin = g._aiAdminAction;
      g._aiAdminAction = true;
      var res = ENGINE.applyPolicy(g, 'infra', 0.25);
      g._aiAdminAction = savedAiAdmin;
      if (!res.ok) {
        // Do NOT mark as executed if application failed
        decisions.push({
          turn: t, year: g.year, quarter: g.quarter,
          policy: 'infra', value: 0.25,
          executed: false, msg: res.msg,
          beforePc: beforePc, afterPc: g.pc,
          pcBoosted: pcBoosted,
          coverageId: 'iija-2021q4'
        });
      } else {
        decisions.push({
          turn: t, year: g.year, quarter: g.quarter,
          policy: 'infra', value: 0.25,
          executed: true, msg: res.msg,
          beforePc: beforePc, afterPc: g.pc,
          beforeInfra: beforeInfra, afterInfra: g.pol.infra.value,
          pcBoosted: pcBoosted,
          coverageId: 'iija-2021q4',
          observed2021NominalGDPBn: q4Value(fred.GDP, 2021),
          proxyAtObserved2021GDPBn: q4Value(fred.GDP, 2021) * 0.0025,
          proxyAnnualOutlayBn: g.gdp_nominal * 0.0025,
          referenceAnnualNewMoneyBn: 25.6,
          annualNewMoneyRatio: (g.gdp_nominal * 0.0025) / 25.6,
          note: 'Bounded partial proxy: IIJA added ~$256B new money over 10yr ' +
                '(~$25.6B/yr, ~0.10% of 2021 nominal GDP). The 0.25% GDP slider ' +
                'injects ~$' + (g.gdp_nominal * 0.0025).toFixed(1) + 'B/yr here, about ' +
                ((g.gdp_nominal * 0.0025) / 25.6).toFixed(2) + 'x that annual amount. ' +
                'Using observed 2021 nominal GDP, the same step is ~$' +
                (q4Value(fred.GDP, 2021) * 0.0025).toFixed(1) + 'B/yr (' +
                ((q4Value(fred.GDP, 2021) * 0.0025) / 25.6).toFixed(2) + 'x). ' +
                'It is the smallest nonzero step, not the closest step (zero is closer ' +
                'to 0.10%), and omits IIJA allocation/timing detail. Not an exact reconstruction.'
        });
      }
    }

    // Track any generated weekly event configs (should be empty)
    if (g.weeklyEventConfigs && Object.keys(g.weeklyEventConfigs).length > 0) {
      generatedWeeklyEventsUsed += Object.keys(g.weeklyEventConfigs).length;
    }

    quarters.push({
      turn: t, year: g.year, quarter: g.quarter,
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
      incarcerated: g.incarcerated,
      det: g.det ? Object.assign({}, g.det) : null,
      approval: g.approval ? Object.assign({}, g.approval) : null,
      weightedApproval: ENGINE.weightedApproval ? ENGINE.weightedApproval(g) : null,
      pc: g.pc,
      party: g.party ? Object.assign({}, g.party) : null,
      elections: g.elections ? g.elections.slice() : [],
      midterms: g.midterms ? g.midterms.slice() : [],
      congressElections: g.congressElections ? g.congressElections.slice() : [],
      stateDigest: stateDigest(g)
    });
  }

  return { quarters: quarters, decisions: decisions, final: g, generatedWeeklyEventsUsed: generatedWeeklyEventsUsed };
}

/* ================================================================
   Reduce quarters to annual Q4 snapshots
   ================================================================ */
function reduceAnnual(quarters) {
  var byYear = {};
  quarters.forEach(function(q) {
    var y = q.year;
    if (!byYear[y]) byYear[y] = { quarters: [] };
    byYear[y].quarters.push(q);
  });
  Object.keys(byYear).forEach(function(year) {
    var q = byYear[year].quarters;
    var q4 = q.filter(function(r) { return r.quarter === 4; })[0];
    var last = q[q.length - 1];
    var pick = q4 || last;
    byYear[year].annual = {
      gdp_level: pick.gdp_level,
      gdp_nominal: pick.gdp_nominal,
      unemployment: pick.unemployment,
      debt_gdp: pick.debt_gdp,
      inflation: pick.inflation,
      med_income: pick.med_income,
      revenue_bn: pick.revenue_bn,
      outlays_bn: pick.outlays_bn,
      deficit_bn: pick.deficit_bn,
      homelessness: pick.homelessness,
      overdoses: pick.overdoses,
      incarcerated: pick.incarcerated,
      det: pick.det,
      approval: pick.approval,
      weightedApproval: pick.weightedApproval,
      party: pick.party
    };
  });
  return byYear;
}

/* ================================================================
   Run both arms
   ================================================================ */
var control = runArm('control', { applyIIJA: false });
var bounded = runArm('bounded_decisions', { applyIIJA: true });

var controlByYear = reduceAnnual(control.quarters);
var boundedByYear = reduceAnnual(bounded.quarters);

/* ================================================================
   Build comparison rows
   ================================================================ */
var fredMetrics = [
  { key: 'gdp_level', fred: 'GDPC1', fredFn: q4Value, name: 'Real GDP ($bn, chained 2017)' },
  { key: 'gdp_nominal', fred: 'GDP', fredFn: q4Value, name: 'Nominal GDP ($bn)' },
  { key: 'unemployment', fred: 'UNRATE', fredFn: q4Value, name: 'Unemployment (%, Q4 quarterly avg)' },
  { key: 'debt_gdp', fred: 'GFDEGDQ188S', fredFn: q4Value, name: 'Debt/GDP (%, Q4)' },
  { key: 'inflation', fred: 'CPIAUCSL', fredFn: cpiInflation, name: 'CPI Inflation (%, Q4/Q4)' },
  { key: 'med_income', fred: 'MEHOINUSA672N', fredFn: q4OrAnnualValue, name: 'Real Median HH Income ($, annual)' },
  { key: 'revenue_bn', fred: 'FGRECPT', fredFn: q4Value, name: 'Federal Receipts ($bn, Q4 SAAR)' },
  { key: 'outlays_bn', fred: 'FGEXPND', fredFn: q4Value, name: 'Federal Outlays ($bn, Q4 SAAR)' }
];

var socialMetrics = [
  { key: 'homelessness', histKey: 'homelessness_pit', name: 'Homelessness (k, PIT)' },
  { key: 'overdoses', histKey: 'overdose_deaths', name: 'Overdose deaths (annual)' },
  { key: 'incarcerated', histKey: 'incarcerated_millions', name: 'Incarcerated (millions)' },
  { key: 'med_income', histKey: 'real_median_hh_income_usd', name: 'Real Median HH Income ($)' }
];

var detIds = ['education','innovation','competitiveness','military','trade','output','fincenter','reserve_fx'];

var years = [];
for (var y = 2008; y <= 2024; y++) years.push(y);

function buildAnnualRows(byYear, label) {
  var rows = [];
  years.forEach(function(year) {
    var sim = byYear[year] && byYear[year].annual;
    if (!sim) return;
    var row = { year: year, arm: label };

    // FRED macro comparisons
    fredMetrics.forEach(function(m) {
      var official = m.fredFn(fred[m.fred], year);
      row[m.key] = {
        sim: sim[m.key],
        official: official,
        error: official !== null ? sim[m.key] - official : null,
        absError: official !== null ? Math.abs(sim[m.key] - official) : null
      };
    });

    // Social/determinant reference comparisons (authored reference, not FRED)
    row._social = {};
    socialMetrics.forEach(function(m) {
      var ref = historyJson[m.histKey] && historyJson[m.histKey][year];
      var val = sim[m.key];
      row._social[m.key] = {
        sim: val,
        reference: ref !== undefined ? ref : null,
        error: ref !== undefined ? val - ref : null,
        absError: ref !== undefined ? Math.abs(val - ref) : null
      };
    });

    // Determinant comparisons against SCENARIO_2016.byTurn (2017Q1-2024Q4 only)
    row._determinants = {};
    detIds.forEach(function(d) {
      var simDet = sim.det ? sim.det[d] : null;
      var scTurn = year - 2016; // 2017=1, 2018=2, ... but byTurn uses quarter turns
      // SCENARIO_2016.byTurn: turn 1=Q1 2017, turn 4=Q4 2017, turn 32=Q4 2024
      // For annual comparison, use Q4 turn = scTurn * 4
      var q4Turn = String(scTurn * 4);
      var scRef = null;
      if (SCENARIO_2016 && SCENARIO_2016.byTurn && SCENARIO_2016.byTurn[q4Turn]) {
        var bt = SCENARIO_2016.byTurn[q4Turn];
        if (bt.det && bt.det[d] !== undefined) scRef = bt.det[d];
      }
      if (year < 2017) {
        row._determinants[d] = { sim: simDet, reference: null, note: 'unavailable (no SCENARIO_2016 reference before 2017)' };
      } else {
        row._determinants[d] = {
          sim: simDet,
          reference: scRef,
          error: scRef !== null ? simDet - scRef : null,
          absError: scRef !== null ? Math.abs(simDet - scRef) : null
        };
      }
    });

    // Voter/approval snapshot
    row._approval = {
      weighted: sim.weightedApproval,
      blocs: sim.approval ? Object.assign({}, sim.approval) : null
    };

    // Polling reference from SCENARIO_2016 (2017Q1-2024Q4)
    if (SCENARIO_2016 && SCENARIO_2016.polling) {
      var scTurnQ1 = String((year - 2016) * 4 - 3); // Q1 turn for this year
      var scTurnQ4 = String((year - 2016) * 4);     // Q4 turn for this year
      var repIdx = parseInt(scTurnQ4, 10);
      row._polling = {
        republican: (SCENARIO_2016.polling.republican && SCENARIO_2016.polling.republican[repIdx] !== undefined)
          ? SCENARIO_2016.polling.republican[repIdx] : null,
        democrat: (SCENARIO_2016.polling.democrat && SCENARIO_2016.polling.democrat[repIdx] !== undefined)
          ? SCENARIO_2016.polling.democrat[repIdx] : null,
        note: 'Approximate polling/generic-ballot reference; not directly comparable to player-party weighted approval without validated mapping'
      };
    }

    // Election diagnostics — filter to events that occurred IN this year
    row._elections = {
      presidential: [],
      midterms: [],
      congress: [],
      note: 'Simulated outcomes only. No validated like-for-like actual election comparator exists in this harness.'
    };
    var seenPres = {}, seenMid = {}, seenCong = {};
    var yearQuarters = byYear[year] && byYear[year].quarters;
    if (yearQuarters) {
      yearQuarters.forEach(function(q) {
        q.elections.forEach(function(e) {
          if (e.year !== year || seenPres[e.turn]) return;
          seenPres[e.turn] = true;
          row._elections.presidential.push({
            turn: e.turn, year: e.year, pct: e.pct, won: e.won,
            method: e.method || 'approval_fallback',
            playerParty: e.playerParty || null,
            ecWon: e.ecWon !== undefined ? e.ecWon : null
          });
        });
        q.midterms.forEach(function(m) {
          if (m.year !== year || seenMid[m.turn]) return;
          seenMid[m.turn] = true;
          row._elections.midterms.push({
            turn: m.turn, year: m.year, pct: m.pct,
            house: m.house, senate: m.senate, governors: m.governors,
            dHouse: m.dHouse, dSenate: m.dSenate, dGov: m.dGov
          });
        });
        q.congressElections.forEach(function(c) {
          if (c.year !== year) return;
          var key = c.type + '-' + c.turn;
          if (seenCong[key]) return;
          seenCong[key] = true;
          row._elections.congress.push({
            type: c.type, turn: c.turn, year: c.year,
            resultSummary: c.result ? 'present' : 'n/a'
          });
        });
      });
    }

    rows.push(row);
  });
  return rows;
}

var controlRows = buildAnnualRows(controlByYear, 'control');
var boundedRows = buildAnnualRows(boundedByYear, 'bounded_decisions');

/* ================================================================
   Compute statistics helpers
   ================================================================ */
function computeStats(rows, metricKey, yearRange, subKey) {
  var errs = [];
  rows.forEach(function(r) {
    if (r.year < yearRange[0] || r.year > yearRange[1]) return;
    var cell = subKey ? r[subKey][metricKey] : r[metricKey];
    if (!cell) return;
    var e = cell.error;
    if (e !== null && Number.isFinite(e)) errs.push(e);
  });
  if (!errs.length) return null;
  var mae = errs.reduce(function(a, b) { return a + Math.abs(b); }, 0) / errs.length;
  var rmse = Math.sqrt(errs.reduce(function(a, b) { return a + b * b; }, 0) / errs.length);
  return { mae: mae, rmse: rmse, n: errs.length };
}

function computeSocialStats(rows, metricKey, yearRange) {
  return computeStats(rows, metricKey, yearRange, '_social');
}

function computeDetStats(rows, detId, yearRange) {
  var errs = [];
  rows.forEach(function(r) {
    if (r.year < yearRange[0] || r.year > yearRange[1]) return;
    var cell = r._determinants[detId];
    if (!cell || cell.error === null || !Number.isFinite(cell.error)) return;
    errs.push(cell.error);
  });
  if (!errs.length) return null;
  var mae = errs.reduce(function(a, b) { return a + Math.abs(b); }, 0) / errs.length;
  var rmse = Math.sqrt(errs.reduce(function(a, b) { return a + b * b; }, 0) / errs.length);
  return { mae: mae, rmse: rmse, n: errs.length };
}

/* ================================================================
   Build results object
   ================================================================ */
coverageStats.executedCoverageIds = bounded.decisions.filter(function(d) {
  return d.executed && d.coverageId;
}).map(function(d) { return d.coverageId; });
coverageStats.executedCount = coverageStats.executedCoverageIds.length;
coverageStats.interpretation = coverageStats.executedCount === 1 ?
  'No in-window decision is an exact/near-exact direct reconstruction. Exactly one bounded partial proxy (IIJA 2021 Q4) is executed; all other entries are excluded.' :
  'Execution count differs from the intended single IIJA proxy; inspect harness assertions and decision log.';

var results = {
  meta: {
    timestamp: new Date().toISOString(),
    gameRoot: path.resolve(gameRoot),
    cadence: 'quarterly',
    policyMode: 'two-arm: control (no player actions) + bounded_decisions (IIJA 2021 Q4 only)',
    replayOverdoseDriver: 'same explicitly attached fitted driver in both arms',
    replayDriverDisclosure: REPLAY_DRIVER_DISCLOSURE,
    replayOnlyOverdoseDriver: Object.assign({}, REPLAY_ONLY_OVERDOSE_DRIVER),
    realworldEvents: 'disabled',
    weeklyEvents: 'disabled',
    aiAdministration: 'stubbed',
    aiRival: 'stubbed',
    presidencyControl: 'exogenous presidential-party control (Democratic 2009-2016 and 2021-2024; Republican 2017-2020)',
    playerPartyControl: 'playerParty remains the authored GFC default and is not switched with the presidency',
    institutionalNote: 'The 2008 start uses authored player institutions (House 255, Senate 59, governors 28, president=true), not an exact 2008 Q1 reconstruction. Fixed playerParty and exogenous presidency make election and approval outputs non-comparable diagnostics.',
    coverageSummary: coverageStats,
    isolationDigest: 'SHA-256 of each arm\'s full serializable game state per quarter, excluding only derived _calendar; compared for every pre-IIJA quarter',
    iijaDisclosure: 'IIJA is a bounded PARTIAL proxy, not a direct reconstruction: ENGINE.applyPolicy(g, "infra", 0.25) at 2021 Q4. ' +
      'IIJA added ~$256B new money over 10yr (~$25.6B/yr, ~0.10% of 2021 GDP). The 0.25% GDP step ' +
      'injects about $60.04B/yr in this run (~2.35x); using observed 2021 GDP it is about $62.06B/yr (~2.42x). ' +
      'It omits allocation/timing detail and is the smallest nonzero slider step, not the closest step (zero is closer to 0.10%). ' +
      'If PC was insufficient, a narrowly scoped replay-only PC override was used (fully disclosed in decision log).',
    tariffDisclosure: '2025 tariff mapping is outside the 2008-2024 run window. The coverage file lists ' +
      'date 2025-04 but quarter/actionDate Q1 2025; April is Q2, so timing is unresolved and ' +
      'NO tariff decision was executed in this harness.',
    calibrationDisclosure: 'Annual observations through 2024 were inspected during discovery; ' +
      'corrected GFC growth, early cyclical receipts, social equations and the replay-only overdose driver are calibration targets or fitted reduced-form components, so there is ' +
      'no pristine holdout through 2024 and internal determinism is not empirical accuracy.',
    sourceCitation: 'Federal Reserve Bank of St. Louis, FRED Database for GDPC1, GDP, UNRATE, CPIAUCSL, FGRECPT, FGEXPND, GFDEGDQ188S and MEHOINUSA672N. Other social, determinant and polling references are bundled authored values, not official FRED observations.',
    socialReferenceNote: 'Homelessness, overdose and incarceration reference values in history.json are authored bundled references, NOT independent empirical ground truth. SCENARIO_2016 determinant values are also authored and their semantic/scale comparability is unverified.',
    medianIncomeReferenceNote: 'Official median-income comparisons use annual FRED MEHOINUSA672N. history.json real_median_hh_income_usd is a separate authored series and remains labeled as such; the two are not treated as independent validation of each other.',
    pollingNote: 'SCENARIO_2016 polling is approximate/generic-ballot reference and not directly comparable ' +
      'to player-party weighted approval without a validated mapping. Do not treat as electoral validation.',
    electionNote: 'Simulated presidential, House, Senate, gubernatorial and state outcomes are diagnostics only. ' +
      'No validated like-for-like actual election comparator exists in this harness.'
  },
  control: {
    decisions: control.decisions,
    generatedWeeklyEventsUsed: control.generatedWeeklyEventsUsed,
    stateDigests: control.quarters.map(function(q) {
      return { turn: q.turn, year: q.year, quarter: q.quarter, sha256: q.stateDigest };
    }),
    annualRows: controlRows
  },
  bounded_decisions: {
    decisions: bounded.decisions,
    generatedWeeklyEventsUsed: bounded.generatedWeeklyEventsUsed,
    stateDigests: bounded.quarters.map(function(q) {
      return { turn: q.turn, year: q.year, quarter: q.quarter, sha256: q.stateDigest };
    }),
    annualRows: boundedRows
  }
};

var firstDigestDifferenceTurn = null;
for (var di = 0; di < control.quarters.length; di++) {
  if (control.quarters[di].stateDigest !== bounded.quarters[di].stateDigest) {
    firstDigestDifferenceTurn = control.quarters[di].turn;
    break;
  }
}
results.meta.isolationAudit = {
  comparedPreDecisionQuarters: 55,
  persistedDigestsPerArm: control.quarters.length,
  firstDigestDifferenceTurn: firstDigestDifferenceTurn,
  expectedFirstDigestDifferenceTurn: 56
};

// Compute era stats for both arms
var eras = [
  { name: '2008-2016', range: [2008, 2016] },
  { name: '2017-2024', range: [2017, 2024] }
];

['control', 'bounded_decisions'].forEach(function(arm) {
  var armRows = arm === 'control' ? controlRows : boundedRows;
  results[arm].errorsByEra = {};
  eras.forEach(function(era) {
    results[arm].errorsByEra[era.name] = {};
    // FRED macro
    fredMetrics.forEach(function(m) {
      results[arm].errorsByEra[era.name][m.key] = computeStats(armRows, m.key, era.range);
    });
    // Social
    results[arm].errorsByEra[era.name]._social = {};
    socialMetrics.forEach(function(m) {
      results[arm].errorsByEra[era.name]._social[m.key] = computeSocialStats(armRows, m.key, era.range);
    });
    // Determinants (only 2017-2024 has references)
    results[arm].errorsByEra[era.name]._determinants = {};
    detIds.forEach(function(d) {
      results[arm].errorsByEra[era.name]._determinants[d] = computeDetStats(armRows, d, era.range);
    });
  });
});

/* ================================================================
   IIJA endpoint impact summary
   ================================================================ */
function endpointImpact() {
  var lastYear = 2024;
  var c = controlByYear[lastYear].annual;
  var b = boundedByYear[lastYear].annual;
  var cr = controlRows.filter(function(r) { return r.year === lastYear; })[0];
  var impacts = {};

  function addImpact(key, controlValue, boundedValue, reference, referenceType, comparable) {
    var imp = {
      control: controlValue,
      bounded: boundedValue,
      delta: boundedValue - controlValue,
      reference: reference,
      referenceType: referenceType,
      comparable: comparable,
      controlAbsError: null,
      boundedAbsError: null,
      absErrorDelta: null,
      assessment: 'not assessable (reference unavailable)'
    };
    if (reference !== null && Number.isFinite(reference)) {
      imp.controlAbsError = Math.abs(controlValue - reference);
      imp.boundedAbsError = Math.abs(boundedValue - reference);
      imp.absErrorDelta = imp.boundedAbsError - imp.controlAbsError;
      if (!comparable) {
        imp.assessment = 'diagnostic only (semantic/scale comparability unverified)';
      } else {
        var tolerance = 1e-9 * Math.max(1, Math.abs(reference));
        var basis = referenceType === 'official_fred' ? 'observed reference' : 'authored reference';
        imp.assessment = imp.absErrorDelta < -tolerance ? 'closer to ' + basis :
          (imp.absErrorDelta > tolerance ? 'farther from ' + basis : 'unchanged absolute error vs ' + basis);
      }
    } else if (!comparable) {
      imp.assessment = 'diagnostic only (no comparable empirical reference)';
    }
    impacts[key] = imp;
  }

  fredMetrics.forEach(function(m) {
    var cell = cr[m.key];
    addImpact(m.key, c[m.key], b[m.key], cell.official, 'official_fred', true);
  });
  socialMetrics.forEach(function(m) {
    // med_income already has a distinct official FRED row above; do not duplicate it.
    if (impacts[m.key]) return;
    var cell = cr._social[m.key];
    addImpact(m.key, c[m.key], b[m.key], cell.reference, 'authored_history', true);
  });
  detIds.forEach(function(d) {
    var cell = cr._determinants[d];
    addImpact(d, c.det[d], b.det[d], cell.reference, 'authored_scenario', false);
  });
  return impacts;
}
results.iijaEndpointImpact = endpointImpact();
var impactKeys = fredMetrics.map(function(m) { return m.key; })
  .concat(socialMetrics.map(function(m) { return m.key; }))
  .concat(detIds)
  .filter(function(k, idx, arr) { return arr.indexOf(k) === idx; });

/* ================================================================
   Assertions / tests inside the harness
   ================================================================ */
var failures = [];

function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

// 1) Control and bounded full serializable states identical before 2021Q4
var preIijaTurn = 55; // turns 1-55 = 2008Q1 through 2021Q3 (IIJA applied after turn 56 advance)
for (var ti = 0; ti < preIijaTurn; ti++) {
  var cq = control.quarters[ti];
  var bq = bounded.quarters[ti];
  if (!cq || !bq) {
    assert(false, 'Missing pre-IIJA quarter snapshot at turn ' + (ti + 1));
    continue;
  }
  assert(cq.stateDigest === bq.stateDigest,
    'Pre-IIJA full-state digest divergence at turn ' + (ti + 1) +
    ' control=' + cq.stateDigest + ' bounded=' + bq.stateDigest);
  assert(results.control.stateDigests[ti].sha256 === cq.stateDigest && results.bounded_decisions.stateDigests[ti].sha256 === bq.stateDigest,
    'Persisted state digests must match the in-memory pre-IIJA audit at turn ' + (ti + 1));
  if (cq.stateDigest !== bq.stateDigest) {
    Object.keys(cq).concat(Object.keys(bq)).filter(function(k, idx, arr) {
      return k !== 'stateDigest' && arr.indexOf(k) === idx;
    }).forEach(function(k) {
      if (JSON.stringify(cq[k]) !== JSON.stringify(bq[k])) {
        assert(false, 'Pre-IIJA reported-snapshot divergence at turn ' + (ti + 1) + ' key=' + k);
      }
    });
  }
}

assert(firstDigestDifferenceTurn === 56,
  'First full-state digest difference should be the IIJA turn 56; found ' + firstDigestDifferenceTurn);

// 2) IIJA executed exactly once at correct date
var iijaDecisions = bounded.decisions.filter(function(d) {
  return d.policy === 'infra' && d.value === 0.25 && d.executed;
});
assert(iijaDecisions.length === 1,
  'IIJA should execute exactly once; found ' + iijaDecisions.length + ' executions');
if (iijaDecisions.length === 1) {
  assert(iijaDecisions[0].year === 2021 && iijaDecisions[0].quarter === 4,
    'IIJA should be at 2021 Q4; was ' + iijaDecisions[0].year + ' Q' + iijaDecisions[0].quarter);
}

// 3) Control has no policy changes
assert(control.decisions.length === 0,
  'Control arm should have zero decisions; found ' + control.decisions.length);

// 4) All compared rows finite
[controlRows, boundedRows].forEach(function(rows, idx) {
  var arm = idx === 0 ? 'control' : 'bounded';
  rows.forEach(function(r) {
    fredMetrics.forEach(function(m) {
      var cell = r[m.key];
      if (cell.sim !== null && !Number.isFinite(cell.sim)) {
        assert(false, arm + ' ' + r.year + ' ' + m.key + ' sim not finite: ' + cell.sim);
      }
    });
  });
});

// 5) Social and determinant errors actually populated where references exist
var hasSocialErrors = false;
var hasDetErrors = false;
[controlRows, boundedRows].forEach(function(rows) {
  rows.forEach(function(r) {
    socialMetrics.forEach(function(m) {
      if (r._social[m.key] && r._social[m.key].error !== null) hasSocialErrors = true;
    });
    detIds.forEach(function(d) {
      if (r._determinants[d] && r._determinants[d].error !== null) hasDetErrors = true;
    });
  });
});
assert(hasSocialErrors, 'Social errors should be populated where references exist');
assert(hasDetErrors, 'Determinant errors should be populated where references exist');

// 6) No tariff executed
var tariffDecisions = bounded.decisions.filter(function(d) { return d.policy === 'tariffs'; });
assert(tariffDecisions.length === 0,
  'No tariff decision should be executed; found ' + tariffDecisions.length);

// 7) No generated weekly events used
assert(control.generatedWeeklyEventsUsed === 0,
  'Control should use zero generated weekly events; found ' + control.generatedWeeklyEventsUsed);
assert(bounded.generatedWeeklyEventsUsed === 0,
  'Bounded should use zero generated weekly events; found ' + bounded.generatedWeeklyEventsUsed);

// 8) Both arms, and only the replay harness state, carry the identical fitted driver
assert(JSON.stringify(control.final._odEpidemicDriver) === JSON.stringify(REPLAY_ONLY_OVERDOSE_DRIVER) &&
  JSON.stringify(bounded.final._odEpidemicDriver) === JSON.stringify(REPLAY_ONLY_OVERDOSE_DRIVER),
  'Both replay arms must retain the identical replay-only overdose driver');
var ordinaryFirewallProbe = ENGINE.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
assert(!ordinaryFirewallProbe._odEpidemicDriver,
  'Ordinary game creation must remain free of the replay-only overdose driver');

// 9) Coverage and endpoint reporting are non-misleading and non-duplicated
assert(coverageStats.inWindowByClassification.direct === 0,
  'No in-window entry should be labeled direct after the IIJA fidelity correction');
assert(coverageStats.inWindowByClassification.partial === 12,
  'Expected 12 in-window partial entries including IIJA; found ' + coverageStats.inWindowByClassification.partial);
assert(coverageStats.executedCount === 1 && coverageStats.executedCoverageIds[0] === 'iija-2021q4',
  'Coverage summary must identify exactly one executed bounded IIJA proxy');
assert(impactKeys.length === fredMetrics.length + socialMetrics.length + detIds.length - 1,
  'Endpoint impact keys should contain exactly one med_income row and no other duplicates');
assert(impactKeys.filter(function(k) { return k === 'med_income'; }).length === 1,
  'Endpoint impact must contain med_income exactly once');
impactKeys.forEach(function(k) {
  var imp = results.iijaEndpointImpact[k];
  if (!imp || !imp.comparable || imp.reference === null) return;
  var basis = imp.referenceType === 'official_fred' ? 'observed reference' : 'authored reference';
  var expected = imp.absErrorDelta < 0 ? 'closer to ' + basis :
    (imp.absErrorDelta > 0 ? 'farther from ' + basis : 'unchanged absolute error vs ' + basis);
  // The report function uses a scale-aware tolerance; test only clear nonzero changes here.
  if (Math.abs(imp.absErrorDelta) > 1e-9 * Math.max(1, Math.abs(imp.reference))) {
    assert(imp.assessment === expected,
      'Endpoint assessment must use absolute reference error for ' + k + ': ' + imp.assessment + ' vs ' + expected);
  }
});

results.harnessAssertions = {
  passed: failures.length === 0,
  failureCount: failures.length,
  failures: failures
};

/* ================================================================
   Write JSON
   ================================================================ */
var jsonPath = path.join(outDir, 'replay_historical_decisions.json');
fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));
console.log('Wrote JSON: ' + jsonPath);

/* ================================================================
   Markdown report
   ================================================================ */
function f(x, d) { return Number(x).toFixed(d || 2); }
function pad(s, w) { s = String(s); while (s.length < w) s += ' '; return s; }
function padR(s, w) { s = String(s); while (s.length < w) s = ' ' + s; return s; }

var md = [];
md.push('# PoliSim-DBE Historical-Decision Replay Harness Report');
md.push('');
md.push('Generated: ' + new Date().toISOString());
md.push('');
md.push('## Coverage and Execution Limits — Read First');
md.push('');
md.push('**' + coverageStats.totalReviewed + ' historical entries were reviewed, but this is not a full historical-decision replay. ' +
  coverageStats.inWindowReviewed + ' fall inside 2008–2024: ' +
  coverageStats.inWindowByClassification.direct + ' direct, ' +
  coverageStats.inWindowByClassification.partial + ' partial, ' +
  coverageStats.inWindowByClassification.unrepresented + ' unrepresented, and ' +
  coverageStats.inWindowByClassification['exogenous-only'] + ' exogenous-only. ' +
  coverageStats.outsideWindow + ' entries fall outside the run window.**');
md.push('');
md.push('Exactly **one bounded partial proxy** was executed: IIJA at 2021 Q4. No in-window entry qualifies as an exact/near-exact direct reconstruction. Composite, narrative, market, scripted-act, and out-of-window entries were not converted into invented player decisions.');
md.push('');
md.push('| Coverage class | In-window entries | Executed? |');
md.push('|----------------|------------------:|-----------|');
md.push('| Direct / exact or near-exact | ' + coverageStats.inWindowByClassification.direct + ' | None |');
md.push('| Partial | ' + coverageStats.inWindowByClassification.partial + ' | IIJA only, at ~2.4x annual fiscal scale |');
md.push('| Unrepresented | ' + coverageStats.inWindowByClassification.unrepresented + ' | No |');
md.push('| Exogenous-only | ' + coverageStats.inWindowByClassification['exogenous-only'] + ' | No |');
md.push('');
md.push('## Meta');
md.push('');
md.push('- **Policy mode**: ' + results.meta.policyMode);
md.push('- **Real-world events**: ' + results.meta.realworldEvents);
md.push('- **Weekly events**: ' + results.meta.weeklyEvents);
md.push('- **AI administration / rival**: ' + results.meta.aiAdministration + ' / ' + results.meta.aiRival);
md.push('- **Presidency control**: ' + results.meta.presidencyControl);
md.push('- **Player party control**: ' + results.meta.playerPartyControl);
md.push('- **Isolation assertion**: ' + results.meta.isolationDigest);
md.push('');
md.push('### Disclosures');
md.push('');
md.push(results.meta.institutionalNote);
md.push('');
md.push(results.meta.calibrationDisclosure);
md.push('');
md.push(results.meta.replayDriverDisclosure);
md.push('');
md.push('Driver table (deaths/year added to the overdose equilibrium): `' + JSON.stringify(REPLAY_ONLY_OVERDOSE_DRIVER) + '`');
md.push('');
md.push(results.meta.iijaDisclosure);
md.push('');
md.push(results.meta.tariffDisclosure);
md.push('');
md.push(results.meta.socialReferenceNote);
md.push('');
md.push(results.meta.medianIncomeReferenceNote);
md.push('');
md.push(results.meta.pollingNote);
md.push('');
md.push('## IIJA Decision Log');
md.push('');
if (bounded.decisions.length) {
  bounded.decisions.forEach(function(d) {
    md.push('- **' + d.coverageId + '** @ ' + d.year + ' Q' + d.quarter +
      ' (turn ' + d.turn + ')');
    md.push('  - Executed: ' + d.executed);
    md.push('  - Before PC: ' + f(d.beforePc, 1) + ' -> After PC: ' + f(d.afterPc, 1) +
      (d.pcBoosted ? ' (PC boosted for replay)' : ''));
    md.push('  - Message: ' + d.msg);
    if (d.note) md.push('  - Note: ' + d.note);
  });
} else {
  md.push('No decisions applied.');
}
md.push('');

// Macro comparison table
md.push('## FRED Macro Comparison (both arms)');
md.push('');
fredMetrics.forEach(function(m) {
  md.push('### ' + m.name);
  md.push('');
  md.push('| Year | Control Sim | Bounded Sim | Official | Control Err | Bounded Err |');
  md.push('|------|-------------|-------------|----------|-------------|-------------|');
  controlRows.forEach(function(r) {
    var bc = boundedRows.filter(function(br) { return br.year === r.year; })[0];
    if (!bc) return;
    var c = r[m.key], b = bc[m.key];
    if (c.official === null) return;
    md.push('| ' + r.year + ' | ' + f(c.sim, 2) + ' | ' + f(b.sim, 2) + ' | ' + f(c.official, 2) +
      ' | ' + f(c.error, 2) + ' | ' + f(b.error, 2) + ' |');
  });
  md.push('');
});

// Social metrics
md.push('## Authored Social Reference Comparisons (not independent empirical ground truth)');
md.push('');
md.push('Official median income is reported above from FRED; the median-income rows below use the separate authored history.json series.');
md.push('');
md.push('| Year | Metric | Control Sim | Bounded Sim | Reference | Control Err | Bounded Err |');
md.push('|------|--------|-------------|-------------|-----------|-------------|-------------|');
controlRows.forEach(function(r) {
  var bc = boundedRows.filter(function(br) { return br.year === r.year; })[0];
  if (!bc) return;
  socialMetrics.forEach(function(m) {
    var c = r._social[m.key], b = bc._social[m.key];
    if (c.reference === null) return;
    md.push('| ' + r.year + ' | ' + m.name + ' | ' + f(c.sim, 2) + ' | ' + f(b.sim, 2) +
      ' | ' + f(c.reference, 2) + ' | ' + f(c.error, 2) + ' | ' + f(b.error, 2) + ' |');
  });
});
md.push('');

// Determinants
md.push('## Determinant Diagnostics vs SCENARIO_2016.byTurn (2017-2024, authored; semantic/scale comparability unverified)');
md.push('');
md.push('These are trajectory diagnostics only. They are not empirical accuracy scores and are excluded from closer/farther endpoint judgments.');
md.push('');
detIds.forEach(function(d) {
  md.push('### ' + d);
  md.push('');
  md.push('| Year | Control Sim | Bounded Sim | SCENARIO_2016 Ref | Control Err | Bounded Err |');
  md.push('|------|-------------|-------------|-------------------|-------------|-------------|');
  controlRows.forEach(function(r) {
    if (r.year < 2017) return;
    var bc = boundedRows.filter(function(br) { return br.year === r.year; })[0];
    if (!bc) return;
    var c = r._determinants[d], b = bc._determinants[d];
    if (c.reference === null) return;
    md.push('| ' + r.year + ' | ' + f(c.sim, 2) + ' | ' + f(b.sim, 2) +
      ' | ' + f(c.reference, 2) + ' | ' + f(c.error, 2) + ' | ' + f(b.error, 2) + ' |');
  });
  md.push('');
});

// Voter/approval
md.push('## Voter / Approval / Election Diagnostics');
md.push('');
md.push('| Year | Wtd Appr (C) | Wtd Appr (B) | Polling R | Polling D |');
md.push('|------|--------------|--------------|-----------|-----------|');
controlRows.forEach(function(r) {
  var bc = boundedRows.filter(function(br) { return br.year === r.year; })[0];
  if (!bc) return;
  md.push('| ' + r.year + ' | ' + f(r._approval.weighted, 1) + ' | ' + f(bc._approval.weighted, 1) +
    ' | ' + (r._polling && r._polling.republican !== null ? f(r._polling.republican, 1) : 'n/a') +
    ' | ' + (r._polling && r._polling.democrat !== null ? f(r._polling.democrat, 1) : 'n/a') + ' |');
});
md.push('');

// Election events
md.push('### Election Events');
md.push('');
[controlRows, boundedRows].forEach(function(rows, idx) {
  var arm = idx === 0 ? 'Control' : 'Bounded';
  md.push('**' + arm + ':**');
  var hadAny = false;
  rows.forEach(function(r) {
    if (r._elections.presidential.length || r._elections.midterms.length) {
      hadAny = true;
      md.push('- ' + r.year + ':');
      r._elections.presidential.forEach(function(e) {
        md.push('  - Presidential: approval ' + e.pct + '%, won=' + e.won +
          (e.method ? ' (' + e.method + ')' : ''));
      });
      r._elections.midterms.forEach(function(m) {
        md.push('  - Midterms: House ' + m.house + '/435, Senate ' + m.senate +
          '/100, Govs ' + m.governors + '/50');
      });
    }
  });
  if (!hadAny) md.push('  (none recorded)');
  md.push('');
});
md.push('');
md.push('> ' + results.meta.electionNote);
md.push('');

// IIJA endpoint impact
md.push('## IIJA Endpoint Reference-Error Impact (2024 Q4)');
md.push('');
md.push('Assessment compares absolute error against the named reference. It is not a welfare ranking and not validation from endpoint fitting.');
md.push('');
md.push('| Metric | Control | Bounded | Delta | Reference type | Reference | Abs. control error | Abs. bounded error | Assessment |');
md.push('|--------|--------:|--------:|------:|----------------|----------:|---------------:|---------------:|------------|');
impactKeys.forEach(function(k) {
  var imp = results.iijaEndpointImpact[k];
  if (!imp) return;
  md.push('| ' + k + ' | ' + f(imp.control, 4) + ' | ' + f(imp.bounded, 4) +
    ' | ' + f(imp.delta, 4) + ' | ' + imp.referenceType +
    ' | ' + (imp.reference === null ? 'n/a' : f(imp.reference, 4)) +
    ' | ' + (imp.controlAbsError === null ? 'n/a' : f(imp.controlAbsError, 4)) +
    ' | ' + (imp.boundedAbsError === null ? 'n/a' : f(imp.boundedAbsError, 4)) +
    ' | ' + imp.assessment + ' |');
});
md.push('');
md.push('> Endpoint error reduction alone is not validation. Coefficients were not tuned to this decision. Authored and semantically unverified references are not independent empirical ground truth.');
md.push('');

// RMSE summary
md.push('## RMSE / MAE Summary');
md.push('');
['control', 'bounded_decisions'].forEach(function(arm) {
  md.push('### ' + arm);
  md.push('');
  md.push('| Era | Metric | N | MAE | RMSE |');
  md.push('|-----|--------|---|-----|------|');
  eras.forEach(function(era) {
    fredMetrics.forEach(function(m) {
      var s = results[arm].errorsByEra[era.name][m.key];
      if (!s) return;
      md.push('| ' + era.name + ' | ' + m.key + ' | ' + s.n + ' | ' + f(s.mae, 3) + ' | ' + f(s.rmse, 3) + ' |');
    });
    socialMetrics.forEach(function(m) {
      var s = results[arm].errorsByEra[era.name]._social[m.key];
      if (!s) return;
      md.push('| ' + era.name + ' | social:' + m.key + ' | ' + s.n + ' | ' + f(s.mae, 3) + ' | ' + f(s.rmse, 3) + ' |');
    });
    detIds.forEach(function(d) {
      var s = results[arm].errorsByEra[era.name]._determinants[d];
      if (!s) return;
      md.push('| ' + era.name + ' | det:' + d + ' | ' + s.n + ' | ' + f(s.mae, 3) + ' | ' + f(s.rmse, 3) + ' |');
    });
  });
  md.push('');
});

// Assertions
md.push('## Harness Assertions');
md.push('');
md.push('Passed: ' + results.harnessAssertions.passed);
md.push('Failures: ' + results.harnessAssertions.failureCount);
if (results.harnessAssertions.failures.length) {
  results.harnessAssertions.failures.forEach(function(fail) {
    md.push('- FAIL: ' + fail);
  });
}
md.push('');

var mdPath = path.join(outDir, 'replay_historical_decisions.md');
fs.writeFileSync(mdPath, md.join('\n'));
console.log('Wrote markdown: ' + mdPath);

/* ================================================================
   Console summary
   ================================================================ */
console.log('\n=== IIJA DECISION LOG ===');
console.log('Executed: ' + (iijaDecisions.length === 1 ? 'YES' : 'NO') +
  ' at ' + (iijaDecisions[0] ? iijaDecisions[0].year + ' Q' + iijaDecisions[0].quarter : 'N/A'));

console.log('\n=== IIJA ENDPOINT REFERENCE-ERROR IMPACT (2024 Q4) ===');
console.log(pad('Metric', 22) + padR('Control', 14) + padR('Bounded', 14) + padR('Delta', 14) + 'Assessment');
impactKeys.forEach(function(k) {
  var imp = results.iijaEndpointImpact[k];
  if (!imp) return;
  console.log(pad(k, 22) + padR(f(imp.control, 4), 14) + padR(f(imp.bounded, 4), 14) +
    padR(f(imp.delta, 4), 14) + imp.assessment);
});

console.log('\n=== ASSERTIONS ===');
console.log('Passed: ' + results.harnessAssertions.passed);
if (results.harnessAssertions.failures.length) {
  results.harnessAssertions.failures.forEach(function(fail) {
    console.log('FAIL: ' + fail);
  });
}

console.log('\nDone.');
