# PoliSim-DBE Evidence Observatory and Formal Refinement

**Addendum to the December 8, 2026 methods draft — not peer reviewed**  
**Evidence date:** December 12, 2026  
**Verification completed:** December 13, 2026  
**Feature branch:** `feature/2026-W50-calibration-observatory`  
**Verified baseline before this change set:** `5ab4ebac9b3e07095182819137096a5c055bae99`

## Scope and source identity

This addendum records diagnostics, reporting, and formal-verification work. It does not replace the December 8 draft and does not report a production-mechanics optimization. The inspected production sources remained unchanged:

- `game/js/engine.js`: SHA-256 `ff4605c1c8eafc7bb058c5724409fc7a7a66ba555438d18369cfc5218b3decfb`
- `game/js/data.js`: SHA-256 `a49404b1cfd491db52229a412a409e552e1b2607594ff1bf6769ff8a3130fb6b`

The original paper remains at `game/research/papers/2026-12-08/PoliSim-DBE-research-draft.md`. Statements in that draft about unexecuted browser checks and unchecked candidate Lean code describe the December 8 evidence state, not this later addendum.

## 1. Reproducible nightly and Monte Carlo diagnostics

The dated nightly batch contains 150 runs: ten decision seeds × five personas × three scenarios, each capped at 60 quarterly turns. It records 151 flags: 150 Rule C and one Rule B. Decision-seed variation alone is not treated as parameter or structural uncertainty.

The separate Monte Carlo diagnostic varies declared parameter draws, shock scales, and authored-versus-zero structural alternatives. It executed 150 scenario/persona/base-seed cells, with eight sampled paths per cell: 1,200 sampled persona paths plus 1,200 internal no-op baselines. The report contains 216 summary rows and 200 bootstrap resamples for standard-error estimates. P50/P90/P99 are available for both outcome values and absolute percentage errors, with exceedance shares above 1%, 2%, 5%, and 10%. These are conditional scenario quantiles under diagnostic priors, not empirical confidence intervals, posterior probabilities, or validated forecasts.

A second full batch reproduced all 1,200 raw samples byte-for-byte with no excluded fields. Both raw ledgers have SHA-256 `e67657e483056d0ef954cda80c109aa968933429a6233cd65dbfa515ed02e927`. Deterministic summary fields match with SHA-256 `fe6d9dc1a43cd4282b24f71d184c44a067284857b4d37fea956245081c834172` after only `generatedAt`, `startedAt`, and `completedAt` are excluded. Separately, all 150 nominal persona/seed paths match the dated nightly decision traces, scalar states, and S trajectories when replayed at each nightly run's turn count. The full Monte Carlo GFC horizon is 68 turns, whereas dated nightly GFC uses 60; this distinction is explicit in the reproduction record.

Selected all-persona endpoint error quantiles illustrate the remaining calibration problem:

| Scenario | Metric | N | Error P50 | Error P90 | Error P99 | Share >2% |
|---|---|---:|---:|---:|---:|---:|
| GFC 2008 | Real GDP | 400 | 28.293% | 52.774% | 56.742% | 99.0% |
| GFC 2008 | Unemployment | 400 | 18.795% | 49.372% | 69.110% | 91.8% |
| GFC 2008 | Debt/GDP | 400 | 79.090% | 138.675% | 169.987% | 98.8% |
| Realignment 2016 | Real GDP | 400 | 5.686% | 12.622% | 18.079% | 81.3% |
| Realignment 2016 | Unemployment | 400 | 19.145% | 41.039% | 58.715% | 97.0% |
| Realignment 2016 | Debt/GDP | 400 | 35.733% | 62.365% | 77.089% | 99.3% |

Tail labels remain explicit: N=8 per cell is extremely weak; N=80 per scenario/persona and N=400 per all-persona scenario remain weak for P99 interpretation. The fictional DBE scenario has no observed endpoint reference, so empirical error quantiles are not reported for it.

## 2. Native-unit gaps and research triage

The 2017–2024 inspected calibration references produce the following control MAE/RMSE values. They are listed in metric order, not ranked across incompatible units:

| Metric | N | MAE | RMSE | Native unit |
|---|---:|---:|---:|---|
| Debt/GDP | 8 | 20.722772 | 21.527913 | percentage points |
| Real GDP | 8 | 216.361626 | 273.416732 | $bn chained 2017 |
| Nominal GDP | 8 | 1232.204216 | 1557.759517 | $bn SAAR |
| CPI inflation | 8 | 1.719521 | 2.617043 | percentage points |
| Real median household income | 8 | 3163.605227 | 3642.236911 | dollars |
| Federal outlays | 8 | 501.059633 | 557.034588 | $bn SAAR |
| Federal receipts | 8 | 322.684140 | 431.367733 | $bn SAAR |
| Unemployment | 8 | 1.709215 | 1.737770 | percentage points |

A separate within-metric heuristic divides summed absolute native-unit errors by summed absolute nonzero official references within each era, then averages the available era ratios within each metric. Its leading research-triage signals are CPI inflation at 49.55905265413804%, unemployment at 28.96174789528215%, and debt/GDP at 16.377765562980116%. These percentages are not an overall accuracy score and do not identify responsible mechanisms.

