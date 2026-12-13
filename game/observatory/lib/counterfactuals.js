/* counterfactuals.js — Accuracy-Laboratory: isolated one-decision counterfactuals
   Node 20, zero dependencies, CommonJS.

   Design:
   - Fresh control + fresh treatment per branch.
   - Exactly one applyPolicy difference; identical pre-decision full-state SHA-256 digests.
   - No replay-only epidemic/exogenous drivers (no overdose driver attached).
   - Same seed/calendar/cadence, deterministic no-op continuation.
   - Full trajectories and endpoint deltas.

   Window: 2008 Q1 through 2012 Q4 (20 turns), decision at turn 8 (2010 Q1).
   This is documented in the output meta.windowNote.
*/
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

function loadModules(gameRoot) {
  gameRoot = path.resolve(gameRoot || path.join(__dirname, '..', '..'));
  global.window = {};
  // Clear Node require cache so modules re-execute and populate fresh global.window
  var moduleIds = [
    'data.js','acts_content.js','scenario_2016.js','scenario_2030.js',
    'devolution.js','fiscal_data.js','fiscal_engine.js','det_rand.js',
    'campaign_state.js','opposition.js','states.js','electoral_college.js',
    'candidates.js','supreme_court.js','ai_rival.js','delayed_outcomes.js',
    'attribution.js','media_control.js','vice_act.js','compass_axes.js',
    'sector_matrix.js','time_kernel.js','macro_v1.js','big_cycle.js',
    'engine.js','compass_data.js','compass.js'
  ];
  for (var mi = 0; mi < moduleIds.length; mi++) {
    var fullPath = require.resolve(path.resolve(gameRoot, 'js', moduleIds[mi]));
    delete require.cache[fullPath];
  }
  for (var ri = 0; ri < moduleIds.length; ri++) {
    require(path.join(gameRoot, 'js', moduleIds[ri]));
  }
  var ENGINE = require(path.join(gameRoot, 'js', 'engine.js'));

  // Stub AI to keep deterministic and free of rival moves
  if (global.window.OPPOSITION) {
    global.window.OPPOSITION.tickAIAdministration = function() {};
  }
  if (global.window.AI_RIVAL) {
    global.window.AI_RIVAL.takeRivalTurn = function() {};
  }

  return { ENGINE: ENGINE, POLICY_DEFS: global.window.POLICY_DEFS };
}

