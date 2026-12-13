/* PoliSim Evidence Observatory — dated diagnostics and verified downloads */
(function () {
  'use strict';

  var DATA = window.OBSERVATORY_DATA || {};
  var state = { scenario: 'gfc2008', group: 'scenario', persona: 'humanitarian', metric: 'gdp_level' };
  var wired = false;

  function el(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
  function num(value, digits) {
    if (!finite(value)) return '—';
    var abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e7 || abs < 0.0001)) return value.toExponential(3);
    return value.toLocaleString('en-US', { maximumFractionDigits: digits == null ? 3 : digits });
  }
  function int(value) { return finite(value) ? value.toLocaleString('en-US') : '—'; }
  function words(value) { return String(value || 'unavailable').replace(/_/g, ' '); }
  function cell(label, value) { return '<div class="metric-cell"><span>' + esc(label) + '</span><strong>' + esc(String(value)) + '</strong></div>'; }
  function badge(value, pass) { return '<span class="status-badge ' + (pass === true ? 'status-pass' : pass === false ? 'status-fail' : 'status-pending') + '">' + esc(words(value)) + '</span>'; }
  function bool(value) { return value === true ? 'Yes' : value === false ? 'No' : '—'; }
  function dl(rows) {
    return '<dl class="detail-dl report-dl">' + rows.map(function (row) {
      return '<dt>' + esc(row[0]) + '</dt><dd>' + (row[2] ? row[1] : esc(row[1])) + '</dd>';
    }).join('') + '</dl>';
  }
  function emptyRow(columns, message) { return '<tr><td colspan="' + columns + '" class="empty-cell">' + esc(message) + '</td></tr>'; }
  function localArtifact(url) {
    return typeof url === 'string' && /^reports\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9._-]+$/.test(url) ? url : null;
  }

  function renderOverview() {
    var daily = DATA.dailyStatus || {};
    var mc = DATA.monteCarlo || {};
    var cadence = DATA.cadencePerturbations || {};
    var queue = DATA.researchPriorityQueue || {};
    var researchCount = (queue.metricResearchRequests || []).length + (queue.determinantMappingRequests || []).length + (queue.historicalDecisionCoverageGaps || []).length;
    var metrics = el('report-metrics');
    if (metrics) metrics.innerHTML = [
      cell('Nightly paths', int(daily.nightly && daily.nightly.runCount)),
      cell('Sampled MC paths', int(mc.configuration && mc.configuration.executedSamplePaths)),
      cell('MC summary rows', int((mc.summaries || []).length)),
      cell('Cadence paths', int(cadence.executionCounts && cadence.executionCounts.executedPaths)),
      cell('Pending research gaps', int(researchCount))
    ].join('');
    var run = el('report-run-status');
    if (run) { run.textContent = words(daily.status || 'status unavailable'); run.className = 'status-badge status-pending'; }
    var dailyTitle = el('daily-status-title');
    if (dailyTitle) dailyTitle.textContent = daily.date ? daily.date + ' run status' : 'Dated run status';
    var dailyDetail = el('daily-status-detail');
    if (dailyDetail) {
      var gates = daily.gates || {};
      dailyDetail.innerHTML = dl([
        ['Status', words(daily.status)],
        ['Nightly ledger entries', int(daily.nightly && daily.nightly.datedLedgerEntries)],
        ['Nightly rule flags', int(daily.nightly && daily.nightly.flags)],
        ['Historical replay arms', int(daily.replay && daily.replay.arms)],
        ['Replay harness passed', bool(gates.replayHarnessPassed)],
        ['Production hashes unchanged', bool(gates.productionSourcesUnchanged)],
        ['Calibration restored', bool(gates.calibrationRestored)],
        ['Mechanics promoted', bool(gates.mechanicsPromoted)],
        ['1–2% error achieved', bool(gates.oneToTwoPercentErrorAchieved)]
      ]) + '<p class="panel-note">' + esc(daily.disclosure || 'No daily status payload is loaded.') + '</p>' +
        '<details class="archive-detail"><summary>Unsupported claims remain excluded</summary><ul class="compact-list">' +
        (daily.unsupportedClaims || []).map(function (claim) { return '<li>' + esc(claim) + '</li>'; }).join('') + '</ul></details>';
    }
  }

  function renderWeekly() {
    var weekly = DATA.weeklyBalance || {};
    var target = el('weekly-balance-detail');
    if (!target) return;
    if (!weekly.weekId) { target.innerHTML = '<p class="panel-note">No weekly balance payload is loaded.</p>'; return; }
    target.innerHTML = badge(weekly.status) + dl([
      ['Window', (weekly.window || {}).start + ' → ' + (weekly.window || {}).end],
      ['Complete daily runs', int(weekly.availableDailyRuns)],
      ['Missing / incomplete', int(weekly.missingDailyRuns)],
      ['Next eligible full review', weekly.nextEligibleFullReview || '—'],
      ['Regression', words(weekly.regression && weekly.regression.status)],
      ['Production changes', int(weekly.optimizationAndPromotion && weekly.optimizationAndPromotion.productionChanges)]
    ]) + '<div class="week-grid">' + (weekly.days || []).map(function (day) {
      return '<div class="week-day"><span>' + esc(day.date) + '</span><strong>' + esc(words(day.status)) + '</strong></div>';
    }).join('') + '</div><p class="warning-note">' + esc(weekly.interpretation || '') + '</p>' +
      '<p class="panel-note">' + esc(weekly.regression && weekly.regression.reason || '') + '</p>';
  }

  function renderNativeGaps() {
    var table = el('native-gap-table');
    if (!table) return;
    var rows = (DATA.dailyStatus || {}).largestNativeUnitGaps || [];
    table.querySelector('tbody').innerHTML = rows.length ? rows.map(function (row) {
      return '<tr><td>' + esc(row.metric) + '</td><td class="numeric">' + int(row.n) + '</td><td class="numeric">' + num(row.mae, 6) + '</td><td class="numeric">' + num(row.rmse, 6) + '</td><td>' + esc(row.unit) + '</td></tr>';
    }).join('') : emptyRow(5, 'No native-unit gap summary is loaded.');
  }

  function fillSelect(id, values, selected, labels) {
    var select = el(id);
    if (!select) return;
    select.innerHTML = values.map(function (value) {
      return '<option value="' + esc(value) + '">' + esc(labels && labels[value] || value) + '</option>';
    }).join('');
    select.value = selected;
    if (select.value !== selected && values.length) { select.value = values[0]; }
  }

  function ensureMcControls() {
    var mc = DATA.monteCarlo || {};
    var config = mc.configuration || {};
    var scenarios = config.scenarios || [];
    var personas = config.personas || [];
    var metricRows = mc.metrics || [];
    var metrics = metricRows.map(function (row) { return row.key; });
    var labels = {};
    metricRows.forEach(function (row) { labels[row.key] = row.label + ' · ' + row.unit; });
    if (scenarios.indexOf(state.scenario) < 0) state.scenario = scenarios[0] || '';
    if (personas.indexOf(state.persona) < 0) state.persona = personas[0] || '';
    if (metrics.indexOf(state.metric) < 0) state.metric = metrics[0] || '';
    fillSelect('mc-scenario', scenarios, state.scenario);
    fillSelect('mc-persona', personas, state.persona);
    fillSelect('mc-metric', metrics, state.metric, labels);
    var group = el('mc-group');
    if (group) group.value = state.group;
    var persona = el('mc-persona');
    if (persona) persona.disabled = state.group === 'scenario';
  }

  function quantileCells(quantiles) {
    return ['p50', 'p90', 'p99'].map(function (key) { return '<td class="numeric">' + num(quantiles && quantiles[key], 4) + '</td>'; }).join('');
  }
  function seCells(errors) {
    var se = errors && errors.bootstrapStandardErrors;
    return ['p50', 'p90', 'p99'].map(function (key) { return '<td class="numeric">' + num(se && se[key], 4) + '</td>'; }).join('');
  }

  function renderMonteCarlo() {
    var mc = DATA.monteCarlo || {};
    if (!mc.summaries || !mc.summaries.length) {
      var table = el('mc-quantile-table');
      if (table) table.querySelector('tbody').innerHTML = emptyRow(8, 'No Monte Carlo summary is loaded.');
      return;
    }
    ensureMcControls();
    var selected = mc.summaries.filter(function (row) {
      return row.scenario === state.scenario && row.groupType === state.group && row.metric === state.metric &&
        (state.group === 'scenario' || row.persona === state.persona);
    })[0];
    if (!selected) return;
    var title = el('mc-selection-title');
    if (title) title.textContent = selected.label + ' · ' + selected.scenario + (selected.persona ? ' · ' + selected.persona : ' · all personas');
    var note = el('mc-selection-note');
    if (note) note.textContent = 'Endpoint ' + (selected.periodEnd || '—') + ' · ' + selected.unit + ' · reference: ' + words(selected.referenceClass) +
      (selected.referenceYear == null ? ' unavailable' : ' ' + selected.referenceYear) + '. ' + (selected.interpretation || '');
    var errors = selected.absolutePercentError || {};
    var table = el('mc-quantile-table');
    if (table) table.querySelector('tbody').innerHTML =
      '<tr><td>Simulation value <span class="unit-note">' + esc(selected.unit) + '</span></td><td class="numeric">' + int(selected.valueN) + '</td>' + quantileCells(selected.valueQuantiles) + '<td class="numeric">—</td><td class="numeric">—</td><td class="numeric">—</td></tr>' +
      '<tr><td>Absolute percentage error</td><td class="numeric">' + int(selected.referenceN) + '</td>' + quantileCells(errors) + seCells(errors) + '</tr>';
    var shares = errors.exceedanceShares || {};
    var shareOrder = [['above1Pct', '> 1% error'], ['above2Pct', '> 2% error'], ['above5Pct', '> 5% error'], ['above10Pct', '> 10% error']];
    var shareTarget = el('mc-exceedance');
    if (shareTarget) shareTarget.innerHTML = shareOrder.map(function (entry) {
      var row = shares[entry[0]];
      return '<div class="share-cell"><span>' + esc(entry[1]) + '</span><strong>' + (row ? num(row.percent, 2) + '%' : '—') + '</strong><small>' + (row ? int(row.count) + ' / ' + int(row.denominator) + ' error-bearing paths' : 'No reference') + '</small></div>';
    }).join('');
    var warning = el('mc-tail-warning');
    if (warning) warning.textContent = (selected.tailWarning || '') + ' Error coverage excludes ' + int(selected.missingOrNonfiniteReferencesExcluded) +
      ' missing/nonfinite and ' + int(selected.zeroReferenceDenominatorsExcluded) + ' zero reference denominators. Bootstrap SEs use ' +
      int(errors.bootstrapStandardErrors && errors.bootstrapStandardErrors.replicates) + ' resamples and measure Monte Carlo variability only.';
    renderPriors(mc.priors || {});
  }

  function renderPriors(priors) {
    var target = el('mc-priors');
    if (!target) return;
    var parameters = priors.parameters || {};
    var html = '<p class="panel-note">' + esc(priors.provenance || '') + ' ' + esc(priors.method || '') + '</p>';
    html += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Parameter</th><th>Minimum</th><th>Mode</th><th>Maximum</th></tr></thead><tbody>' +
      Object.keys(parameters).map(function (key) {
        var row = parameters[key];
        return '<tr><td><code>' + esc(key) + '</code></td><td class="numeric">' + num(row.min) + '</td><td class="numeric">' + num(row.mode) + '</td><td class="numeric">' + num(row.max) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    if (priors.shockScale) html += '<p><strong>Shock scale:</strong> ' + esc(num(priors.shockScale.min) + ' / ' + num(priors.shockScale.mode) + ' / ' + num(priors.shockScale.max)) + ' (minimum / mode / maximum). ' + esc(priors.shockScale.note || '') + '</p>';
    if (priors.structuralVariant) html += '<p><strong>Structural variant:</strong> ' + esc(priors.structuralVariant.id) + ' · ' + esc((priors.structuralVariant.choices || []).join(' / ')) + '. ' + esc(priors.structuralVariant.note || '') + '</p>';
    html += '<p><strong>Decision paths:</strong> ' + esc(priors.decisionPaths || '') + '</p>';
    target.innerHTML = html;
  }

  function requestDetails(row, kind) {
    var queries = (row.queries || []).map(function (query) { return query.query; }).filter(Boolean);
    return '<details class="archive-item"><summary><span>' + esc(row.id) + '</span>' + badge(row.status) + '</summary><div class="archive-body">' +
      '<p>' + esc(row.gap) + '</p>' + (queries.length ? '<p><strong>Proposed query:</strong> ' + esc(queries.join(' · ')) + '</p>' : '') +
      '<p class="panel-note">' + esc(kind) + ' · review: ' + esc(words(row.reviewStatus)) + ' · promotion: ' + esc(words(row.promotionStatus)) + '. Automatic production edits are prohibited.</p></div></details>';
  }

  function renderResearch() {
    var queue = DATA.researchPriorityQueue || {};
    var rankings = queue.metricRankings || [];
    var table = el('research-rank-table');
    if (table) table.querySelector('tbody').innerHTML = rankings.length ? rankings.slice().sort(function (a, b) { return a.rank - b.rank; }).map(function (row) {
      var eras = row.eraScores || [];
      return '<tr><td>' + int(row.rank) + '</td><td>' + esc(row.label || row.metric) + '<br><span class="unit-note">' + esc(row.metric) + '</span></td><td class="numeric">' + num(row.crossEraWithinMetricMeanRelativeErrorPct, 3) + '%</td><td>' + esc(eras.map(function (era) { return era.era + ': ' + num(era.relativeMaePct, 2) + '% (N=' + era.n + ')'; }).join(' · ')) + '</td><td>' + badge('pending review') + '</td></tr>';
    }).join('') : emptyRow(5, 'No ranked metric research queue is loaded.');
    var target = el('research-request-list');
    if (!target) return;
    var metricRequests = queue.metricResearchRequests || [];
    var determinantRequests = queue.determinantMappingRequests || [];
    var coverage = queue.historicalDecisionCoverageGaps || [];
    var html = '<p class="panel-note">' + esc(queue.rankingMethod || '') + '</p>';
    html += '<h3 class="report-subhead">Metric research requests · ' + metricRequests.length + '</h3>' + metricRequests.map(function (row) { return requestDetails(row, 'Within-metric research heuristic'); }).join('');
    html += '<h3 class="report-subhead">Determinant semantic mappings · ' + determinantRequests.length + '</h3><p class="warning-note">Authored determinant references are not comparable empirical targets. These are semantic-mapping requests only.</p>' + determinantRequests.map(function (row) { return requestDetails(row, 'Semantic mapping only; diagnostic rank is not an empirical error ranking'); }).join('');
    html += '<details class="archive-detail"><summary>Historical decision coverage gaps · ' + coverage.length + ' pending</summary><div class="coverage-request-grid">' + coverage.map(function (row) {
      return '<article class="coverage-request"><span>' + esc(row.date || row.quarter || 'Date unavailable') + ' · ' + esc(row.classification) + '</span><strong>' + esc(row.decision) + '</strong><p>' + esc(row.gap) + '</p><small>Not executed · not tested · not promoted</small></article>';
    }).join('') + '</div></details>';
    target.innerHTML = html;
  }

  function renderCadence() {
    var cadence = DATA.cadencePerturbations || {};
    var table = el('cadence-table');
    if (table) table.querySelector('tbody').innerHTML = (cadence.comparisons || []).length ? cadence.comparisons.map(function (row) {
      var gdp = (row.metrics || {}).gdp_level || {};
      var debt = (row.metrics || {}).debt_gdp || {};
      return '<tr><td>' + esc(row.scenario) + '<br><span class="unit-note">' + esc(row.label) + '</span></td><td class="numeric">' + int(row.sharedCalendarEndpoints) + '</td><td class="numeric">' + int(row.duplicateBaselineEndpointsRemoved) + ' / ' + int(row.duplicateTreatmentEndpointsRemoved) + '</td><td class="numeric">' + num(gdp.endpointDelta, 5) + '</td><td class="numeric">' + num(debt.endpointDelta, 5) + '</td><td>' + (row.sparseSharedDateCoverage ? badge('sparse: one shared date') : esc(row.pairingRule || 'unique dates')) + '</td></tr>';
    }).join('') : emptyRow(6, 'No cadence comparisons are loaded.');
    var perturb = el('perturbation-table');
    if (perturb) perturb.querySelector('tbody').innerHTML = (cadence.perturbations || []).length ? cadence.perturbations.map(function (row) {
      var result = row.result || {};
      var gdp = (result.metrics || {}).gdp_level || {};
      var debt = (result.metrics || {}).debt_gdp || {};
      var treatment = row.treatment || {};
      return '<tr><td>' + esc(row.id) + '<br><span class="unit-note">requested ' + esc(num(treatment.requestedValue, 6)) + ' · realized ' + esc(num(row.realizedPolicy && row.realizedPolicy.realizedDelta, 6)) + '</span></td><td class="numeric">' + num(row.perturbationDenominator, 6) + '</td><td class="numeric">' + num(gdp.endpointDelta, 6) + '</td><td class="numeric">' + num(debt.endpointDelta, 6) + '</td><td>' + esc(row.interpretation) + ' <strong>Not promoted.</strong></td></tr>';
    }).join('') : emptyRow(5, 'No perturbation diagnostics are loaded.');
    var repeatTarget = el('cadence-repeat-list');
    if (repeatTarget) {
      var gates = cadence.gates || {};
      repeatTarget.innerHTML = '<p>Repeatability: <strong>' + esc(bool(gates.repeatabilityPassed)) + '</strong> · debt/GDP identity: <strong>' + esc(bool(gates.debtIdentityPassed)) + '</strong> · maximum residual: <code>' + esc(num(gates.maximumDebtRatioIdentityResidual, 16)) + '</code></p>' +
        (cadence.repeats || []).map(function (row) {
          return '<div class="repeat-row"><span>' + esc(row.scenario + ' · ' + row.cadence) + '</span><strong>' + esc(row.identical ? 'Identical' : 'Mismatch') + '</strong><code>' + esc(row.firstSha256 || '—') + '</code><small>' + esc(int(row.firstPeriods) + ' periods · endpoint ' + (row.sharedCalendarEndpoint || '—')) + '</small></div>';
        }).join('');
    }
  }

  function renderFormal() {
    var formal = DATA.formalVerification || {};
    var declarations = formal.declarations || [];
    var moduleDefinitions = [
      { id: 1, title: 'Category aggregation', names: ['categoryTotal_disjoint_append', 'subcategoryTotal_append'] },
      { id: 2, title: 'Debt-ratio denominator and stock-flow order', names: ['debtRatioAtClosingNominalGDP_def', 'debtRatioAfterStockFlow'] },
      { id: 3, title: 'Actual-day flow conversion', names: ['flowForDays_additive', 'flowForDays_eq_elapsedYears'] },
      { id: 4, title: 'Clamped realized policy deltas', names: ['realizedDelta_bounds', 'realizedDelta_of_mem'] },
      { id: 5, title: 'Canonical decision and field determinism', names: ['firstCanonicalDecision_deterministic', 'canonicalFields_deterministic'] }
    ];
    var status = el('formal-status');
    if (status) { status.textContent = formal.machine_checked ? declarations.length + ' declarations audited' : 'Verification unavailable'; status.className = 'status-badge ' + (formal.machine_checked ? 'status-pass' : 'status-pending'); }
    var target = el('formal-module-list');
    if (!target) return;
    if (!declarations.length) { target.innerHTML = '<p class="panel-note">No formal verification payload is loaded.</p>'; return; }
    target.innerHTML = '<div class="formal-grid">' + moduleDefinitions.map(function (module) {
      var proofs = declarations.filter(function (declaration) {
        var short = declaration.name.split('.').pop();
        return module.names.indexOf(short) >= 0;
      });
      return '<article class="formal-card"><span>MODULE ' + module.id + '</span><h3>' + esc(module.title) + '</h3>' + (proofs.length ? proofs.map(function (proof) {
        return '<div class="formal-proof"><code>' + esc(proof.name.split('.').pop()) + '</code><small>Kernel accepted · axioms: ' + esc((proof.axioms || []).join(', ') || 'none') + '</small></div>';
      }).join('') : '<p>Not present in the audited payload.</p>') + '</article>';
    }).join('') + '</div><p class="panel-note">Lean ' + esc(formal.lean && formal.lean.version || '—') + ' · Mathlib ' + esc(formal.mathlib && formal.mathlib.commit || '—') + '. No placeholders, custom axioms or unsafe declarations were reported. Real-number noncomputable definitions do not establish JavaScript equivalence.</p>';
  }

  function renderDownloads() {
    var target = el('report-downloads');
    if (!target) return;
    var artifacts = DATA.reportDownloads || [];
    target.innerHTML = artifacts.length ? artifacts.map(function (row) {
      var url = localArtifact(row.url);
      var selfNote = row.selfHashOmitted ? 'Self hash/size deliberately omitted.' : row.sha256 ? 'SHA-256 verified by the ledger builder.' : 'Digest unavailable.';
      return '<div class="download-row"><div><strong>' + esc(row.label) + '</strong><span>' + esc(int(row.bytes) + ' bytes · ' + selfNote) + '</span></div><code title="' + esc(row.sha256 || '') + '">' + esc(row.sha256 || 'self-referential metadata') + '</code>' +
        (url ? '<a class="detail-link" href="' + esc(url) + '" download>Download</a>' : '<span class="status-badge status-fail">Unsafe path rejected</span>') + '</div>';
    }).join('') : '<p class="panel-note">No verified downloadable artifacts are listed.</p>';
  }

  function wire() {
    if (wired) return;
    wired = true;
    [['mc-scenario', 'scenario'], ['mc-group', 'group'], ['mc-persona', 'persona'], ['mc-metric', 'metric']].forEach(function (entry) {
      var control = el(entry[0]);
      if (control) control.addEventListener('change', function () {
        state[entry[1]] = control.value;
        renderMonteCarlo();
      });
    });
  }

  function render() {
    wire();
    renderOverview();
    renderWeekly();
    renderNativeGaps();
    renderMonteCarlo();
    renderResearch();
    renderCadence();
    renderFormal();
    renderDownloads();
  }

  window.ObservatoryReports = { render: render };
})();
