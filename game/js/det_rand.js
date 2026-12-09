/* ============================================================================
   PoliSim-DBE vNext — det_rand.js
   Shared deterministic pseudo-random generator (FNV-1a → xorshift).
   Identical byte-for-byte to engine.js detRand and personas.js fallback.
   Seed string in → uniform [0,1) float out. Same seed ⇒ same output.
   No Math.random() anywhere in gameplay.
   ========================================================================== */
(function (root, factory) {
  var D = factory(root);
  root.DET_RAND = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function detRand(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }

  /* integer in [lo, hi) from a seed string */
  function detRandInt(str, lo, hi) {
    return lo + Math.floor(detRand(str) * (hi - lo));
  }

  /* uniform float in [lo, hi) from a seed string */
  function detRandFloat(str, lo, hi) {
    return lo + detRand(str) * (hi - lo);
  }

  return {
    detRand: detRand,
    detRandInt: detRandInt,
    detRandFloat: detRandFloat
  };
});
