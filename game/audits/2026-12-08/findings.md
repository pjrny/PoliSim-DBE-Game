# Daily diagnostic and release findings — December 8, 2026

## Source and outcome

- Candidate: PoliSim-DBE v0.8.3 on `release/v0.8.3-audit`; `main` is not consolidated.
- Engine SHA-256: `ff4605c1c8eafc7bb058c5724409fc7a7a66ba555438d18369cfc5218b3decfb`.
- Data SHA-256: `a49404b1cfd491db52229a412a409e552e1b2607594ff1bf6769ff8a3130fb6b`.
- Nightly: 150 runs = 5 personas × 3 scenarios × 10 seeds; 60 quarterly turns per run.
- Trace SHA-256: `ccd7956fa36a545777354f8f157f6997d45d4f8e8e2afab78ea9fe7ff1184500`.
- Reproduction: a second independent batch produced byte-identical `traces.json`; compared runs 150, decision mismatches 0, scalar end-state differences 0.
- Research: the additional December 8 collection added 0 records, screened 0 new relevant records, found 16 duplicates, and reported 0 query errors. It approved nothing automatically. The rebuilt deck contains 133 unique records.

## Resolved engineering findings

### D20261208-FD — Act accounting copy — resolved

Freedom Dividend now discloses `outlay: 2.9` and `revAdd: 0`: outlays increase by 2.9% of GDP, with no automatic VAT or offsetting revenue. Tax Reform remains a separate decision. Regression: `test.js`, section `(ii-b)`.

### D20261208-CAP — post-floor response ordering — resolved

The homelessness reduction floor is applied before the realized percent/flow calculations used by immigrant approval and sentiment. The binding-floor regression checks zero realized post-cap flow and unchanged immigrant approval through that channel. Regression: `test.js`, section `(ii-b)`.

### D20261208-PATHS — portable verification and Observatory recovery — resolved

Campaign tests now resolve their own directory. Browser tests use pinned local Playwright Core and Microsoft Edge on Windows. The Observatory’s production root and replay-library paths were corrected; its collector integrity test now snapshots production hashes before/after collection rather than asserting obsolete v0.8.2 hashes. All nine Python tests and the JavaScript accuracy/counterfactual suite pass.

## Open findings — not waived

### D20261208-C — systemic debt calibration — S1 — weekly candidate

All 150 runs triggered RULE C. No-op debt/GDP increases also exceed the +40-point screening threshold in all three scenarios. This is not 150 independent defects: deduplicate by mechanism and scenario, then diagnose primary balances, interest, nominal growth, events, and stock-flow reconciliation. No coefficients were tuned to hide the warning.

Evidence: `reports/2026-12-08/summary.md`, `traces.json` (local data of record), and `source-manifest.json`.

### D20261208-B — policy-window inference — S2 — reproduce

One RULE B entry remains: `realign2016/nationalist/s2`, Freedom Dividend at turn 15, with stability declining over turns 15–23. The no-other-Act/slider rule does not isolate budgets, events, statements, automatic stabilizers, or debt feedback. Do not describe the association as causal. Reproduce with identical pre-decision state and frozen co-decisions before any attribution.

### D20261208-HOLDOUT — no pristine empirical holdout — S1 — weekly candidate

Historical observations through 2024 were inspected during development. Replay MAE/RMSE values are in-sample diagnostics, not out-of-sample validation. Social and determinant references include authored values and are explicitly non-comparable for promotion. A future untouched period/vintage and naive/rolling benchmarks are required for stronger claims.

### D20261208-REFINEMENT — proof-to-runtime boundary — S2 — document only

Lean covers an idealized real-number subset only. Kernel checking would not prove JavaScript IEEE-754 behavior, runtime refinement, economic elasticities, causal effects, calibration quality, or forecasts. The exact compiler status and any archived output are under `formal/verification/`; no claim is inferred from the existence of source code.

## Observatory replay and counterfactuals

The v0.8.3 replay harness reported `passed: true` with zero failures. Pre-decision digests match for 55 quarters; the first difference occurs at the intended IIJA partial-proxy turn. All 33 counterfactual branches have matching pre-decision digests, first divergence at turn 6, executed decisions, and their stated debt checks pass. The diagnostic horizon is 12 turns, not a full-lag policy evaluation. Canonical promotion-gate fixtures correctly reject endpoint-only, non-comparable, and missing-artifact candidates.

For 2017–2024 control replay, real-GDP-level MAE is 216.36162634446464 `$bn` and RMSE 273.4167321417219 `$bn` (N=8). These figures describe the recorded model/reference comparison, not predictive accuracy on untouched data.

## Playthrough insights

1. **Debt is systemic rather than a single-persona anomaly.** Every scenario’s no-op path crosses the RULE C screen. Exact no-op deltas are recorded in `run-log.json`; this prioritizes mechanism diagnosis over persona blame.
2. **The same historical Freedom Dividend case still matters as an inference warning.** The social package uses the archived December 7 v0.8.2 case, with 16 budget moves and six event records in the highlighted window; it is not recast as a fresh v0.8.3 result or causal estimate.
3. **One bounded infrastructure proxy changes several replay endpoints, but that is not promotion evidence.** The IIJA arm is explicitly partial, with timing/allocation differences and an inspected reference period. See the matched replay and coverage snapshots before comparing arms.

## Disposition

- Preserve all warnings and failed/timeout setup logs.
- Queue the systemic debt and holdout limitations for the December 15 weekly evidence review.
- Do not merge `main`, auto-approve research, publish social content, or claim empirical/causal validity from this engineering release.
- GitHub push and downloaded-archive checks are recorded separately after they occur.