function stateDigest(g) {
  var serialized = JSON.stringify(g, function(key, value) {
    return key === '_calendar' ? undefined : value;
  });
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

function quartersHash(quarters) {
  return crypto.createHash('sha256').update(JSON.stringify(quarters)).digest('hex');
}

function runControl(label, opts) {
  opts = opts || {};
  var ENGINE = opts.ENGINE;
  var maxTurns = opts.maxTurns || 20;
  var scenarioId = opts.scenarioId || 'gfc2008';
  var decisionTurn = opts.decisionTurn || 8;
  var g = ENGINE.createGame(scenarioId, 'govern', { cadence: 'quarterly' });

  // NO replay-only drivers attached (firewall from replay-only epidemic/exogenous drivers)
  if (g._odEpidemicDriver) {
    throw new Error('Counterfactual run must not carry replay-only epidemic driver');
  }

  var quarters = [];
  var preDigest = null;
  var preDigestTurn = decisionTurn - 1; // digest captured AFTER advanceTurn at this turn

  for (var t = 1; t <= maxTurns && !g.over; t++) {
    ENGINE.advanceTurn(g);
    if (t === preDigestTurn) {
      preDigest = stateDigest(g);
    }
    quarters.push(snapshotQuarter(g, t));
  }

  return {
    label: label,
    quarters: quarters,
    final: g,
    preDigest: preDigest,
    preDigestTurn: preDigestTurn,
    decisionTurn: decisionTurn
  };
}

function runTreatment(label, opts) {
  opts = opts || {};
  var ENGINE = opts.ENGINE;
  var policyId = opts.policyId;
  var policyValue = opts.policyValue;
  var maxTurns = opts.maxTurns || 20;
  var scenarioId = opts.scenarioId || 'gfc2008';
  var decisionTurn = opts.decisionTurn || 8;

  var g = ENGINE.createGame(scenarioId, 'govern', { cadence: 'quarterly' });

  // NO replay-only drivers
  if (g._odEpidemicDriver) {
    throw new Error('Counterfactual run must not carry replay-only epidemic driver');
  }

  var quarters = [];
  var preDigest = null;
  var decisionApplied = false;
  var decisionLog = null;
  var preDigestTurn = decisionTurn - 1;

  for (var t = 1; t <= maxTurns && !g.over; t++) {
    ENGINE.advanceTurn(g);

    if (t === preDigestTurn) {
      preDigest = stateDigest(g);
    }

    if (t === decisionTurn) {
      var beforePc = g.pc;
      var beforeVal = g.pol[policyId] ? g.pol[policyId].value : null;
      // Bypass opposition gate for deterministic counterfactual application
      var savedAiAdmin = g._aiAdminAction;
      g._aiAdminAction = true;
      var res = ENGINE.applyPolicy(g, policyId, policyValue);
      g._aiAdminAction = savedAiAdmin;
      decisionApplied = res.ok;
      decisionLog = {
        turn: t,
        year: g.year,
        quarter: g.quarter,
        policy: policyId,
        value: policyValue,
        executed: res.ok,
        msg: res.msg,
        beforePc: beforePc,
        afterPc: g.pc,
        beforeVal: beforeVal,
        afterVal: g.pol[policyId] ? g.pol[policyId].value : null
      };
    }

    quarters.push(snapshotQuarter(g, t));
  }

  return {
    label: label,
    quarters: quarters,
    final: g,
    preDigest: preDigest,
    preDigestTurn: preDigestTurn,
    decisionTurn: decisionTurn,
    decision: decisionLog,
    decisionApplied: decisionApplied
  };
}

function snapshotQuarter(g, t) {
  return {
    turn: t,
    year: g.year,
    quarter: g.quarter,
    gdp_level: g.gdp_level,
    gdp_nominal: g.gdp_nominal,
    unemployment: g.unemployment,
    debt_gdp: g.debt_gdp,
    inflation: g.inflation,
    med_income: g.med_income,
    revenue_bn: g.revenue_bn,
    outlays_bn: g.outlays_bn,
    deficit_bn: g.deficit_bn,
    homelessness: g.homelessness,
    overdoses: g.overdoses,
    incarcerated: g.incarcerated,
    det: g.det ? Object.assign({}, g.det) : null,
    approval: g.approval ? Object.assign({}, g.approval) : null,
    pc: g.pc,
    stateDigest: stateDigest(g)
  };
}

function computeEndpointDeltas(control, treatment) {
  var c = control.final;
  var tr = treatment.final;
  var keys = [
    'gdp_level','gdp_nominal','unemployment','debt_gdp','inflation',
    'med_income','revenue_bn','outlays_bn','deficit_bn',
    'homelessness','overdoses','incarcerated'
  ];
  var deltas = {};
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    deltas[k] = {
      control: c[k],
      treatment: tr[k],
      delta: tr[k] - c[k]
    };
  }

  // Debt-identity check: debt_gdp should equal debt_bn / gdp_nominal * 100 (nightly Rule F tolerance 0.5pp)
  var TOLERANCE = 0.5;
  var controlComputedDebtGdp = (c.debt_bn / c.gdp_nominal) * 100;
  var treatmentComputedDebtGdp = (tr.debt_bn / tr.gdp_nominal) * 100;
  var controlDiscrepancy = Math.abs(c.debt_gdp - controlComputedDebtGdp);
  var treatmentDiscrepancy = Math.abs(tr.debt_gdp - treatmentComputedDebtGdp);

  deltas._debtIdentity = {
    controlDebtBn: c.debt_bn,
    treatmentDebtBn: tr.debt_bn,
    controlDebtGdp: c.debt_gdp,
    treatmentDebtGdp: tr.debt_gdp,
    controlComputedDebtGdp: controlComputedDebtGdp,
    treatmentComputedDebtGdp: treatmentComputedDebtGdp,
    controlDiscrepancy: controlDiscrepancy,
    treatmentDiscrepancy: treatmentDiscrepancy,
    tolerance: TOLERANCE,
    controlPass: controlDiscrepancy <= TOLERANCE,
    treatmentPass: treatmentDiscrepancy <= TOLERANCE,
    bothPass: controlDiscrepancy <= TOLERANCE && treatmentDiscrepancy <= TOLERANCE,
    note: 'Debt identity: debt_gdp should equal debt_bn / gdp_nominal * 100 within ' + TOLERANCE + ' percentage points (nightly Rule F).'
  };
  return deltas;
}

