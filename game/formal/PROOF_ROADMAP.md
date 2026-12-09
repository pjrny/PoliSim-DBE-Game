# PoliSim-DBE Lean formalization roadmap

**Status: MACHINE CHECKED FOR THE LISTED REAL-NUMBER CORE.** Lean 4.19.0 and Mathlib v4.19.0 compiled `PoliSimDBE/Core.lean` and completed `lake build` successfully on December 8, 2026. The axiom audit accepted all ten listed theorems with only `propext`, `Classical.choice`, and `Quot.sound`; no placeholders, custom axioms, unsafe declarations, or warning suppressions were found. See `verification/lean-verification.json` and the dated compile/environment/axiom logs. Runtime refinement and empirical claims remain unproven.

## 1. Claim boundary

The formal core targets mathematical invariants of an idealized real-number specification:

1. Total deficit equals primary deficit plus interest.
2. The debt update equals opening debt plus total deficit times elapsed years.
3. A nonnegative deficit over a nonnegative interval cannot reduce nominal debt; a nonpositive deficit cannot increase it.
4. Debt/GDP is nonnegative for nonnegative debt and strictly positive nominal GDP.
5. The logistic response lies strictly between zero and one, implying the authored interest-rate and growth-drag bounds.

These statements do **not** prove empirical elasticities, causal policy effects, election behavior, calibration quality, forecast accuracy, JavaScript floating-point semantics, or equivalence between the Lean definitions and the running game. Those require separate empirical or software-refinement evidence.

## 2. First verification gate — passed

The isolated Lean 4 project uses a pinned toolchain and Mathlib dependency. Both commands below were executed and returned exit code 0; the successful output is archived in `audits/2026-12-08/lean-compile.txt`. Earlier failed attempts are retained separately rather than hidden.

```bash
lake env lean PoliSimDBE/Core.lean
lake build
```

Record:

- Lean toolchain and Mathlib revisions;
- full command output and exit codes;
- SHA-256 of every Lean source and lockfile;
- any `sorry`, `axiom`, unsafe feature, or suppressed warning;
- the exact list of declarations accepted by the kernel.

A successful parse alone is insufficient. The gate passes only when the intended declarations compile without placeholders or added axioms and the output is archived with the source hash.

## 3. Specification-to-code correspondence

After the mathematical core compiles, create a conformance ledger for each definition:

| Lean definition | JavaScript location | Required correspondence test |
|---|---|---|
| `primaryDeficit` | `js/macro_v1.js:93–105` | Non-interest outlays minus revenue, in common `$bn` units |
| `totalDeficit` | `js/macro_v1.js:93–105` | Total outlays minus revenue, including interest once |
| `nextDebt` | `js/macro_v1.js:93–105`; call path in `js/engine.js` | Opening stock plus deficit times `dt`, with no duplicate interest |
| `effectiveAnnualRate` | `js/macro_v1.js:63–85` | Same sigmoid midpoint/steepness, opening-state timing, units, and bounds |
| `debtGrowthDrag` | `js/macro_v1.js:63–85` | Same sigmoid response and growth-unit convention |

Use fixed test vectors plus randomized finite test cases at quarterly, monthly, and weekly cadences. Compare floating-point output with explicit tolerances; do not claim that real-number theorems prove IEEE-754 calculations bit for bit.

## 4. Refinement options

Choose one auditable route:

- **Executable specification:** make the Lean model the reference and generate fixtures consumed by JavaScript tests.
- **Proof-oriented extraction:** define a small verified core and export or manually port it with a documented conformance suite.
- **Separation-logic / program verification:** substantially more work; only necessary if the goal is a theorem about the actual imperative JavaScript runtime rather than its equations.

The least risky initial route is a small executable specification with versioned cross-language fixtures.

## 5. Next formal modules

1. **Budget aggregation:** prove category sums, subcategory aggregation, and no double counting under explicit disjointness assumptions.
2. **Debt-ratio dynamics:** formalize the exact denominator convention and stock-flow adjustments before adding sustainability propositions.
3. **Cadence coherence:** prove conversions between weekly, monthly, and quarterly flows under the actual calendar/day-count conventions.
4. **Bounds and clamps:** specify post-clamp realized deltas so political responses consume the same capped outcome reported to users.
5. **Replay determinism:** model deterministic decision selection only after hashing, iteration order, serialization, and numeric semantics are specified.

## 6. Evidence modules Lean cannot settle

For each empirical coefficient or policy rule, maintain a separate claim package containing population, setting, intervention, comparator, outcome, unit, horizon, identification strategy, source version, transformation, uncertainty range, and transportability limitations. Use holdouts and sensitivity analysis for validation. A Lean theorem can preserve an assumed identity while the assumption itself remains empirically wrong.

## 7. Paper integration

The first verification gate has now passed. The archived v0.8.2 manuscript remains unchanged as a historical methods-review draft and must not be retroactively described as formally verified. Current compiler evidence belongs to the v0.8.3 release ledger; a future manuscript revision may cite it with the exact source hashes and scope limits.
