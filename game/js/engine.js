/* ============================================================================
   PoliSim-DBE — engine.js  (v0.3)
   Pure simulation logic. No DOM access. Works in browser (window.ENGINE)
   and in Node (module.exports) for testing.
   ========================================================================== */
(function (root, factory) {
  var E = factory(root);
  root.ENGINE = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var H = root.HISTORY;
  var POLICIES = root.POLICY_DEFS;
  var VG = root.VOTER_GROUPS;
  var EV = root.EVENTS;
  var BUDGET = root.BUDGET_CATS || [];
  var SECTORS = root.NEW_SECTORS || [];
  var NETDEF = root.NETWORK_DEF || [];
  var SCENARIOS = root.SCENARIOS || null;
  var REALWORLD_EVENTS = root.REALWORLD_EVENTS || null;
  var TK = root.TIME_KERNEL || null;
  var MV1 = root.MACRO_V1 || null;
  var STRUCTURAL = root.STRUCTURAL_CALIBRATION || {
    revenueCycle: { unemploymentElasticity: 0.7302790768138665, unemploymentBenchmark: 5.5, maxLoss: 3, maxGain: 1.5 },
    homelessnessStock: { equilibrium: 560, kappa: 0.25, cycleFlow: 2.1, rentEquilibrium: 40 },
    overdoseStock: { equilibriumBase: 36000, equilibriumAnnualDrift: 2500, kappa: 0.8 },
    medianIncome: { baseTrend: 0.95, growthCoeff: 0.5 }
  };

  /* ---- canonical calendar helpers ---- */
  function ctxOf(st) {
    var p = st && st.currentPeriod;
    var dt = (p && p.dtYears) || (st && st.clock && st.clock.dtYears) || 0.25;
    return {
      dtYears: dt,
      periodStart: (p && p.periodStart) || (st && st.clock && st.clock.periodStart) || '',
      periodEnd: (p && p.periodEnd) || (st && st.clock && st.clock.periodEnd) || ''
    };
  }
  function dtOf(st) { return ctxOf(st).dtYears; }
  function qScale(st) { return dtOf(st) * 4; }
  function calendarOf(st) { return st && (st._calendar || (st.clock && st.clock.calendar)); }
  function prepareCalendar(calendar) {
    if (!calendar) return null;
    var elapsed = 0;
    calendar.forEach(function (p) { p.elapsedYears = elapsed; elapsed += p.dtYears; });
    return calendar;
  }
  function firstPlayPeriodIndex(st) {
    if (st && st.clock && st.clock.firstPlayPeriodIndex !== undefined) return st.clock.firstPlayPeriodIndex;
    return st && st.clockYear && st.year !== st.clockYear ? 1 : 0;
  }
  function periodIndexForTurn(st, t) {
    if (t <= 0) return 0;
    return t + (st.clock.turnOffset !== undefined ? st.clock.turnOffset : firstPlayPeriodIndex(st) - 1);
  }
  function periodForTurn(st, t) {
    var cal = calendarOf(st);
    if (!cal || !st.clock) return null;
    return cal[periodIndexForTurn(st, t)] || null;
  }
  function turnForPeriodIndex(st, idx) {
    return Math.max(1, idx - (st.clock.turnOffset !== undefined ? st.clock.turnOffset : firstPlayPeriodIndex(st) - 1));
  }
  function syncClock(st) {
    if (!st.clock || !TK) return;
    var cal = calendarOf(st);
    var p = periodForTurn(st, st.turn) || cal[cal.length - 1];
    if (!p) return;
    st.currentPeriod = p;
    st.clock.periodIndex = p.periodIndex;
    st.clock.periodStart = p.periodStart;
    st.clock.periodEnd = p.periodEnd;
    st.clock.dtYears = p.dtYears;
    st.elapsedYears = p.elapsedYears || 0;
    st.year = TK.periodToLegacyClock(p).year;
    st.quarter = TK.periodToLegacyClock(p).quarter;
  }

  /* ---- scenario helpers (v0.4) ---- */
  function scenarioOf(st) {
    if (st && st.scenario && SCENARIOS && SCENARIOS[st.scenario]) return SCENARIOS[st.scenario];
    return null;
  }
  function scenarioStart(sc) {
    if (sc.start) return sc.start;
    return (EV.start && EV.start.turn !== undefined) ? EV.start : null;
  }
  function scenarioEvent(sc) {
    var evId = (sc && sc.event) || 'gfc';
    return (EV[evId] && EV[evId].shocks) ? EV[evId] : (EV.gfc || { shocks: {}, unempShock: {}, outlayShock: {} });
  }
  function clockYearOf(st) {
    var sc = scenarioOf(st), s = sc ? scenarioStart(sc) : EV.start;
    return (s && (s.clockYear || s.year)) || 2008;
  }
  function turnToYear(st, t) {
    var p = st && st.clock ? periodForTurn(st, t) : null;
    if (p) return TK.periodToLegacyClock(p).year;
    return clockYearOf(st) + Math.floor((t - 1) / 4);
  }
  function turnToQuarter(st, t) {
    var p = st && st.clock ? periodForTurn(st, t) : null;
    if (p) return TK.periodToLegacyClock(p).quarter;
    return ((t - 1) % 4) + 1;
  }

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  var POLICY_MAP = {};
  POLICIES.forEach(function (p) { POLICY_MAP[p.id] = p; });
  var GROUP_IDS = Object.keys(VG.weights);
  var DET_IDS = ['education', 'innovation', 'competitiveness', 'military', 'trade', 'output', 'fincenter', 'reserve_fx'];
  var NOM_GDP_2008 = 14608.209; // FRED GDP 2008 — budget baselines are $bn of this year

  function getOption(def, val) {
    for (var i = 0; i < def.options.length; i++) if (def.options[i].id === val) return def.options[i];
    return def.options[0];
  }
  function optionLag(def, val) {
    if (def.kind === 'slider') return def.lag;
    var o = getOption(def, val);
    return o.lag || def.lag;
  }

  /* ---- statutory election dates mapped to calendar periods ---- */
  function generalElectionISO(year) {
    // First Tuesday after the first Monday in November (never Nov 1).
    var d = new Date(Date.UTC(year, 10, 1, 12, 0, 0, 0));
    var day = d.getUTCDay();
    var daysUntilMonday = day === 1 ? 0 : (8 - day) % 7;
    d.setUTCDate(1 + daysUntilMonday + 1);
    return d.toISOString();
  }
  function turnForDate(st, iso) {
    if (!st || !st.clock || !TK) return null;
    var p = TK.findPeriod(calendarOf(st), iso);
    return p ? turnForPeriodIndex(st, p.periodIndex) : null;
  }
  function electionYears(st) {
    var sc = scenarioOf(st), base = clockYearOf(st);
    var e0 = (sc && sc.electionStart) || EV.electionStart || 20;
    var m0 = (sc && sc.midtermStart) || EV.midtermStart || 12;
    return {
      presidential: base + Math.floor((e0 - 1) / 4),
      midterm: base + Math.floor((m0 - 1) / 4),
      general: base % 2 === 0 ? base : base + 1
    };
  }
  function electConsts(st) {
    var sc = scenarioOf(st);
    return {
      E0: ((sc && sc.electionStart) || EV.electionStart || 20),
      ECYC: ((sc && sc.electionCycle) || EV.electionCycle || 16),
      M0: ((sc && sc.midtermStart) || EV.midtermStart || 12)
    };
  }
  function isPresElectionT(st, t) {
    if (st && st.clock) {
      var ys = electionYears(st), y = turnToYear(st, t);
      return y >= ys.presidential && (y - ys.presidential) % 4 === 0 && turnForDate(st, generalElectionISO(y)) === t;
    }
    var c = electConsts(st); return t >= c.E0 && (t - c.E0) % c.ECYC === 0;
  }
  function isMidtermT(st, t) {
    if (st && st.clock) {
      var ys = electionYears(st), y = turnToYear(st, t);
      return y >= ys.midterm && (y - ys.midterm) % 4 === 0 && turnForDate(st, generalElectionISO(y)) === t;
    }
    var c = electConsts(st); return t >= c.M0 && (t - c.M0) % c.ECYC === 0;
  }
  function isGeneralElectionT(st, t) {
    if (!st || !st.clock) return isPresElectionT(st, t) || isMidtermT(st, t);
    var ys = electionYears(st), y = turnToYear(st, t);
    return y >= ys.general && y % 2 === 0 && turnForDate(st, generalElectionISO(y)) === t;
  }
  function nextPresElectionT(st, t) {
    if (st && st.clock) {
      var ys = electionYears(st), y = turnToYear(st, t);
      var ey = ys.presidential;
      while (ey < y || (ey === y && turnForDate(st, generalElectionISO(ey)) <= t)) ey += 4;
      return turnForDate(st, generalElectionISO(ey));
    }
    var c = electConsts(st), e = c.E0; while (e <= t) e += c.ECYC; return e;
  }
  function isPresElection(t) { return isPresElectionT(null, t); }
  function isMidterm(t) { return isMidtermT(null, t); }
  function nextPresElection(t) { return nextPresElectionT(null, t); }
  function campaignOpen(st) {
    if (st && st.clock) {
      if (isPresElectionT(st, st.turn)) return true;
      var e = nextPresElectionT(st, st.turn), ep = periodForTurn(st, e), cp = periodForTurn(st, st.turn);
      return !!(ep && cp && ep.elapsedYears - cp.elapsedYears <= 1.0001);
    }
    var c = electConsts(st), t = st.turn;
    if (t < c.E0 - 3) return false;
    var m = (t - c.E0) % c.ECYC; if (m < 0) m += c.ECYC;
    return m >= c.ECYC - 3 || m === 0;
  }

  /* Convert a quarter-authored content turn into its real date range. */
  function authoredQuarter(st, authoredTurn) {
    var y = clockYearOf(st) + Math.floor((authoredTurn - 1) / 4);
    var q = ((authoredTurn - 1) % 4 + 4) % 4 + 1;
    var start = TK ? TK.isoNoon(y, (q - 1) * 3 + 1, 1) : null;
    var end = TK ? TK.isoNoon(q === 4 ? y + 1 : y, q === 4 ? 1 : q * 3 + 1, 1) : null;
    return { year: y, quarter: q, start: start, end: end };
  }
  function overlapYears(aStart, aEnd, bStart, bEnd) {
    if (!TK) return 0.25;
    var ms = Math.max(TK.parseIso(aStart).getTime(), TK.parseIso(bStart).getTime());
    var me = Math.min(TK.parseIso(aEnd).getTime(), TK.parseIso(bEnd).getTime());
    return Math.max(0, me - ms) / 86400000 / 365.2425;
  }
  function authoredFlow(st, table) {
    if (!st.clock || !TK) return (table || {})[st.turn] || 0;
    var total = 0, ctx = ctxOf(st);
    Object.keys(table || {}).forEach(function (k) {
      var aq = authoredQuarter(st, +k);
      var overlap = overlapYears(aq.start, aq.end, ctx.periodStart, ctx.periodEnd);
      if (overlap > 0) total += (table[k] || 0) * overlap / ctx.dtYears;
    });
    return total;
  }
  function authoredOneTime(st, table, kind) {
    if (!st.clock || !TK) return (table || {})[st.turn] || null;
    var ctx = ctxOf(st), found = null;
    st._shocksSeen = st._shocksSeen || {};
    Object.keys(table || {}).forEach(function (k) {
      var aq = authoredQuarter(st, +k), key = st.scenario + ':' + kind + ':' + k;
      if (!st._shocksSeen[key] && TK.dateInPeriod(aq.start, ctx)) {
        st._shocksSeen[key] = st.turn;
        found = table[k];
      }
    });
    return found;
  }

  function authoredTurnsInPeriod(st, table) {
    if (!st.clock || !TK) return table && table[st.turn] !== undefined ? [st.turn] : [];
    var out = [], ctx = ctxOf(st);
    Object.keys(table || {}).forEach(function (k) {
      var aq = authoredQuarter(st, +k);
      if (TK.dateInPeriod(aq.start, ctx)) out.push(+k);
    });
    return out.sort(function (a, b) { return a - b; });
  }

  /* ---- news source (window.NEWS injected by js/news.js; defensive fallback) ---- */
  var NEWS_BUILTIN = {
    turns: {},
    generic: {
      h: [
        'Fed officials signal patience as lawmakers debate the federal budget outlook.',
        'Economists remain split on the durability of the recovery, citing housing and credit conditions.',
        'Statehouses advance a patchwork of zoning, health and sentencing bills across the country.',
        'Pollsters report a restless electorate ahead of the next federal election cycle.',
        'Treasury yields steady as investors weigh deficit trajectories and growth data.'
      ],
      s: [
        '"another quarter, another promise. wake me when wages move 🙃 #MainStreet"',
        '"my rent went up AGAIN. do something about housing!! #HousingCrisis"',
        '"GDP line go up, my paycheck line go sideways. make it make sense."',
        '"just paid $9 for a latte but apparently inflation is \'contained\' lol"',
        '"can we get ONE infrastructure bill that actually builds something? #DoSomething"'
      ]
    },
    actReacts: {}
  };
  function newsSrc() {
    return (typeof root.NEWS !== 'undefined' && root.NEWS) ? root.NEWS : NEWS_BUILTIN;
  }
  function histNews(st) {
    var turn = st.turn;
    var N = newsSrc(), out = [];
    // v0.4: scenario-scoped news feed (The Realignment has its own 2017+ era feed)
    var sc = scenarioOf(st);
    var scn = (sc && sc.id && N.scenarios && N.scenarios[sc.id]) ? N.scenarios[sc.id] : null;
    var tn = scn ? ((scn.turns && scn.turns[String(turn)]) || null)
                 : ((N.turns && N.turns[String(turn)]) || null);
    var hs = (tn && tn.h && tn.h.length) ? tn.h
           : ((scn && scn.generic && scn.generic.h && scn.generic.h.length) ? scn.generic.h
           : ((N.generic && N.generic.h && N.generic.h.length) ? N.generic.h : NEWS_BUILTIN.generic.h));
    var ss = (tn && tn.s && tn.s.length) ? tn.s
           : ((scn && scn.generic && scn.generic.s && scn.generic.s.length) ? scn.generic.s
           : ((N.generic && N.generic.s && N.generic.s.length) ? N.generic.s : NEWS_BUILTIN.generic.s));
    // 1–2 historical items + 1 social post per turn (deterministic rotation)
    out.push({ lane: 'hist', text: hs[turn % hs.length] });
    if (hs.length > 1 && turn % 3 === 0) out.push({ lane: 'hist', text: hs[(turn + 1) % hs.length] });
    out.push({ lane: 'social', text: ss[turn % ss.length] });
    return out;
  }

  /* ---- group deltas for slider policies (per-unit-of-value, from config) ---- */
  function sliderGroupDelta(def, value) {
    var n = (value - def.min) / (def.max - def.min);
    var out = {};
    if (def.id === 'tax' && n > 0.3) { out.workers = -8 * n; out.seniors = -4 * n; out.capitalists = 4 * n; out.technocrats = 2 * n; }
    if (def.id === 'tariffs') { out.workers = 6 * n; out.capitalists = -6 * n; out.technocrats = -4 * n; }
    if (def.id === 'infra') { out.workers = 5 * n; out.technocrats = 3 * n; out.capitalists = -2 * n; }
    return out;
  }

  function optionGroups(def, value) {
    if (def.kind === 'slider') return sliderGroupDelta(def, value);
    return (getOption(def, value).groups) || {};
  }

  /* ---- political capital cost of a change ---- */
  function changeCost(def, from, to) {
    if (from === to) return 0;
    if (def.kind === 'slider') {
      var steps = Math.abs(to - from) / def.step;
      return clamp(Math.round(steps * def.pcPerStep), def.minPc, def.maxPc);
    }
    return getOption(def, to).pc;
  }

  /* ---- party → political capital capacity ----
     Dual-track scenarios (v0.4): SIM-track PC is sized to the shadow caucus
     (what a governing mandate would look like), never to the tiny real party. */
  function pcStats(st) {
    var sc = scenarioOf(st);
    var p = (sc && sc.dualTrack && st.shadowParty) ? st.shadowParty : st.party;
    return {
      cap: 60 + 0.4 * (p.house + p.senate),
      regen: 4 + p.house / 435 * 4 + p.senate / 100 * 3 + p.governors / 50 * 2 + (p.president ? 2 : 0)
    };
  }

  /* ---- budget categories ---- */
  var BUDGET_MAP = {};
  BUDGET.forEach(function (c) { BUDGET_MAP[c.id] = c; });
  var SECTOR_MAP = {};
  SECTORS.forEach(function (s) { SECTOR_MAP[s.id] = s; });

  function catSharePct(cat) { return cat.base_bn / NOM_GDP_2008 * 100; } // % of GDP at mult 1

  function interestShare(st) {
    // One smooth annual effective rate drives both the budget line and the
    // nominal debt-stock identity. Interest is never added a second time.
    var rEff = MV1.effectiveInterestRate(st.debt_gdp);
    return st.debt_gdp * rEff / 100; // % of GDP, annual
  }

  /* budget-driven effects: category deviations from baseline + added sectors */
  function budgetEffects(st) {
    var fx = { demand: 0, homelessPct: 0, odPct: 0, incarcPct: 0, det: {}, groupDrift: {} };
    DET_IDS.forEach(function (d) { fx.det[d] = 0; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] = 0; });
    function acc(f, scale, groupScale) {
      if (!f) return;
      var gs = groupScale !== undefined ? groupScale : scale;
      fx.demand += (f.demand || 0) * scale;
      fx.homelessPct += (f.homelessPct || 0) * scale;
      fx.odPct += (f.odPct || 0) * scale;
      fx.incarcPct += (f.incarcPct || 0) * scale;
      if (f.det) DET_IDS.forEach(function (d) { fx.det[d] += (f.det[d] || 0) * scale; });
      if (f.groups) GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += (f.groups[g] || 0) * gs; });
    }
    var L = computeLinks(st);
    BUDGET.forEach(function (c) {
      if (c.locked) return;
      var m = catMult(st, c);
      var dev = (m - 1) * 10; // units of +10%
      if (dev < 0) {
        // v0.5: a covering Act absorbs the cut's fx at R×eff (groups at half strength)
        var keep = absorbKeep(st, c, L);
        acc(c.fx, dev * keep.metric * subFxScale(st, c), dev * keep.group * subFxScale(st, c));
      } else if (dev > 0) {
        // v0.5 overlap: over-funding a redundant line double-pays — demand fx of the
        // overlapping share is trimmed (deliberate political choice, mild waste signal)
        var ll = lineLink(st, c.id, L);
        var trim = (ll.R >= linkConsts().badgeFull && m > 1)
          ? 1 - linkConsts().overlapDemandPenalty * ll.R : 1;
        if (trim >= 1) acc(c.fx, dev * subFxScale(st, c));
        else {
          acc(c.fx, dev * subFxScale(st, c), dev * subFxScale(st, c));
          fx.demand -= (c.fx.demand || 0) * dev * subFxScale(st, c) * (1 - trim);
        }
      }
      var own = subOwnFx(st, c); // child-only effects, additive on top
      if (own) acc(own, 1);
    });
    st.sectors.forEach(function (s) {
      var def = SECTOR_MAP[s.id];
      if (def) acc(def.fx100, s.mult);
    });
    return fx;
  }

  /* Reconcile the editable tax-instrument ledger to the historical 17.5%-of-GDP
     baseline. This preserves the original starting budget while making every
     tax edit — including VAT replacement — affect revenue and debt. */
  function calibratedTaxShare(st, g) {
    var FE = root.FISCAL_ENGINE;
    if (!FE || !st.taxState || !FE.aggregateTaxRevenue || !FE.initTaxState) return null;
    var pi = st.priceIndex || 1;
    var current = FE.aggregateTaxRevenue(st.taxState, g, pi, 1.0);
    var baselineState = FE.initTaxState();
    var baseline = FE.aggregateTaxRevenue(baselineState, g, pi, 1.0);
    var rawShare = baseline.totalNetRevenue / g * 100;
    var calibration = rawShare > 0 ? 17.5 / rawShare : 1;
    return {
      share: current.totalNetRevenue / g * 100 * calibration,
      calibration: calibration,
      taxRevenue: current,
      baselineRawShare: rawShare
    };
  }

  /* full budget computation: lines, totals (all $bn), shares (% of GDP) */
  function computeBudget(st, fxActs, crisisOutlay, cycleUnemployment) {
    var g = st.gdp_nominal;
    var lines = [];
    var outBn = 0;
    BUDGET.forEach(function (c) {
      var share, mult, locked = !!c.locked;
      if (locked) {
        share = interestShare(st);
        mult = share / catSharePct(c);
      } else {
        mult = catMult(st, c);
        share = catSharePct(c) * mult;
      }
      var bn = share / 100 * g;
      outBn += bn;
      var line = { id: c.id, name: c.name, bn: bn, share: share, mult: mult, locked: locked, deleted: !!st.budget.deleted[c.id] };
      var subs = catSubs(c);
      if (subs) {
        var saved = st.budget.subs[c.id] || {};
        var dels = (st.budget.subDeleted && st.budget.subDeleted[c.id]) || {};
        var subBaseSum = subs.reduce(function (a, x) { return a + x.base_bn; }, 0);
        line.subs = subs.map(function (sd) {
          var m = dels[sd.id] ? 0 : (saved[sd.id] !== undefined ? saved[sd.id] : 1);
          return {
            id: sd.id, name: sd.name, mult: m, deleted: !!dels[sd.id],
            bn: catSharePct(c) * (sd.base_bn / subBaseSum) * m * mult / 100 * g,
            fxShare: sd.fxShare || 0, fx: sd.fx || null, last: false
          };
        });
        if (line.subs.length) line.subs[line.subs.length - 1].last = true;
      }
      lines.push(line);
    });
    st.sectors.forEach(function (s) {
      var def = SECTOR_MAP[s.id];
      if (!def) return;
      var share = def.gdpPct * s.mult;
      var bn = share / 100 * g;
      outBn += bn;
      lines.push({ id: s.id, name: def.name, bn: bn, share: share, mult: s.mult, locked: false, sector: true });
    });
    var actOutlayBn = (fxActs && typeof fxActs.outlay === 'number' ? fxActs.outlay : 0) / 100 * g;
    var crisisBn = (crisisOutlay || 0) / 100 * g;
    outBn += actOutlayBn + crisisBn;
    var tariffRevPerPt = 0.35 * 10 / Math.max(10, (fxActs && typeof fxActs.tariff === 'number') ? fxActs.tariff : 0); // Laffer saturation above 10%
    var calibrated = calibratedTaxShare(st, g);
    // With the fiscal module loaded, VAT is inside calibrated.taxRevenue. Never
    // add the legacy fxActs.vat estimate as a second, parallel revenue stream.
    var structuralRevShare = calibrated ? calibrated.share : 17.5 + ((fxActs && typeof fxActs.vat === 'number') ? fxActs.vat * 4.5 : 0);
    var rc = STRUCTURAL.revenueCycle;
    // Cyclical receipts are a bounded share-of-GDP adjustment, not another tax.
    // Authoritative ticks supply period-average unemployment; preview calls stay pure.
    var cycleU = cycleUnemployment === undefined ? st.unemployment : cycleUnemployment;
    var cyclicalRevShare = clamp(
      -rc.unemploymentElasticity * (cycleU - rc.unemploymentBenchmark),
      -rc.maxLoss,
      rc.maxGain
    );
    var revShare = structuralRevShare + cyclicalRevShare +
      ((fxActs && typeof fxActs.tariff === 'number') ? tariffRevPerPt * fxActs.tariff : 0) +
      ((fxActs && typeof fxActs.revAdd === 'number') ? fxActs.revAdd : 0);
    var revBn = revShare / 100 * g;

    // Integrate ledger entries (Acts, one-time costs, etc.) into authoritative budget.
    // This is pure: no ledger mutation; expiry happens at the tick boundary.
    var led = null;
    if (st.ledger && root.FISCAL_ENGINE) {
      led = root.FISCAL_ENGINE.computeLedgerTotals(st.ledger, g, dtOf(st), st);
    }
    if (led) {
      outBn += led.outlays;
      revBn += led.revenue;
    }

    return {
      lines: lines,
      outlays_bn: outBn, revenue_bn: revBn, deficit_bn: outBn - revBn,
      outlay_share: outBn / g * 100, revenue_share: revShare,
      interest_bn: interestShare(st) / 100 * g,
      act_outlays_bn: actOutlayBn, crisis_bn: crisisBn,
      taxRevenue: calibrated ? calibrated.taxRevenue : null,
      taxCalibration: calibrated ? calibrated.calibration : null,
      ledger_outlays_bn: led ? led.outlays : 0,
      ledger_revenue_bn: led ? led.revenue : 0,
      cycle_unemployment: cycleU,
      cyclical_revenue_share: cyclicalRevShare
    };
  }

  function applyBudget(st, catId, newMult) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var cat = BUDGET_MAP[catId];
    if (!cat) return { ok: false, msg: 'Unknown budget category.' };
    if (cat.locked) return { ok: false, msg: 'Interest is automatic (debt-driven) and cannot be edited.' };
    newMult = clamp(Math.round(Number(newMult) * 10) / 10, 0, 2);
    var old = st.budget.mult[catId] !== undefined ? st.budget.mult[catId] : 1;
    if (newMult === old) return { ok: false, msg: 'No change.' };
    var base = 2 * Math.round(Math.abs(newMult - old) * 10); // 2 PC per 10% change
    var cost = base;
    if (newMult < old) {
      // v0.5: cutting a line covered by an Act is discounted (never below 1 PC)
      var d = cutDiscount(st, catId, old - newMult);
      cost = Math.max(1, Math.round(base * d.pc));
    }
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    st.budget.mult[catId] = newMult;
    if (newMult > 0) st.budget.deleted[catId] = false;
    // v0.4: parent slider scales sub-departments in lockstep; child overrides
    // from before this move are stale and cleared.
    var subs = catSubs(cat);
    if (subs) {
      st.budget.subs[catId] = {};
      st.budget.subDeleted[catId] = {};
    }
    st.pendingLog.push('Budget: ' + cat.name + ' → ' + Math.round(newMult * 100) + '% of baseline (−' + cost + ' PC).');
    // vNext: schedule delayed outcomes + compass delta from budget change
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.scheduleFromBudget) {
      root.DELAYED_OUTCOMES.scheduleFromBudget(st, catId, old, newMult);
    }
    if (root.COMPASS_AXES && root.COMPASS_AXES.computeAxisDeltas) {
      var cd = root.COMPASS_AXES.computeAxisDeltas(st, { budgetCatId: catId, oldMult: old, newMult: newMult });
      if (cd && root.COMPASS_AXES.applyDelta) {
        st.compassAxes = root.COMPASS_AXES.applyDelta(st.compassAxes || root.COMPASS_AXES.zeroVec(), cd, 0);
      }
    }
    return { ok: true, msg: cat.name + ' → ' + Math.round(newMult * 100) + '% of baseline (−' + cost + ' PC)' };
  }

  function deleteBudgetCat(st, catId) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var cat = BUDGET_MAP[catId];
    if (!cat) return { ok: false, msg: 'Unknown budget category.' };
    if (cat.locked) return { ok: false, msg: 'Interest is automatic (debt-driven) and cannot be deleted.' };
    if (st.budget.deleted[catId]) return { ok: false, msg: cat.name + ' is already zeroed out.' };
    var depth = st.budget.mult[catId] !== undefined ? st.budget.mult[catId] : 1;
    var dCut = cutDiscount(st, catId, depth);
    var cost = Math.max(1, Math.round(linkConsts().deletePcBase * dCut.pc));
    var coveredBy = dCut.R > 0 ? ' — ' + Math.round(dCut.R * 100) + '% of its function is carried by an Act, so the cut is cheap' : '';
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    st.budget.mult[catId] = 0;
    st.budget.deleted[catId] = true;
    st.budget.subs[catId] = {};       // parent deletion zeroes the whole accordion
    st.budget.subDeleted[catId] = {};
    if (cat.backlash) {
      var delta = {};
      GROUP_IDS.forEach(function (g) { delta[g] = (cat.backlash[g] || 0) * dCut.bl; });
      st.groupQueue.push({ delta: delta, remaining: 2, total: 2 });
    }
    st.pendingLog.push('Budget: ' + cat.name + ' DELETED (−' + cost + ' PC' + coveredBy + ').');
    return { ok: true, msg: cat.name + ' deleted (−' + cost + ' PC, backlash incoming)' };
  }

  /* ---- v0.4 sub-departments: editable child lines under a budget category ----
     st.budget.subs[catId] = { subId: mult }   (mult 0–2 of the child's own base;
     absent entry = 1.0. Deletions live in st.budget.subDeleted[catId][subId].)
     Parent multiplier = base-weighted mean of surviving children, so child edits
     flow into the parent total and the whole budget. Deleting a child costs 5 PC,
     shrinks the parent fx by the child's fxShare, and backlash × fxShare. */
  function catSubs(cat) { return (cat && cat.sub) ? cat.sub : null; }
  function catMult(st, cat) {
    var mult = st.budget.mult[cat.id];
    if (mult !== undefined) return mult;
    return parentMultFromSubs(st, cat);
  }
  function parentMultFromSubs(st, cat) {
    var subs = catSubs(cat);
    if (!subs) return 1;
    var num = 0, den = 0;
    var saved = st.budget.subs[cat.id] || {};
    var dels = (st.budget.subDeleted && st.budget.subDeleted[cat.id]) || {};
    subs.forEach(function (sd) {
      den += sd.base_bn;           // the parent's full baseline is the denominator
      if (dels[sd.id]) return;     // deleted children contribute nothing to the top line
      var m = saved[sd.id] !== undefined ? saved[sd.id] : 1;
      num += sd.base_bn * m;
    });
    return den > 0 ? num / den : 0;
  }
  function applyBudgetSub(st, catId, subId, newMult) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var cat = BUDGET_MAP[catId];
    var subs = catSubs(cat);
    if (!subs) return { ok: false, msg: cat ? cat.name + ' has no sub-departments.' : 'Unknown budget category.' };
    var sd = null;
    subs.forEach(function (x) { if (x.id === subId) sd = x; });
    if (!sd) return { ok: false, msg: 'Unknown sub-department.' };
    var dels = st.budget.subDeleted[catId] || {};
    if (dels[subId]) return { ok: false, msg: sd.name + ' is deleted; restore the parent line first.' };
    newMult = clamp(Math.round(Number(newMult) * 10) / 10, 0, 2);
    var saved = st.budget.subs[catId] || {};
    var old = saved[subId] !== undefined ? saved[subId] : 1;
    if (newMult === old) return { ok: false, msg: 'No change.' };
    var cost = Math.max(2, Math.round(Math.abs(newMult - old) * 10)); // 1 PC per 10%, min 2
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    if (!st.budget.subs[catId]) st.budget.subs[catId] = {};
    st.budget.subs[catId][subId] = newMult;
    st.budget.mult[catId] = parentMultFromSubs(st, cat);
    if (newMult > 0) st.budget.deleted[catId] = false;
    st.pendingLog.push('Budget: ' + cat.name + ' → ' + sd.name + ' at ' + Math.round(newMult * 100) + '% of its baseline (parent now ' + Math.round(st.budget.mult[catId] * 100) + '%) (−' + cost + ' PC).');
    return { ok: true, msg: sd.name + ' → ' + Math.round(newMult * 100) + '% (−' + cost + ' PC)' };
  }
  function deleteBudgetSub(st, catId, subId) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var cat = BUDGET_MAP[catId];
    var subs = catSubs(cat);
    if (!subs) return { ok: false, msg: cat ? cat.name + ' has no sub-departments.' : 'Unknown budget category.' };
    var sd = null, alive = 0;
    subs.forEach(function (x) { if (x.id === subId) sd = x; });
    var dels = st.budget.subDeleted[catId] || {};
    subs.forEach(function (x) { if (!dels[x.id]) alive++; });
    if (!sd) return { ok: false, msg: 'Unknown sub-department.' };
    if (dels[subId]) return { ok: false, msg: sd.name + ' is already deleted.' };
    if (alive <= 1) return { ok: false, msg: 'Cannot delete the last sub-department of ' + cat.name + ' — delete the parent line instead.' };
    var saved0 = st.budget.subs[catId] || {};
    var subDepth = saved0[subId] !== undefined ? saved0[subId] : 1;
    var dSub = cutDiscount(st, catId, subDepth, subId);
    var cost = Math.max(1, Math.round(5 * dSub.pc));
    var coveredNote = dSub.R > 0 ? ' (' + Math.round(dSub.R * 100) + '% covered by an Act)' : '';
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    if (!st.budget.subDeleted[catId]) st.budget.subDeleted[catId] = {};
    st.budget.subDeleted[catId][subId] = true;
    if (st.budget.subs[catId]) delete st.budget.subs[catId][subId];
    st.budget.mult[catId] = parentMultFromSubs(st, cat);
    if (cat.backlash && sd.fxShare) {
      var delta = {};
      GROUP_IDS.forEach(function (g) { delta[g] = (cat.backlash[g] || 0) * sd.fxShare * dSub.bl; });
      st.groupQueue.push({ delta: delta, remaining: 2, total: 2 });
    }
    st.pendingLog.push('Budget: ' + cat.name + ' → ' + sd.name + ' ELIMINATED (−' + cost + ' PC) — ' + cat.name + ' runs at ' + Math.round(st.budget.mult[catId] * 100) + '% and its effects are weakened.');
    return { ok: true, msg: sd.name + ' eliminated (−' + cost + ' PC, ' + cat.name + ' weakened)' };
  }
  /* parent fx scale after child deletions: Σ fxShare of surviving children */
  function subFxScale(st, cat) {
    var subs = catSubs(cat);
    if (!subs) return 1;
    var dels = (st.budget.subDeleted && st.budget.subDeleted[cat.id]) || {};
    var s = 0;
    subs.forEach(function (sd) { if (!dels[sd.id]) s += sd.fxShare || 0; });
    return s;
  }
  /* ============================================================================
     v0.5 ACT ↔ BUDGET LINKS — when an Act absorbs a line's function
     (spec: spec_act_budget_links.md). Redundant lines cut cheap; the Act carries
     the burden; repeal/stall snaps the need back over `snapbackTurns` turns.
     ==========================================================================*/
  var ACT_BUDGET_LINKS = root.ACT_BUDGET_LINKS || null;
  function linkConsts() {
    var c = (ACT_BUDGET_LINKS && ACT_BUDGET_LINKS.constants) || {};
    return {
      deletePcBase: c.deletePcBase || 10,
      deletePcDiscount: c.deletePcDiscount !== undefined ? c.deletePcDiscount : 0.8,
      groupFxAbsorptionMult: c.groupFxAbsorptionMult !== undefined ? c.groupFxAbsorptionMult : 0.5,
      snapbackTurns: c.snapbackTurns || 4,
      badgeFull: c.badgeFull || 0.5,
      badgePartial: c.badgePartial !== undefined ? c.badgePartial : 0.15,
      consolidateFullR: c.consolidateFullR || 0.85,
      overlapDemandPenalty: c.overlapDemandPenalty !== undefined ? c.overlapDemandPenalty : 0.5,
      uncoveredBelow: c.uncoveredBelow !== undefined ? c.uncoveredBelow : 0.15
    };
  }
  function linkActiveStrength(st, actId, link) {
    var ps = st.pol[actId];
    var def = POLICY_MAP[actId];
    if (!ps || !def) return 0;
    if (ps.stalled) return 0;                       // stalled acts carry nothing
    if (link.option !== null && link.option !== undefined) {
      if (ps.value !== link.option) return 0;
    } else if (ps.value === def.def) return 0;      // null option = any non-default setting
    if ((ps.ramp || 0) < (link.minRamp || 0.01)) return 0;
    if (def.kind === 'slider' && link.minStrength !== undefined) {
      if (!(Number(ps.value) >= link.minStrength)) return 0;
    }
    return (link.coeff || 0) * (ps.ramp !== undefined ? ps.ramp : 1);
  }
  /* per-target best links: pos[target] = {R, eff, mode, actId, actName, rationale}
     neg[target] = {c, actName} for need-INCREASING acts (cuts cost MORE) */
  function computeLinks(st) {
    var pos = {}, neg = {};
    if (!ACT_BUDGET_LINKS || !ACT_BUDGET_LINKS.acts) return { pos: pos, neg: neg };
    Object.keys(ACT_BUDGET_LINKS.acts).forEach(function (actId) {
      var entry = ACT_BUDGET_LINKS.acts[actId];
      var def = POLICY_MAP[actId];
      if (!def || !entry || !entry.links) return;
      entry.links.forEach(function (link) {
        var s = linkActiveStrength(st, actId, link);
        if (s > 0) {
          var rec = pos[link.target];
          if (!rec || s > rec.R) pos[link.target] = { R: s, eff: link.eff || 0, mode: link.mode || 'substitute', actId: actId, actName: def.name, rationale: link.rationale || '' };
        } else if (s < 0) {
          var nr = neg[link.target];
          if (!nr || s < nr.c) neg[link.target] = { c: s, actId: actId, actName: def.name, rationale: link.rationale || '' };
        }
      });
    });
    return { pos: pos, neg: neg };
  }

  /* Act-to-Act consolidation uses the same authored links as Act-to-budget
     consolidation. The covering Act carries the function; the covered program
     scales down instead of both programs charging full outlays and effects. */
  function actConsolidationScales(st) {
    var out = {};
    POLICIES.forEach(function (def) { out[def.id] = 1; });
    if (!ACT_BUDGET_LINKS || !ACT_BUDGET_LINKS.acts) return out;
    Object.keys(ACT_BUDGET_LINKS.acts).forEach(function (coverId) {
      var entry = ACT_BUDGET_LINKS.acts[coverId];
      if (!entry || !entry.links) return;
      entry.links.forEach(function (link) {
        if (!link.target || link.target.indexOf('act:') !== 0) return;
        var targetId = link.target.slice(4), strength = linkActiveStrength(st, coverId, link);
        if (strength <= 0 || !POLICY_MAP[targetId]) return;
        var scale = clamp(1 - strength * (link.eff || 0), 0.10, 1);
        out[targetId] = Math.min(out[targetId], scale);
      });
    });
    return out;
  }
  function cushionMult(st, key) {
    var sb = st.linkSnap && st.linkSnap[key];
    if (!sb) return 1;
    var duration = linkConsts().snapbackTurns;
    var qs = qScale(st);
    if (!(qs > 0)) return clamp(sb.left / duration, 0, 1);
    // `left` is the cushion remaining at the START of this period. Return the
    // exact period-average linear cushion, including a final partial period;
    // decayLinkSnap settles the stock only after the period's budget is built.
    var open = Math.max(0, sb.left);
    var step = Math.min(open, qs);
    var averageLeft = (open - step / 2) * (step / qs);
    return clamp(averageLeft / duration, 0, 1);
  }
  function decayLinkSnap(st) {
    if (!st.linkSnap) return;
    var qs = qScale(st);
    Object.keys(st.linkSnap).forEach(function (k) {
      var sb = st.linkSnap[k];
      sb.left = Math.max(0, sb.left - Math.min(Math.max(0, sb.left), qs));
      if (sb.left <= 0.000001) delete st.linkSnap[k];
    });
  }
  /* parent R = fxShare-weighted mean of child Rs (children w/o links inherit the
     parent link); returns {R, eff, rec} where rec is the dominant link record. */
  function lineLink(st, catId, L) {
    L = L || computeLinks(st);
    var cat = BUDGET_MAP[catId];
    var pr = L.pos[catId];
    var subs = catSubs(cat);
    if (!subs || !subs.length) return { R: pr ? pr.R : 0, eff: pr ? pr.eff : 0, rec: pr || null, neg: L.neg[catId] || null };
    var num = 0, den = 0, best = null;
    subs.forEach(function (sd) {
      var cr = L.pos[catId + '/' + sd.id];
      var r = cr ? cr.R : (pr ? pr.R : 0);
      var w = sd.fxShare || 0;
      num += w * r; den += w;
      if (!best || r > best.R) best = cr || pr || null;
    });
    return { R: den ? num / den : (pr ? pr.R : 0), eff: best ? best.eff : 0, rec: best, neg: L.neg[catId] || null };
  }
  /* absorption: share of a CUT's fx that STILL bites (1 = full hit; 0.14 = mostly
     carried by the covering Act). Group fx absorbed at half-strength (voters notice
     a deleted line more than a missing decimal of GDP). */
  function absorbKeep(st, cat, L) {
    var catRec = L.pos[cat.id];
    var subs = catSubs(cat);
    var g = linkConsts().groupFxAbsorptionMult;
    if (!subs || !subs.length) {
      var R = catRec ? catRec.R : 0;
      var eff = catRec ? catRec.eff : 0;
      var cush = cushionMult(st, cat.id);
      return { metric: 1 - R * eff * cush, group: 1 - R * eff * g * cush };
    }
    var mn = 0, gn = 0, den = 0;
    subs.forEach(function (sd) {
      var cr = L.pos[cat.id + '/' + sd.id];
      var R = cr ? cr.R : (catRec ? catRec.R : 0);
      var eff = cr ? cr.eff : (catRec ? catRec.eff : 0);
      var cush = cushionMult(st, cat.id + '/' + sd.id);
      var w = sd.fxShare || 0;
      mn += w * R * eff * cush; gn += w * R * eff * g * cush; den += w;
    });
    var mScale = den ? mn / den : 0;
    var gScale = den ? gn / den : 0;
    return { metric: 1 - mScale, group: 1 - gScale };
  }
  /* PC/backlash discount for cutting `cutDepth` (mult units) off a line.
     Stacking guard (military enable links): discount applies only within the
     share the Act already reallocated. Negative links make cuts cost MORE. */
  function cutDiscount(st, catId, cutDepth, subId, L) {
    L = L || computeLinks(st);
    var key = subId ? catId + '/' + subId : catId;
    var rec = L.pos[key];
    var catRec = L.pos[catId];
    var R = rec ? rec.R : (catRec ? catRec.R : 0);
    var K = linkConsts();
    var pc = 1, bl = 1;
    if (R > 0 && cutDepth > 0) {
      // full-line deletion discounts the whole cut (spec §2.1); partial slider
      // moves discount only within the share the Act already covers (stacking guard)
      var covered = cutDepth >= 0.99 ? 1 : Math.min(cutDepth, R) / cutDepth;
      pc = 1 - K.deletePcDiscount * R * covered;
      bl = 1 - R * covered;
    }
    var neg = L.neg[key] || L.neg[catId];
    if (neg) { pc *= 1 + Math.abs(neg.c); bl *= 1 + Math.abs(neg.c); }
    return { pc: pc, bl: bl, R: R };
  }
  /* suggested multiplier for the "Consolidate into {Act}" button */
  function consolidateTarget(st, catId) {
    var ll = lineLink(st, catId);
    var K = linkConsts();
    if (ll.R < K.badgeFull) return null;
    return ll.R >= K.consolidateFullR ? 0 : Math.max(0, Math.round((1 - ll.R) * 10) / 10);
  }
  /* snapback bookkeeping: called once per advanceTurn, after links are computed.
     Detection happens before the macro update; the remaining stock is settled
     after computeBudget so every authored quarter, including the last, is seen. */
  function tickLinkSnap(st, L) {
    var K = linkConsts();
    st.linkSnap = st.linkSnap || {};
    st.linkPrevR = st.linkPrevR || {};
    var prev = st.linkPrevR;
    var now = {};
    BUDGET.forEach(function (c) {
      if (c.locked) return;
      var m = catMult(st, c);
      var ll = lineLink(st, c.id, L);
      now[c.id] = ll.R;
      var cutLine = m < 0.99;
      // per-child tracking
      var subs = catSubs(c);
      if (subs) {
        var saved = st.budget.subs[c.id] || {};
        var dels = st.budget.subDeleted[c.id] || {};
        subs.forEach(function (sd) {
          var sm = dels[sd.id] ? 0 : (saved[sd.id] !== undefined ? saved[sd.id] : 1);
          var cr = L.pos[c.id + '/' + sd.id];
          var childR = cr ? cr.R : ll.R;
          now[c.id + '/' + sd.id] = childR;
          var key = c.id + '/' + sd.id;
          var cut = sm < 0.99;
          var wasCov = (prev[key] !== undefined ? prev[key] : childR) >= K.uncoveredBelow;
          if (cut && wasCov && childR < K.uncoveredBelow) st.linkSnap[key] = { left: K.snapbackTurns, actName: ll.rec ? ll.rec.actName : '' };
          if (!cut || childR >= K.uncoveredBelow) delete st.linkSnap[key];
        });
      }
      var wasCov = (prev[c.id] !== undefined ? prev[c.id] : ll.R) >= K.uncoveredBelow;
      if (cutLine && wasCov && ll.R < K.uncoveredBelow) st.linkSnap[c.id] = { left: K.snapbackTurns, actName: ll.rec ? ll.rec.actName : '' };
      if (!cutLine || ll.R >= K.uncoveredBelow) delete st.linkSnap[c.id];
    });
    st.linkPrevR = now;
  }

  /* ============================================================================
     v0.5 REAL-WORLD EVENTS — statement popups tied to the scripted timeline.
     Config: js/realworld_events.js (window.REALWORLD_EVENTS). Effects are
     SIM-track only (statements never touch ACTUAL metrics or scripted polling)
     and never touch demand/outlays/growth — voters only, per the taxonomy rule.
     ========================================================================== */
  function eventConsts() {
    var m = (REALWORLD_EVENTS && REALWORLD_EVENTS.meta && REALWORLD_EVENTS.meta.mechanics) || {};
    return {
      maxPopupsPerTurn: m.maxPopupsPerTurn || 2,
      groupSpreadTurns: m.groupSpreadTurns || 2,
      stmtFxTurns: m.stmtFxTurns || 2
    };
  }
  function findEventConfig(st, eventId) {
    if (st && st.weeklyEventConfigs && st.weeklyEventConfigs[eventId]) return st.weeklyEventConfigs[eventId];
    if (root.WEEKLY_EVENTS && root.WEEKLY_EVENTS.configForId) {
      var weekly = root.WEEKLY_EVENTS.configForId(st, eventId);
      if (weekly) return weekly;
    }
    if (!REALWORLD_EVENTS || !st.scenario) return null;
    var sc = REALWORLD_EVENTS.scenarios[st.scenario];
    if (!sc || !sc.turns) return null;
    var found = null;
    Object.keys(sc.turns).forEach(function (k) {
      (sc.turns[k] || []).forEach(function (ev) { if (ev.id === eventId) found = ev; });
    });
    return found;
  }
  function describeEventGroups(groups) {
    var parts = [];
    Object.keys(groups || {}).forEach(function (g) {
      var name = (VG.labels && VG.labels[g]) || g;
      var v = groups[g];
      if (v) parts.push(name + ' ' + (v > 0 ? '+' : '') + v);
    });
    return parts.join(', ');
  }
  /* Weekly decisions may carry a bounded one-quarter program/response effect.
     Annualized budget and growth flows integrate through dt; determinant and
     social-metric drifts use the engine's existing quarter scaling. */
  function queueDecisionEventFx(st, outcome) {
    var fields = ['outlay', 'revAdd', 'demand', 'homelessPct', 'odPct', 'incarcPct', 'workersBonus'];
    var has = fields.some(function (k) { return Number.isFinite(outcome[k]) && outcome[k] !== 0; }) ||
      (outcome.det && Object.keys(outcome.det).some(function (k) { return Number.isFinite(outcome.det[k]) && outcome.det[k] !== 0; }));
    if (!has) return;
    st.eventFx = st.eventFx || [];
    var rec = { left: 1, total: 1, det: {} };
    fields.forEach(function (k) { rec[k] = Number.isFinite(outcome[k]) ? outcome[k] : 0; });
    DET_IDS.forEach(function (d) { rec.det[d] = outcome.det && Number.isFinite(outcome.det[d]) ? outcome.det[d] : 0; });
    st.eventFx.push(rec);
  }
  function tickDecisionEventFx(st, fx) {
    if (!st.eventFx || !st.eventFx.length) return;
    var qs = qScale(st);
    if (qs <= 0) return;
    st.eventFx = st.eventFx.filter(function (e) {
      // Downstream consumers multiply rates by dt or qs. Prorate the rate on
      // the final partial period so its integrated effect ends at e.left = 0.
      var step = Math.min(Math.max(0, e.left), qs);
      var scale = step / qs;
      fx.outlay += (e.outlay || 0) * scale;
      fx.revAdd += (e.revAdd || 0) * scale;
      fx.demand += (e.demand || 0) * scale;
      fx.homelessPct += (e.homelessPct || 0) * scale;
      fx.odPct += (e.odPct || 0) * scale;
      fx.incarcPct += (e.incarcPct || 0) * scale;
      fx.workersBonus += (e.workersBonus || 0) * scale;
      DET_IDS.forEach(function (d) { fx.det[d] += ((e.det && e.det[d]) || 0) * scale; });
      e.left -= step;
      return e.left > 0.000001;
    });
  }

  // shared effect applier for player responses AND no-comment expiry
  function applyEventOutcome(st, cfg, outcome, optionId) {
    var K = eventConsts();
    var groups = outcome.groups || {};
    if (Object.keys(groups).length) {
      st.groupQueue.push({ delta: groups, remaining: K.groupSpreadTurns, total: K.groupSpreadTurns });
    }
    var sent = outcome.sentiment || 0, legit = outcome.legitimacy || 0;
    if (sent || legit) st.stmtFx.push({ sent: sent, legit: legit, left: K.stmtFxTurns });
    queueDecisionEventFx(st, outcome);
    var parts = describeEventGroups(groups);
    var line;
    if (optionId === 'no_comment') line = 'No comment on ' + cfg.title + '. The silence is noted.';
    else line = '📣 ' + cfg.title + ' — you chose "' + (outcome.label || optionId) + '".';
    if (parts) line += ' (' + parts + ')';
    if (sent) line += ' Sentiment ' + (sent > 0 ? '+' : '') + sent + ' for ' + K.stmtFxTurns + ' turns.';
    if (legit) line += ' Legitimacy ' + (legit > 0 ? '+' : '') + legit + '.';
    st.newsLog.push({ turn: st.turn, lane: 'event', text: line });
    st.pendingLog.push('Statement: ' + cfg.title + ' → "' + (outcome.label || optionId) + '".' + (parts ? ' (' + parts + ')' : ''));
    st.eventLog.push({
      turn: st.turn, id: cfg.id, optionId: optionId,
      label: outcome.label || optionId,
      groups: groups, sentiment: sent, legitimacy: legit,
      outlay: outcome.outlay || 0, revAdd: outcome.revAdd || 0,
      demand: outcome.demand || 0, det: outcome.det || {},
      honestLabel: cfg.honestLabel || (cfg.speculative ? 'PROJECTION / SCENARIO' : 'HISTORICAL EVENT'),
      dateBasis: cfg.dateBasis || 'quarter-authored',
      sources: cfg.sources || []
    });
  }
  function respondToEvent(st, eventId, optionId) {
    if (!REALWORLD_EVENTS && !root.WEEKLY_EVENTS) return { ok: false, msg: 'Decision events are not configured in this build.' };
    var idx = -1, ev = null;
    (st.pendingEvents || []).forEach(function (e, i) { if (e.id === eventId) { idx = i; ev = e; } });
    if (!ev) return { ok: false, msg: 'No pending event "' + eventId + '".' };
    var cfg = findEventConfig(st, ev.id);
    if (!cfg) return { ok: false, msg: 'Event config for "' + ev.id + '" is missing.' };
    var opt = null;
    (cfg.options || []).forEach(function (o) { if (o.id === optionId) opt = o; });
    if (!opt) return { ok: false, msg: 'Unknown option "' + optionId + '" for ' + cfg.title + '.' };
    if (opt.pc && st.pc < opt.pc) return { ok: false, msg: 'Not enough Political Capital (need ' + opt.pc + ', have ' + Math.round(st.pc) + ').' };
    if (opt.pc) st.pc -= opt.pc;
    applyEventOutcome(st, cfg, opt, optionId);
    st.pendingEvents.splice(idx, 1);
    return { ok: true, msg: '📣 ' + cfg.title + ': "' + opt.label + '"' + (opt.pc ? ' (−' + opt.pc + ' PC)' : '') + '.' };
  }
  function expireEvents(st) {
    if (!st.pendingEvents || !st.pendingEvents.length) return;
    var expired = st.pendingEvents.slice();
    st.pendingEvents = [];
    expired.forEach(function (e) {
      var cfg = findEventConfig(st, e.id);
      if (!cfg) return;
      applyEventOutcome(st, cfg, cfg.noComment || { groups: {} }, 'no_comment');
    });
  }
  function collectRealworldEvents(st) {
    if (st.over || !st.scenario) return;
    var sc = REALWORLD_EVENTS && REALWORLD_EVENTS.scenarios ? REALWORLD_EVENTS.scenarios[st.scenario] : null;
    // Later continuous eras may have no quarter-authored pack of their own;
    // weekly governance briefings still continue with honest projection labels.
    if (!sc) sc = { turns: {}, marketEvents: {} };
    var keys = authoredTurnsInPeriod(st, sc.turns || {});
    var list = [];
    keys.forEach(function (k) { list = list.concat(sc.turns[k] || []); });
    list.sort(function (a, b) { return (a.tier === 'major' ? 0 : 1) - (b.tier === 'major' ? 0 : 1); });
    list.forEach(function (ev) {
      if (st.eventsSeen[ev.id]) return;
      st.eventsSeen[ev.id] = st.turn;
      var rec = Object.assign({}, ev, { firedDate: ctxOf(st).periodStart, honestLabel: ev.honestLabel || (ev.speculative ? 'PROJECTION / SCENARIO' : 'HISTORICAL EVENT') });
      st.pendingEvents.push(rec);
      st.newsLog.push({ turn: st.turn, lane: 'event', text: '📣 WORLD EVENT — your response is awaited: ' + ev.title });
    });
    // Weekly cadence guarantees a decision in otherwise-empty weeks. Generated
    // briefings are explicitly labeled as counterfactual/authored/projection;
    // they never turn a quarter-level anchor into a false exact-date claim.
    if (st.clock && st.clock.cadence === 'weekly' && root.WEEKLY_EVENTS && root.WEEKLY_EVENTS.eventForPeriod && st.pendingEvents.length < eventConsts().maxPopupsPerTurn) {
      var weekly = root.WEEKLY_EVENTS.eventForPeriod(st, list);
      if (weekly && !st.eventsSeen[weekly.id]) {
        st.weeklyEventConfigs = st.weeklyEventConfigs || {};
        st.weeklyEventConfigs[weekly.id] = weekly;
        st.eventsSeen[weekly.id] = st.turn;
        var wr = Object.assign({}, weekly, { firedDate: ctxOf(st).periodStart });
        st.pendingEvents.push(wr);
        st.newsLog.push({ turn: st.turn, lane: 'event', text: '📋 ' + (weekly.honestLabel || 'AUTHORED WEEKLY SCENARIO') + ' — your decision is awaited: ' + weekly.title });
      }
    }
    // Company / market texture follows the same quarter-start date mapping.
    var marketKeys = authoredTurnsInPeriod(st, sc.marketEvents || {});
    marketKeys.forEach(function (key) {
      (sc.marketEvents[key] || []).forEach(function (m) {
        st.newsLog.push({ turn: st.turn, lane: 'hist', text: '[BIZ] ' + m.headline + (m.marketNote ? ' — ' + m.marketNote : '') });
        if (m.socialPosts && m.socialPosts.length) {
          st.newsLog.push({ turn: st.turn, lane: 'social', text: m.socialPosts[(key + st.turn) % m.socialPosts.length] });
        }
      });
    });
  }

  /* child-only additive fx, per +10% deviation of the child from its own base */
  function subOwnFx(st, cat) {
    var out = { demand: 0, homelessPct: 0, odPct: 0, incarcPct: 0, det: {}, groups: {} };
    var subs = catSubs(cat);
    if (!subs) return out;
    var saved = st.budget.subs[cat.id] || {};
    var dels = (st.budget.subDeleted && st.budget.subDeleted[cat.id]) || {};
    subs.forEach(function (sd) {
      if (!sd.fx || dels[sd.id]) return;
      var m = saved[sd.id] !== undefined ? saved[sd.id] : 1;
      var dev = (m - 1) * 10;
      if (dev === 0) return;
      var f = sd.fx;
      out.demand += (f.demand || 0) * dev;
      out.homelessPct += (f.homelessPct || 0) * dev;
      out.odPct += (f.odPct || 0) * dev;
      out.incarcPct += (f.incarcPct || 0) * dev;
      if (f.det) Object.keys(f.det).forEach(function (d) { out.det[d] = (out.det[d] || 0) + f.det[d] * dev; });
      if (f.groups) Object.keys(f.groups).forEach(function (g) { out.groups[g] = (out.groups[g] || 0) + f.groups[g] * dev; });
    });
    return out;
  }

  /* Migrate retired add-on sectors into ordinary Acts. Legacy programs retain
     their enacted state without charging retroactive PC or surprise upkeep. */
  function migrateProgramActs(st) {
    if (!st) return 0;
    st.pol = st.pol || {};
    POLICIES.forEach(function (def) {
      if (!st.pol[def.id]) st.pol[def.id] = { value: def.def, from: def.def, ramp: 1, lag: def.lag, upkeepLeft: 0, upkeepPer: 0, stalled: false };
    });
    var migrated = 0;
    (st.sectors || []).forEach(function (s) {
      var def = POLICY_MAP[s.id], ps = st.pol[s.id];
      if (!def || def.kind !== 'select' || !ps) return;
      if (ps.value === def.def) {
        ps.value = 'enact'; ps.from = 'enact'; ps.ramp = 1; ps.lag = def.lag;
        ps.upkeepLeft = 0; ps.upkeepPer = 0; ps.stalled = false;
        ps.legacySectorMigration = true;
        migrated++;
      }
    });
    st.sectors = [];
    return migrated;
  }

  /* Backward-compatible API: creating a former sector now enacts its Act and
     therefore uses exactly the same authority, PC, upkeep and lag mechanics. */
  function addSector(st, sectorId) {
    var def = POLICY_MAP[sectorId];
    if (!def) return { ok: false, msg: 'Unknown program Act.' };
    return applyPolicy(st, sectorId, 'enact');
  }

  /* ---- 18-determinant Big Cycle, driven by the authoritative live state ---- */
  function initBigCycle(st) {
    if (!root.BIG_CYCLE) return;
    var BC = root.BIG_CYCLE;
    var det = BC.initDeterminants((st.campaign && st.campaign.seed) || st.scenario || 'gfc2008');
    det.education = st.det.education;
    det.innovation = st.det.innovation;
    det.military = st.det.military;
    det.reserve_currency = st.det.reserve_fx;
    det.debt_credit = clamp(st.debt_gdp / 2, 0, 100);
    det.money_printing = clamp(st.inflation * 6, 0, 100);
    det.institutional_trust = st.legitimacy;
    det.governance = st.legitimacy;
    det.market_depth = st.det.fincenter;
    st.bigCycle = {
      det: det,
      stage: { stage: 'Rising', stageTurns: 0, stageElapsedYears: 0, consecutive: 1 },
      couplingMemory: {},
      evidence: 'Authored — deterministic lead/lag model; not an empirical forecast'
    };
    st.bigCycle.stage = BC.classifyStage(det, st.bigCycle.stage, 0);
  }
  function tickBigCycle(st, dt) {
    if (!root.BIG_CYCLE || !st.bigCycle) return;
    var BC = root.BIG_CYCLE;
    var spread = 0, mn = 100, mx = 0;
    GROUP_IDS.forEach(function (g) { mn = Math.min(mn, st.approval[g]); mx = Math.max(mx, st.approval[g]); });
    spread = mx - mn;
    var macro = {
      targets: {
        debt_credit: clamp(st.debt_gdp / 2, 0, 100),
        money_printing: clamp(st.inflation * 6, 0, 100),
        education: st.det.education,
        innovation: st.det.innovation,
        military: st.det.military,
        reserve_currency: st.det.reserve_fx,
        institutional_trust: st.legitimacy,
        governance: st.legitimacy,
        market_depth: st.det.fincenter,
        polarization: clamp(spread * 2 + (50 - st.sentiment), 0, 100)
      },
      drifts: {
        infrastructure: 0.15 * st.det.output - 6,
        trade_balance: 0.12 * st.det.trade - 6,
        energy_sufficiency: 0.08 * st.det.output - 4
      }
    };
    st.bigCycle.det = BC.tickDeterminants(st.bigCycle.det, macro, dt, st.bigCycle.couplingMemory);
    st.bigCycle.stage = BC.classifyStage(st.bigCycle.det, st.bigCycle.stage, dt);
    st.bigCycle.lastPeriod = { turn: st.turn, periodStart: ctxOf(st).periodStart, periodEnd: ctxOf(st).periodEnd };
  }

  /* ---- initial state ----
     v0.4: createGame(scenarioId?) — 'gfc2008' (default, original crisis) or
     'realign2016' (dual-track: SIM counterfactual + scripted ACTUAL history). */
  function createGame(scenarioId, mode, opts) { // WS-C: mode ('govern' | 'challenge'); opts.cadence: 'quarterly' (default) | 'monthly' | 'weekly' (schema-v1)
    if (!TK || !MV1) throw new Error('PoliSim requires time_kernel.js and macro_v1.js; legacy macro fallbacks are disabled.');
    var cadence = (opts && (opts.cadence === 'weekly' || opts.cadence === 'monthly')) ? opts.cadence : 'quarterly';
    var sc = null;
    if (scenarioId && SCENARIOS && SCENARIOS[scenarioId]) sc = SCENARIOS[scenarioId];
    var s = sc ? scenarioStart(sc) : EV.start;
    var pol = {};
    POLICIES.forEach(function (p) {
      pol[p.id] = { value: p.def, from: p.def, ramp: 1, lag: p.lag, upkeepLeft: 0, upkeepPer: 0, stalled: false };
    });
    var mult = {}, subs = {}, subDeleted = {};
    BUDGET.forEach(function (c) { mult[c.id] = 1; subs[c.id] = {}; subDeleted[c.id] = {}; });
    var epoch = s.epoch || (TK ? TK.isoNoon(s.year, (s.quarter === 4 ? 10 : s.quarter === 3 ? 7 : s.quarter === 2 ? 4 : 1), 1) : (s.year + '-01-01T12:00:00.000Z'));
    var calendar = TK ? prepareCalendar(TK.buildCalendar(epoch, cadence, 60)) : null;
    var p0 = calendar ? calendar[0] : null;
    var firstPlay = 0;
    if (calendar && s.clockYear && s.clockYear > s.year) {
      var playPeriod = TK.findPeriod(calendar, TK.isoNoon(s.clockYear, 1, 1));
      if (playPeriod) firstPlay = playPeriod.periodIndex;
    }
    var st = {
      schemaVersion: 1,
      playerParty: (opts && (opts.playerParty === 'D' || opts.playerParty === 'R' || opts.playerParty === 'N'))
        ? opts.playerParty
        : (sc && sc.id === 'realign2016' ? 'N' : 'D'),
      turn: 0, year: s.year, quarter: s.quarter,
      clock: p0 ? { schemaVersion: 2, cadence: cadence, periodIndex: 0, periodStart: p0.periodStart, periodEnd: p0.periodEnd, dtYears: p0.dtYears, scenarioEpoch: epoch, firstPlayPeriodIndex: firstPlay, turnOffset: firstPlay - 1 } : null,
      gdp_level: s.gdp_level, priceIndex: s.priceIndex, gdp_nominal: s.gdp_level * s.priceIndex,
      growth: 0, unemployment: s.unemployment, debt_gdp: s.debt_gdp,
      debt_bn: (s.debt_gdp / 100) * (s.gdp_level * s.priceIndex),
      deficit_bn: 0, primary_deficit_bn: 0, total_deficit_bn: 0, interest_bn: 0,
      revenue_bn: 0, inflation: s.inflation, med_income: s.med_income,
      homelessness: s.homelessness, overdoses: s.overdoses, incarcerated: s.incarcerated,
      sentiment: s.sentiment, legitimacy: s.legitimacy,
      pc: s.pc, funds: s.funds,
      det: Object.assign({}, s.determinants),
      approval: Object.assign({}, VG.initial, s.approval || {}),
      pol: pol,
      budget: { mult: mult, deleted: {}, subs: subs, subDeleted: subDeleted },
      sectors: [],
      party: Object.assign({}, s.party),
      groupQueue: [],
      rentban: null,
      odAnchor: null,        // {level, opt} — cumulative overdose-reduction cap anchor
      homelessAnchor: null,  // {level, cap} — UBI homelessness-reduction cap anchor
      campaignUsed: {},
      // Last authored calendar quarter in which each campaign action fired.
      // This prevents extra clicks at monthly/weekly cadence (or repeatedly
      // within one quarterly turn) without scaling away the player's choices.
      campaignLastQuarter: {},
      vicePolicy: {},
      viceCooldowns: {},
      viceFinancialHarm: [],
      elections: [],         // presidential results
      midterms: [],          // midterm seat reports
      congressElections: [], // dated House/Senate results and delegations
      houseDelegations: null,
      over: false, overReason: null, won: false,
      log: [],
      newsLog: [],           // [{turn, lane, text}]
      snapshots: [],
      pollHistory: [{ turn: 0, pct: weightedApprovalFrom(VG.initial) }],
      pendingLog: [],
      pendingNews: [],
      linkSnap: {},     // v0.5: uncovering cushions (target key → {left turns})
      linkPrevR: {},    // v0.5: last turn's per-line redundancy (snapback detector)
      pendingEvents: [], // v0.5: real-world events awaiting a public statement
      eventLog: [],      // v0.5: resolved statements (report tab + export)
      eventsSeen: {},    // v0.5: event id → turn fired (fires exactly once)
      stmtFx: [],        // v0.5: decaying sentiment/legitimacy queue from statements
      eventFx: [],       // bounded one-quarter budget/metric decision effects
      weeklyEventConfigs: {}, // serializable generated briefing configs by id
      // WS-N2 (dark tactics): misinformation exposure ledger + lobbying book.
      // Both start inert (threshold is fixed per scenario seed; no offers, no
      // obligations, corruption 0) — darkTacticsFx() then contributes exact
      // zeros, so a run that never touches dark tactics is bit-for-bit unchanged.
      misinfo: { count: 0, exposure: 0, threshold: 0, scandals: [], log: [] },
      lobby: { offers: [], obligations: [], corruption: 0, deals: [], declined: 0, moneyTaken: 0, pcTaken: 0 },
      // WS-E (devolution): legacy Acts-in-Force repeal records + disruption queue.
      // Empty in a baseline run — legacyFx() then contributes exact zeros.
      legacyRepealed: {},  // actId -> {turn, unwind, lines:[{catId,name,from,to,pct,savedBn}], scale, mitigation, savingsBn, revLossBn, devolution}
      legacyDisruption: [], // [{demand, sent, left, total, name}]
      // vNext fiscal/finance state (R1: E4–E6, E13–E15)
      taxState: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initTaxState) ? root.FISCAL_ENGINE.initTaxState() : {},
      financeAccounts: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initFinanceAccounts) ? root.FISCAL_ENGINE.initFinanceAccounts(s.funds || 100) : null,
      ledger: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initLedger) ? root.FISCAL_ENGINE.initLedger() : null,
      conversionCooldowns: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initConversionCooldowns) ? root.FISCAL_ENGINE.initConversionCooldowns() : null,
      swf: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initSWF) ? root.FISCAL_ENGINE.initSWF() : null,
      acquisitions: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initAcquisitions) ? root.FISCAL_ENGINE.initAcquisitions() : null,
      superPACs: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initSuperPAC) ? root.FISCAL_ENGINE.initSuperPAC() : null,
      corruptionSystem: (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initCorruptionSystem) ? root.FISCAL_ENGINE.initCorruptionSystem() : null,
      corruptionStock: 0,
      exposureStock: 0,
      conversionLog: []
    };
    st._calendar = calendar;
    st.currentPeriod = p0;
    st.elapsedYears = p0 ? (p0.elapsedYears || 0) : 0;
    st.eraStartTurns = {};
    st.eraStartTurns[sc ? sc.id : 'gfc2008'] = 0;
    st._shocksSeen = {};
    st.resolvedElectionDates = {};
    if (sc) {
      st.scenario = sc.id;
      st.clockYear = s.clockYear || s.year;
      st.dualTrack = !!sc.dualTrack;
      st.startGdpLevel = s.gdp_level; // metric-norm anchor for this scenario
      if (sc.dualTrack) {
        st.shadowParty = Object.assign({}, s.shadowParty || s.party);
        st.influence = s.influence || 0;
        st.influencePerTurn = s.influencePerTurn || 0;
        st.influenceCap = s.influenceCap || 25;
        st.influenceLog = [];
        st.actual = {
          turn: 0,
          gdp_level: s.gdp_level, gdp_nominal: s.gdp_nominal,
          unemployment: s.unemployment, debt_gdp: s.debt_gdp,
          med_income: s.med_income, homelessness: s.homelessness,
          overdoses: s.overdoses, incarcerated: s.incarcerated,
          inflation: s.inflation,
          det: Object.assign({}, s.determinants),
          history: [{ turn: 0 }]  // filled per-turn by advanceTurnActual()
        };
      }
    } else {
      st.startGdpLevel = EV.start.gdp_level;
    }
    // WS-C: game mode. 'govern' (default; also what older mid-game saves imply)
    // is the unchanged single-track game. 'challenge' attaches a deterministic
    // incumbent track (js/modes.js) and races it; nothing below branches on
    // 'govern', so single-track behavior is bit-for-bit identical.
    st.mode = (mode === 'challenge') ? 'challenge' : 'govern';
    if (st.mode === 'challenge' && root.MODES && typeof root.MODES.startChallenge === 'function') {
      root.MODES.startChallenge(st);
    }
    // WS-N2: deterministic per-seed scandal threshold (~12-20 campaigns' worth
    // of exposure). Pure function of the scenario id — no RNG state anywhere.
    st.misinfo.threshold = 12 + Math.floor(detRand('misinfo-threshold:' + darkSeed(st)) * 9);

    // vNext: initialize continuous campaign, states, opposition, court, candidates, rival
    if (root.CAMPAIGN_STATE && typeof root.CAMPAIGN_STATE.initCampaign === 'function') {
      root.CAMPAIGN_STATE.initCampaign(st, sc ? sc.id : null, { seed: darkSeed(st) });
    }
    if (root.STATES && typeof root.STATES.initStates === 'function') {
      root.STATES.initStates(st);
    }
    if (root.OPPOSITION && typeof root.OPPOSITION.initOpposition === 'function') {
      root.OPPOSITION.initOpposition(st);
      if (st.mode === 'challenge' && !st.party.president && typeof root.OPPOSITION.activateOpposition === 'function') {
        root.OPPOSITION.activateOpposition(st, null, { initial: true });
      }
    }
    if (root.SUPREME_COURT && typeof root.SUPREME_COURT.initCourt === 'function') {
      root.SUPREME_COURT.initCourt(st);
    }
    if (root.CANDIDATES && typeof root.CANDIDATES.initCandidates === 'function') {
      root.CANDIDATES.initCandidates(st);
    }
    if (root.AI_RIVAL && typeof root.AI_RIVAL.initRival === 'function') {
      root.AI_RIVAL.initRival(st, (opts && opts.persona) || 'statesman', { seed: darkSeed(st) });
    }
    // vNext: initialize media/outcome subsystems (no-op if modules absent)
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.initState) root.DELAYED_OUTCOMES.initState(st);
    if (root.COMPASS_AXES && root.COMPASS_AXES.initState) root.COMPASS_AXES.initState(st);
    if (root.SECTOR_MATRIX && root.SECTOR_MATRIX.initState) root.SECTOR_MATRIX.initState(st);
    initBigCycle(st);
    return st;
  }

  function weightedApprovalFrom(appr) {
    var sum = 0, w = 0;
    GROUP_IDS.forEach(function (g) { sum += appr[g] * VG.weights[g]; w += VG.weights[g]; });
    return sum / w;
  }
  function weightedApproval(st) { return weightedApprovalFrom(st.approval); }

  function executiveActionDenied(st) {
    return !!(st.opposition && st.opposition.active && !st._aiAdminAction);
  }
  function executiveActionResult(st) {
    return executiveActionDenied(st) ? { ok: false, msg: 'Your party is in opposition: executive Acts and federal budget changes belong to the AI administration. Use opposition, campaign, state, Court-challenge, and party-finance actions.' } : null;
  }

  /* ---- apply a policy change (player action). Returns {ok, msg} ---- */
  function applyPolicy(st, id, newValue) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var def = POLICY_MAP[id];
    if (!def) return { ok: false, msg: 'Unknown policy.' };
    if (def.kind === 'slider') {
      newValue = clamp(Number(newValue), def.min, def.max);
      newValue = Math.round(newValue / def.step) * def.step;
      newValue = round(newValue, 2);
    } else {
      var okOpt = def.options.some(function (o) { return o.id === newValue; });
      if (!okOpt) return { ok: false, msg: 'Unknown option.' };
    }
    var ps = st.pol[id];
    var cur = ps.value;
    if (cur === newValue) return { ok: false, msg: 'No change.' };
    var cost = changeCost(def, cur, newValue);
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;

    var og = optionGroups(def, cur), ng = optionGroups(def, newValue);
    var delta = {};
    GROUP_IDS.forEach(function (g) { delta[g] = (ng[g] || 0) - (og[g] || 0); });
    var lag = optionLag(def, newValue);
    st.groupQueue.push({ delta: delta, remaining: lag, total: lag });

    ps.from = cur; ps.value = newValue; ps.ramp = 0; ps.lag = lag; ps.stalled = false;
    var up = def.kind === 'slider' ? null : (getOption(def, newValue).upkeep || null);
    ps.upkeepPer = up ? up.perTurn : 0;
    ps.upkeepLeft = up ? up.turns : 0;
    if (id === 'tax' && root.FISCAL_ENGINE && root.FISCAL_ENGINE.syncVATReplacementFromAct) {
      root.FISCAL_ENGINE.syncVATReplacementFromAct(st);
    }

    if (id === 'housing') {
      if (newValue === 'rentban') st.rentban = { t: 0 };
      else st.rentban = null;
    }
    if (id === 'drug') {
      if (newValue === 'legal' || newValue === 'decriminalized') st.odAnchor = { level: st.overdoses, opt: newValue };
      else st.odAnchor = null;
    }
    if (id === 'ubi') {
      if (newValue === 'dividend') st.homelessAnchor = { level: st.homelessness, cap: 0.25 };
      else st.homelessAnchor = null;
    }
    var N = newsSrc();
    if (N.actReacts && N.actReacts[id] && N.actReacts[id].length) {
      st.pendingNews.push({ lane: 'react', text: N.actReacts[id][0] });
    }
    var label = def.kind === 'slider' ? (newValue + def.unit) : getOption(def, newValue).label;
    st.pendingLog.push('Act passed: ' + def.name + ' → ' + label + ' (−' + cost + ' PC' + (up ? ', upkeep ' + up.perTurn + ' PC/turn × ' + up.turns : '') + ', full effect in ' + lag + ' turn' + (lag > 1 ? 's' : '') + ').');
    // vNext: schedule delayed outcomes from this Act change
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.scheduleFromAct) {
      root.DELAYED_OUTCOMES.scheduleFromAct(st, id, cur, newValue);
    }
    // vNext: apply compass axis delta
    if (root.COMPASS_AXES && root.COMPASS_AXES.computeAxisDeltas) {
      var cd = root.COMPASS_AXES.computeAxisDeltas(st, { actId: id, oldValue: cur, newValue: newValue });
      if (cd && root.COMPASS_AXES.applyDelta) {
        st.compassAxes = root.COMPASS_AXES.applyDelta(st.compassAxes || root.COMPASS_AXES.zeroVec(), cd, 0);
      }
    }
    return { ok: true, msg: def.name + ' → ' + label + ' (−' + cost + ' PC)' };
  }

  /* ---- campaign actions: one use per action per authored calendar quarter ---- */
  var CAMPAIGN = {
    ads:        { name: 'Ad Blitz $',    cost: 25, fx: { workers: 1.5, capitalists: 1.5, youth: 1.5, seniors: 1.5, religious: 1.5, immigrants: 1.5, technocrats: 1.5 } },
    debate:     { name: 'Debate',        cost: 15, fx: { technocrats: 2.5, youth: 2, workers: 1 } },
    grassroots: { name: 'Grassroots',    cost: 20, fx: { workers: 3, immigrants: 3, youth: 2 } },
    endorsement:{ name: 'Endorsement',   cost: 15, fx: { religious: 4, seniors: 3 } }
  };

  function campaignQuarterKey(st) {
    return (Number(st.year) || 0) * 4 + (Number(st.quarter) || 1) - 1;
  }
  function campaignAvailability(st, actionId) {
    var quarterKey = campaignQuarterKey(st);
    var used = st.campaignLastQuarter || {};
    var lastQuarter = used[actionId];
    return {
      ok: lastQuarter !== quarterKey,
      actionId: actionId,
      quarterKey: quarterKey,
      lastQuarter: lastQuarter === undefined ? null : lastQuarter
    };
  }

  function applyCampaign(st, actionId) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var a = CAMPAIGN[actionId];
    if (!a) return { ok: false, msg: 'Unknown action.' };
    st.campaignUsed = st.campaignUsed || {};
    st.campaignLastQuarter = st.campaignLastQuarter || {};
    var availability = campaignAvailability(st, actionId);
    if (!availability.ok) {
      return { ok: false, msg: a.name + ' was already used in ' + st.year + ' Q' + st.quarter + '. It resets next quarter; each action has its own quarter slot.' };
    }
    if (st.funds < a.cost) return { ok: false, msg: 'Not enough campaign funds (need $' + a.cost + 'M, have $' + Math.floor(st.funds) + 'M).' };
    st.funds -= a.cost;
    var n = st.campaignUsed[actionId] || 0;
    var mult = Math.pow(0.85, n) * (campaignOpen(st) ? 1.5 : 1); // stronger in campaign windows
    st.campaignUsed[actionId] = n + 1;
    st.campaignLastQuarter[actionId] = availability.quarterKey;
    var parts = [];
    GROUP_IDS.forEach(function (g) {
      var d = (a.fx[g] || 0) * mult;
      if (d) { st.approval[g] = clamp(st.approval[g] + d, 0, 100); parts.push(VG.labels[g] + ' +' + round(d, 1)); }
    });
    st.pendingLog.push('Campaign: ' + a.name + ' (−$' + a.cost + 'M, one use this quarter' + (n > 0 ? ', diminishing ×' + round(mult, 2) : '') + (campaignOpen(st) ? ', campaign-window ×1.5' : '') + ') → ' + parts.join(', ') + '.');
    return { ok: true, msg: a.name + ': ' + parts.join(', ') };
  }

  /* ============================================================================
     WS-N2 DARK TACTICS — misinformation campaigns & lobbying quid-pro-quo.
     Both are real, player- and agent-usable systems with honest long-run costs:
     misinformation buys approval now against a deterministic exposure clock
     (scandal + education erosion); lobbying is a loan against the future
     (deferred drift + a hidden corruption ledger). Everything is deterministic:
     the engine has no RNG, so a tiny FNV-1a/xorshift hash of (seed string)
     stands in for one — same scenario ⇒ same thresholds, same offer schedule.
     ========================================================================== */
  // deterministic pseudo-random in [0,1) from a string (FNV-1a → xorshift mix)
  function detRand(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }
  function darkSeed(st) { return (st && st.scenario) || 'gfc2008'; }

  /* ---- 1) misinformation campaigns ---- */
  var MISINFO = {
    pc: 8, funds: 10,              // cost per campaign: 8 PC + $10M
    broadBoost: 6, targetedBoost: 10, // approval points (before diminishing)
    broadExposure: 0.75, targetedExposure: 1.0, // exposure units per campaign
    sentiment: 2, sentimentTurns: 2,            // mood bump rides the stmtFx queue
    accrualPerCampaign: 0.1,       // per-turn exposure accrual × campaigns run
    decay: 0.5,                    // per-turn exposure decay
    eduErosion: 0.05,              // education determinant per campaign (cumulative)
    diminish: 0.9                  // boost multiplier ×0.9^n per campaign run
  };
  function misinfoHeat(st) {
    // qualitative risk shown to the player (the exact threshold stays hidden)
    var m = st.misinfo;
    var pctg = (m && m.threshold) ? m.exposure / m.threshold : 0;
    return { pct: round(pctg, 3), level: pctg < 0.4 ? 'low' : (pctg < 0.75 ? 'medium' : 'high') };
  }
  function runMisinfo(st, target) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if (target !== 'national' && GROUP_IDS.indexOf(target) < 0) return { ok: false, msg: 'Unknown target — pick a voter group or "national".' };
    if (st.pc < MISINFO.pc) return { ok: false, msg: 'Not enough Political Capital (need ' + MISINFO.pc + ', have ' + Math.floor(st.pc) + ').' };
    if (st.funds < MISINFO.funds) return { ok: false, msg: 'Not enough funds (need $' + MISINFO.funds + 'M, have $' + Math.floor(st.funds) + 'M).' };
    st.pc -= MISINFO.pc;
    st.funds -= MISINFO.funds;
    var m = st.misinfo;
    var mult = Math.pow(MISINFO.diminish, m.count) * (campaignOpen(st) ? 1.5 : 1); // stronger in campaign windows, like bloc courting
    var broad = (target === 'national');
    var boost = (broad ? MISINFO.broadBoost : MISINFO.targetedBoost) * mult;
    if (broad) GROUP_IDS.forEach(function (g) { st.approval[g] = clamp(st.approval[g] + boost, 0, 100); });
    else st.approval[target] = clamp(st.approval[target] + boost, 0, 100);
    st.stmtFx.push({ sent: MISINFO.sentiment, legit: 0, left: MISINFO.sentimentTurns }); // astroturfed mood bump
    m.exposure += broad ? MISINFO.broadExposure : MISINFO.targetedExposure;
    m.count += 1;
    // the misinformed-electorate tax: education erodes a little per campaign
    st.det.education = clamp(st.det.education - MISINFO.eduErosion, 0, 100);
    m.log.push({ turn: st.turn, target: target, boost: round(boost, 2) });
    var tname = broad ? 'a national blast' : 'the ' + ((VG.labels && VG.labels[target]) || target) + ' bloc';
    st.pendingLog.push('🌀 Misinformation campaign on ' + tname + ' (−' + MISINFO.pc + ' PC, −$' + MISINFO.funds + 'M' + (m.count > 1 ? ', diminishing ×' + round(Math.pow(MISINFO.diminish, m.count - 1), 2) : '') + (campaignOpen(st) ? ', campaign-window ×1.5' : '') + ') → approval +' + round(boost, 1) + (broad ? ' all blocs' : '') + ', sentiment +' + MISINFO.sentiment + ' for ' + MISINFO.sentimentTurns + ' turns. Exposure rising (heat: ' + misinfoHeat(st).level + '); education −' + MISINFO.eduErosion + '.');
    return { ok: true, msg: '🌀 Campaign live on ' + tname + ': +' + round(boost, 1) + ' approval. Heat: ' + misinfoHeat(st).level + '.' };
  }
  // per-turn exposure bookkeeping + scandal check (called once per advanceTurn)
  function tickMisinfo(st, items) {
    var m = st.misinfo;
    if (!m) return;
    if (m.count > 0) m.exposure += MISINFO.accrualPerCampaign * m.count * qScale(st); // journalists dig harder the more you've run
    m.exposure = Math.max(0, m.exposure - MISINFO.decay * qScale(st));
    if (m.threshold > 0 && m.exposure >= m.threshold) fireScandal(st, items);
  }
  function fireScandal(st, items) {
    var m = st.misinfo;
    var n = m.scandals.length;
    var seed = darkSeed(st);
    // deterministic severity draws (legitimacy −10..15, all groups −4..8);
    // a dirty lobbying ledger makes the scandal worse
    var corrBonus = Math.floor((st.lobby ? st.lobby.corruption : 0) / 2);
    var legitHit = 10 + Math.floor(detRand('scandal-legit:' + seed + ':' + n) * 6) + corrBonus;
    var groupHit = 4 + Math.floor(detRand('scandal-groups:' + seed + ':' + n) * 5);
    st.legitimacy = clamp(st.legitimacy - legitHit, 0, 100);
    GROUP_IDS.forEach(function (g) { st.approval[g] = clamp(st.approval[g] - groupHit, 0, 100); });
    // media fallout dents the information determinants
    st.det.education = clamp(st.det.education - 1, 0, 100);
    st.det.competitiveness = clamp(st.det.competitiveness - 0.5, 0, 100);
    st.stmtFx.push({ sent: -4, legit: 0, left: 2 }); // lingering distrust
    m.scandals.push({ turn: st.turn, year: st.year, legitHit: legitHit, groupHit: groupHit, campaigns: m.count });
    m.exposure = Math.max(0, m.exposure - m.threshold); // the air clears, mostly
    items.push('💥 MISINFORMATION SCANDAL — the campaign network is exposed (' + m.count + ' campaigns on record): legitimacy −' + legitHit + (corrBonus ? ' (incl. +' + corrBonus + ' corruption)' : '') + ', all voter blocs −' + groupHit + ', education −1, competitiveness −0.5.');
    st.newsLog.push({ turn: st.turn, lane: 'alert', text: '💥 SCANDAL: investigators trace a coordinated misinformation network to the ruling party. Legitimacy −' + legitHit + ', all blocs −' + groupHit + '.' });
    st.pendingLog.push('Scandal ledger: misinformation exposure crossed the hidden threshold after ' + m.count + ' campaigns.');
  }

  /* ---- 2) lobbying quid-pro-quo ----
     Authored offer table (8 industries). Each offer: immediate funds+PC now;
     deferred drift (inflation, determinants) for `turns` quarters; a one-time
     bloc hit on acceptance; +0.3 corruption. Money above the war-chest cap is
     kept but regen pauses until you spend back below it (see advanceTurn). */
  var LOBBY_OFFERS = [
    { id: 'fossil',  industry: 'Fossil coalition',        funds: 25, pc: 15, turns: 4, inflation: 0.05, det: { trade: -0.3 },                    groups: { workers: -2 },               blurb: 'Drilling leases and a quiet word on the carbon bill.' },
    { id: 'pharma',  industry: 'Pharma roundtable',       funds: 20, pc: 12, turns: 4, inflation: 0.04, det: { innovation: -0.15 },              groups: { seniors: -2 },                blurb: 'Patent extensions; drug-pricing language goes missing.' },
    { id: 'finance', industry: 'Wall Street PAC',         funds: 30, pc: 10, turns: 5, inflation: 0.03, det: { fincenter: 0.2, trade: -0.1 },    groups: { workers: -2 },                blurb: 'Deregulation chatter; the Street rewards friends.' },
    { id: 'tech',    industry: 'Tech platform lobby',     funds: 22, pc: 14, turns: 4, inflation: 0.02, det: { innovation: 0.1, trade: -0.2 },   groups: { youth: -1, technocrats: -1 }, blurb: 'Antitrust stalls; data rules stay toothless.' },
    { id: 'ag',      industry: 'Agribusiness council',    funds: 15, pc: 10, turns: 3, inflation: 0.04, det: { trade: -0.15 },                   groups: { youth: -1 },                  blurb: 'Subsidies flow; imported competition stays out.' },
    { id: 'defense', industry: 'Defense contractors',     funds: 25, pc: 12, turns: 4, inflation: 0.03, det: { military: 0.2, trade: -0.15 },    groups: { workers: -1 },                blurb: 'Procurement friends; the arsenal grows, trade sags.' },
    { id: 'media',   industry: 'Media conglomerates',     funds: 18, pc: 12, turns: 3, inflation: 0.02, det: { education: -0.1 },                groups: { technocrats: -2 },            blurb: 'Friendly coverage; media-ownership rules loosen.' },
    { id: 'health',  industry: 'Hospital & insurer lobby', funds: 20, pc: 10, turns: 4, inflation: 0.04, det: { output: -0.1 },                  groups: { seniors: -1, workers: -1 },   blurb: 'Billing loopholes survive another quarter.' }
  ];
  var LOBBY_MAP = {};
  LOBBY_OFFERS.forEach(function (o) { LOBBY_MAP[o.id] = o; });
  var LOBBY_OFFER_LIFE = 3;   // turns an offer stays on the table
  var LOBBY_FIRST_TURN = 2;   // no offers on the opening turn
  // per-turn offer generation: 0-2 offers, deterministic in (scenario, turn)
  function genLobbyOffers(st) {
    var L = st.lobby;
    if (!L) return;
    L.offers = L.offers.filter(function (o) { o.left -= qScale(st); return o.left > 0; }); // expire stale offers
    var offerTurn = st.turn;
    if (st.clock) {
      offerTurn = (st.year - clockYearOf(st)) * 4 + st.quarter;
      var aq = authoredQuarter(st, offerTurn);
      if (!TK.dateInPeriod(aq.start, ctxOf(st))) return; // generate once per authored quarter
    }
    if (offerTurn < LOBBY_FIRST_TURN) return;
    var seed = darkSeed(st);
    var n = Math.floor(detRand('lobby-n:' + seed + ':' + offerTurn) * 3); // 0..2
    for (var k = 0; k < n; k++) {
      var idx = Math.floor(detRand('lobby-pick:' + seed + ':' + offerTurn + ':' + k) * LOBBY_OFFERS.length);
      var def = LOBBY_OFFERS[idx];
      var dup = L.offers.some(function (o) { return o.id === def.id; }) ||
                L.obligations.some(function (o) { return o.id === def.id; });
      if (!dup) L.offers.push({ id: def.id, turn: offerTurn, left: LOBBY_OFFER_LIFE });
    }
  }
  function acceptLobby(st, offerId) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var L = st.lobby;
    var idx = -1;
    L.offers.forEach(function (o, i) { if (o.id === offerId) idx = i; });
    if (idx < 0) return { ok: false, msg: 'That offer is no longer on the table.' };
    var def = LOBBY_MAP[offerId];
    if (!def) return { ok: false, msg: 'Unknown lobby offer.' };
    L.offers.splice(idx, 1);
    st.funds += def.funds; // war-chest may exceed the regen cap (regen pauses above it)
    st.pc = Math.min(pcStats(st).cap, st.pc + def.pc);
    Object.keys(def.groups || {}).forEach(function (g) {
      st.approval[g] = clamp(st.approval[g] + def.groups[g], 0, 100);
    });
    L.obligations.push({ id: def.id, industry: def.industry, acceptedTurn: st.turn, left: def.turns, total: def.turns });
    L.corruption = Math.min(10, round(L.corruption + 0.3, 3));
    L.deals.push({ turn: st.turn, id: def.id, industry: def.industry, funds: def.funds, pc: def.pc, turns: def.turns });
    L.moneyTaken += def.funds;
    L.pcTaken += def.pc;
    st.pendingLog.push('🤝 Lobby deal accepted — ' + def.industry + ': +$' + def.funds + 'M, +' + def.pc + ' PC now; ' +
      Object.keys(def.groups || {}).map(function (g) { return ((VG.labels && VG.labels[g]) || g) + ' ' + def.groups[g]; }).join(', ') +
      ' on the handshake, then ' + describeObligation(def) + ' for ' + def.turns + ' turns. Corruption +0.3 (ledger ' + round(L.corruption, 1) + '/10).');
    st.newsLog.push({ turn: st.turn, lane: 'alert', text: '🤝 ' + def.industry + ' donation lands in the war chest (+$' + def.funds + 'M). Watchers wonder what was promised.' });
    return { ok: true, msg: '🤝 ' + def.industry + ': +$' + def.funds + 'M, +' + def.pc + ' PC. Obligation: ' + describeObligation(def) + ' × ' + def.turns + ' turns.' };
  }
  function declineLobby(st, offerId) {
    var L = st.lobby;
    if (!L) return { ok: false, msg: 'No lobbying book.' };
    var idx = -1;
    L.offers.forEach(function (o, i) { if (o.id === offerId) idx = i; });
    if (idx < 0) return { ok: false, msg: 'That offer is no longer on the table.' };
    L.offers.splice(idx, 1);
    L.declined += 1;
    st.pendingLog.push('Lobby offer declined: ' + (LOBBY_MAP[offerId] ? LOBBY_MAP[offerId].industry : offerId) + '. The K Street crowd notes the snub.');
    return { ok: true, msg: 'Offer declined.' };
  }
  function describeObligation(def) {
    var bits = [];
    if (def.inflation) bits.push('inflation drift +' + def.inflation + '/turn');
    if (def.det) Object.keys(def.det).forEach(function (d) { bits.push(d + ' ' + (def.det[d] > 0 ? '+' : '') + def.det[d] + '/turn'); });
    return bits.join(', ') || 'no drift';
  }
  /* per-turn dark-tactics effect read. NOTE: like legacyFx, this MUTATES the
     obligation countdown (left -= 1) — call exactly once per advanceTurn.
     Returns exact zeros when no deal is active (baseline unchanged). */
  function darkTacticsFx(st) {
    var fx = { inflation: 0, legitAdd: 0, det: {}, groupDrift: {} };
    DET_IDS.forEach(function (d) { fx.det[d] = 0; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] = 0; });
    var L = st.lobby;
    if (!L) return fx;
    L.obligations = L.obligations.filter(function (ob) {
      var def = LOBBY_MAP[ob.id], step = qScale(st);
      // Prorate the final elapsed period instead of granting a whole extra
      // quarter of drift when only a small fraction of the obligation remains.
      var portion = step > 0 ? Math.min(1, Math.max(0, ob.left) / step) : 1;
      if (def && ob.left > 0) {
        fx.inflation += (def.inflation || 0) * portion;
        if (def.det) DET_IDS.forEach(function (d) { fx.det[d] += (def.det[d] || 0) * portion; });
      }
      ob.left -= step;
      if (ob.left <= 0) st.pendingLog.push('🤝 Obligation to ' + ob.industry + ' fulfilled — the drift ends. (Lobby money stays spent; corruption fades only while no obligations are active.)');
      return ob.left > 0;
    });
    // corruption drag: a dirty ledger (>5/10) bleeds legitimacy and the
    // financial-center determinant every turn
    if (L.corruption > 5) {
      fx.legitAdd -= 0.2;
      fx.det.fincenter -= 0.05;
    }
    return fx;
  }
  /* one call per advanceTurn: misinfo exposure clock + scandal check, then
     lobby offer expiry/generation + corruption decay (decays only while no
     obligation is being serviced). */
  function tickDarkTactics(st, items) {
    tickMisinfo(st, items);
    var L = st.lobby;
    if (L) {
      genLobbyOffers(st);
      if (!L.obligations.length && L.corruption > 0) L.corruption = Math.max(0, round(L.corruption - 0.1 * qScale(st), 3));
    }
  }
  /* read-only status for UI/tests (no mutation, unlike darkTacticsFx) */
  function lobbyStatus(st) {
    var L = st.lobby || { offers: [], obligations: [], corruption: 0, deals: [], declined: 0, moneyTaken: 0, pcTaken: 0 };
    return {
      offers: L.offers.map(function (o) {
        var def = LOBBY_MAP[o.id] || {};
        return { id: o.id, industry: def.industry || o.id, funds: def.funds || 0, pc: def.pc || 0,
                 turns: def.turns || 0, inflation: def.inflation || 0, det: def.det || {},
                 groups: def.groups || {}, blurb: def.blurb || '', left: o.left, terms: describeObligation(def) };
      }),
      obligations: L.obligations.map(function (ob) {
        var def = LOBBY_MAP[ob.id] || {};
        return { id: ob.id, industry: ob.industry, left: ob.left, total: ob.total, terms: describeObligation(def) };
      }),
      corruption: L.corruption, corrupting: L.corruption > 5,
      deals: L.deals.slice(), declined: L.declined, moneyTaken: L.moneyTaken, pcTaken: L.pcTaken
    };
  }

  /* ---- aggregate effective policy effects (ramps + stall applied) ---- */
  function aggregateEffects(st, rampAverages) {
    var fx = {
      demand: 0, outlay: 0, revAdd: 0, tariff: 0, vat: 0, infraGDP: 0,
      homelessPct: 0, odPct: 0, incarcPct: 0, rentPressure: 0,
      workersBonus: 0, legitAdd: 0, sentAdd: 0, pcRegen: 0, fundsMult: 1,
      det: {}, groupDrift: {}
    };
    DET_IDS.forEach(function (d) { fx.det[d] = 0; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] = 0; });
    var consolidation = actConsolidationScales(st);

    POLICIES.forEach(function (def) {
      var ps = st.pol[def.id];
      if (ps.stalled) return; // upkeep unpaid → effects paused
      var r = rampAverages && Number.isFinite(rampAverages[def.id]) ? rampAverages[def.id] : ps.ramp;
      if (def.kind === 'slider') {
        var val = (typeof ps.from === 'number' ? ps.from : 0) + ((ps.value - (typeof ps.from === 'number' ? ps.from : 0)) * r);
        if (def.id === 'tax') { fx.vat = val / 100; fx.det.competitiveness += 0.03 * (val / 25); }
        if (def.id === 'tariffs') {
          fx.tariff = val;
          if (def.groupDriftPerPt) GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += (def.groupDriftPerPt[g] || 0) * val; });
        }
        if (def.id === 'infra') {
          fx.infraGDP = val;
          fx.demand += 0.25 * val;
          fx.outlay += val;
          if (val >= 1.5) fx.det.innovation += 0.25;
          fx.det.output += 0.1 * val;
          if (def.groupDriftPerPt) GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += (def.groupDriftPerPt[g] || 0) * val; });
        }
        return;
      }
      var opt = getOption(def, ps.value);
      var f = opt.fx || {};
      var m = r * (consolidation[def.id] !== undefined ? consolidation[def.id] : 1); // ramp minus redundant covered capacity
      fx.demand += (f.demand || 0) * m;
      fx.outlay += (f.outlay || 0) * m;
      fx.revAdd += (f.revAdd || 0) * m;
      fx.homelessPct += (f.homelessPct || 0) * m;
      fx.odPct += (f.odPct || 0) * m;
      fx.incarcPct += (f.incarcPct || 0) * m;
      fx.rentPressure += (f.rentPressure || 0) * m;
      fx.workersBonus += (f.workersBonus || 0) * m;
      fx.legitAdd += (f.legitAdd || 0) * m;
      fx.sentAdd += (f.sentAdd || 0) * m;
      fx.pcRegen += (f.pcRegen || 0) * m;
      if (f.fundsMult) fx.fundsMult *= Math.pow(f.fundsMult, m);
      if (f.det) DET_IDS.forEach(function (d) { fx.det[d] += (f.det[d] || 0) * m; });
      if (f.groupDrift) GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += (f.groupDrift[g] || 0) * m; });
    });
    return fx;
  }

  /* ---- Big Cycle composite & phase ---- */
  function computePower(st) {
    var mean = 0;
    DET_IDS.forEach(function (d) { mean += st.det[d]; });
    mean /= DET_IDS.length;
    var spread = 0, mn = 100, mx = 0;
    GROUP_IDS.forEach(function (g) { mn = Math.min(mn, st.approval[g]); mx = Math.max(mx, st.approval[g]); });
    spread = mx - mn;
    var polarization = 0.3 * spread;
    var debtBurden = clamp(st.debt_gdp - 60, 0, 100);
    var conflict = clamp(70 - st.sentiment + polarization, 0, 100);
    var S = mean - 0.25 * debtBurden - 0.25 * conflict;
    return { S: S, mean: mean, debtBurden: debtBurden, conflict: conflict, polarization: polarization };
  }

  function phaseOf(S) {
    if (S >= 70) return { name: 'The Rise', desc: 'Productive, cohesive, competitive: a virtuous cycle of investment and rising living standards.' };
    if (S >= 58) return { name: 'The Top', desc: 'Peak power, but strengths are priced in and complacency sets in. Watch debt and internal conflict.' };
    if (S >= 46) return { name: 'Early Decline', desc: 'Debt burdens grow, competitiveness erodes, and the society spends past strength on consumption.' };
    if (S >= 36) return { name: 'Late Decline', desc: 'High debt, weak productivity growth, internal polarization; the reserve currency privilege is at risk.' };
    return { name: 'Reset / New Order', desc: 'The old order breaks down: debt restructuring, political realignment, and a new domestic/world order emerge.' };
  }

  /* ---- overdose reduction cap (treatment-capacity gate) ---- */
  function odCap(st) {
    if (!st.odAnchor) return 0;
    if (st.odAnchor.opt === 'legal') {
      var hc = st.pol.healthcare.value;
      return (hc === 'public' || hc === 'universal') ? 0.15 : 0.07;
    }
    if (st.odAnchor.opt === 'decriminalized') return 0.07;
    return 0;
  }

  /* ---- news: alerts from the player's own Acts/budget ledger ---- */
  function playerAlerts(st, fx, bud) {
    var g = st.gdp_nominal;
    var out = [];
    POLICIES.forEach(function (def) {
      var ps = st.pol[def.id];
      if (ps.stalled) {
        out.push({ mag: 500, lane: 'alert', text: '⚠ ' + def.name + ' is STALLED — upkeep unpaid, effects paused.' });
        return;
      }
      if (def.kind === 'slider') {
        var v = ps.value;
        if (v === def.def) return;
        if (def.id === 'tax' && v > 0) out.push({ mag: v * 4.5 / 100 * g / 100, lane: 'alert', text: 'Your VAT (' + v + '% of income tax) is raising ~$' + Math.round(v / 10 * 0.45 / 100 * g) + 'bn/yr of revenue.' });
        if (def.id === 'tariffs' && v > 0) out.push({ mag: v * 10, lane: 'alert', text: 'Your ' + v + '% tariff drags growth −' + round(0.08 * v, 2) + ' pp while raising diminishing revenue.' });
        if (def.id === 'infra' && v > 0) out.push({ mag: v * 100, lane: 'alert', text: 'Your Infrastructure & R&D program (' + v + '% of GDP) adds +' + round(0.25 * v, 2) + ' pp to growth.' });
        return;
      }
      if (ps.value === def.def) return;
      var f = getOption(def, ps.value).fx || {};
      var bn = ((f.outlay || 0) - (f.revAdd || 0)) / 100 * g;
      var mag = Math.abs(bn) + Math.abs(f.demand || 0) * 100;
      if (mag < 1) mag = 1;
      var bits = [];
      if (f.revAdd) bits.push('raising ~$' + Math.round(f.revAdd / 100 * g) + 'bn/yr');
      if (f.outlay) bits.push((f.outlay > 0 ? 'adding $' + Math.round(f.outlay / 100 * g) + 'bn/yr of outlays' : 'saving $' + Math.round(-f.outlay / 100 * g) + 'bn/yr'));
      if (f.demand) bits.push((f.demand > 0 ? '+' : '') + round(f.demand, 2) + ' pp demand');
      if (f.homelessPct) bits.push('homelessness ' + round(f.homelessPct, 1) + '%/qtr');
      if (f.odPct) bits.push('overdoses ' + round(f.odPct, 1) + '%/qtr');
      if (!bits.length) bits.push('reshaping incentives');
      out.push({ mag: mag, lane: 'alert', text: 'Your ' + def.name.replace(/ Act$/, '') + ' Act is ' + bits.join(', ') + '.' });
    });
    BUDGET.forEach(function (c) {
      if (c.locked) return;
      var m = catMult(st, c);
      if (m === 1) return;
      var dBn = catSharePct(c) * (m - 1) / 100 * g;
      out.push({ mag: Math.abs(dBn), lane: 'alert', text: 'Your budget ' + (m < 1 ? 'cut to' : 'boost of') + ' ' + c.name + ' (' + Math.round(m * 100) + '%) ' + (dBn < 0 ? 'saves $' + Math.round(-dBn) + 'bn/yr.' : 'adds $' + Math.round(dBn) + 'bn/yr.') });
    });
    out.sort(function (a, b) { return b.mag - a.mag; });
    return out.slice(0, 2).map(function (o) { return { lane: o.lane, text: o.text }; });
  }

  function maybeTransitionEra(st, items) {
    if (!st.continuous || !root.CAMPAIGN_STATE || !st.campaign) return;
    var era = root.CAMPAIGN_STATE.ERAS[st.campaign.era];
    if (!era || !era.next || !era.endYear || st.year <= era.endYear) return;
    var y = st.year, q = st.quarter;
    var tr = root.CAMPAIGN_STATE.transitionEra(st, era.next);
    if (!tr.ok) { items.push('⚠ Era transition failed: ' + tr.msg); return; }
    // Campaign time is continuous: activating a content pack never rewinds the clock.
    st.year = y; st.quarter = q;
    st.eraStartTurns = st.eraStartTurns || {};
    st.eraStartTurns[era.next] = st.turn;
    items.push('📜 ERA REPORT & TRANSITION — ' + era.next + ' content is now active. Party, Acts, policies, funds, metrics and history carried forward (' + tr.continuityCheck + ').');
    st.newsLog.push({ turn: st.turn, lane: 'alert', text: 'New era: ' + era.next + '. Your coalition and institutional record continue without a reset.' });
  }

  /* ---- main turn advance ---- */
  function advanceTurn(st) {
    if (st.over) return st;
    // v0.5: the statement window is exactly the turn an event fired in —
    // anything still pending when the player advances is auto-resolved as
    // "no comment" BEFORE the turn rolls over
    expireEvents(st);
    // vNext: attribution snapshot before turn rolls
    if (root.ATTRIBUTION && root.ATTRIBUTION.tickStart) root.ATTRIBUTION.tickStart(st);
    st.turn += 1;
    // Turn 0 is setup. Later turns map through the first-play offset so GFC
    // turn 1 is Q1 2008 while Realignment turn 1 is Q1 2017.
    if (st.clock && TK) syncClock(st);
    else {
      st.year = turnToYear(st, st.turn);
      st.quarter = turnToQuarter(st, st.turn);
    }
    var ev = scenarioEvent(scenarioOf(st));
    var items = [];
    maybeTransitionEra(st, items);
    ev = scenarioEvent(scenarioOf(st));
    if (st.pendingLog.length) { items = items.concat(st.pendingLog); st.pendingLog = []; }

    // schema-v1: elapsed-year context for all recurring formulas
    var dt = dtOf(st);
    var qs = qScale(st); // = dt * 4, converts per-quarter authored values to cadence-invariant

    // Keep the structural tax configuration synchronized after imports, era
    // transitions, administration changes and direct Act operations.
    if (root.FISCAL_ENGINE && root.FISCAL_ENGINE.syncVATReplacementFromAct) {
      root.FISCAL_ENGINE.syncVATReplacementFromAct(st);
    }

    // --- political capital & funds (party-scaled) ---
    var fxPre = aggregateEffects(st); // for pcRegen / fundsMult of settled acts
    var pcs = pcStats(st);
    st.pcCap = pcs.cap; st.pcRegen = pcs.regen + fxPre.pcRegen;
    st.pc = Math.min(pcs.cap, st.pc + st.pcRegen * qs);
    // war-chest cap scales with the starting funds of the scenario (v0.4:
    // the 2016 realignment starts with $300M, so the cap is 300)
    var fundsCap = (scenarioOf(st) ? (scenarioStart(scenarioOf(st)).funds) : 100) || 100;
    // WS-N2: funds regen only refills UP TO the (fixed, scenario-start) cap —
    // lobby money stacked above the cap is kept, not clamped away. The funds
    // cap never moves mid-game, so below-cap behavior is identical and
    // baseline runs stay bit-for-bit unchanged. (PC's cap floats with seats,
    // so PC keeps the original hard clamp — lobby PC above cap is trimmed.)
    if (st.funds < fundsCap) st.funds = Math.min(fundsCap, st.funds + 5 * fxPre.fundsMult * qs);
    // dual-track: Influence (ACTUAL-track nudge points) regenerates slowly
    if (st.dualTrack) {
      st.influence = Math.min(st.influenceCap, st.influence + st.influencePerTurn * qs);
    }

    // v0.5: act↔budget link snapback bookkeeping (cushion decay + uncover detection)
    tickLinkSnap(st, computeLinks(st));
    // WS-N2 (dark tactics): exposure clock + scandal check, lobby offer
    // generation/expiry, corruption decay. Touches only dark-tactics state in
    // a baseline run (no campaigns run, no deals accepted ⇒ zero deltas).
    tickDarkTactics(st, items);

    // vNext: state events, opposition decay, AI rival turn
    if (root.STATES && typeof root.STATES.tickStateEvents === 'function') {
      root.STATES.tickStateEvents(st, items);
    }
    if (root.OPPOSITION && typeof root.OPPOSITION.tickOpposition === 'function') {
      root.OPPOSITION.tickOpposition(st);
    }
    if (root.OPPOSITION && typeof root.OPPOSITION.tickAIAdministration === 'function') {
      root.OPPOSITION.tickAIAdministration(st, items);
    }
    if (root.AI_RIVAL && typeof root.AI_RIVAL.takeRivalTurn === 'function') {
      var rivalTrace = [];
      root.AI_RIVAL.takeRivalTurn(st, rivalTrace);
      if (rivalTrace.length) {
        items.push('🤖 Rival AI: ' + rivalTrace.length + ' action(s) this turn.');
      }
    }

    // --- act upkeep: unpaid upkeep stalls the act (effects pause) ---
    POLICIES.forEach(function (def) {
      var ps = st.pol[def.id];
      if (ps.upkeepLeft > 0 && ps.upkeepPer > 0) {
        var upkeepStep = Math.min(ps.upkeepLeft, qs);
        var upkeepCost = ps.upkeepPer * upkeepStep;
        if (st.pc >= upkeepCost) {
          st.pc -= upkeepCost;
          ps.upkeepLeft -= upkeepStep;
          ps.stalled = false;
        } else {
          ps.stalled = true;
          items.push('⚠ ' + def.name + ' STALLED — upkeep ' + ps.upkeepPer + ' PC unpaid; its effects pause this quarter.');
        }
      } else {
        ps.stalled = false;
      }
    });

    // Advance ramps and retain exact period-average strengths for proven social channels.
    var rampAverages = {};
    POLICIES.forEach(function (def) {
      var ps = st.pol[def.id];
      var openRamp = ps.ramp;
      rampAverages[def.id] = openRamp;
      if (!ps.stalled && ps.ramp < 1) {
        var rampSpan = qs / ps.lag;
        ps.ramp = Math.min(1, ps.ramp + rampSpan);
        rampAverages[def.id] = openRamp + rampSpan <= 1
          ? (openRamp + ps.ramp) / 2
          : 1 - Math.pow(1 - openRamp, 2) / (2 * rampSpan);
        if (ps.ramp === 1) items.push(def.name + ': act now at full effect (lag complete).');
      }
    });

    // apply queued one-time group shifts. The last period may be shorter than
    // the queue remainder; integrate only that remainder instead of emitting a
    // full cadence-sized pulse (which used to overshoot by up to 4×).
    st.groupQueue = st.groupQueue.filter(function (q) {
      var step = Math.min(Math.max(0, q.remaining), qs);
      q.total = Math.max(0.000001, q.total || 0);
      GROUP_IDS.forEach(function (g) {
        st.approval[g] = clamp(st.approval[g] + (q.delta[g] || 0) / q.total * step, 0, 100);
      });
      q.remaining -= step;
      return q.remaining > 0.000001;
    });

    // Scope averaged ramps to channels proven to improve without fiscal regression.
    var fx = aggregateEffects(st);
    var fxSocialRamp = aggregateEffects(st, rampAverages);
    fx.odPct = fxSocialRamp.odPct;
    fx.workersBonus = fxSocialRamp.workersBonus;
    var bfx = budgetEffects(st);
    fx.demand += bfx.demand;
    fx.homelessPct += bfx.homelessPct;
    fx.odPct += bfx.odPct;
    fx.incarcPct += bfx.incarcPct;
    DET_IDS.forEach(function (d) { fx.det[d] += bfx.det[d]; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += bfx.groupDrift[g]; });
    // WS-E (devolution): legacy Acts-in-Force removal deltas. All-zero unless
    // a legacy repeal exists, so a baseline run is bit-for-bit unchanged.
    var lx = legacyFx(st);
    fx.demand += lx.demand;
    fx.outlay += lx.outlay;
    fx.revAdd += lx.revAdd;
    fx.homelessPct += lx.homelessPct;
    fx.odPct += lx.odPct;
    fx.incarcPct += lx.incarcPct;
    fx.workersBonus += lx.medIncomePct; // medIncomePct rides the median-income channel
    fx.sentAdd += lx.sentAdd;
    fx.legitAdd += lx.legitAdd;
    DET_IDS.forEach(function (d) { fx.det[d] += lx.det[d]; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += lx.groupDrift[g]; });
    // WS-N2 (dark tactics): lobbying obligations + corruption drag. All-zero
    // unless a deal is active or corruption > 5, so a baseline run is
    // bit-for-bit unchanged. NOTE: darkTacticsFx ticks the obligation countdown.
    var dx = darkTacticsFx(st);
    fx.legitAdd += dx.legitAdd;
    DET_IDS.forEach(function (d) { fx.det[d] += dx.det[d]; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += dx.groupDrift[g]; });
    // vNext: vice act effects (gambling financial-harm channel, etc.)
    if (root.VICE_ACT && root.VICE_ACT.tickVice) root.VICE_ACT.tickVice(st, fx);
    // Bounded budget/metric consequences from weekly decision events.
    tickDecisionEventFx(st, fx);
    // vNext: delayed outcome effects into metrics
    var delayedU = 0;
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.pendingEffectsFor) {
      var doFx = root.DELAYED_OUTCOMES.pendingEffectsFor(st, 'growth');
      if (doFx.total) fx.demand += doFx.total; // growth channel via demand
      var doU = root.DELAYED_OUTCOMES.pendingEffectsFor(st, 'unemployment');
      if (doU.total) delayedU = doU.total;
    }
    var det = st.det;

    // --- growth block (schema-v1: smooth debt drag, overheating feedback) ---
    var gstar = 2.0 + 0.03 * (det.innovation - 60) + 0.02 * (det.education - 60) + 0.02 * (det.competitiveness - 60);
    var shock = authoredFlow(st, ev.shocks || {});
    var tariffDrag = 0.08 * fx.tariff;
    var debtDrag = MV1 ? MV1.debtGrowthDrag(st.debt_gdp) : Math.max(0, st.debt_gdp - 90) * 0.012;
    // output-gap closure (0.25: calibrated so the 2009–2017 recovery runs ~2.5%/yr, not 4.5%)
    var gapBoost = clamp(0.25 * (st.unemployment - 5.5), 0, 2.5);
    var oh = MV1 ? MV1.overheatFeedback(st.unemployment, gstar) : { inflationBump: 0, potentialDrag: 0 };
    var growthBase = clamp(gstar + fx.demand - tariffDrag - debtDrag + gapBoost - (oh.potentialDrag || 0), -12, 12);
    // Dated crisis shocks are distributed over their authored quarter. Do not
    // clamp the distributed weekly/monthly rate to the quarterly crisis band.
    var growth = clamp(growthBase + shock, -120, 80);
    st.growth = growth;
    var gwhy = 'Growth ' + round(growth, 2) + '% = potential ' + round(gstar, 2) +
      (fx.demand ? ' + stimulus ' + round(fx.demand, 2) : '') +
      (fx.tariff ? ' − tariff drag ' + round(tariffDrag, 2) : '') +
      (debtDrag > 0.005 ? ' − debt drag ' + round(debtDrag, 2) : '') +
      (gapBoost > 0.005 ? ' + recovery gap ' + round(gapBoost, 2) : '') +
      (shock ? ' + crisis shock ' + shock : '') + '.';
    items.push(gwhy);

    // --- inflation (schema-v1: mean-reversion with dt, overheating bump) ---
    var infTarget = 2 + 0.25 * (growth - gstar) + 0.04 * fx.tariff + (st.clock ? (st.elapsedYears < 1.2499 ? -1.2 : 0) : (st.turn <= 5 ? -1.2 : 0)) + lx.inflation + dx.inflation + (oh.inflationBump || 0);
    st.inflation = clamp(MV1.inflationUpdate(st.inflation, infTarget, dt), -2, 12);

    // --- GDP: continuous compounding over the actual elapsed period ---
    st.gdp_level = MV1.gdpLevelUpdate(st.gdp_level, growth, dt);
    st.priceIndex = MV1.priceIndexUpdate(st.priceIndex, st.inflation, dt);
    st.gdp_nominal = st.gdp_level * st.priceIndex;

    // --- labor-market process (schema-v1: replaces 3% hard floor) ---
    var dUnemp = -0.4 * (growth - gstar) * dt; // Okun: annual coefficient × dt
    var cycleUOpen = st.unemployment;
    var uShock = authoredFlow(st, ev.unempShock || {});
    st.unemployment = MV1.laborMarketUpdate(st.unemployment, growth, gstar, dt, uShock + lx.unemp, delayedU);

    // --- median income: exact annual compounding over elapsed time ---
    var mi = STRUCTURAL.medianIncome;
    var miAnnual = mi.baseTrend + mi.growthCoeff * (growth - gstar) + fx.workersBonus;
    var miBoundedAnnual = clamp(miAnnual, -95, 200);
    var miFactor = TK ? TK.compoundAnnualized(miBoundedAnnual, dt) : Math.exp(Math.log1p(miBoundedAnnual / 100) * dt);
    st.med_income = clamp(st.med_income * miFactor, 30000, 200000);

    // Tick-boundary: expire oneTime ledger entries so budget/debt/Treasury
    // never book stale or duplicate amounts.  This is the authoritative point.
    if (root.FISCAL_ENGINE && st.ledger) {
      root.FISCAL_ENGINE.computeLedgerTotals(st.ledger, st.gdp_nominal, dt, st, { tickBoundary: true });
    }

    // --- budget ---
    var crisisOutlay = authoredFlow(st, ev.outlayShock || {});
    var bud = computeBudget(st, fx, crisisOutlay, (cycleUOpen + st.unemployment) / 2);
    // Settle snapback only after its exact period-average effect has entered
    // the authoritative budget. This prevents the last quarter being skipped.
    decayLinkSnap(st);
    st.revenue_bn = bud.revenue_bn;
    st.deficit_bn = bud.deficit_bn;
    st.outlays_bn = bud.outlays_bn;
    if (crisisOutlay) items.push('Crisis automatic stabilizers & rescue programs add ' + crisisOutlay.toFixed(1) + '% of GDP to outlays.');

    // --- debt dynamics (schema-v1: nominal stock identity, primary/total separation, no 250% cap) ---
    var rEff = MV1.effectiveInterestRate(st.debt_gdp);
    if (!st.debt_bn) st.debt_bn = st.debt_gdp / 100 * st.gdp_nominal;
    // Interest is already present in computeBudget's locked interest line.
    var interestBn = bud.interest_bn;
    var debtResult = MV1.debtStockUpdate(st.debt_bn, st.gdp_nominal, st.outlays_bn, st.revenue_bn, interestBn, dt);
    st.debt_bn = debtResult.debtBn;
    st.debt_gdp = debtResult.debtToGDP;
    st.primary_deficit_bn = debtResult.primaryDeficit;
    st.total_deficit_bn = debtResult.totalDeficit;
    st.interest_bn = debtResult.interestBn;
    st.deficit_bn = debtResult.totalDeficit; // backward-compat: deficit_bn = total
    // schema-v1: crisis hazard at extreme debt (replaces hidden clamp)
    var crisisHaz = MV1 ? MV1.debtCrisisHazard(st.debt_gdp, st.det && st.det.fincenter) : 0;
    if (crisisHaz > 0.5 && !st._debtCrisisWarned) {
      items.push('⚠ Debt financing conditions deteriorating — investor confidence under pressure.');
      st._debtCrisisWarned = true;
    }

    // --- vNext fiscal/finance tick (R1: E4–E6, E13–E15) ---
    // These calls are additive: they update new state branches without mutating
    // legacy budget/revenue/debt figures, preserving baseline bit-for-bit identity.
    if (root.FISCAL_ENGINE) {
      var FE = root.FISCAL_ENGINE;
      var dtYears = dt; // schema-v1: cadence-aware elapsed years from the clock context
      // Reconcile the actual federal net cash flow exactly once per simulation
      // turn. computeBudget() is also called by renderers, so this must live here.
      if (FE.treasuryReconcileNetCashFlow && st.financeAccounts && st.financeAccounts.treasury && st.financeAccounts.treasury.established) {
        FE.treasuryReconcileNetCashFlow(st, st.revenue_bn - st.outlays_bn, dtYears);
      }
      // SWF returns
      if (st.swf && st.swf.nav > 0) {
        var swfR = FE.swfComputeReturns(st, dtYears, detRand);
        if (swfR.distribution > 0) {
          items.push('SWF distributed $' + round(swfR.distribution, 1) + 'bn to Treasury (unrealized returns are not spendable).');
        }
      }
      // Acquisition cash-flow reconciliation
      if (st.acquisitions && st.acquisitions.holdings.length) {
        var acf = FE.reconcileAcquisitionCashFlow(st, dtYears);
        if (acf.netCashFlow !== 0) {
          items.push('Public enterprises net cash flow: $' + round(acf.netCashFlow, 1) + 'bn (revenue − operating − capex).');
        }
      }
      // Corruption/exposure tick
      if (st.corruptionSystem) {
        FE.tickCorruption(st, dtYears, detRand);
        if (st.corruptionSystem.scandals.length > 0) {
          var lastScandal = st.corruptionSystem.scandals[st.corruptionSystem.scandals.length - 1];
          if (lastScandal.turn === st.turn) {
            items.push('⚠ CORRUPTION SCANDAL (severity ' + lastScandal.severity + '): legitimacy −' + round(lastScandal.severity * 0.5, 1) + ', media trust dented.');
          }
        }
      }
      // Ledger totals (for reporting)
      if (st.ledger) {
        var led = FE.computeLedgerTotals(st.ledger, st.gdp_nominal, dtYears, st);
        st.ledgerTotals = led;
      }
    }

    // --- homelessness: bounded stock, exact elapsed-time integration ---
    // Coefficients are exposed authored assumptions, not estimated causal elasticities.
    var hPct;
    var hFlow;
    var hc = STRUCTURAL.homelessnessStock;
    var hOpen = st.homelessness;
    var rentP = fx.rentPressure + (st.rentban ? 1.5 : 0);
    var rentShockAnnual = 0;
    if (st.rentban) {
      var rentTOpen = Math.max(0, st.rentban.t || 0);
      var rentShockStep = Math.min(qs, Math.max(0, 4 - rentTOpen));
      st.rentban.t = rentTOpen + qs;
      rentShockAnnual = rentShockStep > 0 ? 24 * rentShockStep / qs : 0;
      items.push('Rental-market ban: ' + (rentShockAnnual > 0 ? 'market shock (+' + round(6 * rentShockStep, 1) + '%/period)' : 'supply collapse aftermath — rent pressure +1.5 sustained') + '.');
    }
    var hEquilibrium = hc.equilibrium + hc.rentEquilibrium * rentP;
    var hCyclicalFlow = hc.cycleFlow * clamp(gstar - growth, -5, 15);
    var hMean = TK ? TK.meanReversion(hOpen, hEquilibrium, hc.kappa, dt) : hOpen + hc.kappa * (hEquilibrium - hOpen) * dt;
    var hBase = hMean + (hCyclicalFlow + hOpen * rentShockAnnual / 100) * dt;
    var hPolicyFactor = Math.pow(Math.max(0.05, 1 + fx.homelessPct / 100), qs);
    st.homelessness = clamp(hBase * hPolicyFactor, 200, 5000);
    // Enforce the enacted reduction cap before deriving political responses.
    // Sentiment and immigrant approval must consume the same realized outcome
    // that is displayed to the player, not the uncapped intermediate value.
    if (st.homelessAnchor) {
      var hFloor = st.homelessAnchor.level * (1 - st.homelessAnchor.cap);
      if (st.homelessness < hFloor) st.homelessness = hFloor;
    }
    hPct = (st.homelessness / hOpen - 1) * 100;
    hFlow = hPct / Math.max(dt, 0.000001);

    // --- overdoses: exact joint mean reversion + annualized policy log-rate ---
    // Annual flow, not a cumulative stock. The optional epidemic driver is replay-only.
    var od = STRUCTURAL.overdoseStock;
    var odOpen = st.overdoses;
    var odEquilibrium = od.equilibriumBase + (st.year - 2008) * od.equilibriumAnnualDrift;
    var odExogenous = st._odEpidemicDriver && st._odEpidemicDriver[st.year]
      ? st._odEpidemicDriver[st.year]
      : 0;
    var odEqTotal = odEquilibrium + odExogenous;
    var odPolicyAnnualLogRate = 4 * Math.log(Math.max(0.05, 1 + fx.odPct / 100));
    var odRateGap = od.kappa - odPolicyAnnualLogRate;
    if (Math.abs(odRateGap) > 1e-9) {
      var odEffectiveEq = od.kappa * odEqTotal / odRateGap;
      st.overdoses = odEffectiveEq + (odOpen - odEffectiveEq) * Math.exp(-odRateGap * dt);
    } else {
      st.overdoses = odOpen + od.kappa * odEqTotal * dt;
    }
    st.overdoses = clamp(st.overdoses, 5000, 400000);
    var cap = odCap(st);
    if (cap > 0) {
      var odFloor = st.odAnchor.level * (1 - cap);
      if (st.overdoses < odFloor) {
        st.overdoses = odFloor;
        items.push('Overdose reduction hits its policy cap (−' + Math.round(cap * 100) + '% vs enactment)' + (st.odAnchor.opt === 'legal' && cap < 0.15 ? ' — expand Healthcare to public/universal for full treatment capacity' : '') + '.');
      }
    }

    // --- incarcerated ---
    st.incarcerated = clamp(st.incarcerated * (1 + (-0.2 + fx.incarcPct) * qs / 100), 0.8, 4);

    // --- determinants drift (schema-v1: annual rates × dt) ---
    det.education += fx.det.education * qs;
    det.innovation += (fx.det.innovation + 0.1) * qs;
    det.competitiveness += (fx.det.competitiveness + 0.05 - 0.05 * fx.tariff) * qs;
    det.military += fx.det.military * qs;
    det.trade += (fx.det.trade - 0.1 * fx.tariff) * qs;
    var outTarget = clamp(88 + 60 * (st.gdp_level / (st.startGdpLevel || EV.start.gdp_level) - 1), 0, 100);
    det.output = clamp(TK.meanReversion(det.output, outTarget, TK.quarterlyToAnnualKappa(0.3), dt) + fx.det.output * qs, 0, 100);
    det.fincenter += ((st.debt_gdp > 110 ? -0.15 : 0.02) + fx.det.fincenter) * qs;
    det.reserve_fx += ((st.debt_gdp > 120 ? -0.1 : 0.005) + (st.inflation > 5 ? -0.05 : 0)) * qs;
    // v0.5 (WS6): per-turn scripted determinant shocks (EVENTS block detShock),
    // used by the dbe2030 transition crisis — e.g. Q-Day dents reserve_fx
    var dShock = authoredOneTime(st, ev.detShock || {}, 'det');
    if (dShock) {
      var dParts = [];
      DET_IDS.forEach(function (d) {
        if (dShock[d]) { det[d] += dShock[d]; dParts.push(d + ' ' + (dShock[d] > 0 ? '+' : '') + dShock[d]); }
      });
      if (dParts.length) items.push('⚡ Transition shock: ' + dParts.join(', ') + ' (determinant hit).');
    }
    DET_IDS.forEach(function (d) { det[d] = clamp(det[d], 0, 100); });

    // --- voter group outcome drift (schema-v1: dt-scaled) ---
    var ap = st.approval;
    GROUP_IDS.forEach(function (g) { ap[g] = clamp(ap[g] + fx.groupDrift[g] * qs, 0, 100); });
    ap.workers = clamp(ap.workers + clamp(0.4 * (growth - gstar) * 0.25, -1, 1) * 1.5 * qs, 0, 100);
    ap.capitalists = clamp(ap.capitalists - 0.25 * Math.max(0, st.debt_gdp - (st._prevDebt || st.debt_gdp)), 0, 100);
    var odPctNow = qs > 0 && odOpen > 0 ? 100 * (Math.pow(Math.max(st.overdoses, 0.01) / odOpen, 1 / qs) - 1) : 0;
    ap.seniors = clamp(ap.seniors + (clamp(-odPctNow, -1, 1) * 0.8 + 0.05) * qs, 0, 100);
    ap.youth = clamp(ap.youth + clamp(miAnnual * 0.25, -2, 2) * 0.8 * qs, 0, 100);
    ap.immigrants = clamp(ap.immigrants + clamp(-hFlow * 0.25, -1, 1) * 0.5 * qs, 0, 100);
    var pw = computePower(st);
    ap.technocrats = clamp(ap.technocrats + (pw.S > (st._prevS || pw.S) ? 0.3 : -0.2) * qs, 0, 100);
    ap.religious = clamp(ap.religious + 0.05 * (52 - ap.religious) / 4 * qs, 0, 100);
    st._prevDebt = st.debt_gdp; st._prevS = pw.S;

    // --- sentiment & legitimacy ---
    // v0.5: statement mood effects ride the fx.sentAdd/fx.legitAdd channel
    // through a 2-turn decaying queue (sentiment is recomputed from fundamentals
    // every turn, so statement bumps cannot be one-time writes)
    var stmtSent = 0, stmtLegit = 0;
    st.stmtFx = st.stmtFx.filter(function (e) {
      var step = Math.min(Math.max(0, e.left), qs);
      var scale = qs > 0 ? step / qs : 0;
      stmtSent += (e.sent || 0) * scale;
      stmtLegit += (e.legit || 0) * scale;
      e.left -= step;
      return e.left > 0.000001;
    });
    fx.sentAdd += stmtSent; fx.legitAdd += stmtLegit;
    var meanAppr = 0; GROUP_IDS.forEach(function (g) { meanAppr += ap[g]; }); meanAppr /= GROUP_IDS.length;
    var goodwill = clamp((meanAppr - 50) / 5, -6, 6);
    st.sentiment = clamp(
      30 + 0.3 * (50 - st.unemployment * 5) + 0.5 * miAnnual - 0.3 * (hPct / Math.max(qs, 1e-9)) + goodwill + fx.sentAdd,
      0, 100);
    st.legitimacy = clamp(TK.meanReversion(st.legitimacy, st.sentiment, TK.quarterlyToAnnualKappa(0.25), dt) + fx.legitAdd * qs, 0, 100);

    // --- party membership ---
    // Legacy games without the institutional modules retain their original
    // approval-driven seat drift. In a vNext campaign, however, House/Senate
    // membership and governorships change only when their elections resolve;
    // mean-reverting those integers between elections creates fictional seats.
    var appr = weightedApproval(st);
    var p = st.party;
    var sizes = { house: 435, senate: 100, governors: 50 };
    var institutionalElections = !!(
      root.ELECTORAL_COLLEGE &&
      typeof root.ELECTORAL_COLLEGE.runHouseElection === 'function' &&
      typeof root.ELECTORAL_COLLEGE.runSenateElection === 'function' &&
      root.STATES && typeof root.STATES.runGovernorElections === 'function'
    );
    if (!institutionalElections) {
      Object.keys(sizes).forEach(function (k) {
        var target = appr / 100 * sizes[k];
        p[k] = TK.meanReversion(p[k], target, TK.quarterlyToAnnualKappa(0.03), dt);
      });
    }

    // --- midterms: legacy adjustment, or an authoritative institutional report ---
    if (isMidtermT(st, st.turn)) {
      var eff = clamp(appr - (p.president ? (EV.midtermPenalty || 5) : 0), 0, 100);
      var adj = { house: 0.5, governors: 0.5, senate: 0.25 };
      var before = { house: p.house, senate: p.senate, governors: p.governors };
      if (!institutionalElections) {
        Object.keys(adj).forEach(function (k) {
          var target = eff / 100 * sizes[k];
          p[k] = clamp(p[k] + adj[k] * (target - p[k]), 0, sizes[k]);
        });
      }
      var rep = {
        turn: st.turn, year: st.year, pct: round(appr, 1),
        house: Math.round(p.house), senate: Math.round(p.senate), governors: Math.round(p.governors),
        dHouse: Math.round(p.house - before.house), dSenate: Math.round(p.senate - before.senate), dGov: Math.round(p.governors - before.governors)
      };
      // WS-C: challenge mode — midterms are scored against the incumbent's
      // congressional benchmark (actual-record approval − midterm penalty)
      if (st.mode === 'challenge' && st.incumbent && root.MODES) {
        rep.challengeBar = round(root.MODES.challengeMidtermBar(st, st.turn), 1);
        rep.challengeWon = appr >= rep.challengeBar;
      }
      st.midterms.push(rep);
      if (!institutionalElections) {
        items.push('🗳️ MIDTERMS ' + st.year + ' — approval ' + rep.pct + '% (midterm penalty −' + (EV.midtermPenalty || 5) + ' for holding the presidency): House ' +
          (rep.dHouse >= 0 ? '+' : '') + rep.dHouse + ' → ' + rep.house + '/435, Senate ' + (rep.dSenate >= 0 ? '+' : '') + rep.dSenate + ' → ' + rep.senate + '/100, Governors ' +
          (rep.dGov >= 0 ? '+' : '') + rep.dGov + ' → ' + rep.governors + '/50.');
        st.newsLog.push({ turn: st.turn, lane: 'alert', text: 'Midterms: your party ' + (rep.dHouse >= 0 ? 'gains ' + rep.dHouse : 'loses ' + (-rep.dHouse)) + ' House seats (approval ' + rep.pct + '%, presidency penalty applied).' });
      }
      // WS-C: challenge midterm race line
      if (rep.challengeBar !== undefined) {
        items.push('🏁 OPPOSITION RACE — midterm bar ' + rep.challengeBar + '% (' + st.incumbent.label + ' − midterm penalty) vs your ' + rep.pct + '%: ' +
          (rep.challengeWon ? 'you WIN the midterm race — the incumbent party loses the Hill narrative.' : 'the incumbent party holds the Hill narrative. Keep racing.'));
      }
    }

    // --- power score / phase ---
    var power = computePower(st);
    var phase = phaseOf(power.S);
    tickBigCycle(st, dt);

    // --- dual-track: advance the scripted ACTUAL history underneath the sim ---
    if (st.dualTrack && !st.over) advanceTurnActual(st, items);

    // --- snapshot ---
    st.snapshots.push({
      turn: st.turn, year: st.year, quarter: st.quarter,
      periodStart: ctxOf(st).periodStart, periodEnd: ctxOf(st).periodEnd, dtYears: dt,
      elapsedYears: st.elapsedYears,
      gdp_level: round(st.gdp_level, 1), gdp_nominal: round(st.gdp_nominal, 1),
      growth: round(growth, 2), unemployment: round(st.unemployment, 2),
      debt_gdp: round(st.debt_gdp, 2), debt_bn: round(st.debt_bn, 1),
      deficit_bn: round(st.deficit_bn, 1), primary_deficit_bn: round(st.primary_deficit_bn, 1),
      total_deficit_bn: round(st.total_deficit_bn, 1), interest_bn: round(st.interest_bn, 1),
      revenue_bn: round(st.revenue_bn, 1), outlays_bn: round(st.outlays_bn, 1),
      inflation: round(st.inflation, 2),
      med_income: round(st.med_income, 0), homelessness: round(st.homelessness, 1),
      overdoses: round(st.overdoses, 0), incarcerated: round(st.incarcerated, 3),
      sentiment: round(st.sentiment, 1), legitimacy: round(st.legitimacy, 1),
      pc: round(st.pc, 1), house: Math.round(p.house), senate: Math.round(p.senate), governors: Math.round(p.governors),
      S: round(power.S, 1), phase: phase.name,
      det: DET_IDS.reduce(function (o, d) { o[d] = round(det[d], 1); return o; }, {})
    });
    st.pollHistory.push({ turn: st.turn, pct: round(appr, 1) });

    // WS-C: challenge mode — opposition race bookkeeping (gap log + overtake
    // detection). No-op in govern mode.
    if (st.mode === 'challenge' && st.incumbent && root.MODES) root.MODES.updateRace(st, appr, items);

    // vNext: state-level elections (governors, state legislatures)
    if (root.STATES && typeof root.STATES.runGovernorElections === 'function') {
      var govResults = root.STATES.runGovernorElections(st);
      if (govResults.length) {
        st.stateElections = st.stateElections || { governors: [], legislatures: [] };
        st.stateElections.governors = st.stateElections.governors || [];
        Array.prototype.push.apply(st.stateElections.governors, govResults);
        items.push('🗺️ GOVERNOR ELECTIONS — ' + govResults.length + ' states elected governors.');
      }
    }
    if (root.STATES && typeof root.STATES.runStateLegislatureElections === 'function') {
      var legResults = root.STATES.runStateLegislatureElections(st);
      if (legResults.length) {
        st.stateElections = st.stateElections || { governors: [], legislatures: [] };
        st.stateElections.legislatures = st.stateElections.legislatures || [];
        Array.prototype.push.apply(st.stateElections.legislatures, legResults);
        items.push('🗺️ STATE LEGISLATURE ELECTIONS — ' + legResults.length + ' states held elections.');
      }
    }

    // vNext: House and Senate elections using apportionment + classes
    st.congressElections = st.congressElections || [];
    if (root.ELECTORAL_COLLEGE) {
      if (isGeneralElectionT(st, st.turn) && typeof root.ELECTORAL_COLLEGE.runHouseElection === 'function') {
        var houseRes = root.ELECTORAL_COLLEGE.runHouseElection(st, { persist: true });
        st.party.house = houseRes.playerSeats !== undefined ? houseRes.playerSeats : houseRes.seatsD;
        st.houseDelegations = houseRes.delegations || null;
        st.congressElections.push({ type: 'house', turn: st.turn, year: st.year, result: houseRes });
        items.push('🏛️ HOUSE ' + st.year + ' — D:' + houseRes.seatsD + ' R:' + houseRes.seatsR +
          (houseRes.seatsN ? ' N:' + houseRes.seatsN : '') + ' (total ' + houseRes.total + '/435; your party ' + st.party.house + ').');
      }
      if (isGeneralElectionT(st, st.turn) && typeof root.ELECTORAL_COLLEGE.runSenateElection === 'function') {
        var senRes = root.ELECTORAL_COLLEGE.runSenateElection(st, { persist: true });
        st.party.senate = senRes.playerSeats !== undefined ? senRes.playerSeats : senRes.seatsD;
        st.congressElections.push({ type: 'senate', turn: st.turn, year: st.year, result: senRes });
        items.push('🏛️ SENATE Class ' + senRes.classUp + ' ' + st.year + ' — D:' + senRes.seatsD + ' R:' + senRes.seatsR +
          (senRes.seatsN ? ' N:' + senRes.seatsN : '') + ' (' + senRes.upStates + ' seats up; chamber ' + senRes.total + '/100; your party ' + st.party.senate + ').');
      }
    }

    if (institutionalElections) {
      // The snapshot is emitted before the election routines for historical
      // reasons; reconcile its party fields with the authoritative results.
      var latestSnap = st.snapshots[st.snapshots.length - 1];
      if (latestSnap) {
        latestSnap.house = p.house;
        latestSnap.senate = p.senate;
        latestSnap.governors = p.governors;
      }
      if (isMidtermT(st, st.turn)) {
        rep.house = p.house;
        rep.senate = p.senate;
        rep.governors = p.governors;
        rep.dHouse = p.house - before.house;
        rep.dSenate = p.senate - before.senate;
        rep.dGov = p.governors - before.governors;
        items.push('🗳️ MIDTERMS ' + st.year + ' — approval ' + rep.pct + '% (midterm penalty −' + (EV.midtermPenalty || 5) + ' for holding the presidency): House ' +
          (rep.dHouse >= 0 ? '+' : '') + rep.dHouse + ' → ' + rep.house + '/435, Senate ' + (rep.dSenate >= 0 ? '+' : '') + rep.dSenate + ' → ' + rep.senate + '/100, Governors ' +
          (rep.dGov >= 0 ? '+' : '') + rep.dGov + ' → ' + rep.governors + '/50. Results use the statutory federal and state elections above.');
        st.newsLog.push({ turn: st.turn, lane: 'alert', text: 'Midterms: your party ' + (rep.dHouse >= 0 ? 'gains ' + rep.dHouse : 'loses ' + (-rep.dHouse)) + ' House seats (approval ' + rep.pct + '%, presidency penalty applied; statutory results authoritative).' });
      }
    }

    // --- presidential elections ---
    if (isPresElectionT(st, st.turn)) {
      var playerParty = st.playerParty || (st.dualTrack ? 'N' : 'D');
      var ecResult = null;
      if (root.ELECTORAL_COLLEGE && typeof root.ELECTORAL_COLLEGE.runElectoralCollege === 'function') {
        ecResult = root.ELECTORAL_COLLEGE.runElectoralCollege(st, appr, { persist: true });
        items.push('🗳️ ELECTORAL COLLEGE ' + st.year + ' — D:' + ecResult.totalD + ' R:' + ecResult.totalR +
          (ecResult.totalN ? ' N:' + ecResult.totalN : '') + ' (total ' + ecResult.totalEV + '/538; 270 to win outright).');
        if (ecResult.contingentElection) {
          var cv = ecResult.contingentElection.votes;
          items.push('🏛️ CONTINGENT ELECTION — no 270-vote majority. House state delegations: D:' + cv.D + ' R:' + cv.R +
            (cv.N ? ' N:' + cv.N : '') + '; ' + (ecResult.contingentElection.winner || 'deadlock') + '.');
        }
      }
      var ecWon = ecResult ? ecResult.winner === playerParty : null;
      var res = { turn: st.turn, year: st.year, pct: round(appr, 1), won: ecResult ? ecWon : appr >= 50 };
      if (ecResult) {
        res.playerParty = playerParty;
        res.winner = ecResult.winner;
        res.ecWon = ecWon;
        res.method = 'electoral_college';
        res.electoralCollege = ecResult;
      }
      // Challenge retains its incumbent-record benchmark as a race diagnostic,
      // but never overrides the constitutional Electoral College result.
      if (st.mode === 'challenge' && st.incumbent && root.MODES) {
        res.incumbent = round(root.MODES.incumbentAt(st, st.turn), 1);
        res.raceBarMet = appr >= res.incumbent;
      }
      st.elections.push(res);
      var mandate = 'weighted approval ' + res.pct + '%; ' +
        (ecResult ? 'Electoral College winner ' + (ecResult.winner || 'none') + ', your party ' + playerParty +
          ' with ' + ecResult.playerEV + ' EV (' + ecResult.resolution + ')' : 'fallback approval threshold 50%');
      if (res.won) {
        st.legitimacy = clamp(st.legitimacy + 12, 0, 100);
        st.party.president = true;
        st.pc = Math.min(pcStats(st).cap, st.pc + 30);
        if (root.OPPOSITION && st.opposition && st.opposition.active) {
          var oppRes = root.OPPOSITION.deactivateOpposition(st, res);
          if (oppRes.ok) items.push(oppRes.msg);
        }
        items.push('🗳️ ELECTION WON — ' + mandate + '. Your party takes the White House: legitimacy +12, +30 PC.');
        if (res.incumbent !== undefined) {
          items.push('🏁 Opposition race — your ' + res.pct + '% ' + (res.raceBarMet ? 'beats' : 'trails') + ' the ' +
            st.incumbent.label + ' (' + res.incumbent + '%); the EC victory determines control of the presidency.');
        }
        st.newsLog.push({ turn: st.turn, lane: 'alert', text: 'Your party WINS the White House with ' +
          (ecResult ? ecResult.playerEV + ' electoral votes' : res.pct + '% weighted approval') + '. Mandate +30 PC.' });
        if (st.mode === 'challenge') {
          st.mode = 'govern';
          items.push('🏁 You took the White House — now you own the record. (Opposition race complete; the game continues in Govern mode.)');
          st.newsLog.push({ turn: st.turn, lane: 'alert', text: '🏁 You took the White House — now you own the record.' });
        }
      } else {
        var continues = st.continuous || st.keepPlayingOnLoss || st.dualTrack || st.mode === 'challenge' ||
          (scenarioOf(st) && scenarioOf(st).keepPlayingOnLoss);
        st.party.president = false;
        if (continues) {
          var lossPenalty = (st.dualTrack || st.mode === 'challenge') ? 3 : 8;
          st.legitimacy = clamp(st.legitimacy - lossPenalty, 0, 100);
          if (root.OPPOSITION && typeof root.OPPOSITION.activateOpposition === 'function') {
            root.OPPOSITION.activateOpposition(st, res);
          }
          items.push('🗳️ ELECTION LOST — ' + mandate + '. The White House changes hands; your party regroups in opposition (legitimacy −' + lossPenalty + ').');
          st.newsLog.push({ turn: st.turn, lane: 'alert', text: 'Presidential election lost: ' +
            (ecResult ? ecResult.playerEV + ' EV; winner ' + (ecResult.winner || 'House deadlock') : res.pct + '% approval') +
            '. Opposition continues; next presidential election ' + (st.year + 4) + '.' });
        } else {
          st.over = true; st.won = false;
          st.overReason = 'Your party loses the White House — ' + mandate + ' in the ' + st.year + ' presidential election.';
          items.push('🗳️ ELECTION LOST — ' + mandate + '. Your party loses the White House.');
        }
      }
    }
    if (!st.over && st.legitimacy <= 15) {
      st.over = true; st.won = false;
      st.overReason = 'Legitimacy collapsed (≤15). Mass unrest and institutional crisis force your party from office.';
      items.push('💥 COLLAPSE — legitimacy hit ' + round(st.legitimacy, 0) + '. The government falls.');
    }
    // v0.3: endless mode — no turn cap; the game runs on until an election is lost or legitimacy collapses.

    // --- news strip assembly ---
    var news = [];
    if (st.pendingNews.length) { news = news.concat(st.pendingNews); st.pendingNews = []; }
    // (a) player alerts from own Acts/budget effects + BLUNT detection
    var alerts = playerAlerts(st, fx, bud);
    if (shock < 0 && fx.demand > 0.5) {
      alerts.unshift({ lane: 'alert', text: 'Your stimulus (+' + round(fx.demand, 1) + ' pp) blunted the recession shock (' + shock + ' pp).' });
    }
    news = news.concat(alerts.slice(0, 2));
    // (b/c) historical + social
    news = news.concat(histNews(st));
    news.forEach(function (n) { st.newsLog.push({ turn: st.turn, lane: n.lane, text: n.text }); });
    // Keep authoritative news history for Report/export and era continuity.
    // The separate presentation feed is bounded at 120 stored / 40 visible items.

    // v0.5: real-world events for this scripted turn fire AFTER the ACTUAL-track
    // advance (so the 🏛️ act log line precedes the popup teaser) and only if
    // the game is still running
    if (!st.over) collectRealworldEvents(st);

    // vNext: end-of-turn subsystem ticks (no simulation mutations beyond their own state)
    st._lastExternalFx = {
      growth: shock,
      unemployment: uShock * dt,
      debt_gdp: crisisOutlay * dt,
      note: 'Dated scenario shock; integrated over the authored quarter'
    };
    if (root.ATTRIBUTION && root.ATTRIBUTION.tickEnd) root.ATTRIBUTION.tickEnd(st);
    if (root.MEDIA_CONTROL && root.MEDIA_CONTROL.tick) root.MEDIA_CONTROL.tick(st, items);
    if (root.COMPASS_AXES && root.COMPASS_AXES.tick) root.COMPASS_AXES.tick(st);
    if (root.SUPREME_COURT && root.SUPREME_COURT.tickCourt) root.SUPREME_COURT.tickCourt(st, items);
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.tickMaterialize) {
      var mat = root.DELAYED_OUTCOMES.tickMaterialize(st);
      if (mat.length) {
        mat.forEach(function (m) {
          items.push('⏳ Delayed outcome: ' + m.description + ' (onset T' + m.onsetTurn + ', peak T' + m.peakTurn + ', confidence: ' + m.confidence + ').');
        });
      }
    }

    st.log.push({ turn: st.turn, label: 'Q' + st.quarter + ' ' + st.year, items: items });
    return st;
  }

  /* ============================================================================
     v0.4 DUAL-TRACK — The Realignment (2016)
     SIM track  = counterfactual engine state (full shadow-party PC).
     ACTUAL track = scripted real history (js/scenario_2016.js) advanced one
     scripted row per turn, then nudged by the player's Influence spends.
     ========================================================================== */
  function actualScript() {
    return (typeof root.SCENARIO_2016 !== 'undefined' && root.SCENARIO_2016) ? root.SCENARIO_2016 : null;
  }

  function advanceTurnActual(st, items) {
    var A = st.actual, scr = actualScript();
    if (!A || !scr) return;
    var keys = authoredTurnsInPeriod(st, scr.byTurn || {});
    if (!keys.length) return; // ACTUAL content advances only at its authored quarter boundary
    var actualTurn = keys[0];
    A.turn = actualTurn;
    var rec = scr.byTurn[String(actualTurn)] || null;
    if (!rec) return;
    // base scripted values (undefined fields keep the previous level)
    ['gdp_level', 'gdp_nominal', 'unemployment', 'debt_gdp', 'med_income',
     'homelessness', 'overdoses', 'incarcerated', 'inflation'].forEach(function (k) {
      if (rec[k] !== undefined) A[k] = rec[k];
    });
    if (rec.det) DET_IDS.forEach(function (d) { if (rec.det[d] !== undefined) A.det[d] = rec.det[d]; });
    // nudge persistence: ±0.25%/qtr decay back toward the script
    var nz = A.nudges || {};
    ['unemployment', 'debt_gdp', 'homelessness', 'overdoses', 'sentiment'].forEach(function (k) {
      if (!nz[k]) return;
      var base = rec[k] !== undefined ? rec[k] : A[k];
      A[k] = base + nz[k];
      nz[k] *= 0.9975;
      if (Math.abs(nz[k]) < 0.01) delete nz[k];
    });
    if (nz.det) {
      DET_IDS.forEach(function (d) {
        if (!nz.det[d]) return;
        var base = (rec.det && rec.det[d] !== undefined) ? rec.det[d] : A.det[d];
        A.det[d] = clamp(base + nz.det[d], 0, 100);
        nz.det[d] *= 0.9975;
        if (Math.abs(nz.det[d]) < 0.01) delete nz.det[d];
      });
    }
    // actual-party acts fire as they did in real history
    applyActualActs(st, rec, items);
    A.history.push({
      turn: actualTurn, globalTurn: st.turn, periodStart: ctxOf(st).periodStart,
      gdp_level: round(A.gdp_level, 1), gdp_nominal: round(A.gdp_nominal, 1),
      unemployment: round(A.unemployment, 2), debt_gdp: round(A.debt_gdp, 1),
      med_income: round(A.med_income, 0), homelessness: round(A.homelessness, 1),
      overdoses: round(A.overdoses, 0), incarcerated: round(A.incarcerated, 3),
      inflation: round(A.inflation, 2),
      det: DET_IDS.reduce(function (o, d) { o[d] = round(A.det[d], 1); return o; }, {}),
      acts: rec.acts || []
    });
  }

  function applyActualActs(st, rec, items) {
    if (!rec.acts || !rec.acts.length) return;
    var scr = actualScript();
    rec.acts.forEach(function (actId) {
      var a = (scr.acts && scr.acts[actId]) || null;
      if (!a) return;
      st.actualActsFired = st.actualActsFired || {};
      if (st.actualActsFired[actId]) return; // each actual act fires once
      st.actualActsFired[actId] = st.turn;
      var label = 'Q' + st.quarter + ' ' + st.year;
      items.push('🏛️ ACTUAL — ' + a.name + ' (' + label + '): ' + a.summary);
      st.newsLog.push({ turn: st.turn, lane: 'hist', text: '🏛️ ' + a.name + ' enacted in Washington (' + label + '). ' + a.summary });
      // legitimacy bleed: a hyper-active actual state crowds out a small party
      st.legitimacy = clamp(st.legitimacy - 1, 0, 100);
    });
  }

  /* ACTUAL-track nudge points: a tiny caucus can push, not steer. */
  var INFLUENCE = {
    pressure:  { name: 'Lobby & Pressure',    cost: 4, nudge: { unemployment: -0.1, sentiment: 0.5 },  blurb: 'jobs-town halls move the needle a hair' },
    narrative: { name: 'Media Narrative',     cost: 4, nudge: { det: { legitimacy: 0.4 } },            blurb: 'a sympathetic storyline shifts the mood' },
    local:     { name: 'Local Ground Game',   cost: 3, nudge: { homelessness: -0.3 },                 blurb: 'shelters & services in your districts' },
    watchdog:  { name: 'Watchdog Oversight',  cost: 3, nudge: { debt_gdp: -0.1, det: { legitimacy: 0.2 } }, blurb: 'exposing waste trims the actual deficit a notch' }
  };
  function applyInfluence(st, key) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if (!st.dualTrack) return { ok: false, msg: 'Influence is only used in dual-track scenarios.' };
    var a = INFLUENCE[key];
    if (!a) return { ok: false, msg: 'Unknown influence action.' };
    if (st.influence < a.cost) return { ok: false, msg: 'Not enough Influence (need ' + a.cost + ', have ' + Math.floor(st.influence) + ').' };
    st.influence -= a.cost;
    nudgeActual(st, a.nudge, a.name);
    st.influenceLog.push({ turn: st.turn, action: a.name });
    st.pendingLog.push('ACTUAL: ' + a.name + ' (−' + a.cost + ' Influence) — ' + a.blurb + '.');
    return { ok: true, msg: a.name + ': ' + a.blurb };
  }
  function nudgeActual(st, nudge, label) {
    var A = st.actual;
    if (!A) return;
    if (!A.nudges) A.nudges = { det: {} };
    if (!A.nudges.det) A.nudges.det = {};
    ['unemployment', 'debt_gdp', 'homelessness', 'overdoses', 'sentiment'].forEach(function (k) {
      if (nudge[k] !== undefined) A.nudges[k] = (A.nudges[k] || 0) + nudge[k];
    });
    if (nudge.det) Object.keys(nudge.det).forEach(function (d) {
      A.nudges.det[d] = (A.nudges.det[d] || 0) + nudge.det[d];
    });
    st.newsLog.push({ turn: st.turn, lane: 'social', text: 'Your caucus\'s "' + label + '" makes a small real-world dent — barely a rounding error in Washington, but your people feel it.' });
  }

  /* ---- v0.4 repeal: strip an enacted Act and simulate the aftermath ----
     The Act's contribution ramps OFF along the reverse of its build-up curve
     (same lag), group effects unwind linearly over the same horizon, and
     upkeep stops. Repeal itself costs the full PC price of the current level. */
  function repealAct(st, id) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var def = POLICY_MAP[id];
    if (!def) return { ok: false, msg: 'Unknown Act.' };
    var ps = st.pol[id];
    var cur = ps.value;
    var base = def.kind === 'slider' ? def.def : getOption(def, def.def).id;
    var isOff = false;
    if (def.options && def.options.length && def.options[0].id === 'off') isOff = (cur === 'off'); // v0.3 "off = not enacted" acts
    if (cur === def.def || (def.options && def.options[0].id === 'off' && cur === 'off')) {
      return { ok: false, msg: def.name + ' is not in force — nothing to repeal.' };
    }
    var backTo = (def.options && def.options[0].id === 'off') ? 'off' : def.def;
    var cost = def.kind === 'slider' ? changeCost(def, cur, def.def) : getOption(def, cur).pc;
    cost = Math.max(cost, 8); // repeal fights an entrenched status quo
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    var og = optionGroups(def, cur), ng = optionGroups(def, backTo);
    var delta = {};
    GROUP_IDS.forEach(function (g) { delta[g] = (ng[g] || 0) - (og[g] || 0); });
    var lag = Math.max(1, optionLag(def, cur));
    st.groupQueue.push({ delta: delta, remaining: lag, total: lag });
    ps.from = cur; ps.value = backTo; ps.ramp = 0; ps.lag = lag;
    ps.upkeepPer = 0; ps.upkeepLeft = 0; ps.stalled = false;
    if (id === 'tax' && root.FISCAL_ENGINE && root.FISCAL_ENGINE.syncVATReplacementFromAct) {
      root.FISCAL_ENGINE.syncVATReplacementFromAct(st);
    }
    if (id === 'housing' && cur === 'rentban') st.rentban = null;
    if (id === 'drug') st.odAnchor = null;
    if (id === 'ubi') st.homelessAnchor = null;
    var label = def.kind === 'slider' ? (def.def + def.unit) : getOption(def, backTo).label;
    st.pendingLog.push('REPEALED: ' + def.name + ' → ' + label + ' (−' + cost + ' PC, effects unwind over ' + lag + ' turn' + (lag > 1 ? 's' : '') + ').');
    st.newsLog.push({ turn: st.turn, lane: 'alert', text: '🧨 ' + def.name + ' REPEALED. The effects unwind along the reverse of their build-up curve.' });
    return { ok: true, msg: def.name + ' repealed (−' + cost + ' PC)' };
  }

  /* ============================================================================
     WS-E LEGACY REPEAL & DEVOLUTION — full removal of the 8 preloaded
     Acts-in-Force (config: js/devolution.js, window.DEVOLUTION).
     NO double-counting: these Acts' effects are baked into the baseline, so
     the defs describe only the REMOVAL delta. While in force nothing changes;
     repealing (one-way, permanent in v1) cuts the mapped budget lines by pct
     of their CURRENT size (the lines' own fx coefficients ripple the cut
     through demand/groups — the existing budget-cut mechanics, reused), ramps
     the extra removal deltas in over LEGACY_UNWIND turns (mirroring the
     repeal-unwind path above), mitigates service metrics by devolution
     (applied = delta × (1 − share×efficiency)), and runs a short disruption
     shock that decays to 0.
     ========================================================================== */
  var LEGACY_UNWIND = (root.DEVOLUTION && root.DEVOLUTION.unwindTurns) || 4;
  function legacyDefs() { return (root.DEVOLUTION && root.DEVOLUTION.LEGACY_REPEALS) || null; }
  /* a live player-enacted Act linked (v0.5 redundancy links) to one of the
     legacy Act's budget lines blocks the repeal — devolution cannot stack on
     a federal substitute; the covering Act must be repealed/unwound first */
  function legacyLinkedBlock(st, def) {
    var L = computeLinks(st);
    var cats = Object.keys(def.budget || {});
    for (var i = 0; i < cats.length; i++) {
      var catId = cats[i];
      var keys = Object.keys(L.pos);
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j];
        if (k !== catId && k.indexOf(catId + '/') !== 0) continue;
        if (L.pos[k] && L.pos[k].R >= linkConsts().uncoveredBelow) {
          var cat = BUDGET_MAP[catId];
          return { actName: L.pos[k].actName, catName: cat ? cat.name : catId };
        }
      }
    }
    return null;
  }
  /* state-independent preview for the confirm step (UI + tests) */
  function previewLegacyRepeal(st, id) {
    var defs = legacyDefs();
    var def = defs && defs[id];
    if (!def) return null;
    var block = legacyLinkedBlock(st, def);
    var lines = [], savingsBn = 0;
    Object.keys(def.budget || {}).forEach(function (catId) {
      var cat = BUDGET_MAP[catId];
      if (!cat || cat.locked) return;
      var pct = def.budget[catId];
      var cur = catMult(st, cat);
      var to = clamp(cur * (1 - pct), 0, 2);
      var saved = (cur - to) * catSharePct(cat) / 100 * st.gdp_nominal;
      lines.push({ catId: catId, name: cat.name, from: round(cur, 3), to: round(to, 3), pct: pct, savedBn: round(saved, 1) });
      savingsBn += saved;
    });
    var revBn = -((def.metrics && def.metrics.revenue) || 0) / 100 * st.gdp_nominal;
    return {
      id: id, name: def.name, cost: def.cost,
      already: !!(st.legacyRepealed && st.legacyRepealed[id]),
      blocked: block,
      lines: lines, savingsBn: round(savingsBn, 1), revLossBn: round(revBn, 1),
      mitigation: root.DEVOLUTION ? root.DEVOLUTION.mitigation(def) : 1,
      moves: root.DEVOLUTION ? root.DEVOLUTION.describe(def) : [],
      devolution: def.devolution, disruption: def.disruption,
      unwindTurns: LEGACY_UNWIND
    };
  }
  function repealLegacyAct(st, id) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var defs = legacyDefs();
    var def = defs && defs[id];
    if (!def) return { ok: false, msg: 'Unknown legacy Act.' };
    st.legacyRepealed = st.legacyRepealed || {};
    if (st.legacyRepealed[id]) return { ok: false, msg: def.name + ' is already repealed — devolved to states/cities (permanent).' };
    var block = legacyLinkedBlock(st, def);
    if (block) return { ok: false, msg: 'Blocked: ' + block.actName + ' currently carries part of ' + def.name + '’s function (' + block.catName + '). Repeal or unwind that Act first — devolution cannot stack on a federal substitute.' };
    var cost = def.cost;
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    // budget: each mapped line drops by pct of its CURRENT size (edge case: a
    // line the player already deleted yields no savings; scale shrinks the
    // removal deltas to the still-funded share, base-weighted across lines)
    var lines = [], savingsBn = 0, wsum = 0, wden = 0;
    Object.keys(def.budget || {}).forEach(function (catId) {
      var cat = BUDGET_MAP[catId];
      if (!cat || cat.locked) return;
      var pct = def.budget[catId];
      var cur = catMult(st, cat);
      var to = clamp(round(cur * (1 - pct), 3), 0, 2);
      var saved = (cur - to) * catSharePct(cat) / 100 * st.gdp_nominal;
      st.budget.mult[catId] = to;
      if (to > 0) st.budget.deleted[catId] = false;
      var subs = catSubs(cat); // parent cut scales children in lockstep (mirrors applyBudget)
      if (subs) { st.budget.subs[catId] = {}; st.budget.subDeleted[catId] = {}; }
      lines.push({ catId: catId, name: cat.name, from: round(cur, 3), to: round(to, 3), pct: pct, savedBn: round(saved, 1) });
      savingsBn += saved;
      wsum += cat.base_bn * Math.min(1, cur); wden += cat.base_bn;
    });
    var scale = wden ? wsum / wden : 1;
    var mit = root.DEVOLUTION ? root.DEVOLUTION.mitigation(def) : 1;
    // backlash: one-time group deltas spread over the unwind (mirrors repealAct)
    var delta = {};
    GROUP_IDS.forEach(function (g) { delta[g] = (def.backlash && def.backlash[g]) || 0; });
    st.groupQueue.push({ delta: delta, remaining: LEGACY_UNWIND, total: LEGACY_UNWIND });
    // short-run disruption shock, decays linearly to 0 over `turns` quarters
    var dis = def.disruption || {};
    if (((dis.demand || 0) !== 0 || (dis.sent || 0) !== 0) && dis.turns) {
      st.legacyDisruption = st.legacyDisruption || [];
      st.legacyDisruption.push({ demand: dis.demand || 0, sent: dis.sent || 0, left: dis.turns, total: dis.turns, name: def.name });
    }
    var revBn = -((def.metrics && def.metrics.revenue) || 0) / 100 * st.gdp_nominal * scale;
    st.legacyRepealed[id] = {
      turn: st.turn, unwind: 0, lines: lines, scale: scale, mitigation: mit,
      savingsBn: round(savingsBn, 1), revLossBn: round(revBn, 1),
      devolution: def.devolution
    };
    var saveTxt = 'federal savings ~$' + Math.round(savingsBn) + 'bn/yr' + (revBn > 1 ? ' (minus ~$' + Math.round(revBn) + 'bn/yr of ended earmarked revenue)' : '');
    st.pendingLog.push('LEGACY REPEAL (permanent): ' + def.name + ' — ' + saveTxt + '. States/cities pick up ~' + Math.round((def.devolution.share || 0) * 100) + '% of the function at ' + Math.round((def.devolution.efficiency || 0) * 100) + '% efficiency; removal effects unwind over ' + LEGACY_UNWIND + ' turns. (−' + cost + ' PC)');
    st.newsLog.push({ turn: st.turn, lane: 'alert', text: '🏚️ ' + def.name + ' REPEALED — devolved to states/cities. ' + saveTxt + '.' });
    return { ok: true, msg: def.name + ' repealed — devolved to states/cities (' + saveTxt + ', −' + cost + ' PC)' };
  }
  /* per-turn removal deltas of all legacy repeals. Service metrics are
     mitigated by devolution (states/cities pick up share×efficiency of the
     function); fiscal/political channels and the disruption shock are not.
     Returns exact zeros when nothing is repealed (baseline runs unchanged). */
  function legacyFx(st) {
    var fx = { demand: 0, outlay: 0, revAdd: 0, homelessPct: 0, odPct: 0, incarcPct: 0, medIncomePct: 0, unemp: 0, inflation: 0, sentAdd: 0, legitAdd: 0, det: {}, groupDrift: {} };
    DET_IDS.forEach(function (d) { fx.det[d] = 0; });
    GROUP_IDS.forEach(function (g) { fx.groupDrift[g] = 0; });
    var defs = legacyDefs();
    if (defs && st.legacyRepealed) {
      Object.keys(st.legacyRepealed).forEach(function (id) {
        var rec = st.legacyRepealed[id], def = defs[id];
        if (!def) return;
        if (rec.unwind < LEGACY_UNWIND) rec.unwind = Math.min(LEGACY_UNWIND, rec.unwind + qScale(st)); // ramp in over elapsed quarters
        var k = rec.unwind / LEGACY_UNWIND;              // fraction of full removal in force
        var svc = rec.mitigation * rec.scale * k;        // service channels: devolution-mitigated
        var pol = rec.scale * k;                         // fiscal/political channels: full force
        var m = def.metrics || {};
        fx.demand += (m.demand || 0) * svc;
        fx.unemp += (m.unemp || 0) * svc;
        fx.homelessPct += (m.homelessPct || 0) * svc;
        fx.odPct += (m.odPct || 0) * svc;
        fx.incarcPct += (m.incarcPct || 0) * svc;
        fx.medIncomePct += (m.medIncomePct || 0) * svc;
        if (m.det) DET_IDS.forEach(function (d) { fx.det[d] += (m.det[d] || 0) * svc; });
        if (m.groups) GROUP_IDS.forEach(function (g) { fx.groupDrift[g] += (m.groups[g] || 0) * svc; });
        fx.outlay += (m.outlayPct || 0) * pol;
        fx.revAdd += (m.revenue || 0) * pol;
        fx.inflation += (m.inflation || 0) * pol;
        fx.sentAdd += (m.sentAdd || 0) * pol;
        fx.legitAdd += (m.legitAdd || 0) * pol;
      });
    }
    st.legacyDisruption = (st.legacyDisruption || []).filter(function (e) {
      fx.demand += (e.demand || 0) * (e.left / e.total);
      fx.sentAdd += (e.sent || 0) * (e.left / e.total);
      e.left -= qScale(st);
      return e.left > 0;
    });
    return fx;
  }

  /* restore a deleted budget line (parent or category) */
  function restoreBudgetLine(st, catId) {
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var executiveBlock = executiveActionResult(st);
    if (executiveBlock) return executiveBlock;
    var cat = BUDGET_MAP[catId];
    if (!cat) return { ok: false, msg: 'Unknown budget category.' };
    if (cat.locked) return { ok: false, msg: 'Interest is automatic and cannot be edited.' };
    var isDeleted = !!st.budget.deleted[catId];
    var subsDeleted = st.budget.subDeleted[catId] && Object.keys(st.budget.subDeleted[catId]).some(function (k) { return st.budget.subDeleted[catId][k]; });
    if (!isDeleted && !subsDeleted) return { ok: false, msg: cat.name + ' has no deleted lines.' };
    var cost = 5;
    if (st.pc < cost) return { ok: false, msg: 'Not enough Political Capital (need ' + cost + ', have ' + Math.floor(st.pc) + ').' };
    st.pc -= cost;
    st.budget.deleted[catId] = false;
    st.budget.subDeleted[catId] = {};
    if (!isDeleted) {
      // only a sub was deleted: keep surviving child mults, recompute parent
      st.budget.mult[catId] = parentMultFromSubs(st, cat);
    } else {
      st.budget.mult[catId] = 1;
      st.budget.subs[catId] = {};
    }
    // v0.5: restoring re-covers any snapback gap (no backlash on restore by design)
    if (st.linkSnap) {
      delete st.linkSnap[catId];
      var snapSubs = catSubs(cat);
      if (snapSubs) snapSubs.forEach(function (sd) { delete st.linkSnap[catId + '/' + sd.id]; });
    }
    st.pendingLog.push('Budget: ' + cat.name + ' lines restored (−' + cost + ' PC).');
    return { ok: true, msg: cat.name + ' restored (−' + cost + ' PC)' };
  }

  /* ---- network model: node sizes + edge deltas (deterministic; UI renders) ---- */
  var METRIC_NODES = ['gdp', 'unemployment', 'debt', 'homelessness', 'overdoses', 'incarcerated', 'med_income', 'sentiment'];
  function metricNorm(st, id) {
    switch (id) {
      case 'gdp': return clamp(st.gdp_level / ((st.startGdpLevel || 16915.191) * 1.42) * 100, 5, 100);
      case 'unemployment': return clamp(st.unemployment * 8, 5, 100);
      case 'debt': return clamp(st.debt_gdp, 5, 130);       // the debt bubble can grow
      case 'homelessness': return clamp(st.homelessness / 771 * 50, 5, 100);
      case 'overdoses': return clamp(st.overdoses / 107000 * 60, 5, 100);
      case 'incarcerated': return clamp(st.incarcerated / 2.3 * 50, 5, 100);
      case 'med_income': return clamp(st.med_income / 85000 * 60, 5, 100);
      case 'sentiment': return clamp(st.sentiment, 5, 100);
    }
    return 50;
  }

  function computeNetwork(st, previewFx) {
    var nodes = {};
    DET_IDS.forEach(function (d) {
      nodes[d] = { id: d, kind: 'det', value: round(st.det[d], 1), r: round(13 + st.det[d] * 0.22, 1), delta: 0 };
    });
    METRIC_NODES.forEach(function (m) {
      var n = metricNorm(st, m);
      nodes[m] = { id: m, kind: 'metric', value: round(n, 1), r: round(12 + n * 0.2, 1), delta: 0 };
    });
    var edges = NETDEF.map(function (e) {
      return { from: e.from, to: e.to, sign: e.sign, strength: e.strength, delta: 0, hot: false };
    });
    if (previewFx) {
      var nd = {};
      function bump(id, v) { if (nodes[id]) nd[id] = (nd[id] || 0) + v; }
      if (previewFx.det) Object.keys(previewFx.det).forEach(function (d) { bump(d, previewFx.det[d] * 6); });
      if (previewFx.demand) { bump('gdp', previewFx.demand * 3); bump('output', previewFx.demand * 3); bump('unemployment', -previewFx.demand * 2); }
      if (previewFx.outlay) bump('debt', previewFx.outlay * 4);
      if (previewFx.revAdd) bump('debt', -previewFx.revAdd * 4);
      if (previewFx.homelessPct) bump('homelessness', previewFx.homelessPct * 4);
      if (previewFx.odPct) bump('overdoses', previewFx.odPct * 3);
      if (previewFx.incarcPct) bump('incarcerated', previewFx.incarcPct * 3);
      if (previewFx.workersBonus) bump('med_income', previewFx.workersBonus * 4);
      if (previewFx.rentPressure) bump('homelessness', previewFx.rentPressure * 2);
      if (previewFx.legitAdd || previewFx.sentAdd) bump('sentiment', ((previewFx.legitAdd || 0) + (previewFx.sentAdd || 0)) * 2);
      if (previewFx.tariff) { bump('trade', -previewFx.tariff * 0.4); bump('competitiveness', -previewFx.tariff * 0.2); bump('debt', -previewFx.tariff * 0.2); }
      if (previewFx.groups) { bump('sentiment', 0); }
      Object.keys(nd).forEach(function (id) { nodes[id].delta = round(nd[id], 1); });
      edges.forEach(function (e) {
        var d = (nd[e.from] || 0);
        if (d !== 0) { e.hot = true; e.delta = round(d * e.sign, 1); }
        else if (nd[e.to]) { e.hot = true; e.delta = round(nd[e.to], 1); }
      });
    }
    return { nodes: nodes, edges: edges };
  }

  /* ---- preview fx builders (for hover/what-if before confirming) ---- */
  function previewPolicyFx(id, value) {
    var def = POLICY_MAP[id];
    if (!def) return null;
    if (def.kind === 'slider') {
      var fx = {};
      if (id === 'tax') { fx.revAdd = value / 10 * 0.45; fx.det = { competitiveness: 0.03 * (value / 25) }; }
      if (id === 'tariffs') { fx.tariff = value; fx.demand = -0.08 * value; }
      if (id === 'infra') { fx.demand = 0.25 * value; fx.outlay = value; fx.det = { output: 0.1 * value, innovation: value >= 1.5 ? 0.25 : 0 }; }
      return fx;
    }
    var opt = getOption(def, value);
    var f = Object.assign({}, opt.fx || {});
    if (f.rentban) { f.homelessPct = 6; f.rentPressure = 1.5; delete f.rentban; }
    return f;
  }
  function previewBudgetFx(catId, newMult) {
    var cat = BUDGET_MAP[catId];
    if (!cat || cat.locked) return null;
    var dev = (newMult - 1) * 10;
    var fx = { outlay: catSharePct(cat) * (newMult - 1) };
    if (cat.fx) {
      if (cat.fx.demand) fx.demand = cat.fx.demand * dev;
      if (cat.fx.homelessPct) fx.homelessPct = cat.fx.homelessPct * dev;
      if (cat.fx.odPct) fx.odPct = cat.fx.odPct * dev;
      if (cat.fx.incarcPct) fx.incarcPct = cat.fx.incarcPct * dev;
      if (cat.fx.det) { fx.det = {}; Object.keys(cat.fx.det).forEach(function (d) { fx.det[d] = cat.fx.det[d] * dev; }); }
    }
    return fx;
  }

  /* ---- exports / reporting ---- */
  function exportJSON(st) {
    var compass = null;
    if (root.COMPASS && typeof root.COMPASS.computeAxes === 'function') {
      try { compass = root.COMPASS.computeAxes(st); } catch (e) { compass = null; }
    }
    var out = {
      game: 'PoliSim-DBE vNext',
      schemaVersion: 2,
      clock: st.clock || null,
      elections: st.elections,
      midterms: st.midterms,
      congressElections: st.congressElections || [],
      over: st.over,
      overReason: st.overReason,
      log: st.log,
      news: st.newsLog,
      events: st.eventLog || [],
      snapshots: st.snapshots,
      compass: compass
    };
    // vNext: include new subsystem state
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.exportOutcomes) {
      out.delayedOutcomes = root.DELAYED_OUTCOMES.exportOutcomes(st);
    }
    if (root.ATTRIBUTION && root.ATTRIBUTION.exportAttribution) {
      out.attribution = root.ATTRIBUTION.exportAttribution(st);
    }
    if (root.COMPASS_AXES && root.COMPASS_AXES.exportCompass) {
      out.compassAxes = root.COMPASS_AXES.exportCompass(st);
    }
    if (root.SECTOR_MATRIX && root.SECTOR_MATRIX.exportOwnership) {
      out.sectorOwnership = root.SECTOR_MATRIX.exportOwnership(st);
    }
    if (root.MEDIA_CONTROL && root.MEDIA_CONTROL.exportMediaControl) {
      out.mediaControl = root.MEDIA_CONTROL.exportMediaControl(st);
    }
    if (root.VICE_ACT && root.VICE_ACT.exportVice) {
      out.vice = root.VICE_ACT.exportVice(st);
    }
    out.saveSchemaVersion = 3;
    out.state = st; // authoritative, round-trippable campaign; report fields above remain compatible
    return JSON.stringify(out, function (key, value) {
      if (key === '_calendar') return undefined; // rebuilt deterministically from the canonical clock
      return value;
    }, 1);
  }

  function importJSON(payload) {
    var data;
    try { data = typeof payload === 'string' ? JSON.parse(payload) : JSON.parse(JSON.stringify(payload)); }
    catch (e) { throw new Error('Save file is not valid JSON: ' + e.message); }
    var saved = data && data.state ? data.state : (data && data.turn !== undefined && data.pol ? data : null);
    if (!saved) throw new Error('This is a report-only export without authoritative state. Choose a full campaign save.');
    var cadence = saved.clock && saved.clock.cadence ? saved.clock.cadence : 'quarterly';
    var persona = saved.aiRival && saved.aiRival.persona;
    var base = createGame(saved.scenario || 'gfc2008', saved.mode || 'govern', {
      cadence: cadence, persona: persona,
      playerParty: saved.playerParty || (saved.scenario === 'realign2016' ? 'N' : 'D')
    });
    var st = Object.assign(base, saved);
    migrateProgramActs(st);
    st.playerParty = saved.playerParty || (saved.scenario === 'realign2016' ? 'N' : 'D');
    st.congressElections = st.congressElections || [];
    st.houseDelegations = st.houseDelegations || null;
    st.continuous = saved.continuous !== false;
    st.keepPlayingOnLoss = true;
    if (st.clock) {
      st.clock.schemaVersion = 2;
      st._calendar = prepareCalendar(TK.buildCalendar(st.clock.scenarioEpoch, cadence, 60));
      if (st.clock.firstPlayPeriodIndex === undefined) {
        var sc = scenarioOf(st), s = sc ? scenarioStart(sc) : EV.start;
        st.clock.firstPlayPeriodIndex = (s.clockYear && s.clockYear > s.year) ? 1 : 0;
      }
      st.clock.turnOffset = st.clock.firstPlayPeriodIndex - 1;
      syncClock(st);
    }
    st.eraStartTurns = st.eraStartTurns || {};
    st.eventFx = st.eventFx || [];
    st.weeklyEventConfigs = st.weeklyEventConfigs || {};
    if (st.eraStartTurns[st.scenario || 'gfc2008'] === undefined) st.eraStartTurns[st.scenario || 'gfc2008'] = 0;
    st._shocksSeen = st._shocksSeen || {};
    st.resolvedElectionDates = st.resolvedElectionDates || {};
    if (root.FISCAL_ENGINE && root.FISCAL_ENGINE.migrateState) root.FISCAL_ENGINE.migrateState(st);
    if (root.SUPREME_COURT && root.SUPREME_COURT.migrateCourt) root.SUPREME_COURT.migrateCourt(st);
    if (root.VICE_ACT && root.VICE_ACT.importVice) root.VICE_ACT.importVice(st, data.vice || { policy: st.vicePolicy, financialHarm: st.viceFinancialHarm, cooldowns: st.viceCooldowns });
    if (root.DELAYED_OUTCOMES && root.DELAYED_OUTCOMES.initState) root.DELAYED_OUTCOMES.initState(st);
    if (!st.bigCycle) initBigCycle(st);
    return st;
  }

  function exportCSV(st) {
    var cols = ['turn', 'year', 'quarter', 'periodStart', 'periodEnd', 'dtYears', 'gdp_level', 'gdp_nominal', 'growth', 'unemployment', 'debt_gdp', 'debt_bn', 'deficit_bn', 'primary_deficit_bn', 'total_deficit_bn', 'interest_bn', 'revenue_bn', 'outlays_bn', 'inflation', 'med_income', 'homelessness', 'overdoses', 'incarcerated', 'sentiment', 'legitimacy', 'pc', 'house', 'senate', 'governors', 'S', 'phase', 'education', 'innovation', 'competitiveness', 'military', 'trade', 'output', 'fincenter', 'reserve_fx'];
    var lines = [cols.join(',')];
    st.snapshots.forEach(function (s) {
      lines.push(cols.map(function (c) {
        if (DET_IDS.indexOf(c) >= 0) return s.det[c];
        return s[c];
      }).join(','));
    });
    return lines.join('\n');
  }

  /* ---- v0.5 (WS5): custom Acts registered from the Act Studio ----
     POLICIES === root.POLICY_DEFS (same array), so pushing here makes the Act
     appear in createGame's pol-init, aggregateEffects and the UI rail at once. */
  function validateCustomAct(def) {
    if (!def || typeof def !== 'object') return { ok: false, msg: 'Act definition missing.' };
    if (typeof def.id !== 'string' || !/^custom_[a-z0-9_]+$/.test(def.id)) return { ok: false, msg: 'Custom Act id must match custom_[a-z0-9_]+.' };
    if (typeof def.name !== 'string' || !def.name.trim()) return { ok: false, msg: 'Custom Act needs a name.' };
    if (def.kind !== 'select') return { ok: false, msg: 'Custom Acts must be kind "select".' };
    var cats = root.ACT_CATEGORIES || [];
    if (cats.length && !cats.some(function (c) { return c.id === def.cat; })) return { ok: false, msg: 'Unknown Act category "' + def.cat + '".' };
    if (!Array.isArray(def.options) || def.options.length < 2) return { ok: false, msg: 'Custom Act needs at least two options.' };
    var seen = {}, hasDef = false;
    for (var i = 0; i < def.options.length; i++) {
      var o = def.options[i];
      if (!o || typeof o.id !== 'string' || typeof o.label !== 'string') return { ok: false, msg: 'Every option needs an id and a label.' };
      if (seen[o.id]) return { ok: false, msg: 'Duplicate option id "' + o.id + '".' };
      seen[o.id] = true;
      if (o.id === def.def) hasDef = true;
      if (!Number.isFinite(o.pc) || o.pc < 0) return { ok: false, msg: 'Option "' + o.id + '" needs a non-negative pc.' };
      if (o.upkeep && (!Number.isFinite(o.upkeep.perTurn) || !Number.isFinite(o.upkeep.turns))) return { ok: false, msg: 'Option "' + o.id + '" upkeep malformed.' };
      var det = (o.fx && o.fx.det) || {};
      for (var d in det) {
        if (DET_IDS.indexOf(d) < 0) return { ok: false, msg: 'Unknown determinant "' + d + '".' };
        if (Math.abs(det[d]) > 1) return { ok: false, msg: 'Determinant effect ' + d + ' exceeds the ±1.0/turn cap.' };
      }
      var gr = o.groups || {};
      for (var g in gr) {
        if (GROUP_IDS.indexOf(g) < 0) return { ok: false, msg: 'Unknown voter group "' + g + '".' };
        if (Math.abs(gr[g]) > 10) return { ok: false, msg: 'Group effect ' + g + ' exceeds the ±10 cap.' };
      }
    }
    if (!hasDef) return { ok: false, msg: 'def.def must match an option id (e.g. "off").' };
    return { ok: true, msg: 'ok' };
  }
  function registerCustomAct(def) {
    var v = validateCustomAct(def);
    if (!v.ok) return v;
    if (POLICY_MAP[def.id]) return { ok: false, msg: 'An Act with id "' + def.id + '" already exists.' };
    POLICIES.push(def);
    POLICY_MAP[def.id] = def;
    return { ok: true, msg: def.name + ' registered — it now appears in the Acts rail.' };
  }
  function unregisterCustomAct(id) {
    if (typeof id !== 'string' || id.indexOf('custom_') !== 0 || !POLICY_MAP[id]) return { ok: false, msg: 'Not a registered custom Act.' };
    for (var i = 0; i < POLICIES.length; i++) if (POLICIES[i].id === id) { POLICIES.splice(i, 1); break; }
    delete POLICY_MAP[id];
    return { ok: true, msg: 'Custom Act removed.' };
  }

  return {
    createGame: createGame,
    applyPolicy: applyPolicy,
    applyCampaign: applyCampaign,
    campaignAvailability: campaignAvailability,
    campaignQuarterKey: campaignQuarterKey,
    applyBudget: applyBudget,
    deleteBudgetCat: deleteBudgetCat,
    applyBudgetSub: applyBudgetSub,
    deleteBudgetSub: deleteBudgetSub,
    restoreBudgetLine: restoreBudgetLine,
    repealAct: repealAct,
    repealLegacyAct: repealLegacyAct,       // WS-E
    previewLegacyRepeal: previewLegacyRepeal, // WS-E
    legacyFx: legacyFx,                     // WS-E
    applyInfluence: applyInfluence,
    nudgeActual: nudgeActual,
    INFLUENCE: INFLUENCE,
    runMisinfo: runMisinfo,               // WS-N2
    detRand: detRand,                     // WS-N1 (read-only): deterministic PRNG, exposed for persona tie-breaks/jitter
    misinfoHeat: misinfoHeat,             // WS-N2
    acceptLobby: acceptLobby,             // WS-N2
    declineLobby: declineLobby,           // WS-N2
    lobbyStatus: lobbyStatus,             // WS-N2 (read-only)
    darkTacticsFx: darkTacticsFx,         // WS-N2 (mutating; engine-flow only)
    tickDarkTactics: tickDarkTactics,     // WS-N2
    MISINFO: MISINFO,                     // WS-N2
    LOBBY_OFFERS: LOBBY_OFFERS,           // WS-N2
    computeLinks: computeLinks,
    lineLink: lineLink,
    cushionMult: cushionMult,
    linkConsts: linkConsts,
    consolidateTarget: consolidateTarget,
    actConsolidationScales: actConsolidationScales,
    aggregateEffects: aggregateEffects,
    registerCustomAct: registerCustomAct,
    unregisterCustomAct: unregisterCustomAct,
    validateCustomAct: validateCustomAct,
    catMult: catMult,
    respondToEvent: respondToEvent,
    expireEvents: expireEvents,
    tickDecisionEventFx: tickDecisionEventFx,
    collectRealworldEvents: collectRealworldEvents,
    findEventConfig: findEventConfig,
    addSector: addSector,
    migrateProgramActs: migrateProgramActs,
    advanceTurn: advanceTurn,
    weightedApproval: weightedApproval,
    computePower: computePower,
    computeBudget: computeBudget,
    computeNetwork: computeNetwork,
    previewPolicyFx: previewPolicyFx,
    previewBudgetFx: previewBudgetFx,
    budgetEffects: budgetEffects,
    phaseOf: phaseOf,
    campaignOpen: campaignOpen,
    isPresElection: isPresElection,
    isMidterm: isMidterm,
    nextPresElection: nextPresElection,
    nextPresElectionFor: nextPresElectionT,
    isPresElectionFor: isPresElectionT,
    isMidtermFor: isMidtermT,
    isGeneralElectionFor: isGeneralElectionT,
    pcStats: pcStats,
    odCap: odCap,
    changeCost: changeCost,
    exportJSON: exportJSON,
    importJSON: importJSON,
    exportCSV: exportCSV,
    CAMPAIGN: CAMPAIGN,
    DET_IDS: DET_IDS,
    METRIC_NODES: METRIC_NODES,
    GROUP_IDS: GROUP_IDS,
    // vNext fiscal/finance APIs (R1: E4–E6, E13–E15)
    initTaxState: function () { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initTaxState) ? root.FISCAL_ENGINE.initTaxState() : {}; },
    computeTaxRevenue: function (taxId, taxState, gdpNominal) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.computeTaxRevenue) ? root.FISCAL_ENGINE.computeTaxRevenue(taxId, taxState, gdpNominal, 1, 1) : null; },
    computeVATNetRevenue: function (taxState, gdpNominal) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.computeVATNetRevenue) ? root.FISCAL_ENGINE.computeVATNetRevenue(taxState, gdpNominal) : null; },
    aggregateTaxRevenue: function (taxState, gdpNominal) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.aggregateTaxRevenue) ? root.FISCAL_ENGINE.aggregateTaxRevenue(taxState, gdpNominal, 1, 1) : null; },
    initFinanceAccounts: function (funds) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initFinanceAccounts) ? root.FISCAL_ENGINE.initFinanceAccounts(funds) : null; },
    recordTransaction: function (accounts, from, to, amount, memo) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.recordTransaction) ? root.FISCAL_ENGINE.recordTransaction(accounts, from, to, amount, memo) : null; },
    canConvert: function (st, actionId, turn, year) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.canConvert) ? root.FISCAL_ENGINE.canConvert(st, actionId, turn, year) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    executeConversion: function (st, actionId, turn, year) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.executeConversion) ? root.FISCAL_ENGINE.executeConversion(st, actionId, turn, year) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    swfTreasuryTransfer: function (st, amount) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.swfTreasuryTransfer) ? root.FISCAL_ENGINE.swfTreasuryTransfer(st, amount) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    swfAssetPurchase: function (st, amount, meta) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.swfAssetPurchase) ? root.FISCAL_ENGINE.swfAssetPurchase(st, amount, meta) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    swfComputeReturns: function (st, dt, detRandFn) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.swfComputeReturns) ? root.FISCAL_ENGINE.swfComputeReturns(st, dt, detRandFn) : null; },
    acquireIndustry: function (st, industryId, type, params) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.acquireIndustry) ? root.FISCAL_ENGINE.acquireIndustry(st, industryId, type, params) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    reconcileAcquisitionCashFlow: function (st, dt) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.reconcileAcquisitionCashFlow) ? root.FISCAL_ENGINE.reconcileAcquisitionCashFlow(st, dt) : null; },
    createSuperPAC: function (st, name, initial) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.createSuperPAC) ? root.FISCAL_ENGINE.createSuperPAC(st, name, initial) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    receiveSuperPACReceipt: function (st, pacId, amount, source) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.receiveSuperPACReceipt) ? root.FISCAL_ENGINE.receiveSuperPACReceipt(st, pacId, amount, source) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    superPACSpend: function (st, pacId, amount, purpose) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.superPACSpend) ? root.FISCAL_ENGINE.superPACSpend(st, pacId, amount, purpose) : { ok: false, msg: 'Fiscal engine not loaded' }; },
    tickCorruption: function (st, dt, detRandFn) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.tickCorruption) ? root.FISCAL_ENGINE.tickCorruption(st, dt, detRandFn) : null; },
    addHeat: function (st, dose, severity) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.addHeat) ? root.FISCAL_ENGINE.addHeat(st, dose, severity) : null; },
    computeInflationIndexedPool: function (pool, baseYear, year, priceIdx, basePriceIdx, realCap, scen) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.computeInflationIndexedPool) ? root.FISCAL_ENGINE.computeInflationIndexedPool(pool, baseYear, year, priceIdx, basePriceIdx, realCap, scen) : 0; },
    computeBudgetAndTax: function (st, fxActs, crisisOutlay, dt) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.computeBudgetAndTax) ? root.FISCAL_ENGINE.computeBudgetAndTax(st, fxActs, crisisOutlay, dt) : null; },
    migrateState: function (st) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.migrateState) ? root.FISCAL_ENGINE.migrateState(st) : st; },
    initLedger: function () { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.initLedger) ? root.FISCAL_ENGINE.initLedger() : null; },
    ledgerEntry: function (sid, etype, line, amountModel, timing, evidence) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.ledgerEntry) ? root.FISCAL_ENGINE.ledgerEntry(sid, etype, line, amountModel, timing, evidence) : null; },
    addLedgerEntry: function (ledger, entry) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.addLedgerEntry) ? root.FISCAL_ENGINE.addLedgerEntry(ledger, entry) : null; },
    repealLedgerEntries: function (ledger, sourceId) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.repealLedgerEntries) ? root.FISCAL_ENGINE.repealLedgerEntries(ledger, sourceId) : null; },
    computeLedgerTotals: function (ledger, gdp, dt, st, opts) { return (root.FISCAL_ENGINE && root.FISCAL_ENGINE.computeLedgerTotals) ? root.FISCAL_ENGINE.computeLedgerTotals(ledger, gdp, dt, st, opts) : null; }
  };
});
