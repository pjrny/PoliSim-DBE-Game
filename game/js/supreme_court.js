/* ============================================================================
   PoliSim-DBE vNext — supreme_court.js (E12)
   Nine-seat Supreme Court with appointment provenance, deterministic per-justice
   votes, one annual docket, and bounded live political effects.
   Historical justices are a 2008 seed; later rulings are counterfactual model
   output, not predictions or descriptions of actual cases.
   ========================================================================== */
(function (root, factory) {
  var SC = factory(root);
  root.SUPREME_COURT = SC;
  if (typeof module !== 'undefined' && module.exports) module.exports = SC;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }
  function detRand(str) {
    if (root.DET_RAND && typeof root.DET_RAND.detRand === 'function') return root.DET_RAND.detRand(str);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0; h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h ^= h >>> 0;
    return (h >>> 0) / 4294967296;
  }

  var COURT_SIZE = 9;
  var NOMINATION_PC = 10;
  var HISTORICAL_JUSTICES_2008 = [
    { name: 'John Roberts', appointedBy: 'R', year: 2005, ideology: 0.65 },
    { name: 'John Paul Stevens', appointedBy: 'R', year: 1975, ideology: 0.25 },
    { name: 'Antonin Scalia', appointedBy: 'R', year: 1986, ideology: 0.80 },
    { name: 'Anthony Kennedy', appointedBy: 'R', year: 1988, ideology: 0.55 },
    { name: 'David Souter', appointedBy: 'R', year: 1990, ideology: 0.30 },
    { name: 'Clarence Thomas', appointedBy: 'R', year: 1991, ideology: 0.85 },
    { name: 'Ruth Bader Ginsburg', appointedBy: 'D', year: 1993, ideology: 0.15 },
    { name: 'Stephen Breyer', appointedBy: 'D', year: 1994, ideology: 0.20 },
    { name: 'Samuel Alito', appointedBy: 'R', year: 2006, ideology: 0.75 }
  ];

  /* Bounded annual political consequences. These are authored model elasticities,
     not empirical estimates. The actual vote tally and provenance are recorded. */
  var DOCKET = [
    { id: 'campaign_finance', name: 'Campaign finance & independent expenditures',
      liberal: { sentiment: 0.4, approval: { youth: 0.4, capitalists: -0.5 }, modifiers: { superPACReceipts: 0.90 } },
      conservative: { sentiment: -0.4, approval: { youth: -0.4, capitalists: 0.8 }, modifiers: { superPACReceipts: 1.15 } } },
    { id: 'voting_rights', name: 'Voting rights & election administration',
      liberal: { legitimacy: 0.5, approval: { immigrants: 0.8, youth: 0.4 } },
      conservative: { legitimacy: -0.3, approval: { immigrants: -0.6, religious: 0.3 } } },
    { id: 'healthcare', name: 'Healthcare Act judicial review',
      liberal: { sentiment: 0.3, approval: { workers: 0.6, seniors: 0.4 } },
      conservative: { sentiment: -0.2, approval: { workers: -0.4, capitalists: 0.4 } } },
    { id: 'climate_regulation', name: 'Environmental regulation & federal authority',
      liberal: { sentiment: 0.2, approval: { youth: 0.7, capitalists: -0.3 } },
      conservative: { sentiment: -0.2, approval: { youth: -0.5, capitalists: 0.5 } } },
    { id: 'labor_rights', name: 'Labor rights & collective bargaining',
      liberal: { approval: { workers: 0.8, capitalists: -0.4 } },
      conservative: { approval: { workers: -0.6, capitalists: 0.5 } } },
    { id: 'executive_power', name: 'Executive power & administrative discretion',
      liberal: { legitimacy: 0.2, approval: { technocrats: 0.4, religious: -0.2 } },
      conservative: { legitimacy: -0.2, approval: { technocrats: -0.3, religious: 0.3 } } }
  ];

  function makeJustice(name, appointedBy, year, ideology) {
    return { name: name, appointedBy: appointedBy, year: year,
      ideology: clamp(ideology === undefined ? 0.5 : ideology, 0, 1),
      ageAtAppointment: 50, retired: false, retirementYear: null };
  }

  function initCourt(st) {
    st.supremeCourt = {
      justices: HISTORICAL_JUSTICES_2008.map(function (j) { return makeJustice(j.name, j.appointedBy, j.year, j.ideology); }),
      vacancies: [], appointments: [], cases: [], lastDocketYear: null,
      modifiers: { superPACReceipts: 1 }
    };
    return st;
  }

  function migrateCourt(st) {
    if (!st.supremeCourt) initCourt(st);
    var c = st.supremeCourt;
    if (!Array.isArray(c.justices)) c.justices = [];
    if (!Array.isArray(c.vacancies)) c.vacancies = [];
    if (!Array.isArray(c.appointments)) c.appointments = [];
    if (!Array.isArray(c.cases)) c.cases = [];
    if (!c.modifiers) c.modifiers = { superPACReceipts: 1 };
    if (c.lastDocketYear === undefined) c.lastDocketYear = null;
    return c;
  }

  function courtIdeology(st) {
    if (!st.supremeCourt) return 0.5;
    var active = st.supremeCourt.justices.filter(function (j) { return !j.retired; });
    if (!active.length) return 0.5;
    return active.reduce(function (a, j) { return a + j.ideology; }, 0) / active.length;
  }

  function nominateJustice(st, name, party) {
    var court = migrateCourt(st);
    name = String(name || '').trim();
    party = String(party || '').toUpperCase();
    if (!name) return { ok: false, msg: 'A nominee name is required.' };
    if (party !== 'D' && party !== 'R' && party !== 'N') return { ok: false, msg: 'Appointing party must be D, R, or N.' };
    if (st.party && st.party.president === false) return { ok: false, msg: 'Only the party holding the presidency can nominate a justice.' };
    if ((st.pc === undefined ? NOMINATION_PC : st.pc) < NOMINATION_PC) return { ok: false, msg: 'Not enough PC (need ' + NOMINATION_PC + ').' };
    var active = court.justices.filter(function (j) { return !j.retired; });
    if (active.length >= COURT_SIZE) return { ok: false, msg: 'Court is already at ' + COURT_SIZE + ' active justices.' };
    if (court.justices.length >= COURT_SIZE) {
      var retiredIdx = -1;
      for (var i = 0; i < court.justices.length; i++) if (court.justices[i].retired) { retiredIdx = i; break; }
      if (retiredIdx < 0) return { ok: false, msg: 'Court is at ' + COURT_SIZE + ' with no recorded vacancy.' };
      court.justices.splice(retiredIdx, 1);
    }
    var seed = (st.campaign && st.campaign.seed) || st.scenario || 'gfc2008';
    var ideology;
    if (party === 'D') ideology = detRand('court:ideo:' + name + ':' + seed) * 0.35;
    else if (party === 'R') ideology = 0.65 + detRand('court:ideo:' + name + ':' + seed) * 0.35;
    else ideology = 0.35 + detRand('court:ideo:' + name + ':' + seed) * 0.30;
    var justice = makeJustice(name, party, st.year, ideology);
    court.justices.push(justice);
    court.appointments.push({ year: st.year, name: name, appointedBy: party, confirmed: true, ideology: round(ideology, 3), pc: NOMINATION_PC });
    court.vacancies = court.vacancies.filter(function (v) { return !v.filled; }).slice(1);
    if (st.pc !== undefined) st.pc -= NOMINATION_PC;
    if (st.pendingLog) st.pendingLog.push('Supreme Court: ' + name + ' appointed by the ' + party + ' administration (' + st.year + ', −' + NOMINATION_PC + ' PC). Future votes use the nominee’s ideology and provenance.');
    return { ok: true, msg: name + ' appointed to the Supreme Court (−' + NOMINATION_PC + ' PC).', justice: justice };
  }

  function retireJustice(st, justiceName) {
    var court = migrateCourt(st);
    var j = court.justices.find(function (x) { return x.name === justiceName && !x.retired; });
    if (!j) return { ok: false, msg: 'Active justice not found.' };
    j.retired = true; j.retirementYear = st.year;
    court.vacancies.push({ opened: st.year, reason: 'retirement', formerJustice: justiceName, filled: false });
    if (st.pendingLog) st.pendingLog.push('Supreme Court vacancy: Justice ' + justiceName + ' retired (' + st.year + ').');
    return { ok: true, msg: justiceName + ' retired; a nomination is now available to the presidential party.' };
  }

  function docketTopic(st, topic) {
    if (topic) {
      var explicit = DOCKET.find(function (d) { return d.id === topic; });
      if (explicit) return explicit;
      return { id: String(topic), name: String(topic).replace(/_/g, ' '), liberal: {}, conservative: {} };
    }
    var seed = (st.campaign && st.campaign.seed) || st.scenario || 'gfc2008';
    return DOCKET[Math.floor(detRand('court:docket:' + st.year + ':' + seed) * DOCKET.length)];
  }

  function generateCase(st, topic) {
    var court = migrateCourt(st);
    var active = court.justices.filter(function (j) { return !j.retired; });
    if (active.length < 5) return null;
    var docket = docketTopic(st, topic);
    var duplicate = court.cases.find(function (c) { return c.year === st.year && c.topic === docket.id; });
    if (duplicate) return duplicate;
    var seed = (st.campaign && st.campaign.seed) || st.scenario || 'gfc2008';
    var votes = active.map(function (j) {
      /* Ideology is the justice-level causal input; appointedBy remains visible
         provenance rather than an extra hidden vote bonus. */
      var pConservative = clamp(0.08 + 0.84 * j.ideology, 0.05, 0.95);
      var conservative = detRand('case:vote:' + docket.id + ':' + st.year + ':' + seed + ':' + j.name) < pConservative;
      return { name: j.name, appointedBy: j.appointedBy, ideology: round(j.ideology, 3), vote: conservative ? 'conservative' : 'liberal' };
    });
    var conservativeVotes = votes.filter(function (v) { return v.vote === 'conservative'; }).length;
    var liberalVotes = votes.length - conservativeVotes;
    var tied = conservativeVotes === liberalVotes;
    var ruling = tied ? 'no_precedent' : (conservativeVotes > liberalVotes ? 'conservative' : 'liberal');
    var majority = tied ? Math.max(conservativeVotes, liberalVotes) : Math.max(conservativeVotes, liberalVotes);
    var majorityVotes = votes.filter(function (v) { return v.vote === ruling; });
    var majorityD = majorityVotes.filter(function (v) { return v.appointedBy === 'D'; }).length;
    var majorityR = majorityVotes.filter(function (v) { return v.appointedBy === 'R'; }).length;
    var majorityN = majorityVotes.filter(function (v) { return v.appointedBy === 'N'; }).length;
    var provenanceLine = majorityD + ' D-appointed / ' + majorityR + ' R-appointed';
    if (majorityN) provenanceLine += ' / ' + majorityN + ' N-appointed';
    var c = {
      year: st.year, turn: st.turn, topic: docket.id, title: docket.name, ruling: ruling,
      majority: tied ? null : majority, minority: tied ? null : active.length - majority,
      conservativeVotes: conservativeVotes, liberalVotes: liberalVotes, votes: votes,
      determinants: { meanIdeology: round(courtIdeology(st), 3), activeJustices: active.length,
        majorityDAppointed: majorityD, majorityRAppointed: majorityR, majorityNAppointed: majorityN },
      effectsApplied: false, effects: null,
      explanation: tied ? active.length + '-justice tie: lower ruling stands; no national model effect.'
        : majority + '–' + (active.length - majority) + ' ' + ruling + ' ruling; majority provenance: ' + provenanceLine + '.'
    };
    court.cases.push(c);
    return c;
  }

  function applyCaseEffects(st, c) {
    if (!c || c.effectsApplied || c.ruling === 'no_precedent') return c;
    var docket = docketTopic(st, c.topic);
    var spec = docket[c.ruling] || {};
    var applied = { sentiment: 0, legitimacy: 0, approval: {}, modifiers: {} };
    if (spec.sentiment && st.sentiment !== undefined) {
      var beforeS = st.sentiment; st.sentiment = clamp(st.sentiment + spec.sentiment, 0, 100);
      applied.sentiment = round(st.sentiment - beforeS, 3);
    }
    if (spec.legitimacy && st.legitimacy !== undefined) {
      var beforeL = st.legitimacy; st.legitimacy = clamp(st.legitimacy + spec.legitimacy, 0, 100);
      applied.legitimacy = round(st.legitimacy - beforeL, 3);
    }
    Object.keys(spec.approval || {}).forEach(function (g) {
      if (!st.approval || st.approval[g] === undefined) return;
      var before = st.approval[g]; st.approval[g] = clamp(before + spec.approval[g], 0, 100);
      applied.approval[g] = round(st.approval[g] - before, 3);
    });
    var court = migrateCourt(st);
    Object.keys(spec.modifiers || {}).forEach(function (k) {
      court.modifiers[k] = spec.modifiers[k]; applied.modifiers[k] = spec.modifiers[k];
    });
    c.effects = applied; c.effectsApplied = true;
    return c;
  }

  function decideCase(st, topic) {
    var c = generateCase(st, topic);
    if (!c) return null;
    applyCaseEffects(st, c);
    return c;
  }

  /* One annual counterfactual docket, resolved on the first period whose end
     reaches 1 July. The year key prevents weekly/monthly duplicate rulings. */
  function tickCourt(st, items) {
    var court = migrateCourt(st);
    if (court.lastDocketYear === st.year) return null;
    var periodEnd = st.currentPeriod && st.currentPeriod.periodEnd;
    if (periodEnd) {
      var yearEndThreshold = st.year + '-07-01';
      if (String(periodEnd).slice(0, 10) < yearEndThreshold) return null;
    } else if (st.quarter < 3) return null;
    var c = decideCase(st);
    court.lastDocketYear = st.year;
    if (c) {
      var line = '⚖️ SUPREME COURT ' + st.year + ' — ' + c.title + ': ' + c.explanation;
      if (items) items.push(line);
      if (st.pendingNews) st.pendingNews.push({ lane: 'alert', text: line });
    }
    return c;
  }

  return {
    COURT_SIZE: COURT_SIZE, NOMINATION_PC: NOMINATION_PC, DOCKET: DOCKET,
    HISTORICAL_JUSTICES_2008: HISTORICAL_JUSTICES_2008,
    initCourt: initCourt, migrateCourt: migrateCourt, courtIdeology: courtIdeology,
    nominateJustice: nominateJustice, retireJustice: retireJustice,
    generateCase: generateCase, applyCaseEffects: applyCaseEffects,
    decideCase: decideCase, tickCourt: tickCourt, makeJustice: makeJustice
  };
});