function runCounterfactuals(opts) {
  opts = opts || {};
  var gameRoot = path.resolve(opts.gameRoot || path.resolve(__dirname, '../..'));
  var mods = loadModules(gameRoot);
  var ENGINE = mods.ENGINE;
  var POLICY_DEFS = mods.POLICY_DEFS;

  var maxTurns = opts.maxTurns || 20;
  var decisionTurn = opts.decisionTurn || 8;
  var scenarioId = opts.scenarioId || 'gfc2008';

  // Window documentation
  var windowNote = 'Counterfactual window: ' + scenarioId +
    ' quarterly from turn 1 through ' + maxTurns +
    ' (decision applied at turn ' + decisionTurn + ').' +
    ' Pre-decision quarters up to turn ' + (decisionTurn - 1) +
    ' are used for digest isolation.';

  var control = runControl('control', {
    ENGINE: ENGINE, maxTurns: maxTurns, scenarioId: scenarioId, decisionTurn: decisionTurn
  });

  var rawBranches = [];

  // Slider: one bounded +step decision (infra: 0 -> 0.25)
  var sliderDef = POLICY_DEFS.filter(function(p) { return p.id === 'infra'; })[0];
  if (sliderDef && sliderDef.kind === 'slider') {
    var stepVal = sliderDef.step;
    var boundedVal = Math.min(sliderDef.max, Math.max(sliderDef.min, stepVal));
    var sliderBranch = runTreatment('infra_step_' + boundedVal, {
      ENGINE: ENGINE, policyId: 'infra', policyValue: boundedVal,
      maxTurns: maxTurns, scenarioId: scenarioId, decisionTurn: decisionTurn
    });
    rawBranches.push({ type: 'slider', policyId: 'infra', value: boundedVal, result: sliderBranch });
  }

  // Select: every non-default option across all select policies
  for (var pi = 0; pi < POLICY_DEFS.length; pi++) {
    var p = POLICY_DEFS[pi];
    if (p.kind !== 'select' || !p.options) continue;
    for (var oi = 0; oi < p.options.length; oi++) {
      var opt = p.options[oi];
      if (opt.id === p.def) continue; // skip default
      var branchLabel = p.id + '_' + opt.id;
      var branch = runTreatment(branchLabel, {
        ENGINE: ENGINE, policyId: p.id, policyValue: opt.id,
        maxTurns: maxTurns, scenarioId: scenarioId, decisionTurn: decisionTurn
      });
      rawBranches.push({ type: 'select', policyId: p.id, optionId: opt.id, result: branch });
    }
  }

  // Build trajectories object
  var trajectories = {
    control: { quarters: control.quarters },
    branches: {}
  };

  // Build canonical branches array with isolation, deterministic hash, endpoint deltas
  var branches = [];
  for (var bi = 0; bi < rawBranches.length; bi++) {
    var rb = rawBranches[bi];
    var res = rb.result;
    var d = res.decision;

    // Isolation check
    var preDigestMatch = res.preDigest === control.preDigest;
    var firstDigestDiffTurn = null;
    for (var qi = 0; qi < control.quarters.length && qi < res.quarters.length; qi++) {
      if (control.quarters[qi].stateDigest !== res.quarters[qi].stateDigest) {
        firstDigestDiffTurn = control.quarters[qi].turn;
        break;
      }
    }

    // Endpoint deltas
    var epDeltas = computeEndpointDeltas(control, res);

    // Deterministic hash of branch quarters
    var detHash = quartersHash(res.quarters);

    // Store trajectory
    trajectories.branches[res.label] = { quarters: res.quarters };

    branches.push({
      id: res.label,
      policyId: rb.policyId,
      label: res.label,
      type: rb.type,
      decisionTurn: d ? d.turn : null,
      decisionDate: d ? { year: d.year, quarter: d.quarter } : null,
      from: d ? d.beforeVal : null,
      to: d ? d.afterVal : null,
      decision: {
        executed: d ? d.executed : false,
        msg: d ? d.msg : null,
        beforePc: d ? d.beforePc : null,
        afterPc: d ? d.afterPc : null
      },
      isolation: {
        preDigestMatch: preDigestMatch,
        controlPreDigest: control.preDigest,
        treatmentPreDigest: res.preDigest,
        firstDigestDiffTurn: firstDigestDiffTurn
      },
      deterministicHash: detHash,
      endpointDeltas: epDeltas,
      finalSnapshot: {
        gdp_level: res.final.gdp_level,
        gdp_nominal: res.final.gdp_nominal,
        unemployment: res.final.unemployment,
        debt_gdp: res.final.debt_gdp,
        inflation: res.final.inflation,
        med_income: res.final.med_income,
        revenue_bn: res.final.revenue_bn,
        outlays_bn: res.final.outlays_bn,
        deficit_bn: res.final.deficit_bn,
        homelessness: res.final.homelessness,
        overdoses: res.final.overdoses,
        incarcerated: res.final.incarcerated,
        debt_bn: res.final.debt_bn
      }
    });
  }

  // Canonical top-level isolation audit derived from branches
  var isolationAudit = branches.map(function(b) {
    return {
      branch: b.label,
      preDigestMatch: b.isolation.preDigestMatch,
      controlPreDigest: b.isolation.controlPreDigest,
      treatmentPreDigest: b.isolation.treatmentPreDigest,
      firstDigestDiffTurn: b.isolation.firstDigestDiffTurn
    };
  });

  return {
    meta: {
      timestamp: new Date().toISOString(),
      gameRoot: path.resolve(gameRoot),
      scenarioId: scenarioId,
      cadence: 'quarterly',
      maxTurns: maxTurns,
      decisionTurn: decisionTurn,
      windowNote: windowNote,
      branchCount: branches.length,
      driverNote: 'No replay-only epidemic/exogenous drivers attached. Firewall from replay-only drivers is explicit.',
      determinismNote: 'Fresh control and fresh treatment per branch; identical pre-decision state digests; exactly one applyPolicy difference; deterministic no-op continuation.'
    },
    control: {
      label: control.label,
      preDigest: control.preDigest,
      preDigestTurn: control.preDigestTurn,
      decisionTurn: control.decisionTurn,
      finalSnapshot: {
        gdp_level: control.final.gdp_level,
        gdp_nominal: control.final.gdp_nominal,
        unemployment: control.final.unemployment,
        debt_gdp: control.final.debt_gdp,
        inflation: control.final.inflation,
        med_income: control.final.med_income,
        revenue_bn: control.final.revenue_bn,
        outlays_bn: control.final.outlays_bn,
        deficit_bn: control.final.deficit_bn,
        homelessness: control.final.homelessness,
        overdoses: control.final.overdoses,
        incarcerated: control.final.incarcerated,
        debt_bn: control.final.debt_bn
      }
    },
    branches: branches,
    isolationAudit: isolationAudit,
    trajectories: trajectories
  };
}

module.exports = {
  runCounterfactuals: runCounterfactuals,
  stateDigest: stateDigest,
  quartersHash: quartersHash,
  loadModules: loadModules,
  runControl: runControl,
  runTreatment: runTreatment,
  computeEndpointDeltas: computeEndpointDeltas
};
