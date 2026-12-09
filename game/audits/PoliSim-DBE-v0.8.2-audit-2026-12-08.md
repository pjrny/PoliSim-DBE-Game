# PoliSim-DBE v0.8.2 — Consolidated Engineering, Calibration, and Evidence Audit

**Audit date:** 2026-12-08  
**Audit candidate:** recovered local v0.8.2 source, not GitHub `main`  
**Engine SHA-256:** `c76635e3114de59f84ecb0fe4197718bd3629dc48722c37aeaa6c46b76d581de`  
**Data SHA-256:** `2d84be901f6899ff29789c4359b948d64ae16eccef451b1184e0c55122524763`  
**Assessment:** suitable for deterministic debugging, counterfactual exploration, and educational diagnostics; **not release-ready from the current GitHub state and not empirically validated as a forecasting model**.

> **Interpretation contract:** A passing structural test establishes that an implemented rule behaves as specified. It does not establish that the rule is empirically correct. Deterministic replay establishes reproducibility under an engine/input pair, not predictive accuracy. No result in this audit is a real-world forecast or a causal policy estimate.

## 1. Evidence base and scope

### Recovered design context

The original chat was not directly readable. The audit instead uses the copied original Drive briefs, the recovered Phase 1–6 review build and plan, the local simulation/observatory files, and a fresh clone of `pjrny/PoliSim-DBE-Game`. Historical “DELIVERED” labels in `plan.md` are treated as project history, not independent verification.

### Fresh evidence produced for this audit

| Evidence | Result | Artifact |
|---|---|---|
| Nightly batch | 150 runs = 5 personas × 3 scenarios × 10 seeds; 132.156 s | `work/2026-12-08/game/reports/2026-12-08/` |
| Nightly flags | 151 total: RULE B ×1, RULE C ×150 | `summary.md`, `traces.json` |
| Cross-day diagnostics | 150 matched run keys; 0 decision-trace mismatches; floating-point-scale state differences remain | `analysis/run-diagnostics-2026-12-08.{json,md}` |
| Historical replay | Harness assertions passed; 2017–2024 real-GDP-level MAE = 216.3616 $bn control, 210.7139 $bn bounded | `work/2026-12-08/research-observatory/reports/2026-12-08/accuracy.{json,md}` |
| Isolated counterfactuals | 33 branches; common pre-decision state; first divergence at turn 6; stated debt checks passed | `analysis/counterfactual-branches-2026-12-08.csv` |
| Observatory unit tests | 9/9 passed | `analysis/observatory-tests-2026-12-08.log` |
| Online observatory collection | 16 new pending-review records; 14 metadata-screened relevant; 0 duplicate; 0 query error | `analysis/collect-research-2026-12-08.log` |
| Observatory deck build | 133 unique records = 35 foundations + 78 discoveries + 17 datasets + 3 repositories | `analysis/build-deck-2026-12-08.log` |
| Official FRED cross-check | Zero displayed-value mismatches over common dates after the documented UNRATE transform | `analysis/run-diagnostics-2026-12-08.md` |
| Simulation test logs | 16 suites passed; main suite has 2 failures; 2 suites did not execute | `source-materials/analysis/test-logs/` |

### Input hashes

| Input | SHA-256 |
|---|---|
| December 7 traces | `78bb2caec83ccf34b367c846aba8dc53b250e3b0f4969725c5aa505efd41b17c` |
| December 8 traces | `40aab3a80c569956bc4cf537e6642619e96f090e0284e9b1788e9495f951aca6` |
| Counterfactuals | `c416362d00f785fadd7c5fe229154927a3a0550fd48264354c6c51a201fa127f` |
| Accuracy | `6bb194a4c5a56fa524ae8d1a3b66fa1f09c5ae157de2ed369bdbff5659b278b7` |

## 2. Severity and classification

- **S0 — distribution blocker:** the advertised source/artifact cannot run or is not the reviewed build.
- **S1 — high:** accounting/correctness defect, systemic calibration failure, or invalid inference likely to change conclusions.
- **S2 — medium:** reproducibility, portability, evidence, or model-specification limitation requiring a controlled fix.
- **S3 — low:** hygiene or presentation issue with limited direct effect on outcomes.

