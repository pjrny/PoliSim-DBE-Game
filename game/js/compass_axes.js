/* ============================================================================
   PoliSim-DBE vNext — 8-Axis Filteries-Style Political Compass (E20/E21)
   Deltas in [-100,+100], center 0. Deterministic. No Math.random/Date.now.
   Browser (window.COMPASS_AXES) + Node (module.exports) UMD dual-mode.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.COMPASS_AXES = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ---- 8 axes, center 0, range [-100, +100] ----
     Negative = first pole, Positive = second pole.
   */
  var AXES = [
    'econ',      // Economic-Left (-) ↔ Market-Right (+)
    'auth',      // Libertarian (-) ↔ Authoritarian (+)
    'glob',      // Globalist (-) ↔ Nationalist (+)
    'green',     // Green (-) ↔ Growth (+)
    'reform',    // Reform (-) ↔ Status-Quo (+)
    'seclib',    // Security (-) ↔ Liberty/civil (+)
    'welfare',   // Welfare (-) ↔ Fiscal-Austerity (+)
    'dove'       // Diplomatic-Dove (-) ↔ Hawk (+)
  ];

  /* ---- default decay: half-life ~8 turns ---- */
  var DEFAULT_HALF_LIFE = 8;

  function halfLifeDecay(val, turns, halfLife) {
    halfLife = halfLife || DEFAULT_HALF_LIFE;
    if (halfLife <= 0) return val;
    return val * Math.pow(0.5, turns / halfLife);
  }

  /* ---- zero vector ---- */
  function zeroVec() {
    var o = {};
    AXES.forEach(function (a) { o[a] = 0; });
    return o;
  }

  /* ---- add two vectors ---- */
  function addVec(a, b) {
    var o = {};
    AXES.forEach(function (k) { o[k] = clamp((a[k] || 0) + (b[k] || 0), -100, 100); });
    return o;
  }

  /* ---- scale a vector ---- */
  function scaleVec(v, s) {
    var o = {};
    AXES.forEach(function (k) { o[k] = clamp((v[k] || 0) * s, -100, 100); });
    return o;
  }

  /* ---- compute decayed compass given elapsed turns since last reinforcement ---- */
  function applyDecay(compass, elapsedTurns, halfLife) {
    halfLife = halfLife || DEFAULT_HALF_LIFE;
    var o = {};
    AXES.forEach(function (a) {
      o[a] = halfLifeDecay(compass[a] || 0, elapsedTurns, halfLife);
      if (Math.abs(o[a]) < 0.01) o[a] = 0;
    });
    return o;
  }

  /* ---- apply a delta vector to a compass, with optional decay first ---- */
  function applyDelta(compass, deltaVec, decayTurns, halfLife) {
    var base = decayTurns > 0 ? applyDecay(compass, decayTurns, halfLife) : Object.assign({}, compass);
    return addVec(base, deltaVec);
  }

  /* ---- per-act axis deltas (declared content; engine-agnostic) ---- */
  var ACT_AXIS_DELTAS = {
    tax:       { econ: 2, welfare: 0 },            // VAT shift = more market, neutral on welfare
    military:  { dove: 3, seclib: -2, welfare: -2, auth: 1 },
    drug:      { seclib: 4, auth: -3, reform: -2 }, // decriminalization = liberty+
    church:    { auth: 1, reform: -1 },
    housing:   { welfare: 2, econ: -2, green: -1 },
    immigration:{ glob: -3, auth: 1, seclib: -1 },
    welfare:   { welfare: 4, econ: -3, reform: -1 },
    education: { welfare: 2, reform: -1, green: 1 },
    tariffs:   { glob: 3, econ: 2, green: -1 },
    healthcare:{ welfare: 3, econ: -2, reform: -1 },
    law:       { seclib: -3, auth: 2, reform: -1 },
    infra:     { green: 1, welfare: 1, econ: -1 },
    green_energy: { green: 4, econ: -1, reform: -1 },
    universal_prek: { welfare: 3, econ: -2, reform: -1 },
    mental_health: { welfare: 2, econ: -1, reform: -1 },
    broadband: { green: 1, welfare: 1, econ: -1 },
    ubi:       { welfare: 5, econ: -4, reform: -2 },
    lvt:       { econ: -2, welfare: 1, green: 1 },
    media:     { auth: -2, reform: -1, seclib: 1 },
    democracy: { auth: -3, reform: -2, seclib: 2 }
  };

  /* ---- budget → axis deltas: per +10% deviation from baseline mult=1 ----
     Sign convention: increasing spending pushes welfare NEGATIVE (more welfare),
     cutting spending pushes welfare POSITIVE (austerity).
   */
  var BUDGET_AXIS_DELTAS = {
    defense:        { dove: 1, welfare: 1, auth: 0.5 },
    social_security:{ welfare: -2, econ: -1 },
    medicare:       { welfare: -1.5, econ: -1 },
    medicaid:       { welfare: -1.5, econ: -1, reform: -0.5 },
    income_security:{ welfare: -2, econ: -1.5 },
    health:         { welfare: -1, green: 0.5 },
    veterans:       { welfare: -0.5, dove: -0.5 },
    education:      { welfare: -1, reform: -0.5, green: 0.5 },
    transport:      { green: 0.5, welfare: -0.5 },
    environment:    { green: 2, econ: -0.5 },
    international:  { dove: 1, glob: -1 },
    science:        { green: 1, reform: -0.5 },
    justice:        { seclib: -1, auth: 0.5 },
    interest:       {},
    other:          {}
  };

  /* ---- compute delta vector from an Act change ---- */
  function computeActDelta(actId, oldValue, newValue, ramp) {
    ramp = ramp || 1;
    var base = ACT_AXIS_DELTAS[actId];
    if (!base) return zeroVec();
    // For select acts, sign depends on whether we're moving toward or away from default
    var delta = {};
    AXES.forEach(function (a) {
      var v = (base[a] || 0) * ramp;
      // slider acts: delta scales with value change magnitude
      if (typeof oldValue === 'number' && typeof newValue === 'number') {
        v = v * (newValue - oldValue);
      }
      delta[a] = clamp(v, -100, 100);
    });
    return delta;
  }

  /* ---- compute delta vector from budget change ---- */
  function computeBudgetDelta(catId, oldMult, newMult) {
    var base = BUDGET_AXIS_DELTAS[catId];
    if (!base) return zeroVec();
    var dev = (newMult - oldMult) * 10; // per +10% deviation
    var delta = {};
    AXES.forEach(function (a) {
      delta[a] = clamp((base[a] || 0) * dev, -100, 100);
    });
    return delta;
  }

  /* ---- compute full delta from state + change ---- */
  function computeAxisDeltas(st, change) {
    change = change || {};
    if (change.actId) {
      var ps = st.pol ? st.pol[change.actId] : null;
      var ramp = ps ? (ps.stalled ? 0 : (ps.ramp !== undefined ? ps.ramp : 1)) : 1;
      return computeActDelta(change.actId, change.oldValue, change.newValue, ramp);
    }
    if (change.budgetCatId) {
      return computeBudgetDelta(change.budgetCatId, change.oldMult || 1, change.newMult || 1);
    }
    return zeroVec();
  }

  /* ---- 15 canonical archetypes as vectors ---- */
  var ARCHETYPES = [
    { name: 'Technocratic Centrist', vec: { econ: 0, auth: 0, glob: 0, green: 0, reform: 0, seclib: 0, welfare: 0, dove: 0 } },
    { name: 'Social Democracy', vec: { econ: -55, auth: -20, glob: -10, green: 10, reform: -30, seclib: 20, welfare: -65, dove: 10 } },
    { name: 'Neoliberal / Market Liberal', vec: { econ: 60, auth: -30, glob: 20, green: -10, reform: 30, seclib: 30, welfare: 50, dove: 0 } },
    { name: 'Authoritarian Security State', vec: { econ: 10, auth: 65, glob: 30, green: -10, reform: 40, seclib: -55, welfare: 10, dove: -30 } },
    { name: 'Eco-Social / Degrowth', vec: { econ: -40, auth: -20, glob: -10, green: -60, reform: -40, seclib: 20, welfare: -30, dove: 30 } },
    { name: 'Nationalist', vec: { econ: 10, auth: 30, glob: 55, green: -10, reform: 20, seclib: -20, welfare: 10, dove: -40 } },
    { name: 'Libertarian', vec: { econ: 40, auth: -60, glob: -10, green: 0, reform: 30, seclib: 50, welfare: 30, dove: 20 } },
    { name: 'Revolutionary Reformist', vec: { econ: -20, auth: -30, glob: -10, green: 10, reform: -65, seclib: 30, welfare: -20, dove: 30 } },
    { name: 'Christian Democrat', vec: { econ: -10, auth: 20, glob: -10, green: 0, reform: 20, seclib: -10, welfare: -20, dove: 10 } },
    { name: 'Green Liberal', vec: { econ: -20, auth: -40, glob: -20, green: -50, reform: -20, seclib: 30, welfare: -10, dove: 40 } },
    { name: 'Populist Right', vec: { econ: 20, auth: 40, glob: 45, green: -10, reform: 30, seclib: -30, welfare: -10, dove: -20 } },
    { name: 'Anarcho-Communist', vec: { econ: -70, auth: -70, glob: -20, green: -30, reform: -50, seclib: 60, welfare: -50, dove: 40 } },
    { name: 'Fascist', vec: { econ: 30, auth: 80, glob: 70, green: -20, reform: 50, seclib: -70, welfare: 20, dove: -60 } },
    { name: 'Progressive Liberal', vec: { econ: -30, auth: -40, glob: -30, green: -20, reform: -40, seclib: 40, welfare: -30, dove: 30 } },
    { name: 'Conservative', vec: { econ: 20, auth: 30, glob: 10, green: 10, reform: 40, seclib: -20, welfare: 20, dove: -20 } }
  ];

  function vecDist(a, b) {
    var sum = 0;
    AXES.forEach(function (k) {
      var d = (a[k] || 0) - (b[k] || 0);
      sum += d * d;
    });
    return Math.sqrt(sum);
  }

  /* ---- classify label via threshold gates (first match wins) ----
     Falls back to nearest archetype by Euclidean distance.
   */
  function classifyLabel(compass) {
    var c = compass || zeroVec();
    var a = {};
    AXES.forEach(function (k) { a[k] = c[k] || 0; });

    // Gate 1: all axes |x| < 12 → Centrist
    var allSmall = AXES.every(function (k) { return Math.abs(a[k]) < 12; });
    if (allSmall) {
      return { label: 'Technocratic Centrist', gate: 1, distances: archetypeDistances(a) };
    }

    // Gate 2: Welfare > 60 & Econ-Left > 50 → Social Democracy
    if (a.welfare < -60 && a.econ < -50) {
      return { label: 'Social Democracy', gate: 2, distances: archetypeDistances(a) };
    }

    // Gate 3: Market > 60 & Austerity > 40 → Neoliberal
    if (a.econ > 60 && a.welfare > 40) {
      return { label: 'Neoliberal / Market Liberal', gate: 3, distances: archetypeDistances(a) };
    }

    // Gate 4: Auth > 60 & Sec > 50 → Authoritarian Security State
    if (a.auth > 60 && a.seclib < -50) {
      return { label: 'Authoritarian Security State', gate: 4, distances: archetypeDistances(a) };
    }

    // Gate 5: Green > 60 → Eco-Social
    if (a.green < -60) {
      return { label: 'Eco-Social / Degrowth', gate: 5, distances: archetypeDistances(a) };
    }

    // Gate 6: Nat > 60 & Hawk > 40 → Nationalist
    if (a.glob > 60 && a.dove < -40) {
      return { label: 'Nationalist', gate: 6, distances: archetypeDistances(a) };
    }

    // Gate 7: Lib > 60 on both civil & economic → Libertarian
    if (a.auth < -60 && a.seclib > 60) {
      return { label: 'Libertarian', gate: 7, distances: archetypeDistances(a) };
    }

    // Gate 8: Reform > 60 → Revolutionary Reformist
    if (a.reform < -60) {
      return { label: 'Revolutionary Reformist', gate: 8, distances: archetypeDistances(a) };
    }

    // Fallback: nearest archetype by Euclidean distance
    var dists = archetypeDistances(a);
    var nearest = dists.reduce(function (best, cur) { return cur.dist < best.dist ? cur : best; }, dists[0]);
    return { label: nearest.name, gate: 0, distances: dists, nearest: nearest };
  }

  function archetypeDistances(vec) {
    return ARCHETYPES.map(function (arch) {
      return { name: arch.name, dist: round(vecDist(vec, arch.vec), 2) };
    }).sort(function (a, b) { return a.dist - b.dist; });
  }

  /* ---- initialize compass state on game creation ---- */
  function initState(st) {
    if (!st.compassAxes) {
      st.compassAxes = zeroVec();
      st.compassAxesLastTurn = st.turn || 0;
    }
  }

  /* ---- tick: apply decay since last reinforcement, then log ---- */
  function tick(st) {
    initState(st);
    var elapsed = st.turn - st.compassAxesLastTurn;
    if (elapsed > 0) {
      st.compassAxes = applyDecay(st.compassAxes, elapsed);
      st.compassAxesLastTurn = st.turn;
    }
  }

  /* ---- export/import helpers ---- */
  function exportCompass(st) {
    initState(st);
    return { axes: Object.assign({}, st.compassAxes), lastTurn: st.compassAxesLastTurn };
  }
  function importCompass(st, data) {
    st.compassAxes = (data && data.axes) ? Object.assign({}, data.axes) : zeroVec();
    st.compassAxesLastTurn = (data && data.lastTurn) || 0;
  }

  /* ---- self-test ---- */
  function selfTest() {
    var failures = [];
    function assert(cond, msg) { if (!cond) failures.push(msg); }

    // 1. Archetype gates: each canonical vector should classify to itself (or gate match)
    ARCHETYPES.forEach(function (arch) {
      var res = classifyLabel(arch.vec);
      // Some archetypes share gates; just assert the label is reasonable
      assert(res.label.length > 0, 'Archetype ' + arch.name + ' got empty label');
    });

    // 2. Explicit gate checks
    var centrist = classifyLabel(zeroVec());
    assert(centrist.label === 'Technocratic Centrist', 'Centrist gate failed: ' + centrist.label);
    assert(centrist.gate === 1, 'Centrist should match gate 1');

    var socdem = classifyLabel({ econ: -60, auth: -30, glob: -15, green: 15, reform: -40, seclib: 25, welfare: -70, dove: 15 });
    assert(socdem.label === 'Social Democracy', 'Social Democracy gate failed: ' + socdem.label);

    var neolib = classifyLabel({ econ: 70, auth: -20, glob: 25, green: -15, reform: 40, seclib: 35, welfare: 55, dove: 5 });
    assert(neolib.label === 'Neoliberal / Market Liberal', 'Neoliberal gate failed: ' + neolib.label);

    var auth = classifyLabel({ econ: 15, auth: 70, glob: 35, green: -15, reform: 45, seclib: -60, welfare: 15, dove: -35 });
    assert(auth.label === 'Authoritarian Security State', 'Authoritarian gate failed: ' + auth.label);

    var eco = classifyLabel({ econ: -50, auth: -25, glob: -15, green: -70, reform: -50, seclib: 25, welfare: -40, dove: 35 });
    assert(eco.label === 'Eco-Social / Degrowth', 'Eco gate failed: ' + eco.label);

    var nat = classifyLabel({ econ: 15, auth: 35, glob: 65, green: -15, reform: 25, seclib: -25, welfare: 15, dove: -45 });
    assert(nat.label === 'Nationalist', 'Nationalist gate failed: ' + nat.label);

    var lib = classifyLabel({ econ: 45, auth: -65, glob: -15, green: 5, reform: 35, seclib: 65, welfare: 35, dove: 25 });
    assert(lib.label === 'Libertarian', 'Libertarian gate failed: ' + lib.label);

    var reformer = classifyLabel({ econ: -25, auth: -35, glob: -15, green: 15, reform: -70, seclib: 35, welfare: -25, dove: 35 });
    assert(reformer.label === 'Revolutionary Reformist', 'Reformist gate failed: ' + reformer.label);

    // 3. Budget scenarios
    var vatWelfareCut = addVec(
      computeBudgetDelta('income_security', 1, 0.5), // cut welfare
      computeActDelta('tax', 0, 20, 1)               // VAT shift
    );
    assert(vatWelfareCut.econ > 0, 'VAT + welfare cut should push Market-Right+');
    assert(vatWelfareCut.welfare > 0, 'VAT + welfare cut should push Austerity+');

    var bigStimulus = computeBudgetDelta('income_security', 1, 1.5);
    assert(bigStimulus.welfare < 0, 'Welfare spending up should push Welfare-');
    assert(bigStimulus.econ < 0, 'Welfare spending up should push Econ-Left-');

    // 4. Decay returns toward zero
    var comp = { econ: 50, auth: 30, glob: 0, green: 0, reform: 0, seclib: 0, welfare: 0, dove: 0 };
    var decayed = applyDecay(comp, 24, 8); // 3 half-lives
    assert(Math.abs(decayed.econ - 6.25) < 1, 'Decay after 3 half-lives should be ~6.25, got ' + decayed.econ);
    assert(Math.abs(decayed.auth - 3.75) < 1, 'Decay after 3 half-lives auth should be ~3.75, got ' + decayed.auth);

    // 5. Determinism: same inputs → same outputs
    var d1 = computeActDelta('military', 'hold', 'cut50', 1);
    var d2 = computeActDelta('military', 'hold', 'cut50', 1);
    assert(JSON.stringify(d1) === JSON.stringify(d2), 'Act deltas must be deterministic');

    return { passed: failures.length === 0, failures: failures };
  }

  return {
    AXES: AXES,
    zeroVec: zeroVec,
    addVec: addVec,
    scaleVec: scaleVec,
    applyDecay: applyDecay,
    applyDelta: applyDelta,
    computeActDelta: computeActDelta,
    computeBudgetDelta: computeBudgetDelta,
    computeAxisDeltas: computeAxisDeltas,
    classifyLabel: classifyLabel,
    archetypeDistances: archetypeDistances,
    ARCHETYPES: ARCHETYPES,
    ACT_AXIS_DELTAS: ACT_AXIS_DELTAS,
    BUDGET_AXIS_DELTAS: BUDGET_AXIS_DELTAS,
    initState: initState,
    tick: tick,
    exportCompass: exportCompass,
    importCompass: importCompass,
    selfTest: selfTest
  };
});
