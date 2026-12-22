/* promotion_gates.js — Accuracy-Laboratory: candidate promotion evaluation
   Node 20, zero dependencies, CommonJS.

   Rules:
   - Endpoint-only improvement MUST be rejected.
   - Non-comparable determinant references cannot promote.
   - Multi-era improvement required on ALL comparable required metrics/eras.
   - Null or incomplete accuracySummary must NOT be promotable.
   - Reproducibility metadata (engine/data SHA-256) required.
   - No automatic production edits.
*/
'use strict';

// Pin source identity for reproducibility; these hashes do not imply empirical validation.
var VALIDATED_ENGINE_HASH = 'ff4605c1c8eafc7bb058c5724409fc7a7a66ba555438d18369cfc5218b3decfb';
var VALIDATED_DATA_HASH = 'a49404b1cfd491db52229a412a409e552e1b2607594ff1bf6769ff8a3130fb6b';
var REQUIRED_ERAS = ['2008-2016', '2017-2024'];

/**
 * Evaluate a candidate against baseline accuracy and counterfactual evidence.
 *
 * @param {Object} candidate
 * @param {Object} baseline
 * @param {Object} accuracySummary — output from error_scorer.normalizeReplay()
 * @param {Object} counterfactualSummary — output from counterfactuals.runCounterfactuals()
 * @returns {Object} verdict
 */