Classes are **implementation**, **accounting contract**, **calibration**, **inference**, **evidence**, **test infrastructure**, **distribution**, and **design limitation**. A flag is not automatically a bug.

## 3. Findings register

### A-01 — S0 — Distribution — GitHub `main` is incomplete and stale

**Observed evidence**

- Audited `main` HEAD: `bc09bfc68199004f45ce014ca344a698f6300fa6`.
- `repo/game/test.js` ends at line 455 with the incomplete token `check(o.p`; parsing fails before any test executes with `SyntaxError: missing ) after argument list`.
- `repo/game/js/vendor/chart.umd.min.js` is a 9,517-byte truncated fragment; SHA-256 `8c98fe0c23903b8b63085bb0fabaf6566b1250c17001b91c45e9b0059aa2d3a3`; `node --check` reports `SyntaxError: Unexpected end of input`.
- The complete recovered local Chart.js is 205,399 bytes; SHA-256 `d2af8974e95271638772e9e9524db5b9a6f58d6ec2d5d781400447b4a31c681e`.
- Recovered project history explicitly says oversized files were left for manual synchronization and that the remote copy was inconsistent.

**Impact:** GitHub source ZIPs and `main` cannot be represented as the reviewed v0.8.2 build. A download CTA targeting that source would be misleading.

**Reproduce**

```bash
git -C repo rev-parse HEAD
node --check repo/game/test.js
node --check repo/game/js/vendor/chart.umd.min.js
sha256sum repo/game/js/vendor/chart.umd.min.js source-materials/phase-1-6-review/app/js/vendor/chart.umd.min.js
```

**Required gate:** synchronize the exact reviewed source on a non-`main` branch; inspect the complete diff; verify all file hashes; run syntax, structural, browser, offline, packaging, and release-download tests. Do not overwrite the game shell wholesale with the Observatory app shell. Do not merge until every release gate passes.

---

### A-02 — S1 — Calibration — Systemic debt/GDP escalation dominates every nightly run

**Observed evidence**

- RULE C fired in **150/150 runs**.
- No-op debt/GDP increases over 60 quarterly turns were **+49.6 points** in `gfc2008`, **+71.7** in `realign2016`, and **+98.8** in `dbe2030`.
- The flags therefore cannot be explained solely by persona decisions.

**Implemented mechanics requiring joint review**

- `js/macro_v1.js:63–85`: annual effective rate = `1.5 + 1.0 + 3.5 × sigmoid(debt; midpoint 90, steepness 0.08)` percent; growth drag = `1.5 × sigmoid(debt; midpoint 100, steepness 0.06)` percentage points.
- `js/macro_v1.js:87–105`: primary deficit, total deficit, and nominal debt-stock identity are algebraically separated.
- `js/engine.js:341–345` uses opening-state effective rate for the budget interest line; `engine.js:2071–2081` uses `bud.interest_bn` for the stock update.

**Assessment:** the identity is internally coherent in the inspected path. The unused local `rEff` at `engine.js:2071` is dead code, **not evidence of interest double-counting**. The systemic outcome is a calibration/model-closure problem, not proof that the debt identity is wrong.

**Reproduce**

```bash
node work/2026-12-08/game/run_nightly.js 10 2026-12-08 work/2026-12-08/game/reports
python analysis/diagnose_runs.py
```

**Required gate:** on a separate calibration branch, decompose debt changes into growth, inflation, primary balance, interest, stock-flow reconciliation, events, and scenario shocks; evaluate multiple eras and cadences; show out-of-sample or genuinely held-out improvement; preserve debt identities and counterfactual sanity. No coefficient may be changed by a daily run.

---

### A-03 — S1 — Accounting contract — Freedom Dividend text and implemented financing disagree

**Observed evidence**

