/* ============================================================================
   PoliSim-DBE vNext — campaign_state.js
   Continuous campaign schema/state machine (E7).
   One authoritative campaign object carries across era boundaries:
   2008 → 2015 report → 2016 → 2029 report → 2030 → endless.
   No reset of protected state at boundaries.
   ========================================================================== */
(function (root, factory) {
  var CS = factory(root);
  root.CAMPAIGN_STATE = CS;
  if (typeof module !== 'undefined' && module.exports) module.exports = CS;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var SCHEMA_VERSION = 2;

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ---- era configuration ---- */
  var ERAS = {
    gfc2008: { startYear: 2008, endYear: 2015, next: 'realign2016', reportAtEnd: true },
    realign2016: { startYear: 2016, endYear: 2029, next: 'dbe2030', reportAtEnd: true },
    dbe2030: { startYear: 2030, endYear: null, next: null, reportAtEnd: false }
  };

  /* ---- initialize continuous campaign shell on a new game ---- */
  function initCampaign(st, scenarioId, opts) {
    opts = opts || {};
    // Seed must be explicit (from scenario config or caller), never wall-clock.
    // createdAt is metadata only — never fed into simulation or RNG.
    var seed = opts.seed || st.seed || (scenarioId || 'gfc2008');
    st.campaign = {
      schemaVersion: SCHEMA_VERSION,
      seed: seed,
      createdAt: opts.createdAt || null, // metadata only; null in headless runs
      era: scenarioId || 'gfc2008',
      eraHistory: [],
      boundaries: [], // {era, turn, year, type: 'start'|'report'|'transition'}
      protectedStateHash: null
    };
    st.continuous = true;
    st.keepPlayingOnLoss = true; // vNext: always keep playing
    recordBoundary(st, 'start');
    updateProtectedHash(st);
    return st;
  }

  /* ---- hash of protected state for continuity audits (Rule H) ---- */
  function protectedHash(st) {
    var keys = ['pol', 'budget', 'sectors', 'det', 'approval', 'party',
      'legacyRepealed', 'legacyDisruption', 'linkSnap', 'campaignUsed',
      'campaignLastQuarter', 'misinfo', 'lobby', 'eventLog', 'eventsSeen', 'stmtFx'];
    var h = 2166136261;
    function feed(v) {
      var s = JSON.stringify(v);
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    }
    keys.forEach(function (k) { feed(st[k]); });
    return (h >>> 0).toString(16);
  }
  function updateProtectedHash(st) {
    if (st.campaign) st.campaign.protectedStateHash = protectedHash(st);
  }

  /* ---- boundary recording ---- */
  function recordBoundary(st, type, note) {
    if (!st.campaign) return;
    st.campaign.boundaries.push({
      era: st.campaign.era,
      turn: st.turn,
      year: st.year,
      quarter: st.quarter,
      type: type,
      note: note || '',
      hash: protectedHash(st)
    });
  }

  /* ---- report card generation at era end ---- */
  function generateReportCard(st) {
    if (!st.campaign) return null;
    var era = ERAS[st.campaign.era];
    var start = st.campaign.boundaries.filter(function (b) {
      return b.era === st.campaign.era && (b.type === 'start' || b.type === 'transition');
    })[0];
    // Automatic transitions occur on the first clock step of the next year,
    // before that period's macro update. The report summarizes the era just
    // completed, while the separate transition boundary keeps the actual date.
    var reportYear = era && era.endYear && st.year > era.endYear ? era.endYear : st.year;
    var reportTurn = era && era.endYear && st.year > era.endYear ? Math.max(0, st.turn - 1) : st.turn;
    var turnStart = start ? start.turn : 0;
    var report = {
      schemaVersion: SCHEMA_VERSION,
      era: st.campaign.era,
      turnStart: turnStart,
      turnEnd: reportTurn,
      yearStart: start ? start.year : st.year,
      yearEnd: reportYear,
      metrics: {
        gdp_level: st.gdp_level,
        debt_gdp: st.debt_gdp,
        unemployment: st.unemployment,
        sentiment: st.sentiment,
        legitimacy: st.legitimacy
      },
      // Era reports are scoped to their own completed turn interval. Copying
      // the cumulative arrays leaks earlier-era contests into later reports.
      elections: (st.elections || []).filter(function (e) {
        return e.turn >= turnStart && e.turn <= reportTurn;
      }),
      midterms: (st.midterms || []).filter(function (m) {
        return m.turn >= turnStart && m.turn <= reportTurn;
      }),
      actsEnacted: Object.keys(st.pol || {}).filter(function (k) {
        var ps = st.pol[k];
        return ps && ps.value !== (root.POLICY_DEFS || []).find(function (d) { return d.id === k; }).def;
      }),
      actsRepealed: (st.legacyRepealed ? Object.keys(st.legacyRepealed) : []),
      partyControl: {
        house: st.party.house,
        senate: st.party.senate,
        governors: st.party.governors,
        president: st.party.president
      },
      hash: protectedHash(st)
    };
    st.campaign.eraHistory.push(report);
    recordBoundary(st, 'report', 'Report card generated');
    return report;
  }

  /* ---- era transition: carry state into next era ---- */
  function transitionEra(st, nextScenarioId) {
    var nextEra = ERAS[nextScenarioId];
    if (!nextEra) return { ok: false, msg: 'Unknown next era: ' + nextScenarioId };

    // Generate report card for current era
    generateReportCard(st);

    var oldHash = protectedHash(st);
    var oldEra = st.campaign.era;

    // Activate next era content WITHOUT resetting protected state
    st.campaign.era = nextScenarioId;
    st.scenario = nextScenarioId;

    // Content pack events are loaded by the new scenario's realworld_events,
    // but we do NOT reinitialize: pol, budget, sectors, det, approval, party,
    // legacyRepealed, misinfo, lobby, history, etc.

    // Activate the next scenario's content-clock origin without rewinding or
    // restamping the canonical campaign date. The transition boundary must
    // record the actual activation year/quarter, not a scenario default.
    var sc = (root.SCENARIOS || {})[nextScenarioId];
    if (sc && sc.start) {
      st.clockYear = sc.start.clockYear || sc.start.year;
    }

    recordBoundary(st, 'transition',
      'Transition from ' + oldEra + ' to ' + nextScenarioId + '; protected state preserved.');

    var newHash = protectedHash(st);
    return {
      ok: true,
      msg: 'Transitioned to ' + nextScenarioId,
      continuityCheck: oldHash === newHash ? 'PASS' : 'WARN: protected state mutated',
      oldHash: oldHash,
      newHash: newHash
    };
  }

  /* ---- check if we are at an era boundary ---- */
  function checkBoundary(st) {
    if (!st.campaign) return null;
    var era = ERAS[st.campaign.era];
    if (!era) return null;
    if (era.endYear && st.year >= era.endYear && st.quarter >= 4) {
      return { atBoundary: true, next: era.next, action: era.reportAtEnd ? 'report_then_transition' : 'transition' };
    }
    return { atBoundary: false };
  }

  /* ---- power state enum ---- */
  var POWER_STATES = {
    GOVERNING: 'governing',
    OPPOSITION: 'opposition',
    DIVIDED_GOVERNMENT: 'divided_government',
    STATE_POWER: 'state_power'
  };

  function currentPowerState(st) {
    if (!st.party) return POWER_STATES.OPPOSITION;
    var hasPres = !!st.party.president;
    var hasHouse = st.party.house >= 218;
    var hasSenate = st.party.senate >= 51;
    if (hasPres) {
      if (!hasHouse || !hasSenate) return POWER_STATES.DIVIDED_GOVERNMENT;
      return POWER_STATES.GOVERNING;
    }
    return POWER_STATES.OPPOSITION;
  }

  /* ---- exports ---- */
  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    ERAS: ERAS,
    POWER_STATES: POWER_STATES,
    initCampaign: initCampaign,
    protectedHash: protectedHash,
    updateProtectedHash: updateProtectedHash,
    recordBoundary: recordBoundary,
    generateReportCard: generateReportCard,
    transitionEra: transitionEra,
    checkBoundary: checkBoundary,
    currentPowerState: currentPowerState
  };
});
