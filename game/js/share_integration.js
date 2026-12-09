/* ============================================================================
   PoliSim-DBE vNext — Report-Tab Share PNG/SVG Integration (E20)
   Uses existing js/share_card.js. Exact compass export when available;
   legacy fallback. Deterministic. No Math.random.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.SHARE_INTEGRATION = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var ShareCard = root.PoliSimShareCard;

  /* ---- build a report object that includes exact compass ---- */
  function buildReport(st) {
    var report = {
      game: 'PoliSim-DBE vNext',
      schemaVersion: 2,
      scenario: st.scenario || 'gfc2008',
      turn: st.turn,
      year: st.year,
      quarter: st.quarter,
      snapshots: st.snapshots || [],
      elections: st.elections || [],
      midterms: st.midterms || [],
      over: st.over,
      overReason: st.overReason,
      log: st.log || [],
      news: st.newsLog || [],
      events: st.eventLog || [],
      compass: null,
      compassAxes: null,
      sectorOwnership: null,
      delayedOutcomes: null,
      attribution: null
    };

    // Exact compass export when available
    if (root.COMPASS && typeof root.COMPASS.computeAxes === 'function') {
      try {
        var ca = root.COMPASS.computeAxes(st);
        report.compass = ca && ca.axes ? ca.axes : null;
      } catch (e) { /* legacy fallback */ }
    }

    // New 8-axis compass export
    if (root.COMPASS_AXES && typeof root.COMPASS_AXES.exportCompass === 'function') {
      try {
        report.compassAxes = root.COMPASS_AXES.exportCompass(st);
      } catch (e) {}
    }

    // Sector ownership
    if (root.SECTOR_MATRIX && typeof root.SECTOR_MATRIX.exportOwnership === 'function') {
      try {
        report.sectorOwnership = root.SECTOR_MATRIX.exportOwnership(st);
      } catch (e) {}
    }

    // Delayed outcomes
    if (root.DELAYED_OUTCOMES && typeof root.DELAYED_OUTCOMES.exportOutcomes === 'function') {
      try {
        report.delayedOutcomes = root.DELAYED_OUTCOMES.exportOutcomes(st);
      } catch (e) {}
    }

    // Attribution
    if (root.ATTRIBUTION && typeof root.ATTRIBUTION.exportAttribution === 'function') {
      try {
        report.attribution = root.ATTRIBUTION.exportAttribution(st);
      } catch (e) {}
    }

    return report;
  }

  /* ---- generate SVG string from report ---- */
  function buildSVG(st) {
    if (!ShareCard || !ShareCard.buildCardSVG) {
      // Legacy fallback: minimal SVG
      return legacySVG(st);
    }
    var report = buildReport(st);
    try {
      return ShareCard.buildCardSVG(report);
    } catch (e) {
      return legacySVG(st);
    }
  }

  /* ---- generate PNG data URL from report ---- */
  function buildPNG(st, callback) {
    if (!ShareCard || !ShareCard.svgToPng) {
      if (callback) callback(null, new Error('ShareCard renderer not available'));
      return;
    }
    var svg = buildSVG(st);
    try {
      ShareCard.svgToPng(svg, function (pngUrl, err) {
        if (callback) callback(pngUrl, err);
      });
    } catch (e) {
      if (callback) callback(null, e);
    }
  }

  /* ---- legacy fallback SVG (deterministic, no external assets) ---- */
  function legacySVG(st) {
    var pw = (root.ENGINE && root.ENGINE.computePower) ? root.ENGINE.computePower(st) : { S: 50 };
    var dark = false;
    try {
      if (typeof document !== 'undefined' && document.documentElement) {
        var t = document.documentElement.getAttribute('data-theme');
        if (t === 'dark') dark = true;
        else if (t !== 'light' && typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) dark = true;
      }
    } catch (e) {}
    var bg = dark ? '#1c1917' : '#fafaf9';
    var ink = dark ? '#e7e5e4' : '#1c1917';
    var sub = dark ? '#a8a29e' : '#57534e';
    var faint = dark ? '#78716c' : '#a8a29e';
    var accent = dark ? '#14b8a6' : '#0f766e';
    var s = '<?xml version="1.0" encoding="UTF-8"?>';
    s += '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">';
    s += '<rect width="800" height="450" fill="' + bg + '"/>';
    s += '<text x="30" y="40" font-size="20" font-weight="700" fill="' + ink + '">PoliSim-DBE Report</text>';
    s += '<text x="30" y="65" font-size="13" fill="' + sub + '">Turn ' + (st.turn || 0) + ' · Q' + (st.quarter || 1) + ' ' + (st.year || 2008) + '</text>';
    s += '<text x="30" y="100" font-size="14" fill="' + accent + '" font-weight="600">Power Score S = ' + (pw.S ? pw.S.toFixed(1) : '—') + '</text>';
    s += '<text x="30" y="130" font-size="12" fill="' + sub + '">Debt/GDP: ' + (st.debt_gdp ? st.debt_gdp.toFixed(1) : '—') + '%</text>';
    s += '<text x="30" y="150" font-size="12" fill="' + sub + '">Unemployment: ' + (st.unemployment ? st.unemployment.toFixed(1) : '—') + '%</text>';
    s += '<text x="30" y="170" font-size="12" fill="' + sub + '">Growth: ' + (st.growth ? st.growth.toFixed(2) : '—') + '%</text>';
    s += '<text x="30" y="410" font-size="10" fill="' + faint + '">Generated by PoliSim-DBE vNext · share card fallback</text>';
    s += '</svg>';
    return s;
  }

  /* ---- download helpers ---- */
  function downloadSVG(st) {
    var svg = buildSVG(st);
    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, 'polisim_report_' + (st.turn || 0) + '.svg');
  }

  function downloadPNG(st) {
    buildPNG(st, function (url, err) {
      if (err || !url) {
        // fallback to SVG download
        downloadSVG(st);
        return;
      }
      var a = document.createElement('a');
      a.href = url;
      a.download = 'polisim_report_' + (st.turn || 0) + '.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { document.body.removeChild(a); }, 500);
    });
  }

  function triggerDownload(blob, filename) {
    if (typeof window === 'undefined') return;
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }

  return {
    buildReport: buildReport,
    buildSVG: buildSVG,
    buildPNG: buildPNG,
    downloadSVG: downloadSVG,
    downloadPNG: downloadPNG,
    legacySVG: legacySVG
  };
});
