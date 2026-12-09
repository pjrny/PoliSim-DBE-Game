/* ============================================================================
   PoliSim-DBE vNext — Owned-Media Deletion / Control Actions (E15.2 cadence-correct)
   Logged corruption/exposure costs, bounded reach, nonzero failure risk,
   diminishing returns, interaction with voter memory.
   Never guarantees suppression.

   Cadence-aware: heatHalfLife, voterMemory, cooldowns are in elapsed years.
   Uses TIME_KERNEL.halfLifeDecay when available.
   One deletion budget per period is cadence-invariant.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.MEDIA_CONTROL = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var VG = root.VOTER_GROUPS || {};
  var GROUP_IDS = (VG && VG.weights) ? Object.keys(VG.weights) : [];
  var TK = root.TIME_KERNEL || null;

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ---- time helpers (clock-aware, legacy fallback) ---- */
  function dtFrom(st) {
    return (st.currentPeriod && st.currentPeriod.dtYears) || (st.clock && st.clock.dtYears) || 0.25;
  }
  function elapsedNow(st) {
    return (st.elapsedYears !== undefined) ? st.elapsedYears : st.turn * 0.25;
  }
  function halfLifeDecay(current, halfLifeYears, dtYears) {
    if (TK && typeof TK.halfLifeDecay === 'function') {
      return TK.halfLifeDecay(current, halfLifeYears, dtYears);
    }
    return current * Math.pow(0.5, dtYears / halfLifeYears);
  }

  /* ---- deterministic PRNG from string (same as engine detRand) ---- */
  function detRand(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  /* ---- media control config ----
     heatHalfLife and memory are now in elapsed YEARS (not turns).
     4 turns @ 0.25y/turn = 1 year.  */
  var CONFIG = {
    deleteCostPc: 5,           // PC to attempt a deletion
    deleteCostFunds: 8,        // $M to attempt a deletion
    exposurePerDelete: 0.4,    // exposure units added per attempt
    maxReachPct: 0.35,         // maximum % of population reachable by owned media
    baseSuccessRate: 0.65,     // initial suppression success rate
    successDecay: 0.88,        // multiplicative decay per attempt on same target
    minSuccessRate: 0.15,      // floor on success rate
    corruptionPerAttempt: 0.2, // corruption ledger increment
    voterMemoryYears: 1.5,     // how long deletion memory persists (was 6 turns ≈ 1.5y)
    memoryApprovalHit: -0.8,   // per-deletion approval drift from memory
    heatHalfLifeYears: 1.0     // years for suppression heat to halve (was 4 turns)
  };

  /* ---- initialize media control state on game creation ---- */
  function initState(st) {
    if (!st.mediaControl) {
      st.mediaControl = {
        attempts: [],       // {turn, elapsed, target, success, reachUsed, costPc, costFunds, exposureAdded}
        heat: 0,            // recent suppression intensity
        reachUsed: 0,       // cumulative reach consumed this period (resets each period)
        voterMemory: [],    // {turn, elapsed, target, active} — deletions voters remember
        lastAttemptElapsed: null
      };
    }
  }

  /* ---- compute current success rate for a target ---- */
  function successRate(st, targetId) {
    var prev = 0;
    if (st.mediaControl && st.mediaControl.attempts) {
      st.mediaControl.attempts.forEach(function (a) {
        if (a.target === targetId) prev++;
      });
    }
    var rate = CONFIG.baseSuccessRate * Math.pow(CONFIG.successDecay, prev);
    // heat reduces success: each point of heat above 2 cuts 5%
    var heat = (st.mediaControl && st.mediaControl.heat) || 0;
    rate -= 0.05 * Math.max(0, heat - 2);
    return clamp(rate, CONFIG.minSuccessRate, 1.0);
  }

  /* ---- attempt to delete/suppress a story ---- */
  function attemptDelete(st, targetId, opts) {
    opts = opts || {};
    if (st.over) return { ok: false, msg: 'Game is over.' };
    initState(st);

    var mc = st.mediaControl;
    var costPc = opts.costPc !== undefined ? opts.costPc : CONFIG.deleteCostPc;
    var costFunds = opts.costFunds !== undefined ? opts.costFunds : CONFIG.deleteCostFunds;

    if (st.pc < costPc) return { ok: false, msg: 'Not enough Political Capital (need ' + costPc + ', have ' + Math.floor(st.pc) + ').' };
    if (st.funds < costFunds) return { ok: false, msg: 'Not enough funds (need $' + costFunds + 'M, have $' + Math.floor(st.funds) + 'M).' };

    // bounded reach: each attempt consumes reach proportional to the target's estimated audience
    var reachNeeded = opts.reachPct || 0.12;
    if (mc.reachUsed + reachNeeded > CONFIG.maxReachPct) {
      return { ok: false, msg: 'Owned-media reach saturated (' + Math.round(mc.reachUsed * 100) + '% used, max ' + Math.round(CONFIG.maxReachPct * 100) + '%). Wait for attention to shift.' };
    }

    // deterministic success draw
    var seed = (st.scenario || 'default') + ':delete:' + targetId + ':' + mc.attempts.length + ':' + (st.clock ? st.clock.periodIndex : st.turn);
    var draw = detRand(seed);
    var rate = successRate(st, targetId);
    var success = draw < rate;

    st.pc -= costPc;
    st.funds -= costFunds;
    mc.reachUsed += reachNeeded;
    mc.heat += 1;
    var now = elapsedNow(st);
    mc.attempts.push({
      turn: st.turn,
      elapsed: now,
      target: targetId,
      success: success,
      reachUsed: reachNeeded,
      costPc: costPc,
      costFunds: costFunds,
      exposureAdded: CONFIG.exposurePerDelete,
      draw: round(draw, 4),
      rate: round(rate, 4)
    });
    mc.lastAttemptElapsed = now;

    // corruption/exposure logging
    if (st.lobby) st.lobby.corruption = Math.min(10, round((st.lobby.corruption || 0) + CONFIG.corruptionPerAttempt, 3));
    if (st.misinfo) st.misinfo.exposure = (st.misinfo.exposure || 0) + CONFIG.exposurePerDelete;

    // voter memory: even "successful" deletions leave traces
    mc.voterMemory.push({ turn: st.turn, elapsed: now, target: targetId, active: true });

    var msg = success
      ? 'Suppression attempt on "' + targetId + '" succeeded (reach ' + Math.round(reachNeeded * 100) + '%). But copies survive outside owned channels.'
      : 'Suppression attempt on "' + targetId + '" FAILED — the story broke through owned channels. Exposure +' + CONFIG.exposurePerDelete + '.';

    st.pendingLog.push('Media control: ' + msg + ' (−' + costPc + ' PC, −$' + costFunds + 'M, corruption +' + CONFIG.corruptionPerAttempt + ').');
    return { ok: true, success: success, msg: msg, rate: round(rate, 2), draw: round(draw, 4) };
  }

  /* ---- per-turn tick: decay heat, prune memory, apply voter drift ---- */
  function tick(st, items) {
    initState(st);
    var mc = st.mediaControl;
    var dt = dtFrom(st);
    var now = elapsedNow(st);

    // heat decay in elapsed years
    mc.heat = halfLifeDecay(mc.heat, CONFIG.heatHalfLifeYears, dt);
    if (mc.heat < 0.01) mc.heat = 0;

    // reset reach each period
    mc.reachUsed = 0;

    // prune old memory, apply drift
    var memoryHits = {};
    mc.voterMemory = mc.voterMemory.filter(function (m) {
      var age = now - m.elapsed;
      if (age > CONFIG.voterMemoryYears) return false;
      if (age > 0) {
        memoryHits[m.target] = (memoryHits[m.target] || 0) + 1;
      }
      return true;
    });

    // apply memory-driven trust decay to all voter blocs
    var totalMemory = Object.values(memoryHits).reduce(function (a, b) { return a + b; }, 0);
    if (totalMemory > 0 && st.approval) {
      var drift = CONFIG.memoryApprovalHit * totalMemory;
      GROUP_IDS.forEach(function (g) {
        if (st.approval[g] !== undefined) st.approval[g] = clamp(st.approval[g] + drift, 0, 100);
      });
      items.push('Media control: voter memory of ' + totalMemory + ' suppression attempt' + (totalMemory > 1 ? 's' : '') + ' erodes trust (' + round(drift, 2) + ' all blocs).');
    }
  }

  /* ---- read-only status for UI ---- */
  function status(st) {
    initState(st);
    var mc = st.mediaControl;
    return {
      attemptsCount: mc.attempts.length,
      heat: round(mc.heat, 2),
      reachUsed: round(mc.reachUsed, 2),
      reachCap: CONFIG.maxReachPct,
      memoryCount: mc.voterMemory.length,
      lastAttempt: mc.attempts.length ? mc.attempts[mc.attempts.length - 1] : null
    };
  }

  /* ---- export/import helpers ---- */
  function exportMediaControl(st) {
    initState(st);
    return {
      attempts: st.mediaControl.attempts.slice(),
      heat: st.mediaControl.heat,
      voterMemory: st.mediaControl.voterMemory.slice()
    };
  }
  function importMediaControl(st, data) {
    st.mediaControl = {
      attempts: (data && data.attempts) ? data.attempts.slice() : [],
      heat: (data && data.heat) || 0,
      reachUsed: 0,
      voterMemory: (data && data.voterMemory) ? data.voterMemory.slice() : []
    };
  }

  return {
    CONFIG: CONFIG,
    initState: initState,
    attemptDelete: attemptDelete,
    successRate: successRate,
    tick: tick,
    status: status,
    exportMediaControl: exportMediaControl,
    importMediaControl: importMediaControl
  };
});
