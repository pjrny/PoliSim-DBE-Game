/* ============================================================================
   PoliSim-DBE vNext — External Attribution / Explanation Decomposition (E17 cadence-correct)
   Domestic + external + cyclical + residual contributions for selected metrics.
   Confidence labels, model-attribution wording.
   Zero-build UMD module.

   Clock-aware: external contributions prefer st._lastExternalFx per turn.
   Legacy hardcoded fallback ONLY when no clock.
   Cyclical estimates scale by dt where appropriate.
   Records include periodStart/periodEnd.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.ATTRIBUTION = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ---- time helpers (clock-aware, legacy fallback) ---- */
  function dtFrom(st) {
    return (st.currentPeriod && st.currentPeriod.dtYears) || (st.clock && st.clock.dtYears) || 0.25;
  }
  function hasClock(st) {
    return !!(st.clock && st.clock.scenarioEpoch);
  }
  function periodLabel(st) {
    if (st.clock && st.clock.periodStart) return st.clock.periodStart.slice(0, 10);
    return 'T' + st.turn;
  }

  /* ---- contribution record shape ----
     {
       metric: string,
       period: { turn, year, quarter, periodStart, periodEnd },
       totalChange: number,        // observed Δ in the metric this turn
       domestic: number,           // policy / budget / Act effects
       external: number,           // global shocks, trade, commodity prices
       cyclical: number,           // business-cycle mean reversion, gap closure
       residual: number,           // calibration residual (must be visible)
       confidence: 'high'|'medium'|'low'|'modeled',
       note: string                // model-attribution wording
     }
   */

  var EXTERNAL_SHOCKS = {
    // scenario-id → turn → { metric, effect, name }
    // NOTE: these are LEGACY turn-indexed shocks used ONLY when no clock exists.
    gfc2008: {
      3:  { metric: 'growth', effect: -2.5, name: 'Lehman bankruptcy shock' },
      4:  { metric: 'growth', effect: -1.8, name: 'Global credit freeze' },
      10: { metric: 'growth', effect: -0.5, name: 'Eurozone contagion' },
      13: { metric: 'growth', effect: -0.4, name: 'Fukushima supply chain' }
    },
    realign2016: {
      2:  { metric: 'sentiment', effect: -1.5, name: 'Travel-ban global reaction' },
      10: { metric: 'trade', effect: -0.8, name: 'Tariff retaliation begins' },
      16: { metric: 'growth', effect: -1.2, name: 'COVID-19 pandemic shock' }
    }
  };

  /* ---- decompose a metric change into signed contributions ---- */
  function decompose(st, metric, totalChange) {
    var sc = st.scenario || 'gfc2008';
    var external = 0;

    // Clock-aware: prefer st._lastExternalFx per turn; do NOT fire legacy turn-indexed shocks when clock exists
    if (hasClock(st) && st._lastExternalFx) {
      var le = st._lastExternalFx;
      if (metric === 'growth') external = le.growth || 0;
      else if (metric === 'unemployment') external = le.unemployment || 0;
      else if (metric === 'inflation') external = le.inflation || 0;
      else if (metric === 'sentiment') external = le.sentiment || 0;
      else if (metric === 'trade') external = le.trade || 0;
    } else {
      // Legacy fallback: turn-indexed hardcoded shocks
      var shocks = EXTERNAL_SHOCKS[sc] || {};
      var shock = shocks[st.turn];
      if (shock && shock.metric === metric) external = shock.effect;
    }

    var dt = dtFrom(st);
    var dtScale = dt / 0.25; // scale factor relative to quarter

    // cyclical = mean-reversion / gap-closure component
    var cyclical = 0;
    if (metric === 'unemployment' && st._prevUnemployment !== undefined) {
      var natural = 5.5;
      // quarterly coefficient was -0.1; scale by dt
      cyclical = -0.1 * dtScale * (st._prevUnemployment - natural); // reversion toward natural
    }
    if (metric === 'inflation' && st._prevInflation !== undefined) {
      var target = 2.0;
      cyclical = 0.25 * dtScale * (target - st._prevInflation);
    }
    if (metric === 'growth') {
      var pot = 2.0;
      if (st._prevGrowth !== undefined) cyclical = 0.05 * dtScale * (pot - st._prevGrowth);
    }

    // domestic = policy-driven (from aggregateEffects)
    var domestic = 0;
    if (st._lastFx) {
      var fx = st._lastFx;
      if (metric === 'growth') domestic = (fx.demand || 0) - (0.08 * (fx.tariff || 0));
      if (metric === 'unemployment') domestic = -0.4 * ((fx.demand || 0) - (0.08 * (fx.tariff || 0))) / 4;
      if (metric === 'debt_gdp') domestic = (fx.outlay || 0) - (fx.revAdd || 0);
      if (metric === 'homelessness') domestic = (fx.homelessPct || 0);
      if (metric === 'overdoses') domestic = (fx.odPct || 0);
      if (metric === 'incarcerated') domestic = (fx.incarcPct || 0);
      if (metric === 'sentiment') domestic = (fx.sentAdd || 0) + (fx.legitAdd || 0) * 0.5;
    }

    // residual = whatever is left unexplained (must be visible, never hidden)
    var residual = totalChange - domestic - external - cyclical;

    var confidence = 'modeled';
    if (Math.abs(residual) < 0.1) confidence = 'high';
    else if (Math.abs(residual) < 0.5) confidence = 'medium';
    else if (Math.abs(residual) < 1.5) confidence = 'low';

    var note = 'The model attributes this ' + metric + ' change to ' +
      'domestic policy (' + round(domestic, 2) + '), ' +
      'external conditions (' + round(external, 2) + '), ' +
      'cyclical forces (' + round(cyclical, 2) + '), ' +
      'and a residual of ' + round(residual, 2) + '. ' +
      'Confidence: ' + confidence + '. ' +
      'These are modeled decompositions, not empirical proofs.';

    var period = { turn: st.turn, year: st.year, quarter: st.quarter };
    if (st.clock) {
      period.periodStart = st.clock.periodStart || '';
      period.periodEnd = st.clock.periodEnd || '';
    }

    return {
      metric: metric,
      period: period,
      totalChange: round(totalChange, 3),
      domestic: round(domestic, 3),
      external: round(external, 3),
      cyclical: round(cyclical, 3),
      residual: round(residual, 3),
      confidence: confidence,
      note: note
    };
  }

  /* ---- compute decompositions for all tracked metrics in one turn ---- */
  function decomposeTurn(st) {
    var metrics = ['growth', 'unemployment', 'debt_gdp', 'inflation',
                   'homelessness', 'overdoses', 'incarcerated', 'sentiment'];
    var out = {};
    metrics.forEach(function (m) {
      var prev = st._prevSnapshot;
      var total = 0;
      if (m === 'growth') total = st.growth - (prev ? prev.growth : st.growth);
      else if (m === 'unemployment') total = st.unemployment - (prev ? prev.unemployment : st.unemployment);
      else if (m === 'debt_gdp') total = st.debt_gdp - (prev ? prev.debt_gdp : st.debt_gdp);
      else if (m === 'inflation') total = st.inflation - (prev ? prev.inflation : st.inflation);
      else if (m === 'homelessness') {
        var prevH = prev ? prev.homelessness : st.homelessness;
        total = (st.homelessness - prevH) / Math.max(1, prevH) * 100;
      }
      else if (m === 'overdoses') {
        var prevO = prev ? prev.overdoses : st.overdoses;
        total = (st.overdoses - prevO) / Math.max(1, prevO) * 100;
      }
      else if (m === 'incarcerated') {
        var prevI = prev ? prev.incarcerated : st.incarcerated;
        total = (st.incarcerated - prevI) / Math.max(1, prevI) * 100;
      }
      else if (m === 'sentiment') total = st.sentiment - (prev ? prev.sentiment : st.sentiment);

      out[m] = decompose(st, m, total);
    });
    return out;
  }

  /* ---- snapshot helper for next-turn comparison ---- */
  function snapshotForAttribution(st) {
    return {
      turn: st.turn, year: st.year, quarter: st.quarter,
      gdp_level: st.gdp_level, growth: st.growth,
      unemployment: st.unemployment, debt_gdp: st.debt_gdp,
      inflation: st.inflation, homelessness: st.homelessness,
      overdoses: st.overdoses, incarcerated: st.incarcerated,
      sentiment: st.sentiment, legitimacy: st.legitimacy
    };
  }

  /* ---- store prev snapshot before advancing ---- */
  function tickStart(st, fx) {
    st._prevSnapshot = snapshotForAttribution(st);
    st._lastFx = fx || {};
    st._prevUnemployment = st.unemployment;
    st._prevInflation = st.inflation;
    st._prevGrowth = st.growth;
  }

  /* ---- after advancing, compute and store attribution ---- */
  function tickEnd(st) {
    if (!st.attributionLog) st.attributionLog = [];
    var rec = decomposeTurn(st);
    st.attributionLog.push({ turn: st.turn, decomp: rec });
    if (st.attributionLog.length > 200) st.attributionLog = st.attributionLog.slice(-200);
  }

  /* ---- export/import helpers ---- */
  function exportAttribution(st) {
    return st.attributionLog || [];
  }
  function importAttribution(st, list) {
    st.attributionLog = (list || []).slice();
  }

  /* ---- explanation card builder (for UI) ---- */
  function explanationCard(st, metric) {
    if (!st.attributionLog || !st.attributionLog.length) return null;
    var latest = st.attributionLog[st.attributionLog.length - 1];
    var d = latest.decomp[metric];
    if (!d) return null;
    return {
      metric: d.metric,
      turn: latest.turn,
      total: d.totalChange,
      bars: [
        { label: 'Domestic policy', value: d.domestic, color: '#0f766e' },
        { label: 'External', value: d.external, color: '#7c3aed' },
        { label: 'Cyclical', value: d.cyclical, color: '#b45309' },
        { label: 'Residual', value: d.residual, color: '#78716c' }
      ],
      confidence: d.confidence,
      note: d.note
    };
  }

  return {
    decompose: decompose,
    decomposeTurn: decomposeTurn,
    tickStart: tickStart,
    tickEnd: tickEnd,
    exportAttribution: exportAttribution,
    importAttribution: importAttribution,
    explanationCard: explanationCard,
    snapshotForAttribution: snapshotForAttribution
  };
});
