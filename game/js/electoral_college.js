/* ============================================================================
   PoliSim-DBE vNext — electoral_college.js (E11)
   Presidential Electoral College (538/270), Maine/Nebraska district mode.
   D, R, or N (new party) player ballot lines; no-majority elections are resolved
   by House state delegations. House elections use 2020 apportionment (435);
   Senate elections use three classes and a persistent 100-seat membership.
   Candidate modifiers remain bounded lean/support swings. State baselines and
   the N-party support curve are explicitly stylized, not historical forecasts.
   ========================================================================== */
(function (root, factory) {
  var EC = factory(root);
  root.ELECTORAL_COLLEGE = EC;
  if (typeof module !== 'undefined' && module.exports) module.exports = EC;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, d) { var m = Math.pow(10, d || 2); return Math.round(x * m) / m; }
  function detRand(str) {
    if (root.DET_RAND && typeof root.DET_RAND.detRand === 'function') return root.DET_RAND.detRand(str);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  var TOTAL_ELECTORS = 538;
  var WIN_THRESHOLD = 270;
  var CONTINGENT_THRESHOLD = 26;
  var DISTRICT_STATES = { ME: true, NE: true };
  var HOUSE_SEATS_2020 = {
    AL:7, AK:1, AZ:9, AR:4, CA:52, CO:8, CT:5, DE:1, FL:28, GA:14,
    HI:2, ID:2, IL:17, IN:9, IA:4, KS:4, KY:6, LA:6, ME:2, MD:8,
    MA:9, MI:13, MN:8, MS:4, MO:8, MT:2, NE:3, NV:4, NH:2, NJ:12,
    NM:3, NY:26, NC:14, ND:1, OH:15, OK:5, OR:6, PA:17, RI:2, SC:7,
    SD:1, TN:9, TX:38, UT:4, VT:1, VA:11, WA:10, WV:2, WI:8, WY:1, DC:0
  };
  (function verifyHouse() {
    var sum = 0;
    Object.keys(HOUSE_SEATS_2020).forEach(function (k) { sum += HOUSE_SEATS_2020[k]; });
    if (sum !== 435) throw new Error('HOUSE_SEATS_2020 sums to ' + sum + ', expected 435');
  })();

  var SENATE_CLASSES = {
    I:   ['AZ','CA','CT','DE','FL','HI','IN','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NJ','NM','NY','ND','OH','PA','RI','TN','TX','UT','VT','VA','WA','WV','WI','WY'],
    II:  ['AL','AK','AR','CO','DE','GA','ID','IL','IA','KS','KY','LA','ME','MA','MI','MN','MS','MT','NE','NH','NJ','NM','NC','OK','OR','RI','SC','SD','TN','TX','VA','WV','WY'],
    III: ['AL','AK','AZ','AR','CA','CO','CT','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','MD','MO','NV','NH','NY','NC','ND','OH','OK','OR','PA','SC','SD','UT','VT','WA','WI']
  };
  function senateClassYear(cls, year) {
    var base = (cls === 'I') ? 2018 : (cls === 'II' ? 2020 : 2022);
    return ((year - base) % 6 === 0);
  }
  function playerParty(st) { return st && st.playerParty === 'N' ? 'N' : (st && st.playerParty === 'R' ? 'R' : 'D'); }
  function partyList(st) { return playerParty(st) === 'N' ? ['D','R','N'] : ['D','R']; }
  function candidatePair(st, office, opts) {
    var C = root.CANDIDATES;
    if (!C || typeof C.getRaceCandidates !== 'function') return null;
    return (opts && opts.persist && typeof C.prepareRaceCandidates === 'function')
      ? C.prepareRaceCandidates(st, office, st.year)
      : C.getRaceCandidates(st, office, st.year);
  }
  function candidateEdge(pair, a, b, office) {
    if (!pair || !pair[a] || !pair[b] || !root.CANDIDATES) return 0;
    return root.CANDIDATES.candidateModifier(pair[a], pair[b], office);
  }
  function getCandidateMod(st, office, year) {
    var C = root.CANDIDATES;
    if (!C || typeof C.getRaceCandidates !== 'function') return 0;
    var pair = C.getRaceCandidates(st, office, year);
    return candidateEdge(pair, 'D', 'R', office);
  }
  function winnerFromScores(scores, parties) {
    var ordered = parties.slice().sort(function (a, b) {
      var diff = (scores[b] || 0) - (scores[a] || 0);
      return Math.abs(diff) > 1e-9 ? diff : parties.indexOf(a) - parties.indexOf(b);
    });
    var margin = Math.abs((scores[ordered[0]] || 0) - (scores[ordered[1]] || 0));
    return { winner: ordered[0], margin: round(margin, 2), scores: scores };
  }

  /* A positive state lean is Democratic. D/R campaigns apply the player's
     national mood to the player's own ballot line. An N campaign is a stylized
     three-way contest: its approval/organization must overcome the stronger
     established party's local baseline; this is not a historical vote model. */
  function presidentialRace(st, stateId, approval, pair, localVariance) {
    var s = st.states[stateId];
    var base = s ? s.lean : -5;
    var sentiment = ((st.sentiment === undefined ? 50 : st.sentiment) - 50) / 10;
    var local = localVariance || 0;
    var party = playerParty(st);
    var scores, mod;
    if (party === 'N') {
      var establishment = base >= 0 ? 'D' : 'R';
      mod = candidateEdge(pair, 'N', establishment, 'president');
      var organization = clamp(((st.party && st.party.house) || 0) / 435 * 10, 0, 10);
      scores = { D: Math.max(0, base), R: Math.max(0, -base), N: 0 };
      scores.N = (approval - 50) / 4 + sentiment + organization + mod + local;
    } else {
      mod = candidateEdge(pair, 'D', 'R', 'president');
      var direction = party === 'D' ? 1 : -1;
      var total = base + direction * ((approval - 50) / 5 + sentiment) + mod + local;
      scores = { D: total, R: -total };
    }
    var out = winnerFromScores(scores, partyList(st));
    out.candidateMod = round(mod, 3);
    return out;
  }

  function statePresidentialResult(st, stateId, approval, candidateMod) {
    var pair = null;
    if (root.CANDIDATES && typeof root.CANDIDATES.getRaceCandidates === 'function') {
      pair = root.CANDIDATES.getRaceCandidates(st, 'president', st.year);
    }
    /* Backward-compatible direct helper: an explicit D/R modifier overrides the
       pair-derived value. The full runner uses presidentialRace directly. */
    if (candidateMod !== undefined && pair && pair.D && pair.R) {
      pair = Object.assign({}, pair, {
        D: Object.assign({}, pair.D), R: Object.assign({}, pair.R)
      });
      var original = candidateEdge(pair, 'D', 'R', 'president');
      var delta = candidateMod - original;
      pair.D = Object.assign({}, pair.D, { expertise: clamp(pair.D.expertise + delta / 5, 0, 1) });
    }
    var race = presidentialRace(st, stateId, approval, pair, 0);
    race.electors = st.states[stateId] ? st.states[stateId].electoralVotes : 3;
    return race;
  }

  function allocateDistrictEV(st, stateId, approval, candidateMod) {
    var s = st.states[stateId];
    if (!s) return [];
    var pair = root.CANDIDATES && root.CANDIDATES.getRaceCandidates
      ? root.CANDIDATES.getRaceCandidates(st, 'president', st.year) : null;
    var districts = HOUSE_SEATS_2020[stateId] || Math.max(0, s.electoralVotes - 2);
    var results = [];
    var statewide = presidentialRace(st, stateId, approval, pair, 0);
    results.push({ type: 'statewide', winner: statewide.winner, ev: 2, scores: statewide.scores });
    for (var d = 1; d <= districts; d++) {
      var localVar = (detRand('ec:dist:' + stateId + ':' + d + ':' + st.turn) - 0.5) * 4;
      var district = presidentialRace(st, stateId, approval, pair, localVar);
      results.push({ type: 'district', district: d, winner: district.winner, ev: 1, scores: district.scores });
    }
    return results;
  }

  function blankEV() { return { D: 0, R: 0, N: 0 }; }
  function addEV(totals, party, ev) { totals[party] = (totals[party] || 0) + ev; }

  function resolveContingentElection(st, ecResult) {
    var parties = partyList(st);
    var delegations = st.houseDelegations || null;
    var votes = { D: 0, R: 0, N: 0 };
    var details = [];
    Object.keys(st.states || {}).forEach(function (id) {
      if (id === 'DC') return; // DC has electors but no House delegation.
      var delegation = delegations && delegations[id];
      var stateResult = (ecResult.states || []).find(function (r) { return r.state === id; });
      var counts = delegation || blankEV();
      var choice;
      var method;
      if (delegation) {
        var tied = parties.slice().sort(function (a, b) { return (counts[b] || 0) - (counts[a] || 0); });
        var top = counts[tied[0]] || 0;
        var finalists = tied.filter(function (p) { return (counts[p] || 0) === top; });
        choice = finalists.length === 1 ? finalists[0]
          : (stateResult && finalists.indexOf(stateResult.winner) >= 0 ? stateResult.winner : finalists[0]);
        method = 'House delegation partisan plurality; presidential state result breaks an evenly divided delegation';
      } else {
        choice = stateResult ? stateResult.winner : 'R';
        method = 'fallback: state presidential plurality (no persisted House delegation available)';
      }
      votes[choice] = (votes[choice] || 0) + 1;
      details.push({ state: id, vote: choice, delegation: delegation ? Object.assign({}, delegation) : null, method: method });
    });
    var ranked = parties.slice().sort(function (a, b) { return (votes[b] || 0) - (votes[a] || 0); });
    var winner = votes[ranked[0]] >= CONTINGENT_THRESHOLD ? ranked[0] : null;
    return {
      type: 'house_state_delegations', votes: votes, winner: winner,
      threshold: CONTINGENT_THRESHOLD, deadlocked: !winner, states: details,
      explanation: winner
        ? 'No candidate reached 270 electoral votes; the House elected ' + winner + ' with ' + votes[winner] + ' state-delegation votes.'
        : 'No candidate reached 270 electoral votes and the House remained deadlocked below 26 state-delegation votes.'
    };
  }

  function runElectoralCollege(st, approval, opts) {
    if (!st.states) return { totalD: 0, totalR: 0, totalN: 0, totalEV: 0, winner: null, states: [] };
    var pair = candidatePair(st, 'president', opts);
    var totals = blankEV(), totalEV = 0, stateResults = [];
    Object.keys(st.states).forEach(function (id) {
      var ev = blankEV(), districts = null, race;
      if (DISTRICT_STATES[id]) {
        districts = allocateDistrictEV(st, id, approval);
        districts.forEach(function (x) { addEV(ev, x.winner, x.ev); });
        race = winnerFromScores(ev, partyList(st));
      } else {
        race = presidentialRace(st, id, approval, pair, 0);
        addEV(ev, race.winner, st.states[id].electoralVotes);
      }
      Object.keys(totals).forEach(function (p) { totals[p] += ev[p] || 0; });
      totalEV += st.states[id].electoralVotes;
      stateResults.push({
        state: id, dEV: ev.D, rEV: ev.R, nEV: ev.N,
        winner: race.winner, margin: race.margin,
        scores: race.scores, districts: districts,
        candidateMod: race.candidateMod
      });
    });
    var parties = partyList(st);
    var majority = parties.find(function (p) { return totals[p] >= WIN_THRESHOLD; });
    var exactTie = parties.length === 2 && totals.D === totals.R;
    var out = {
      totalD: totals.D, totalR: totals.R, totalN: totals.N, totalEV: totalEV,
      playerParty: playerParty(st), playerEV: totals[playerParty(st)],
      winner: majority || (exactTie ? 'TIE' : 'NO_MAJORITY'),
      resolution: 'electoral_college', threshold: WIN_THRESHOLD, states: stateResults
    };
    if (pair) {
      ['D','R','N'].forEach(function (p) { if (pair[p]) out['candidate' + p] = pair[p].id; });
      out.candidateMod = round(candidateEdge(pair, 'D', 'R', 'president'), 3);
    }
    if (!majority) {
      out.contingentElection = resolveContingentElection(st, out);
      out.winner = out.contingentElection.winner;
      out.resolution = out.contingentElection.deadlocked ? 'house_deadlock' : 'house_state_delegations';
    }
    return out;
  }

  function apportionShares(shares, parties, seats) {
    var out = blankEV(), raw = {}, fractions = [], floorTotal = 0;
    parties.forEach(function (p) {
      raw[p] = clamp(shares[p] || 0, 0, 1) * seats;
      out[p] = Math.floor(raw[p]);
      floorTotal += out[p];
      fractions.push({ party: p, frac: raw[p] - out[p] });
    });
    fractions.sort(function (a, b) { return b.frac - a.frac || parties.indexOf(a.party) - parties.indexOf(b.party); });
    var remain = seats - floorTotal;
    for (var i = 0; i < remain; i++) out[fractions[i % fractions.length].party] += 1;
    return out;
  }

  function runHouseElection(st, opts) {
    if (!st.states) return { seatsD: 218, seatsR: 217, seatsN: 0, total: 435, playerSeats: 218 };
    var approval = root.ENGINE && root.ENGINE.weightedApproval ? root.ENGINE.weightedApproval(st) : 50;
    var pair = candidatePair(st, 'house', opts);
    var candMod = candidateEdge(pair, 'D', 'R', 'house');
    var party = playerParty(st), parties = partyList(st);
    var totals = blankEV(), delegations = {}, allocations = [];
    if (party !== 'N') {
      var rawD = 0;
      Object.keys(st.states).forEach(function (id) {
        var s = st.states[id], seats = HOUSE_SEATS_2020[id];
        if (seats == null) seats = 1;
        if (!seats) return;
        var total = s.lean + (approval - 50) / 8 * (party === 'D' ? 1 : -1)
          + ((st.sentiment === undefined ? 50 : st.sentiment) - 50) / 15 + candMod;
        var dShare = clamp(0.5 + total / 20, 0, 1);
        var dSeats = seats * dShare;
        rawD += dSeats;
        allocations.push({ id: id, seats: seats, dRaw: dSeats, dFloor: Math.floor(dSeats), frac: dSeats - Math.floor(dSeats) });
      });
      var targetD = Math.round(rawD), floorD = 0;
      allocations.forEach(function (a) { floorD += a.dFloor; });
      var remainder = targetD - floorD;
      allocations.sort(function (a, b) { return b.frac - a.frac || a.id.localeCompare(b.id); });
      var step = remainder > 0 ? 1 : -1;
      for (var i = 0; i < Math.abs(remainder) && i < allocations.length; i++) {
        allocations[i].dFloor = clamp(allocations[i].dFloor + step, 0, allocations[i].seats);
      }
      allocations.forEach(function (a) {
        var d = a.dFloor, r = a.seats - d;
        totals.D += d; totals.R += r;
        delegations[a.id] = { D: d, R: r, N: 0 };
      });
    } else {
      var nD = candidateEdge(pair, 'N', 'D', 'house');
      var nR = candidateEdge(pair, 'N', 'R', 'house');
      var priorOrganization = ((st.party && st.party.house) || 0) / 435 * 0.25;
      Object.keys(st.states).forEach(function (id) {
        var seats = HOUSE_SEATS_2020[id] || 0;
        if (!seats) return;
        var base = st.states[id].lean;
        var establishment = base >= 0 ? 'D' : 'R';
        var nEdge = establishment === 'D' ? nD : nR;
        var nShare = clamp(0.02 + (approval - 50) / 100 + priorOrganization + nEdge / 20, 0, 0.85);
        var dEstablishmentShare = clamp(0.5 + base / 20, 0, 1);
        var shares = { N: nShare, D: (1 - nShare) * dEstablishmentShare, R: (1 - nShare) * (1 - dEstablishmentShare) };
        var assigned = apportionShares(shares, parties, seats);
        parties.forEach(function (p) { totals[p] += assigned[p]; });
        delegations[id] = assigned;
        allocations.push({ id: id, seats: seats, shares: shares, assigned: assigned });
      });
    }
    var out = {
      seatsD: totals.D, seatsR: totals.R, seatsN: totals.N,
      total: totals.D + totals.R + totals.N,
      playerParty: party, playerSeats: totals[party],
      delegations: delegations, allocations: allocations
    };
    if (pair) {
      ['D','R','N'].forEach(function (p) { if (pair[p]) out['candidate' + p] = pair[p].id; });
      out.candidateMod = round(candMod, 3);
    }
    return out;
  }

  function initSenateParties(st) {
    if (st.senateParties) return;
    st.senateParties = {};
    Object.keys(st.states).forEach(function (id) {
      if (id === 'DC') return; // DC has electors but no voting senators.
      var lean = st.states[id].lean;
      var first = lean + (detRand('senate:first:' + id) - 0.5) * 4 >= 0 ? 'D' : 'R';
      var second = lean + (detRand('senate:second:' + id) - 0.5) * 4 >= 0 ? 'D' : 'R';
      st.senateParties[id] = [first, second];
    });
    if (playerParty(st) === 'N' && st.party && st.party.senate > 0) {
      var ids = Object.keys(st.states);
      var idx = Math.floor(detRand('senate:new-party:' + ((st.campaign && st.campaign.seed) || st.scenario || 'seed')) * ids.length);
      st.senateParties[ids[idx]][0] = 'N';
    }
  }
  function senateSeatIndex(id, className) {
    if (className === 'I') return 0;
    if (className === 'II') return SENATE_CLASSES.I.indexOf(id) >= 0 ? 1 : 0;
    return 1;
  }

  function runSenateElection(st, opts) {
    if (!st.states) return { seatsD: 50, seatsR: 50, seatsN: 0, total: 100, classUp: null, upStates: 0 };
    initSenateParties(st);
    var className = null;
    ['I','II','III'].forEach(function (c) { if (senateClassYear(c, st.year)) className = c; });
    if (!className) return { seatsD: 50, seatsR: 50, seatsN: 0, total: 100, classUp: null, upStates: 0, playerSeats: 50 };
    var pair = candidatePair(st, 'senator', opts);
    var approval = root.ENGINE && root.ENGINE.weightedApproval ? root.ENGINE.weightedApproval(st) : 50;
    var upStates = SENATE_CLASSES[className] || [], details = [];
    upStates.forEach(function (id) {
      if (!st.states[id]) return;
      var race = presidentialRace(st, id, approval, pair, 0);
      st.senateParties[id][senateSeatIndex(id, className)] = race.winner;
      details.push({ state: id, winner: race.winner, margin: race.margin, scores: race.scores });
    });
    var totals = blankEV();
    Object.keys(st.senateParties).forEach(function (id) {
      st.senateParties[id].forEach(function (p) { totals[p] = (totals[p] || 0) + 1; });
    });
    var out = {
      seatsD: totals.D, seatsR: totals.R, seatsN: totals.N,
      total: totals.D + totals.R + totals.N,
      classUp: className, upStates: upStates.length, states: details,
      playerParty: playerParty(st), playerSeats: totals[playerParty(st)]
    };
    if (pair) {
      ['D','R','N'].forEach(function (p) { if (pair[p]) out['candidate' + p] = pair[p].id; });
      out.candidateMod = round(candidateEdge(pair, 'D', 'R', 'senator'), 3);
    }
    return out;
  }

  return {
    TOTAL_ELECTORS: TOTAL_ELECTORS,
    WIN_THRESHOLD: WIN_THRESHOLD,
    CONTINGENT_THRESHOLD: CONTINGENT_THRESHOLD,
    DISTRICT_STATES: DISTRICT_STATES,
    HOUSE_SEATS_2020: HOUSE_SEATS_2020,
    SENATE_CLASSES: SENATE_CLASSES,
    senateClassYear: senateClassYear,
    playerParty: playerParty,
    statePresidentialResult: statePresidentialResult,
    allocateDistrictEV: allocateDistrictEV,
    runElectoralCollege: runElectoralCollege,
    resolveContingentElection: resolveContingentElection,
    runHouseElection: runHouseElection,
    runSenateElection: runSenateElection,
    getCandidateMod: getCandidateMod
  };
});
