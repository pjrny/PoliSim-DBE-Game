/* ============================================================================
   PoliSim-DBE vNext — macro_v1.js
   Cadence-invariant macro mechanics: labor-market process, nominal debt stock,
   smooth interest-rate / debt-feedback model, and primary/total deficit separation.

   All updates receive ctx = { dtYears, periodStart, periodEnd } and never infer
   duration from turn count.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.MACRO_V1 = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var TK = root.TIME_KERNEL;

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }

  /* ---- labor-market process (replaces 3% hard floor) ----
     du/dt = -okunGap * (realGrowth - potentialGrowth)
           + laborReversion * (naturalUnemployment - unemployment)
           + datedLaborShocks
           + policyEffects
     When unemployment stays below natural, wage/price pressure feeds back into
     inflation and potential growth.  */
  var LABOR = {
    okunGap: 0.4,              // annual: 1pp growth gap → 0.4pp unemployment change
    laborReversion: 0.3,       // annual mean-reversion speed toward natural
    naturalUnemployment: 5.0,  // slow-moving institutional baseline
    overheatInflationBump: 0.15, // extra inflation per pp below natural
    overheatPotentialDrag: 0.05, // potential growth drag per pp below natural
    numericalGuard: 0.3        // prevent negative unemployment; not a normal attractor
  };

  function laborMarketUpdate(u, g, gStar, dt, shocks, policyU) {
    shocks = shocks || 0;
    policyU = policyU || 0;
    var du = -LABOR.okunGap * (g - gStar) * dt
           + LABOR.laborReversion * (LABOR.naturalUnemployment - u) * dt
           + shocks * dt
           + policyU * dt;
    var uNext = u + du;
    // numerical guard only — never the normal attractor
    uNext = Math.max(LABOR.numericalGuard, uNext);
    return uNext;
  }

  function overheatFeedback(u, gStar) {
    // returns { inflationBump, potentialDrag } when u < natural
    var gap = LABOR.naturalUnemployment - u;
    if (gap <= 0) return { inflationBump: 0, potentialDrag: 0 };
    return {
      inflationBump: LABOR.overheatInflationBump * gap,
      potentialDrag: LABOR.overheatPotentialDrag * gap
    };
  }

  /* ---- smooth debt-feedback model (replaces abrupt >90 knee) ----
     Effective interest rate = riskFree + termPremium + sovereignRiskPremium
     sovereignRiskPremium is a smooth sigmoid of debt/GDP, not an abrupt knee.  */
  var DEBT = {
    riskFree: 1.5,        // % annual
    termPremium: 1.0,     // % annual
    sigmoidMid: 90,       // debt/GDP where risk premium is half max
    sigmoidSteep: 0.08,   // slope parameter
    maxRiskPremium: 3.5,  // % annual at extreme debt
    debtDragMax: 1.5,     // max pp growth drag from debt
    dragMid: 100,         // debt/GDP where drag is half max
    dragSteep: 0.06
  };

  function sigmoid(x, mid, steep) {
    return 1 / (1 + Math.exp(-steep * (x - mid)));
  }

  function effectiveInterestRate(debtToGDP) {
    var sr = DEBT.maxRiskPremium * sigmoid(debtToGDP, DEBT.sigmoidMid, DEBT.sigmoidSteep);
    return DEBT.riskFree + DEBT.termPremium + sr;
  }

  function debtGrowthDrag(debtToGDP) {
    return DEBT.debtDragMax * sigmoid(debtToGDP, DEBT.dragMid, DEBT.dragSteep);
  }

  /* ---- nominal debt stock identity ----
     primaryDeficit = nonInterestOutlays - revenue
     interestOutlay = rEff * openingDebt
     totalDeficit   = primaryDeficit + interestOutlay
     debt(t+dt)     = debt(t) + totalDeficit * dt
     debtToGDP      = 100 * debt / nominalGDP  */
  function debtStockUpdate(debtBn, gdpNominal, outlaysBn, revenueBn, interestBn, dt) {
    var primaryDeficit = (outlaysBn - interestBn) - revenueBn;
    var totalDeficit = outlaysBn - revenueBn; // = primaryDeficit + interestBn
    var debtNext = debtBn + totalDeficit * dt;
    var debtToGDP = gdpNominal > 0 ? 100 * debtNext / gdpNominal : 0;
    return {
      debtBn: debtNext,
      debtToGDP: debtToGDP,
      primaryDeficit: primaryDeficit,
      totalDeficit: totalDeficit,
      interestBn: interestBn
    };
  }

  /* ---- growth decomposition helper ----
     Returns signed contributions for attribution logging.  */
  function growthComponents(gStar, demand, tariffDrag, debtDrag, gapBoost, shock, overheatDrag) {
    return {
      potential: gStar,
      domesticDemand: demand,
      externalDemand: -tariffDrag, // tariff drag is external-demand leakage
      supplyProductivity: 0,       // filled by caller if they model it separately
      financialConditions: -debtDrag,
      datedShocks: shock,
      overheatDrag: -(overheatDrag || 0),
      residual: 0                  // explicit bounded residual for calibration
    };
  }

  /* ---- crisis risk at extreme debt (replaces 250% hard cap) ----
     Returns a crisis hazard probability that can trigger events, NOT a clamp.  */
  function debtCrisisHazard(debtToGDP, investorConfidence) {
    investorConfidence = investorConfidence || 50;
    // hazard rises smoothly above 150%; investor confidence dampens it
    var base = sigmoid(debtToGDP, 150, 0.03);
    var dampen = clamp(investorConfidence / 100, 0.2, 1.0);
    return base * (1 - dampen * 0.5);
  }

  /* ---- inflation target with mean reversion ---- */
  function inflationTarget(baseTarget, growth, gStar, tariff, overheatBump, extra) {
    return baseTarget
      + 0.25 * (growth - gStar)
      + 0.04 * tariff
      + (overheatBump || 0)
      + (extra || 0);
  }

  function inflationUpdate(current, target, dt) {
    // quarterly a=0.25 → kappa ≈ 1.149/year
    var kappa = TK ? TK.quarterlyToAnnualKappa(0.25) : 1.149;
    return TK ? TK.meanReversion(current, target, kappa, dt)
              : current + 0.25 * (target - current) * dt * 4;
  }

  /* ---- GDP compounding (annualized rate, not quarterly division) ---- */
  function gdpLevelUpdate(gdpLevel, growthPct, dt) {
    // x *= exp(log1p(r) * dt)
    return TK ? TK.compoundAnnualized(growthPct, dt) * gdpLevel
              : gdpLevel * (1 + growthPct / 100 * dt);
  }

  /* ---- price-index compounding ---- */
  function priceIndexUpdate(priceIndex, inflationPct, dt) {
    return TK ? TK.compoundAnnualized(inflationPct, dt) * priceIndex
              : priceIndex * (1 + inflationPct / 100 * dt);
  }

  return {
    LABOR: LABOR,
    DEBT: DEBT,
    laborMarketUpdate: laborMarketUpdate,
    overheatFeedback: overheatFeedback,
    effectiveInterestRate: effectiveInterestRate,
    debtGrowthDrag: debtGrowthDrag,
    debtStockUpdate: debtStockUpdate,
    growthComponents: growthComponents,
    debtCrisisHazard: debtCrisisHazard,
    inflationTarget: inflationTarget,
    inflationUpdate: inflationUpdate,
    gdpLevelUpdate: gdpLevelUpdate,
    priceIndexUpdate: priceIndexUpdate,
    sigmoid: sigmoid,
    clamp: clamp,
    round: round
  };
});
