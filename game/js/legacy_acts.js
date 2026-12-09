/* ============================================================================
   PoliSim-DBE vNext — legacy_acts.js
   16 preloaded USA legacy Acts with repeal mechanics.
   Each act: enactedYear, budgetTrajectory, determinantVector,
   constituencyResistance, stockDecays.
   Repeal produces a patch object (does not mutate full game state).
   Deterministic only. Browser/Node UMD.
   ========================================================================== */
(function (root, factory) {
  var LA = factory(root);
  root.LEGACY_ACTS = LA;
  if (typeof module !== 'undefined' && module.exports) module.exports = LA;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* deterministic PRNG */
  function detRand(str) {
    if (root.DET_RAND && typeof root.DET_RAND.detRand === 'function') return root.DET_RAND.detRand(str);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  // Budget trajectory helpers
  function rampUp(first, peak, rampYears) {
    return function (year) {
      var t = year - first;
      if (t < 0) return 0;
      if (t >= rampYears) return peak;
      return peak * (t / rampYears);
    };
  }
  function steady(first, amount) {
    return function (year) { return year >= first ? amount : 0; };
  }
  function taper(first, peak, taperStart, halfLife) {
    return function (year) {
      if (year < first) return 0;
      if (year < first + taperStart) return peak;
      var dt = year - (first + taperStart);
      return peak * Math.pow(0.5, dt / halfLife);
    };
  }

  var ACTS = [
    {
      id: 'social_security',
      name: 'Social Security Act',
      enactedYear: 1935,
      budgetTrajectory: taper(1935, 1200, 10, 50), // $Bn, half-life 50y
      determinantVector: { output: 0.05, education: 0.02 },
      constituencyResistance: 92,
      beneficiaryGroups: { seniors: 95, workers: 40 },
      stockDecays: { coverage: { halfLifeYears: 40, initial: 1.0 } },
      description: 'Old-age and survivors insurance. Repeal savings are immediate; trust-fund obligations and beneficiary expectations decay over decades.'
    },
    {
      id: 'medicare_medicaid',
      name: 'Medicare & Medicaid',
      enactedYear: 1965,
      budgetTrajectory: taper(1965, 1800, 8, 40),
      determinantVector: { output: 0.08, education: 0.03 },
      constituencyResistance: 88,
      beneficiaryGroups: { seniors: 90, workers: 50, immigrants: 30 },
      stockDecays: { coverage: { halfLifeYears: 25, initial: 1.0 }, healthStock: { halfLifeYears: 15, initial: 1.0 } },
      description: 'Federal health coverage for elderly and low-income populations.'
    },
    {
      id: 'gi_bill',
      name: 'GI Bill',
      enactedYear: 1944,
      budgetTrajectory: steady(1944, 18),
      determinantVector: { education: 0.15, innovation: 0.05 },
      constituencyResistance: 75,
      beneficiaryGroups: { veterans: 85, youth: 30 },
      stockDecays: { educationStock: { halfLifeYears: 30, initial: 1.0 } },
      description: 'Education and housing benefits for veterans. Repeal erodes the veteran social contract.'
    },
    {
      id: 'interstate_highway',
      name: 'Interstate Highway Act',
      enactedYear: 1956,
      budgetTrajectory: taper(1956, 50, 15, 60),
      determinantVector: { competitiveness: 0.10, output: 0.08 },
      constituencyResistance: 55,
      beneficiaryGroups: { workers: 45, capitalists: 35 },
      stockDecays: { infrastructureQuality: { halfLifeYears: 30, initial: 1.0 } },
      description: 'National interstate highway system. Repeal stops maintenance; road quality decays over decades.'
    },
    {
      id: 'civil_rights',
      name: 'Civil Rights Act',
      enactedYear: 1964,
      budgetTrajectory: steady(1964, 5),
      determinantVector: { education: 0.05, competitiveness: 0.03 },
      constituencyResistance: 78,
      beneficiaryGroups: { immigrants: 70, workers: 40, youth: 35 },
      stockDecays: { institutionalTrust: { halfLifeYears: 20, initial: 1.0 } },
      description: 'Prohibits discrimination on basis of race, color, religion, sex, or national origin.'
    },
    {
      id: 'voting_rights',
      name: 'Voting Rights Act',
      enactedYear: 1965,
      budgetTrajectory: steady(1965, 3),
      determinantVector: { education: 0.04, competitiveness: 0.02 },
      constituencyResistance: 72,
      beneficiaryGroups: { immigrants: 60, youth: 45, workers: 30 },
      stockDecays: { democraticHealth: { halfLifeYears: 15, initial: 1.0 } },
      description: 'Federal oversight of state election laws to prevent racial discrimination in voting.'
    },
    {
      id: 'clean_air',
      name: 'Clean Air Act',
      enactedYear: 1970,
      budgetTrajectory: steady(1970, 10),
      determinantVector: { innovation: 0.06, competitiveness: 0.03 },
      constituencyResistance: 58,
      beneficiaryGroups: { youth: 50, technocrats: 45 },
      stockDecays: { airQuality: { halfLifeYears: 10, initial: 1.0 } },
      description: 'Regulates air emissions from stationary and mobile sources.'
    },
    {
      id: 'clean_water',
      name: 'Clean Water Act',
      enactedYear: 1972,
      budgetTrajectory: steady(1972, 8),
      determinantVector: { innovation: 0.04, competitiveness: 0.02 },
      constituencyResistance: 52,
      beneficiaryGroups: { workers: 35, youth: 40 },
      stockDecays: { waterQuality: { halfLifeYears: 12, initial: 1.0 } },
      description: 'Regulates discharge of pollutants into waters of the United States.'
    },
    {
      id: 'epa_establishment',
      name: 'EPA Establishment',
      enactedYear: 1970,
      budgetTrajectory: steady(1970, 12),
      determinantVector: { innovation: 0.05, competitiveness: 0.03 },
      constituencyResistance: 48,
      beneficiaryGroups: { technocrats: 55, youth: 30 },
      stockDecays: { regulatoryCapacity: { halfLifeYears: 18, initial: 1.0 } },
      description: 'Creation of the Environmental Protection Agency.'
    },
    {
      id: 'ada',
      name: 'Americans with Disabilities Act',
      enactedYear: 1990,
      budgetTrajectory: steady(1990, 6),
      determinantVector: { education: 0.03, innovation: 0.02 },
      constituencyResistance: 60,
      beneficiaryGroups: { workers: 35, seniors: 25 },
      stockDecays: { accessibilityStock: { halfLifeYears: 25, initial: 1.0 } },
      description: 'Prohibits discrimination based on disability in employment, public accommodations, transportation.'
    },
    {
      id: 'affordable_care',
      name: 'Affordable Care Act',
      enactedYear: 2010,
      budgetTrajectory: rampUp(2010, 180, 6),
      determinantVector: { output: 0.06, education: 0.02 },
      constituencyResistance: 82,
      beneficiaryGroups: { workers: 55, seniors: 50, immigrants: 45 },
      stockDecays: { coverage: { halfLifeYears: 20, initial: 1.0 }, healthStock: { halfLifeYears: 12, initial: 1.0 } },
      description: 'Expands Medicaid, establishes health insurance marketplaces, mandates coverage provisions.'
    },
    {
      id: 'dodd_frank',
      name: 'Dodd-Frank Act',
      enactedYear: 2010,
      budgetTrajectory: steady(2010, 4),
      determinantVector: { fincenter: 0.08, competitiveness: 0.04 },
      constituencyResistance: 45,
      beneficiaryGroups: { technocrats: 50, capitalists: -20 },
      stockDecays: { financialStability: { halfLifeYears: 15, initial: 1.0 } },
      description: 'Financial regulatory reform following the 2008 crisis.'
    },
    {
      id: 'american_rescue',
      name: 'American Rescue Plan',
      enactedYear: 2021,
      budgetTrajectory: taper(2021, 1900, 1, 3),
      determinantVector: { output: 0.20, education: 0.03 },
      constituencyResistance: 40,
      beneficiaryGroups: { workers: 45, immigrants: 35 },
      stockDecays: { stimulusStock: { halfLifeYears: 3, initial: 1.0 } },
      description: 'COVID-19 relief: direct payments, expanded unemployment, state/local aid.'
    },
    {
      id: 'ira',
      name: 'Inflation Reduction Act',
      enactedYear: 2022,
      budgetTrajectory: rampUp(2022, 80, 8),
      determinantVector: { innovation: 0.10, competitiveness: 0.05 },
      constituencyResistance: 42,
      beneficiaryGroups: { technocrats: 45, youth: 35 },
      stockDecays: { greenInvestment: { halfLifeYears: 20, initial: 1.0 } },
      description: 'Clean-energy credits, Medicare drug pricing, IRS funding.'
    },
    {
      id: 'chips',
      name: 'CHIPS and Science Act',
      enactedYear: 2022,
      budgetTrajectory: rampUp(2022, 55, 10),
      determinantVector: { innovation: 0.15, competitiveness: 0.10 },
      constituencyResistance: 35,
      beneficiaryGroups: { technocrats: 50, capitalists: 30 },
      stockDecays: { semiconductorCapacity: { halfLifeYears: 25, initial: 1.0 } },
      description: 'Semiconductor incentives and science authorizations.'
    },
    {
      id: 'tarp',
      name: 'TARP',
      enactedYear: 2008,
      budgetTrajectory: taper(2008, 700, 2, 5),
      determinantVector: { fincenter: 0.12, output: 0.10 },
      constituencyResistance: 25,
      beneficiaryGroups: { capitalists: 40, workers: -15 },
      stockDecays: { financialStability: { halfLifeYears: 8, initial: 1.0 } },
      description: 'Troubled Asset Relief Program: bank and auto bailouts during GFC.'
    }
  ];

  var ACT_MAP = {};
  ACTS.forEach(function (a) { ACT_MAP[a.id] = a; });

  function actById(id) { return ACT_MAP[id] || null; }

  function budgetLine(actId, year) {
    var a = actById(actId);
    if (!a) return 0;
    return a.budgetTrajectory(year);
  }

  /* compute stock decay schedule after repeal */
  function stockDecaySchedule(act, repealTurn, dtYears) {
    var out = [];
    if (!act.stockDecays) return out;
    var years = 0;
    Object.keys(act.stockDecays).forEach(function (stockKey) {
      var spec = act.stockDecays[stockKey];
      var hl = spec.halfLifeYears;
      var remaining = spec.initial;
      var schedule = [];
      while (remaining > 0.01 && schedule.length < 100) {
        remaining *= Math.pow(0.5, dtYears / hl);
        schedule.push({ year: years, remaining: round(remaining, 4) });
        years += dtYears;
      }
      out.push({ stock: stockKey, halfLife: hl, schedule: schedule });
    });
    return out;
  }

  /* applyRepeal: returns a patch object, does NOT mutate game state */
  function applyRepeal(st, actId, turn) {
    var act = actById(actId);
    if (!act) return { ok: false, msg: 'Unknown legacy act: ' + actId };
    var year = st && st.year ? st.year : 2008;
    var dt = 0.25; // quarterly default; caller should override for weekly/monthly

    var currentOutlay = act.budgetTrajectory(year);
    var savedPerYear = currentOutlay; // full savings at repeal moment

    // Stock decay schedule
    var decay = stockDecaySchedule(act, turn, dt);

    // Resistance event: one-time approval hit scaled by constituencyResistance
    var resistance = {
      triggered: true,
      severity: act.constituencyResistance,
      affectedGroups: act.beneficiaryGroups || {},
      description: 'Repeal of ' + act.name + ' triggers ' + act.constituencyResistance + '% resistance from beneficiaries.'
    };

    // Deterministic patch hash for replay verification
    var hashSeed = 'repeal:' + actId + ':' + turn + ':' + year;
    var h = 2166136261;
    for (var i = 0; i < hashSeed.length; i++) { h ^= hashSeed.charCodeAt(i); h = Math.imul(h, 16777619); }

    return {
      ok: true,
      actId: actId,
      actName: act.name,
      budgetSavedPerYear: round(savedPerYear, 2),
      stockDecaySchedule: decay,
      resistanceEvent: resistance,
      determinantLoss: act.determinantVector,
      patchHash: (h >>> 0).toString(16)
    };
  }

  /* ---- self-test ---- */
  function selfTest() {
    var failures = [];
    function check(cond, msg) { if (!cond) failures.push(msg); }

    // All 16 present
    check(ACTS.length === 16, 'Expected 16 acts, got ' + ACTS.length);
    var expectedIds = ['social_security','medicare_medicaid','gi_bill','interstate_highway',
      'civil_rights','voting_rights','clean_air','clean_water','epa_establishment','ada',
      'affordable_care','dodd_frank','american_rescue','ira','chips','tarp'];
    expectedIds.forEach(function (id) {
      check(!!actById(id), 'Missing act: ' + id);
    });

    // Budget trajectories non-negative and ramp correctly
    ACTS.forEach(function (a) {
      var y0 = a.enactedYear;
      var v0 = a.budgetTrajectory(y0 - 1);
      check(v0 === 0, a.id + ': pre-enactment budget should be 0, got ' + v0);
      var v1 = a.budgetTrajectory(y0);
      check(v1 >= 0, a.id + ': budget at enactment should be >= 0, got ' + v1);
      var vPeak = a.budgetTrajectory(y0 + 50);
      check(vPeak >= 0, a.id + ': budget at y+50 should be >= 0, got ' + vPeak);
    });

    // Social Security repeal specifics
    var ss = applyRepeal({ year: 2020 }, 'social_security', 10);
    check(ss.ok, 'Social Security repeal should succeed');
    check(ss.resistanceEvent.severity === 92, 'SS resistance should be 92, got ' + ss.resistanceEvent.severity);
    check(ss.stockDecaySchedule.length > 0, 'SS repeal should produce stock decay schedule');
    check(ss.stockDecaySchedule[0].halfLife === 40, 'SS coverage half-life should be 40y');
    check(ss.budgetSavedPerYear > 0, 'SS budget saved should be > 0');

    // TARP specifics: short half-life
    var tr = applyRepeal({ year: 2009 }, 'tarp', 2);
    check(tr.ok, 'TARP repeal should succeed');
    check(tr.stockDecaySchedule[0].halfLife === 8, 'TARP half-life should be 8y');

    return { ok: !failures.length, failures: failures };
  }

  return {
    ACTS: ACTS,
    actById: actById,
    budgetLine: budgetLine,
    applyRepeal: applyRepeal,
    stockDecaySchedule: stockDecaySchedule,
    selfTest: selfTest
  };
});