- `js/data.js:534–537` describes a Freedom Dividend “paired with a VAT” and says revenue is approximately neutral by construction.
- `js/data.js:540` implements `outlay: 2.9` and `revAdd: 0`.
- `syncVATReplacementFromAct()` is invoked for the **tax** Act at `js/engine.js:1376–1378` and `2661–2663`; the function reads tax state in `js/fiscal_engine.js:255` onward. It is not a UBI-triggered financing offset.

**Impact:** users can reasonably interpret the Act as VAT-funded while the inspected legacy effect path adds outlays without an associated revenue offset. This can materially affect deficit/debt outcomes and invalidate a neutrally framed policy comparison.

**Required gate:** choose one explicit contract and test it end to end: (a) debt-financed dividend with corrected text, or (b) an explicitly linked VAT instrument with traceable revenue, incidence, interaction, repeal, and ledger behavior. Add an accounting test that reconciles displayed, budgeted, and debt-recorded flows. Do not silently add a revenue constant to make the flag disappear.

---

### A-04 — S1 — Inference — RULE B is a screening heuristic, not a single-Act causal estimator

**Observed evidence**

- `run_nightly.js:163–175` excludes only other Acts/sliders in the eight-turn window.
- Budgets, exogenous events, public statements, debt dynamics, automatic stabilizers, and other endogenous channels remain active.
- Selected RULE B case: `realign2016/nationalist/s2`, Freedom Dividend at turn 15; S moved `52.74500125034099 → 44.73706009996015`, delta `−8.007941150380837` through turn 23.
- That window contains **16 budget moves and 6 event records** after the Act.

**Impact:** the text “single-Act” can overstate identification. The case is useful for investigation but cannot assign the S change to the Freedom Dividend.

**Required gate:** rename to “no other Act/slider window” and link each flag to an isolated paired counterfactual with identical pre-decision digest, seed, events, and all other decisions frozen. Report endpoint deltas and trajectories, not only the heuristic flag.

---

### A-05 — S1 — Design limitation — Seeds do not implement parameter or structural uncertainty

**Observed evidence**

- All 15 scenario/persona groups produced 10 unique decision traces and 10 unique end states across seeds.
- `js/personas.js:278–282` implements seed jitter as `(detRand(...)−0.5) × 0.5 × (0.2 + 0.8 × risk)` in decision scoring.
- The inspected seed path does not sample model coefficients, alternative model families, shock distributions, or posterior uncertainty.

**Impact:** ten seeds measure policy-choice sensitivity under deterministic mechanics. They cannot support Monte Carlo P50–P90 intervals, confidence claims, or robustness to model misspecification.

**Required gate:** separate decision seed, exogenous shock seed, parameter draw, and structure/model identifier; version priors and sampling distributions; run convergence diagnostics; label intervals as model-based uncertainty rather than empirical confidence intervals.

---

### A-06 — S1 — Evidence — No pristine empirical holdout exists through 2024

**Observed evidence**

- `accuracy.md` explicitly discloses that annual observations through 2024 were inspected during discovery and that corrected equations/replay components were calibration targets or fitted reduced-form components.
- Bounded decisions include an IIJA partial proxy, not a complete historical reconstruction of all legislation and shocks.
- Determinant and bundled social actuals are authored references, not independent ground truth.

**Impact:** replay MAE/RMSE are diagnostic fit measures. They cannot demonstrate forecasting skill, causal identification, or unbiased generalization.

**Required gate:** freeze a versioned vintage before evaluating a candidate; define an untouched temporal or episode holdout; log every inspection that compromises it; use rolling-origin evaluation and naive benchmarks; report all metrics by era without averaging incompatible units.

---

### A-07 — S2 — Implementation — Homelessness approval/sentiment can use pre-cap changes

**Observed evidence**

- `js/engine.js:2131–2153` computes `hPct` and `hFlow` before the UBI homelessness anchor floor.
- `engine.js:2154–2157` then applies the floor to `st.homelessness` without recomputing `hPct`/`hFlow`.
- Immigrant approval at `engine.js:2219` and sentiment at `2242` consume the pre-cap values.
- The senior overdose response at `2216–2217` uses the post-cap outcome and is the appropriate ordering pattern.

**Impact:** when the floor binds, political/sentiment responses can correspond to a larger homelessness reduction than the final reported state.