function evaluateCandidate(candidate, baseline, accuracySummary, counterfactualSummary) {
  candidate = candidate || {};
  baseline = baseline || {};
  accuracySummary = accuracySummary || {};
  counterfactualSummary = counterfactualSummary || {};

  var verdicts = {};
  var reasons = [];

  // 0) Accuracy summary must be present and valid
  verdicts.accuracySummaryPresent = !!(accuracySummary && accuracySummary.meta && accuracySummary.perEra);
  if (!verdicts.accuracySummaryPresent) {
    reasons.push('Accuracy summary is null or incomplete; cannot evaluate without per-era scores.');
  }

  // 0b) Harness assertions must have passed
  var ha = accuracySummary.harnessAssertions;
  verdicts.harnessAssertionsPassed = !!(ha && ha.passed === true);
  if (!verdicts.harnessAssertionsPassed) {
    reasons.push('Harness assertions not passed (or missing).');
  }

  // 0c) Required scores must be genuinely comparable and complete in both eras.
  // Finite MAE alone is insufficient: RMSE and positive N are required, and an
  // authored/non-comparable diagnostic cannot be relabeled as promotion evidence.
  var comparableRequired = candidate.comparableRequired || [];
  verdicts.allComparableScoresFinite = true;
  if (comparableRequired.length && accuracySummary && accuracySummary.perEra) {
    for (var cri = 0; cri < comparableRequired.length; cri++) {
      var reqKey = comparableRequired[cri];
      for (var eri = 0; eri < REQUIRED_ERAS.length; eri++) {
        var era = REQUIRED_ERAS[eri];
        var score = null;
        var namespaces = ['fred', 'social', 'determinants'];
        for (var nsi = 0; nsi < namespaces.length; nsi++) {
          var ns = namespaces[nsi];
          if (accuracySummary.perEra.control &&
              accuracySummary.perEra.control[ns] &&
              accuracySummary.perEra.control[ns][era] &&
              accuracySummary.perEra.control[ns][era][reqKey]) {
            score = accuracySummary.perEra.control[ns][era][reqKey];
            break;
          }
        }
        if (!score || score.comparable !== true ||
            !Number.isFinite(score.mae) || !Number.isFinite(score.rmse) ||
            !Number.isFinite(score.n) || score.n <= 0) {
          verdicts.allComparableScoresFinite = false;
          reasons.push('Comparable required metric ' + reqKey + ' in era ' + era + ' is missing, non-comparable, or lacks finite MAE/RMSE with N>0.');
          break;
        }
      }
      if (!verdicts.allComparableScoresFinite) break;
    }
  }

  // 0d) Reproducibility metadata
  var repro = candidate.reproducibility || {};
  verdicts.reproducibility = !!(
    repro.command &&
    repro.engineHash === VALIDATED_ENGINE_HASH &&
    repro.dataHash === VALIDATED_DATA_HASH
  );
  if (!verdicts.reproducibility) {
    reasons.push('Reproducibility metadata incomplete: requires command, engineHash (' + VALIDATED_ENGINE_HASH.substring(0, 16) + '...), and dataHash (' + VALIDATED_DATA_HASH.substring(0, 16) + '...).');
  }

  // 1) Provenance
  var prov = candidate.provenance || {};
  verdicts.provenance = !!(prov.source && prov.date);
  if (!verdicts.provenance) {
    reasons.push('Provenance incomplete: missing source or date.');
  }

  // 2) Methodological relevance
  var meth = candidate.methodologicalRelevance || {};
  verdicts.methodologicalRelevance = !!(
    meth.scenarioMatch &&
    meth.cadenceMatch &&
    meth.decisionWindowDocumented
  );
  if (!verdicts.methodologicalRelevance) {
    reasons.push('Methodological relevance insufficient: scenario, cadence, or decision window not documented.');
  }

  // 3) Exact metric mapping
  var mapping = candidate.metricMapping || {};
  verdicts.exactMetricMapping = !!(
    mapping.fred && Array.isArray(mapping.fred) &&
    mapping.social && Array.isArray(mapping.social)
  );
  if (!verdicts.exactMetricMapping) {
    reasons.push('Exact metric mapping missing: must declare fred and social metric arrays.');
  }

  // 4) Multi-era improvement on all comparable required metrics/eras
  var eraImprovements = candidate.eraImprovements || {};
  verdicts.multiEraImprovement = true;

  if (!comparableRequired.length) {
    verdicts.multiEraImprovement = false;
    reasons.push('No comparable required metrics declared.');
  } else {
    for (var ci = 0; ci < comparableRequired.length; ci++) {
      var reqKey2 = comparableRequired[ci];
      var improvedAllEras = true;
      for (var ei = 0; ei < REQUIRED_ERAS.length; ei++) {
        var era2 = REQUIRED_ERAS[ei];
        var candEra = eraImprovements[era2];
        if (!candEra || candEra[reqKey2] === undefined) {
          improvedAllEras = false;
          reasons.push('Missing era improvement data for ' + reqKey2 + ' in ' + era2 + '.');
          break;
        }
        var val = candEra[reqKey2];
        // Improvement means lower MAE (or explicit override with justification)
        if (typeof val === 'number') {
          if (val >= 0) {
            improvedAllEras = false;
            reasons.push('Metric ' + reqKey2 + ' in ' + era2 + ' did not improve (MAE delta ' + val + ' >= 0).');
            break;
          }
        } else if (typeof val === 'object' && val !== null) {
          if (val.maeDelta === undefined || val.maeDelta >= 0) {
            improvedAllEras = false;
            reasons.push('Metric ' + reqKey2 + ' in ' + era2 + ' did not improve (MAE delta ' + (val.maeDelta || 'missing') + ' >= 0).');
            break;
          }
        }
      }
      if (!improvedAllEras) {
        verdicts.multiEraImprovement = false;
      }
    }
  }

  // 5) Debt identity check
  var debtCheck = candidate.debtIdentityCheck;
  verdicts.debtIdentity = debtCheck === true;
  if (!verdicts.debtIdentity) {
    reasons.push('Debt identity check not passed.');
  }

  // 6) Cadence invariance
  var cadenceCheck = candidate.cadenceInvarianceCheck;
  verdicts.cadenceInvariance = cadenceCheck === true;
  if (!verdicts.cadenceInvariance) {
    reasons.push('Cadence invariance check not passed.');
  }

  // 7) Policy behavior requires actual executed decisions, not merely branch rows.
  var cf = counterfactualSummary;
  var hasBranches = !!(cf && cf.branches && cf.branches.length > 0);
  var expectedDecisionTurn = cf && cf.meta && Number.isFinite(cf.meta.decisionTurn) ? cf.meta.decisionTurn : null;
  var allDecisionsExecuted = hasBranches;
  if (hasBranches) {
    for (var bi = 0; bi < cf.branches.length; bi++) {
      var behaviorBranch = cf.branches[bi];
      var behaviorTurn = Number.isFinite(behaviorBranch.decisionTurn) ? behaviorBranch.decisionTurn : expectedDecisionTurn;
      if (!behaviorBranch.decision || behaviorBranch.decision.executed !== true || !Number.isFinite(behaviorTurn)) {
        allDecisionsExecuted = false;
        reasons.push('Policy behavior unverified: branch ' + (behaviorBranch.label || behaviorBranch.id || bi) + ' lacks an executed, turn-anchored decision.');
        break;
      }
    }
  }
  verdicts.policyBehavior = allDecisionsExecuted;
  if (!verdicts.policyBehavior && !hasBranches) {
    reasons.push('Policy behavior unverified: no counterfactual branches available.');
  }

  // 8) Counterfactual sanity: equal pre-decision state, the documented digest
  // turn, and observed divergence no earlier than the one treatment decision.
  var allIsolated = hasBranches;
  if (hasBranches) {
    if (!cf.control || !Number.isFinite(cf.control.preDigestTurn) || !Number.isFinite(cf.control.decisionTurn) ||
        cf.control.preDigestTurn !== cf.control.decisionTurn - 1) {
      allIsolated = false;
      reasons.push('Counterfactual control does not document preDigestTurn = decisionTurn - 1.');
    }
    for (var ii = 0; ii < cf.branches.length; ii++) {
      var auditBranch = cf.branches[ii];
      var audit = auditBranch.isolation || {};
      var auditDecisionTurn = Number.isFinite(auditBranch.decisionTurn) ? auditBranch.decisionTurn : expectedDecisionTurn;
      if (!audit.preDigestMatch || !audit.controlPreDigest || audit.controlPreDigest !== audit.treatmentPreDigest) {
        allIsolated = false;
        reasons.push('Counterfactual isolation failed for branch ' + (auditBranch.label || auditBranch.id || ii) + '.');
        break;
      }
      if (!Number.isFinite(auditDecisionTurn) || !Number.isFinite(audit.firstDigestDiffTurn) || audit.firstDigestDiffTurn < auditDecisionTurn) {
        allIsolated = false;
        reasons.push('Counterfactual divergence missing or earlier than the decision for branch ' + (auditBranch.label || auditBranch.id || ii) + '.');
        break;
      }
    }
  }
  verdicts.counterfactualSanity = allIsolated;
  if (!verdicts.counterfactualSanity && hasBranches && !reasons.some(function(r) { return r.indexOf('Counterfactual') === 0; })) {
    reasons.push('Counterfactual sanity check failed.');
  } else if (!verdicts.counterfactualSanity && !hasBranches) {
    reasons.push('Counterfactual sanity check failed: no branches available.');
  }

  // 9) Calibration / holdout disclosure
  var disclosure = candidate.calibrationDisclosure || '';
  var holdout = candidate.holdoutDisclosure || '';
  verdicts.calibrationDisclosure = disclosure.length > 20;
  verdicts.holdoutDisclosure = holdout.length > 10;
  if (!verdicts.calibrationDisclosure) {
    reasons.push('Calibration disclosure too short or missing.');
  }
  if (!verdicts.holdoutDisclosure) {
    reasons.push('Holdout disclosure too short or missing.');
  }

  // 10) Endpoint-only rejection
  var endpointOnly = candidate.endpointOnly || false;
  verdicts.notEndpointOnly = !endpointOnly;
  if (endpointOnly) {
    reasons.push('REJECTED: endpoint-only improvement is explicitly forbidden.');
  }

  // 11) Non-comparable determinant rejection
  var usesNonComparablePrimary = candidate.usesNonComparablePrimary || false;
  verdicts.noNonComparablePrimary = !usesNonComparablePrimary;
  if (usesNonComparablePrimary) {
    reasons.push('REJECTED: non-comparable determinant references used as primary promotion evidence.');
  }

  // 12) No automatic production edits
  verdicts.noAutoProductionEdit = true;
  if (candidate.autoEdit === true) {
    verdicts.noAutoProductionEdit = false;
    reasons.push('Candidate requests automatic production edits; promotion denied.');
  }

  // Final promotable decision: ALL verdicts must be true
  var allTrue = true;
  var keys = Object.keys(verdicts);
  for (var ki = 0; ki < keys.length; ki++) {
    if (!verdicts[keys[ki]]) {
      allTrue = false;
      break;
    }
  }

  return {
    promotable: allTrue,
    verdicts: verdicts,
    reasons: reasons,
    candidateId: candidate.id || 'unknown',
    baselineId: baseline.id || 'unknown',
    evaluatedAt: new Date().toISOString()
  };
}

