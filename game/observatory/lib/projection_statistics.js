/* Deterministic Monte Carlo summaries. Quantiles are model-based scenario quantiles,
   not empirical confidence intervals or posterior probabilities. */
'use strict';
function finite(values) { return values.filter(Number.isFinite); }
function quantile(values, p) {
  var x = finite(values).slice().sort(function (a, b) { return a - b; });
  if (!x.length) return null;
  var h = (x.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return x[lo] + (h - lo) * (x[hi] - x[lo]);
}
function mean(values) { var x = finite(values); return x.length ? x.reduce(function (a, b) { return a + b; }, 0) / x.length : null; }
function bootstrapStandardErrors(values, replicates, random, seed) {
  var x = finite(values), probs = [0.5, 0.9, 0.99], draws = { p50: [], p90: [], p99: [] };
  if (!x.length) return { replicates: 0, p50: null, p90: null, p99: null };
  for (var r = 0; r < replicates; r++) {
    var sample = [];
    for (var i = 0; i < x.length; i++) sample.push(x[Math.min(x.length - 1, Math.floor(random(seed + '|' + r + '|' + i) * x.length))]);
    probs.forEach(function (p, j) { draws['p' + [50, 90, 99][j]].push(quantile(sample, p)); });
  }
  var out = { replicates: replicates };
  Object.keys(draws).forEach(function (key) {
    var m = mean(draws[key]);
    out[key] = Math.sqrt(mean(draws[key].map(function (v) { return (v - m) * (v - m); })));
  });
  return out;
}
function tailWarning(n) {
  if (n < 20) return 'Extremely weak tail estimate: fewer than 20 error-bearing paths. P99 is interpolated near the largest observation.';
  if (n < 1000) return 'Weak tail estimate: fewer than 1,000 error-bearing paths. P90/P99 remain highly sensitive to the authored priors and extreme draws.';
  return 'Tail estimates remain conditional on the authored uncertainty model; this is not an empirical coverage guarantee.';
}
function summarize(records, metric, random, bootstrapReplicates) {
  var values = records.map(function (r) { return r.endState[metric]; });
  var errors = records.map(function (r) {
    var cell = r.references[metric];
    return cell && cell.absPercentError !== undefined ? cell.absPercentError : null;
  });
  var validErrors = finite(errors);
  var zeroExcluded = records.filter(function (r) { return r.references[metric] && r.references[metric].exclusionReason === 'zero_reference_denominator'; }).length;
  var missingExcluded = records.filter(function (r) { return r.references[metric] && r.references[metric].exclusionReason === 'missing_or_nonfinite_reference'; }).length;
  var out = {
    metric: metric, valueN: finite(values).length,
    valueQuantiles: { p50: quantile(values, 0.5), p90: quantile(values, 0.9), p99: quantile(values, 0.99) },
    referenceN: validErrors.length, zeroReferenceDenominatorsExcluded: zeroExcluded, missingOrNonfiniteReferencesExcluded: missingExcluded,
    absolutePercentError: { p50: null, p90: null, p99: null, bootstrapStandardErrors: null, exceedanceShares: {} },
    interpretation: 'Model-based scenario quantiles conditional on explicit diagnostic priors; not empirical confidence intervals or posterior probabilities.'
  };
  if (validErrors.length) {
    [0.5, 0.9, 0.99].forEach(function (p) { out.absolutePercentError['p' + p * 100] = quantile(validErrors, p); });
    out.absolutePercentError.bootstrapStandardErrors = bootstrapStandardErrors(validErrors, bootstrapReplicates, random, metric);
    [1, 2, 5, 10].forEach(function (threshold) {
      out.absolutePercentError.exceedanceShares['above' + threshold + 'Pct'] = {
        count: validErrors.filter(function (v) { return v > threshold; }).length,
        denominator: validErrors.length,
        share: validErrors.filter(function (v) { return v > threshold; }).length / validErrors.length,
        percent: 100 * validErrors.filter(function (v) { return v > threshold; }).length / validErrors.length
      };
    });
  }
  out.tailWarning = tailWarning(validErrors.length);
  return out;
}
module.exports = { quantile: quantile, mean: mean, bootstrapStandardErrors: bootstrapStandardErrors, summarize: summarize, tailWarning: tailWarning };