**Required gate:** recompute all realized outcome deltas after every cap/floor/clamp, then consume those realized deltas consistently. Add a regression test where the anchor binds and assert equality between reported and response-driving changes at all cadences.

---

### A-08 — S2 — Model closure — Debt-crisis hazard is only a one-time warning in the inspected path

**Observed evidence**

- `js/macro_v1.js:122–130` defines `debtCrisisHazard` and says it can trigger events.
- Repository-wide references were found only in that module and `js/engine.js:2083–2087`.
- The engine adds one warning when hazard exceeds 0.5 and sets `_debtCrisisWarned`; no endogenous financing consequence was found in the inspected implementation.

**Impact:** despite smooth debt-dependent interest and drag, extreme debt does not create the event/financing feedback implied by the hazard comment. The one-time flag also prevents later warnings even if conditions change materially.

**Required gate:** either relabel it honestly as a warning indicator or implement a dated, cadence-aware financing-event process with explicit probability semantics, cooldown/reset rules, budget consequences, and tests. Do not add an arbitrary crisis merely to punish high debt.

---

### A-09 — S2 — Test infrastructure — Exact floating-point assertions fail in the main suite

**Observed evidence**

- `(xxv-b) baseline inflation changed: 1.6870491605884785 vs 1.6870491605884783`.
- `(xxvii-d) baseline driver inflation must equal the (xxv-b) capture exactly: 1.6870491605884785 vs 1.6870491605884783`.
- The difference is approximately `2.22e-16`, at floating-point representation scale.

**Impact:** the suite is red even though these two differences are not evidence of an economically meaningful regression. Exact equality remains valuable for intentional bit-for-bit contracts but is brittle as a general numerical assertion.

**Required gate:** use a documented tight numerical tolerance for numerical-process assertions; retain exact digest checks only where bitwise replay is the explicit contract. Record platform/runtime, then rerun the full suite. Do not update captured constants without explaining the source change.

---

### A-10 — S1 — Test infrastructure / release risk — Real-browser controls were not executed locally

**Observed evidence**

- `test_browser_controls.js:9–10` tries normal `playwright` resolution and then hard-coded `/home/kimi/.npm-global/lib/node_modules/playwright`.
- Neither dependency route was available. The log ends in `MODULE_NOT_FOUND` before browser interaction.

**Impact:** historical claims of 90/90 browser checks are not independently reproduced in this environment. UI, offline loading, mobile layout, and event controls remain unverified here.

**Required gate:** provide a pinned local test dependency and browser installation in the project or documented package environment; execute against the actual artifact; archive console, page-error, external-request, viewport, and screenshot evidence. An unavailable test is **not** a pass.

---

### A-11 — S2 — Test infrastructure — Campaign-cadence suite is not portable

**Observed evidence**

- `test_campaign_cadence.js:3` hard-codes `/mnt/agents/output/game`.
- Execution fails at module loading because `/mnt/agents/output/game/js/data.js` does not exist on this machine.

**Impact:** campaign limits and snapback behavior were not tested by this suite in the current environment.

**Required gate:** resolve `gameRoot` from `__dirname` or a validated environment argument; rerun at quarterly, monthly, and weekly cadences; archive results. This is a test-path defect, not proof that campaign mechanics fail.

---

### A-12 — S2 — Reproducibility / evidence — Official displayed values match, but vintages are not immutable

**Observed evidence after normalization**

| Series | Official rows after transform | Bundled rows | Common dates | Displayed-value mismatches |
|---|---:|---:|---:|---:|
| GDPC1 | 68 | 88 | 68 | 0 |
| GFDEGDQ188S | 68 | 88 | 68 | 0 |
| UNRATE | 68 | 88 | 68 | 0 |

UNRATE official retrieval contains 204 monthly rows; the bundled series is a quarterly average rounded to one decimal. The transform must be applied before comparison. Bundled metadata uses query date 2026-12-07 and vintage fields 2026-12-06; the new retrieval uses vintage fields 2026-12-08.

**Impact:** the cross-check supports transcription/transformation consistency for common displayed values. It does not create an immutable training vintage or a pristine holdout.