The queue contains eight metric research requests, eight determinant semantic-mapping requests, and 59 historical representational coverage gaps. Every item remains pending review; no reviewed collector target or production coefficient was added. Of 60 reviewed historical entries, 55 are in-window: 12 partial, ten unrepresented, 33 exogenous-only, and zero direct reconstructions. Exactly one bounded partial proxy, IIJA 2021 Q4, is executed. No validated all-decisions replay is claimed.

Campaign, party, and voter drift remains **not measured** because no validated like-for-like mapping connects game approval or voter blocs to observed vote choice and turnout.

## 3. Cadence and small perturbations

The full cadence report executes 26 paths: 18 quarterly/monthly/weekly paths including exact repeats and eight perturbation-arm paths. All nine repeat pairs are identical. The maximum debt-ratio identity residual is `1.4210854715202004e-14`; calibration restoration and production-source integrity pass. Four small perturbations distinguish realized policy changes from rejected or clamped requests. Their paired within-engine associations are exploratory, not causal regressions or calibrated elasticities.

Weekly comparisons have only one shared calendar endpoint in each scenario and are explicitly marked sparse. A short requested horizon now extends to the earliest actual UTC-noon endpoint shared by all three cadence calendars, rather than forcing unequal dates. The requested and realized horizons are both disclosed. An isolated reduced-sample daily-orchestration smoke test completed after this correction and after fixing Python subprocess routing; its outputs remain scratch evidence and do not replace the full December 12 batch.

## 4. Machine-checked formal refinement

Lean 4.19.0 and Lake 5.0.0-6caaee8, with Mathlib commit `c44e0c8ee63ca166450922a373c7409c5d26b00b`, successfully compile the refinement source, build the formal project, and print axiom dependencies. Twenty declarations are kernel accepted. Eighteen report only `propext`, `Classical.choice`, and `Quot.sound`; the two deterministic-selection declarations report no axioms. No custom axioms, placeholders, or unsafe declarations are reported in the inspected formal source.

Formal modules 1–5 cover:

1. Additive category and subcategory aggregation over explicit lists.
2. Closing-nominal-GDP denominators and stock-flow adjustment before division.
3. Additive actual-day annual-flow conversion using Gregorian mean years.
4. Realized policy deltas after clamping and their bounds.
5. Deterministic selection from an already canonical order and deterministic field encoding.

Six real-number definitions are noncomputable. Versioned JavaScript and exact-decimal fixtures test selected examples separately. These proofs do not establish JavaScript floating-point equivalence, empirical calibration, causal effects, election behavior, or correctness of every game policy and event.

## 5. Observatory, evidence access, and verification

The zero-build Observatory adds Reports and External Events views while preserving the existing Catalog and Accuracy views. Reports bind scenario, grouping, persona, and metric selectors to the selected dated evidence; expose value/error quantiles, bootstrap standard errors, exceedance shares, native-unit gaps, research ranks, cadence/perturbation results, formal scope, and blocked weekly status. External Events lists ten sourced candidates with category/status filters and expandable official HTTPS sources. All ten are pending review, not executed, not tested, and not promoted.

The Reports ledger exposes 31 verified downloadable artifacts, including raw Monte Carlo samples, summaries, nightly evidence, replay/coverage inputs, cadence trajectories, research queues, formal verification, and the independent reproduction record. The static preview supports direct `file://` use and service-worker offline reloads over HTTP.

Verification results:

- 25 release suites passed, zero failed, including 40 Observatory browser checks.
- Thirteen research-pipeline integration tests passed.
- Seventeen static-server checks passed.
- Six independent exact-decimal refinement fixture tests passed.
- Lean refinement compilation, full Lake build, and axiom inspection passed.
- Browser checks covered desktop/mobile layouts, filters, dialogs, actual download bytes, missing-file 404s, direct-file use, offline reloads, route fallback, console cleanliness, and server cleanup.

## 6. Blocked gates and unsupported claims

The 1–2% historical error target is **not achieved or established**. The weekly W50 review is **blocked by incomplete daily inputs**: one complete daily record is available in the seven-day window, and the next eligible full review is December 15, 2026. No weekly regression, causal attribution, optimization success, external-event execution, research approval, or mechanics promotion is claimed.

This addendum supports reproducibility, transparent diagnostics, and narrow formal invariants. It does not support claims of forecasting validity, pristine holdout performance, empirical uncertainty calibration, causal policy effects, or validated voter drift.

## Evidence index

- [Daily status and downloadable artifact inventory](../../../observatory/reports/2026-12-12/daily_status.json)
- [Monte Carlo summary](../../../observatory/reports/2026-12-12/monte_carlo.md)
- [Raw Monte Carlo samples](../../../observatory/reports/2026-12-12/monte_carlo_samples.json)
- [Independent Monte Carlo reproduction](../../../observatory/reports/2026-12-12/monte_carlo_reproduction.json)
- [Cadence and perturbation diagnostics](../../../observatory/reports/2026-12-12/cadence_perturbations.md)
- [Research priority queue](../../../observatory/reports/2026-12-12/research_priority_queue.md)
- [Blocked weekly balance](../../../observatory/reports/2026-12-12/weekly_balance_2026-W50.md)
- [Formal verification record](../../../observatory/reports/2026-12-12/formal-verification.json)
- [Release verification](../../../audits/2026-12-12/release-checks/verification.json)
