# PoliSim-DBE next-version roadmap

**Release context:** v0.8.3 audit handoff, December 8, 2026. This is a prioritized research and engineering plan, not a promise of dates or outcomes. Every mechanics proposal remains on a non-`main` branch until its evidence and human review gates pass.

## v0.8.3 — auditable release handoff

- Synchronize the recovered playable game and Observatory rather than treating the older `main` tree as current.
- Correct the Freedom Dividend description: its legacy path adds outlays but does not automatically enact a VAT or add offsetting revenue. Tax Reform remains a separate, testable decision.
- Apply the homelessness reduction floor before deriving voter and sentiment responses from realized changes.
- Make campaign tests portable; compare captured floating-point baselines with explicit tolerances; execute real-browser offline controls.
- Publish the v0.8.2 methods-review manuscript, social handoff package, research schema, and Lean roadmap with the source archive.
- Start source-hashed daily diagnostics. Weekly balancing remains a reviewed candidate process, not automatic consolidation.

## Next corrective candidates

### Accounting and outcome contracts

- Reconcile Act text, budget entries, finance ledgers, debt stock, and realized outcomes across every policy.
- Extend cap/clamp ordering checks beyond homelessness and overdoses; test cadence and save/import behavior at exact boundaries.
- Preserve post-cap deltas in report and attribution outputs so the UI and engine explain the same realized change.

### Data and empirical evaluation

- Replace synthetic state baselines with versioned, sourced state inputs; retain geographic, unit, and institutional metadata.
- Establish genuinely untouched evaluation periods/vintages before using “validated” or “out-of-sample” language. Observations through 2024 have already been inspected and are not a pristine holdout.
- Add naive and rolling-origin benchmarks, vintage-aware data snapshots, and sensitivity to sourced parameter ranges and model structures.
- Treat all 150 nightly RULE C debt warnings and no-op escalation as an open calibration problem. Do not tune coefficients merely to suppress warnings.

### Gameplay, access, and modding

- Complete keyboard and WCAG AA contrast review across every modal, chart, and mobile layout.
- Support validated `delayedFx` declarations in mod packs with explicit onset, peak, end, units, and provenance; current mod packs cannot declare them.
- Evaluate election and third-party outcome distributions against historical benchmarks; structural Electoral College correctness alone does not establish plausibility.
- Keep all additions compatible with offline play, deterministic replay, full-save migration, and bounded report sizes.

## Later architecture branches

- Optional authenticated saves and cross-device persistence with migration, atomicity, authorization, and rollback tests.
- Multiplayer only after a backend, authoritative turn handling, conflict rules, and player/AI information symmetry are implemented and tested.
- Additional countries require their own institutions, observations, and calibration—not copied US coefficients.
- Separate decision randomness, exogenous shocks, parameter uncertainty, and structural uncertainty before presenting any probabilistic intervals.

## Formal-methods track

See [the Lean roadmap](formal/PROOF_ROADMAP.md) for the kernel-checking and JavaScript-conformance sequence. Formal proofs cover specified real-number invariants only; they do not establish causal effects, forecast accuracy, empirical calibration, or IEEE-754 runtime equivalence.
