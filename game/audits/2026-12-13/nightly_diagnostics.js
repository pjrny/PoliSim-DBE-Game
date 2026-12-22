/* Audit-only diagnostics. Does not modify production files or expected constants. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const GAME = path.resolve(__dirname, '../..');
global.window = {};
[
  'data.js', 'acts_content.js', 'scenario_2016.js', 'realworld_events.js',
  'scenario_2030.js', 'devolution.js', 'fiscal_data.js', 'fiscal_engine.js',
  'det_rand.js', 'campaign_state.js', 'opposition.js', 'states.js',
  'electoral_college.js', 'candidates.js', 'supreme_court.js', 'ai_rival.js',
  'delayed_outcomes.js', 'attribution.js', 'media_control.js', 'vice_act.js',
  'compass_axes.js', 'sector_matrix.js', 'time_kernel.js', 'macro_v1.js',
  'big_cycle.js', 'engine.js', 'personas.js', 'world_powers.js'
].forEach(file => require(path.join(GAME, 'js', file)));
const E = require(path.join(GAME, 'js', 'engine.js'));
const MV1 = global.window.MACRO_V1;
const traces = JSON.parse(fs.readFileSync(path.join(GAME, 'reports', '2026-12-13', 'traces.json'), 'utf8'));
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const digest = g => sha256(JSON.stringify(g, (key, value) => key === '_calendar' ? undefined : value));
const round = (x, n = 12) => Number.isFinite(x) ? Number(x.toFixed(n)) : null;

function turnItems(g, turn) {
  return (g.log || []).filter(entry => entry && entry.turn === turn)
    .flatMap(entry => Array.isArray(entry.items) ? entry.items : []);
}

function runDebtScenario(scenarioId) {
  const g = E.createGame(scenarioId, 'govern', { cadence: 'quarterly' });
  const opening = { debtBn: g.debt_bn, debtGdp: g.debt_gdp, nominalGdpBn: g.gdp_nominal };
  const rows = [];
  const eventOutlays = [];
  const hazardRows = [];
  const warnings = [];
  let primaryDeficitFlowBn = 0;
  let interestFlowBn = 0;
  let totalDeficitFlowBn = 0;
  let maxStockFlowResidualBn = 0;
  for (let turn = 1; turn <= 60 && !g.over; turn++) {
    const beforeDebtBn = g.debt_bn;
    E.advanceTurn(g);
    const snap = g.snapshots[g.snapshots.length - 1];
    const dt = snap.dtYears;
    const primaryFlow = g.primary_deficit_bn * dt;
    const interestFlow = g.interest_bn * dt;
    const totalFlow = g.total_deficit_bn * dt;
    const stockChange = g.debt_bn - beforeDebtBn;
    const residual = stockChange - totalFlow;
    primaryDeficitFlowBn += primaryFlow;
    interestFlowBn += interestFlow;
    totalDeficitFlowBn += totalFlow;
    maxStockFlowResidualBn = Math.max(maxStockFlowResidualBn, Math.abs(residual));
    const items = turnItems(g, g.turn);
    for (const item of items) {
      const text = String(item);
      const match = text.match(/Crisis automatic stabilizers & rescue programs add ([0-9.-]+)% of GDP/);
      if (match) {
        const sharePct = Number(match[1]);
        eventOutlays.push({
          turn: g.turn, year: g.year, quarter: g.quarter,
          loggedSharePct: sharePct,
          approximateFlowBnFromRoundedLog: sharePct / 100 * g.gdp_nominal * dt,
          text
        });
      }
      if (/Debt financing conditions deteriorating/.test(text)) {
        warnings.push({ turn: g.turn, year: g.year, quarter: g.quarter, text });
      }
    }
    const hazard = MV1.debtCrisisHazard(g.debt_gdp, g.det && g.det.fincenter);
    hazardRows.push({ turn: g.turn, debtGdp: g.debt_gdp, fincenter: g.det.fincenter, hazard });
    rows.push({
      turn: g.turn, year: g.year, quarter: g.quarter, dtYears: dt,
      debtBn: g.debt_bn, debtGdp: g.debt_gdp, nominalGdpBn: g.gdp_nominal,
      primaryDeficitBnAnnual: g.primary_deficit_bn,
      interestBnAnnual: g.interest_bn,
      totalDeficitBnAnnual: g.total_deficit_bn,
      primaryFlowBn: primaryFlow, interestFlowBn: interestFlow,
      totalFlowBn: totalFlow, stockChangeBn: stockChange,
      stockFlowResidualBn: residual
    });
  }
  const stockDeltaBn = g.debt_bn - opening.debtBn;
  const eventFlowApproxBn = eventOutlays.reduce((sum, row) => sum + row.approximateFlowBnFromRoundedLog, 0);
  const firstWarning = hazardRows.find(row => row.hazard > 0.5);
  return {
    scenarioId,
    opening,
    closing: {
      turn: g.turn, debtBn: g.debt_bn, debtGdp: g.debt_gdp,
      nominalGdpBn: g.gdp_nominal,
      primaryDeficitBnAnnual: g.primary_deficit_bn,
      interestBnAnnual: g.interest_bn,
      totalDeficitBnAnnual: g.total_deficit_bn
    },
    decomposition: {
      primaryBalanceFlowBn: -primaryDeficitFlowBn,
      primaryDeficitFlowBn,
      interestFlowBn,
      totalDeficitFlowBn,
      debtStockDeltaBn: stockDeltaBn,
      stockFlowReconciliationResidualBn: stockDeltaBn - totalDeficitFlowBn,
      maxPerTurnStockFlowResidualBn: maxStockFlowResidualBn,
      primaryPlusInterestMinusTotalFlowBn: primaryDeficitFlowBn + interestFlowBn - totalDeficitFlowBn,
      nominalGdpDeltaBn: g.gdp_nominal - opening.nominalGdpBn,
      debtGdpDeltaPoints: g.debt_gdp - opening.debtGdp,
      loggedCrisisOutlayFlowApproxBn: eventFlowApproxBn,
      crisisOutlayMeasurementNote: 'Event amounts are derived from the engine log’s one-decimal share and unrounded post-turn nominal GDP; they are approximate flow components, not independent causal attribution.'
    },
    events: {
      crisisOutlays: eventOutlays,
      eventLog: (g.eventLog || []).map(event => ({
        turn: event.turn, id: event.id, optionId: event.optionId || null
      })),
      debtWarnings: warnings
    },
    hazard: {
      maximum: Math.max(...hazardRows.map(row => row.hazard)),
      firstAboveWarningThreshold: firstWarning || null,
      warningCount: warnings.length,
      sourceConsequenceAudit: 'engine.js computes the hazard and emits a one-time warning above 0.5; no event draw or other direct hazard consequence is referenced elsewhere in the JavaScript source. Interest and growth feedback are separate mechanisms.'
    },
    rows
  };
}

function applyMove(g, entry) {
  const d = entry.detail || {};
  let result = null;
  switch (entry.move) {
    case 'pass': return { ok: true };
    case 'event':
      if (d.option === 'no_comment') return { ok: true };
      result = E.respondToEvent(g, d.event, d.option); break;
    case 'act': case 'slider': result = E.applyPolicy(g, d.id, d.to); break;
    case 'budget': result = E.applyBudget(g, d.cat, d.to); break;
    case 'misinfo': result = E.runMisinfo(g, d.target); break;
    case 'lobby_accept': result = E.acceptLobby(g, d.offer); break;
    case 'lobby_decline': result = E.declineLobby(g, d.offer); break;
    default: return { ok: false, msg: 'Unknown move ' + entry.move };
  }
  return result && typeof result.ok === 'boolean' ? result : { ok: false, msg: 'No result returned' };
}

function snapshotRow(g) {
  return {
    turn: g.turn, year: g.year, quarter: g.quarter,
    S: E.computePower(g).S, debtGdp: g.debt_gdp,
    debtBn: g.debt_bn, nominalGdpBn: g.gdp_nominal,
    primaryDeficitBnAnnual: g.primary_deficit_bn,
    interestBnAnnual: g.interest_bn,
    revenueBn: g.revenue_bn, outlaysBn: g.outlays_bn,
    sentiment: g.sentiment, legitimacy: g.legitimacy,
    homelessness: g.homelessness, overdoses: g.overdoses,
    medIncome: g.med_income
  };
}

function runRuleBPair() {
  const run = traces.runs.find(row => row.scenarioId === 'realign2016' && row.personaId === 'nationalist' && row.seed === 's2');
  if (!run) throw new Error('RULE B run key not found');
  const targetIndex = run.trace.findIndex(entry => entry.turn === 15 && entry.move === 'act' && entry.detail && entry.detail.id === 'ubi' && entry.detail.to === 'dividend');
  if (targetIndex < 0) throw new Error('Freedom Dividend target decision not found at turn 15');

  function prefix() {
    const g = E.createGame('realign2016', 'govern', { cadence: 'quarterly' });
    const failures = [];
    const nonTargetApplied = [];
    const sTrack = [E.computePower(g).S];
    const snapshots = [snapshotRow(g)];
    for (let i = 0; i < targetIndex; i++) {
      const entry = run.trace[i];
      while (!g.over && g.turn < entry.turn) {
        E.advanceTurn(g);
        sTrack.push(E.computePower(g).S);
        snapshots.push(snapshotRow(g));
      }
      const result = applyMove(g, entry);
      nonTargetApplied.push(entry);
      if (!result.ok) failures.push({ index: i, turn: entry.turn, move: entry.move, detail: entry.detail, message: result.msg });
    }
    return { g, failures, nonTargetApplied, sTrack, snapshots };
  }

  function continueBranch(label, prefixState, treatment) {
    const g = prefixState.g;
    const failures = prefixState.failures.slice();
    const sTrack = prefixState.sTrack.slice();
    const snapshots = prefixState.snapshots.slice();
    const nonTargetApplied = prefixState.nonTargetApplied.slice();
    let targetResult = null;
    for (let i = targetIndex; i < run.trace.length; i++) {
      const entry = run.trace[i];
      while (!g.over && g.turn < entry.turn && g.turn < 60) {
        E.advanceTurn(g);
        sTrack.push(E.computePower(g).S);
        snapshots.push(snapshotRow(g));
      }
      if (entry.turn > 60 || g.over) break;
      if (i === targetIndex) {
        if (treatment) {
          targetResult = applyMove(g, entry);
          if (!targetResult.ok) failures.push({ index: i, turn: entry.turn, move: entry.move, message: targetResult.msg });
        } else {
          targetResult = { ok: true, skipped: true };
        }
      } else {
        const result = applyMove(g, entry);
        nonTargetApplied.push(entry);
        if (!result.ok) failures.push({ index: i, turn: entry.turn, move: entry.move, detail: entry.detail, message: result.msg });
      }
    }
    while (!g.over && g.turn < 60) {
      E.advanceTurn(g);
      sTrack.push(E.computePower(g).S);
      snapshots.push(snapshotRow(g));
    }
    return { label, g, failures, sTrack, snapshots, nonTargetApplied, targetResult };
  }

  const controlPrefix = prefix();
  const treatmentPrefix = prefix();
  const controlPreDigest = digest(controlPrefix.g);
  const treatmentPreDigest = digest(treatmentPrefix.g);
  const control = continueBranch('recorded decisions without Freedom Dividend', controlPrefix, false);
  const treatment = continueBranch('recorded decisions with Freedom Dividend', treatmentPrefix, true);
  // The full branches above establish trajectories. Immediate post-decision divergence
  // is computed with fresh prefixes so no continuation can obscure the first turn.
  function immediatePair() {
    const c = prefix();
    const t = prefix();
    applyMove(t.g, run.trace[targetIndex]);
    return { controlDigest: digest(c.g), treatmentDigest: digest(t.g), turn: c.g.turn };
  }
  const immediate = immediatePair();

  const expectedNonTarget = run.trace.filter((entry, index) => index !== targetIndex);
  const expectedNonTargetHash = sha256(JSON.stringify(expectedNonTarget));
  const sDifferences = treatment.sTrack.map((value, turn) => ({
    turn, control: control.sTrack[turn], treatment: value,
    treatmentMinusControl: value - control.sTrack[turn],
    original: run.strack[turn],
    treatmentMinusOriginal: value - run.strack[turn]
  }));
  const firstSDifference = sDifferences.find(row => Math.abs(row.treatmentMinusControl) > 1e-12) || null;
  const endpointFields = [
    'debt_gdp', 'debt_bn', 'gdp_nominal', 'revenue_bn', 'outlays_bn',
    'sentiment', 'legitimacy', 'homelessness', 'overdoses', 'med_income'
  ];
  const endpointDeltas = {};
  for (const field of endpointFields) {
    endpointDeltas[field] = treatment.g[field] - control.g[field];
  }
  endpointDeltas.S = E.computePower(treatment.g).S - E.computePower(control.g).S;

  return {
    runKey: 'realign2016/nationalist/s2',
    target: { traceIndex: targetIndex, decision: run.trace[targetIndex], horizonStartTurn: 15, horizonEndTurn: 23 },
    sourceTraceSha256: sha256(JSON.stringify(run.trace)),
    sourceTraceFnv1a: require(path.join(GAME, 'js', 'personas.js')).hashTrace(run.trace),
    window: {
      allDecisions: run.trace.filter(entry => entry.turn >= 15 && entry.turn <= 23),
      actsAndSliders: run.trace.filter(entry => entry.turn >= 15 && entry.turn <= 23 && (entry.move === 'act' || entry.move === 'slider')),
      budgets: run.trace.filter(entry => entry.turn >= 15 && entry.turn <= 23 && entry.move === 'budget'),
      publicStatementsAndEvents: run.trace.filter(entry => entry.turn >= 15 && entry.turn <= 23 && entry.move === 'event'),
      otherMoves: run.trace.filter(entry => entry.turn >= 15 && entry.turn <= 23 && !['act', 'slider', 'budget', 'event'].includes(entry.move))
    },
    isolation: {
      controlPreDigest, treatmentPreDigest,
      preDecisionDigestsMatch: controlPreDigest === treatmentPreDigest,
      immediatePostDecisionTurn: immediate.turn,
      immediatePostDecisionDigestsDiffer: immediate.controlDigest !== immediate.treatmentDigest,
      firstSDifference,
      allOtherDecisionsFrozenByConstruction: true,
      expectedNonTargetDecisionSha256: expectedNonTargetHash,
      controlNonTargetDecisionSha256: sha256(JSON.stringify(control.nonTargetApplied)),
      treatmentNonTargetDecisionSha256: sha256(JSON.stringify(treatment.nonTargetApplied)),
      nonTargetSequencesMatch: sha256(JSON.stringify(control.nonTargetApplied)) === expectedNonTargetHash && sha256(JSON.stringify(treatment.nonTargetApplied)) === expectedNonTargetHash,
      controlFailures: control.failures,
      treatmentFailures: treatment.failures
    },
    observedOriginal: {
      sAtTurn15: run.strack[15], sAtTurn23: run.strack[23],
      sChange15To23: run.strack[23] - run.strack[15],
      sAtTurn60: run.strack[60]
    },
    pairedResult: {
      controlSTurn15: control.sTrack[15], controlSTurn23: control.sTrack[23],
      treatmentSTurn15: treatment.sTrack[15], treatmentSTurn23: treatment.sTrack[23],
      controlSChange15To23: control.sTrack[23] - control.sTrack[15],
      treatmentSChange15To23: treatment.sTrack[23] - treatment.sTrack[15],
      treatmentMinusControlSTurn23: treatment.sTrack[23] - control.sTrack[23],
      treatmentMinusControlSChange15To23: (treatment.sTrack[23] - treatment.sTrack[15]) - (control.sTrack[23] - control.sTrack[15]),
      endpointDeltas,
      maximumAbsTreatmentMinusOriginalS: Math.max(...sDifferences.map(row => Math.abs(row.treatmentMinusOriginal))),
      treatmentMatchesOriginalSExactly: sDifferences.every(row => row.treatmentMinusOriginal === 0)
    },
    limitation: 'This is a within-engine paired diagnostic with all non-target recorded decisions frozen and post-decision feedback allowed. It is not real-world causal identification and does not validate the authored policy coefficients.',
    sDifferences,
    trajectories: { control: control.snapshots, treatment: treatment.snapshots }
  };
}

const ubi = global.window.POLICY_DEFS.find(policy => policy.id === 'ubi');
const dividend = ubi.options.find(option => option.id === 'dividend');
const detail = global.window.ACT_CONTENT.policies.ubi.options.dividend;
const budgetGame = E.createGame('gfc2008', 'govern', { cadence: 'quarterly' });
const zero = { outlay: 0, revAdd: 0, tariff: 0, vat: 0 };
const budgetBefore = E.computeBudget(budgetGame, zero, 0);
const budgetAfter = E.computeBudget(budgetGame, dividend.fx, 0);
const vatText = detail.does + '\n' + detail.doesnt;
const freedomDividendContract = {
  policyDescription: ubi.desc,
  policyCost: ubi.cost,
  detailedText: detail,
  effects: dividend.fx,
  computedBudget: {
    openingNominalGdpBn: budgetGame.gdp_nominal,
    outlayDeltaBn: budgetAfter.outlays_bn - budgetBefore.outlays_bn,
    expectedOutlayDeltaBn: 0.029 * budgetGame.gdp_nominal,
    revenueDeltaBn: budgetAfter.revenue_bn - budgetBefore.revenue_bn,
    taxSliderBefore: budgetGame.pol.tax.value,
    taxSliderAfter: budgetGame.pol.tax.value
  },
  detailedTextClaimsVatFunding: /funded by the VAT|financing through the VAT/.test(vatText),
  contradiction: /funded by the VAT|financing through the VAT/.test(vatText) && dividend.fx.revAdd === 0,
  minimalReproduction: 'Load js/data.js, js/acts_content.js and the normal engine stack; compare ACT_CONTENT.policies.ubi.options.dividend with POLICY_DEFS ubi.dividend.fx and computeBudget before/after.'
};

const output = {
  schemaVersion: '1.0.0',
  generatedAt: new Date().toISOString(),
  runDate: '2026-12-13',
  sourceHashes: {
    'game/js/engine.js': sha256(fs.readFileSync(path.join(GAME, 'js', 'engine.js'))),
    'game/js/data.js': sha256(fs.readFileSync(path.join(GAME, 'js', 'data.js'))),
    'game/js/acts_content.js': sha256(fs.readFileSync(path.join(GAME, 'js', 'acts_content.js'))),
    'game/run_nightly.js': sha256(fs.readFileSync(path.join(GAME, 'run_nightly.js')))
  },
  freedomDividendContract,
  noOpDebt: ['gfc2008', 'realign2016', 'dbe2030'].map(runDebtScenario)
};
fs.writeFileSync(path.join(__dirname, 'nightly-diagnostics.json'), JSON.stringify(output, null, 2) + '\n');
const ruleB = runRuleBPair();
fs.writeFileSync(path.join(__dirname, 'rule-b-counterfactual.json'), JSON.stringify(ruleB, null, 2) + '\n');
console.log(JSON.stringify({
  freedomDividendContract: {
    detailedTextClaimsVatFunding: freedomDividendContract.detailedTextClaimsVatFunding,
    revAdd: dividend.fx.revAdd,
    outlay: dividend.fx.outlay,
    revenueDeltaBn: freedomDividendContract.computedBudget.revenueDeltaBn,
    outlayDeltaBn: freedomDividendContract.computedBudget.outlayDeltaBn,
    contradiction: freedomDividendContract.contradiction
  },
  noOpDebt: output.noOpDebt.map(row => ({ scenarioId: row.scenarioId, decomposition: row.decomposition, hazard: row.hazard, crisisEventCount: row.events.crisisOutlays.length })),
  ruleB: {
    runKey: ruleB.runKey,
    isolation: ruleB.isolation,
    observedOriginal: ruleB.observedOriginal,
    pairedResult: ruleB.pairedResult
  }
}, null, 2));