**Required gate:** store source, query, retrieval timestamp, realtime start/end, units, seasonal adjustment, frequency, transform, row hash, and file hash; pin calibration and evaluation vintages separately.

---

### A-13 — S1 — Evidence — Several authored policy effects must not be promoted as empirical elasticities

**Research checks**

- Spencer (2023), PMID `37556870`, DOI `10.1016/j.jhealeco.2023.102798`, reports in its abstract an Oregon synthetic-control estimate of 182 additional unintentional overdose deaths / 23% increase after decriminalization. This rejects a universal assumed mortality decline; it is not a transportable national game coefficient.
- Baxter et al. (2019), PMID `30777888`, PMCID `PMC6581117`, DOI `10.1136/jech-2018-210981`, synthesizes four RCTs, all rated high risk of bias. It supports housing-stability benefits but mixed/imprecise short-term health outcomes and no clear substance-use difference—not a fixed national `−2.5%` per-quarter homelessness law.
- Scholar checks on Okun relationships, debt, and fiscal multipliers support context/state dependence and explicit accounting, not universal constants.

**Impact:** fixed UBI→GDP/homelessness effects, military multipliers, generic decriminalization mortality reductions, rental-ban benefits, death-penalty deterrence, fixed education gains, and journalism trust gains require evidence labels, ranges, conditions, and sensitivity analysis. Some may remain explicitly authored gameplay assumptions, but not empirical findings.

**Required gate:** every promoted effect needs a claim-to-source mapping, population/context, outcome/unit, horizon, identification method, limitations, transform into model units, and sensitivity range. Observatory “pending review” or metadata relevance is not approval.

---

### A-14 — S1 — Inference — “S movers” and “welfare movers” are confounded descriptive comparisons

**Observed evidence**

- `run_nightly.js:1018–1021` labels means for users versus non-users as movers.
- Personas select policies non-randomly; co-occurring Acts, budgets, scenarios, baseline conditions, and objectives differ.
- December 8’s five listed welfare movers all show the same +27.2%, a practical warning that the statistic is dominated by shared run composition rather than isolated policy effects.

**Required gate:** rename as descriptive associations; stratify by scenario/persona only as a diagnostic; use isolated paired branches for within-engine effects; never interpret observational persona comparisons as policy causal effects.

---

### A-15 — S2 — Reproducibility — Cross-day output is not byte-identical

**Observed evidence**

- December 7 and December 8 each contain 150 matching run keys.
- Decision trace mismatches: **0**; S-track mismatches: **71**; runs with scalar end-state differences: **86/150**; numeric scalar differences: **287**.
- Largest absolute change: `7.275957614183426e-11`; largest relative absolute change: `1.4857953381441702e-14`.

**Assessment:** differences are floating-point-scale and do not change the decisions in this comparison. They still preclude a claim of byte-identical cross-day artifacts.

**Required gate:** separate exact trace-hash checks from tolerance-based numeric comparisons; log runtime and source hashes; investigate any decision change, tolerance breach, or changed structural result as a potential regression.

---

### A-16 — S2 — Experimental design — Twelve-turn counterfactual endpoints are diagnostics, not long-run effects

**Observed evidence**

- 33 isolated branches share identical pre-decision digests and first diverge at turn 6; all stated debt-identity checks pass within the harness’s stated 0.5-point tolerance.
- Example `infra_step_0.25`: real GDP `+13.1050 $bn`, debt/GDP `+0.2673 points`, unemployment `−0.02667 points`, deficit `+38.6067 $bn` over the 12-turn post-decision window.
- Some branch/macro endpoint combinations are zero; social outcomes are not all represented in the summarized CSV, and lagged effects may extend beyond the window.

**Required gate:** report full trajectories, horizon, units, and all affected outcomes; extend promising or zero-endpoint branches through their complete lag structure and long-run debt feedback; include no-op and placebo interventions.

---

### A-17 — S2 — Calibration / election design — Illustrative electoral outcomes need plausibility diagnostics

**Observed evidence**

