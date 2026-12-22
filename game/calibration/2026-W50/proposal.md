# Weekly proposal — 2026-W50

## Primary decision

**Do not change simulator mechanics or coefficients.** The primary candidate is a diagnostic program for systemic no-op debt dynamics and an untouched evaluation design, not a calibration patch.

## Objective and hypothesis

Decompose primary balance, interest, nominal GDP, events, automatic stabilizers, and stock-flow reconciliation in the no-op paths before selecting any mechanism change. The falsifiable hypothesis for a future candidate must identify one accounting or structural mechanism, its expected direction and horizon, and the result that would reject it.

## Evidence and ranking

- Seven complete daily logs cover 2026-12-08 through 2026-12-14 with **1050 completed nightly runs**.
- The systemic RULE C finding recurs on every day; no-op debt/GDP crosses the screening threshold in all three scenarios.
- Nightly engine/data/runner hashes are stable: **True**. Repeat comparisons show **0 decision-trace mismatches** and **0 scalar-different runs**.
- No pristine empirical holdout exists through 2024. Historical replay is inspected, in-sample evidence; social and determinant references are not independent ground truth.
- The counterfactual window is diagnostic only and does not cover all lags and debt feedback.

This issue outranks coefficient tuning because it is systemic, reproducible, and decision-relevant. It also outranks a new policy or scenario branch because the existing no-op baseline is not yet understood well enough to attribute incremental policy effects.

## Exact change and rejection criteria

No production patch is authorized. A future mechanics proposal will be rejected or deferred if it lacks an identified mechanism, comparable per-era metrics, naive/rolling benchmarks, sourced ranges, full-lag paired branches, and an untouched evaluation period or an explicit promotion block.

## Limitations

Deterministic replay establishes engineering repeatability, not empirical accuracy. Monte Carlo intervals are conditional on authored priors and are not confidence intervals. No causal, legal/formal, release, or publication claim follows from this review.
