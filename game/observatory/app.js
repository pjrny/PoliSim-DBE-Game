/* PoliSim Evidence Observatory — zero-build, dependency-free frontend */
(function () {
  'use strict';

  /* ================================================================
     Constants & state
     ================================================================ */
  var DATA = (typeof window !== 'undefined' && window.OBSERVATORY_DATA) || {};
  var accuracyData = DATA.accuracy || null;
  var counterfactualsData = DATA.counterfactuals || null;

  var state = {
    view: 'catalog',
    search: '',
    classFilter: 'all',
    pillarFilter: 'all',
    statusFilter: 'all',
    sortOrder: 'curated',
    shortlistOnly: false,
    shortlist: new Set(),
    accuracyArm: 'control',
    trajectoryMetric: 'gdp_level',
    branchPolicy: 'all',
    coverageFilter: 'all',
    mobileMenuOpen: false,
    mobileFiltersOpen: false
  };

  var LOCAL_KEY = 'polisim_obs_shortlist_v1';
  var SHORTLIST_DISCLOSURE = (DATA.contract && DATA.contract.localStorageDisclosure) ||
    'Shortlists are stored only in this browser. They are not server-backed or synchronized.';

  /* ================================================================
     Utilities
     ================================================================ */
  function el(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n, digits) {
    if (n == null || Number.isNaN(n)) return '—';
    digits = digits == null ? 2 : digits;
    var s = Number(n).toFixed(digits);
    // trim trailing zeros after decimal
    if (s.indexOf('.') > -1) {
      s = s.replace(/\.?0+$/, '');
    }
    return s;
  }

  function fmtInt(n) {
    if (n == null || Number.isNaN(n)) return '—';
    return Number(n).toLocaleString();
  }

  function mapAccuracyArm(arm) {
    return arm === 'bounded_decisions' ? 'bounded' : arm;
  }

  /* ================================================================
     Shortlist (browser-local)
     ================================================================ */
  function loadShortlist() {
    try {
      var raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach(function (id) { state.shortlist.add(id); });
        }
      }
    } catch (_) { /* localStorage may be unavailable */ }
  }

  function saveShortlist() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(Array.from(state.shortlist)));
    } catch (_) { /* localStorage may be unavailable */ }
  }

  function toggleShortlist(id) {
    if (state.shortlist.has(id)) {
      state.shortlist.delete(id);
    } else {
      state.shortlist.add(id);
    }
    saveShortlist();
    updateShortlistUI();
    if (state.view === 'catalog') renderCatalog();
  }

  function updateShortlistUI() {
    var count = state.shortlist.size;
    var badge = el('shortlist-count');
    if (badge) badge.textContent = String(count);
  }

  function updateNavCount() {
    var navBadge = el('nav-catalog-count');
    var total = allRecords().length;
    if (navBadge) navBadge.textContent = (total < 10 ? '0' : '') + total;
  }

  function exportShortlist() {
    var items = allRecords().filter(function (r) {
      return state.shortlist.has(r.id);
    });
    if (!items.length) {
      toast('Shortlist is empty. Save records from the catalog first.');
      return;
    }
    var payload = {
      exportedFrom: 'PoliSim Evidence Observatory',
      exportedOn: new Date().toISOString(),
      disclosure: SHORTLIST_DISCLOSURE,
      count: items.length,
      records: items.map(function (r) { return { id: r.id, title: r.title, authors: r.authors, year: r.year, url: r.url }; })
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'polisim-shortlist-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Shortlist exported (' + items.length + ' items). ' + SHORTLIST_DISCLOSURE);
  }

  function toast(msg) {
    var t = el('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    setTimeout(function () { t.hidden = true; }, 3500);
  }

  /* ================================================================
     Normalize heterogeneous records
     ================================================================ */
  function normalizeRecord(r) {
    return {
      id: r.id || '',
      title: r.title || 'Untitled',
      authors: r.authors || '',
      year: r.year || null,
      type: r.type || 'paper',
      evidenceClass: r.evidenceClass || 'discovery',
      domain: r.domain || '',
      status: r.status || 'pending_review',
      venue: r.venue || '',
      doi: r.doi || null,
      url: r.url || null,
      verificationUrl: r.verificationUrl || null,
      abstractSnippet: r.abstractSnippet || '',
      pdfLinks: Array.isArray(r.pdfLinks) ? r.pdfLinks : [],
      relevance: r.relevance || '',
      cautions: Array.isArray(r.cautions) ? r.cautions : [],
      tags: r.tags || {},
      quality: r.quality || {},
      review: r.review || {},
      discovery: r.discovery || {},
      qualityTier: r.qualityTier || 'U',
      access: r.access || null
    };
  }

  function allRecords() {
    var recs = (DATA.records || []);
    return recs.map(normalizeRecord);
  }

  /* ================================================================
     Catalog filters
     ================================================================ */
  function getFilteredRecords() {
    var recs = allRecords();
    var q = state.search.trim().toLowerCase();

    recs = recs.filter(function (r) {
      if (state.classFilter !== 'all' && r.evidenceClass !== state.classFilter) return false;
      if (state.statusFilter !== 'all' && r.status !== state.statusFilter) return false;
      if (state.pillarFilter !== 'all') {
        var pillars = (r.tags && r.tags.pillars) || [];
        if (pillars.indexOf(state.pillarFilter) === -1) return false;
      }
      if (state.shortlistOnly && !state.shortlist.has(r.id)) return false;
      if (q) {
        var hay = (r.title + ' ' + r.authors + ' ' + r.domain + ' ' + r.venue).toLowerCase();
        var tagHay = '';
        var t = r.tags || {};
        ['pillars', 'metrics', 'determinants', 'acts', 'decisions'].forEach(function (k) {
          if (t[k]) tagHay += ' ' + t[k].join(' ');
        });
        if ((hay + tagHay).indexOf(q) === -1) return false;
      }
      return true;
    });

    recs.sort(function (a, b) {
      switch (state.sortOrder) {
        case 'newest': return (b.year || 0) - (a.year || 0);
        case 'oldest': return (a.year || 0) - (b.year || 0);
        case 'title': return (a.title || '').localeCompare(b.title || '');
        default:
          // curated: foundational first, then by year desc
          var ca = (a.evidenceClass === 'foundational' ? 0 : 1);
          var cb = (b.evidenceClass === 'foundational' ? 0 : 1);
          if (ca !== cb) return ca - cb;
          return (b.year || 0) - (a.year || 0);
      }
    });

    return recs;
  }

  function populateFilterOptions() {
    var recs = allRecords();

    var classSel = el('class-filter');
    if (classSel) {
      var classes = {};
      classes['all'] = true;
      recs.forEach(function (r) { classes[r.evidenceClass] = true; });
      var classMap = (DATA.taxonomy && DATA.taxonomy.evidenceClasses) || {};
      classSel.innerHTML = '';
      Object.keys(classes).sort().forEach(function (c) {
        var opt = document.createElement('option');
        opt.value = c;
        opt.textContent = (c === 'all' ? 'All classes' : (classMap[c] || c));
        classSel.appendChild(opt);
      });
    }

    var pillarSel = el('pillar-filter');
    if (pillarSel) {
      var pillars = {};
      pillars['all'] = true;
      recs.forEach(function (r) {
        var ps = (r.tags && r.tags.pillars) || [];
        ps.forEach(function (p) { pillars[p] = true; });
      });
      var pillarMap = (DATA.taxonomy && DATA.taxonomy.pillars) || {};
      pillarSel.innerHTML = '';
      Object.keys(pillars).sort().forEach(function (p) {
        var opt = document.createElement('option');
        opt.value = p;
        opt.textContent = (p === 'all' ? 'All pillars' : (pillarMap[p] || p));
        pillarSel.appendChild(opt);
      });
    }

    var statusSel = el('status-filter');
    if (statusSel) {
      var statuses = {};
      statuses['all'] = true;
      recs.forEach(function (r) { statuses[r.status] = true; });
      var statusMap = (DATA.taxonomy && DATA.taxonomy.reviewStatuses) || {};
      statusSel.innerHTML = '';
      Object.keys(statuses).sort().forEach(function (s) {
        var opt = document.createElement('option');
        opt.value = s;
        opt.textContent = (s === 'all' ? 'All states' : (statusMap[s] || s));
        statusSel.appendChild(opt);
      });
    }
  }

  /* ================================================================
     Catalog render
     ================================================================ */
  function renderCatalog() {
    var recs = getFilteredRecords();
    var list = el('records-list');
    var countEl = el('result-count');
    var filterCopy = el('active-filter-copy');
    var empty = el('catalog-empty');
    var metrics = el('catalog-metrics');

    if (countEl) countEl.textContent = recs.length + ' record' + (recs.length !== 1 ? 's' : '');
    if (filterCopy) {
      var parts = [];
      if (state.search) parts.push('search: "' + state.search + '"');
      if (state.classFilter !== 'all') parts.push('class: ' + state.classFilter);
      if (state.pillarFilter !== 'all') parts.push('pillar: ' + state.pillarFilter);
      if (state.statusFilter !== 'all') parts.push('status: ' + state.statusFilter);
      if (state.shortlistOnly) parts.push('shortlist only');
      filterCopy.textContent = parts.length ? parts.join(' · ') : 'Complete index';
    }

    // metrics
    if (metrics) {
      var byStatus = {};
      var byClass = {};
      recs.forEach(function (r) {
        byStatus[r.status] = (byStatus[r.status] || 0) + 1;
        byClass[r.evidenceClass] = (byClass[r.evidenceClass] || 0) + 1;
      });
      metrics.innerHTML = [
        metricCell('Total', recs.length),
        metricCell('Verified', (byStatus['verified_exact'] || 0) + (byStatus['verified_original_no_doi'] || 0)),
        metricCell('Pending', byStatus['pending_review'] || 0),
        metricCell('Official data', byClass['official_data'] || 0),
        metricCell('Repositories', byClass['repository'] || 0)
      ].join('');
    }

    if (list) {
      list.innerHTML = recs.map(renderRecordRow).join('');
      // attach click handlers
      recs.forEach(function (r) {
        var rowBtn = el('rec-btn-' + r.id);
        if (rowBtn) {
          rowBtn.addEventListener('click', function () { showDetailDialog(r); });
        }
        var saveBtn = el('save-' + r.id);
        if (saveBtn) {
          saveBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            toggleShortlist(r.id);
          });
        }
      });
    }

    if (empty) empty.hidden = recs.length > 0;
  }

  function metricCell(label, value) {
    return '<div class="metric-cell"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(String(value)) + '</strong></div>';
  }

  function stateBadgeClass(status) {
    if (status === 'verified_exact') return 'verified_exact';
    if (status === 'verified_original_no_doi') return 'verified_exact';
    if (status === 'pending_review') return 'pending_review';
    return '';
  }

  function renderRecordRow(r) {
    var yearStr = r.year ? String(r.year) : '—';
    var statusLabel = (DATA.taxonomy && DATA.taxonomy.reviewStatuses && DATA.taxonomy.reviewStatuses[r.status]) || r.status;
    var statusShort = r.status.replace(/_/g, ' ');
    var tags = [];
    var t = r.tags || {};
    (t.acts || []).forEach(function (a) { tags.push({ cls: 'act', text: a }); });
    (t.metrics || []).forEach(function (m) { tags.push({ cls: 'metric', text: m }); });
    (t.pillars || []).forEach(function (p) { tags.push({ cls: '', text: p }); });
    (t.determinants || []).forEach(function (d) { tags.push({ cls: '', text: d }); });
    (t.decisions || []).forEach(function (d) { tags.push({ cls: '', text: d }); });

    var tagHtml = tags.map(function (tg) {
      return '<span class="tag ' + escapeHtml(tg.cls) + '">' + escapeHtml(tg.text) + '</span>';
    }).join('');

    var isSaved = state.shortlist.has(r.id);

    return (
      '<div class="record-row">' +
        '<button class="record-main" id="rec-btn-' + escapeHtml(r.id) + '" type="button">' +
          '<div class="record-cell record-state">' +
            '<span class="year">' + escapeHtml(yearStr) + '</span>' +
            '<span class="state-code ' + escapeHtml(stateBadgeClass(r.status)) + '">' + escapeHtml(statusShort) + '</span>' +
          '</div>' +
          '<div class="record-cell">' +
            '<span class="record-title">' + escapeHtml(r.title) + '</span>' +
            '<span class="record-authors">' + escapeHtml(r.authors) + '</span>' +
          '</div>' +
          '<div class="record-cell record-class">' +
            '<strong>' + escapeHtml(r.evidenceClass) + '</strong>' +
            '<span>' + escapeHtml(r.domain) + '</span>' +
          '</div>' +
          '<div class="record-cell record-tags">' + tagHtml + '</div>' +
          '<div class="record-cell record-review">' +
            '<strong>' + escapeHtml(r.qualityTier || 'U') + '</strong>' +
            escapeHtml(statusLabel.substring(0, 60)) +
          '</div>' +
        '</button>' +
        '<button class="save-button" id="save-' + escapeHtml(r.id) + '" type="button" aria-pressed="' + (isSaved ? 'true' : 'false') + '" aria-label="' + (isSaved ? 'Remove from shortlist' : 'Add to shortlist') + '">' +
          (isSaved ? '−' : '+') +
        '</button>' +
      '</div>'
    );
  }

  /* ================================================================
     Detail dialog
     ================================================================ */
  function showDetailDialog(r) {
    var dlg = el('detail-dialog');
    var content = el('detail-content');
    var kicker = el('detail-kicker');
    if (!dlg || !content) return;
    if (kicker) kicker.textContent = 'EVIDENCE OBJECT';

    var html = '<h2 id="detail-title">' + escapeHtml(r.title) + '</h2>' +
      '<p class="detail-byline">' + escapeHtml(r.authors) + (r.year ? ' · ' + r.year : '') + '</p>';

    var badges = [];
    badges.push({ cls: '', text: r.evidenceClass });
    badges.push({ cls: '', text: r.status });
    badges.push({ cls: '', text: 'Tier ' + (r.qualityTier || 'U') });
    if (r.domain) badges.push({ cls: '', text: r.domain });

    html += '<div class="detail-badges">' +
      badges.map(function (b) {
        return '<span class="tag">' + escapeHtml(b.text) + '</span>';
      }).join('') +
      '</div>';

    // links
    html += '<div class="detail-section">';
    if (r.url) {
      html += '<a class="detail-link" href="' + escapeHtml(r.url) + '" target="_blank" rel="noopener">Open source</a>';
    }
    if (r.doi) {
      html += '<a class="detail-link" href="https://doi.org/' + escapeHtml(r.doi) + '" target="_blank" rel="noopener">DOI</a>';
    }
    if (r.verificationUrl) {
      html += '<a class="detail-link" href="' + escapeHtml(r.verificationUrl) + '" target="_blank" rel="noopener">Verification</a>';
    }
    r.pdfLinks.forEach(function (l) {
      html += '<a class="detail-link" href="' + escapeHtml(l) + '" target="_blank" rel="noopener">PDF</a>';
    });
    html += '</div>';

    // abstract
    if (r.abstractSnippet) {
      html += '<div class="detail-section"><h3>Abstract</h3><p class="abstract-snippet">' + escapeHtml(r.abstractSnippet) + '</p></div>';
    }

    // tags
    var tagSections = [
      { key: 'pillars', label: 'Pillars' },
      { key: 'metrics', label: 'Metrics' },
      { key: 'determinants', label: 'Determinants' },
      { key: 'acts', label: 'Acts' },
      { key: 'decisions', label: 'Decisions' },
      { key: 'geography', label: 'Geography' },
      { key: 'methods', label: 'Methods' }
    ];
    tagSections.forEach(function (ts) {
      var vals = (r.tags && r.tags[ts.key]) || [];
      if (vals.length) {
        html += '<div class="detail-section detail-tags"><strong>' + escapeHtml(ts.label) + '</strong><div>' +
          vals.map(function (v) { return '<span class="tag">' + escapeHtml(v) + '</span>'; }).join('') +
          '</div></div>';
      }
    });

    // cautions
    if (r.cautions.length) {
      html += '<div class="detail-section"><h3>Cautions</h3><ul>' +
        r.cautions.map(function (c) { return '<li>' + escapeHtml(c) + '</li>'; }).join('') +
        '</ul></div>';
    }

    // quality
    var q = r.quality || {};
    var qKeys = Object.keys(q).filter(function (k) { return q[k] != null; });
    if (qKeys.length) {
      html += '<div class="detail-section"><h3>Quality dimensions</h3><dl class="detail-dl">' +
        qKeys.map(function (k) {
          return '<dt>' + escapeHtml(k) + '</dt><dd>' + escapeHtml(String(q[k])) + '</dd>';
        }).join('') +
        '</dl></div>';
    }

    // discovery metadata
    var d = r.discovery || {};
    html += '<div class="detail-section"><h3>Discovery metadata</h3><dl class="detail-dl">';
    if (d.provider) html += '<dt>Provider</dt><dd>' + escapeHtml(d.provider) + '</dd>';
    if (d.observedOn) html += '<dt>Observed</dt><dd>' + escapeHtml(d.observedOn) + '</dd>';
    if (d.citationsAtDiscovery != null) {
      html += '<dt>Citations at discovery</dt><dd>' + escapeHtml(String(d.citationsAtDiscovery)) +
        ' <span style="color:var(--muted);font-size:11px;">(mutable metadata only)</span></dd>';
    }
    if (d.resultId) html += '<dt>Result ID</dt><dd>' + escapeHtml(d.resultId) + '</dd>';
    html += '</dl></div>';

    // review
    var rev = r.review || {};
    var revKeys = Object.keys(rev).filter(function (k) { return rev[k] != null; });
    if (revKeys.length) {
      html += '<div class="detail-section"><h3>Review state</h3><dl class="detail-dl">' +
        revKeys.map(function (k) {
          return '<dt>' + escapeHtml(k) + '</dt><dd>' + escapeHtml(String(rev[k])) + '</dd>';
        }).join('') +
        '</dl></div>';
    }

    // localStorage disclosure
    html += '<div class="detail-section"><p style="color:var(--muted);font-size:11px;">' + escapeHtml(SHORTLIST_DISCLOSURE) + '</p></div>';

    content.innerHTML = html;
    dlg.showModal();
  }

  function closeDetailDialog() {
    var dlg = el('detail-dialog');
    if (dlg) dlg.close();
  }

  /* ================================================================
     Accuracy view
     ================================================================ */
  function renderAccuracy() {
    var lr = DATA.legacyReplay || {};
    var coverageEl = el('coverage-metrics');

    // Coverage metrics
    if (coverageEl) {
      var ctrl = lr.control || {};
      var bd = lr.bounded_decisions || {};
      var ctrlRows = (ctrl.annualRows || []).length;
      var bdRows = (bd.annualRows || []).length;
      var metrics = [];
      metrics.push(metricCell('Years loaded', ctrlRows));
      metrics.push(metricCell('Replay cadence', 'Annual'));
      if (bdRows) {
        metrics.push(metricCell('Bounded arm', 'Loaded'));
      }
      // count comparable metrics from legacyReplay
      var firstRow = (ctrl.annualRows && ctrl.annualRows[0]) || {};
      var metricCount = 0;
      Object.keys(firstRow).forEach(function (k) {
        if (k !== 'year' && k !== 'arm' && !k.startsWith('_')) metricCount++;
      });
      metrics.push(metricCell('Macro metrics', metricCount));
      // social metrics
      var soc = firstRow._social || {};
      metrics.push(metricCell('Social metrics', Object.keys(soc).length));
      coverageEl.innerHTML = metrics.join('');
    }

    // trajectory metric selector
    var trajSel = el('trajectory-metric');
    if (trajSel) {
      var firstRow = ((lr.control || {}).annualRows || [])[0] || {};
      var metrics = [];
      Object.keys(firstRow).forEach(function (k) {
        if (k !== 'year' && k !== 'arm' && !k.startsWith('_')) metrics.push(k);
      });
      var social = firstRow._social || {};
      Object.keys(social).forEach(function (k) { metrics.push('_social.' + k); });
      var det = firstRow._determinants || {};
      Object.keys(det).forEach(function (k) { metrics.push('_determinants.' + k); });

      // Only rebuild options if empty or current selection invalid
      if (!trajSel.options.length || !metrics.includes(state.trajectoryMetric)) {
        trajSel.innerHTML = '';
        metrics.forEach(function (m) {
          var opt = document.createElement('option');
          opt.value = m;
          opt.textContent = m;
          trajSel.appendChild(opt);
        });
        state.trajectoryMetric = metrics[0] || '';
        trajSel.value = state.trajectoryMetric;
      }
    }

    renderTrajectoryChart();
    renderErrorTable();
    renderDeterminantTable();
    renderImpactTable();

    var replayStatus = el('replay-status');
    if (replayStatus) {
      var hasReplay = !!(lr.control && lr.control.annualRows && lr.control.annualRows.length);
      replayStatus.textContent = hasReplay ? 'Local replay loaded · ' + lr.control.annualRows.length + ' annual rows' : 'No local replay loaded.';
    }
  }

  function renderTrajectoryChart() {
    var container = el('trajectory-chart');
    if (!container) return;
    var lr = DATA.legacyReplay || {};
    var arm = state.accuracyArm;
    var metric = state.trajectoryMetric;
    var rows = (lr[arm] && lr[arm].annualRows) || [];

    if (!rows.length || !metric) {
      container.innerHTML = '<p class="panel-note">No trajectory data available.</p>';
      return;
    }

    // Extract sim and reference values; accept official when present, otherwise reference
    var simVals = [];
    var refVals = [];
    var years = [];
    var isDiagnostic = false;
    rows.forEach(function (row) {
      var val = getMetricValue(row, metric);
      if (val && val.sim != null) {
        var ref = val.official != null ? val.official : val.reference;
        if (ref != null) {
          simVals.push(val.sim);
          refVals.push(ref);
          years.push(row.year);
        }
      }
    });

    if (!simVals.length) {
      container.innerHTML = '<p class="panel-note">Metric not available for this arm.</p>';
      return;
    }

    // Label diagnostic metrics explicitly
    if (metric.indexOf('_social.') === 0 || metric.indexOf('_determinants.') === 0) {
      isDiagnostic = true;
    }

    var minVal = Math.min.apply(null, simVals.concat(refVals));
    var maxVal = Math.max.apply(null, simVals.concat(refVals));
    var pad = (maxVal - minVal) * 0.08 || Math.abs(maxVal) * 0.1 || 1;
    minVal -= pad;
    maxVal += pad;

    var w = 800;
    var h = 320;
    var margin = { top: 10, right: 30, bottom: 40, left: 55 };
    var cw = w - margin.left - margin.right;
    var ch = h - margin.top - margin.bottom;

    function sx(i) { return margin.left + (i / (years.length - 1)) * cw; }
    function sy(v) { return margin.top + ch - ((v - minVal) / (maxVal - minVal)) * ch; }

    var simPath = simVals.map(function (v, i) { return (i === 0 ? 'M' : 'L') + sx(i) + ',' + sy(v); }).join(' ');
    var refPath = refVals.map(function (v, i) { return (i === 0 ? 'M' : 'L') + sx(i) + ',' + sy(v); }).join(' ');

    var svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">';

    // grid
    for (var g = 0; g <= 4; g++) {
      var y = margin.top + (g / 4) * ch;
      svg += '<line class="chart-grid" x1="' + margin.left + '" y1="' + y + '" x2="' + (margin.left + cw) + '" y2="' + y + '"/>';
    }

    // axes
    svg += '<line class="chart-axis" x1="' + margin.left + '" y1="' + (margin.top + ch) + '" x2="' + (margin.left + cw) + '" y2="' + (margin.top + ch) + '"/>';
    svg += '<line class="chart-axis" x1="' + margin.left + '" y1="' + margin.top + '" x2="' + margin.left + '" y2="' + (margin.top + ch) + '"/>';

    // y labels
    for (var g = 0; g <= 4; g++) {
      var val = minVal + (g / 4) * (maxVal - minVal);
      var y = margin.top + ch - (g / 4) * ch;
      svg += '<text class="chart-label" x="' + (margin.left - 6) + '" y="' + (y + 3) + '" text-anchor="end">' + escapeHtml(fmtNum(val, 1)) + '</text>';
    }

    // x labels
    years.forEach(function (yr, i) {
      svg += '<text class="chart-label" x="' + sx(i) + '" y="' + (margin.top + ch + 18) + '" text-anchor="middle">' + escapeHtml(String(yr)) + '</text>';
    });

    // lines
    svg += '<path class="chart-sim" d="' + simPath + '"/>';
    svg += '<path class="chart-official" d="' + refPath + '"/>';

    // points
    simVals.forEach(function (v, i) {
      svg += '<circle class="chart-point-sim" cx="' + sx(i) + '" cy="' + sy(v) + '" r="3.5"/>';
    });
    refVals.forEach(function (v, i) {
      svg += '<circle class="chart-point-official" cx="' + sx(i) + '" cy="' + sy(v) + '" r="3.5"/>';
    });

    svg += '</svg>';
    container.innerHTML = svg;

    var note = el('trajectory-note');
    if (note) {
      var armLabel = arm === 'control' ? 'Control / no policy' : 'Bounded IIJA proxy';
      var diagLabel = isDiagnostic ? ' · diagnostic reference (not official ground truth)' : '';
      note.textContent = 'Native units · ' + escapeHtml(metric) + ' · ' + armLabel + diagLabel;
    }

    // Update legend label for diagnostic metrics
    var legendOfficial = container.parentElement && container.parentElement.querySelector('.official-line');
    if (legendOfficial) {
      legendOfficial.textContent = isDiagnostic ? 'Reference' : 'Official';
    }
  }

  function getMetricValue(row, metric) {
    if (metric.indexOf('.') > -1) {
      var parts = metric.split('.');
      var obj = row[parts[0]];
      if (!obj) return null;
      return obj[parts[1]];
    }
    return row[metric];
  }

  function renderErrorTable() {
    var tbody = el('error-table');
    if (!tbody) return;
    tbody = tbody.querySelector('tbody');
    if (!tbody) return;

    if (!accuracyData || !accuracyData.perEra) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Accuracy data not loaded.</td></tr>';
      return;
    }

    var arm = mapAccuracyArm(state.accuracyArm);
    var perEra = accuracyData.perEra[arm];
    if (!perEra) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);">No data for selected arm.</td></tr>';
      return;
    }

    var rows = [];
    Object.keys(perEra).forEach(function (refClass) {
      var eras = perEra[refClass];
      Object.keys(eras).forEach(function (era) {
        var metrics = eras[era];
        Object.keys(metrics).forEach(function (metric) {
          var m = metrics[metric];
          rows.push({
            metric: metric,
            refClass: refClass,
            era: era,
            n: m.n,
            mae: m.mae,
            rmse: m.rmse,
            comparable: m.comparable,
            unit: m.unit
          });
        });
      });
    });

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);">No error metrics available.</td></tr>';
      return;
    }

    // Find max MAE per metric for relative bars
    var maxByMetric = {};
    rows.forEach(function (r) {
      if (r.mae != null) {
        maxByMetric[r.metric] = Math.max(maxByMetric[r.metric] || 0, r.mae);
      }
    });

    tbody.innerHTML = rows.map(function (r) {
      var rel = (maxByMetric[r.metric] && r.mae != null) ? (r.mae / maxByMetric[r.metric] * 100) : 0;
      var bar = '<div class="error-bar-track"><div class="error-bar" style="width:' + fmtNum(rel, 0) + '%"></div></div>';
      return '<tr>' +
        '<td>' + escapeHtml(r.metric) + (r.unit ? ' <span style="color:var(--muted);font-size:9px;">(' + escapeHtml(r.unit) + ')</span>' : '') + '</td>' +
        '<td>' + escapeHtml(r.refClass) + '</td>' +
        '<td>' + escapeHtml(r.era) + '</td>' +
        '<td class="numeric">' + fmtInt(r.n) + '</td>' +
        '<td class="numeric">' + (r.mae != null ? fmtNum(r.mae, 2) : '—') + '</td>' +
        '<td class="numeric">' + (r.rmse != null ? fmtNum(r.rmse, 2) : '—') + '</td>' +
        '<td>' + bar + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderDeterminantTable() {
    var tbody = el('determinant-table');
    if (!tbody) return;
    tbody = tbody.querySelector('tbody');
    if (!tbody) return;

    if (!accuracyData || !accuracyData.perEra) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);">Accuracy data not loaded.</td></tr>';
      return;
    }

    var rows = [];
    var arm = mapAccuracyArm(state.accuracyArm);
    var perEra = accuracyData.perEra[arm];
    if (perEra && perEra.determinants) {
      Object.keys(perEra.determinants).forEach(function (era) {
        var metrics = perEra.determinants[era];
        Object.keys(metrics).forEach(function (metric) {
          var m = metrics[metric];
          rows.push({
            metric: metric,
            era: era,
            n: m.n,
            mae: m.mae,
            rmse: m.rmse,
            comparable: m.comparable
          });
        });
      });
    }

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);">No determinant data available.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (r) {
      return '<tr>' +
        '<td><code>' + escapeHtml(r.metric) + '</code></td>' +
        '<td>' + escapeHtml(r.era) + '</td>' +
        '<td class="numeric">' + fmtInt(r.n) + '</td>' +
        '<td class="numeric">' + (r.mae != null ? fmtNum(r.mae, 2) : '—') + '</td>' +
        '<td class="numeric">' + (r.rmse != null ? fmtNum(r.rmse, 2) : '—') + '</td>' +
        '<td>' + (r.comparable ? 'Comparable' : 'Diagnostic only') + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderImpactTable() {
    var tbody = el('impact-table');
    if (!tbody) return;
    tbody = tbody.querySelector('tbody');
    if (!tbody) return;

    var lr = DATA.legacyReplay || {};
    var impact = lr.iijaEndpointImpact;
    if (!impact) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Endpoint impact data not available.</td></tr>';
      return;
    }

    var rows = [];
    Object.keys(impact).forEach(function (metric) {
      var m = impact[metric];
      if (m && typeof m === 'object' && m.control != null) {
        rows.push({
          metric: metric,
          control: m.control,
          bounded: m.bounded,
          delta: m.delta,
          absErrorDelta: m.absErrorDelta,
          reference: m.reference,
          assessment: m.assessment || ''
        });
      }
    });

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);">No endpoint impact data.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (r) {
      return '<tr>' +
        '<td>' + escapeHtml(r.metric) + '</td>' +
        '<td class="numeric">' + fmtNum(r.control, 2) + '</td>' +
        '<td class="numeric">' + fmtNum(r.bounded, 2) + '</td>' +
        '<td class="numeric">' + fmtNum(r.delta, 3) + '</td>' +
        '<td class="numeric">' + fmtNum(r.absErrorDelta, 3) + '</td>' +
        '<td class="numeric">' + (r.reference != null ? fmtNum(r.reference, 2) : '—') + '</td>' +
        '<td>' + escapeHtml(r.assessment) + '</td>' +
        '</tr>';
    }).join('');
  }

  /* ================================================================
     Decisions view
     ================================================================ */
  function renderDecisions() {
    renderBranchMetrics();
    renderBranchTable();
    renderCoverageList();
  }

  function renderBranchMetrics() {
    var elMetrics = el('branch-metrics');
    if (!elMetrics) return;

    if (!counterfactualsData || !counterfactualsData.branches) {
      elMetrics.innerHTML = metricCell('Branches', '—') + metricCell('Policies', '—') + metricCell('Decision turn', '—') + metricCell('Window', '—') + metricCell('Digest match', '—');
      return;
    }

    var branches = counterfactualsData.branches;
    var policies = {};
    branches.forEach(function (b) { policies[b.policyId] = true; });
    var meta = counterfactualsData.meta || {};
    var allMatch = branches.every(function (b) { return b.isolation && b.isolation.preDigestMatch; });

    elMetrics.innerHTML =
      metricCell('Branches', branches.length) +
      metricCell('Policies', Object.keys(policies).length) +
      metricCell('Decision turn', meta.decisionTurn || '—') +
      metricCell('Window', (meta.maxTurns || '—') + ' turns') +
      metricCell('Digest match', allMatch ? 'All match' : 'Mismatch');
  }

  function renderBranchTable() {
    var tbody = el('branch-table');
    if (!tbody) return;
    tbody = tbody.querySelector('tbody');
    if (!tbody) return;

    var empty = el('branch-empty');

    if (!counterfactualsData || !counterfactualsData.branches) {
      if (empty) empty.hidden = false;
      tbody.innerHTML = '';
      return;
    }

    if (empty) empty.hidden = true;

    var branches = counterfactualsData.branches;
    var policySel = el('branch-policy');

    // populate policy selector; the static HTML contains only the "all" option
    if (policySel && policySel.options.length <= 1) {
      var policies = {};
      policies['all'] = true;
      branches.forEach(function (b) { policies[b.policyId] = true; });
      policySel.innerHTML = '';
      Object.keys(policies).sort().forEach(function (p) {
        var opt = document.createElement('option');
        opt.value = p;
        opt.textContent = (p === 'all' ? 'All policies' : p);
        policySel.appendChild(opt);
      });
    }

    var filtered = branches;
    if (state.branchPolicy !== 'all') {
      filtered = branches.filter(function (b) { return b.policyId === state.branchPolicy; });
    }

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);">No branches match this filter.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (b, idx) {
      var deltas = b.endpointDeltas || {};
      var gdp = deltas.gdp_level || {};
      var debt = deltas.debt_gdp || {};
      var unemp = deltas.unemployment || {};
      return '<tr>' +
        '<td><strong>' + escapeHtml(b.policyId) + '</strong><br><span style="color:var(--muted);font-size:10px;">' + escapeHtml(b.label) + '</span></td>' +
        '<td>' + escapeHtml(String(b.from)) + ' → ' + escapeHtml(String(b.to)) + '</td>' +
        '<td>' + (b.decisionDate ? (b.decisionDate.year + ' Q' + b.decisionDate.quarter) : '—') + '</td>' +
        '<td>' + (b.isolation && b.isolation.preDigestMatch ? 'Match' : 'Diff') + '</td>' +
        '<td class="numeric">' + fmtNum(gdp.delta, 2) + '</td>' +
        '<td class="numeric">' + fmtNum(debt.delta, 3) + '</td>' +
        '<td class="numeric">' + fmtNum(unemp.delta, 3) + '</td>' +
        '<td><button class="detail-button" type="button" data-branch-idx="' + idx + '">Details</button></td>' +
        '</tr>';
    }).join('');

    // attach detail handlers once per button
    var btns = tbody.querySelectorAll('[data-branch-idx]');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-branch-idx'), 10);
        showBranchDetail(filtered[idx]);
      });
    });
  }

  function showBranchDetail(branch) {
    var dlg = el('detail-dialog');
    var content = el('detail-content');
    var kicker = el('detail-kicker');
    if (!dlg || !content) return;
    if (kicker) kicker.textContent = 'COUNTERFACTUAL BRANCH';

    var html = '<h2 id="detail-title">' + escapeHtml(branch.label) + '</h2>' +
      '<p class="detail-byline">Policy: ' + escapeHtml(branch.policyId) + ' · Type: ' + escapeHtml(branch.type) + '</p>';

    // Isolation
    html += '<div class="detail-section"><h3>Isolation</h3>';
    if (branch.isolation) {
      html += '<dl class="detail-dl">' +
        '<dt>Pre-digest match</dt><dd>' + (branch.isolation.preDigestMatch ? 'Yes' : 'No') + '</dd>' +
        '<dt>Control pre-digest</dt><dd><code>' + escapeHtml(branch.isolation.controlPreDigest || '—') + '</code></dd>' +
        '<dt>Treatment pre-digest</dt><dd><code>' + escapeHtml(branch.isolation.treatmentPreDigest || '—') + '</code></dd>' +
        '<dt>First difference turn</dt><dd>' + escapeHtml(String(branch.isolation.firstDigestDiffTurn || '—')) + '</dd>' +
        '</dl>';
    }
    html += '<p style="color:var(--muted);font-size:11px;">Short diagnostic window: ' +
      escapeHtml((counterfactualsData.meta && counterfactualsData.meta.windowNote) || '') + '</p>';
    html += '</div>';

    // Decision
    if (branch.decision) {
      html += '<div class="detail-section"><h3>Decision</h3><dl class="detail-dl">' +
        '<dt>Message</dt><dd>' + escapeHtml(branch.decision.msg || '—') + '</dd>' +
        '<dt>Executed</dt><dd>' + (branch.decision.executed ? 'Yes' : 'No') + '</dd>' +
        '<dt>Before PC</dt><dd>' + escapeHtml(String(branch.decision.beforePc || '—')) + '</dd>' +
        '<dt>After PC</dt><dd>' + escapeHtml(String(branch.decision.afterPc || '—')) + '</dd>' +
        '</dl></div>';
    }

    // Hashes
    html += '<div class="detail-section"><h3>Hashes</h3><dl class="detail-dl">' +
      '<dt>Deterministic hash</dt><dd><code>' + escapeHtml(branch.deterministicHash || '—') + '</code></dd>' +
      '</dl></div>';

    // Endpoint deltas
    var deltas = branch.endpointDeltas || {};
    html += '<div class="detail-section"><h3>Endpoint deltas</h3>';
    html += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Metric</th><th>Control</th><th>Treatment</th><th>Delta</th></tr></thead><tbody>';
    Object.keys(deltas).forEach(function (k) {
      if (k.startsWith('_')) return;
      var d = deltas[k];
      html += '<tr>' +
        '<td>' + escapeHtml(k) + '</td>' +
        '<td class="numeric">' + fmtNum(d.control, 3) + '</td>' +
        '<td class="numeric">' + fmtNum(d.treatment, 3) + '</td>' +
        '<td class="numeric">' + fmtNum(d.delta, 3) + '</td>' +
        '</tr>';
    });
    html += '</tbody></table></div></div>';

    // Debt identity
    var debtId = deltas._debtIdentity;
    if (debtId) {
      html += '<div class="detail-section"><h3>Debt identity</h3><dl class="detail-dl">' +
        '<dt>Control debt ($bn)</dt><dd>' + fmtNum(debtId.controlDebtBn, 2) + '</dd>' +
        '<dt>Treatment debt ($bn)</dt><dd>' + fmtNum(debtId.treatmentDebtBn, 2) + '</dd>' +
        '<dt>Control debt/GDP (%)</dt><dd>' + fmtNum(debtId.controlDebtGdp, 2) + '</dd>' +
        '<dt>Treatment debt/GDP (%)</dt><dd>' + fmtNum(debtId.treatmentDebtGdp, 2) + '</dd>' +
        '</dl><p style="color:var(--muted);font-size:11px;">' + escapeHtml(debtId.note || '') + '</p></div>';
    }

    content.innerHTML = html;
    dlg.showModal();
  }

  function renderCoverageList() {
    var container = el('coverage-list');
    if (!container) return;

    var hdc = DATA.historicalDecisionCoverage || {};
    var entries = (hdc.entries || []);

    if (!entries.length) {
      container.innerHTML = '<p class="panel-note">No historical decision coverage data available.</p>';
      return;
    }

    var filtered = entries;
    if (state.coverageFilter !== 'all') {
      filtered = entries.filter(function (e) { return e.classification === state.coverageFilter; });
    }

    if (!filtered.length) {
      container.innerHTML = '<p class="panel-note">No entries match this classification.</p>';
      return;
    }

    container.innerHTML = filtered.map(function (e) {
      var cls = e.classification || 'unrepresented';
      var exactCount = (e.exactExecutableActions || []).length;
      return '<details class="coverage-item">' +
        '<summary>' +
          '<span class="coverage-date">' + escapeHtml(e.quarter || e.date || '—') + '</span>' +
          '<span class="coverage-title">' + escapeHtml(e.actualDecision || '—') + '</span>' +
          '<span class="coverage-class ' + escapeHtml(cls) + '">' + escapeHtml(cls) + '</span>' +
        '</summary>' +
        '<div class="coverage-body">' +
          '<p><strong>Classification:</strong> ' + escapeHtml(e.classification || '—') + '</p>' +
          '<p><strong>Exact executable actions:</strong> ' + exactCount + '</p>' +
          (e.excludedProxiesAndRationale ? '<p><strong>Excluded proxies:</strong> ' + escapeHtml(e.excludedProxiesAndRationale) + '</p>' : '') +
          (e.sourceEvidence ? '<p><strong>Source evidence:</strong> ' + escapeHtml(e.sourceEvidence) + '</p>' : '') +
        '</div>' +
        '</details>';
    }).join('');
  }

  /* ================================================================
     Program view
     ================================================================ */
  function renderProgram() {
    var prog = DATA.program || {};
    var qg = DATA.qualityGates || {};

    // Rotation
    var rotList = el('rotation-list');
    if (rotList) {
      var days = prog.foundationRotation || [];
      if (!days.length) {
        rotList.innerHTML = '<p class="panel-note">No rotation data available.</p>';
      } else {
        rotList.innerHTML = days.map(function (d) {
          var pills = (d.pillars || []).map(function (p) {
            return '<span class="tag">' + escapeHtml(p) + '</span>';
          }).join('');
          return '<div class="rotation-row">' +
            '<span class="rotation-day">Day ' + d.day + '</span>' +
            '<span class="rotation-title">' + escapeHtml(d.title) + '</span>' +
            '<span class="rotation-queries">' + escapeHtml((d.queries || []).join(' · ')) + '</span>' +
            '<span class="rotation-pillars">' + pills + '</span>' +
            '</div>';
        }).join('');
      }
    }

    // Tiers
    var tierGrid = el('tier-grid');
    if (tierGrid) {
      var tiers = (qg.tiers || {});
      var keys = Object.keys(tiers).sort();
      if (!keys.length) {
        tierGrid.innerHTML = '<p class="panel-note">No quality tiers defined.</p>';
      } else {
        tierGrid.innerHTML = keys.map(function (k) {
          var t = tiers[k];
          return '<div class="tier-card">' +
            '<div class="tier-letter">' + escapeHtml(k) + '</div>' +
            '<h3>' + escapeHtml(t.label || k) + '</h3>' +
            '<p>' + escapeHtml(t.minimum || '') + '</p>' +
            '<strong>Permitted</strong><p>' + escapeHtml(t.permittedUse || '') + '</p>' +
            '<strong>Prohibited</strong><p>' + escapeHtml(t.prohibitedUse || '') + '</p>' +
            '</div>';
        }).join('');
      }
    }

    // Promotion gates
    var gatesList = el('promotion-gates');
    if (gatesList) {
      var pc = prog.promotionContract || {};
      var required = pc.required || [];
      if (!required.length) {
        gatesList.innerHTML = '<li>No promotion gates defined.</li>';
      } else {
        gatesList.innerHTML = required.map(function (g) {
          return '<li>' + escapeHtml(g.replace(/_/g, ' ')) + '</li>';
        }).join('');
      }
    }

    var mergeGate = el('merge-gate');
    if (mergeGate) {
      var pc = prog.promotionContract || {};
      mergeGate.innerHTML = escapeHtml(pc.mergeGate || 'No merge gate defined.');
    }

    // Narrowing rules
    var narrowing = el('narrowing-rules');
    if (narrowing) {
      var nr = prog.narrowingRules || {};
      var html = '';
      if (nr.maxQueriesPerDomainPerRun != null) {
        html += '<dl><dt>Max queries per domain</dt><dd>' + escapeHtml(String(nr.maxQueriesPerDomainPerRun)) + '</dd></dl>';
      }
      if (nr.maxResultsPerQuery != null) {
        html += '<dl><dt>Max results per query</dt><dd>' + escapeHtml(String(nr.maxResultsPerQuery)) + '</dd></dl>';
      }
      if (nr.stopAfterLowYieldRuns != null) {
        html += '<dl><dt>Stop after low-yield runs</dt><dd>' + escapeHtml(String(nr.stopAfterLowYieldRuns)) + '</dd></dl>';
      }
      if (nr.lowYieldDefinition) {
        html += '<dl><dt>Low-yield definition</dt><dd>' + escapeHtml(nr.lowYieldDefinition) + '</dd></dl>';
      }
      if (nr.stopConditions && nr.stopConditions.length) {
        html += '<ul>' + nr.stopConditions.map(function (s) { return '<li>' + escapeHtml(s) + '</li>'; }).join('') + '</ul>';
      }
      if (nr.never && nr.never.length) {
        html += '<dl><dt>Never</dt><dd><ul>' + nr.never.map(function (s) { return '<li>' + escapeHtml(s) + '</li>'; }).join('') + '</ul></dd></dl>';
      }
      narrowing.innerHTML = html || '<p class="panel-note">No narrowing rules defined.</p>';
    }

    // Rejected matches
    var rejectedList = el('rejected-list');
    if (rejectedList) {
      var rm = DATA.rejectedMatches || [];
      if (!rm.length) {
        rejectedList.innerHTML = '<p class="panel-note">No rejected matches on record.</p>';
      } else {
        rejectedList.innerHTML = rm.map(function (r) {
          return '<div class="rejected-row">' +
            '<div><strong>Query</strong><p>' + escapeHtml(r.query || '—') + '</p></div>' +
            '<div><strong>Returned</strong><p>' + escapeHtml(r.returnedTitle || '—') + ' (' + escapeHtml(String(r.returnedYear || '—')) + ')</p></div>' +
            '<div><strong>Reason</strong><p>' + escapeHtml(r.reason || '—') + '</p></div>' +
            '</div>';
        }).join('');
      }
    }

    // Integrity
    var integrityList = el('integrity-list');
    if (integrityList) {
      var si = DATA.sourceIntegrity || {};
      var html = '';
      if (si.gameEngineSha256) {
        html += '<div class="integrity-item"><span>Game engine SHA-256</span><strong>Present</strong><code>' + escapeHtml(si.gameEngineSha256) + '</code></div>';
      }
      if (si.gameDataSha256) {
        html += '<div class="integrity-item"><span>Game data SHA-256</span><strong>Present</strong><code>' + escapeHtml(si.gameDataSha256) + '</code></div>';
      }
      var matchEngine = si.gameEngineSha256 === si.expectedEngineSha256;
      var matchData = si.gameDataSha256 === si.expectedDataSha256;
      html += '<div class="integrity-item"><span>Engine hash match</span><strong>' + (matchEngine ? 'Verified' : 'Mismatch') + '</strong></div>';
      html += '<div class="integrity-item"><span>Data hash match</span><strong>' + (matchData ? 'Verified' : 'Mismatch') + '</strong></div>';
      integrityList.innerHTML = html;
    }
  }

  /* ================================================================
     Routing & view switching
     ================================================================ */
  function switchView(name) {
    state.view = name;
    document.querySelectorAll('.view').forEach(function (v) {
      v.hidden = v.getAttribute('data-view') !== name;
    });
    updateActiveNav();
    document.body.scrollTop = 0;
    document.documentElement.scrollTop = 0;

    // Close mobile menu on navigation
    if (state.mobileMenuOpen) {
      toggleMobileMenu();
    }

    syncFilterShelf();
    if (name === 'catalog') renderCatalog();
    if (name === 'accuracy') renderAccuracy();
    if (name === 'decisions') renderDecisions();
    if (name === 'reports' && window.ObservatoryReports) window.ObservatoryReports.render();
    if (name === 'events' && window.ObservatoryEvents) window.ObservatoryEvents.render();
    if (name === 'program') renderProgram();
  }

  function updateActiveNav() {
    document.querySelectorAll('.primary-nav a, .mobile-nav a').forEach(function (a) {
      var active = a.getAttribute('data-nav') === state.view;
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function onHashChange() {
    var hash = location.hash.replace(/^#/, '') || 'catalog';
    var valid = ['catalog', 'accuracy', 'decisions', 'reports', 'events', 'program'];
    if (valid.indexOf(hash) === -1) hash = 'catalog';
    switchView(hash);
  }

  /* ================================================================
     Mobile interactions
     ================================================================ */
  function toggleMobileMenu() {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    var btn = el('mobile-menu');
    var nav = el('primary-nav-mobile');
    if (btn) btn.setAttribute('aria-expanded', state.mobileMenuOpen ? 'true' : 'false');
    if (nav) nav.hidden = !state.mobileMenuOpen;
  }

  function toggleMobileFilters() {
    if (state.view !== 'catalog') return;
    state.mobileFiltersOpen = !state.mobileFiltersOpen;
    syncFilterShelf();
  }

  function syncFilterShelf() {
    var btn = el('mobile-filters');
    var shelf = el('filter-shelf');
    var catalog = state.view === 'catalog';
    if (!catalog) {
      state.mobileFiltersOpen = false;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
    if (btn) btn.hidden = !catalog;
    if (shelf) shelf.hidden = !catalog || (window.innerWidth <= 900 && !state.mobileFiltersOpen);
  }

  /* ================================================================
     Keyboard shortcuts
     ================================================================ */
  function onKeydown(e) {
    // '/' focuses search, switching to catalog first
    if (e.key === '/' && document.activeElement && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      if (state.view !== 'catalog') {
        location.hash = '#catalog';
      }
      var shelf = el('filter-shelf');
      if (shelf && window.innerWidth <= 900) {
        shelf.hidden = false;
        state.mobileFiltersOpen = true;
        var btn = el('mobile-filters');
        if (btn) btn.setAttribute('aria-expanded', 'true');
      }
      var s = el('catalog-search');
      if (s) { s.focus(); s.select(); }
    }
    // Escape closes dialogs
    if (e.key === 'Escape') {
      var dlg = el('detail-dialog');
      if (dlg && dlg.open) {
        e.preventDefault();
        dlg.close();
      }
    }
  }

  /* ================================================================
     Initialization
     ================================================================ */
  // Combined-app escape hatch: when the deck is served inside the simulation
  // app under an /observatory/ path segment, offer a link back to the game.
  // The check matches a whole path segment so a standalone copy at
  // /research-observatory/ or file:// never shows it.
  function injectSimulationLink() {
    if (!/(^|\/)observatory(\/|$)/.test(location.pathname)) return;
    document.querySelectorAll('.primary-nav, #primary-nav-mobile').forEach(function (nav) {
      if (nav.querySelector('[data-sim-link]')) return;
      var a = document.createElement('a');
      a.href = '../index.html';
      a.textContent = 'Simulation';
      a.setAttribute('data-sim-link', '');
      a.setAttribute('title', 'Back to the PoliSim-DBE simulation');
      nav.appendChild(a);
    });
  }

  function init() {
    loadShortlist();
    updateShortlistUI();
    updateNavCount();
    populateFilterOptions();
    injectSimulationLink();

    // Wire filter controls
    var searchIn = el('catalog-search');
    if (searchIn) {
      searchIn.addEventListener('input', function () {
        state.search = searchIn.value;
        renderCatalog();
      });
    }

    var classSel = el('class-filter');
    if (classSel) {
      classSel.addEventListener('change', function () {
        state.classFilter = classSel.value;
        renderCatalog();
      });
    }

    var pillarSel = el('pillar-filter');
    if (pillarSel) {
      pillarSel.addEventListener('change', function () {
        state.pillarFilter = pillarSel.value;
        renderCatalog();
      });
    }

    var statusSel = el('status-filter');
    if (statusSel) {
      statusSel.addEventListener('change', function () {
        state.statusFilter = statusSel.value;
        renderCatalog();
      });
    }

    var sortSel = el('sort-order');
    if (sortSel) {
      sortSel.addEventListener('change', function () {
        state.sortOrder = sortSel.value;
        renderCatalog();
      });
    }

    var resetBtn = el('reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.search = '';
        state.classFilter = 'all';
        state.pillarFilter = 'all';
        state.statusFilter = 'all';
        state.sortOrder = 'curated';
        state.shortlistOnly = false;
        if (searchIn) searchIn.value = '';
        if (classSel) classSel.value = 'all';
        if (pillarSel) pillarSel.value = 'all';
        if (statusSel) statusSel.value = 'all';
        if (sortSel) sortSel.value = 'curated';
        var slf = el('shortlist-filter');
        if (slf) slf.setAttribute('aria-pressed', 'false');
        renderCatalog();
      });
    }

    var emptyReset = el('empty-reset');
    if (emptyReset) {
      emptyReset.addEventListener('click', function () {
        if (resetBtn) resetBtn.click();
      });
    }

    var slFilter = el('shortlist-filter');
    if (slFilter) {
      slFilter.addEventListener('click', function () {
        state.shortlistOnly = !state.shortlistOnly;
        slFilter.setAttribute('aria-pressed', state.shortlistOnly ? 'true' : 'false');
        renderCatalog();
      });
    }

    var exportBtn = el('export-shortlist');
    if (exportBtn) {
      exportBtn.addEventListener('click', exportShortlist);
    }

    // Accuracy controls
    var armSel = el('accuracy-arm');
    if (armSel) {
      armSel.addEventListener('change', function () {
        state.accuracyArm = armSel.value;
        renderAccuracy();
      });
    }

    var trajSel = el('trajectory-metric');
    if (trajSel) {
      trajSel.addEventListener('change', function () {
        state.trajectoryMetric = trajSel.value;
        renderTrajectoryChart();
      });
    }

    // Decisions controls
    var branchPol = el('branch-policy');
    if (branchPol) {
      branchPol.addEventListener('change', function () {
        state.branchPolicy = branchPol.value;
        renderBranchTable();
      });
    }

    var covFilter = el('coverage-filter');
    if (covFilter) {
      covFilter.addEventListener('change', function () {
        state.coverageFilter = covFilter.value;
        renderCoverageList();
      });
    }

    // Mobile menu
    var mobMenu = el('mobile-menu');
    if (mobMenu) {
      mobMenu.addEventListener('click', toggleMobileMenu);
    }

    // Mobile filters
    var mobFilters = el('mobile-filters');
    if (mobFilters) {
      mobFilters.addEventListener('click', toggleMobileFilters);
    }

    // Dialog close
    var dlgClose = el('dialog-close');
    if (dlgClose) {
      dlgClose.addEventListener('click', closeDetailDialog);
    }
    var dlg = el('detail-dialog');
    if (dlg) {
      dlg.addEventListener('click', function (e) {
        if (e.target === dlg) dlg.close();
      });
    }

    // Hash routing
    window.addEventListener('hashchange', onHashChange);
    onHashChange();

    // Keyboard
    document.addEventListener('keydown', onKeydown);

    // Generated-on stamp
    var genOn = el('generated-on');
    if (genOn && DATA.generatedOn) {
      genOn.textContent = DATA.generatedOn;
    }

    // Footer contract
    var footContract = el('footer-contract');
    if (footContract && DATA.contract && DATA.contract.promotion) {
      footContract.textContent = DATA.contract.promotion;
    }

    // Catalog filters never leak onto other routes or across responsive layouts.
    syncFilterShelf();
    window.addEventListener('resize', syncFilterShelf);

  }

  document.addEventListener('DOMContentLoaded', init);
})();
