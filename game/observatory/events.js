/* PoliSim Evidence Observatory — external-event candidate register */
(function () {
  'use strict';

  var DATA = window.OBSERVATORY_DATA || {};
  var state = { category: 'all', status: 'all' };
  var wired = false;

  function el(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function words(value) { return String(value || 'unavailable').replace(/_/g, ' '); }
  function cell(label, value) { return '<div class="metric-cell"><span>' + esc(label) + '</span><strong>' + esc(String(value)) + '</strong></div>'; }
  function entries() { return ((DATA.externalEvents || {}).entries || []); }
  function officialUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      var url = new URL(value);
      return url.protocol === 'https:' ? url.href : null;
    } catch (_) { return null; }
  }

  function populate() {
    var categories = [];
    entries().forEach(function (event) { if (categories.indexOf(event.category) < 0) categories.push(event.category); });
    categories.sort();
    var select = el('event-category');
    if (select) {
      select.innerHTML = '<option value="all">All categories</option>' + categories.map(function (category) {
        return '<option value="' + esc(category) + '">' + esc(words(category)) + '</option>';
      }).join('');
      select.value = state.category;
    }
    var status = el('event-status');
    if (status) status.value = state.status;
  }

  function filtered() {
    return entries().filter(function (event) {
      return (state.category === 'all' || event.category === state.category) &&
        (state.status === 'all' || event.status === state.status);
    });
  }

  function eventCard(event) {
    var sources = (event.sources || []).map(function (source) {
      var url = officialUrl(source.url);
      return url ? '<a class="detail-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(source.label || 'Official source') + ' ↗</a>' : '<span class="status-badge status-fail">Invalid source URL omitted</span>';
    }).join('');
    return '<details class="external-event" id="event-' + esc(event.id) + '">' +
      '<summary><span class="event-date">' + esc(event.date || 'Date pending verification') + '</span><span class="event-title">' + esc(event.title) + '</span><span class="event-category">' + esc(words(event.category)) + '</span><span class="status-badge status-pending">' + esc(words(event.status)) + '</span></summary>' +
      '<div class="event-body"><div><h3>Candidate mechanisms—not measured effects</h3><div class="event-tags">' + (event.candidateMechanisms || []).map(function (mechanism) { return '<span class="tag">' + esc(mechanism) + '</span>'; }).join('') + '</div>' +
      '<p><strong>Scenario coverage:</strong> ' + esc((event.scenarios || []).join(', ') || 'Not mapped') + '</p><p><strong>Existing coverage:</strong> ' + esc(event.existingCoverage || 'Not assessed') + '</p>' +
      '<p><strong>Linked historical coverage:</strong> ' + esc(event.coverageId || 'No reviewed coverage link') + '</p></div>' +
      '<div><h3>Official event evidence</h3>' + sources + '<div class="event-state-grid"><span>Review<strong>' + esc(words(event.status)) + '</strong></span><span>Execution<strong>' + esc(words(event.execution)) + '</strong></span><span>Testing<strong>' + esc(words(event.testing)) + '</strong></span><span>Promotion<strong>' + esc(words(event.promotionStatus)) + '</strong></span></div></div></div></details>';
  }

  function render() {
    populate();
    var all = entries();
    var shown = filtered();
    var categories = {};
    var sources = 0;
    var covered = 0;
    all.forEach(function (event) {
      categories[event.category] = true;
      sources += (event.sources || []).length;
      if (event.coverageId) covered++;
    });
    var metrics = el('event-metrics');
    if (metrics) metrics.innerHTML = cell('Candidate events', all.length) + cell('Categories', Object.keys(categories).length) + cell('Official source links', sources) + cell('Coverage links', covered) + cell('Promoted', all.filter(function (event) { return event.promotionStatus === 'promoted'; }).length);
    var count = el('event-result-count');
    if (count) count.textContent = shown.length + ' of ' + all.length + ' candidates';
    var list = el('external-event-list');
    if (list) list.innerHTML = shown.map(eventCard).join('');
    var empty = el('event-empty');
    if (empty) empty.hidden = shown.length > 0;
  }

  function wire() {
    if (wired) return;
    wired = true;
    var category = el('event-category');
    if (category) category.addEventListener('change', function () { state.category = category.value; render(); });
    var status = el('event-status');
    if (status) status.addEventListener('change', function () { state.status = status.value; render(); });
    var reset = el('event-reset');
    if (reset) reset.addEventListener('click', function () { state.category = 'all'; state.status = 'all'; render(); });
  }

  window.ObservatoryEvents = { render: function () { wire(); render(); } };
})();
