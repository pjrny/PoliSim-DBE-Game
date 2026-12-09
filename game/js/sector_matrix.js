/* ============================================================================
   PoliSim-DBE vNext — Sector Ownership Matrix (4-state)
   Private / Regulated-Private / Public-Cooperative / State
   Transitions via Acts with resistance cost; each state shifts compass axes.
   Browser (window.SECTOR_MATRIX) + Node (module.exports) UMD dual-mode.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.SECTOR_MATRIX = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ---- 4 ownership states ---- */
  var STATES = ['private', 'regulated', 'public', 'state'];
  var STATE_INDEX = { private: 0, regulated: 1, public: 2, state: 3 };

  /* ---- default sectors ---- */
  var SECTORS = [
    { id: 'energy', name: 'Energy', defaultState: 'private', resistance: { private: 2, regulated: 3, public: 5, state: 8 } },
    { id: 'healthcare', name: 'Healthcare', defaultState: 'regulated', resistance: { private: 5, regulated: 2, public: 3, state: 6 } },
    { id: 'finance', name: 'Finance', defaultState: 'private', resistance: { private: 2, regulated: 2, public: 6, state: 7 } },
    { id: 'telecom', name: 'Telecommunications', defaultState: 'regulated', resistance: { private: 4, regulated: 2, public: 4, state: 5 } },
    { id: 'transport', name: 'Transport', defaultState: 'regulated', resistance: { private: 3, regulated: 2, public: 3, state: 4 } },
    { id: 'education', name: 'Education', defaultState: 'public', resistance: { private: 6, regulated: 3, public: 2, state: 4 } },
    { id: 'housing', name: 'Housing', defaultState: 'private', resistance: { private: 2, regulated: 3, public: 4, state: 5 } },
    { id: 'media', name: 'Media', defaultState: 'private', resistance: { private: 2, regulated: 3, public: 5, state: 7 } }
  ];

  /* ---- axis delta per state (relative to private=0) ---- */
  var STATE_AXIS_DELTA = {
    private:    { econ: 5, auth: -2, green: 0, reform: 5, seclib: 2, welfare: 5, dove: 0 },
    regulated:  { econ: 2, auth: 0, green: 1, reform: 2, seclib: 0, welfare: 2, dove: 1 },
    public:     { econ: -3, auth: 1, green: 2, reform: -2, seclib: -1, welfare: -3, dove: 2 },
    state:      { econ: -6, auth: 4, green: 1, reform: -4, seclib: -3, welfare: -5, dove: -1 }
  };

  var SECTOR_MAP = {};
  SECTORS.forEach(function (s) { SECTOR_MAP[s.id] = s; });

  /* ---- initialize state ---- */
  function initState(st) {
    if (!st.sectorOwnership) st.sectorOwnership = {};
    SECTORS.forEach(function (s) {
      if (!st.sectorOwnership[s.id]) st.sectorOwnership[s.id] = s.defaultState;
    });
  }

  /* ---- transition cost in Political Capital ---- */
  function transitionCost(st, sectorId, toState) {
    initState(st);
    var sec = SECTOR_MAP[sectorId];
    if (!sec) return { ok: false, msg: 'Unknown sector.' };
    if (!STATE_INDEX.hasOwnProperty(toState)) return { ok: false, msg: 'Unknown ownership state: ' + toState };
    var fromState = st.sectorOwnership[sectorId];
    if (fromState === toState) return { ok: false, msg: sec.name + ' is already ' + toState + '.' };

    var steps = Math.abs(STATE_INDEX[toState] - STATE_INDEX[fromState]);
    var baseCost = sec.resistance[toState] || 3;
    var cost = baseCost * steps;

    // constituency opposition: if states.js lean exists, add resistance
    var opposition = 0;
    if (root.STATES && root.STATES.lean && root.STATES.lean[sectorId]) {
      var lean = root.STATES.lean[sectorId];
      opposition = Math.abs((lean[toState] || 0) - (lean[fromState] || 0));
    }
    cost += opposition;

    return { ok: true, cost: Math.round(cost), from: fromState, to: toState, sector: sec };
  }

  /* ---- attempt transition ---- */
  function transition(st, sectorId, toState) {
    initState(st);
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: sector transitions are executive Acts.' };
    }
    var tc = transitionCost(st, sectorId, toState);
    if (!tc.ok) return tc;
    if (st.pc < tc.cost) return { ok: false, msg: 'Not enough Political Capital (need ' + tc.cost + ', have ' + Math.floor(st.pc) + ').' };

    st.pc -= tc.cost;
    var oldState = st.sectorOwnership[sectorId];
    st.sectorOwnership[sectorId] = toState;

    // voter group drift from constituency backlash
    var vg = root.VOTER_GROUPS || {};
    var GROUP_IDS = vg.weights ? Object.keys(vg.weights) : [];
    var back = {};
    if (toState === 'state' && oldState === 'private') {
      GROUP_IDS.forEach(function (g) { back[g] = g === 'capitalists' ? -3 : (g === 'workers' ? 1 : 0); });
    } else if (toState === 'private' && oldState === 'public') {
      GROUP_IDS.forEach(function (g) { back[g] = g === 'capitalists' ? 2 : (g === 'workers' ? -1 : 0); });
    }
    if (Object.keys(back).length && st.groupQueue) {
      st.groupQueue.push({ delta: back, remaining: 2, total: 2 });
    }

    st.pendingLog.push('Sector: ' + tc.sector.name + ' ownership ' + oldState + ' → ' + toState + ' (−' + tc.cost + ' PC).');
    return { ok: true, msg: tc.sector.name + ' → ' + toState + ' (−' + tc.cost + ' PC)' };
  }

  /* ---- compute compass axis delta from current ownership profile ---- */
  function ownershipCompassDelta(st) {
    initState(st);
    var total = { econ: 0, auth: 0, green: 0, reform: 0, seclib: 0, welfare: 0, dove: 0 };
    SECTORS.forEach(function (s) {
      var state = st.sectorOwnership[s.id] || s.defaultState;
      var delta = STATE_AXIS_DELTA[state];
      if (delta) {
        Object.keys(delta).forEach(function (k) {
          total[k] = (total[k] || 0) + delta[k];
        });
      }
    });
    // normalize to [-100,100]
    Object.keys(total).forEach(function (k) {
      total[k] = clamp(total[k], -100, 100);
    });
    return total;
  }

  /* ---- export/import ---- */
  function exportOwnership(st) {
    initState(st);
    return Object.assign({}, st.sectorOwnership);
  }
  function importOwnership(st, data) {
    st.sectorOwnership = data ? Object.assign({}, data) : {};
    SECTORS.forEach(function (s) {
      if (!st.sectorOwnership[s.id]) st.sectorOwnership[s.id] = s.defaultState;
    });
  }

  /* ---- self-test ---- */
  function selfTest() {
    var failures = [];
    function assert(cond, msg) { if (!cond) failures.push(msg); }

    // 1. Default states
    var st = { turn: 0, pc: 100, sectorOwnership: {} };
    initState(st);
    assert(st.sectorOwnership.healthcare === 'regulated', 'Healthcare default should be regulated');
    assert(st.sectorOwnership.education === 'public', 'Education default should be public');
    assert(st.sectorOwnership.energy === 'private', 'Energy default should be private');

    // 2. Transition cost increases with distance
    var tc1 = transitionCost(st, 'energy', 'regulated');
    var tc2 = transitionCost(st, 'energy', 'state');
    assert(tc2.cost > tc1.cost, 'State transition should cost more than regulated');

    // 3. Transition succeeds with enough PC
    st.pendingLog = [];
    st.groupQueue = [];
    var r = transition(st, 'energy', 'regulated');
    assert(r.ok, 'Energy → regulated should succeed: ' + (r.msg || ''));
    assert(st.sectorOwnership.energy === 'regulated', 'Energy should now be regulated');
    assert(st.pc === 100 - tc1.cost, 'PC should be deducted');

    // 4. Duplicate transition fails
    var r2 = transition(st, 'energy', 'regulated');
    assert(!r2.ok, 'Duplicate transition should fail');

    // 4b. Executive API must enforce opposition even without the UI
    st.party = { president: false };
    var pcBeforeOpposition = st.pc;
    var blocked = transition(st, 'energy', 'public');
    assert(!blocked.ok, 'Opposition must not transition sector ownership');
    assert(st.pc === pcBeforeOpposition && st.sectorOwnership.energy === 'regulated', 'Blocked transition must not mutate PC or ownership');
    delete st.party;

    // 5. Compass delta shifts with ownership
    var before = ownershipCompassDelta({ sectorOwnership: { energy: 'private' } });
    var after = ownershipCompassDelta({ sectorOwnership: { energy: 'state' } });
    assert(after.econ < before.econ, 'State ownership should push Econ-Left-');
    assert(after.auth > before.auth, 'State ownership should push Auth+');

    // 6. Determinism
    var d1 = ownershipCompassDelta(st);
    var d2 = ownershipCompassDelta(st);
    assert(JSON.stringify(d1) === JSON.stringify(d2), 'Ownership compass must be deterministic');

    return { passed: failures.length === 0, failures: failures };
  }

  return {
    STATES: STATES,
    SECTORS: SECTORS,
    STATE_AXIS_DELTA: STATE_AXIS_DELTA,
    initState: initState,
    transitionCost: transitionCost,
    transition: transition,
    ownershipCompassDelta: ownershipCompassDelta,
    exportOwnership: exportOwnership,
    importOwnership: importOwnership,
    selfTest: selfTest
  };
});
