/* ============================================================================
   PoliSim-DBE vNext — big_cycle.js (Dalio Big Cycle engine)
   18-determinant model with mean-reversion, lead/lag coupling, shock insertion,
   and hysteresis-based stage classification.

   Deterministic: no Math.random(), no Date.now(). Seeded baselines via FNV-1a.
   Zero-build/browser-global + Node-compatible (UMD).
   ========================================================================== */
(function (root, factory) {
  var BC = factory(root);
  root.BIG_CYCLE = BC;
  if (typeof module !== 'undefined' && module.exports) module.exports = BC;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var TK = root.TIME_KERNEL || null;

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  /* ---- FNV-1a deterministic PRNG (same as profiles.js) ---- */
  function fnv1a(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  function detRand(seed) {
    var h = fnv1a(String(seed));
    return (h / 4294967296);
  }

  /* ---- 18 determinants ----
     Each: high=strong/good unless noted otherwise.
     Direction semantics documented per ID.  */
  var DETS = [
    { id: 'debt_credit',      name: 'Debt/Credit cycle position',     highGood: false, kappa: 0.25, target: 50, desc: 'High = unsustainable debt burden' },
    { id: 'money_printing',   name: 'Money-printing pressure',        highGood: false, kappa: 0.35, target: 30, desc: 'High = monetary debasement risk' },
    { id: 'wealth_gap',       name: 'Internal conflict (wealth/gap)', highGood: false, kappa: 0.20, target: 45, desc: 'High = severe inequality' },
    { id: 'polarization',     name: 'Internal conflict (values)',     highGood: false, kappa: 0.22, target: 40, desc: 'High = values polarization' },
    { id: 'geopolitics',      name: 'External conflict (rivalry)',    highGood: false, kappa: 0.15, target: 35, desc: 'High = active geopolitical rivalry' },
    { id: 'military',         name: 'Military power trajectory',      highGood: true,  kappa: 0.12, target: 60, desc: 'High = rising military capability' },
    { id: 'education',        name: 'Education quality',              highGood: true,  kappa: 0.10, target: 65, desc: 'High = strong human capital' },
    { id: 'innovation',       name: 'Innovation/competitiveness',     highGood: true,  kappa: 0.12, target: 60, desc: 'High = technological leadership' },
    { id: 'infrastructure',   name: 'Infrastructure quality',         highGood: true,  kappa: 0.10, target: 55, desc: 'High = modern infrastructure' },
    { id: 'reserve_currency', name: 'Reserve-currency status',        highGood: true,  kappa: 0.08, target: 70, desc: 'High = dominant reserve currency' },
    { id: 'trade_balance',    name: 'Trade balance',                  highGood: true,  kappa: 0.18, target: 50, desc: 'High = strong export position' },
    { id: 'capital_openness', name: 'Capital controls/openness',      highGood: true,  kappa: 0.14, target: 60, desc: 'High = open capital account' },
    { id: 'institutional_trust', name: 'Institutional trust',         highGood: true,  kappa: 0.16, target: 55, desc: 'High = trusted institutions' },
    { id: 'rule_of_law',      name: 'Rule-of-law stability',          highGood: true,  kappa: 0.14, target: 60, desc: 'High = stable legal framework' },
    { id: 'energy_sufficiency', name: 'Resource/energy self-sufficiency', highGood: true, kappa: 0.12, target: 50, desc: 'High = energy independent' },
    { id: 'demographics',     name: 'Demographics/labor force',       highGood: true,  kappa: 0.08, target: 55, desc: 'High = favorable demographics' },
    { id: 'governance',       name: 'Governance effectiveness',       highGood: true,  kappa: 0.18, target: 55, desc: 'High = effective government' },
    { id: 'market_depth',     name: 'Financial-market depth',         highGood: true,  kappa: 0.10, target: 65, desc: 'High = deep liquid markets' }
  ];

  var DET_MAP = {};
  DETS.forEach(function (d) { DET_MAP[d.id] = d; });
  var DET_IDS = DETS.map(function (d) { return d.id; });

  /* ---- lead/lag coupling edges ----
     Each: { from, to, lagYears, strength, sign }
     Positive sign: from↑ → to↑; negative: from↑ → to↓  */
  var COUPLINGS = [
    { from: 'debt_credit',      to: 'reserve_currency', lagYears: 3, strength: 0.25, sign: -1, desc: 'High debt erodes reserve status over ~3yr' },
    { from: 'polarization',     to: 'governance',       lagYears: 0, strength: 0.30, sign: -1, desc: 'Polarization immediately weakens governance' },
    { from: 'education',        to: 'innovation',       lagYears: 5, strength: 0.20, sign:  1, desc: 'Education raises innovation over ~5yr' },
    { from: 'innovation',       to: 'military',         lagYears: 4, strength: 0.15, sign:  1, desc: 'Innovation lifts military power over ~4yr' },
    { from: 'infrastructure',   to: 'trade_balance',    lagYears: 2, strength: 0.18, sign:  1, desc: 'Infrastructure improves trade over ~2yr' },
    { from: 'money_printing',   to: 'institutional_trust', lagYears: 1, strength: 0.22, sign: -1, desc: 'Money printing erodes trust over ~1yr' },
    { from: 'wealth_gap',       to: 'polarization',     lagYears: 1, strength: 0.25, sign:  1, desc: 'Wealth gap fuels polarization over ~1yr' },
    { from: 'rule_of_law',      to: 'capital_openness', lagYears: 0, strength: 0.20, sign:  1, desc: 'Rule of law enables capital openness' },
    { from: 'governance',       to: 'market_depth',     lagYears: 2, strength: 0.15, sign:  1, desc: 'Good governance deepens markets over ~2yr' },
    { from: 'geopolitics',      to: 'trade_balance',    lagYears: 1, strength: 0.20, sign: -1, desc: 'Rivalry hurts trade over ~1yr' },
    { from: 'energy_sufficiency', to: 'trade_balance',  lagYears: 0, strength: 0.12, sign:  1, desc: 'Energy independence supports trade' },
    { from: 'demographics',     to: 'military',         lagYears: 3, strength: 0.10, sign:  1, desc: 'Favorable demographics lift military over ~3yr' }
  ];

  /* ---- deterministic baseline per seed (scenario id) ---- */
  function initDeterminants(seed) {
    seed = String(seed || 'default');
    var det = {};
    DETS.forEach(function (d) {
      var r = detRand('bc-init:' + seed + ':' + d.id);
      // Baseline is target ± 10, bounded [5, 95]
      det[d.id] = clamp(d.target + (r - 0.5) * 20, 5, 95);
    });
    return det;
  }

  /* ---- tick: mean-reversion + coupling + macroDelta + shocks ---- */
  function tickDeterminants(det, macroDelta, dtYears, couplingMemory) {
    macroDelta = macroDelta || {};
    dtYears = dtYears || 0.25;
    couplingMemory = couplingMemory || {};
    var out = {};

    // 1. Mean-reversion toward target
    DET_IDS.forEach(function (id) {
      var d = DET_MAP[id];
      var target = d.target;
      // macroDelta can override target or add direct drift
      if (macroDelta.targets && macroDelta.targets[id] !== undefined) {
        target = macroDelta.targets[id];
      }
      var kappa = d.kappa;
      if (TK && TK.meanReversion) {
        out[id] = TK.meanReversion(det[id] || 50, target, kappa, dtYears);
      } else {
        out[id] = (det[id] || 50) + (target - (det[id] || 50)) * kappa * dtYears;
      }
    });

    // 2. Lead/lag coupling
    COUPLINGS.forEach(function (c) {
      var key = c.from + '→' + c.to;
      var mem = couplingMemory[key];
      if (!mem) {
        mem = { queue: [], elapsed: 0 };
        couplingMemory[key] = mem;
      }
      // Push current source value with its own release time. Entries remain
      // queued until their individual lag has elapsed (including weekly ticks).
      mem.elapsed += dtYears;
      mem.queue.push({ value: det[c.from] || 50, releaseAt: mem.elapsed + Math.max(0, c.lagYears || 0) });
      var drained = [];
      while (mem.queue.length && mem.queue[0].releaseAt <= mem.elapsed + 1e-9) {
        drained.push(mem.queue.shift());
      }
      if (drained.length) {
        var avg = drained.reduce(function (s, x) { return s + x.value; }, 0) / drained.length;
        var delta = c.strength * c.sign * (avg - 50) * dtYears;
        out[c.to] = clamp(out[c.to] + delta, 0, 100);
      }
    });

    // 3. Direct macroDelta drifts
    if (macroDelta.drifts) {
      DET_IDS.forEach(function (id) {
        if (macroDelta.drifts[id] !== undefined) {
          out[id] = clamp(out[id] + macroDelta.drifts[id] * dtYears, 0, 100);
        }
      });
    }

    // 4. Shocks (one-time impulses, not annual flows)
    if (macroDelta.shocks) {
      DET_IDS.forEach(function (id) {
        if (macroDelta.shocks[id] !== undefined) {
          out[id] = clamp(out[id] + macroDelta.shocks[id], 0, 100);
        }
      });
    }

    // Round to avoid floating-point noise
    DET_IDS.forEach(function (id) { out[id] = Math.round(out[id] * 1000) / 1000; });

    return out;
  }

  /* ---- stage classification with hysteresis ---- */
  var STAGES = ['Rising', 'Top', 'Decline', 'Restructuring'];
  var HYSTERESIS_THRESHOLD = 3; // consecutive turns in stage before declaring switch

  function stageScore(det) {
    // Composite scores for each stage archetype
    var rising = (det.education + det.innovation + det.infrastructure + det.governance + det.market_depth) / 5;
    var top = (det.reserve_currency + det.market_depth + det.military + det.innovation) / 4
            - (det.debt_credit + det.wealth_gap) / 2;
    var decline = (det.debt_credit + det.money_printing + det.polarization + det.wealth_gap) / 4
                - (det.reserve_currency + det.institutional_trust + det.governance) / 3;
    var restructuring = (det.governance + det.education + det.institutional_trust) / 3
                      - (det.reserve_currency + det.market_depth + det.military) / 3;
    return { Rising: rising, Top: top, Decline: decline, Restructuring: restructuring };
  }

  function classifyStage(det, prevState, dtYears) {
    prevState = prevState || { stage: 'Rising', stageTurns: 0, consecutive: 1 };
    dtYears = dtYears === undefined ? 0.25 : dtYears;
    var scores = stageScore(det);
    var bestStage = 'Rising', bestScore = scores.Rising;
    STAGES.forEach(function (s) {
      if (scores[s] > bestScore) { bestScore = scores[s]; bestStage = s; }
    });

    var result = {
      stage: prevState.stage,
      stageTurns: prevState.stageTurns + 1,
      stageElapsedYears: (prevState.stageElapsedYears || 0) + dtYears,
      consecutive: prevState.consecutive || 1,
      stageScore: scores,
      bestStage: bestStage,
      bestScore: bestScore,
      pendingStage: prevState.pendingStage || null,
      pendingCount: prevState.pendingCount || 0,
      pendingYears: prevState.pendingYears || 0
    };

    if (bestStage === prevState.stage) {
      result.consecutive = (prevState.consecutive || 1) + 1;
      result.pendingStage = null;
      result.pendingCount = 0;
      result.pendingYears = 0;
    } else {
      result.consecutive = 1;
      if (prevState.pendingStage === bestStage) {
        result.pendingYears = (prevState.pendingYears || 0) + dtYears;
        result.pendingCount = (prevState.pendingCount || 0) + 1;
      } else {
        result.pendingStage = bestStage;
        result.pendingYears = dtYears;
        result.pendingCount = 1;
      }
      // Three legacy quarterly observations = 0.75 elapsed years at every cadence.
      if (result.pendingYears >= 0.75 - 1e-9) {
        result.stage = bestStage;
        result.stageElapsedYears = 0;
        result.consecutive = 1;
        result.pendingStage = null;
        result.pendingCount = 0;
        result.pendingYears = 0;
      }
    }
    return result;
  }

  /* ---- self-test ---- */
  function selfTest() {
    var failures = [];
    function check(cond, msg) { if (!cond) failures.push(msg); }

    // (a) deterministic init
    var d1 = initDeterminants('gfc2008');
    var d2 = initDeterminants('gfc2008');
    check(JSON.stringify(d1) === JSON.stringify(d2), 'initDeterminants must be deterministic for same seed');
    var d3 = initDeterminants('realign2016');
    check(d3.debt_credit !== d1.debt_credit, 'Different seeds must produce different baselines');

    // (b) all IDs in range [5,95]
    DET_IDS.forEach(function (id) {
      check(d1[id] >= 5 && d1[id] <= 95, id + ' baseline out of range: ' + d1[id]);
    });

    // (c) tick preserves determinism
    var mem = {};
    var t1 = tickDeterminants(d1, {}, 0.25, mem);
    var mem2 = {};
    var t2 = tickDeterminants(d1, {}, 0.25, mem2);
    check(JSON.stringify(t1) === JSON.stringify(t2), 'tickDeterminants must be deterministic');

    // (d) forcing debt→95 & polarization→90 flips Rising→Decline within 40 years
    // We use continuous drifts to maintain extreme values against mean-reversion
    var det = initDeterminants('test-rise');
    var state = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
    var mem3 = {};
    var sawDecline = false;
    for (var i = 0; i < 160; i++) { // 160 quarters = 40 years
      // Continuous pressure: push toward extreme every tick
      var pressure = {
        drifts: { debt_credit: 180, polarization: 200, wealth_gap: 140, money_printing: 200 }
      };
      det = tickDeterminants(det, pressure, 0.25, mem3);
      state = classifyStage(det, state);
      if (state.stage === 'Decline') { sawDecline = true; break; }
    }
    check(sawDecline, 'Forcing debt→95 & polarization→90 must flip to Decline within 40 years');

    // (e) hysteresis prevents single-turn flip-flop
    var detH = initDeterminants('test-hyst');
    var stateH = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
    var memH = {};
    var flips = 0;
    for (var j = 0; j < 20; j++) {
      detH = tickDeterminants(detH, {}, 0.25, memH);
      var prev = stateH.stage;
      stateH = classifyStage(detH, stateH);
      if (stateH.stage !== prev) flips++;
    }
    check(flips <= 2, 'Hysteresis must prevent rapid flip-flop (got ' + flips + ' flips in 20 turns)');

    // (f) coupling works: education→innovation with 5-year lag
    var detC = initDeterminants('test-coupling');
    detC.education = 90; // force high education
    var memC = {};
    var innovStart = detC.innovation;
    for (var k = 0; k < 20; k++) { // 20 quarters = 5 years
      detC = tickDeterminants(detC, {}, 0.25, memC);
    }
    check(detC.innovation > innovStart, 'Education→innovation coupling must raise innovation over 5 years (' + innovStart + ' → ' + detC.innovation + ')');

    // (g) macroDelta shocks apply immediately (on top of mean-reversion)
    var detS = initDeterminants('test-shock');
    var baseVal = detS.debt_credit;
    var tS = tickDeterminants(detS, { shocks: { debt_credit: 20 } }, 0.25, {});
    check(tS.debt_credit > baseVal + 10, 'Shock must raise value significantly: ' + baseVal + ' → ' + tS.debt_credit);

    return {
      ok: failures.length === 0,
      failures: failures,
      summary: failures.length ? failures.join('; ') : 'All ' + (7) + ' checks passed.'
    };
  }

  /* ---- demo for node ---- */
  function demo() {
    var det = initDeterminants('demo');
    var state = { stage: 'Rising', stageTurns: 0, consecutive: 1 };
    var mem = {};
    console.log('=== Big Cycle demo (seed=demo) ===');
    console.log('Initial:', JSON.stringify(det));
    for (var i = 0; i < 8; i++) {
      det = tickDeterminants(det, {}, 0.25, mem);
      state = classifyStage(det, state);
      console.log('Q' + (i+1) + ' stage=' + state.stage + ' scores=' + JSON.stringify(state.stageScore));
    }
    console.log('Final determinants:', JSON.stringify(det));
    var st = selfTest();
    console.log('Self-test:', st.ok ? 'PASS' : 'FAIL', st.summary);
  }

  return {
    DETS: DETS,
    DET_IDS: DET_IDS,
    COUPLINGS: COUPLINGS,
    initDeterminants: initDeterminants,
    tickDeterminants: tickDeterminants,
    classifyStage: classifyStage,
    stageScore: stageScore,
    selfTest: selfTest,
    demo: demo
  };
});
