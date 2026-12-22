/* error_scorer.js — Accuracy-Laboratory: per-metric per-era scoring
   Node 20, zero dependencies, CommonJS.
   Never aggregates incompatible units. Explicit comparable flag + reference class.
*/
'use strict';

/**
 * Compute per-metric per-era MAE, RMSE, and N.
 * @param {Array} rows - annual rows from replay harness (each row has year, arm, metric objects)
 * @param {string} metricKey - top-level metric key (e.g. 'gdp_level')
 * @param {Array<number>} yearRange - [minYear, maxYear] inclusive
 * @param {string|null} subKey - optional sub-namespace ('_social', '_determinants')
 * @param {Object} opts
 * @param {boolean} opts.comparable - whether this metric+reference combination is methodologically comparable
 * @param {string} opts.referenceClass - e.g. 'official_fred', 'authored_bundled_reference', 'authored_scenario', 'sim_internal'
 * @param {string} opts.unit - explicit unit label for aggregation-guard (e.g. '$bn', 'percentage_points', 'k')
 * @returns {{mae:number|null, rmse:number|null, n:number, observedCells:number, comparable:boolean, referenceClass:string, unit:string}}
 *
 * N is the count of finite paired errors actually scored.
 * observedCells counts rows in range where the cell exists (regardless of error finiteness).
 */
function scoreMetric(rows, metricKey, yearRange, subKey, opts) {
  opts = opts || {};
  var comparable = !!opts.comparable;
  var referenceClass = opts.referenceClass || 'unknown';
  var unit = opts.unit || 'dimensionless';

  var minY = yearRange[0];
  var maxY = yearRange[1];
  var errs = [];
  var observedCells = 0;

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (r.year < minY || r.year > maxY) continue;
    var cell = subKey ? r[subKey] && r[subKey][metricKey] : r[metricKey];
    if (!cell) continue;
    observedCells++;
    var e = cell.error;
    if (e !== null && e !== undefined && Number.isFinite(e)) {
      errs.push(e);
    }
  }

  var n = errs.length;
  if (!n) {
    return { mae: null, rmse: null, n: 0, observedCells: observedCells, comparable: comparable, referenceClass: referenceClass, unit: unit };
  }

  var sumAbs = 0;
  var sumSq = 0;
  for (var j = 0; j < errs.length; j++) {
    var ae = Math.abs(errs[j]);
    sumAbs += ae;
    sumSq += errs[j] * errs[j];
  }
  return {
    mae: sumAbs / n,
    rmse: Math.sqrt(sumSq / n),
    n: n,
    observedCells: observedCells,
    comparable: comparable,
    referenceClass: referenceClass,
    unit: unit
  };
}

/**
 * Build an era-scored summary for a single arm.
 * @param {Array} rows - annual rows for one arm
 * @param {Array<{name:string, range:Array<number>}>} eras
 * @param {Array<{key:string, comparable:boolean, referenceClass:string, unit:string}>} metricDefs
 * @param {string|null} subKey
 * @returns {Object}
 */
function scoreArm(rows, eras, metricDefs, subKey) {
  var out = {};
  for (var ei = 0; ei < eras.length; ei++) {
    var era = eras[ei];
    out[era.name] = {};
    for (var mi = 0; mi < metricDefs.length; mi++) {
      var m = metricDefs[mi];
      out[era.name][m.key] = scoreMetric(rows, m.key, era.range, subKey, {
        comparable: m.comparable,
        referenceClass: m.referenceClass,
        unit: m.unit
      });
    }
  }
  return out;
}

/**
 * Normalize replay_historical_decisions.json raw annualRows into compact accuracy.json format.
 * @param {Object} replayJson - parsed replay_historical_decisions.json
 * @returns {Object} compact accuracy summary
 */
function normalizeReplay(replayJson) {
  var meta = replayJson.meta || {};
  var controlRows = (replayJson.control && replayJson.control.annualRows) || [];
  var boundedRows = (replayJson.bounded_decisions && replayJson.bounded_decisions.annualRows) || [];

  var fredMetrics = [
    { key: 'gdp_level', comparable: true, referenceClass: 'official_fred', unit: '$bn' },
    { key: 'gdp_nominal', comparable: true, referenceClass: 'official_fred', unit: '$bn' },
    { key: 'unemployment', comparable: true, referenceClass: 'official_fred', unit: 'percentage_points' },
    { key: 'debt_gdp', comparable: true, referenceClass: 'official_fred', unit: 'percentage_points' },
    { key: 'inflation', comparable: true, referenceClass: 'official_fred', unit: 'percentage_points' },
    { key: 'med_income', comparable: true, referenceClass: 'official_fred', unit: '$' },
    { key: 'revenue_bn', comparable: true, referenceClass: 'official_fred', unit: '$bn' },
    { key: 'outlays_bn', comparable: true, referenceClass: 'official_fred', unit: '$bn' }
  ];

  var socialMetrics = [
    { key: 'homelessness', comparable: false, referenceClass: 'authored_bundled_reference', unit: 'k' },
    { key: 'overdoses', comparable: false, referenceClass: 'authored_bundled_reference', unit: 'annual' },
    { key: 'incarcerated', comparable: false, referenceClass: 'authored_bundled_reference', unit: 'millions' },
    { key: 'med_income', comparable: false, referenceClass: 'authored_bundled_reference', unit: '$' }
  ];

  var detIds = ['education','innovation','competitiveness','military','trade','output','fincenter','reserve_fx'];
  var detMetrics = [];
  for (var d = 0; d < detIds.length; d++) {
    detMetrics.push({ key: detIds[d], comparable: false, referenceClass: 'authored_scenario', unit: 'index' });
  }

  var eras = [
    { name: '2008-2016', range: [2008, 2016] },
    { name: '2017-2024', range: [2017, 2024] }
  ];

  var out = {
    meta: {
      source: 'replay_historical_decisions.json',
      generatedDate: meta.timestamp || new Date().toISOString(),
      cadence: meta.cadence || 'quarterly',
      calibrationDisclosure: meta.calibrationDisclosure || '',
      normalizationNote: 'Per-metric per-era scores; never aggregated across incompatible units. comparable=false metrics are diagnostic-only and excluded from promotion judgment. Social metrics referenceClass=authored_bundled_reference (not independent ground truth).'
    },
    perEra: {
      control: {
        fred: scoreArm(controlRows, eras, fredMetrics, null),
        social: scoreArm(controlRows, eras, socialMetrics, '_social'),
        determinants: scoreArm(controlRows, eras, detMetrics, '_determinants')
      },
      bounded: {
        fred: scoreArm(boundedRows, eras, fredMetrics, null),
        social: scoreArm(boundedRows, eras, socialMetrics, '_social'),
        determinants: scoreArm(boundedRows, eras, detMetrics, '_determinants')
      }
    },
    isolation: {
      comparedPreDecisionQuarters: (replayJson.meta && replayJson.meta.isolationAudit && replayJson.meta.isolationAudit.comparedPreDecisionQuarters) || null,
      firstDigestDifferenceTurn: (replayJson.meta && replayJson.meta.isolationAudit && replayJson.meta.isolationAudit.firstDigestDifferenceTurn) || null,
      expectedFirstDigestDifferenceTurn: (replayJson.meta && replayJson.meta.isolationAudit && replayJson.meta.isolationAudit.expectedFirstDigestDifferenceTurn) || null
    },
    harnessAssertions: replayJson.harnessAssertions || null
  };

  return out;
}

module.exports = {
  scoreMetric: scoreMetric,
  scoreArm: scoreArm,
  normalizeReplay: normalizeReplay
};
