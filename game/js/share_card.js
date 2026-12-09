/* ============================================================================
   PoliSim-DBE — Share Card renderer (report-tab shareable graphic).
   Turns an exported run (report JSON + optional turn-history CSV) into a
   single self-contained SVG sized for social sharing, plus a PNG export
   helper. Zero dependencies; plain browser global + Node fallback.
   Later integration: the Report tab calls PoliSimShareCard.buildCardSVG(...)
   and offers "Download PNG" via svgToPng().
   ============================================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.PoliSimShareCard = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* ---------- palette (matches game warm-stone + teal theme) ---------- */
  var C = {
    bg: '#fafaf9', panel: '#ffffff', line: '#e7e5e4', lineDark: '#d6d3d1',
    ink: '#1c1917', sub: '#57534e', faint: '#a8a29e',
    teal: '#0f766e', tealDark: '#115e59', tealSoft: '#f0fdfa',
    amber: '#b45309', amberSoft: '#fffbeb', red: '#b91c1c', redSoft: '#fef2f2',
    violet: '#7c3aed', violetSoft: '#f5f3ff',
    gold: '#f59e0b', grid: '#f5f5f4'
  };

  /* ---------- tiny svg helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(v, dp) {
    if (v == null || isNaN(v)) return '—';
    var s = Number(v).toFixed(dp == null ? 1 : dp);
    return s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  }
  function el(tag, attrs, body) {
    var a = '';
    for (var k in attrs) if (attrs[k] != null) a += ' ' + k + '="' + attrs[k] + '"';
    return '<' + tag + a + '>' + (body || '') + '</' + tag + '>';
  }
  function txt(x, y, str, o) {
    o = o || {};
    return el('text', {
      x: x, y: y, 'font-size': o.size || 15, 'font-weight': o.w || 400,
      fill: o.fill || C.ink, 'text-anchor': o.anchor || 'start',
      'font-style': o.style || 'normal', 'letter-spacing': o.ls || 0
    }, esc(str));
  }
  function line(x1, y1, x2, y2, stroke, w, dash) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '" stroke="' + stroke + '" stroke-width="' + (w || 1) + '"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
  }
  function rect(x, y, w, h, r, fill, stroke, sw) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
      '" rx="' + (r || 0) + '" fill="' + fill + '"' +
      (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 1) + '"' : '') + '/>';
  }
  function circle(cx, cy, r, fill, stroke, sw) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '"' +
      (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 1) + '"' : '') + '/>';
  }
  function panel(x, y, w, h, title) {
    var s = rect(x, y, w, h, 14, C.panel, C.line);
    if (title) {
      s += txt(x + 20, y + 30, title, { size: 16, w: 700, fill: C.sub });
      s += line(x + 20, y + 40, x + w - 20, y + 40, C.grid, 1);
    }
    return s;
  }
  function chip(x, y, str, fill, color, size) {
    size = size || 12.5;
    var w = str.length * (size * 0.62) + 18;
    var s = rect(x, y, w, 22, 11, fill);
    s += txt(x + w / 2, y + 15, str, { size: size, w: 600, fill: color || C.ink, anchor: 'middle' });
    return { svg: s, w: w };
  }

  /* ---------- line/area chart panel ---------- */
  function lineChart(x, y, w, h, series, opts) {
    // series: [{points:[{v,label}], color, name, dash}] — single-series panels here
    opts = opts || {};
    var o = { l: 46, r: 14, t: 30, b: 26 };
    var iw = w - o.l - o.r, ih = h - o.t - o.b;
    var pts = series.points, n = pts.length;
    var vals = pts.map(function (p) { return p.v; });
    var mn = opts.min != null ? opts.min : Math.min.apply(null, vals);
    var mx = opts.max != null ? opts.max : Math.max.apply(null, vals);
    if (mn === mx) { mn -= 1; mx += 1; }
    var pad = (mx - mn) * 0.12; mn -= pad; mx += pad;
    function X(i) { return x + o.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw); }
    function Y(v) { return y + o.t + ih - ((v - mn) / (mx - mn)) * ih; }
    var s = '';
    // gridlines + y labels (4)
    for (var g = 0; g <= 4; g++) {
      var gv = mn + ((mx - mn) * g) / 4;
      var gy = Y(gv);
      s += line(x + o.l, gy, x + o.l + iw, gy, C.grid, 1);
      s += txt(x + o.l - 6, gy + 4, fmt(gv, opts.dp === 0 ? 0 : 1), { size: 10.5, fill: C.faint, anchor: 'end' });
    }
    // x labels: first/mid/last year
    var idxs = [0, Math.floor((n - 1) / 2), n - 1];
    idxs.forEach(function (i) {
      s += txt(X(i), y + o.t + ih + 18, pts[i].label, { size: 10.5, fill: C.faint, anchor: i === 0 ? 'start' : (i === n - 1 ? 'end' : 'middle') });
    });
    // area + line
    var d = '', da = '';
    pts.forEach(function (p, i) {
      d += (i ? 'L' : 'M') + fmt(X(i), 2) + ' ' + fmt(Y(p.v), 2);
      da += (i ? 'L' : 'M') + fmt(X(i), 2) + ' ' + fmt(Y(p.v), 2);
    });
    da += 'L' + fmt(X(n - 1), 2) + ' ' + fmt(y + o.t + ih, 2) + 'L' + fmt(X(0), 2) + ' ' + fmt(y + o.t + ih, 2) + 'Z';
    s += el('path', { d: da, fill: series.color, 'fill-opacity': 0.08 });
    s += el('path', { d: d, fill: 'none', stroke: series.color, 'stroke-width': 2.2, 'stroke-linejoin': 'round' });
    // start/end dots
    s += circle(X(0), Y(pts[0].v), 3, '#fff', series.color, 2);
    s += circle(X(n - 1), Y(pts[n - 1].v), 3.5, series.color);
    // start/end values
    s += txt(X(0), Y(pts[0].v) - 8, fmt(pts[0].v, opts.dp), { size: 11, w: 700, fill: series.color });
    s += txt(X(n - 1), Y(pts[n - 1].v) - 8, fmt(pts[n - 1].v, opts.dp), { size: 11, w: 700, fill: series.color, anchor: 'end' });
    // min/max annotation (skip when the extreme is an endpoint — the
    // start/end value labels already cover it and would collide)
    if (opts.flag) {
      var fi = opts.flag === 'min' ? vals.indexOf(Math.min.apply(null, vals))
        : vals.lastIndexOf(Math.max.apply(null, vals));
      if (fi > 2 && fi < n - 3) {
        var fp = pts[fi];
        s += circle(X(fi), Y(fp.v), 4, 'none', C.amber, 2);
        var lx = Math.min(Math.max(X(fi), x + o.l + 34), x + o.l + iw - 34);
        var ly = Y(fp.v) + (opts.flag === 'min' ? 20 : -12);
        s += txt(lx, ly, (opts.flag === 'min' ? 'low ' : 'peak ') + fmt(fp.v, opts.dp) + ' · ' + fp.label,
          { size: 10.5, w: 600, fill: C.amber, anchor: 'middle' });
      }
    }
    return s;
  }

  /* ---------- radar (determinants, start vs end) ---------- */
  function radar(cx, cy, r, axes, s1, s2, label1, label2) {
    var n = axes.length;
    function pt(i, frac) {
      var a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return [cx + Math.cos(a) * r * frac, cy + Math.sin(a) * r * frac];
    }
    var s = '';
    // rings
    [0.25, 0.5, 0.75, 1].forEach(function (f) {
      var d = '';
      for (var i = 0; i <= n; i++) { var p = pt(i % n, f); d += (i ? 'L' : 'M') + fmt(p[0], 1) + ' ' + fmt(p[1], 1); }
      s += el('path', { d: d + 'Z', fill: 'none', stroke: C.grid, 'stroke-width': 1 });
    });
    // spokes + labels
    for (var i = 0; i < n; i++) {
      var p = pt(i, 1);
      s += line(cx, cy, p[0], p[1], C.grid, 1);
      var lp = pt(i, 1.16);
      s += txt(lp[0], lp[1] + 4, axes[i], { size: 11.5, w: 600, fill: C.sub, anchor: 'middle' });
    }
    function poly(vals, color, fillOp) {
      var d = '';
      vals.forEach(function (v, i) { var p = pt(i, Math.max(0.02, Math.min(1, v / 100))); d += (i ? 'L' : 'M') + fmt(p[0], 1) + ' ' + fmt(p[1], 1); });
      return el('path', { d: d + 'Z', fill: color, 'fill-opacity': fillOp, stroke: color, 'stroke-width': 2 });
    }
    s += poly(s1, C.faint, 0.10);
    s += poly(s2, C.teal, 0.14);
    // legend dots (below the lowest axis label)
    s += circle(cx - r, cy + r + 42, 4, C.faint);
    s += txt(cx - r + 10, cy + r + 46, label1, { size: 12, fill: C.sub });
    s += circle(cx + 10, cy + r + 42, 4, C.teal);
    s += txt(cx + 20, cy + r + 46, label2, { size: 12, fill: C.sub });
    return s;
  }

  /* ==========================================================================
     Data intake — report JSON (required) + turn-history CSV (optional).
     ========================================================================== */
  function parseCSV(text) {
    var lines = String(text).trim().split(/\r?\n/);
    var head = lines[0].split(',');
    return lines.slice(1).filter(Boolean).map(function (ln) {
      var cells = ln.split(','), row = {};
      head.forEach(function (h, i) { row[h] = cells[i]; });
      return row;
    });
  }

  function num(v) { var n = Number(v); return isNaN(n) ? null : n; }

  /* Normalize both JSON snapshots and CSV rows to one shape. */
  function normalizeSnapshots(report, csvRows) {
    if (report && report.snapshots && report.snapshots.length) return report.snapshots;
    if (!csvRows || !csvRows.length) return [];
    return csvRows.map(function (r, i) {
      return {
        turn: i + 1, year: num(r.year), quarter: num(r.quarter),
        gdp_level: num(r.gdp_level), gdp_nominal: num(r.gdp_nominal), growth: num(r.growth),
        unemployment: num(r.unemployment), debt_gdp: num(r.debt_gdp), deficit_bn: num(r.deficit_bn),
        revenue_bn: num(r.revenue_bn), outlays_bn: num(r.outlays_bn), inflation: num(r.inflation),
        med_income: num(r.med_income), homelessness: num(r.homelessness), overdoses: num(r.overdoses),
        incarcerated: num(r.incarcerated), sentiment: num(r.sentiment), legitimacy: num(r.legitimacy),
        pc: num(r.pc), house: num(r.house), senate: num(r.senate), governors: num(r.governors),
        S: num(r.S), phase: r.phase,
        det: {
          education: num(r.education), innovation: num(r.innovation), competitiveness: num(r.competitiveness),
          military: num(r.military), trade: num(r.trade), output: num(r.output),
          fincenter: num(r.fincenter), reserve_fx: num(r.reserve_fx)
        }
      };
    });
  }

  /* ---------- decision extraction ---------- */
  var ACT_COMPASS_MAP = [
    // [regex on act name, compass actId, option resolver(itemText)]
    [/freedom dividend/i, 'ubi', function () { return 'dividend'; }],
    [/land value tax/i, 'lvt', function () { return 'enact'; }],
    [/drug policy/i, 'drug', function (t) { return /legal/i.test(t) ? 'legal' : (/decriminal/i.test(t) ? 'decriminalized' : 'prohibited'); }],
    [/church taxation/i, 'church', function (t) { return /charity/i.test(t) ? 'charity' : (/property/i.test(t) ? 'property' : 'exempt'); }],
    [/immigration/i, 'immigration', function (t) { return /open/i.test(t) ? 'open' : (/rules|reform/i.test(t) ? 'reformed' : 'restrictive'); }],
    [/infrastructure/i, 'infra', function (t) { var m = t.match(/([\d.]+)\s*%\s*GDP/i); return m ? Math.min(3, Math.round(num(m[1]) || 0)) : 1; }],
    [/welfare/i, 'welfare', function (t) { return /UBI/i.test(t) ? 'ubi' : (/cash/i.test(t) ? 'cash' : (/expand/i.test(t) ? 'expanded' : 'statusquo')); }],
    [/healthcare/i, 'healthcare', function (t) { return /universal/i.test(t) ? 'universal' : (/public/i.test(t) ? 'public' : 'statusquo'); }],
    [/education/i, 'education', function (t) { return /full/i.test(t) ? 'full' : (/year-round/i.test(t) ? 'yearround' : (/vocational/i.test(t) ? 'vocational' : 'statusquo')); }],
    [/military/i, 'military', function (t) { return /50%|cut50/i.test(t) ? 'cut50' : (/25%|cut25/i.test(t) ? 'cut25' : (/increase/i.test(t) ? 'increase' : 'hold')); }]
  ];

  function extractDecisions(report) {
    var out = { acts: [], events: report.events || [], misinfo: 0, lobby: 0, scandals: 0, stalled: 0, news: report.news || [] };
    var byName = {};
    (report.log || []).forEach(function (t) {
      (t.items || []).forEach(function (it) {
        var m = it.match(/^Act passed: (.+?) → (.+)$/);
        if (m) {
          var name = m[1], body = m[2];
          if (!byName[name]) { byName[name] = { name: name, firstTurn: t.turn, lastTurn: t.turn, body: body, count: 0 }; out.acts.push(byName[name]); }
          byName[name].lastTurn = t.turn; byName[name].body = body; byName[name].count++;
        }
        if (it.indexOf('🌀 Misinformation') === 0) out.misinfo++;
        if (it.indexOf('🤝 Lobby deal') === 0) out.lobby++;
        if (/scandal/i.test(it)) out.scandals++;
        if (/STALLED/.test(it)) out.stalled++;
      });
    });
    return out;
  }

  /* ==========================================================================
     Compass derivation — exports (v0.5) carry no compass field, so we replay
     the game's own constants: USA baseline + per-Act axis deltas for the
     final option of each enacted Act + fiscal HSP bridge. Acts with no spec
     mapping (Data Dividend, National Service, Sovereign AI) contribute 0 and
     are listed in the card's footnote. This mirrors js/compass_data.js.
     ========================================================================== */
  var COMPASS_BASELINE = { STA: 45, LFT: 38, REG: 45, OWN: 12, AUT: 30, TRD: 45, NTV: 50 };
  var COMPASS_POLES = {
    STA: ['Statism', 'Minarchism'], LFT: ['Economic Left', 'Economic Right'],
    REG: ['Regulation', 'Deregulation'], OWN: ['Nationalization', 'Privatization'],
    HSP: ['High Spending', 'Frugality'], AUT: ['Authoritarian', 'Libertarian'],
    TRD: ['Traditionalist', 'Progressive'], NTV: ['Nativist', 'Cosmopolitan']
  };
  var COMPASS_DELTAS = {
    ubi: { dividend: { STA: 1, LFT: 8, REG: -2, AUT: -1 } },
    lvt: { enact: { LFT: 2, REG: 1 } },
    drug: { legal: { STA: -1, REG: -6, AUT: -8, TRD: -3 }, decriminalized: { STA: -1, REG: -8, AUT: -8, TRD: -3 } },
    church: { charity: { STA: 1, REG: 1, TRD: -2 }, property: { REG: 1, TRD: -1 } },
    immigration: { open: { REG: -1, AUT: -1, NTV: -8 }, reformed: { LFT: 1, REG: 2, NTV: -3 } },
    infra: { slider: true, perUnit: { STA: 1.0 }, max: 3 },
    welfare: { expanded: { STA: 1, LFT: 4 }, cash: { STA: 2, LFT: 6, AUT: -1 }, ubi: { STA: 1, LFT: 8, REG: -2, AUT: -1 } },
    healthcare: { public: { STA: 1, LFT: 3, OWN: 1 }, universal: { STA: 2, LFT: 7, OWN: 3 } },
    education: { vocational: { LFT: 1 }, yearround: { LFT: 1, TRD: -1 }, full: { STA: 1, LFT: 2, TRD: -2 } },
    military: { increase: { STA: 1, AUT: 1, NTV: 1 }, cut25: { STA: -1, NTV: -1 }, cut50: { STA: -2, AUT: -1, NTV: -1 } }
  };

  function computeCompass(report, dec, finalSnap) {
    var axes = {};
    Object.keys(COMPASS_BASELINE).forEach(function (k) { axes[k] = COMPASS_BASELINE[k]; });
    var mapped = [], unmapped = [];
    dec.acts.forEach(function (a) {
      for (var i = 0; i < ACT_COMPASS_MAP.length; i++) {
        var m = ACT_COMPASS_MAP[i];
        if (m[0].test(a.name)) {
          var opt = m[2](a.body), d = COMPASS_DELTAS[m[1]];
          if (d.slider) {
            var v = Math.min(d.max, num(opt) || 0);
            Object.keys(d.perUnit).forEach(function (k) { axes[k] += d.perUnit[k] * v; });
            mapped.push(a.name);
          } else if (d[opt]) {
            Object.keys(d[opt]).forEach(function (k) { axes[k] += d[opt][k]; });
            mapped.push(a.name);
          }
          return;
        }
      }
      unmapped.push(a.name);
    });
    // fiscal HSP bridge: federal outlays share + S&L offset → 0..100
    if (finalSnap && finalSnap.outlays_bn && finalSnap.gdp_nominal) {
      var share = (finalSnap.outlays_bn / finalSnap.gdp_nominal) * 100 + 14.5;
      axes.HSP = Math.max(0, Math.min(100, ((share - 5) / 60) * 100));
    } else axes.HSP = 50;
    Object.keys(axes).forEach(function (k) { axes[k] = Math.round(axes[k] * 10) / 10; });
    // classification gates (mirror compass_data.js order)
    var labels = {};
    labels.structure = 'Federal Nation-State' + (finalSnap && finalSnap.legitimacy <= 20 ? ' (in crisis)' : '');
    (function () {
      var A = axes.AUT;
      labels.governing = A >= 65 ? 'Authoritarian State' : A >= 55 ? 'Illiberal Democracy' : A < 25 ? 'Liberal Democracy' : 'Constitutional Democracy';
    })();
    (function () {
      var a = axes;
      if (a.OWN >= 75) { labels.economic = a.STA >= 70 ? 'Command Economy' : 'Socialised Economy'; return; }
      if (a.OWN >= 55) { labels.economic = 'State Capitalism'; return; }
      if (a.OWN <= 20 && a.HSP <= 35 && a.REG <= 35) { labels.economic = 'Laissez-Faire Capitalism'; return; }
      if (a.LFT >= 62 && a.HSP >= 70 && a.OWN <= 35) { labels.economic = 'Social Democracy'; return; }
      if (a.OWN >= 35) { labels.economic = 'Mixed Economy'; return; }
      labels.economic = 'Market Economy';
    })();
    (function () {
      var a = axes;
      labels.social = a.TRD >= 55 ? 'Traditionalism' : a.NTV >= 55 ? 'Nativism' : (a.NTV <= 30 && a.TRD <= 35) ? 'Cosmopolitan Modernism' : 'Pluralism';
    })();
    return { axes: axes, labels: labels, mapped: mapped, unmapped: unmapped };
  }

  /* ==========================================================================
     Card layout
     ========================================================================== */
  var W = 1240, MX = 44, CW = W - MX * 2; // 1152 content width

  function qLabel(s) { return 'Q' + s.quarter + ' \u2019' + String(s.year).slice(2); }

  function scenarioOf(first) {
    if (!first) return { id: 'gfc2008', label: 'GFC 2008' };
    if (first.year <= 2008) return { id: 'gfc2008', label: 'Global Financial Crisis' };
    if (first.year <= 2016) return { id: 'realign2016', label: 'Realignment 2016' };
    return { id: 'dbe2030', label: 'DBE 2030' };
  }

  /* ----- header ----- */
  function header(y, meta, opts) {
    var s = rect(0, 0, W, 10, 0, C.teal);
    s += rect(0, 10, W, 118, 0, C.panel);
    s += line(0, 128, W, 128, C.line, 1);
    s += txt(MX, 56, 'POLISIM-DBE', { size: 34, w: 800, fill: C.ink, ls: 1 });
    s += txt(MX, 82, 'Presidential Run \u00B7 Results Card', { size: 15, fill: C.sub });
    s += txt(MX, 106, 'Every quarter simulated \u00B7 no winning, only governing', { size: 12.5, fill: C.faint, style: 'italic' });
    // right block (right-aligned chips, computed widths first)
    var cx = W - MX;
    var c1 = chip(0, 0, meta.scenario.label, C.tealSoft, C.tealDark, 13);
    var c2 = chip(0, 0, meta.span, C.amberSoft, C.amber, 13);
    var gapPx = 10, totalW = c1.w + gapPx + c2.w;
    s += rect(cx - totalW, 36, c1.w, 22, 11, C.tealSoft);
    s += txt(cx - totalW + c1.w / 2, 36 + 15, meta.scenario.label, { size: 13, w: 600, fill: C.tealDark, anchor: 'middle' });
    s += rect(cx - totalW + c1.w + gapPx, 36, c2.w, 22, 11, C.amberSoft);
    s += txt(cx - totalW + c1.w + gapPx + c2.w / 2, 36 + 15, meta.span, { size: 13, w: 600, fill: C.amber, anchor: 'middle' });
    s += txt(cx, 92, meta.outcome, { size: 16, w: 700, fill: C.ink, anchor: 'end' });
    if (opts && opts.playerName) s += txt(cx, 112, 'Player: ' + opts.playerName, { size: 12.5, fill: C.sub, anchor: 'end' });
    return { svg: s, h: 128 };
  }

  /* ----- record strip ----- */
  function record(y, snaps, report) {
    var first = snaps[0], last = snaps[snaps.length - 1];
    var el_n = (report.elections || []).length;
    var el_w = (report.elections || []).filter(function (e) { return e.won; }).length;
    var el_avg = el_n ? (report.elections.reduce(function (a, e) { return a + e.pct; }, 0) / el_n) : null;
    var blocks = [
      { k: 'ELECTIONS', v: el_w + '/' + el_n + ' won', d: el_avg != null ? 'avg ' + fmt(el_avg, 1) + '% of vote' : null, tone: el_w === el_n ? C.teal : C.amber },
      { k: 'CAPITOL', v: last.house + ' \u00B7 ' + last.senate + ' \u00B7 ' + last.governors, d: 'House \u00B7 Senate \u00B7 Governors', tone: C.ink },
      { k: 'BIG-CYCLE SCORE', v: fmt(last.S, 1), d: 'phase: ' + (last.phase || '\u2014'), tone: C.ink },
      { k: 'GROWTH', v: fmt(first.growth, 1) + '% \u2192 ' + fmt(last.growth, 1) + '%', d: 'annualized, final quarter', tone: last.growth >= first.growth ? C.teal : C.red },
      { k: 'DEBT / GDP', v: fmt(first.debt_gdp, 1) + '% \u2192 ' + fmt(last.debt_gdp, 1) + '%', d: 'federal debt burden', tone: last.debt_gdp > first.debt_gdp + 10 ? C.amber : C.ink }
    ];
    var h = 108, gap = 14, bw = (CW - gap * (blocks.length - 1)) / blocks.length;
    var s = '';
    blocks.forEach(function (b, i) {
      var x = MX + i * (bw + gap);
      s += rect(x, y, bw, h, 12, C.panel, C.line);
      s += rect(x, y, 4, h, 2, b.tone === C.ink ? C.lineDark : b.tone);
      s += txt(x + 20, y + 26, b.k, { size: 11, w: 700, fill: C.faint, ls: 0.5 });
      s += txt(x + 20, y + 58, b.v, { size: 21, w: 800, fill: b.tone === C.ink ? C.ink : b.tone });
      if (b.d) s += txt(x + 20, y + 82, b.d, { size: 11.5, fill: C.faint });
    });
    return { svg: s, h: h };
  }

  /* ----- decision timeline ----- */
  function timeline(y, snaps, dec) {
    var h = 164;
    var s = rect(MX, y, CW, h, 14, C.panel, C.line);
    var titleY = y + 30;
    s += txt(MX + 20, titleY, 'DECISION TIMELINE', { size: 13, w: 700, fill: C.faint, ls: 1 });
    var tx0 = MX + 30, tx1 = W - MX - 30, laneA = y + 66, laneB = y + 108, midY = y + 88;
    var maxTurn = snaps[snaps.length - 1].turn;
    function X(turn) { return tx0 + ((turn - 1) / Math.max(1, maxTurn - 1)) * (tx1 - tx0); }
    s += line(tx0, midY, tx1, midY, C.lineDark, 1.5);
    // year ticks
    var lastYear = -1;
    snaps.forEach(function (sn) {
      if (sn.quarter === 1 && sn.year !== lastYear) {
        lastYear = sn.year;
        s += line(X(sn.turn), midY - 4, X(sn.turn), midY + 4, C.faint, 1);
        if (sn.year % 2 === 0) s += txt(X(sn.turn), midY + 42, String(sn.year), { size: 10, fill: C.faint, anchor: 'middle' });
      }
    });
    // acts (teal, top lane; stack lanes when same turn)
    var perTurn = {};
    dec.acts.forEach(function (a) {
      var lane = (perTurn[a.firstTurn] = (perTurn[a.firstTurn] || 0) + 1) - 1;
      var yy = laneA - (lane % 3) * 10;
      s += line(X(a.firstTurn), yy + 5, X(a.firstTurn), midY, C.teal, 1);
      s += circle(X(a.firstTurn), yy, 4.5, C.teal);
    });
    // events (amber diamonds, bottom lane)
    dec.events.forEach(function (e) {
      var x = X(e.turn);
      s += '<rect x="' + (x - 3.5) + '" y="' + (laneB - 3.5) + '" width="7" height="7" transform="rotate(45 ' + x + ' ' + laneB + ')" fill="' + C.amber + '"/>';
    });
    // dark tactics dots on midline
    (function () {
      var seen = {};
      (dec._darkTurns || []).forEach(function (t) {
        var k = t.kind + ':' + t.turn, n = (seen[k] = (seen[k] || 0) + 1) - 1;
        s += circle(X(t.turn) + n * 5 - 5, midY, 2.5, t.kind === 'mis' ? C.violet : C.red);
      });
    })();
    // callouts (short text; clamp center so labels never leave the panel)
    (dec._callouts || []).forEach(function (c) {
      var x = X(c.turn);
      var above = c.above !== false;
      var ly = above ? y + 48 : y + 148;
      var half = c.text.length * 2.7;
      var lx = Math.min(Math.max(x, tx0 + half), tx1 - half);
      s += line(x, above ? laneA - 8 : midY + 4, x, ly + (above ? 6 : -8), C.faint, 1, '2,2');
      s += rect(lx - half - 6, ly - 11, half * 2 + 12, 16, 8, C.panel, C.line);
      s += txt(lx, ly + 1, c.text, { size: 10.5, w: 600, fill: C.sub, anchor: 'middle' });
    });
    // legend (top right, inside panel)
    var items = [];
    function legEntry(mk, label) { return { mk: mk, label: label }; }
    items.push(legEntry(function (x, yy) { return circle(x, yy, 4, C.teal); }, 'Act enacted'));
    items.push(legEntry(function (x, yy) { return '<rect x="' + (x - 3.5) + '" y="' + (yy - 3.5) + '" width="7" height="7" transform="rotate(45 ' + x + ' ' + yy + ')" fill="' + C.amber + '"/>'; }, 'Event response'));
    items.push(legEntry(function (x, yy) { return circle(x, yy, 2.5, C.violet); }, 'Misinformation'));
    items.push(legEntry(function (x, yy) { return circle(x, yy, 2.5, C.red); }, 'Lobby deal'));
    var lx = tx1 + 16;
    for (var i = items.length - 1; i >= 0; i--) {
      var label = items[i].label, wpx = label.length * 6 + 16;
      lx -= wpx;
      s += items[i].mk(lx, titleY - 4) + txt(lx + 11, titleY, label, { size: 10.5, fill: C.sub });
    }
    return { svg: s, h: h };
  }

  /* ----- decisions annotation lists ----- */
  function decisions(y, dec) {
    var colGap = 24, colW = (CW - colGap * 2) / 3;
    var actsH = Math.max(190, Math.ceil(dec.acts.length / 2) * 26 + 64);
    var evH = Math.max(190, Math.ceil(dec.events.length / 2) * 24 + 64);
    var h = Math.max(actsH, evH, 190);
    var s = '';
    // col 1: acts
    s += rect(MX, y, colW, h, 14, C.panel, C.line);
    s += txt(MX + 18, y + 30, 'ACTS ENACTED (' + dec.acts.length + ')', { size: 12, w: 700, fill: C.faint, ls: 0.8 });
    var ax = MX + 18, ay = y + 52, perCol = Math.ceil(dec.acts.length / 2);
    dec.acts.forEach(function (a, i) {
      var cxx = ax + (i >= perCol ? colW / 2 - 6 : 0);
      var cyy = ay + (i % perCol) * 26;
      var short = a.name.length > 24 ? a.name.slice(0, 23) + '\u2026' : a.name;
      s += circle(cxx + 3, cyy - 4, 3, C.teal);
      s += txt(cxx + 12, cyy, short, { size: 11.5, fill: C.ink });
      s += txt(cxx + 12, cyy + 12, 'Q' + a.firstTurn + (a.count > 1 ? ' \u00B7 upgraded \u00D7' + a.count : ''), { size: 9.5, fill: C.faint });
    });
    // col 2: events
    var ex = MX + colW + colGap;
    s += rect(ex, y, colW, h, 14, C.panel, C.line);
    s += txt(ex + 18, y + 30, 'EVENT RESPONSES (' + dec.events.length + ')', { size: 12, w: 700, fill: C.faint, ls: 0.8 });
    var evPerCol = Math.ceil(dec.events.length / 2);
    dec.events.forEach(function (e, i) {
      var cxx = ex + 18 + (i >= evPerCol ? colW / 2 - 4 : 0);
      var cyy = y + 52 + (i % evPerCol) * 24;
      var short = e.label.length > 26 ? e.label.slice(0, 25) + '\u2026' : e.label;
      s += txt(cxx, cyy, short, { size: 10.5, fill: C.ink });
      s += txt(cxx, cyy + 11, 't' + e.turn + ' \u00B7 sent ' + fmt(e.sentiment, 0) + ' \u00B7 leg ' + fmt(e.legitimacy, 1), { size: 9, fill: C.faint });
    });
    // col 3: dark ledger + stalls
    var dx = MX + (colW + colGap) * 2;
    s += rect(dx, y, colW, h, 14, C.panel, C.line);
    s += txt(dx + 18, y + 30, 'DARK LEDGER', { size: 12, w: 700, fill: C.faint, ls: 0.8 });
    var rows = [
      [C.violet, 'Misinformation campaigns', String(dec.misinfo)],
      [C.red, 'Lobby deals accepted', String(dec.lobby)],
      [C.amber, 'Scandals surfacing', String(dec.scandals)],
      [C.sub, 'Acts stalled (upkeep missed)', String(dec.stalled)]
    ];
    rows.forEach(function (r, i) {
      var ry = y + 62 + i * 34;
      s += circle(dx + 22, ry - 4, 4, r[0]);
      s += txt(dx + 34, ry, r[1], { size: 11.5, fill: C.sub });
      s += txt(dx + colW - 20, ry, r[2], { size: 16, w: 800, fill: C.ink, anchor: 'end' });
    });
    var note = 'Exposure compounds: each campaign is cheaper to repeat\u2026 until it isn\u2019t.';
    s += txt(dx + 18, y + h - 20, note, { size: 10, fill: C.faint, style: 'italic' });
    return { svg: s, h: h };
  }

  /* ----- metrics chart grid ----- */
  function metrics(y, snaps) {
    var defs = [
      { key: 'growth', title: 'GDP GROWTH', unit: '%', dp: 1, flag: 'min' },
      { key: 'unemployment', title: 'UNEMPLOYMENT', unit: '%', dp: 1, flag: 'min' },
      { key: 'debt_gdp', title: 'DEBT / GDP', unit: '%', dp: 1, flag: 'max' },
      { key: 'deficit_bn', title: 'FEDERAL DEFICIT', unit: '$bn', dp: 0, flag: 'max' },
      { key: 'sentiment', title: 'PUBLIC SENTIMENT', unit: '/100', dp: 1, flag: null },
      { key: 'legitimacy', title: 'LEGITIMACY', unit: '/100', dp: 1, flag: 'min' }
    ];
    var gap = 24, pw = (CW - gap * 2) / 3, ph = 196, rows = 2;
    var s = txt(MX, y + 6, 'NATIONAL ACCOUNTS & POLITICAL CAPITAL', { size: 13, w: 700, fill: C.faint, ls: 1 });
    var top = y + 18;
    defs.forEach(function (d, i) {
      var cx = MX + (i % 3) * (pw + gap), cy2 = top + Math.floor(i / 3) * (ph + 18);
      s += panel(cx, cy2, pw, ph);
      s += txt(cx + 20, cy2 + 22, d.title, { size: 12, w: 700, fill: C.sub, ls: 0.6 });
      var pts = snaps.map(function (sn) { return { v: sn[d.key], label: qLabel(sn) }; });
      var color = d.key === 'legitimacy' ? C.amber : d.key === 'sentiment' ? C.gold : C.teal;
      if (d.key === 'deficit_bn' || d.key === 'debt_gdp') color = C.red;
      s += lineChart(cx, cy2, pw, ph, { points: pts, color: color }, { dp: d.dp, flag: d.flag });
    });
    return { svg: s, h: 18 + rows * ph + (rows - 1) * 18 + 20 };
  }

  /* ----- determinants: radar + deltas ----- */
  var DET_LABELS = {
    education: 'Education', innovation: 'Innovation', competitiveness: 'Competitiveness',
    military: 'Military', trade: 'Trade', output: 'Industrial output',
    fincenter: 'Financial center', reserve_fx: 'Reserve currency'
  };

  function determinants(y, snaps) {
    var h = 520;
    var s = txt(MX, y + 6, 'BIG-CYCLE DETERMINANTS', { size: 13, w: 700, fill: C.faint, ls: 1 });
    s += panel(MX, y + 18, CW, h);
    var first = snaps[0].det, last = snaps[snaps.length - 1].det;
    var keys = Object.keys(DET_LABELS);
    var radarW = 520, radarCx = MX + 60 + radarW / 2 - 20, radarCy = y + 18 + h / 2 + 8, radarR = 168;
    s += radar(radarCx, radarCy, radarR, keys.map(function (k) { return DET_LABELS[k]; }),
      keys.map(function (k) { return first[k]; }), keys.map(function (k) { return last[k]; }),
      'Start (' + qLabel(snaps[0]) + ')', 'Final (' + qLabel(snaps[snaps.length - 1]) + ')');
    // delta bars on right
    var bx = MX + radarW + 70, bw = CW - radarW - 70 - 40;
    s += txt(bx, y + 52, 'Start \u2192 final', { size: 11, w: 700, fill: C.faint });
    keys.forEach(function (k, i) {
      var ry = y + 74 + i * 52;
      var a = first[k], b = last[k], d = Math.round((b - a) * 10) / 10;
      s += txt(bx, ry, DET_LABELS[k], { size: 12.5, w: 600, fill: C.ink });
      // track
      var tx = bx, tw = bw - 150, ty = ry + 10;
      s += rect(tx, ty, tw, 10, 5, C.grid);
      s += rect(tx + (Math.min(a, b) / 100) * tw, ty, (Math.abs(d) / 100) * tw, 10, 5, d >= 0 ? C.teal : C.red, null);
      s += circle(tx + (a / 100) * tw, ty + 5, 3.5, '#fff', C.faint, 2);
      s += circle(tx + (b / 100) * tw, ty + 5, 4, d >= 0 ? C.teal : C.red);
      s += txt(tx + tw + 12, ty + 10, fmt(a, 0) + ' \u2192 ' + fmt(b, 0), { size: 12, fill: C.sub });
      s += txt(tx + tw + 110, ty + 10, (d >= 0 ? '+' : '') + fmt(d, 1), { size: 13, w: 800, fill: d >= 0 ? C.tealDark : C.red });
    });
    return { svg: s, h: 18 + h + 20 };
  }

  /* ----- compass ----- */
  function compass(y, comp, snaps) {
    var h = 400;
    var s = txt(MX, y + 6, 'FINAL POLITICAL COMPASS', { size: 13, w: 700, fill: C.faint, ls: 1 });
    s += panel(MX, y + 18, CW, h);
    // left: classification
    var lx = MX + 30, lw = 400;
    s += txt(lx, y + 58, 'CLASSIFICATION', { size: 11, w: 700, fill: C.faint, ls: 0.8 });
    var rows = [
      ['Structure', comp.labels.structure],
      ['Governing', comp.labels.governing],
      ['Economic', comp.labels.economic],
      ['Social', comp.labels.social]
    ];
    rows.forEach(function (r, i) {
      var ry = y + 84 + i * 74;
      s += txt(lx, ry, r[0].toUpperCase(), { size: 10.5, w: 700, fill: C.faint, ls: 0.8 });
      var tone = i === 1 ? C.teal : i === 2 ? C.amber : C.ink;
      s += rect(lx, ry + 10, lw, 44, 10, i % 2 ? C.amberSoft : C.tealSoft);
      s += txt(lx + 16, ry + 38, r[1], { size: 17, w: 700, fill: tone === C.ink ? C.ink : tone });
    });
    // right: axis bars
    var ax = lx + lw + 60, aw = W - MX - 30 - ax;
    s += txt(ax, y + 58, 'AXIS POSITIONS (0\u2013100)', { size: 11, w: 700, fill: C.faint, ls: 0.8 });
    var axes = ['STA', 'LFT', 'REG', 'OWN', 'HSP', 'AUT', 'TRD', 'NTV'];
    axes.forEach(function (k, i) {
      var ry = y + 84 + i * 37;
      var v = comp.axes[k];
      s += txt(ax, ry, k, { size: 11.5, w: 800, fill: C.sub });
      var tx = ax + 40, tw = aw - 40 - 12;
      s += rect(tx, ry - 9, tw, 12, 6, C.grid);
      // midpoint marker
      s += line(tx + tw / 2, ry - 10, tx + tw / 2, ry + 4, C.lineDark, 1, '2,2');
      var vx = tx + (v / 100) * tw;
      s += '<path d="M' + fmt(vx, 1) + ' ' + (ry - 14) + ' l5 5 l-5 5 l-5 -5 Z" fill="' + C.teal + '"/>';
      s += txt(tx + tw + 2, ry + 2, fmt(v, 0), { size: 11.5, w: 700, fill: C.ink });
      // poles
      s += txt(tx, ry + 22, COMPASS_POLES[k][0], { size: 9.5, fill: C.faint });
      s += txt(tx + tw, ry + 22, COMPASS_POLES[k][1], { size: 9.5, fill: C.faint, anchor: 'end' });
    });
    return { svg: s, h: 18 + h + 20 };
  }

  /* ----- footer ----- */
  function footer(y, meta, comp, opts) {
    var h = 74;
    var s = rect(0, y, W, h, 0, C.teal);
    s += txt(MX, y + 32, 'Generated from a PoliSim-DBE export \u00B7 Play your own run \u2014 every decision simulated, every consequence counted.', { size: 13, w: 600, fill: '#99f6e4' });
    var right = (meta.game || 'PoliSim-DBE') + ' \u00B7 ' + (meta.generatedOn || '');
    s += txt(MX, y + 54, right, { size: 11, fill: '#5eead4' });
    s += txt(W - MX, y + 32, 'poli-eco-sim.kimi.page', { size: 13, w: 700, fill: '#fff', anchor: 'end' });
    var note = 'Compass derived from enacted Acts (export format carries no compass field).';
    if (comp && comp.unmapped.length) note += ' No spec mapping: ' + comp.unmapped.join(', ') + '.';
    s += txt(W - MX, y + 54, note, { size: 9.5, fill: '#99f6e4', anchor: 'end' });
    return { svg: s, h: h };
  }

  /* ==========================================================================
     Assembly
     ========================================================================== */
  function buildCardSVG(report, csvText, opts) {
    opts = opts || {};
    var snaps = normalizeSnapshots(report, csvText ? parseCSV(csvText) : null);
    if (!snaps.length) throw new Error('No snapshot data: pass a report JSON with snapshots, or a turn-history CSV.');
    var dec = extractDecisions(report || {});
    // dark-tactic turn list for timeline dots
    dec._darkTurns = [];
    ((report || {}).log || []).forEach(function (t) {
      (t.items || []).forEach(function (it) {
        if (it.indexOf('🌀 Misinformation') === 0) dec._darkTurns.push({ turn: t.turn, kind: 'mis' });
        if (it.indexOf('🤝 Lobby deal') === 0) dec._darkTurns.push({ turn: t.turn, kind: 'lob' });
      });
    });
    // callouts: first big act bundle + two notable late decisions
    dec._callouts = [];
    if (dec.acts.length) dec._callouts.push({ turn: dec.acts[0].firstTurn, text: 'T1: ' + dec.acts.slice(0, 4).map(function (a) { return a.name.replace(/ Act$/, '').replace('Freedom Dividend', 'UBI').replace('Land Value Tax', 'LVT').replace('Drug Policy', 'Drugs').replace('Church Taxation', 'Church tax'); }).join(' \u00B7 '), above: true });
    var hc = dec.acts.filter(function (a) { return /healthcare/i.test(a.name); })[0];
    var mc = dec.acts.filter(function (a) { return /military/i.test(a.name); })[0];
    if (hc) dec._callouts.push({ turn: hc.lastTurn, text: hc.name.replace(/ Act$/, '') + ' \u2014 ' + hc.body.split('(')[0].trim(), above: false });
    else if (mc) dec._callouts.push({ turn: mc.lastTurn, text: mc.name.replace(/ Act$/, '') + ' \u2014 ' + mc.body.split('(')[0].trim(), above: false });

    var comp = computeCompass(report, dec, snaps[snaps.length - 1]);
    var first = snaps[0], last = snaps[snaps.length - 1];
    var sc = scenarioOf(first);
    var meta = {
      game: (report && report.game) || 'PoliSim-DBE',
      scenario: sc,
      span: qLabel(first) + ' \u2192 ' + qLabel(last) + ' \u00B7 ' + snaps.length + ' quarters',
      outcome: (((report.elections || []).filter(function (e) { return e.won; }).length) || 0) + ' elections won \u00B7 left office at ' + qLabel(last),
      generatedOn: opts.generatedOn || new Date().toISOString().slice(0, 10)
    };

    var y = 0, parts = [];
    function add(section) { parts.push(section.svg); y += section.h + 22; }
    add(header(0, meta, opts));
    add(record(y, snaps, report || {}));
    add(timeline(y, snaps, dec));
    add(decisions(y, dec));
    add(metrics(y, snaps));
    add(determinants(y, snaps));
    add(compass(y, comp, snaps));
    add(footer(y, meta, comp, opts));
    var height = y;

    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + height +
      '" viewBox="0 0 ' + W + ' ' + height + '" font-family="ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial, sans-serif">' +
      rect(0, 0, W, height, 0, C.bg) + parts.join('') + '</svg>';
    return { svg: svg, width: W, height: height, meta: meta, compass: comp };
  }

  /* ==========================================================================
     PNG export (browser only)
     ========================================================================== */
  function svgToPng(buildResult, scale, cb) {
    scale = scale || 2;
    var img = new Image();
    var url = URL.createObjectURL(new Blob([buildResult.svg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = function () {
      var cv = document.createElement('canvas');
      cv.width = buildResult.width * scale;
      cv.height = buildResult.height * scale;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cb(cv.toDataURL('image/png'));
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
    img.src = url;
  }

  return {
    buildCardSVG: buildCardSVG,
    svgToPng: svgToPng,
    parseCSV: parseCSV,
    _internals: { computeCompass: computeCompass, extractDecisions: extractDecisions, normalizeSnapshots: normalizeSnapshots }
  };
});