- The selected Nationalist run ends with House 235, Senate 100, governors 50, presidency held, and weighted approval 87.0050.
- These are valid outputs of the implemented simulation but are sufficiently lopsided to warrant calibration review before use in public-facing political interpretation.

**Required gate:** compare distributions—not one selected run—with historical electoral benchmarks, incumbency/scenario constraints, seat/approval consistency, tie rules, and alternative seeds. Do not publicize the electoral sweep as a likely real-world outcome.

---

### A-18 — S2 — Research governance — Observatory growth is not evidence promotion

**Observed evidence**

- Collection added 16 pending-review records; 14 passed metadata relevance screening.
- The deck contains 133 unique records; 0 duplicates were removed in this build.
- `targetedMode.reviewedTargets` is empty; automatic broadening is prohibited.
- Promotion-gate tests correctly reject endpoint-only, non-comparable, and missing-artifact candidates.

**Required gate:** preserve pending/approved/rejected states, reviewer identity, claim mappings, rejection reason, and immutable source snapshots. Discovery count is an operational metric, not a measure of model validity.

## 4. What the current evidence does support

1. **A reusable diagnostic laboratory exists.** The nightly runner covers five personas, three scenarios, and ten decision seeds; the Observatory separates collection, replay, counterfactuals, and promotion checks.
2. **Core accounting formalization is feasible.** The nominal debt-stock update has explicit primary/total deficit separation and a natural Lean invariant target.
3. **Controlled counterfactual infrastructure is useful.** All 33 branches share pre-decision state and diverge at the intended intervention turn.
4. **The bounded IIJA proxy is directionally associated with lower replay error in the selected 2017–2024 comparison.** Real-GDP-level MAE improves from 216.3616 to 210.7139 $bn and RMSE from 273.4167 to 264.8632. This is a limited replay result, not causal identification or proof of IIJA’s actual effect.
5. **The harness has useful rejection behavior.** Endpoint-only and non-comparable evidence are explicitly non-promotable.

## 5. Release and research priorities

### Immediate blockers, before a public download or accuracy claim

1. Repair and synchronize the complete reviewed source on a non-`main` branch; verify the actual downloadable artifact.
2. Resolve the Freedom Dividend/VAT financing contract and post-cap homelessness response ordering.
3. Make all tests portable; install and run browser controls; replace or justify the two exact floating-point assertions.
4. Treat the 150/150 debt flags as a systemic calibration investigation, not a persona balance issue.
5. Remove or relabel causal-sounding nightly language; pair every highlighted flag with an isolated counterfactual.

### Before calling the model “accurate” or “research validated”

1. Establish immutable vintages and untouched holdouts with naive/rolling benchmarks.
2. Replace single authored elasticities with sourced ranges and sensitivity analysis.
3. Implement true parameter/structural uncertainty separate from decision jitter.
4. Publish complete per-era errors, calibration history, failure cases, and rejected candidates.
5. Machine-check the formal core in Lean and state exactly which identities the proofs cover.

## 6. Daily and weekly gate boundary

**Daily runs are read-only with respect to mechanics and coefficients.** They may collect research, run playthroughs, reproduce defects, write logs, and open issue/proposal records. They must not auto-edit model parameters or promote evidence.

**Weekly work may propose larger changes on a separate branch.** A proposal is eligible for review only after it is tied to seven days of deduplicated evidence, names the exact mechanism and source, passes accounting/cadence/replay/counterfactual/browser gates, and includes multi-era and holdout results. Weekly aggregation must not silently rewrite coefficients or merge to `main`.

## 7. Bottom line

PoliSim-DBE v0.8.2 is best described as an **auditable counterfactual policy simulator under calibration**. Its strongest current contribution is the combination of deterministic playthroughs, explicit diagnostics, controlled interventions, source-aware research collection, and formalizable accounting identities. Its weakest links are broken GitHub distribution, systemic debt dynamics, an inconsistent UBI financing description, confounded reporting language, incomplete local test execution, and the absence of pristine holdouts or true structural uncertainty. Those limitations are manageable if kept explicit and gated; they become misleading if deterministic or structural success is presented as empirical validation.
