/* ============================================================================
   PoliSim-DBE vNext — Delayed Outcome Graph (E16 cadence-correct)
   Dated onset/peak/end outcome records linked to causes.
   Deterministic IDs (no Math.random). st.delayedOutcomes is the single
   source of truth; no module-global mutable registry.

   Cadence-aware: records carry onsetDate/peakDate/endDate plus turns.
   Legacy quarter lag values are converted to elapsed years using the calendar
   when a clock exists. effectAt supports elapsed-fraction so cadences
   approximate the same curve.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.DELAYED_OUTCOMES = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  var TK = root.TIME_KERNEL || null;

  /* ---- time helpers (clock-aware, legacy fallback) ---- */
  function dtFrom(st) {
    return (st.currentPeriod && st.currentPeriod.dtYears) || (st.clock && st.clock.dtYears) || 0.25;
  }
  function hasClock(st) {
    return !!(st.clock && st.clock.scenarioEpoch);
  }
  function getCalendar(st) {
    if (!hasClock(st)) return null;
    return st._calendar || (TK && TK.buildCalendar(st.clock.scenarioEpoch, st.clock.cadence, 40)) || null;
  }
  function periodAtTurn(st, t) {
    var cal = getCalendar(st);
    if (!cal) return null;
    var to = st.clock.turnOffset || 0;
    var idx = t <= 0 ? 0 : t + to;
    return cal[idx] || null;
  }
  function turnFromElapsedYears(st, targetYears) {
    var cal = getCalendar(st);
    if (!cal) return null;
    var to = st.clock.turnOffset || 0;
    // Search for the period whose elapsedYears is closest to target
    for (var i = 0; i < cal.length; i++) {
      if ((cal[i].elapsedYears || 0) >= targetYears) {
        // Map calendar index back to turn
        var turn = i <= 0 ? 0 : i - to;
        return Math.max(0, turn);
      }
    }
    return null;
  }

  /* Convert legacy quarter lag to a turn offset that respects elapsed years.
     If no clock, returns the raw lag as a turn increment. */
  function lagToTurn(st, lagQuarters) {
    if (!hasClock(st) || !TK) return lagQuarters;
    var cal = getCalendar(st);
    if (!cal) return lagQuarters;
    var now = elapsedYearsAtTurn(st, st.turn);
    var target = now + lagQuarters * 0.25;
    var t = turnFromElapsedYears(st, target);
    if (t !== null) return t - st.turn;
    // Fallback: approximate by dt
    var dt = dtFrom(st);
    return Math.max(1, Math.round(lagQuarters * 0.25 / dt));
  }
  function elapsedYearsAtTurn(st, t) {
    var p = periodAtTurn(st, t);
    return p ? (p.elapsedYears || 0) : t * 0.25;
  }
  function dateAtTurn(st, t) {
    var p = periodAtTurn(st, t);
    return p ? p.periodStart : '';
  }

  /* Deterministic ID from cause/metric/turn/sequence. Stable across
     export/import because it never uses RNG state. */
  function makeId(st, causeId, metric, seq) {
    return 'do_' + (st.scenario || 'default') + '_t' + st.turn +
           '_' + String(causeId).replace(/[^a-z0-9_]/gi, '_') +
           '_' + metric + '_s' + (seq || 0);
  }

  /* ---- schedule a delayed outcome ---- */
  function schedule(st, opts) {
    opts = opts || {};
    // count existing outcomes this turn for this cause+metric to get seq
    var seq = 0;
    if (st.delayedOutcomes) {
      st.delayedOutcomes.forEach(function (r) {
        if (r.createdTurn === st.turn && r.causeId === (opts.causeId || 'manual') && r.metric === (opts.metric || 'gdp')) seq++;
      });
    }
    var id = opts.id || makeId(st, opts.causeId || 'manual', opts.metric || 'gdp', seq);

    // Compute turn-based lags, converting from elapsed years if clock exists
    var onsetLag = opts.onsetLag !== undefined ? opts.onsetLag : 1;
    var peakLag = opts.peakLag !== undefined ? opts.peakLag : 4;
    var endLag = opts.endLag !== undefined ? opts.endLag : 8;

    var onsetTurn = opts.onsetTurn !== undefined ? opts.onsetTurn : st.turn + onsetLag;
    var peakTurn = opts.peakTurn !== undefined ? opts.peakTurn : st.turn + peakLag;
    var endTurn = opts.endTurn !== undefined ? opts.endTurn : st.turn + endLag;

    // If the caller passed raw lags (not explicit turns) and a clock exists,
    // convert quarter-based lags to elapsed-year-aware turns.
    if (hasClock(st) && opts.onsetTurn === undefined && opts.onsetLag !== undefined) {
      onsetTurn = st.turn + lagToTurn(st, opts.onsetLag);
    }
    if (hasClock(st) && opts.peakTurn === undefined && opts.peakLag !== undefined) {
      peakTurn = st.turn + lagToTurn(st, opts.peakLag);
    }
    if (hasClock(st) && opts.endTurn === undefined && opts.endLag !== undefined) {
      endTurn = st.turn + lagToTurn(st, opts.endLag);
    }

    var rec = {
      id: id,
      causeId: opts.causeId || 'manual',
      causeType: opts.causeType || 'manual',
      metric: opts.metric || 'gdp',
      onsetTurn: onsetTurn,
      peakTurn: peakTurn,
      endTurn: endTurn,
      onsetDate: dateAtTurn(st, onsetTurn),
      peakDate: dateAtTurn(st, peakTurn),
      endDate: dateAtTurn(st, endTurn),
      effectAtPeak: opts.effectAtPeak || 0,
      effectShape: opts.effectShape || 'ramp',
      confidence: opts.confidence || 'modeled',
      description: opts.description || '',
      materialized: false,
      createdTurn: st.turn,
      revisionOf: opts.revisionOf || null
    };
    if (!st.delayedOutcomes) st.delayedOutcomes = [];
    st.delayedOutcomes.push(rec);
    return rec;
  }

  /* ---- effect at a given turn (0 before onset, 0 after end) ----
     Supports elapsed-fraction so weekly/monthly/quarterly approximate same curve.
     The effect is a LEVEL, not a per-turn flow, so no additional dt scaling. */
  function effectAt(rec, turn, elapsedFraction) {
    if (turn < rec.onsetTurn || turn > rec.endTurn) return 0;
    var t = turn + (elapsedFraction || 0);
    var o = rec.onsetTurn, p = rec.peakTurn, e = rec.endTurn;
    var peak = rec.effectAtPeak;
    if (rec.effectShape === 'spike') {
      return t >= p && t < p + 1 ? peak : 0;
    }
    if (rec.effectShape === 'ramp') {
      if (t <= p) {
        var ramp = (t - o) / Math.max(0.001, p - o);
        return peak * clamp(ramp, 0, 1);
      }
      var decay = (e - t) / Math.max(0.001, e - p);
      return peak * clamp(decay, 0, 1);
    }
    if (rec.effectShape === 'decay') {
      var half = Math.max(0.001, (e - o) / 2);
      var dt = t - o;
      return peak * Math.pow(0.5, dt / half);
    }
    return 0;
  }

  /* ---- aggregate pending effects for a metric at current turn ----
     Effects are LEVELS applied per turn tick, not flows scaled by dt.
     pendingEffectsFor returns the total level effect for the metric.
     No extra dt scaling — the caller (engine) applies this level once per turn. */
  function pendingEffectsFor(st, metric) {
    if (!st.delayedOutcomes) return { total: 0, items: [] };
    var total = 0, items = [];
    st.delayedOutcomes.forEach(function (rec) {
      if (rec.metric !== metric) return;
      var eff = effectAt(rec, st.turn);
      if (eff !== 0) {
        total += eff;
        items.push({ id: rec.id, effect: round(eff, 3), confidence: rec.confidence, description: rec.description, onsetDate: rec.onsetDate, peakDate: rec.peakDate, endDate: rec.endDate });
      }
    });
    return { total: round(total, 3), items: items };
  }

  /* ---- tick: materialize outcomes that reached onset this turn ---- */
  function tickMaterialize(st) {
    if (!st.delayedOutcomes) return [];
    var out = [];
    st.delayedOutcomes.forEach(function (rec) {
      if (rec.materialized) return;
      if (st.turn >= rec.onsetTurn) {
        rec.materialized = true;
        out.push({
          id: rec.id,
          causeId: rec.causeId,
          causeType: rec.causeType,
          metric: rec.metric,
          onsetTurn: rec.onsetTurn,
          peakTurn: rec.peakTurn,
          endTurn: rec.endTurn,
          onsetDate: rec.onsetDate,
          peakDate: rec.peakDate,
          endDate: rec.endDate,
          effectAtPeak: rec.effectAtPeak,
          confidence: rec.confidence,
          description: rec.description
        });
      }
    });
    // cleanup: remove expired outcomes older than 20 turns past end,
    // BUT keep if they are within the last 20 turns AND the turn is <= endTurn + 20.
    // Do NOT aggressively delete records needed for export.
    st.delayedOutcomes = st.delayedOutcomes.filter(function (r) {
      return st.turn <= r.endTurn + 20;
    });
    return out;
  }

  /* ---- auto-schedule outcomes from Act changes ---- */
  function scheduleFromAct(st, actId, oldValue, newValue) {
    var POLICIES = root.POLICY_DEFS || [];
    var def = null;
    for (var i = 0; i < POLICIES.length; i++) if (POLICIES[i].id === actId) { def = POLICIES[i]; break; }
    if (!def || !def.delayedFx) return [];
    var out = [];
    def.delayedFx.forEach(function (fx) {
      if (typeof fx.trigger === 'function' && !fx.trigger(oldValue, newValue)) return;
      var rec = schedule(st, {
        causeId: actId,
        causeType: 'act',
        metric: fx.metric,
        onsetLag: fx.onsetLag || 2,
        peakLag: fx.peakLag || 6,
        endLag: fx.endLag || 12,
        effectAtPeak: (fx.effectAtPeak || 0),
        effectShape: fx.shape || 'ramp',
        confidence: fx.confidence || 'modeled',
        description: fx.description || (def.name + ' → delayed ' + fx.metric + ' effect')
      });
      out.push(rec);
    });
    return out;
  }

  /* ---- auto-schedule from budget changes ---- */
  function scheduleFromBudget(st, catId, oldMult, newMult) {
    var BUDGET = root.BUDGET_CATS || [];
    var cat = null;
    for (var i = 0; i < BUDGET.length; i++) if (BUDGET[i].id === catId) { cat = BUDGET[i]; break; }
    if (!cat || !cat.delayedFx) return [];
    var out = [];
    cat.delayedFx.forEach(function (fx) {
      var rec = schedule(st, {
        causeId: catId,
        causeType: 'budget',
        metric: fx.metric,
        onsetLag: fx.onsetLag || 1,
        peakLag: fx.peakLag || 4,
        endLag: fx.endLag || 8,
        effectAtPeak: (fx.effectAtPeak || 0) * (newMult - oldMult),
        effectShape: fx.shape || 'ramp',
        confidence: fx.confidence || 'modeled',
        description: fx.description || (cat.name + ' budget change → delayed ' + fx.metric + ' effect')
      });
      out.push(rec);
    });
    return out;
  }

  /* ---- export helper: serialize pending outcomes ---- */
  function exportOutcomes(st) {
    if (!st.delayedOutcomes) return [];
    return st.delayedOutcomes.map(function (r) {
      return {
        id: r.id, causeId: r.causeId, causeType: r.causeType, metric: r.metric,
        onsetTurn: r.onsetTurn, peakTurn: r.peakTurn, endTurn: r.endTurn,
        onsetDate: r.onsetDate, peakDate: r.peakDate, endDate: r.endDate,
        effectAtPeak: r.effectAtPeak, effectShape: r.effectShape,
        confidence: r.confidence, description: r.description,
        materialized: r.materialized, createdTurn: r.createdTurn, revisionOf: r.revisionOf
      };
    });
  }

  /* ---- import helper: restore pending outcomes ---- */
  function importOutcomes(st, list) {
    st.delayedOutcomes = (list || []).map(function (r) {
      return Object.assign({}, r);
    });
  }

  /* ---- attach to state on game creation ---- */
  function initState(st) {
    if (!st.delayedOutcomes) st.delayedOutcomes = [];
  }

  return {
    schedule: schedule,
    effectAt: effectAt,
    pendingEffectsFor: pendingEffectsFor,
    tickMaterialize: tickMaterialize,
    scheduleFromAct: scheduleFromAct,
    scheduleFromBudget: scheduleFromBudget,
    exportOutcomes: exportOutcomes,
    importOutcomes: importOutcomes,
    initState: initState,
    _makeId: makeId, // exposed for testing
    _lagToTurn: lagToTurn // exposed for testing
  };
});
