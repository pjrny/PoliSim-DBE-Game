/* ============================================================================
   PoliSim-DBE vNext — Fiscal Engine (E4–E6, E13–E15)
   Budget & Tax, consolidated ledger, five-account system, SWF, acquisitions,
   Super PAC, and corruption/exposure mechanics.
   Browser-global UMD + Node-compatible module.exports.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.FISCAL_ENGINE = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var FD = root.FISCAL_DATA || {};
  var TAX_MAP = FD.TAX_MAP || {};
  var ACCOUNT_DEFS = FD.ACCOUNT_DEFS || {};
  var CONVERSION_ACTIONS = FD.CONVERSION_ACTIONS || {};
  var SWF_POLICIES = FD.SWF_POLICIES || {};
  var ACQUISITION_TYPES = FD.ACQUISITION_TYPES || {};
  var POOL_BASELINES = FD.POOL_BASELINES || {};
  var CORRUPTION_PARAMS = FD.CORRUPTION_PARAMS || {};
  var SAFEGUARDS = FD.FISCAL_SAFEGUARDS || {};

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ==========================================================================
     1) TAX INSTRUMENT COMPUTATIONS (§6.2–6.3)
     ========================================================================== */

  function initTaxState() {
    var state = {};
    (FD.TAX_INSTRUMENTS || []).forEach(function (t) {
      state[t.id] = {
        rate: t.baselineRate,
        enabled: t.baselineRate > 0,
        bracketChanges: [],
        deductionsPct: 0.15,
        creditsPct: 0.02,
        avoidance: t.avoidanceFactor || 0,
        compliance: 1.0 - (t.avoidanceFactor || 0),
        swfEarmark: 0, // % of this tax's revenue directed to SWF
        replacementShare: 0 // VAT income-tax replacement share
      };
    });
    return state;
  }

  /* ==========================================================================
     1a) TAX CHANGE API — validated, atomic, no partial mutation
     ========================================================================== */

  var ALLOWED_TAX_CHANGE_FIELDS = {
    rate: true, enabled: true, deductionsPct: true, creditsPct: true,
    avoidance: true, compliance: true, swfEarmark: true, replacementShare: true
  };

  function applyTaxChange(st, taxId, changes) {
    if (!st) return { ok: false, msg: 'State not provided.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };

    // Presidency/executive required when st.party exists and president===false or opposition.active
    if (st.party) {
      if (st.party.president === false || (st.opposition && st.opposition.active)) {
        return { ok: false, msg: 'Presidency required: your party is in opposition.' };
      }
    }

    if (!taxId || typeof taxId !== 'string') return { ok: false, msg: 'Tax ID must be a string.' };
    var t = TAX_MAP[taxId];
    if (!t) return { ok: false, msg: 'Unknown tax instrument: ' + taxId };

    if (!st.taxState) st.taxState = initTaxState();
    var ts = st.taxState[taxId];
    if (!ts) return { ok: false, msg: 'Tax state not initialized for: ' + taxId };

    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
      return { ok: false, msg: 'Changes must be a plain object.' };
    }

    var keys = Object.keys(changes);
    if (keys.length === 0) return { ok: false, msg: 'No changes provided.' };

    // Validate all fields and values before any mutation
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!ALLOWED_TAX_CHANGE_FIELDS[k]) {
        return { ok: false, msg: 'Unknown field: ' + k };
      }
      var v = changes[k];
      if (k === 'enabled') {
        if (typeof v !== 'boolean') {
          return { ok: false, msg: 'enabled must be a boolean.' };
        }
      } else {
        if (!Number.isFinite(v)) {
          return { ok: false, msg: k + ' must be a finite number.' };
        }
        if (v < 0 || v > 1) {
          return { ok: false, msg: k + ' must be between 0 and 1 (inclusive).' };
        }
      }
    }

    // Enabling a zero-baseline tax with no positive supplied/existing rate must fail honestly
    if (changes.enabled === true && t.baselineRate === 0) {
      var effectiveRate = (changes.rate !== undefined) ? changes.rate : ts.rate;
      if (!effectiveRate || effectiveRate <= 0) {
        return { ok: false, msg: 'Cannot enable a zero-baseline tax without a positive rate.' };
      }
    }

    // Capture before snapshot (only changed keys)
    var before = {};
    for (var j = 0; j < keys.length; j++) {
      before[keys[j]] = ts[keys[j]];
    }

    // Apply changes atomically
    for (var k2 = 0; k2 < keys.length; k2++) {
      ts[keys[k2]] = changes[keys[k2]];
    }

    // Capture after snapshot
    var after = {};
    for (var k3 = 0; k3 < keys.length; k3++) {
      after[keys[k3]] = ts[keys[k3]];
    }

    // Record bounded taxChangeLog entry
    if (!st.taxChangeLog) st.taxChangeLog = [];
    var logEntry = {
      turn: st.turn !== undefined ? st.turn : 0,
      year: st.year !== undefined ? st.year : 0,
      taxId: taxId,
      before: before,
      after: after,
      changes: JSON.parse(JSON.stringify(changes))
    };
    st.taxChangeLog.push(logEntry);
    if (st.taxChangeLog.length > 100) {
      st.taxChangeLog = st.taxChangeLog.slice(-100);
    }

    return { ok: true, msg: 'Tax change applied to ' + t.name + '.', logEntry: logEntry };
  }

  /* Compute revenue for a single tax instrument given current settings and GDP.
     Returns: { grossRevenue, netRevenue, behavioralAdjustment, dedicatedAmount } */
  function computeTaxRevenue(taxId, taxState, gdpNominal, priceIndex, basePriceIndex) {
    var t = TAX_MAP[taxId];
    var ts = taxState[taxId];
    if (!t || !ts || !ts.enabled) return {
      grossRevenue: 0, netRevenue: 0, behavioralAdjustment: 0, dedicatedAmount: 0,
      deductions: 0, credits: 0, avoidance: 0, complianceLoss: 0
    };

    var base = t.baseShareOfGDP * gdpNominal;
    var statutoryYield = base * ts.rate;
    var deductions = statutoryYield * ts.deductionsPct;
    var credits = statutoryYield * ts.creditsPct;
    var avoidance = statutoryYield * ts.avoidance;
    var complianceLoss = statutoryYield * (1 - ts.compliance);
    var gross = statutoryYield;
    var net = gross - deductions - credits - avoidance - complianceLoss;

    // Behavioral response: higher rate → some base erosion
    var behavioral = 0;
    if (t.behavioralElasticity && ts.rate > t.baselineRate) {
      var rateDelta = ts.rate - t.baselineRate;
      behavioral = gross * rateDelta * t.behavioralElasticity * (-1);
      behavioral = Math.max(0, behavioral);
    }
    net -= behavioral;

    var dedicated = 0;
    if (t.dedicated && ts.swfEarmark > 0) {
      dedicated = net * ts.swfEarmark;
    }

    return {
      grossRevenue: round(gross, 2),
      netRevenue: round(Math.max(0, net), 2),
      behavioralAdjustment: round(behavioral, 2),
      dedicatedAmount: round(dedicated, 2),
      deductions: round(deductions, 2),
      credits: round(credits, 2),
      avoidance: round(avoidance, 2),
      complianceLoss: round(complianceLoss, 2)
    };
  }

  /* ==========================================================================
     1b) VAT REPLACEMENT CONFIGURATION (§6.3 v0.8.1)
     ========================================================================== */

  var VAT_RATE_PER_POINT = (SAFEGUARDS.vat && SAFEGUARDS.vat.ratePerSliderPoint) || 0.0025;

  function _initVATReplacement(taxState) {
    if (!taxState) return;
    if (!taxState._vatReplacement) {
      taxState._vatReplacement = {
        active: false,
        replacementFrac: 0,
        vatRate: 0,
        preState: {},
        transitionCostCharged: false,
        transitionCostAmount: 0,
        lastSliderValue: null,
        lastSyncedTurn: null,
        warning: null
      };
    }
  }

  function isVATReplacementActive(taxState) {
    if (!taxState || !taxState._vatReplacement) return false;
    return !!taxState._vatReplacement.active;
  }

  function getTaxReplacementStatus(taxState) {
    if (!taxState || !taxState._vatReplacement) {
      return { active: false, replacementFrac: 0, vatRate: 0, instrumentsReplaced: [], warning: null };
    }
    var vr = taxState._vatReplacement;
    var instrumentsReplaced = [];
    if (vr.active && vr.replacementFrac > 0) {
      Object.keys(taxState).forEach(function (id) {
        if (id === 'vat' || id.charAt(0) === '_') return;
        var t = TAX_MAP[id];
        if (!t) return;
        instrumentsReplaced.push({
          id: id,
          name: t.name,
          baselineRate: (vr.preState[id] ? vr.preState[id].rate : t.baselineRate),
          baselineEnabled: (vr.preState[id] ? vr.preState[id].enabled : (t.baselineRate > 0)),
          currentRate: taxState[id] ? taxState[id].rate : 0,
          currentEnabled: taxState[id] ? taxState[id].enabled : false,
          dedicated: t.dedicated || null
        });
      });
    }
    return {
      active: !!vr.active,
      replacementFrac: vr.replacementFrac || 0,
      vatRate: vr.vatRate || 0,
      transitionCostCharged: !!vr.transitionCostCharged,
      transitionCostAmount: vr.transitionCostAmount || 0,
      instrumentsReplaced: instrumentsReplaced,
      warning: vr.warning || null,
      preStateKeys: Object.keys(vr.preState || {})
    };
  }

  function syncVATReplacementFromAct(st) {
    if (!st || !st.taxState) return { ok: false, msg: 'State or taxState not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };

    _initVATReplacement(st.taxState);
    var vr = st.taxState._vatReplacement;

    // Read the tax slider value from st.pol.tax (POLICY_DEFS id 'tax')
    var sliderVal = null;
    if (st.pol && st.pol.tax && typeof st.pol.tax.value === 'number') {
      sliderVal = st.pol.tax.value;
    }
    if (sliderVal === null || !Number.isFinite(sliderVal)) {
      return { ok: false, msg: 'No valid tax slider value found in st.pol.tax.' };
    }

    // Idempotency: skip if same value already synced this turn
    if (vr.lastSliderValue === sliderVal && vr.lastSyncedTurn === st.turn) {
      return { ok: true, msg: 'VAT replacement already synced for slider ' + sliderVal + '.', changed: false, status: getTaxReplacementStatus(st.taxState) };
    }

    var newFrac = clamp(sliderVal / 100, 0, 1);
    var newRate = clamp(sliderVal * VAT_RATE_PER_POINT, 0, 1);
    var changed = false;

    // Deactivation path: slider back to 0
    if (newFrac === 0) {
      if (vr.active) {
        // Restore pre-state where feasible
        Object.keys(vr.preState).forEach(function (id) {
          if (!st.taxState[id]) return;
          var saved = vr.preState[id];
          st.taxState[id].rate = saved.rate;
          st.taxState[id].enabled = saved.enabled;
        });
        if (st.taxState.vat) {
          st.taxState.vat.enabled = false;
          st.taxState.vat.rate = 0;
        }
        vr.active = false;
        vr.replacementFrac = 0;
        vr.vatRate = 0;
        vr.warning = null;
        changed = true;
      }
      vr.lastSliderValue = sliderVal;
      vr.lastSyncedTurn = st.turn;
      return { ok: true, msg: 'VAT replacement deactivated (slider 0).', changed: changed, status: getTaxReplacementStatus(st.taxState) };
    }

    // Activation / adjustment path
    if (!vr.active && newFrac > 0) {
      // First-time activation: snapshot pre-state for restoration
      vr.preState = {};
      Object.keys(st.taxState).forEach(function (id) {
        if (id === 'vat' || id.charAt(0) === '_') return;
        var ts = st.taxState[id];
        if (ts) {
          vr.preState[id] = { rate: ts.rate, enabled: ts.enabled };
        }
      });
    }

    // Update VAT instrument state (no taxChangeLog mutation; idempotent)
    if (!st.taxState.vat) {
      st.taxState.vat = {
        rate: 0, enabled: false, bracketChanges: [], deductionsPct: 0.15,
        creditsPct: 0.02, avoidance: 0, compliance: 1.0, swfEarmark: 0, replacementShare: 0
      };
    }
    st.taxState.vat.rate = newRate;
    st.taxState.vat.enabled = true;

    // Full replacement (slider 100): disable all non-VAT instruments
    if (newFrac >= 1.0) {
      Object.keys(st.taxState).forEach(function (id) {
        if (id === 'vat' || id.charAt(0) === '_') return;
        if (st.taxState[id]) st.taxState[id].enabled = false;
      });
      vr.warning = 'Full VAT replacement active: all other federal tax instruments are disabled. Dedicated payroll revenue is zero; linked benefit obligations remain in outlays.';
    } else {
      // Partial replacement: restore non-VAT instruments to pre-state, then let
      // aggregateTaxRevenue scale their revenue proportionally.
      Object.keys(vr.preState).forEach(function (id) {
        if (!st.taxState[id]) return;
        var saved = vr.preState[id];
        st.taxState[id].rate = saved.rate;
        st.taxState[id].enabled = saved.enabled;
      });
      vr.warning = 'Partial VAT replacement active: non-VAT instrument revenue is proportionally reduced. Dedicated payroll revenue is scaled; linked benefit obligations remain in outlays.';
    }

    // Transition cost: charge once on first activation as a bounded one-time ledger outlay
    if (!vr.transitionCostCharged) {
      var t = TAX_MAP.vat;
      var tcAmount = gdpNominal(st) * (t.transitionCostPctOfGDP || 0.05);
      vr.transitionCostCharged = true;
      vr.transitionCostAmount = round(tcAmount, 2);
      // Book via ledger using the existing cash-flow architecture so the cost is visible
      // and correctly amortised over the transition period without double counting.
      if (st.ledger) {
        var tcEntry = ledgerEntry(st.ledger, 'vat_replacement', 'outlay', 'vat_transition',
          { kind: 'oneTime', value: round(tcAmount, 2) },
          { rampYears: t.transitionCostYears || 3, startElapsedYears: st.elapsedYears !== undefined ? st.elapsedYears : (st.turn !== undefined ? st.turn * 0.25 : 0) },
          { tier: 'authored', sourceIds: ['fiscal_data.vat.transitionCostPctOfGDP'] },
          st);
        addLedgerEntry(st.ledger, tcEntry);
      }
    }

    vr.active = true;
    vr.replacementFrac = newFrac;
    vr.vatRate = newRate;
    vr.lastSliderValue = sliderVal;
    vr.lastSyncedTurn = st.turn;
    changed = true;

    return { ok: true, msg: 'VAT replacement synced: slider ' + sliderVal + ' -> frac ' + round(newFrac, 3) + ', VAT rate ' + round(newRate * 100, 2) + '%.', changed: changed, status: getTaxReplacementStatus(st.taxState) };
  }

  // Helper: safe GDP read for transition cost computation
  function gdpNominal(st) {
    return (st && st.gdp_nominal) || 14608;
  }

  /* VAT replacement with explicit lost-revenue accounting (§6.3) */
  function computeVATNetRevenue(taxState, gdpNominal) {
    var vat = taxState.vat;
    var t = TAX_MAP.vat;
    if (!vat || !vat.enabled || !t) return {
      vatGrossRevenue: 0, vatNetRevenue: 0, incomeTaxRevenueLost: 0,
      transitionCosts: 0, netRevenueChange: 0
    };

    var base = t.baseShareOfGDP * gdpNominal;
    var gross = base * vat.rate;
    var compliance = t.complianceFactor || 0.90;
    var credits = gross * 0.05; // standard VAT credit assumption
    var admin = gross * 0.02;
    var vatNet = gross * compliance - credits - admin;

    // When VAT replacement is active via Act, do NOT subtract income-tax lost
    // here; aggregateTaxRevenue handles proportional scaling of other instruments.
    // Also do NOT charge transition costs as a permanent annual flow.
    var vr = taxState._vatReplacement;
    if (vr && vr.active) {
      return {
        vatGrossRevenue: round(gross, 2),
        vatNetRevenue: round(vatNet, 2),
        incomeTaxRevenueLost: 0,
        transitionCosts: 0,
        netRevenueChange: round(vatNet, 2),
        replacementMode: vr.replacementFrac >= 1.0 ? 'full' : 'partial',
        replacementFrac: vr.replacementFrac || 0
      };
    }

    // Legacy manual replacementShare mode (backward-compatible)
    var replacementShare = vat.replacementShare || 0;
    var individual = taxState.individual_income;
    var incomeTaxBase = (TAX_MAP.individual_income.baseShareOfGDP * gdpNominal) * (individual ? individual.rate : TAX_MAP.individual_income.baselineRate);
    var incomeTaxLost = incomeTaxBase * replacementShare;

    // Transition costs
    var transitionYears = t.transitionCostYears || 3;
    var transitionCostAnnual = gdpNominal * (t.transitionCostPctOfGDP || 0.05) / transitionYears;

    var netChange = round(vatNet, 2) - round(incomeTaxLost, 2) - round(transitionCostAnnual, 2);

    return {
      vatGrossRevenue: round(gross, 2),
      vatNetRevenue: round(vatNet, 2),
      incomeTaxRevenueLost: round(incomeTaxLost, 2),
      transitionCosts: round(transitionCostAnnual, 2),
      netRevenueChange: round(netChange, 2)
    };
  }

  /* Aggregate tax revenue across all instruments */
  function aggregateTaxRevenue(taxState, gdpNominal, priceIndex, basePriceIndex) {
    var byInstrument = {};
    var totalGross = 0, totalNet = 0, totalDedicated = 0;
    var vr = taxState && taxState._vatReplacement;
    var replacementFrac = (vr && vr.active) ? (vr.replacementFrac || 0) : 0;

    Object.keys(taxState).forEach(function (id) {
      if (id === 'vat') return; // VAT handled separately below to avoid double counting
      if (id.charAt(0) === '_') return;
      var r = computeTaxRevenue(id, taxState, gdpNominal, priceIndex, basePriceIndex);

      // Apply proportional replacement scaling when VAT replacement is active
      if (replacementFrac > 0) {
        var scale = Math.max(0, 1 - replacementFrac);
        r = {
          grossRevenue: round(r.grossRevenue * scale, 2),
          netRevenue: round(r.netRevenue * scale, 2),
          behavioralAdjustment: round(r.behavioralAdjustment * scale, 2),
          dedicatedAmount: round(r.dedicatedAmount * scale, 2),
          deductions: round(r.deductions * scale, 2),
          credits: round(r.credits * scale, 2),
          avoidance: round(r.avoidance * scale, 2),
          complianceLoss: round(r.complianceLoss * scale, 2)
        };
      }

      byInstrument[id] = r;
      totalGross += r.grossRevenue;
      totalNet += r.netRevenue;
      totalDedicated += r.dedicatedAmount;
    });

    // VAT special accounting — counted exactly once
    var vatSpecial = computeVATNetRevenue(taxState, gdpNominal);
    if (taxState.vat && taxState.vat.enabled) {
      byInstrument.vat = vatSpecial;
      totalGross += vatSpecial.vatGrossRevenue;
      totalNet += vatSpecial.netRevenueChange;
    }

    return {
      byInstrument: byInstrument,
      totalGrossRevenue: round(totalGross, 2),
      totalNetRevenue: round(totalNet, 2),
      totalDedicated: round(totalDedicated, 2),
      vatReplacementActive: !!(vr && vr.active),
      vatReplacementFrac: replacementFrac
    };
  }

  /* ==========================================================================
     2) CONSOLIDATED LEDGER (§6.4)
     Every Act/policy effect declares one machine-readable entry.
     ========================================================================== */

  function initLedger() {
    return {
      entries: [], // { sourceId, entryType, budgetLine, timing, amountModel, escalation, evidence }
      nextId: 1
    };
  }

  var _nextLedgerId = 1; // module-level deterministic counter for old-signature callers

  function ledgerEntry(ledgerOrSourceId, sourceIdOrEntryType, entryTypeOrBudgetLine, budgetLineOrAmountModel, amountModelOrTiming, timingOrEvidence, evidenceOrSt, stOrUndefined) {
    var ledger, sourceId, entryType, budgetLine, amountModel, timing, evidence, st;
    if (ledgerOrSourceId && typeof ledgerOrSourceId === 'object' && ledgerOrSourceId.entries) {
      // New signature: (ledger, sourceId, entryType, budgetLine, amountModel, timing, evidence, st)
      ledger = ledgerOrSourceId;
      sourceId = sourceIdOrEntryType;
      entryType = entryTypeOrBudgetLine;
      budgetLine = budgetLineOrAmountModel;
      amountModel = amountModelOrTiming;
      timing = timingOrEvidence;
      evidence = evidenceOrSt;
      st = stOrUndefined;
    } else {
      // Old signature: (sourceId, entryType, budgetLine, amountModel, timing, evidence)
      sourceId = ledgerOrSourceId;
      entryType = sourceIdOrEntryType;
      budgetLine = entryTypeOrBudgetLine;
      amountModel = budgetLineOrAmountModel;
      timing = amountModelOrTiming;
      evidence = timingOrEvidence;
      st = null;
    }
    var turn = (st && st.turn !== undefined) ? st.turn : 0;
    var id = (ledger && ledger.nextId !== undefined) ? ('ledger_' + (ledger.nextId++)) : ('ledger_' + (_nextLedgerId++));
    return {
      id: id,
      sourceId: sourceId,
      entryType: entryType, // 'outlay' | 'revenue' | 'pcUpkeep' | 'assetTransfer'
      budgetLine: budgetLine,
      amountModel: amountModel, // { kind: 'gdpShareAnnual'|'fixedAnnual'|'oneTime', value: number }
      timing: timing || { startDate: null, rampYears: 0, reviewDate: null, repealMode: 'unwind' },
      evidence: evidence || { tier: 'authored', sourceIds: [] },
      createdAt: turn,
      active: true
    };
  }

  function addLedgerEntry(ledger, entry) {
    if (!ledger || !ledger.entries) return null;
    ledger.entries.push(entry);
    return entry;
  }

  function repealLedgerEntries(ledger, sourceId, st) {
    if (!ledger || !ledger.entries) return;
    var turn = (st && st.turn !== undefined) ? st.turn : 0;
    ledger.entries.forEach(function (e) {
      if (e.sourceId === sourceId && e.active) {
        e.active = false;
        e.repealedAt = turn;
      }
    });
  }

  function expireLedgerEntries(ledger, periodStart) {
    if (!ledger || !ledger.entries) return;
    ledger.entries.forEach(function (e) {
      if (!e.active || e.amountModel.kind !== 'oneTime') return;
      var ramp = Number.isFinite(e.timing.rampYears) && e.timing.rampYears > 0 ? e.timing.rampYears : 1;
      var start = e.timing.startElapsedYears !== undefined ? e.timing.startElapsedYears : 0;
      if (periodStart >= start + ramp - 1e-9) {
        e.active = false;
      }
    });
  }

  function computeLedgerTotals(ledger, gdpNominal, dtYears, st, opts) {
    if (!ledger || !ledger.entries) return { outlays: 0, revenue: 0, pcUpkeep: 0, assetTransfers: 0 };
    opts = opts || {};
    var periodStart = 0, periodEnd = dtYears;
    if (st) {
      periodStart = st.elapsedYears !== undefined ? st.elapsedYears : (st.turn !== undefined ? (st.turn - 1) * 0.25 : 0);
      periodEnd = periodStart + dtYears;
    }
    var outlays = 0, revenue = 0, pcUpkeep = 0, assetTransfers = 0;
    ledger.entries.forEach(function (e) {
      if (!e.active) return;
      var amt = 0;
      if (e.amountModel.kind === 'gdpShareAnnual') {
        amt = e.amountModel.value * gdpNominal;
      } else if (e.amountModel.kind === 'fixedAnnual') {
        amt = e.amountModel.value;
      } else if (e.amountModel.kind === 'oneTime') {
        var ramp = Number.isFinite(e.timing.rampYears) && e.timing.rampYears > 0 ? e.timing.rampYears : 1;
        var start = e.timing.startElapsedYears !== undefined ? e.timing.startElapsedYears : 0;
        var end = start + ramp;
        var overlapStart = Math.max(periodStart, start);
        var overlapEnd = Math.min(periodEnd, end);
        var overlap = Math.max(0, overlapEnd - overlapStart);
        if (overlap <= 0) return;
        amt = (e.amountModel.value / ramp) * overlap;
      } else {
        // Unknown kind: treat as fixed annual for backward compatibility
        amt = e.amountModel.value;
      }
      if (e.amountModel.kind !== 'oneTime') {
        amt *= dtYears;
      }
      if (e.entryType === 'outlay') outlays += amt;
      else if (e.entryType === 'revenue') revenue += amt;
      else if (e.entryType === 'pcUpkeep') pcUpkeep += amt;
      else if (e.entryType === 'assetTransfer') assetTransfers += amt;
    });
    // Tick-boundary expiry: only when explicitly requested at the authoritative turn boundary
    if (opts.tickBoundary) {
      expireLedgerEntries(ledger, periodStart);
    }
    // Authoritative totals are full-precision; rounding is presentation-only.
    return {
      outlays: outlays,
      revenue: revenue,
      pcUpkeep: pcUpkeep,
      assetTransfers: assetTransfers
    };
  }

  /* ==========================================================================
     3) FIVE-ACCOUNT SYSTEM (§7.1)
     campaign, superpac, treasury, swf, influence
     ========================================================================== */

  function initFinanceAccounts(scenarioStartFunds) {
    var baseFunds = scenarioStartFunds || 100;
    return {
      campaign: { balance: baseFunds, lifetimeIn: baseFunds, lifetimeOut: 0, transactions: [] },
      superpac: { balance: 0, lifetimeIn: 0, lifetimeOut: 0, transactions: [], coordinationFlag: false },
      treasury: { balance: 0, lifetimeIn: 0, lifetimeOut: 0, transactions: [], debtStock: 0, annualDebtIssued: {}, established: false },
      swf: { balance: 0, lifetimeIn: 0, lifetimeOut: 0, transactions: [], cash: 0, principal: 0, nav: 0, unrealized: 0 },
      influence: { balance: 100, lifetimeIn: 100, lifetimeOut: 0, transactions: [], cap: 200 }
    };
  }

  function recordTransaction(accounts, fromAccount, toAccount, amount, memo, metadata, st) {
    if (!accounts) return { ok: false, msg: 'Accounts not initialized.' };
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, msg: 'Transfer amount must be a positive finite number.' };
    var from = accounts[fromAccount];
    var to = accounts[toAccount];
    if (!from) return { ok: false, msg: 'Unknown source account: ' + fromAccount };
    if (!to) return { ok: false, msg: 'Unknown destination account: ' + toAccount };
    if (from.balance < amount) return { ok: false, msg: 'Insufficient funds in ' + fromAccount + ' (need ' + amount + ', have ' + round(from.balance, 2) + ').' };

    from.balance -= amount;
    from.lifetimeOut += amount;
    to.balance += amount;
    to.lifetimeIn += amount;

    var turn = (st && st.turn !== undefined) ? st.turn : 0;
    if (!accounts._nextTxId) accounts._nextTxId = 1;
    var tx = {
      id: 'tx_' + (accounts._nextTxId++),
      from: fromAccount,
      to: toAccount,
      amount: round(amount, 2),
      memo: memo || '',
      metadata: metadata || {},
      timestamp: turn
    };
    from.transactions.push(tx);
    to.transactions.push(tx);
    return { ok: true, msg: 'Transferred $' + round(amount, 2) + 'M from ' + fromAccount + ' to ' + toAccount, tx: tx };
  }

  /* Conversion actions with cooldowns, leakage, annual capacity (§7.1) */
  function initConversionCooldowns() {
    var cd = {};
    Object.keys(CONVERSION_ACTIONS).forEach(function (k) {
      cd[k] = { lastElapsedYears: -999, usesThisPeriod: 0, period: 0 };
    });
    return cd;
  }

  function _migrateConversionCooldowns(st) {
    if (!st || !st.conversionCooldowns) return;
    Object.keys(st.conversionCooldowns).forEach(function (k) {
      var cd = st.conversionCooldowns[k];
      // Fix buggy object-type period keys from old bucket-by-currentPeriod code
      if (cd.period !== undefined && typeof cd.period === 'object') {
        cd.period = cd.period.year !== undefined ? cd.period.year : 0;
      }
      if (cd.lastTurn !== undefined && cd.lastElapsedYears === undefined) {
        cd.lastElapsedYears = (cd.lastTurn === -999) ? -999 : (cd.lastTurn * 0.25);
        delete cd.lastTurn;
      }
      if (cd.usesThisYear !== undefined && cd.usesThisPeriod === undefined) {
        cd.usesThisPeriod = cd.usesThisYear;
        delete cd.usesThisYear;
      }
      if (cd.year !== undefined && cd.period === undefined) {
        cd.period = cd.year;
        delete cd.year;
      }
    });
  }

  /* Annual bucket key: calendar year from currentPeriod, legacy year param, or elapsed-year floor. */
  function _getAnnualBucket(st, year) {
    if (st && st.currentPeriod && typeof st.currentPeriod === 'object' && st.currentPeriod.year !== undefined) {
      return st.currentPeriod.year;
    }
    if (year !== undefined) return year;
    if (st && st.elapsedYears !== undefined) return Math.floor(st.elapsedYears);
    return 0;
  }

  /* Sync legacy st.funds into the campaign account before fiscal reads. */
  function _syncLegacyFunds(st) {
    if (!st || st.funds === undefined || !st.financeAccounts || !st.financeAccounts.campaign) return;
    st.financeAccounts.campaign.balance = st.funds;
  }

  /* Mirror campaign account balance back to st.funds after campaign-affecting transactions. */
  function _mirrorCampaignFunds(st) {
    if (!st || !st.financeAccounts || !st.financeAccounts.campaign) return;
    st.funds = st.financeAccounts.campaign.balance;
  }

  var SUPPORTED_KINDS = {
    dated_congressional_support: true,
    institutional_influence: true,
    issue_awareness: true
  };

  function _isSupportedKind(kind) {
    return !!SUPPORTED_KINDS[kind];
  }

  function _applyKindEffect(st, kind, amount) {
    if (!st || !amount) return false;
    if (kind === 'dated_congressional_support') {
      if (st.pc !== undefined) st.pc = clamp(st.pc + amount * 0.3, 0, 1000);
      if (st.legitimacy !== undefined) st.legitimacy = clamp(st.legitimacy + amount * 0.15, 0, 100);
      return true;
    }
    if (kind === 'institutional_influence') {
      if (st.influence !== undefined) {
        st.influence = clamp(st.influence + amount * 0.5, 0, st.influenceCap || 1000);
      } else if (st.pc !== undefined) {
        st.pc = clamp(st.pc + amount * 0.3, 0, 1000);
      }
      return true;
    }
    if (kind === 'issue_awareness') {
      if (st.sentiment !== undefined) st.sentiment = clamp(st.sentiment + amount * 0.05, -100, 100);
      return true;
    }
    return false;
  }

  function canConvert(st, actionId, turn, year) {
    if (!st) return { ok: false, msg: 'State not provided.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var def = CONVERSION_ACTIONS[actionId];
    if (!def) return { ok: false, msg: 'Unknown conversion action.' };
    var cd = (st.conversionCooldowns || {})[actionId];
    if (!cd) return { ok: false, msg: 'Cooldowns not initialized.' };

    // Migrate old-format cooldowns on first access
    _migrateConversionCooldowns(st);

    // Sync legacy st.funds into campaign account before fiscal reads
    _syncLegacyFunds(st);

    var elapsedYears = st.elapsedYears !== undefined ? st.elapsedYears : (turn !== undefined ? turn * 0.25 : 0);
    var bucket = _getAnnualBucket(st, year);
    var cooldownYears = (def.limits.cooldownTurns || 0) * 0.25;

    if (elapsedYears - cd.lastElapsedYears < cooldownYears) {
      var remaining = round(cooldownYears - (elapsedYears - cd.lastElapsedYears), 2);
      return { ok: false, msg: def.name + ' is on cooldown (' + remaining + ' years remaining).' };
    }

    // Reject unsupported credit kinds honestly (no pretend credits)
    if (def.credit.kind && !_isSupportedKind(def.credit.kind)) {
      return { ok: false, msg: def.name + ': unsupported credit kind "' + def.credit.kind + '".' };
    }

    // NO MUTATION in canConvert — compute effective uses locally
    var effectiveUses = cd.usesThisPeriod || 0;
    if (cd.period !== bucket) effectiveUses = 0;
    if (effectiveUses >= def.limits.maxPerYear) {
      return { ok: false, msg: def.name + ' annual capacity reached (' + def.limits.maxPerYear + '/year).' };
    }
    if (def.limits.oppositionOnly && st.party && st.party.president) {
      return { ok: false, msg: def.name + ' is only available in opposition.' };
    }

    // Check account balances
    var acc = st.financeAccounts || {};
    var debit = def.debit;
    var src = acc[debit.account];
    if (!src || src.balance < debit.amount) {
      return { ok: false, msg: 'Not enough ' + debit.account + ' (need ' + debit.amount + ', have ' + round(src ? src.balance : 0, 2) + ').' };
    }
    if (def.debit2) {
      var src2 = acc[def.debit2.account];
      if (!src2 || src2.balance < def.debit2.amount) {
        return { ok: false, msg: 'Not enough ' + def.debit2.account + ' (need ' + def.debit2.amount + ', have ' + round(src2 ? src2.balance : 0, 2) + ').' };
      }
    }

    return { ok: true, msg: 'Ready', def: def, cd: cd };
  }

  function executeConversion(st, actionId, turn, year) {
    var check = canConvert(st, actionId, turn, year);
    if (!check.ok) return check;
    var def = check.def;
    var cd = check.cd;
    var acc = st.financeAccounts;
    var bucket = _getAnnualBucket(st, year);
    var elapsedYears = st.elapsedYears !== undefined ? st.elapsedYears : (turn !== undefined ? turn * 0.25 : 0);

    // Debit
    var debitAmt = def.debit.amount;
    var src = acc[def.debit.account];
    src.balance -= debitAmt;
    src.lifetimeOut += debitAmt;

    if (def.debit2) {
      var src2 = acc[def.debit2.account];
      src2.balance -= def.debit2.amount;
      src2.lifetimeOut += def.debit2.amount;
    }

    // Compute credit with leakage and diminishing returns
    var leakage = def.leakage || 0;
    // usesThisPeriod for dim calculation: must match what canConvert would have seen
    var effectiveUses = (cd.period === bucket) ? (cd.usesThisPeriod || 0) : 0;
    var dim = Math.pow(CORRUPTION_PARAMS.repeatDecayBase || 0.85, effectiveUses);
    var creditAmt = 0;
    var creditKind = '';

    if (def.credit.account) {
      var range = def.credit.amountRange;
      var baseCredit;
      if (range && range.length === 2) {
        baseCredit = range[0] + (range[1] - range[0]) * 0.5;
      } else {
        // For account credits without an amountRange, derive from debit
        baseCredit = debitAmt;
      }
      creditAmt = baseCredit * (1 - leakage) * dim;
      var dest = acc[def.credit.account];
      if (dest) {
        dest.balance += creditAmt;
        dest.lifetimeIn += creditAmt;
      }
      creditKind = def.credit.account;
    } else if (def.credit.kind) {
      creditKind = def.credit.kind;
      creditAmt = debitAmt * (1 - leakage) * dim;
    }

    // Apply explicit real gameplay effect for special credit kinds (no pretend credits)
    var kindApplied = false;
    if (def.credit.kind) {
      var kindAmt = debitAmt * (1 - leakage) * dim;
      kindApplied = _applyKindEffect(st, def.credit.kind, kindAmt);
    }

    // Update cooldowns (MUTATION only here in executeConversion)
    if (cd.period !== bucket) { cd.period = bucket; cd.usesThisPeriod = 0; }
    cd.usesThisPeriod += 1;
    cd.lastElapsedYears = elapsedYears;

    // Corruption/exposure effects
    var postUses = cd.usesThisPeriod;
    var corrDelta = (def.corruptionRisk || 0) * (1 + postUses * 0.2);
    var expDelta = (def.exposureRisk || 0) * (1 + postUses * 0.15);
    if (st.corruptionStock !== undefined) st.corruptionStock = clamp((st.corruptionStock || 0) + corrDelta, 0, 10);
    if (st.exposureStock !== undefined) st.exposureStock = clamp((st.exposureStock || 0) + expDelta, 0, 10);

    // Mirror campaign balance back to st.funds after campaign-affecting transactions
    var campaignAffected = (def.debit.account === 'campaign') ||
      (def.debit2 && def.debit2.account === 'campaign') ||
      (def.credit.account === 'campaign');
    if (campaignAffected) _mirrorCampaignFunds(st);

    // Record transaction
    var tx = {
      id: 'conv_' + turn + '_' + actionId,
      action: actionId,
      debit: def.debit.account,
      debitAmount: round(debitAmt, 2),
      credit: creditKind,
      creditAmount: round(creditAmt, 2),
      leakage: round(leakage, 2),
      dim: round(dim, 3),
      corruptionDelta: round(corrDelta, 3),
      exposureDelta: round(expDelta, 3),
      legal: def.legal,
      turn: turn,
      year: year
    };
    if (def.credit.kind) {
      tx.kind = def.credit.kind;
      tx.kindAmount = round(kindAmt, 2);
      tx.kindApplied = kindApplied;
    }
    if (!st.conversionLog) st.conversionLog = [];
    st.conversionLog.push(tx);

    return {
      ok: true,
      msg: def.name + ': spent ' + round(debitAmt, 2) + ' ' + def.debit.account + ' → ' + round(creditAmt, 2) + ' ' + creditKind + (def.legal ? '' : ' (ILLEGAL)'),
      tx: tx
    };
  }

  /* ==========================================================================
     4) SWF ACCOUNTING (§8)
     ========================================================================== */

  function initSWF() {
    return {
      cash: 0,
      principal: 0,
      nav: 0,
      unrealizedReturns: 0,
      realizedReturns: 0,
      distributions: [],
      investments: [],
      policy: 'none',
      returnsHistory: []
    };
  }

  function swfTreasuryTransfer(st, amount) {
    if (!st || !st.financeAccounts) return { ok: false, msg: 'State not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: Treasury capitalization is an executive action.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, msg: 'Transfer amount must be a positive finite number.' };
    var acc = st.financeAccounts;
    var tx = recordTransaction(acc, 'treasury', 'swf', amount, 'Treasury capitalization of SWF', { type: 'swf_capitalization' }, st);
    if (!tx.ok) return tx;
    if (!st.swf) st.swf = initSWF();
    st.swf.cash += amount;
    st.swf.principal += amount;
    st.swf.nav += amount;
    // Sync financeAccounts.swf.balance with st.swf.cash
    if (acc.swf) acc.swf.balance = st.swf.cash;
    return { ok: true, msg: 'SWF capitalized: $' + round(amount, 2) + 'M transferred from Treasury.', tx: tx.tx };
  }

  function swfAssetPurchase(st, amount, assetMeta) {
    if (!st || !st.swf) return { ok: false, msg: 'SWF not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: public asset purchases are executive actions.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, msg: 'Purchase amount must be a positive finite number.' };
    var swf = st.swf;
    if (swf.cash < amount) return { ok: false, msg: 'Insufficient SWF cash (need ' + amount + ', have ' + round(swf.cash, 2) + ').' };
    swf.cash -= amount;
    // Sync financeAccounts.swf
    if (st.financeAccounts && st.financeAccounts.swf) {
      st.financeAccounts.swf.balance = swf.cash;
      st.financeAccounts.swf.lifetimeOut += amount;
      var turn = st.turn || 0;
      var tx = {
        id: 'swf_buy_' + (swf.investments.length + 1) + '_' + turn,
        from: 'swf_cash',
        to: 'swf_investment',
        amount: round(amount, 2),
        memo: 'SWF asset purchase',
        timestamp: turn
      };
      st.financeAccounts.swf.transactions.push(tx);
    }
    var asset = {
      id: 'asset_' + (swf.investments.length + 1) + '_' + (st.turn || 0),
      purchaseValue: amount,
      currentValue: amount,
      purchaseDate: st.year || 2008,
      meta: assetMeta || {}
    };
    swf.investments.push(asset);
    // cash → asset, NAV unchanged
    return { ok: true, msg: 'SWF purchased asset for $' + round(amount, 2) + 'M.', asset: asset };
  }

  function swfComputeReturns(st, dtYears, detRandFn) {
    if (!st || !st.swf || st.swf.nav <= 0) return { distribution: 0, unrealized: 0 };
    var swf = st.swf;
    var expectedReturn = 0.05; // 5% nominal annual
    var volatility = 0.12;
    var seed = (st.scenario || 'default') + ':' + st.turn;
    var shock = detRandFn ? (detRandFn('swf-return:' + seed) - 0.5) * 2 * volatility : 0;
    var annualReturn = expectedReturn + shock;
    var periodReturn = annualReturn * dtYears;
    var unrealized = swf.nav * periodReturn;
    swf.unrealizedReturns += unrealized;
    swf.nav += unrealized;

    // Rules-based distribution
    var distribution = 0;
    if (swf.policy && swf.policy !== 'none') {
      var pol = SWF_POLICIES[swf.policy] || SWF_POLICIES.none;
      if (pol.realReturnAnchor > 0) {
        distribution = swf.nav * pol.realReturnAnchor * dtYears;
      } else if (pol.pctOfMarketValue > 0) {
        distribution = swf.nav * pol.pctOfMarketValue * dtYears;
      }
      // Clamp distribution so cash never goes negative. Distributions require an
      // established Treasury destination; otherwise cash stays inside the SWF.
      var treasury = st.financeAccounts && st.financeAccounts.treasury;
      var maxDistrib = treasury && treasury.established ? Math.max(0, swf.cash) : 0;
      distribution = Math.min(distribution, maxDistrib);
      if (distribution > 0) {
        swf.cash -= distribution;
        swf.nav = Math.max(0, swf.nav - distribution);
        swf.realizedReturns += distribution;
        // Sync financeAccounts.swf and credit Treasury in the same $M units.
        if (st.financeAccounts && st.financeAccounts.swf) {
          st.financeAccounts.swf.balance = swf.cash;
          st.financeAccounts.swf.lifetimeOut += distribution;
          var turn = st.turn || 0;
          var tx = {
            id: 'swf_dist_' + (swf.distributions.length + 1) + '_' + turn,
            from: 'swf', to: 'treasury', amount: round(distribution, 2),
            memo: 'SWF rules-based distribution to Treasury', timestamp: turn
          };
          st.financeAccounts.swf.transactions.push(tx);
          treasury.balance += distribution;
          treasury.lifetimeIn += distribution;
          treasury.transactions.push(tx);
        }
        swf.distributions.push({ turn: st.turn, amount: round(distribution, 2), year: st.year });
      }
    }

    swf.returnsHistory.push({ turn: st.turn, annualReturn: round(annualReturn * 100, 2), unrealized: round(unrealized, 2), distributed: round(distribution, 2) });
    return { distribution: round(distribution, 2), unrealized: round(unrealized, 2), annualReturn: round(annualReturn * 100, 2) };
  }

  /* ==========================================================================
     5) ACQUISITION / NATIONALIZATION (§8.3)
     ========================================================================== */

  function initAcquisitions() {
    return { holdings: [], nextId: 1 };
  }

  function acquireIndustry(st, industryId, acquisitionType, costParams) {
    if (!st || !st.acquisitions || !st.financeAccounts) return { ok: false, msg: 'Acquisition system not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: acquisitions and nationalization are executive actions.' };
    }
    if (typeof industryId !== 'string' || !industryId.trim()) return { ok: false, msg: 'Industry must be specified.' };
    var typeDef = ACQUISITION_TYPES[acquisitionType];
    if (!typeDef) return { ok: false, msg: 'Unknown acquisition type: ' + acquisitionType };

    var cp = costParams || {};
    var numericFields = ['purchaseValue', 'debtAssumed', 'annualRevenue', 'operatingCost', 'capex', 'employment', 'strategicCapacity'];
    for (var i = 0; i < numericFields.length; i++) {
      var field = numericFields[i];
      if (cp[field] !== undefined && (!Number.isFinite(cp[field]) || cp[field] < 0)) {
        return { ok: false, msg: field + ' must be a nonnegative finite number.' };
      }
    }
    var purchaseValue = cp.purchaseValue || 0;
    var debtAssumed = cp.debtAssumed || 0;
    var totalCost = purchaseValue * typeDef.compensation + debtAssumed;
    if (!Number.isFinite(totalCost) || totalCost <= 0) return { ok: false, msg: 'Purchase value plus assumed debt must produce a positive acquisition cost.' };

    // Check treasury/swf funding
    var acc = st.financeAccounts;
    var fundSource = cp.fundFrom === 'swf' ? 'swf' : 'treasury';
    var src = acc[fundSource];
    if (!src || src.balance < totalCost) {
      return { ok: false, msg: 'Insufficient funds in ' + fundSource + ' (need $' + round(totalCost, 2) + 'M, have $' + round(src ? src.balance : 0, 2) + 'M).' };
    }

    // PC cost
    if (st.pc < typeDef.pcCost) {
      return { ok: false, msg: 'Not enough PC (need ' + typeDef.pcCost + ', have ' + Math.floor(st.pc) + ').' };
    }
    st.pc -= typeDef.pcCost;

    // Deduct funds
    src.balance -= totalCost;
    src.lifetimeOut += totalCost;

    // Record transaction for accounting balance
    var turn = st.turn || 0;
    var acqTx = {
      id: 'acq_tx_' + (st.acquisitions.holdings.length + 1) + '_' + turn,
      from: fundSource,
      to: 'acquisition_' + industryId,
      amount: round(totalCost, 2),
      memo: 'Acquisition of ' + industryId + ' via ' + typeDef.name,
      timestamp: turn
    };
    src.transactions.push(acqTx);

    var holding = {
      id: 'acq_' + st.acquisitions.nextId++,
      industryId: industryId,
      acquisitionType: acquisitionType,
      purchaseValue: round(purchaseValue, 2),
      debtAssumed: round(debtAssumed, 2),
      compensationPaid: round(purchaseValue * typeDef.compensation, 2),
      totalCost: round(totalCost, 2),
      annualRevenue: cp.annualRevenue || 0,
      operatingCost: cp.operatingCost || 0,
      capex: cp.capex || 0,
      employment: cp.employment || 0,
      strategicCapacity: cp.strategicCapacity || 0,
      year: st.year || 2008,
      turn: st.turn || 0,
      fundSource: fundSource
    };
    st.acquisitions.holdings.push(holding);

    // Legitimacy effect
    if (st.legitimacy !== undefined) {
      st.legitimacy = clamp(st.legitimacy - typeDef.legitimacyCost, 0, 100);
    }

    return {
      ok: true,
      msg: industryId + ' acquired via ' + typeDef.name + ' for $' + round(totalCost, 2) + 'M (compensation ×' + typeDef.compensation + ').',
      holding: holding
    };
  }

  function reconcileAcquisitionCashFlow(st, dtYears) {
    if (!st || !st.acquisitions || !st.acquisitions.holdings.length) return { netCashFlow: 0 };
    var net = 0;
    st.acquisitions.holdings.forEach(function (h) {
      var revenue = (h.annualRevenue || 0) * dtYears;
      var cost = (h.operatingCost || 0) * dtYears;
      var capex = (h.capex || 0) * dtYears;
      var netH = revenue - cost - capex;
      h.lastNetCashFlow = round(netH, 2);
      net += netH;
    });
    if (net !== 0 && st.financeAccounts && st.financeAccounts.treasury) {
      // Holding cash-flow assumptions are annual $bn; finance accounts use $M.
      var treasury = st.financeAccounts.treasury;
      var netM = net * 1000;
      treasury.balance += netM;
      if (netM >= 0) treasury.lifetimeIn += netM;
      else treasury.lifetimeOut += -netM;
      var turn = st.turn || 0;
      treasury.transactions.push({
        id: 'acq_cf_' + (st.acquisitions.holdings.length) + '_' + turn,
        from: netM >= 0 ? 'acquisition_revenue' : 'treasury',
        to: netM >= 0 ? 'treasury' : 'acquisition_operations',
        amount: round(netM, 2), memo: 'Acquisition net cash flow',
        timestamp: turn, netCashFlowAnnualBn: round(net, 2)
      });
    }
    return { netCashFlow: round(net, 2) };
  }

  /* ==========================================================================
     5b) SUPER PAC CAPACITY HELPERS
     ========================================================================== */

  var _PAC_DEFAULTS = {
    annualCap: (SAFEGUARDS.superpac && SAFEGUARDS.superpac.annualCapPerCommittee) || 250,
    perReceiptCap: (SAFEGUARDS.superpac && SAFEGUARDS.superpac.perReceiptCap) || 100,
    sourceMultipliers: (SAFEGUARDS.superpac && SAFEGUARDS.superpac.sourceMultipliers) || { default: 1.0 }
  };

  function _getPACAnnualBucket(st) {
    if (st && st.currentPeriod && typeof st.currentPeriod === 'object' && st.currentPeriod.year !== undefined) {
      return st.currentPeriod.year;
    }
    if (st && st.year !== undefined) return st.year;
    if (st && st.elapsedYears !== undefined) return Math.floor(st.elapsedYears);
    return 0;
  }

  function _migratePAC(pac) {
    if (!pac) return;
    // Migrate old PAC objects that lack receipt-year tracking
    if (pac.receiptsByYear === undefined) pac.receiptsByYear = {};
    if (pac.annualCap === undefined) pac.annualCap = _PAC_DEFAULTS.annualCap;
    if (pac.perReceiptCap === undefined) pac.perReceiptCap = _PAC_DEFAULTS.perReceiptCap;
    if (pac.sourceMultipliers === undefined) pac.sourceMultipliers = _PAC_DEFAULTS.sourceMultipliers;
  }

  function getSuperPACReceiptCapacity(st, pacId, source) {
    if (!st || !st.superPACs) return { ok: false, msg: 'Super PAC system not initialized.' };
    var pac = st.superPACs.committees.find(function (p) { return p.id === pacId; });
    if (!pac) return { ok: false, msg: 'Super PAC not found: ' + pacId };
    _migratePAC(pac);
    var bucket = _getPACAnnualBucket(st);
    var yearReceived = pac.receiptsByYear[bucket] || 0;
    var annualCap = pac.annualCap || _PAC_DEFAULTS.annualCap;
    var perReceiptCap = pac.perReceiptCap || _PAC_DEFAULTS.perReceiptCap;
    var srcMult = (pac.sourceMultipliers && pac.sourceMultipliers[source || 'default']) ||
      (pac.sourceMultipliers && pac.sourceMultipliers.default) || 1.0;
    var effectiveReceiptCap = perReceiptCap * srcMult;
    var remainingAnnual = Math.max(0, annualCap - yearReceived);
    // Court modifier applies only to external receipts
    var isExternal = source !== 'superpac_pool' && source !== 'treasury' && source !== 'campaign' && source !== 'swf';
    var courtModifier = 1.0;
    if (isExternal && st.supremeCourt && st.supremeCourt.modifiers &&
        Number.isFinite(st.supremeCourt.modifiers.superPACReceipts)) {
      courtModifier = Math.max(0.5, Math.min(1.5, st.supremeCourt.modifiers.superPACReceipts));
    }
    return {
      ok: true,
      annualCap: round(annualCap, 2),
      perReceiptCap: round(perReceiptCap, 2),
      effectiveReceiptCap: round(effectiveReceiptCap, 2),
      sourceMultiplier: round(srcMult, 2),
      courtModifier: round(courtModifier, 2),
      receivedThisYear: round(yearReceived, 2),
      remainingAnnual: round(remainingAnnual, 2),
      isExternal: isExternal,
      bucket: bucket,
      scenarioSafeguard: 'Scenario/gameplay cap; not a real US legal limit.'
    };
  }

  /* ==========================================================================
     6) SUPER PAC SYSTEM (§7.2, E13)
     ========================================================================== */

  function initSuperPAC() {
    return {
      committees: [],
      coordinationViolations: [],
      disclosureLevel: 0.5,
      firewallActive: true
    };
  }

  function createSuperPAC(st, name, initialFunding) {
    if (!st || !st.financeAccounts) return { ok: false, msg: 'Finance accounts not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if (typeof name !== 'string' || !name.trim()) return { ok: false, msg: 'Committee name is required.' };
    name = name.trim();
    if (initialFunding === undefined) initialFunding = 0;
    if (!Number.isFinite(initialFunding) || initialFunding < 0) return { ok: false, msg: 'Initial funding must be a nonnegative finite amount.' };
    var fundingPool = st.financeAccounts.superpac;
    if (initialFunding > 0 && (!fundingPool || fundingPool.balance < initialFunding)) {
      return { ok: false, msg: 'Insufficient funds in the shared Super PAC pool; committee was not created.' };
    }
    var turn = st.turn || 0;
    var pac = {
      id: 'pac_' + ((st.superPACs && st.superPACs.committees ? st.superPACs.committees.length : 0) + 1),
      name: name,
      balance: 0,
      lifetimeIn: 0,
      lifetimeOut: 0,
      transactions: [],
      expenditures: []
    };
    if (initialFunding > 0) {
      var src = st.financeAccounts.superpac;
      if (src && src.balance >= initialFunding) {
        src.balance -= initialFunding;
        src.lifetimeOut += initialFunding;
        pac.balance += initialFunding;
        pac.lifetimeIn += initialFunding;
        // Record transaction for accounting balance
        var tx = {
          id: 'pac_fund_' + pac.id + '_' + turn,
          from: 'superpac',
          to: pac.id,
          amount: round(initialFunding, 2),
          memo: 'Initial funding for ' + name,
          timestamp: turn
        };
        src.transactions.push(tx);
        pac.transactions.push(tx);
      }
    }
    if (!st.superPACs) st.superPACs = initSuperPAC();
    st.superPACs.committees.push(pac);
    return { ok: true, msg: 'Super PAC "' + name + '" created.', pac: pac };
  }

  function receiveSuperPACReceipt(st, pacId, baseAmount, source) {
    if (!st || !st.superPACs) return { ok: false, msg: 'Super PAC system not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var pac = st.superPACs.committees.find(function (p) { return p.id === pacId; });
    if (!pac) return { ok: false, msg: 'Super PAC not found: ' + pacId };
    if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
      return { ok: false, msg: 'Receipt must be a positive finite amount.', scenarioSafeguard: 'Scenario/gameplay cap; not a real US legal limit.' };
    }

    _migratePAC(pac);
    var bucket = _getPACAnnualBucket(st);
    var yearReceived = pac.receiptsByYear[bucket] || 0;
    var annualCap = pac.annualCap || _PAC_DEFAULTS.annualCap;
    var perReceiptCap = pac.perReceiptCap || _PAC_DEFAULTS.perReceiptCap;
    var srcMult = (pac.sourceMultipliers && pac.sourceMultipliers[source || 'default']) ||
      (pac.sourceMultipliers && pac.sourceMultipliers.default) || 1.0;
    var effectiveReceiptCap = perReceiptCap * srcMult;

    // Court modifier applies ONLY to external receipts (donors, dark money, etc.)
    // It does NOT apply to transfers from campaign, treasury, swf, or superpac_pool.
    var isExternal = source !== 'superpac_pool' && source !== 'treasury' && source !== 'campaign' && source !== 'swf';
    var courtModifier = 1.0;
    if (isExternal && st.supremeCourt && st.supremeCourt.modifiers &&
        Number.isFinite(st.supremeCourt.modifiers.superPACReceipts)) {
      courtModifier = Math.max(0.5, Math.min(1.5, st.supremeCourt.modifiers.superPACReceipts));
    }

    var requestedCredit = round(baseAmount * courtModifier * srcMult, 2);

    // Pre-flight capacity checks — NO MUTATION on rejection
    if (baseAmount > effectiveReceiptCap) {
      return {
        ok: false,
        msg: 'Receipt exceeds per-receipt scenario cap: $' + round(baseAmount, 2) + 'M > $' + round(effectiveReceiptCap, 2) + 'M.',
        annualCap: round(annualCap, 2),
        perReceiptCap: round(perReceiptCap, 2),
        effectiveReceiptCap: round(effectiveReceiptCap, 2),
        remainingAnnual: round(Math.max(0, annualCap - yearReceived), 2),
        receivedThisYear: round(yearReceived, 2),
        courtModifier: round(courtModifier, 2),
        sourceMultiplier: round(srcMult, 2),
        scenarioSafeguard: 'Scenario/gameplay cap; not a real US legal limit.'
      };
    }
    if (yearReceived + requestedCredit > annualCap) {
      return {
        ok: false,
        msg: 'Receipt would exceed annual scenario cap: $' + round(requestedCredit, 2) + 'M would bring year total to $' + round(yearReceived + requestedCredit, 2) + 'M (cap $' + round(annualCap, 2) + 'M).',
        annualCap: round(annualCap, 2),
        perReceiptCap: round(perReceiptCap, 2),
        effectiveReceiptCap: round(effectiveReceiptCap, 2),
        remainingAnnual: round(Math.max(0, annualCap - yearReceived), 2),
        receivedThisYear: round(yearReceived, 2),
        courtModifier: round(courtModifier, 2),
        sourceMultiplier: round(srcMult, 2),
        scenarioSafeguard: 'Scenario/gameplay cap; not a real US legal limit.'
      };
    }

    // Atomic application
    pac.balance += requestedCredit;
    pac.lifetimeIn += requestedCredit;
    pac.receiptsByYear[bucket] = yearReceived + requestedCredit;

    var receipt = {
      id: 'pac_receipt_' + pacId + '_' + (pac.transactions.length + 1) + '_' + (st.turn || 0),
      from: source || 'itemized_donors',
      to: pacId,
      baseAmount: round(baseAmount, 2),
      amount: requestedCredit,
      courtModifier: round(courtModifier, 2),
      sourceMultiplier: round(srcMult, 2),
      memo: 'Independent-expenditure-only receipt; Court modifier applied to external receipts only; scenario cap enforced.',
      timestamp: st.turn || 0,
      bucket: bucket,
      scenarioSafeguard: 'Scenario/gameplay cap; not a real US legal limit.'
    };
    pac.transactions.push(receipt);
    return {
      ok: true,
      msg: 'PAC received $' + requestedCredit + 'M (base $' + round(baseAmount, 2) + 'M' +
        (isExternal ? ' × Court ' + round(courtModifier, 2) : '') +
        (srcMult !== 1.0 ? ' × source ' + round(srcMult, 2) : '') + ').',
      receipt: receipt,
      remainingAnnual: round(annualCap - pac.receiptsByYear[bucket], 2),
      annualCap: round(annualCap, 2),
      perReceiptCap: round(perReceiptCap, 2),
      scenarioSafeguard: 'Scenario/gameplay cap; not a real US legal limit.'
    };
  }

  function superPACSpend(st, pacId, amount, purpose) {
    if (!st || !st.superPACs) return { ok: false, msg: 'Super PAC system not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    var pac = st.superPACs.committees.find(function (p) { return p.id === pacId; });
    if (!pac) return { ok: false, msg: 'Super PAC not found: ' + pacId };
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, msg: 'PAC expenditure must be a positive finite amount.' };
    if (pac.balance < amount) return { ok: false, msg: 'Insufficient PAC funds.' };

    // Coordination firewall check
    if (st.superPACs.firewallActive && purpose && purpose.coordination === true) {
      st.superPACs.coordinationViolations.push({ turn: st.turn, pacId: pacId, amount: amount, purpose: purpose });
      return { ok: false, msg: 'BLOCKED: Candidate coordination with Super PAC violates the firewall. This is an illegal act.' };
    }

    pac.balance -= amount;
    pac.lifetimeOut += amount;
    var turn = st.turn || 0;
    var spendTx = {
      id: 'pac_spend_' + pacId + '_' + (pac.expenditures.length + 1) + '_' + turn,
      from: pacId,
      to: 'expenditure',
      amount: round(amount, 2),
      memo: purpose && purpose.type ? purpose.type : 'independent expenditure',
      timestamp: turn
    };
    pac.transactions.push(spendTx);
    pac.expenditures.push({ turn: st.turn, amount: round(amount, 2), purpose: purpose || {} });
    return { ok: true, msg: 'Super PAC spent $' + round(amount, 2) + 'M on ' + ((purpose && purpose.type) || 'independent expenditure') + '.' };
  }

  /* ==========================================================================
     6b) TREASURY ESTABLISHMENT, FUNDING & DEBT (§7.1)
     ========================================================================== */

  var _TREASURY_DEFAULTS = {
    annualDebtCap: (SAFEGUARDS.treasury && SAFEGUARDS.treasury.annualDebtIssuanceCap) || 500000, // $M
    maxDebtToGDPRatio: (SAFEGUARDS.treasury && SAFEGUARDS.treasury.maxDebtToGDPRatio) || 2.5
  };

  function establishTreasury(st) {
    if (!st) return { ok: false, msg: 'State not provided.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: Treasury establishment is an executive action.' };
    }
    if (!st.financeAccounts) st.financeAccounts = initFinanceAccounts(st.funds || 100);
    var t = st.financeAccounts.treasury;
    if (!t) return { ok: false, msg: 'Treasury account missing.' };
    if (t.established && t.establishedAt) {
      return { ok: false, msg: 'Treasury is already established.', status: getTreasuryStatus(st) };
    }
    t.established = true;
    t.establishedAt = { turn: st.turn || 0, year: st.year || 0 };
    if (t.debtStock === undefined) t.debtStock = 0;
    if (t.annualDebtIssued === undefined) t.annualDebtIssued = {};
    return { ok: true, msg: 'Treasury established.', status: getTreasuryStatus(st) };
  }

  function getTreasuryStatus(st) {
    if (!st || !st.financeAccounts || !st.financeAccounts.treasury) {
      return { ok: false, msg: 'Treasury not initialized.', established: false };
    }
    var t = st.financeAccounts.treasury;
    var bucket = _getAnnualBucket(st);
    var annualIssued = (t.annualDebtIssued && t.annualDebtIssued[bucket]) || 0;
    var annualCap = _TREASURY_DEFAULTS.annualDebtCap;
    var gdp = st.gdp_nominal || 1;
    // Authoritative federal debt is st.debt_bn ($bn). t.debtStock tracks only
    // Treasury-issued debt and must not be used for the total debt ratio.
    var totalDebtBn = Number.isFinite(st.debt_bn) ? st.debt_bn : ((st.debt_gdp || 0) / 100 * gdp);
    var debtToGDP = totalDebtBn / gdp;
    return {
      ok: true,
      established: !!t.established,
      balance: round(t.balance, 2),
      debtStock: round(t.debtStock, 2),
      annualDebtIssued: round(annualIssued, 2),
      annualDebtCap: round(annualCap, 2),
      remainingDebtCapacity: round(Math.max(0, annualCap - annualIssued), 2),
      debtToGDPRatio: round(debtToGDP, 4),
      maxDebtToGDPRatio: _TREASURY_DEFAULTS.maxDebtToGDPRatio,
      bucket: bucket
    };
  }

  function fundTreasuryFromBudget(st, amount, sourceAccount) {
    if (!st || !st.financeAccounts) return { ok: false, msg: 'Finance accounts not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: Treasury funding is an executive action.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, msg: 'Funding amount must be a positive finite number.' };
    }
    var t = st.financeAccounts.treasury;
    if (!t || !t.established) {
      return { ok: false, msg: 'Treasury not established. Call establishTreasury() first.' };
    }
    var src = sourceAccount || 'swf';
    // Treasury legal sources are tax revenue, debt issuance and SWF distributions.
    // Campaign/PAC money is legally firewalled and can never be used as a cash cheat.
    if (src !== 'swf') return { ok: false, msg: 'Illegal Treasury funding source: use net federal cash flow, debt issuance, or an SWF distribution — never campaign or Super PAC funds.' };
    var srcAcc = st.financeAccounts.swf;
    if (!srcAcc || !st.swf) return { ok: false, msg: 'No SWF cash account is available for a distribution.' };
    if (srcAcc.balance < amount || st.swf.cash < amount) {
      return { ok: false, msg: 'Insufficient SWF cash (need $' + round(amount, 2) + 'M, have $' + round(Math.min(srcAcc.balance, st.swf.cash), 2) + 'M).' };
    }
    // A distribution reduces both SWF cash and NAV; Treasury receives exactly
    // the same amount. No campaign balance or federal revenue is invented.
    srcAcc.balance -= amount;
    srcAcc.lifetimeOut += amount;
    st.swf.cash -= amount;
    st.swf.nav = Math.max(0, st.swf.nav - amount);
    st.swf.realizedReturns += amount;
    t.balance += amount;
    t.lifetimeIn += amount;
    var tx = {
      id: 'treasury_fund_' + (st.turn || 0) + '_' + (t.transactions ? t.transactions.length : 0),
      from: 'swf', to: 'treasury', amount: round(amount, 2),
      memo: 'SWF cash distribution to Treasury', timestamp: st.turn || 0
    };
    if (!t.transactions) t.transactions = [];
    t.transactions.push(tx);
    if (srcAcc.transactions) srcAcc.transactions.push(tx);
    st.swf.distributions.push({ turn: st.turn || 0, amount: round(amount, 2), year: st.year });
    return { ok: true, msg: 'Treasury received a $' + round(amount, 2) + 'M SWF distribution.', tx: tx, status: getTreasuryStatus(st) };
  }

  function issueTreasuryDebt(st, amount) {
    if (!st || !st.financeAccounts) return { ok: false, msg: 'Finance accounts not initialized.' };
    if (st.over) return { ok: false, msg: 'Game is over.' };
    if ((st.party && st.party.president === false) || (st.opposition && st.opposition.active)) {
      return { ok: false, msg: 'Presidency required: debt issuance is an executive action.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, msg: 'Debt issuance amount must be a positive finite number.' };
    }
    var t = st.financeAccounts.treasury;
    if (!t || !t.established) {
      return { ok: false, msg: 'Treasury not established. Call establishTreasury() first.' };
    }
    var bucket = _getAnnualBucket(st);
    if (!t.annualDebtIssued) t.annualDebtIssued = {};
    var annualIssued = t.annualDebtIssued[bucket] || 0;
    var annualCap = _TREASURY_DEFAULTS.annualDebtCap;
    if (annualIssued + amount > annualCap) {
      return {
        ok: false,
        msg: 'Annual debt-issuance scenario cap exceeded: $' + round(annualIssued + amount, 2) + 'M > $' + round(annualCap, 2) + 'M.',
        annualIssued: round(annualIssued, 2),
        annualCap: round(annualCap, 2),
        remaining: round(Math.max(0, annualCap - annualIssued), 2),
        scenarioSafeguard: 'Scenario/gameplay cap; not a real statutory debt limit.'
      };
    }
    var gdp = st.gdp_nominal || 1;
    // Authoritative federal debt is st.debt_bn ($bn). t.debtStock tracks only
    // Treasury-issued debt and must not be used for the ceiling check.
    var currentDebtBn = Number.isFinite(st.debt_bn) ? st.debt_bn : ((st.debt_gdp || 0) / 100 * gdp);
    var projectedDebtToGDP = (currentDebtBn + amount / 1000) / gdp;
    if (projectedDebtToGDP > _TREASURY_DEFAULTS.maxDebtToGDPRatio) {
      return {
        ok: false,
        msg: 'Debt-to-GDP scenario ceiling would be breached: ' + round(projectedDebtToGDP * 100, 1) + '% > ' + round(_TREASURY_DEFAULTS.maxDebtToGDPRatio * 100, 1) + '%.',
        currentDebtToGDP: round((currentDebtBn / gdp) * 100, 1),
        projectedDebtToGDP: round(projectedDebtToGDP * 100, 1),
        scenarioSafeguard: 'Scenario/gameplay ceiling; not a real statutory debt limit.'
      };
    }
    // Atomic: increase BOTH the Treasury sub-ledger and the authoritative federal
    // debt stock while crediting cash by the identical amount. Without the main
    // debt entry, borrowed cash could be converted into assets for free.
    var amountBn = amount / 1000;
    if (!Number.isFinite(st.debt_bn)) st.debt_bn = (st.debt_gdp || 0) / 100 * gdp;
    st.debt_bn += amountBn;
    st.debt_gdp = st.debt_bn / gdp * 100;
    t.debtStock += amount;
    t.balance += amount;
    t.lifetimeIn += amount;
    t.annualDebtIssued[bucket] = annualIssued + amount;
    var tx = {
      id: 'treasury_debt_' + (st.turn || 0) + '_' + (t.transactions ? t.transactions.length : 0),
      from: 'debt_issuance',
      to: 'treasury',
      amount: round(amount, 2),
      memo: 'Treasury debt issuance',
      timestamp: st.turn || 0,
      debtIncrease: round(amount, 2)
    };
    if (!t.transactions) t.transactions = [];
    t.transactions.push(tx);
    return {
      ok: true,
      msg: 'Treasury issued $' + round(amount, 2) + 'M in debt.',
      tx: tx,
      status: getTreasuryStatus(st),
      scenarioSafeguard: 'Scenario/gameplay cap; not a real statutory debt limit.'
    };
  }

  function treasuryReconcileNetCashFlow(st, netCashFlow, dtYears) {
    if (!st || !st.financeAccounts) return { ok: false, msg: 'Finance accounts not initialized.' };
    if (!Number.isFinite(netCashFlow)) {
      return { ok: false, msg: 'Net cash flow must be a finite number.' };
    }
    var t = st.financeAccounts.treasury;
    if (!t || !t.established) {
      return { ok: false, msg: 'Treasury not established. Call establishTreasury() first.' };
    }
    dtYears = dtYears || 0.25;
    // Scale net cash flow by dtYears (it is passed as an annual rate in $bn)
    var periodFlow = netCashFlow * dtYears;
    // Convert from $bn to $M for the account
    var periodFlowM = periodFlow * 1000;
    if (!Number.isFinite(periodFlowM)) {
      return { ok: false, msg: 'Scaled cash flow is non-finite.' };
    }
    t.balance += periodFlowM;
    if (periodFlowM >= 0) {
      t.lifetimeIn += periodFlowM;
    } else {
      t.lifetimeOut += (-periodFlowM);
    }
    var tx = {
      id: 'treasury_cf_' + (st.turn || 0) + '_' + (t.transactions ? t.transactions.length : 0),
      from: 'federal_budget',
      to: 'treasury',
      amount: round(periodFlowM, 2),
      memo: 'Net federal cash-flow reconciliation (annual $' + round(netCashFlow, 2) + 'bn × ' + round(dtYears, 3) + 'yr)',
      timestamp: st.turn || 0,
      netCashFlowAnnualBn: round(netCashFlow, 2),
      dtYears: round(dtYears, 3)
    };
    if (!t.transactions) t.transactions = [];
    t.transactions.push(tx);
    return {
      ok: true,
      msg: 'Treasury reconciled net cash flow: $' + round(periodFlowM, 2) + 'M (annual $' + round(netCashFlow, 2) + 'bn × ' + round(dtYears, 3) + 'yr).',
      tx: tx,
      status: getTreasuryStatus(st)
    };
  }

  /* ==========================================================================
     7) CORRUPTION / EXPOSURE / DIMINISHING RETURNS (§14, E5)
     ========================================================================== */

  function initCorruptionSystem() {
    return {
      corruption: 0,      // durable institutional condition
      heat: 0,            // recent dark-tactic intensity
      exposureRisk: 0,    // hazard derived from heat + corruption
      voterMemory: [],    // dated signed effects by bloc
      mediaTrust: 1.0,    // credibility multiplier
      institutionalIntegrity: 0.7,
      scandals: [],
      obligations: []     // active quid-pro-quo obligations
    };
  }

  function tickCorruption(st, dtYears, detRandFn) {
    if (!st || !st.corruptionSystem) return;
    var cs = st.corruptionSystem;
    var K = CORRUPTION_PARAMS;

    // Heat decay
    if (dtYears > 0) {
      cs.heat *= Math.pow(0.5, dtYears / (K.heatHalfLifeYears || 1.5));
    }

    // Exposure probability
    var lambda = (K.baseHazard || 0.02)
      + (K.heatCoefficient || 0.15) * cs.heat * cs.heat
      + (K.corruptionCoefficient || 0.08) * cs.corruption
      - (K.safeguardCoefficient || 0.10) * cs.institutionalIntegrity;
    lambda = Math.max(0, lambda);
    var pExpose = 1 - Math.exp(-lambda * dtYears);

    // Deterministic exposure check using detRand (no Math.random fallback)
    var seed = (st.scenario || 'default') + ':corruption:' + st.turn;
    var draw = detRandFn ? detRandFn(seed) : 0.5;
    if (draw < pExpose && cs.corruption > 2) {
      var severity = 5 + Math.floor(cs.corruption * 1.5) + Math.floor(cs.heat * 2);
      cs.scandals.push({
        turn: st.turn,
        year: st.year,
        severity: severity,
        corruptionAtExposure: round(cs.corruption, 2),
        heatAtExposure: round(cs.heat, 2)
      });
      if (st.legitimacy !== undefined) st.legitimacy = clamp(st.legitimacy - severity * 0.5, 0, 100);
      cs.mediaTrust = clamp(cs.mediaTrust - 0.05, 0, 1);
      cs.heat = Math.max(0, cs.heat - severity * 0.3);
    }

    // Corruption decay (slowed by active obligations)
    var obligationSlow = cs.obligations.length > 0 ? 0.3 : 1.0;
    if (dtYears > 0) {
      cs.corruption = Math.max(0, cs.corruption - 0.2 * dtYears * obligationSlow);
    }

    cs.exposureRisk = round(pExpose * 100, 2);
  }

  function addHeat(st, dose, severity) {
    if (!st || !st.corruptionSystem) return;
    var cs = st.corruptionSystem;
    cs.heat += (dose || 1) * (severity || 1);
  }

  /* ==========================================================================
     8) INFLATION-INDEXED POOLS (§7.3, E5)
     ========================================================================== */

  function computeInflationIndexedPool(poolName, baseYear, currentYear, priceIndex, basePriceIndex, realCapacityFactor, scenarioFactor) {
    var base = (POOL_BASELINES[poolName + '_annual'] || 100);
    var priceRatio = (priceIndex && basePriceIndex && basePriceIndex > 0) ? (priceIndex / basePriceIndex) : 1.0;
    var realCap = realCapacityFactor !== undefined ? realCapacityFactor : 1.0;
    var scen = scenarioFactor !== undefined ? scenarioFactor : 1.0;
    return round(base * priceRatio * realCap * scen, 2);
  }

  /* ==========================================================================
     9) BUDGET & TAX COMPUTATION (§6.1)
     ========================================================================== */

  function computeBudgetAndTax(st, fxActs, crisisOutlay, dtYears) {
    dtYears = dtYears || 0.25;
    var g = st.gdp_nominal || 14608;
    var taxState = st.taxState || initTaxState();
    var taxRev = aggregateTaxRevenue(taxState, g, st.priceIndex, 1.0);

    // Legacy budget categories
    var BUDGET = root.BUDGET_CATS || [];
    var lines = [];
    var outBn = 0, revBn = 0;

    BUDGET.forEach(function (c) {
      var mult = 1;
      if (st.budget && st.budget.mult && st.budget.mult[c.id] !== undefined) mult = st.budget.mult[c.id];
      if (st.budget && st.budget.deleted && st.budget.deleted[c.id]) mult = 0;
      var bn = c.base_bn * mult;
      if (c.locked) {
        // Interest is computed from debt
        var ic = { base: 1.5, knee: 90, slope: 0.05 };
        var rEff = ic.base + Math.max(0, (st.debt_gdp || 0) - ic.knee) * ic.slope;
        bn = (st.debt_gdp || 0) * rEff / 100 * g / 100;
      }
      outBn += bn;
      lines.push({ id: c.id, name: c.name, bn: bn, mult: mult, locked: !!c.locked });
    });

    // Act outlays from fxActs
    var actOutlayBn = (fxActs ? fxActs.outlay : 0) / 100 * g;
    outBn += actOutlayBn;

    // Crisis outlay
    var crisisBn = (crisisOutlay || 0) / 100 * g;
    outBn += crisisBn;

    // Revenue: tax baseline + act revenue additions
    revBn = taxRev.totalNetRevenue;
    var actRevAdd = (fxActs ? fxActs.revAdd : 0) / 100 * g;
    revBn += actRevAdd;

    // Tariff revenue
    var tariffRev = 0;
    if (fxActs && fxActs.tariff > 0) {
      tariffRev = Math.min(fxActs.tariff, 10) * 0.35 / 100 * g;
    }
    revBn += tariffRev;

    var deficit = outBn - revBn;

    return {
      lines: lines,
      outlays_bn: round(outBn, 1),
      revenue_bn: round(revBn, 1),
      deficit_bn: round(deficit, 1),
      taxRevenue: taxRev,
      actOutlays_bn: round(actOutlayBn, 1),
      crisis_bn: round(crisisBn, 1),
      tariffRevenue_bn: round(tariffRev, 1)
    };
  }

  /* ==========================================================================
     10) MIGRATION HELPERS
     ========================================================================== */

  function migrateState(st) {
    if (!st) return st;
    if (!st.taxState) st.taxState = initTaxState();
    if (!st.financeAccounts) st.financeAccounts = initFinanceAccounts(st.funds || 100);
    if (!st.ledger) st.ledger = initLedger();
    if (!st.conversionCooldowns) st.conversionCooldowns = initConversionCooldowns();
    if (!st.swf) st.swf = initSWF();
    if (!st.acquisitions) st.acquisitions = initAcquisitions();
    if (!st.superPACs) st.superPACs = initSuperPAC();
    if (!st.corruptionSystem) st.corruptionSystem = initCorruptionSystem();
    if (st.corruptionStock === undefined) st.corruptionStock = 0;
    if (st.exposureStock === undefined) st.exposureStock = 0;
    if (!st.conversionLog) st.conversionLog = [];
    // Migrate old cooldown format
    _migrateConversionCooldowns(st);
    // Migrate old PAC objects that lack receipt-year tracking
    if (st.superPACs && st.superPACs.committees) {
      st.superPACs.committees.forEach(_migratePAC);
    }
    // Migrate treasury account fields
    var t = st.financeAccounts && st.financeAccounts.treasury;
    if (t) {
      if (t.debtStock === undefined) t.debtStock = 0;
      if (t.annualDebtIssued === undefined) t.annualDebtIssued = {};
      if (t.established === undefined) t.established = true; // legacy saves are implicitly established
    }
    // Migrate VAT replacement state
    _initVATReplacement(st.taxState);
    return st;
  }

  return {
    // Tax
    initTaxState: initTaxState,
    computeTaxRevenue: computeTaxRevenue,
    computeVATNetRevenue: computeVATNetRevenue,
    aggregateTaxRevenue: aggregateTaxRevenue,
    applyTaxChange: applyTaxChange,

    // Ledger
    initLedger: initLedger,
    ledgerEntry: ledgerEntry,
    addLedgerEntry: addLedgerEntry,
    repealLedgerEntries: repealLedgerEntries,
    expireLedgerEntries: expireLedgerEntries,
    computeLedgerTotals: computeLedgerTotals,

    // Accounts
    initFinanceAccounts: initFinanceAccounts,
    recordTransaction: recordTransaction,

    // Conversions
    initConversionCooldowns: initConversionCooldowns,
    canConvert: canConvert,
    executeConversion: executeConversion,

    // SWF
    initSWF: initSWF,
    swfTreasuryTransfer: swfTreasuryTransfer,
    swfAssetPurchase: swfAssetPurchase,
    swfComputeReturns: swfComputeReturns,

    // Acquisitions
    initAcquisitions: initAcquisitions,
    acquireIndustry: acquireIndustry,
    reconcileAcquisitionCashFlow: reconcileAcquisitionCashFlow,

    // Super PAC
    initSuperPAC: initSuperPAC,
    createSuperPAC: createSuperPAC,
    receiveSuperPACReceipt: receiveSuperPACReceipt,
    superPACSpend: superPACSpend,
    getSuperPACReceiptCapacity: getSuperPACReceiptCapacity,

    // Treasury
    establishTreasury: establishTreasury,
    getTreasuryStatus: getTreasuryStatus,
    fundTreasuryFromBudget: fundTreasuryFromBudget,
    issueTreasuryDebt: issueTreasuryDebt,
    treasuryReconcileNetCashFlow: treasuryReconcileNetCashFlow,

    // VAT Replacement
    isVATReplacementActive: isVATReplacementActive,
    getTaxReplacementStatus: getTaxReplacementStatus,
    syncVATReplacementFromAct: syncVATReplacementFromAct,

    // Corruption
    initCorruptionSystem: initCorruptionSystem,
    tickCorruption: tickCorruption,
    addHeat: addHeat,

    // Pools
    computeInflationIndexedPool: computeInflationIndexedPool,

    // Budget & Tax
    computeBudgetAndTax: computeBudgetAndTax,

    // Migration
    migrateState: migrateState
  };
});
