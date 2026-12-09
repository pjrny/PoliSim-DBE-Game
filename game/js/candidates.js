/* ============================================================================
   PoliSim-DBE vNext — candidates.js (E12)
   Candidate attributes including Celebrity↔Expert nominee scaling.
   - Celebrity: recognition, debate performance, media appeal
   - Expertise: policy depth, governing experience, technocratic credibility
   - Office-specific weights: president, senator, governor, house
   - Persist candidates across races and eras
   - Pure preview API (getRaceCandidates) + live persistence API (prepareRaceCandidates)
   - Deterministic seeded nominees per race/year/party
   ========================================================================== */
(function (root, factory) {
  var C = factory(root);
  root.CANDIDATES = C;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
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

  function makeCandidate(seed, opts) {
    opts = opts || {};
    var base = seed || 'candidate-default';
    // Celebrity↔Expert spectrum: 0 = pure expert, 1 = pure celebrity
    var celebrity = opts.celebrity !== undefined ? opts.celebrity : detRand('cand:celeb:' + base);
    var expertise = opts.expertise !== undefined ? opts.expertise : (1 - celebrity) * 0.8 + detRand('cand:exp:' + base) * 0.2;
    return {
      id: base,
      name: opts.name || 'Candidate ' + base.slice(-4),
      party: opts.party || 'D',
      celebrity: round(clamp(celebrity, 0, 1), 3),
      expertise: round(clamp(expertise, 0, 1), 3),
      experience: opts.experience || 0, // years in office
      recognition: round(clamp(celebrity * 0.7 + expertise * 0.3, 0, 1), 3),
      debate: round(clamp(celebrity * 0.6 + expertise * 0.4, 0, 1), 3),
      governance: round(clamp(expertise * 0.8 + celebrity * 0.2, 0, 1), 3),
      scandals: opts.scandals || 0,
      eraBorn: opts.eraBorn || 2000,
      races: [] // {office, year, result, margin}
    };
  }

  /* office-specific weights for candidate effectiveness */
  var OFFICE_WEIGHTS = {
    president: { celebrity: 0.45, expertise: 0.35, experience: 0.20 },
    senator:   { celebrity: 0.25, expertise: 0.45, experience: 0.30 },
    governor:  { celebrity: 0.30, expertise: 0.40, experience: 0.30 },
    house:     { celebrity: 0.20, expertise: 0.35, experience: 0.45 }
  };

  function candidateScore(cand, office) {
    var w = OFFICE_WEIGHTS[office] || OFFICE_WEIGHTS.president;
    var score = cand.celebrity * w.celebrity
              + cand.expertise * w.expertise
              + (clamp(cand.experience / 20, 0, 1)) * w.experience;
    // Scandal penalty
    score *= Math.max(0.3, 1 - cand.scandals * 0.15);
    return round(score, 3);
  }

  function generateNominee(seed, party, office, era) {
    var s = seed + ':' + party + ':' + office + ':' + era;
    var celeb = detRand('nom:celeb:' + s);
    var exp = detRand('nom:exp:' + s);
    var namePool = party === 'D'
      ? ['A. Patel','J. Rodriguez','M. Chen','K. Okafor','S. Williams']
      : party === 'N'
        ? ['R. Brooks','T. Rivera','L. Morgan','P. Singh','C. Jordan']
        : ['B. Anderson','C. Miller','D. Thompson','E. Jackson','F. White'];
    var nameIdx = Math.floor(detRand('nom:name:' + s) * namePool.length);
    return makeCandidate(s, {
      name: namePool[nameIdx],
      party: party,
      celebrity: celeb,
      expertise: exp,
      experience: Math.floor(detRand('nom:years:' + s) * 25),
      eraBorn: era
    });
  }

  function initCandidates(st) {
    st.candidates = {
      pool: [],
      nominees: {}, // "year:office" -> {D: cand, R: cand}
      history: []
    };
    return st;
  }

  /* ---- deterministic race key ---- */
  function raceKey(office, year) {
    return year + ':' + office;
  }

  function playerParty(st) {
    return st && st.playerParty === 'N' ? 'N' : (st && st.playerParty === 'R' ? 'R' : 'D');
  }

  function copyNominees(nominees) {
    var out = { D: nominees.D, R: nominees.R };
    if (nominees.N) out.N = nominees.N;
    return out;
  }

  /* ---- Pure: generate deterministic nominees for a race WITHOUT mutating state.
     Safe for UI previews. Returns D/R nominees and, for a new-party campaign,
     a separately seeded N nominee. ---- */
  function getRaceCandidates(st, office, year) {
    if (!st) return null;
    // If already persisted, return a shallow copy (don't let caller mutate pool)
    if (st.candidates && st.candidates.nominees) {
      var persisted = st.candidates.nominees[raceKey(office, year)];
      if (persisted && persisted.D && persisted.R && (playerParty(st) !== 'N' || persisted.N)) {
        return copyNominees(persisted);
      }
    }
    var seed = (st.campaign && st.campaign.seed) || st.scenario || 'gfc2008';
    var out = {
      D: generateNominee(seed + ':' + year, 'D', office, year),
      R: generateNominee(seed + ':' + year, 'R', office, year)
    };
    if (playerParty(st) === 'N') out.N = generateNominee(seed + ':' + year, 'N', office, year);
    return out;
  }

  /* ---- Live persistence: same as getRaceCandidates but writes to state.
     Idempotent: calling twice for the same race returns existing nominees. ---- */
  function prepareRaceCandidates(st, office, year) {
    if (!st.candidates) initCandidates(st);
    var key = raceKey(office, year);
    var existing = st.candidates.nominees[key];
    if (existing && existing.D && existing.R && (playerParty(st) !== 'N' || existing.N)) {
      return copyNominees(existing);
    }
    var pair = getRaceCandidates(st, office, year);
    if (!pair) return null;
    Object.keys(pair).forEach(function (party) {
      var cand = pair[party];
      var has = st.candidates.pool.some(function (c) { return c.id === cand.id; });
      if (!has) st.candidates.pool.push(cand);
    });
    st.candidates.nominees[key] = copyNominees(pair);
    return pair;
  }

  /* ---- Bounded candidate modifier from score differential.
     Maps (scoreD - scoreR) into a lean swing.
     Bounds chosen so candidate quality is material but never overwhelms macro/approval.
       president: ±1.5 lean points  (~≈ 1.5% two-party vote swing)
       senator:   ±1.2 lean points
       governor:  ±1.2 lean points
       house:     ±1.0 lean points  (~≈ 0.5 seat swing in a 10-seat state)
   ---- */
  function candidateModifier(candD, candR, office) {
    if (!candD || !candR) return 0;
    var sD = candidateScore(candD, office);
    var sR = candidateScore(candR, office);
    var diff = sD - sR; // typically in [-0.4, +0.4]
    var maxMod = (office === 'president') ? 1.5 : (office === 'house') ? 1.0 : 1.2;
    return clamp(diff * 2.5, -maxMod, maxMod);
  }

  /* ---- legacy wrapper (kept for backward compat) ---- */
  function nominateForRace(st, office, year, party) {
    if (!st.candidates) initCandidates(st);
    var seed = (st.campaign && st.campaign.seed) || st.scenario || 'gfc2008';
    var cand = generateNominee(seed + ':' + year, party, office, year);
    var has = st.candidates.pool.some(function (c) { return c.id === cand.id; });
    if (!has) st.candidates.pool.push(cand);
    var key = raceKey(office, year);
    if (!st.candidates.nominees[key]) st.candidates.nominees[key] = {};
    st.candidates.nominees[key][party] = cand;
    return cand;
  }

  return {
    OFFICE_WEIGHTS: OFFICE_WEIGHTS,
    makeCandidate: makeCandidate,
    candidateScore: candidateScore,
    generateNominee: generateNominee,
    initCandidates: initCandidates,
    nominateForRace: nominateForRace,
    getRaceCandidates: getRaceCandidates,
    prepareRaceCandidates: prepareRaceCandidates,
    candidateModifier: candidateModifier,
    raceKey: raceKey
  };
});
