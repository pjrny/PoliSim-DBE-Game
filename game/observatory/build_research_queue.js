#!/usr/bin/env node
/* Rank observed metric gaps without pooling native units; emit pending-review requests.
   No generated request is a reviewed collector target or a coefficient recommendation. */
'use strict';
var fs = require('fs');
var path = require('path');
var ERAS = [{ name: '2008-2016', min: 2008, max: 2016 }, { name: '2017-2024', min: 2017, max: 2024 }];
var METRICS = {
  gdp_level: { taxonomy: 'real_gdp_level', pillar: 'national_accounts', label: 'Real GDP', unit: '$bn chained 2017', domain: 'growth_income', query: 'real GDP national accounts quarterly annual time basis potential output measurement' },
  gdp_nominal: { taxonomy: 'nominal_gdp', pillar: 'national_accounts', label: 'Nominal GDP', unit: '$bn SAAR', domain: 'growth_income', query: 'nominal GDP price index national accounts annual quarterly measurement revisions' },
  unemployment: { taxonomy: 'unemployment', pillar: 'labor', label: 'Unemployment', unit: 'percentage points', domain: 'labor', query: 'unemployment dynamics labor force participation Okun relationship identification' },
  debt_gdp: { taxonomy: 'debt_gdp', pillar: 'macro_fiscal', label: 'Debt/GDP', unit: 'percentage points', domain: 'debt_accounts', query: 'gross federal debt GDP primary balance interest stock flow accounting identity' },
  inflation: { taxonomy: 'inflation', pillar: 'macro_fiscal', label: 'CPI inflation', unit: 'percentage points', domain: 'money_inflation', query: 'consumer price inflation measurement expectations monetary fiscal transmission research' },
  med_income: { taxonomy: 'median_income', pillar: 'income_distribution', label: 'Median household income', unit: 'dollars', domain: 'growth_income', query: 'real median household income measurement annual national accounts labor income research' },
  revenue_bn: { taxonomy: 'receipts', pillar: 'macro_fiscal', label: 'Federal receipts', unit: '$bn SAAR', domain: 'taxation', query: 'federal receipts business cycle tax composition elasticity automatic stabilizers research' },
  outlays_bn: { taxonomy: 'outlays', pillar: 'macro_fiscal', label: 'Federal outlays', unit: '$bn SAAR', domain: 'debt_accounts', query: 'federal outlays automatic stabilizers crisis spending composition timing official data' }
};
function relativeError(rows, metric, era) {
  var numerator = 0, denominator = 0, n = 0, zeroExcluded = 0;
  rows.forEach(function (row) {
    if (row.year < era.min || row.year > era.max) return;
    var cell = row[metric]; if (!cell || cell.official === null || !Number.isFinite(cell.error)) return;
    if (cell.official === 0) { zeroExcluded++; return; }
    numerator += Math.abs(cell.error); denominator += Math.abs(cell.official); n++;
  });
  return { era: era.name, n: n, relativeMaePct: denominator ? 100 * numerator / denominator : null, absoluteErrorSum: numerator, absoluteReferenceSum: denominator, zeroDenominatorExcluded: zeroExcluded };
}
function pending(id, domain, gap, pillar, query, extra) {
  return Object.assign({
    id: id, domain: domain, gap: gap, pillars: [pillar], status: 'pending_review', reviewStatus: 'unreviewed',
    promotionStatus: 'not_promoted', reviewedCollectorTarget: false,
    queries: [{ query: query, topicAny: [], methodAny: [] }],
    requiredReview: ['source_provenance', 'methodology', 'construct_definition', 'unit_scale', 'time_basis', 'independence', 'transportability'],
    automaticCoefficientExtraction: 'prohibited', automaticProductionEdits: false
  }, extra || {});
}
function build(replay, coverage) {
  var rows = replay.control.annualRows || [], ranked = [], requests = [];
  Object.keys(METRICS).forEach(function (key) {
    var eraScores = ERAS.map(function (era) { return relativeError(rows, key, era); });
    var available = eraScores.filter(function (s) { return s.relativeMaePct !== null; });
    var heuristic = available.length ? available.reduce(function (a, b) { return a + b.relativeMaePct; }, 0) / available.length : null;
    var m = METRICS[key];
    ranked.push({ metric: key, taxonomyId: m.taxonomy, label: m.label, unit: m.unit, pillar: m.pillar, eraScores: eraScores, crossEraWithinMetricMeanRelativeErrorPct: heuristic, researchHeuristic: true, empiricalPromotionPriority: false });
  });
  ranked.sort(function (a, b) { return b.crossEraWithinMetricMeanRelativeErrorPct - a.crossEraWithinMetricMeanRelativeErrorPct; });
  ranked.forEach(function (r, index) {
    r.rank = index + 1;
    var m = METRICS[r.metric];
    requests.push(pending('drift-metric-' + r.metric, m.domain,
      r.label + ' has a mean within-metric relative MAE of ' + r.crossEraWithinMetricMeanRelativeErrorPct.toFixed(3) + '% across the inspected era summaries. This is a research triage signal, not proof that one mechanism is responsible.',
      m.pillar, m.query, { metric: r.metric, taxonomyId: m.taxonomy, unit: r.unit, observedEvidence: r.eraScores, sourceClass: 'official_fred', holdoutStatus: 'inspected_calibration_reference_not_holdout' }));
  });
  var determinantRows = [], determinantRequests = [];
  var detIds = Object.keys((((replay.control || {}).annualRows || [])[0] || {})._determinants || {});
  detIds.forEach(function (id) {
    var cells = [];
    rows.forEach(function (row) {
      var cell = row._determinants && row._determinants[id];
      if (cell && cell.error !== null && Number.isFinite(cell.error) && cell.reference !== null && cell.reference !== 0) cells.push(cell);
    });
    var numerator = cells.reduce(function (a, c) { return a + Math.abs(c.error); }, 0);
    var denominator = cells.reduce(function (a, c) { return a + Math.abs(c.reference); }, 0);
    determinantRows.push({ determinant: id, n: cells.length, relativeMaePct: denominator ? 100 * numerator / denominator : null, comparable: false, referenceClass: 'authored_scenario', requiredUse: 'semantic mapping research only' });
  });
  determinantRows.sort(function (a, b) { return (b.relativeMaePct || 0) - (a.relativeMaePct || 0); });
  determinantRows.forEach(function (r, index) {
    r.diagnosticRank = index + 1;
    determinantRequests.push(pending('det-map-' + r.determinant, 'synthesis',
      'Comparator ' + r.determinant + ' differs from its bundled authored scenario reference. Establish construct, unit, direction, population, source lineage and time basis before considering any empirical score.',
      'policy_evaluation', r.determinant + ' construct definition measurement index methodology validation',
      { determinant: r.determinant, observedEvidence: r, comparable: false, empiricalPromotionPriority: false, semanticMappingOnly: true }));
  });
  var coverageGaps = (coverage.entries || []).filter(function (e) { return e.classification !== 'direct'; }).map(function (e, index) {
    return {
      id: 'coverage-gap-' + String(index + 1).padStart(3, '0'), date: e.date, quarter: e.quarter,
      decision: e.actualDecision, classification: e.classification,
      existingActions: (e.exactExecutableActions || []).length,
      gap: e.excludedProxiesAndRationale, status: 'pending_review', reviewStatus: 'unreviewed',
      promotionStatus: 'not_promoted', notExecuted: true, notTested: true,
      researchUse: 'Representational and semantic mapping gap; no inferred effect size or priority from newsworthiness.'
    };
  });
  return {
    schemaVersion: 1, generatedAt: new Date().toISOString(),
    rankingMethod: 'Within each metric and era, sum absolute native-unit errors divided by sum absolute nonzero official references. Arithmetic mean of available era ratios ranks that metric across eras. Never pool different metric units. This is a research heuristic, not overall accuracy.',
    calibrationDisclosure: 'All through-2024 observations are inspected calibration references, not pristine holdouts. No causal decision attribution is inferred from these gaps.',
    metricRankings: ranked, metricResearchRequests: requests,
    determinantDiagnostics: determinantRows, determinantMappingRequests: determinantRequests,
    historicalDecisionCoverageGaps: coverageGaps,
    collectorContract: { generatedRequestsAreReviewedTargets: false, targetedModeInsertion: 'prohibited_without_human_review', status: 'pending_review', coefficientExtraction: 'prohibited', automaticProductionEdits: false },
    campaignPartyVoterMapping: { status: 'not_measured', request: pending('voter-mapping-gap', 'voter_blocs', 'No validated like-for-like mapping from player-party or voter-bloc approval to observed vote choice and turnout exists.', 'electoral_behavior', 'validated vote choice turnout party approval measurement mapping ANES official election statistics', { empiricalPromotionPriority: false }) }
  };
}
function main() {
  var args = process.argv.slice(2), dir = path.join(__dirname, 'reports', '2026-12-12');
  var di = args.indexOf('--report-dir'); if (di >= 0) dir = path.resolve(args[di + 1]);
  var replay = JSON.parse(fs.readFileSync(path.join(dir, 'replay_historical_decisions.json'), 'utf8'));
  var coveragePath = path.join(dir, 'historical_decision_coverage.json');
  var coverage = JSON.parse(fs.readFileSync(coveragePath, 'utf8'));
  var report = build(replay, coverage);
  fs.writeFileSync(path.join(dir, 'research_priority_queue.json'), JSON.stringify(report, null, 2) + '\n');
  var lines = ['rank,type,id,label,unit,relative_error_pct,status,promotion_status'];
  report.metricRankings.forEach(function (r) { lines.push([r.rank, 'metric', r.metric, r.label, r.unit, r.crossEraWithinMetricMeanRelativeErrorPct, 'pending_review', 'not_promoted'].join(',')); });
  report.determinantDiagnostics.forEach(function (r) { lines.push([r.diagnosticRank, 'determinant_mapping', r.determinant, r.determinant, 'index_unverified', r.relativeMaePct, 'pending_review', 'not_promoted'].join(',')); });
  fs.writeFileSync(path.join(dir, 'research_priority_queue.csv'), lines.join('\n') + '\n');
  var md = ['# Drift-ranked research queue', '', report.rankingMethod, '', '**All requests remain pending review. None are approved collector targets, coefficient recommendations, or promoted mechanics.**', '', '| Rank | Metric | Mean relative error | Unit |', '|---:|---|---:|---|'];
  report.metricRankings.forEach(function (r) { md.push('| ' + r.rank + ' | ' + r.label + ' | ' + r.crossEraWithinMetricMeanRelativeErrorPct.toFixed(3) + '% | native MAE in ' + r.unit + ' |'); });
  md.push('', 'Determinant diagnostics: ' + report.determinantMappingRequests.length + ' semantic-mapping requests. Historical representational gaps: ' + report.historicalDecisionCoverageGaps.length + '. Campaign/party voter drift is **not measured** without a validated mapping.');
  fs.writeFileSync(path.join(dir, 'research_priority_queue.md'), md.join('\n') + '\n');
  console.log(JSON.stringify({ reportDirectory: dir, metricRequests: report.metricRankings.length, determinantMappingRequests: report.determinantMappingRequests.length, coverageGaps: report.historicalDecisionCoverageGaps.length, allPending: true }, null, 2));
}
if (require.main === module) main();
module.exports = { build: build, relativeError: relativeError };
