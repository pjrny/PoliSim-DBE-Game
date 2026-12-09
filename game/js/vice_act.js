/* ============================================================================
   PoliSim-DBE vNext — Personal Liberty & Regulated Vice Markets Act (E19)
   Four separate modules: drugs, sex work, gambling, pornography.
   Evidence tiers/labels. Portugal = decriminalization evidence ONLY.
   Rhode Island = local sex-work natural experiment ONLY.
   Gambling financial harm is a single current-policy channel, never a click stack.
   NO unsupported macro coefficients for pornography.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.VICE_ACT = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function elapsed(st) {
    if (st && Number.isFinite(st.elapsedYears)) return st.elapsedYears;
    return ((st && st.turn) || 0) * 0.25;
  }
  function copy(obj) { return JSON.parse(JSON.stringify(obj || {})); }

  var EVIDENCE_TIERS = {
    sourced: 'Sourced historical data',
    evaluated: 'Evaluated policy effect',
    authored: 'Authored gameplay coefficient',
    modeled: 'Scenario-model assumption'
  };
  var COOLDOWN_YEARS = 0.5;

  /* revAdd/outlayAdd are annual % of GDP. odPct/incarcPct are quarterly % changes.
     demand is an annual growth-rate contribution; legitAdd is a quarterly level channel.
     Voter values are one-time approval deltas, applied as new minus old over two quarters. */
  var DRUG_MODULE = {
    id: 'drug', name: 'Narcotics Policy',
    options: {
      prohibited: {
        label: 'Prohibited', pcCost: 5, odPct: 0, incarcPct: 0.3, revAdd: 0, outlayAdd: 0.04,
        groups: { religious: 2, youth: -1 },
        evidence: { odPct: 'modeled', incarcPct: 'sourced', revAdd: 'sourced', outlayAdd: 'authored' },
        note: 'Baseline: overdose and incarceration levels use CDC/BJS anchors. Enforcement outlay is an authored scenario coefficient.'
      },
      decriminalized: {
        label: 'Decriminalized (Portugal model)', pcCost: 8, odPct: -1.0, incarcPct: -0.8, revAdd: 0, outlayAdd: 0.025,
        groups: { religious: -2, youth: 1, workers: 1 },
        evidence: { odPct: 'evaluated', incarcPct: 'evaluated', revAdd: 'modeled', outlayAdd: 'authored' },
        note: 'Portugal 2001 informs direction only: drug-related deaths and HIV infections fell and treatment uptake rose (Greenwald/Cato 2009; EUDA 2017). The quarterly size and budget cost are bounded game assumptions, not a national forecast.'
      },
      legal: {
        label: 'Legalized & Regulated', pcCost: 12, odPct: -1.0, incarcPct: -1.2, revAdd: 0.08, outlayAdd: 0.035,
        groups: { religious: -4, youth: 2, technocrats: 1, capitalists: 1 },
        evidence: { odPct: 'authored', incarcPct: 'authored', revAdd: 'authored', outlayAdd: 'authored' },
        note: 'Commercial legalization is an authored scenario, not a Portugal estimate. Excise revenue funds only part of regulation, treatment and enforcement in this model; no blanket crime or health benefit is claimed.'
      }
    }
  };

  var SEXWORK_MODULE = {
    id: 'sexwork', name: 'Sex Work Regulation',
    options: {
      criminalized: {
        label: 'Criminalized', pcCost: 5, incarcPct: 0.1, legitAdd: 0, revAdd: 0, outlayAdd: 0.01,
        groups: { religious: 2 },
        evidence: { incarcPct: 'sourced', legitAdd: 'modeled', revAdd: 'modeled', outlayAdd: 'authored' },
        note: 'Baseline: enforcement costs, no licensing revenue. Outlay is an authored scenario coefficient.'
      },
      decriminalized: {
        label: 'Decriminalized (Rhode Island model)', pcCost: 8, incarcPct: -0.5, legitAdd: 0.25, revAdd: 0, outlayAdd: 0.005,
        groups: { religious: -2, workers: 1 },
        evidence: { incarcPct: 'evaluated', legitAdd: 'evaluated', revAdd: 'modeled', outlayAdd: 'authored' },
        note: 'Rhode Island indoor decriminalization 2004–09 is a LOCAL natural experiment (Cunningham & Shah, NBER WP 20281), not a national effect-size estimate. Game coefficients are deliberately bounded.'
      },
      legal: {
        label: 'Legalized & Licensed', pcCost: 11, incarcPct: -0.8, revAdd: 0.01, legitAdd: 0.2, outlayAdd: 0.008,
        groups: { religious: -5, workers: 1, youth: 1 },
        evidence: { incarcPct: 'authored', revAdd: 'authored', legitAdd: 'authored', outlayAdd: 'authored' },
        note: 'Licensing, inspection and health/safety administration are authored. Modest fees partly offset administration; Rhode Island evidence is not converted into a national revenue forecast.'
      }
    }
  };

  var GAMBLING_MODULE = {
    id: 'gambling', name: 'Gambling Regulation',
    options: {
      prohibited: {
        label: 'Prohibited', pcCost: 5, revAdd: 0, demand: 0, outlayAdd: 0.005, financialHarm: 0,
        groups: { religious: 2 },
        evidence: { revAdd: 'sourced', demand: 'modeled', outlayAdd: 'authored', financialHarm: 'modeled' },
        note: 'Baseline: illegal markets can persist, zero legal gambling tax revenue. Enforcement outlay is authored.'
      },
      restricted: {
        label: 'Restricted (state lotteries only)', pcCost: 7, revAdd: 0.15, demand: 0.02, outlayAdd: 0.01,
        financialHarm: 0.3, // percentage points of households; NOT a fraction
        groups: { religious: -1, capitalists: 1 },
        evidence: { revAdd: 'sourced', demand: 'modeled', outlayAdd: 'authored', financialHarm: 'evaluated' },
        note: 'State lottery revenue anchors the revenue scale. Problem-gambling prevalence informs the harm channel (National Council on Problem Gambling); the exact household and treatment coefficients are scenario assumptions.'
      },
      legal: {
        label: 'Legalized & Taxed', pcCost: 10, revAdd: 0.30, demand: 0.04, outlayAdd: 0.03,
        financialHarm: 0.8,
        groups: { religious: -3, capitalists: 2, youth: 1, workers: -1 },
        evidence: { revAdd: 'evaluated', demand: 'modeled', outlayAdd: 'authored', financialHarm: 'evaluated' },
        note: 'State gambling revenue is the anchor (Urban-Brookings TPC). Expanded access carries mandatory financial harm, sentiment loss and treatment outlays; selecting it repeatedly cannot stack harm or revenue.'
      }
    }
  };

  var PORN_MODULE = {
    id: 'pornography', name: 'Pornography Regulation',
    options: {
      unregulated: {
        label: 'Unregulated', pcCost: 5, auth: 0, seclib: 0, revAdd: 0, outlayAdd: 0,
        groups: { youth: 1, religious: -1 },
        evidence: { auth: 'modeled', seclib: 'modeled', revAdd: 'modeled', outlayAdd: 'modeled' },
        note: 'Liberty/regulation mechanism only — no unsupported macro, crime, marriage or mental-health coefficients.'
      },
      ageverified: {
        label: 'Age-Verified Access', pcCost: 7, auth: 1, seclib: -0.5, revAdd: 0.002, outlayAdd: 0.003,
        groups: { religious: 1, youth: -1 },
        evidence: { auth: 'authored', seclib: 'authored', revAdd: 'authored', outlayAdd: 'authored' },
        note: 'Age-verification fees and compliance administration are authored and roughly offsetting. No claimed macro effects.'
      },
      restricted: {
        label: 'Restricted Distribution', pcCost: 9, auth: 2, seclib: -1.5, revAdd: 0, outlayAdd: 0.015,
        groups: { religious: 3, youth: -2 },
        evidence: { auth: 'authored', seclib: 'authored', revAdd: 'modeled', outlayAdd: 'authored' },
        note: 'Enforcement cost and civil-liberty trade-off are authored. No unsupported blanket social coefficients.'
      }
    }
  };

  var MODULES = [DRUG_MODULE, SEXWORK_MODULE, GAMBLING_MODULE, PORN_MODULE];
  var MODULE_MAP = {};
  MODULES.forEach(function (m) { MODULE_MAP[m.id] = m; });

  function currentRecord(st, moduleId) {
    return st && st.vicePolicy && st.vicePolicy[moduleId] ? st.vicePolicy[moduleId] : null;
  }
  function voterDelta(mod, oldId, newId) {
    var oldGroups = oldId && mod.options[oldId] ? (mod.options[oldId].groups || {}) : {};
    var newGroups = mod.options[newId] ? (mod.options[newId].groups || {}) : {};
    var delta = {};
    Object.keys(newGroups).concat(Object.keys(oldGroups)).forEach(function (g) {
      if (Object.prototype.hasOwnProperty.call(delta, g)) return;
      delta[g] = (newGroups[g] || 0) - (oldGroups[g] || 0);
    });
    Object.keys(delta).forEach(function (g) { if (!delta[g]) delete delta[g]; });
    return delta;
  }
  function previewFor(st, moduleId, optionId) {
    var mod = MODULE_MAP[moduleId], opt = mod && mod.options[optionId];
    if (!opt) return null;
    var rec = currentRecord(st, moduleId);
    var gdp = st && Number.isFinite(st.gdp_nominal) ? st.gdp_nominal : 0;
    var revenueBn = (opt.revAdd || 0) * gdp / 100;
    var outlayBn = (opt.outlayAdd || 0) * gdp / 100;
    return {
      pcCost: opt.pcCost,
      revenueBnAnnual: revenueBn,
      outlayBnAnnual: outlayBn,
      netBnAnnual: revenueBn - outlayBn,
      odPctPerQuarter: opt.odPct || 0,
      incarcPctPerQuarter: opt.incarcPct || 0,
      demandAnnual: opt.demand || 0,
      legitAddPerQuarter: opt.legitAdd || 0,
      financialHarmPctHouseholds: opt.financialHarm || 0,
      sentimentAddPerQuarter: -(opt.financialHarm || 0) * 0.25,
      voterDelta: voterDelta(mod, rec && rec.option, optionId),
      cooldownYears: COOLDOWN_YEARS,
      cadenceNote: 'Budget figures are annual rates; metric and sentiment changes use the engine’s elapsed-time scaling.'
    };
  }

  function getViceOptionStatus(st, moduleId, optionId) {
    var mod = MODULE_MAP[moduleId];
    if (!mod) return { canSelect: false, ok: false, reason: 'Unknown vice module: ' + moduleId };
    var opt = mod.options[optionId];
    if (!opt) return { canSelect: false, ok: false, reason: 'Unknown option: ' + optionId };
    var rec = currentRecord(st, moduleId);
    var now = elapsed(st);
    var until = st && st.viceCooldowns && Number.isFinite(st.viceCooldowns[moduleId]) ? st.viceCooldowns[moduleId] : 0;
    var remaining = Math.max(0, until - now);
    var out = {
      canSelect: true, ok: true, reason: '', cost: opt.pcCost, pcCost: opt.pcCost,
      current: !!(rec && rec.option === optionId), cooldownRemainingYears: remaining,
      authority: 'governing party / presidency', preview: previewFor(st, moduleId, optionId)
    };
    function deny(reason) { out.canSelect = false; out.ok = false; out.reason = reason; out.msg = reason; }
    if (!st) deny('State not provided.');
    else if (st.over) deny('Game is over.');
    else if (rec && rec.option === optionId) deny('No change: this option is already selected.');
    else if (st.opposition && st.opposition.active && !st._aiAdminAction) deny('Your party is in opposition: federal vice Acts belong to the governing administration.');
    else if (st.party && st.party.president === false && !st._aiAdminAction) deny('Your party does not hold the presidency: federal vice Acts belong to the governing administration.');
    else if (remaining > 1e-9) deny('Module cooldown: ' + remaining.toFixed(2) + ' years remaining.');
    else if (!Number.isFinite(st.pc) || st.pc < opt.pcCost) deny('Not enough Political Capital (need ' + opt.pcCost + ', have ' + Math.floor(st.pc || 0) + ').');
    return out;
  }

  function applyViceOption(st, moduleId, optionId) {
    var status = getViceOptionStatus(st, moduleId, optionId);
    if (!status.canSelect) return { ok: false, msg: status.reason, status: status };
    var mod = MODULE_MAP[moduleId], opt = mod.options[optionId];
    var old = currentRecord(st, moduleId);
    var now = elapsed(st);

    /* All checks above are side-effect free. Mutation starts only here. */
    st.pc -= opt.pcCost;
    if (!st.vicePolicy) st.vicePolicy = {};
    st.vicePolicy[moduleId] = {
      option: optionId, turn: st.turn || 0, elapsedYears: now,
      previous: old ? old.option : null, cooldownYears: COOLDOWN_YEARS
    };
    if (!st.viceCooldowns) st.viceCooldowns = {};
    st.viceCooldowns[moduleId] = now + COOLDOWN_YEARS;
    normalizeFinancialHarm(st);

    var delta = voterDelta(mod, old && old.option, optionId);
    if (Object.keys(delta).length && st.groupQueue) {
      st.groupQueue.push({ delta: delta, remaining: 2, total: 2, source: 'vice:' + moduleId });
    }
    if (!st.pendingLog) st.pendingLog = [];
    st.pendingLog.push('Vice Act: ' + mod.name + ' → ' + opt.label + ' (−' + opt.pcCost + ' PC; 0.5-year module cooldown).');
    return { ok: true, msg: mod.name + ' → ' + opt.label + ' (−' + opt.pcCost + ' PC).', cost: opt.pcCost, status: getViceOptionStatus(st, moduleId, optionId) };
  }

  /* Old saves could contain one harm record per click. Collapse them to the one
     record implied by the CURRENT gambling option. No historical stack survives. */
  function normalizeFinancialHarm(st) {
    if (!st) return;
    var rec = currentRecord(st, 'gambling');
    var opt = rec && GAMBLING_MODULE.options[rec.option];
    var rate = opt && Number.isFinite(opt.financialHarm) ? opt.financialHarm : 0;
    st.viceFinancialHarm = rate > 0 ? [{ turn: rec.turn || 0, elapsedYears: rec.elapsedYears, rate: rate, module: 'gambling' }] : [];
  }

  function tickVice(st, fx) {
    if (!st || !st.vicePolicy || !fx) return;
    Object.keys(st.vicePolicy).forEach(function (mId) {
      var rec = st.vicePolicy[mId], mod = MODULE_MAP[mId];
      if (!rec || !mod) return;
      var opt = mod.options[rec.option];
      if (!opt) return;
      if (opt.odPct) fx.odPct = (fx.odPct || 0) + opt.odPct;
      if (opt.incarcPct) fx.incarcPct = (fx.incarcPct || 0) + opt.incarcPct;
      if (opt.revAdd) fx.revAdd = (fx.revAdd || 0) + opt.revAdd;
      if (opt.outlayAdd) fx.outlay = (fx.outlay || 0) + opt.outlayAdd;
      if (opt.demand) fx.demand = (fx.demand || 0) + opt.demand;
      if (opt.legitAdd) fx.legitAdd = (fx.legitAdd || 0) + opt.legitAdd;
    });
    normalizeFinancialHarm(st);
    var harm = st.viceFinancialHarm.length ? st.viceFinancialHarm[0].rate : 0;
    if (harm > 0) fx.sentAdd = (fx.sentAdd || 0) - harm * 0.25;
  }

  function evidencePanel(moduleId, optionId) {
    var mod = MODULE_MAP[moduleId];
    if (!mod) return null;
    var opt = mod.options[optionId];
    if (!opt) return null;
    var out = { module: mod.name, option: opt.label, note: opt.note, fields: [] };
    Object.keys(opt).forEach(function (k) {
      if (k === 'label' || k === 'note' || k === 'evidence' || k === 'groups') return;
      var tier = (opt.evidence && opt.evidence[k]) || 'modeled';
      out.fields.push({ field: k, value: opt[k], tier: tier, tierLabel: EVIDENCE_TIERS[tier] || tier });
    });
    return out;
  }

  function exportVice(st) {
    return {
      policy: copy(st.vicePolicy),
      financialHarm: copy(st.viceFinancialHarm || []),
      cooldowns: copy(st.viceCooldowns)
    };
  }
  function importVice(st, data) {
    st.vicePolicy = copy(data && data.policy);
    st.viceCooldowns = copy(data && data.cooldowns);
    Object.keys(st.vicePolicy).forEach(function (id) {
      var rec = st.vicePolicy[id];
      if (rec && !Number.isFinite(rec.elapsedYears)) rec.elapsedYears = (rec.turn || 0) * 0.25;
    });
    st.viceFinancialHarm = data && data.financialHarm ? copy(data.financialHarm) : [];
    normalizeFinancialHarm(st);
  }

  return {
    MODULES: MODULES,
    EVIDENCE_TIERS: EVIDENCE_TIERS,
    COOLDOWN_YEARS: COOLDOWN_YEARS,
    applyViceOption: applyViceOption,
    getViceOptionStatus: getViceOptionStatus,
    previewViceOption: previewFor,
    normalizeFinancialHarm: normalizeFinancialHarm,
    tickVice: tickVice,
    evidencePanel: evidencePanel,
    exportVice: exportVice,
    importVice: importVice
  };
});