/**
 * Convenience: evaluate a counterfactual branch as a candidate.
 * @param {Object} branch — a branch from counterfactuals output
 * @param {Object} control — control from counterfactuals output
 * @param {Object} cfSummary — full counterfactuals output
 * @returns {Object} verdict
 */
function evaluateBranchAsCandidate(branch, control, cfSummary) {
  var endpointDelta = branch.endpointDeltas || {};

  var candidate = {
    id: branch.label,
    provenance: {
      source: 'accuracy-laboratory counterfactual',
      date: cfSummary.meta && cfSummary.meta.timestamp
    },
    methodologicalRelevance: {
      scenarioMatch: true,
      cadenceMatch: true,
      decisionWindowDocumented: !!(cfSummary.meta && cfSummary.meta.windowNote)
    },
    metricMapping: {
      fred: ['gdp_level','unemployment','debt_gdp','inflation'],
      social: ['homelessness','overdoses','incarcerated']
    },
    comparableRequired: ['gdp_level','unemployment','debt_gdp','inflation'],
    eraImprovements: {}, // counterfactuals don't have era-level accuracy; mark as needing replay
    debtIdentityCheck: !!(endpointDelta._debtIdentity && endpointDelta._debtIdentity.bothPass),
    cadenceInvarianceCheck: cfSummary.meta && cfSummary.meta.cadence === 'quarterly',
    calibrationDisclosure: 'Counterfactual branch; no new calibration fitted. Uses existing game equations unchanged.',
    holdoutDisclosure: 'No holdout claimed. Counterfactuals are internal determinism checks, not empirical validation.',
    endpointOnly: true, // counterfactuals are endpoint-only by nature
    usesNonComparablePrimary: false,
    autoEdit: false
  };

  var baseline = { id: 'control' };
  return evaluateCandidate(candidate, baseline, null, cfSummary);
}

module.exports = {
  evaluateCandidate: evaluateCandidate,
  evaluateBranchAsCandidate: evaluateBranchAsCandidate,
  REQUIRED_ERAS: REQUIRED_ERAS,
  VALIDATED_ENGINE_HASH: VALIDATED_ENGINE_HASH,
  VALIDATED_DATA_HASH: VALIDATED_DATA_HASH
};
