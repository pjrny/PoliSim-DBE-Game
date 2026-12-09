/* ============================================================================
   PoliSim-DBE vNext — Fiscal Data & Baselines (E4–E6, E13–E15)
   Tax instruments, account schemas, and baseline constants.
   Browser-global UMD + Node-compatible module.exports.
   ========================================================================== */
(function (root, factory) {
  var M = factory(root);
  root.FISCAL_DATA = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* ---- Federal tax instruments (§6.2) ----
     Each instrument has: statutory rate, base, behavioral adjustments,
     dedicated purpose linkage, and UI metadata. */
  var TAX_INSTRUMENTS = [
    {
      id: 'individual_income', name: 'Individual Income Tax',
      desc: 'Progressive federal income tax on wages, salaries, and investment income.',
      baselineRate: 0.175, // ~17.5% of GDP as effective yield
      statutoryRates: [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37],
      brackets: [0, 11600, 47150, 100525, 191950, 243725, 609350],
      editable: ['rates', 'brackets', 'deductions', 'credits'],
      baseShareOfGDP: 0.182, // gross base before deductions
      avoidanceFactor: 0.04,
      behavioralElasticity: -0.15,
      dedicated: null, // general revenue
      uiGroup: 'income'
    },
    {
      id: 'corporate_income', name: 'Corporate Income Tax',
      desc: 'Federal tax on corporate profits.',
      baselineRate: 0.21,
      statutoryRates: [0.21],
      brackets: [0],
      editable: ['rate', 'base', 'avoidance', 'swfEarmark'],
      baseShareOfGDP: 0.095,
      avoidanceFactor: 0.12,
      behavioralElasticity: -0.25,
      dedicated: null, // may be earmarked to SWF
      uiGroup: 'income'
    },
    {
      id: 'social_security', name: 'Social Security Payroll Tax',
      desc: 'OASDI payroll tax: 6.2% employer + 6.2% employee on wages up to wage base.',
      baselineRate: 0.124,
      statutoryRates: [0.124],
      brackets: [0],
      wageBase: 184500,
      editable: ['rate', 'wageBase', 'cap'],
      baseShareOfGDP: 0.35,
      avoidanceFactor: 0.02,
      behavioralElasticity: -0.05,
      dedicated: 'social_security', // linked benefit obligation
      uiGroup: 'payroll'
    },
    {
      id: 'medicare_payroll', name: 'Medicare Payroll Tax',
      desc: 'HI payroll tax: 1.45% employer + 1.45% employee, no general wage cap.',
      baselineRate: 0.029,
      statutoryRates: [0.029],
      brackets: [0],
      editable: ['rate', 'surtax'],
      baseShareOfGDP: 0.35,
      avoidanceFactor: 0.01,
      behavioralElasticity: -0.03,
      dedicated: 'medicare',
      uiGroup: 'payroll'
    },
    {
      id: 'estate_gift', name: 'Estate & Gift Tax',
      desc: 'Wealth-transfer tax on estates and lifetime gifts.',
      baselineRate: 0.40,
      topRate: 0.40,
      exclusion: 15000000,
      editable: ['rate', 'exclusion', 'stepUp'],
      baseShareOfGDP: 0.005,
      avoidanceFactor: 0.30,
      behavioralElasticity: -0.40,
      dedicated: null,
      uiGroup: 'wealth'
    },
    {
      id: 'excise', name: 'Excise & Product Taxes',
      desc: 'Per-unit and ad valorem taxes on specific goods (fuel, alcohol, tobacco, etc.).',
      baselineRate: 0.03,
      editable: ['ratesByProduct', 'newBases'],
      baseShareOfGDP: 0.08,
      avoidanceFactor: 0.15,
      behavioralElasticity: -0.30,
      dedicated: null,
      uiGroup: 'consumption'
    },
    {
      id: 'vice', name: 'Vice / Sin Taxes',
      desc: 'Taxes on legal vice activity (cannabis, gambling, etc.). Only applies to legal/taxed markets.',
      baselineRate: 0.15,
      editable: ['rate', 'base', 'enforcement'],
      baseShareOfGDP: 0.00, // starts at zero unless vice is legalized
      avoidanceFactor: 0.25, // illicit market persistence
      behavioralElasticity: -0.35,
      dedicated: null,
      uiGroup: 'consumption'
    },
    {
      id: 'sales_tax', name: 'Federal Retail Sales Tax',
      desc: 'Counterfactual broad federal sales tax (not current US baseline).',
      baselineRate: 0.00,
      editable: ['rate', 'base', 'credits', 'exemptions'],
      baseShareOfGDP: 0.40,
      avoidanceFactor: 0.08,
      behavioralElasticity: -0.20,
      dedicated: null,
      uiGroup: 'consumption'
    },
    {
      id: 'vat', name: 'Value Added Tax (VAT)',
      desc: 'Counterfederal consumption tax. Replacing income tax requires explicit lost-revenue accounting.',
      baselineRate: 0.00,
      editable: ['rate', 'base', 'credits', 'exemptions', 'replacementShare'],
      baseShareOfGDP: 0.55,
      avoidanceFactor: 0.05,
      behavioralElasticity: -0.15,
      complianceFactor: 0.90,
      transitionCostYears: 3,
      transitionCostPctOfGDP: 0.05,
      dedicated: null,
      uiGroup: 'consumption'
    },
    {
      id: 'property', name: 'Federal Property Tax',
      desc: 'Counterfactual general federal property tax (ordinary property tax is state/local).',
      baselineRate: 0.00,
      editable: ['rate', 'base', 'exemptions'],
      baseShareOfGDP: 0.60,
      avoidanceFactor: 0.10,
      behavioralElasticity: -0.10,
      dedicated: null,
      uiGroup: 'wealth'
    }
  ];

  var TAX_MAP = {};
  TAX_INSTRUMENTS.forEach(function (t) { TAX_MAP[t.id] = t; });

  /* ---- Five money/power accounts (§7.1) ---- */
  var ACCOUNT_DEFS = {
    campaign: {
      id: 'campaign', name: 'Campaign / Party Funds',
      desc: 'Candidate and party committee funds. Regulated contributions only.',
      legalSources: ['individual_donations', 'party_transfers', 'fundraising_events'],
      illegalSources: ['treasury_direct', 'swf_direct', 'superpac_coordination'],
      starting_US: 100, // $M
      inflationIndexed: true
    },
    superpac: {
      id: 'superpac', name: 'Super PAC / Independent Expenditure',
      desc: 'Independent-expenditure-only committees. Unlimited contributions, no candidate coordination.',
      legalSources: ['corporate', 'union', 'individual_unlimited', 'dark_money'],
      illegalSources: ['treasury_direct', 'swf_direct', 'candidate_coordination'],
      starting_US: 0, // $M — zero in ordinary US scenarios
      inflationIndexed: true,
      coordinationFirewall: true
    },
    treasury: {
      id: 'treasury', name: 'Federal Treasury',
      desc: 'Federal cash flows: receipts, outlays, deficit, debt service.',
      legalSources: ['tax_revenue', 'debt_issuance', 'swf_distributions'],
      illegalSources: ['campaign_direct', 'superpac_direct'],
      starting_US: 0, // flows only, no stock
      inflationIndexed: false
    },
    swf: {
      id: 'swf', name: 'Sovereign Wealth Fund',
      desc: 'Public investment fund. Cash, principal, NAV, returns, distributions.',
      legalSources: ['treasury_transfers', 'corporate_tax_earmark', 'retained_returns'],
      illegalSources: ['campaign_direct', 'superpac_direct', 'treasury_backdoor'],
      starting_US: 0, // zero in ordinary US scenarios
      inflationIndexed: false
    },
    influence: {
      id: 'influence', name: 'Political Capital / Influence',
      desc: 'Political capital for governing actions and influence for ACTUAL-track nudges.',
      legalSources: ['party_regen', 'grassroots_conversion', 'coalition_brokerage'],
      illegalSources: ['treasury_direct', 'paid_votes'],
      starting_US: 100, // PC points
      inflationIndexed: false
    }
  };

  /* ---- Conversion actions (§7.1) ----
     Each declares: debit account, credit account, limits, cooldown, leakage,
     corruption/exposure risk, and annual capacity. */
  var CONVERSION_ACTIONS = {
    coalition_broker: {
      id: 'coalition_broker', name: 'Broker Governing Coalition',
      debit: { account: 'influence', amount: 15 },
      credit: { account: 'influence', kind: 'dated_congressional_support' },
      limits: { cooldownTurns: 4, maxPerYear: 3, partnerIdeologyReq: true },
      leakage: 0.20,
      corruptionRisk: 0.0,
      exposureRisk: 0.05,
      legal: true
    },
    fundraiser_callin: {
      id: 'fundraiser_callin', name: 'Call in Favors for Fundraiser',
      debit: { account: 'influence', amount: 10 },
      credit: { account: 'campaign', amountRange: [8, 20] },
      limits: { cooldownTurns: 3, maxPerYear: 6, donorPoolFactor: true },
      leakage: 0.25,
      corruptionRisk: 0.1,
      exposureRisk: 0.10,
      legal: true
    },
    access_for_contribution: {
      id: 'access_for_contribution', name: 'Access-for-Contribution Deal',
      debit: { account: 'influence', amount: 12 },
      credit: { account: 'superpac', amountRange: [15, 40] },
      limits: { cooldownTurns: 4, maxPerYear: 4, quidProQuo: true },
      leakage: 0.30,
      corruptionRisk: 0.3,
      exposureRisk: 0.25,
      legal: false // explicitly illegal / high-risk
    },
    paid_grassroots: {
      id: 'paid_grassroots', name: 'Paid Grassroots Organization',
      debit: { account: 'campaign', amount: 12 },
      credit: { account: 'influence', amountRange: [5, 12] },
      limits: { cooldownTurns: 3, maxPerYear: 5, diminishingReturns: true },
      leakage: 0.35,
      corruptionRisk: 0.0,
      exposureRisk: 0.0,
      legal: true
    },
    opposition_campaign: {
      id: 'opposition_campaign', name: 'Opposition Institutional Campaign',
      debit: { account: 'influence', amount: 8 },
      debit2: { account: 'campaign', amount: 10 },
      credit: { account: 'influence', kind: 'institutional_influence' },
      limits: { cooldownTurns: 4, maxPerYear: 4, oppositionOnly: true },
      leakage: 0.20,
      corruptionRisk: 0.0,
      exposureRisk: 0.05,
      legal: true
    },
    independent_advocacy: {
      id: 'independent_advocacy', name: 'Independent Advocacy Spend',
      debit: { account: 'superpac', amount: 15 },
      credit: { account: 'influence', kind: 'issue_awareness' },
      limits: { cooldownTurns: 2, maxPerYear: 8, noCoordination: true },
      leakage: 0.40,
      corruptionRisk: 0.0,
      exposureRisk: 0.05,
      legal: true
    }
  };

  /* ---- SWF draw policies (§8.2) ---- */
  var SWF_POLICIES = {
    norway: { name: 'Norwegian Rule', realReturnAnchor: 0.03, smoothingYears: 0, requiresApproval: true },
    alaska: { name: 'Alaska POMV', pctOfMarketValue: 0.05, smoothingYears: 5, requiresApproval: true },
    none: { name: 'No Distribution', realReturnAnchor: 0, smoothingYears: 0, requiresApproval: false }
  };

  /* ---- Acquisition schema (§8.3) ---- */
  var ACQUISITION_TYPES = {
    market_purchase: { name: 'Market Purchase', pcCost: 5, legitimacyCost: 0, compensation: 1.0 },
    negotiated: { name: 'Negotiated Takeover', pcCost: 8, legitimacyCost: 1, compensation: 1.15 },
    eminent_domain: { name: 'Eminent Domain / Nationalization', pcCost: 20, legitimacyCost: 5, compensation: 0.85 },
    ppp: { name: 'Public-Private Partnership', pcCost: 3, legitimacyCost: 0, compensation: 0.5 }
  };

  /* ---- Inflation-indexed pools (§7.3) ---- */
  var POOL_BASELINES = {
    donor_annual: 200, // $M base annual donor pool
    lobby_annual: 80,  // $M base annual lobby pool
    courtship_annual: 50 // $M base annual courtship pool
  };

  /* ---- Corruption/exposure parameters (§14) ---- */
  var CORRUPTION_PARAMS = {
    heatHalfLifeYears: 1.5,
    baseHazard: 0.02,
    heatCoefficient: 0.15,
    corruptionCoefficient: 0.08,
    safeguardCoefficient: 0.10,
    saturationDose: 5,
    repeatDecayBase: 0.85
  };

  /* ---- Fiscal gameplay safeguards (scenario caps, not real law) ---- */
  var FISCAL_SAFEGUARDS = {
    superpac: {
      // Scenario/gameplay caps for independent-expenditure committees.
      // These are NOT real US legal limits; they prevent unlimited-money
      // exploits via repeated clicking in the simulation.
      annualCapPerCommittee: 250, // $M per committee per calendar year
      perReceiptCap: 100, // $M per individual receipt
      sourceMultipliers: {
        corporate: 1.0,
        union: 0.8,
        individual_unlimited: 1.0,
        dark_money: 1.5,
        itemized_donors: 1.0,
        default: 1.0
      }
    },
    treasury: {
      // Scenario/gameplay cap on annual debt issuance.
      // NOT a real statutory debt limit; prevents free-money cheat.
      annualDebtIssuanceCap: 500000, // $M = $500B per calendar year
      maxDebtToGDPRatio: 2.5 // 250% of GDP hard gameplay ceiling
    },
    vat: {
      // Explicit rate mapping from Act slider (0-100) to VAT statutory rate.
      // Linear: slider 0 -> 0%, slider 100 -> 25%.
      // At slider 10 the rate is 2.5%; at 100 it is 25%.
      ratePerSliderPoint: 0.0025
    }
  };

  return {
    TAX_INSTRUMENTS: TAX_INSTRUMENTS,
    TAX_MAP: TAX_MAP,
    ACCOUNT_DEFS: ACCOUNT_DEFS,
    CONVERSION_ACTIONS: CONVERSION_ACTIONS,
    SWF_POLICIES: SWF_POLICIES,
    ACQUISITION_TYPES: ACQUISITION_TYPES,
    POOL_BASELINES: POOL_BASELINES,
    CORRUPTION_PARAMS: CORRUPTION_PARAMS,
    FISCAL_SAFEGUARDS: FISCAL_SAFEGUARDS,
    // FY2025 calibration anchors from §6.2
    FY2025_RECEIPTS: {
      total: 5234.617,
      individual_income: 2656.044,
      corporate_income: 452.089,
      social_insurance: 1748.294,
      excise: 105.937,
      estate_gift: 29.462,
      customs: 194.866
    }
  };
});
