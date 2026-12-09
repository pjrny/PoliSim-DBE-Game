/* ============================================================================
   PoliSim-DBE vNext — states.js (E11 cadence-correct + candidate-aware)
   State-level layer for 50 states + DC.
   - State party baselines (synthetic/compact, labeled pending sourced import)
   - Governors, state metrics
   - Weighted national aggregation
   - State/regional events separate from Big-Cycle determinants

   Cadence-aware: tickStateEvents uses continuous hazard (not fixed per-turn).
   State-legislature elections use resolved statutory per-year keys.
   Governor elections use per-year resolved keys (once per race, not weekly).
   applyRegionalDecision provides real choices with one-time costs/effects.
   Candidate modifiers: Celebrity↔Expert score differential in governor races.
   ========================================================================== */
(function (root, factory) {
  var S = factory(root);
  root.STATES = S;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* deterministic PRNG: prefer shared helper, fallback to inline copy */
  function detRand(str) {
    if (root.DET_RAND && typeof root.DET_RAND.detRand === 'function') return root.DET_RAND.detRand(str);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  /* ---- time helpers (clock-aware, legacy fallback) ---- */
  function dtFrom(st) {
    return (st.currentPeriod && st.currentPeriod.dtYears) || (st.clock && st.clock.dtYears) || 0.25;
  }
  function elapsedNow(st) {
    return (st.elapsedYears !== undefined) ? st.elapsedYears : st.turn * 0.25;
  }
  function periodLabel(st) {
    if (st.clock && st.clock.periodStart) return st.clock.periodStart.slice(0, 10);
    return 'T' + st.turn;
  }

  var STATE_NAMES = [
    'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
    'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
    'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
    'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
    'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'
  ];

  var SYNTHETIC_BASELINES = {
    AL:{lean:-8, gov:'R', ev:9},  AK:{lean:-7, gov:'R', ev:3},  AZ:{lean:-2, gov:'D', ev:11},
    AR:{lean:-10, gov:'R', ev:6}, CA:{lean:+10, gov:'D', ev:54}, CO:{lean:+2, gov:'D', ev:10},
    CT:{lean:+6, gov:'D', ev:7},  DE:{lean:+5, gov:'D', ev:3},  FL:{lean:-3, gov:'R', ev:30},
    GA:{lean:-1, gov:'R', ev:16}, HI:{lean:+9, gov:'D', ev:4},  ID:{lean:-10, gov:'R', ev:4},
    IL:{lean:+6, gov:'D', ev:19}, IN:{lean:-7, gov:'R', ev:11}, IA:{lean:-3, gov:'R', ev:6},
    KS:{lean:-8, gov:'D', ev:6},  KY:{lean:-9, gov:'D', ev:8},  LA:{lean:-7, gov:'R', ev:8},
    ME:{lean:+3, gov:'D', ev:4},  MD:{lean:+8, gov:'D', ev:10}, MA:{lean:+9, gov:'D', ev:11},
    MI:{lean:+1, gov:'D', ev:15}, MN:{lean:+3, gov:'D', ev:10}, MS:{lean:-9, gov:'R', ev:6},
    MO:{lean:-7, gov:'R', ev:10}, MT:{lean:-8, gov:'R', ev:4},  NE:{lean:-9, gov:'R', ev:5},
    NV:{lean:+1, gov:'R', ev:6},  NH:{lean:+1, gov:'R', ev:4},  NJ:{lean:+5, gov:'D', ev:14},
    NM:{lean:+4, gov:'D', ev:5},  NY:{lean:+8, gov:'D', ev:28}, NC:{lean:-3, gov:'D', ev:16},
    ND:{lean:-10, gov:'R', ev:3}, OH:{lean:-4, gov:'R', ev:17}, OK:{lean:-10, gov:'R', ev:7},
    OR:{lean:+5, gov:'D', ev:8},  PA:{lean:+1, gov:'D', ev:19}, RI:{lean:+7, gov:'D', ev:4},
    SC:{lean:-7, gov:'R', ev:9},  SD:{lean:-10, gov:'R', ev:3}, TN:{lean:-8, gov:'R', ev:11},
    TX:{lean:-5, gov:'R', ev:40}, UT:{lean:-9, gov:'R', ev:6},  VT:{lean:+8, gov:'R', ev:3},
    VA:{lean:+3, gov:'D', ev:13}, WA:{lean:+7, gov:'D', ev:12}, WV:{lean:-10, gov:'R', ev:4},
    WI:{lean:-1, gov:'D', ev:10}, WY:{lean:-10, gov:'R', ev:3}, DC:{lean:+10, gov:'D', ev:3}
  };

  var STATE_METRICS = ['unemployment', 'median_income', 'poverty_rate', 'insured_rate', 'high_school_grad'];

  function makeState(id) {
    var base = SYNTHETIC_BASELINES[id] || { lean: 0, gov: 'I', ev: 3 };
    var houseSeats = (root.ELECTORAL_COLLEGE && root.ELECTORAL_COLLEGE.HOUSE_SEATS_2020)
      ? (root.ELECTORAL_COLLEGE.HOUSE_SEATS_2020[id] || 0)
      : Math.max(0, base.ev - 2);
    return {
      id: id,
      name: id,
      lean: base.lean,
      governorParty: base.gov,
      electoralVotes: base.ev,
      houseSeats: houseSeats,
      metrics: {
        unemployment: 4.0 + (detRand('state:metric:unemp:' + id) - 0.5) * 3,
        median_income: 55000 + (detRand('state:metric:income:' + id) - 0.5) * 20000,
        poverty_rate: 12 + (detRand('state:metric:poverty:' + id) - 0.5) * 6,
        insured_rate: 90 + (detRand('state:metric:insured:' + id) - 0.5) * 8,
        high_school_grad: 88 + (detRand('state:metric:grad:' + id) - 0.5) * 5
      },
      events: [],
      // Per-year resolved election keys (replace turn-based lastElectionTurn / lastLegElectionTurn)
      resolvedGovElections: {},
      resolvedLegElections: {},
      // vNext: state legislature composition (simplified)
      legislature: { upperR: 20, upperD: 15, lowerR: 50, lowerD: 50 }
    };
  }

  /* ---- initialize all 51 states on game state ---- */
  function initStates(st) {
    st.states = {};
    STATE_NAMES.forEach(function (id) { st.states[id] = makeState(id); });
    if (st.playerParty === 'N' && st.party && st.party.governors > 0) {
      STATE_NAMES.filter(function (id) { return id !== 'DC'; }).sort(function (a, b) {
        return Math.abs(st.states[a].lean) - Math.abs(st.states[b].lean) || a.localeCompare(b);
      }).slice(0, st.party.governors).forEach(function (id) { st.states[id].governorParty = 'N'; });
    }
    st.stateEvents = [];
    st.stateElections = { governors: [], legislatures: [] };
    return st;
  }

  /* ---- national aggregation from state metrics ---- */
  function aggregateNational(st) {
    if (!st.states) return null;
    var ids = Object.keys(st.states);
    var out = {};
    STATE_METRICS.forEach(function (m) {
      var sum = 0, wsum = 0;
      ids.forEach(function (id) {
        var s = st.states[id];
        var w = s.electoralVotes;
        sum += s.metrics[m] * w;
        wsum += w;
      });
      out[m] = wsum ? round(sum / wsum, 2) : 0;
    });
    out.governorsR = ids.filter(function (id) { return st.states[id].governorParty === 'R'; }).length;
    out.governorsD = ids.filter(function (id) { return st.states[id].governorParty === 'D'; }).length;
    out.leanIndex = round(ids.reduce(function (a, id) { return a + st.states[id].lean; }, 0) / ids.length, 2);
    out.stateSentiment = round(ids.reduce(function (a, id) {
      var s = st.states[id];
      var w = s.electoralVotes;
      var localSent = 50 + (s.metrics.insured_rate - 85) * 1.5 - (s.metrics.unemployment - 4) * 2;
      return a + clamp(localSent, 0, 100) * w;
    }, 0) / (ids.reduce(function (a, id) { return a + st.states[id].electoralVotes; }, 0) || 1), 2);
    return out;
  }

  /* ---- regional events ---- */
  var REGIONAL_EVENTS = [
    { id: 'natural_disaster', name: 'Natural Disaster', regions: ['Gulf','West'], effect: { sentiment: -2, unemployment: 0.5 } },
    { id: 'tech_boom', name: 'Tech Boom', regions: ['West','Northeast'], effect: { median_income: 2000, lean: +0.3 } },
    { id: 'factory_closure', name: 'Factory Closure', regions: ['Midwest','South'], effect: { unemployment: 0.8, lean: -0.2 } },
    { id: 'energy_boom', name: 'Energy Boom', regions: ['Mountain','South'], effect: { median_income: 1500, lean: -0.2 } }
  ];

  var HAZARD_LAMBDA = -4 * Math.log(0.95);

  function tickStateEvents(st, items) {
    if (!st.states) return;
    var dt = dtFrom(st);
    var p = 1 - Math.exp(-HAZARD_LAMBDA * dt);
    var seed = (st.scenario || 'gfc2008') + ':' + st.turn + ':' + (st.clock ? st.clock.periodIndex : st.turn);
    var draw = detRand(seed + ':stateevents');
    if (draw < p) {
      var evIdx = Math.floor(detRand(seed + ':evpick') * REGIONAL_EVENTS.length);
      var ev = REGIONAL_EVENTS[evIdx];
      items.push('🗺️ REGIONAL EVENT — ' + ev.name + ' in ' + ev.regions.join(', ') + '.');
      var rec = {
        turn: st.turn,
        elapsed: elapsedNow(st),
        event: ev,
        resolved: false,
        decision: null,
        periodLabel: periodLabel(st)
      };
      st.stateEvents.push(rec);
      applyRegionalEventToStates(st, ev, seed);
    }
  }

  function applyRegionalEventToStates(st, ev, seed) {
    if (!st.states || !ev) return;
    var regionMap = {
      'Gulf': ['AL','FL','LA','MS','TX'],
      'West': ['CA','OR','WA','NV','AZ','HI','AK'],
      'Northeast': ['ME','NH','VT','MA','RI','CT','NY','NJ','PA'],
      'Midwest': ['OH','MI','IN','IL','WI','MN','IA','MO','ND','SD','NE','KS'],
      'South': ['VA','NC','SC','GA','KY','TN','AR','LA','MS','AL','FL','TX','OK','WV','MD','DE','DC'],
      'Mountain': ['MT','ID','WY','NV','UT','CO','AZ','NM']
    };
    var affected = {};
    (ev.regions || []).forEach(function (r) {
      (regionMap[r] || []).forEach(function (id) { affected[id] = true; });
    });
    Object.keys(affected).forEach(function (id) {
      var s = st.states[id];
      if (!s) return;
      var r = detRand(seed + ':statefx:' + id);
      if (ev.effect.unemployment) {
        s.metrics.unemployment = round(s.metrics.unemployment + ev.effect.unemployment * (0.8 + r * 0.4), 2);
      }
      if (ev.effect.median_income) {
        s.metrics.median_income = round(s.metrics.median_income + ev.effect.median_income * (0.8 + r * 0.4), 0);
      }
      if (ev.effect.lean) {
        s.lean = round(s.lean + ev.effect.lean * (0.8 + r * 0.4), 2);
      }
    });
  }

  function applyRegionalDecision(st, stateCode, decisionId) {
    if (!st.states || !st.states[stateCode]) return { ok: false, msg: 'Unknown state ' + stateCode };
    var activeEvent = null;
    for (var i = st.stateEvents.length - 1; i >= 0; i--) {
      if (!st.stateEvents[i].resolved) { activeEvent = st.stateEvents[i]; break; }
    }
    if (!activeEvent) return { ok: false, msg: 'No active regional event to decide.' };

    var s = st.states[stateCode];
    var ev = activeEvent.event;
    var result = { ok: true, state: stateCode, decision: decisionId, event: ev.id, costs: {}, effects: {} };
    var now = elapsedNow(st);
    var label = periodLabel(st);

    switch (decisionId) {
      case 'support_relief':
        result.costs.pc = 3;
        result.costs.funds = 5;
        if (st.pc < result.costs.pc) return { ok: false, msg: 'Not enough PC for relief operation.' };
        if (st.funds < result.costs.funds) return { ok: false, msg: 'Not enough funds for relief operation.' };
        st.pc -= result.costs.pc;
        st.funds -= result.costs.funds;
        s.metrics.unemployment = round(Math.max(2, s.metrics.unemployment - 0.3), 2);
        s.metrics.poverty_rate = round(Math.max(3, s.metrics.poverty_rate - 0.2), 2);
        st.legitimacy = clamp(st.legitimacy + 1, 0, 100);
        result.effects = { unemployment: -0.3, poverty_rate: -0.2, legitimacy: +1 };
        break;
      case 'local_reject':
        s.metrics.unemployment = round(s.metrics.unemployment + 0.2, 2);
        s.lean = round(s.lean - 0.1, 2);
        st.sentiment = clamp(st.sentiment - 0.5, 0, 100);
        result.effects = { unemployment: +0.2, lean: -0.1, sentiment: -0.5 };
        break;
      case 'fiscal_intervention':
        result.costs.pc = 6;
        result.costs.funds = 15;
        if (st.pc < result.costs.pc) return { ok: false, msg: 'Not enough PC for fiscal intervention.' };
        if (st.funds < result.costs.funds) return { ok: false, msg: 'Not enough funds for fiscal intervention.' };
        st.pc -= result.costs.pc;
        st.funds -= result.costs.funds;
        s.metrics.unemployment = round(Math.max(2, s.metrics.unemployment - 0.6), 2);
        s.metrics.median_income = round(s.metrics.median_income + 800, 0);
        s.metrics.insured_rate = clamp(s.metrics.insured_rate + 0.5, 0, 100);
        st.legitimacy = clamp(st.legitimacy + 0.5, 0, 100);
        result.effects = { unemployment: -0.6, median_income: +800, insured_rate: +0.5, legitimacy: +0.5 };
        break;
      default:
        return { ok: false, msg: 'Unknown decision ' + decisionId + '. Choose support_relief, local_reject, or fiscal_intervention.' };
    }

    activeEvent.resolved = true;
    activeEvent.decision = decisionId;
    s.events.push({
      turn: st.turn, elapsed: now, type: ev.id, delta: result.effects,
      decision: decisionId, periodLabel: label
    });
    st.pendingLog.push('Regional decision: ' + stateCode + ' chose ' + decisionId + ' for ' + ev.name +
      ' (costs: ' + JSON.stringify(result.costs) + ', effects: ' + JSON.stringify(result.effects) + ').');
    return result;
  }

  /* ---- regular governor-election calendar ----
     NH and VT elect every two years; NJ/VA use the year after a presidential
     election; KY/LA/MS use the following odd year. Eleven states use the
     presidential cycle; the remaining states use the midterm cycle. */
  function isGovernorElectionYear(year, stateId) {
    if (stateId === 'DC') return false;
    if (stateId === 'NH' || stateId === 'VT') return year % 2 === 0;
    if (stateId === 'NJ' || stateId === 'VA') return year % 4 === 1;
    if (stateId === 'KY' || stateId === 'LA' || stateId === 'MS') return year % 4 === 3;
    var presidentialCycle = ['DE','IN','MO','MT','NC','ND','UT','WA','WV'];
    if (presidentialCycle.indexOf(stateId) >= 0) return year % 4 === 0;
    return year % 4 === 2;
  }

  /* First Tuesday after the first Monday in November, resolved to the exact
     canonical period. Works for even-year federal and odd-year governor races. */
  function isNovemberElectionPeriod(st) {
    if (!st || !st.clock || !root.TIME_KERNEL || !st._calendar) return !st || st.quarter === 4;
    var d = new Date(Date.UTC(st.year, 10, 1, 12, 0, 0, 0));
    var daysUntilMonday = d.getUTCDay() === 1 ? 0 : (8 - d.getUTCDay()) % 7;
    d.setUTCDate(1 + daysUntilMonday + 1);
    var p = root.TIME_KERNEL.findPeriod(st._calendar, d.toISOString());
    return !!(p && p.periodIndex === st.clock.periodIndex);
  }

  function runGovernorElections(st) {
    if (!st.states || !isNovemberElectionPeriod(st)) return [];
    var C = root.CANDIDATES;
    var year = st.year;
    var pair = null;
    if (C && typeof C.prepareRaceCandidates === 'function') {
      pair = C.prepareRaceCandidates(st, 'governor', year);
    }
    var candMod = 0;
    if (C && pair) candMod = C.candidateModifier(pair.D, pair.R, 'governor');

    var results = [];
    Object.keys(st.states).forEach(function (id) {
      var s = st.states[id];
      if (!isGovernorElectionYear(st.year, id)) return;
      // Per-year resolved key: ensure once per actual race, not per weekly period
      s.resolvedGovElections = s.resolvedGovElections || {};
      var key = String(st.year);
      if (s.resolvedGovElections[key]) return;

      var outcome = simulateStateRace(st, id, 'governor', candMod, pair);
      s.governorParty = outcome.winner;
      s.resolvedGovElections[key] = true;
      // Migrate legacy field if present (backward compat)
      if (s.lastElectionTurn !== undefined) delete s.lastElectionTurn;

      var rec = { state: id, winner: outcome.winner, margin: outcome.margin, year: st.year, turn: st.turn };
      if (pair && pair.D && pair.R) {
        rec.candidateD = pair.D.id;
        rec.candidateR = pair.R.id;
        if (pair.N) rec.candidateN = pair.N.id;
        rec.candidateMod = round(outcome.candidateMod || 0, 3);
      }
      results.push(rec);
    });
    if (results.length && st.party) {
      var playerParty = st.playerParty || (st.dualTrack ? 'N' : 'D');
      st.party.governors = Object.keys(st.states).filter(function (id) {
        return id !== 'DC' && st.states[id].governorParty === playerParty;
      }).length;
    }
    return results;
  }

  /* ---- simulate a state-level race ---- */
  function simulateStateRace(st, stateId, raceType, candidateMod, pair) {
    var s = st.states[stateId];
    if (!s) return { winner: 'R', margin: 5 };
    var base = s.lean;
    var mood = (st.sentiment - 50) / 10;
    var coattails = 0;
    if (raceType === 'governor' && (st.year % 4 === 0)) {
      coattails = st.party.president ? 2 : -2;
    }
    var party = st.playerParty || (st.dualTrack ? 'N' : 'D');
    if (party === 'N') {
      var establishment = base >= 0 ? 'D' : 'R';
      var modN = 0;
      if (pair && pair.N && pair[establishment] && root.CANDIDATES) {
        modN = root.CANDIDATES.candidateModifier(pair.N, pair[establishment], raceType);
      }
      var approval = root.ENGINE && root.ENGINE.weightedApproval ? root.ENGINE.weightedApproval(st) : 50;
      var organization = ((st.party && st.party.governors) || 0) / 50 * 5;
      var scores = { D: Math.max(0, base), R: Math.max(0, -base) };
      scores.N = (approval - 50) / 4 + mood + coattails + organization + modN;
      var ranked = ['D','R','N'].sort(function (a, b) { return scores[b] - scores[a] || ['D','R','N'].indexOf(a) - ['D','R','N'].indexOf(b); });
      return {
        winner: ranked[0], margin: Math.abs(round(scores[ranked[0]] - scores[ranked[1]], 1)),
        candidateMod: round(modN, 3), scores: scores
      };
    }
    var mod = candidateMod || 0;
    var direction = party === 'R' ? -1 : 1;
    var total = base + direction * (mood + coattails) + mod;
    var winner = total >= 0 ? 'D' : 'R';
    return { winner: winner, margin: Math.abs(round(total, 1)), candidateMod: round(mod, 3) };
  }

  /* ---- state legislature election ----
     Ensure ONE election per statutory year using resolved per-year keys,
     not turn-level dedup that fails at weekly/monthly cadence.
   */
  function runStateLegislatureElections(st) {
    if (!st.states) return [];
    var isEvenYear = (st.year % 2 === 0);
    if (!isEvenYear || !isNovemberElectionPeriod(st)) return [];

    var results = [];
    var yearKey = String(st.year);
    Object.keys(st.states).forEach(function (id) {
      var s = st.states[id];
      s.resolvedLegElections = s.resolvedLegElections || {};
      // Skip if already held this statutory year
      if (s.resolvedLegElections[yearKey]) return;
      var swing = (st.sentiment - 50) / 20 + (detRand('state:leg-swing:' + id + ':' + st.year) - 0.5) * 2;
      var totalSeats = s.legislature.upperR + s.legislature.upperD;
      var shift = Math.round(swing * totalSeats * 0.05);
      s.legislature.upperR = clamp(s.legislature.upperR - shift, 0, totalSeats);
      s.legislature.upperD = clamp(s.legislature.upperD + shift, 0, totalSeats);
      var totalL = s.legislature.lowerR + s.legislature.lowerD;
      var shiftL = Math.round(swing * totalL * 0.05);
      s.legislature.lowerR = clamp(s.legislature.lowerR - shiftL, 0, totalL);
      s.legislature.lowerD = clamp(s.legislature.lowerD + shiftL, 0, totalL);
      s.resolvedLegElections[yearKey] = true;
      // Migrate legacy field if present (backward compat)
      if (s.lastLegElectionTurn !== undefined) delete s.lastLegElectionTurn;
      results.push({ state: id, swing: swing, year: st.year, turn: st.turn });
    });
    return results;
  }

  /* ---- exports ---- */
  return {
    STATE_NAMES: STATE_NAMES,
    SYNTHETIC_BASELINES: SYNTHETIC_BASELINES,
    STATE_METRICS: STATE_METRICS,
    REGIONAL_EVENTS: REGIONAL_EVENTS,
    initStates: initStates,
    aggregateNational: aggregateNational,
    tickStateEvents: tickStateEvents,
    applyRegionalDecision: applyRegionalDecision,
    runGovernorElections: runGovernorElections,
    runStateLegislatureElections: runStateLegislatureElections,
    simulateStateRace: simulateStateRace,
    isGovernorElectionYear: isGovernorElectionYear,
    isNovemberElectionPeriod: isNovemberElectionPeriod,
    makeState: makeState
  };
});
