# Auditable Counterfactual Policy Simulation with Formal Invariants: Design and Diagnostics of PoliSim-DBE v0.8.2

**Draft for methods review — not peer reviewed**  
**Author:** [Author name and affiliation to be completed]  
**Date:** December 8, 2026  
**Corresponding artifact:** recovered local v0.8.2 source; engine SHA-256 `c76635e3114de59f84ecb0fe4197718bd3629dc48722c37aeaa6c46b76d581de`

## Abstract

Interactive policy simulators often present precise outcomes without making their assumptions, replay behavior, or evidentiary limits equally precise. This paper introduces PoliSim-DBE v0.8.2 as an auditable counterfactual policy simulator and reports a diagnostics-first evaluation of its macroeconomic, social, political, and decision layers. The design combines deterministic persona playthroughs, explicit government accounts, controlled within-engine interventions, source-aware research collection, and a candidate Lean formalization of accounting invariants. We analyze 150 newly executed runs spanning five personas, three scenarios, and ten decision seeds; compare two daily archives; review 33 isolated policy branches; and examine a historical replay against official macroeconomic series. Every scenario/persona/seed combination produced a debt/GDP calibration flag, including all no-op baselines. Decision traces matched across the two daily archives, but 86 of 150 end states contained floating-point-scale scalar differences, precluding byte-identical cross-day claims. In the selected 2017–2024 replay, a bounded decision configuration reduced real-GDP-level MAE from 216.362 to 210.714 $bn and RMSE from 273.417 to 264.863 $bn relative to control. Because observations through 2024 informed development, these are in-sample diagnostics, not out-of-sample validation. A highlighted Freedom Dividend playthrough illustrates why heuristic policy windows cannot support causal attribution: the observed stability decline coincided with 16 budget moves and six event records. We conclude that the project’s defensible contribution is an infrastructure for transparent experimentation and refutation, not a validated forecasting system. Formal methods can establish deficit, stock-update, and bound invariants; they cannot prove empirical elasticities or predictive validity.

**Keywords:** policy simulation; counterfactual analysis; model verification; fiscal accounting; deterministic replay; Lean; calibration; uncertainty

## 1. Introduction

Computational simulations can make interacting economic, social, and political assumptions explorable, but their apparent numerical precision can conceal weak identification and unstable software provenance. Simulation verification and operational validation are distinct tasks: code can implement an intended rule correctly while the rule remains empirically wrong (Sargent, 2013). PoliSim-DBE is designed around that distinction. Its objective is not to declare an optimal ideology or predict election results; it is to let users inspect how specified decisions propagate through a coupled system while preserving the evidence needed to challenge the result.

The current build integrates five automated persona objectives, three historical or forward scenarios, policy Acts and sliders, budget decisions, event responses, election mechanics, social indicators, and macroeconomic feedback. A nightly runner produces complete decision traces; a research Observatory collects candidate evidence and evaluates replay and controlled counterfactuals. The present study asks four questions:

1. **RQ1 — Implementation:** Do the accounting identities, event interfaces, and decision records behave consistently enough to support reproducible experiments?
2. **RQ2 — Behavior:** Which systemic patterns recur across personas, scenarios, and seeds?
3. **RQ3 — Evidence:** What do historical replay and isolated interventions establish, and where does confounding or calibration compromise interpretation?
4. **RQ4 — Formalization:** Which mathematical claims can be delegated to Lean, and which necessarily remain empirical?

We contribute (i) a source-hashed audit of a playable policy simulator; (ii) a multi-layer diagnostic dataset; (iii) examples showing why deterministic and structural success must not be confused with empirical accuracy; and (iv) a formalization boundary separating accounting invariants from economic and political hypotheses.

## 2. Methods

### 2.1 Source recovery and unit of analysis

The original design conversation was not directly accessible. The evidence base therefore comprises recovered original briefs, the Phase 1–6 review source, local simulation and Observatory files, archived test logs, and a fresh clone of the public repository. The audit candidate is the recovered local v0.8.2 source, not GitHub `main`. At inspected commit `bc09bfc68199004f45ce014ca344a698f6300fa6`, the remote main branch contained an incomplete `test.js` and a truncated Chart.js vendor file. No public release was available, and the intended release ZIP URL returned HTTP 404 on December 8, 2026. Accordingly, this paper does not treat repository source downloads as copies of the reviewed build (PoliSim-DBE Project, 2026a).

The primary units of analysis are a 60-quarter persona run, its ordered decision trace, its end-state vector, a no-op scenario baseline, an isolated policy branch, and a historical replay metric. Source and artifact SHA-256 hashes accompany the principal results. All outcomes are simulation results, not real-world forecasts.

### 2.2 Labor-market and fiscal equations

The labor module implements a continuous-time-inspired update evaluated over a period of length $\Delta t$ years:

$$
\Delta u_t = [-0.4(g_t-g_t^*) + 0.3(5.0-u_t) + \epsilon_t + p_t]\Delta t,
$$

where $u$ is unemployment in percentage points, $g-g^*$ is the real-growth gap, $\epsilon$ represents dated labor shocks, and $p$ represents policy effects. A lower numerical guard of 0.3 is applied. The coefficient is an authored modeling choice, not a universal empirical constant. Research on Okun relationships shows why hours, capacity utilization, productivity, and estimation design matter to the output–unemployment relationship (Prachowny, 1993).

Let $O_t$ denote total outlays, $I_t$ interest outlays, and $R_t$ revenue, all in common nominal currency units. The accounting core is

$$
PD_t=(O_t-I_t)-R_t,
$$

$$
TD_t=O_t-R_t=PD_t+I_t,
$$

$$
D_{t+\Delta t}=D_t+TD_t\Delta t,
$$

$$
d_t=100D_t/Y_t,
$$

where $PD$ is primary deficit, $TD$ total deficit, $D$ nominal debt, $Y$ nominal GDP, and $d$ debt/GDP in percentage points. The engine computes budget interest from the opening-state effective rate and passes the resulting interest line into the stock update. An unused local effective-rate variable elsewhere in the engine is dead code, not evidence of double-counted interest.

Debt feedback is smooth rather than a single threshold:

$$
r_t^{eff}=1.5+1.0+3.5\,\sigma(0.08(d_t-90)),
$$

$$
b_t=1.5\,\sigma(0.06(d_t-100)),
\qquad \sigma(x)=\frac{1}{1+e^{-x}}.
$$

Here $r^{eff}$ is an annual effective interest rate in percent and $b$ is an annual growth drag in percentage points. These functions imply mathematical bounds, but not empirical validity. Debt dynamics depend on interest–growth differentials, primary balances, maturity structure, inflation, and stock-flow adjustments; a single smooth debt response is necessarily a reduced-form simplification (Blanchard, 2019; Escolano, 2010).

### 2.3 Nightly playthrough design

The December 8 batch contains 150 runs: five personas × three scenarios × ten seeds, each capped at 60 quarterly turns. A persona selects feasible actions according to its objective function. Seeds perturb decision scores through deterministic jitter; they do not draw model coefficients, shock distributions, or alternative model structures. Thus seed variation measures decision sensitivity within one fixed model, not Monte Carlo parameter uncertainty.

The runner emits calibration flags. RULE C identifies material debt/GDP escalation; RULE B identifies an eight-turn window without another Act or slider. RULE B does not remove budgets, events, endogenous responses, or scenario shocks. Descriptive “mover” comparisons similarly contrast policy users and non-users even though personas choose policies non-randomly. We therefore treat both as screening devices rather than causal estimators.

### 2.4 Replay, official-data checks, and counterfactuals

Historical replay reports per-metric, per-era MAE and RMSE without averaging incompatible units. Official cross-checks cover GDPC1, GFDEGDQ188S, and UNRATE from FRED (Federal Reserve Bank of St. Louis, 2026b, 2026a, 2026c). UNRATE monthly observations are transformed into quarterly means and rounded to one decimal before comparison. Matching displayed values support transcription and transformation consistency; differing vintage metadata mean that they do not establish immutable vintages or untouched holdouts.

The counterfactual harness freezes pre-intervention state and compares 33 policy branches with their paired controls. All branches share the same pre-decision digest, first diverge at turn 6, and pass the harness’s stated debt-identity checks. Reported endpoints cover a 12-turn post-decision window. These are controlled **within-engine effects**: useful for testing model behavior, but not estimates of real-world treatment effects.

### 2.5 Independent social-run replay

For a detailed case study, we select the archived December 7 run `realign2016/nationalist/s2`. The persona driver reproduces all 203 trace entries exactly. A second fresh game independently applies every recorded move and advances through turn 60; no move is rejected. Exact scalar equality is not observed across the archive/runtime boundary. Numeric comparisons therefore use an absolute tolerance of $10^{-9}$ or, for values with magnitude above one, a relative tolerance of $10^{-12}$. Every rounded or discrete claim reported here matches the archive. This distinction preserves useful reproduction without misrepresenting floating-point equality.

### 2.6 Candidate Lean formalization

The accompanying `Core.lean` draft defines primary deficit, total deficit, the nominal debt-stock update, debt/GDP, the logistic response, effective annual interest, and debt growth drag. Candidate theorems state the deficit identity, the stock-update identity, monotonicity under signed deficits and nonnegative elapsed time, nonnegative debt/GDP under positive nominal GDP, and strict logistic/rate bounds.

**The Lean file is not machine checked.** No Lean, Lake, or elan executable was available in the audit environment. The paper therefore presents a formalization plan and candidate code, not kernel-verified results. Lean and Mathlib provide an appropriate foundation for such exact mathematical claims (de Moura et al., 2015; de Moura & Ullrich, 2021; The mathlib Community, 2020), but correspondence to JavaScript still requires versioned cross-language fixtures and explicit floating-point tolerances.

## 3. Results

### 3.1 Recurrent debt escalation is systemic

All 150 December 8 runs generated RULE C, and the batch generated 151 flags in total: 150 RULE C and one RULE B. No-op debt/GDP increased over 60 turns by 49.579 points in `gfc2008`, 71.695 in `realign2016`, and 98.815 in `dbe2030`. Because the pattern survives without persona policy actions, it cannot be explained solely by automated decision strategies.

![Figure 1. No-op debt/GDP trajectories over 60 quarterly turns. Intermediate lines use two-decimal engine snapshots; final points and deltas use full-precision archived end states. The December 8 export checks the end states using its documented numeric tolerance. These trajectories expose systemic model closure behavior, not forecasts.](figures/figure1-noop-debt.png)

The deficit and stock identities are algebraically coherent in the inspected path. The calibration problem instead requires decomposition into primary balances, interest, real growth, inflation, scenario shocks, events, and any stock-flow reconciliation. Changing a coefficient until the flag disappears would not establish why the dynamics were wrong. Public-debt research likewise treats interest rates, growth, primary balances, and debt composition as interacting determinants rather than a universal debt threshold (Blanchard, 2019; Escolano, 2010).

### 3.2 Decision replay is stable; numeric artifacts are not byte-identical

December 7 and December 8 each contain 150 matching scenario/persona/seed keys. No decision trace differs. Nevertheless, 71 S tracks differ, 86 of 150 runs contain scalar end-state differences, and 287 numeric scalar differences are recorded. The largest absolute difference is $7.276\times10^{-11}$; the largest relative difference is $1.486\times10^{-14}$.

These differences do not alter the observed choices, but they invalidate a claim of byte-identical cross-day output. The main simulation suite also completed with two exact floating-point failures concerning baseline inflation: `1.6870491605884785` versus `1.6870491605884783`. A documented tolerance is appropriate for numerical-process assertions, while exact digest checks should be reserved for intentional bitwise contracts. Two additional archived suites did not execute: browser controls lacked Playwright, and campaign cadence used a hard-coded nonexistent path. They are blocked tests, not passes.

### 3.3 Historical replay offers diagnostics, not holdout validation

**Table 1. Selected 2017–2024 historical replay metrics**

| Metric | Control MAE | Bounded MAE | Control RMSE | Bounded RMSE | Unit |
|---|---:|---:|---:|---:|---|
| Real GDP level | 216.362 | 210.714 | 273.417 | 264.863 | $bn |
| Nominal GDP | 1232.204 | 1220.794 | 1557.760 | 1538.982 | $bn |
| Unemployment | 1.709 | 1.698 | 1.738 | 1.726 | percentage points |
| Debt/GDP | 20.723 | 20.590 | 21.528 | 21.401 | percentage points |
| Revenue | 322.684 | 318.655 | 431.368 | 425.845 | $bn |
| Outlays | 501.060 | 470.638 | 557.035 | 521.040 | $bn |

![Figure 2. Real-GDP-level replay error, 2017–2024. Lower error in the bounded configuration is a replay diagnostic. The same period informed development, so this is not an untouched holdout or a causal evaluation of infrastructure legislation.](figures/figure2-replay-error.png)

The bounded configuration reduces real-GDP-level MAE by approximately 2.61% and RMSE by approximately 3.13% relative to control. Its decisions include a bounded IIJA partial proxy rather than a complete reconstruction of historical legislation and shocks. Annual observations through 2024 were inspected during discovery, and corrected equations or replay components entered calibration. Consequently, these improvements cannot demonstrate forecasting skill, unbiased generalization, or the real effect of the IIJA.

The official-data comparison found zero displayed-value mismatches over 68 common dates for each normalized FRED series. This is a useful data-integrity check. It does not undo prior inspection of the observations or convert authored determinant and social references into independent ground truth.

### 3.4 Controlled branches reveal trade-offs and missing horizons

**Table 2. Selected isolated 12-turn within-engine branch endpoints**

| Branch | Real GDP Δ ($bn) | Debt/GDP Δ (points) | Unemployment Δ (points) | Deficit Δ ($bn) |
|---|---:|---:|---:|---:|
| `infra_step_0.25` | +13.105 | +0.267 | −0.027 | +38.607 |
| `military_increase` | +41.745 | +0.997 | −0.085 | +140.539 |
| `welfare_ubi` | +168.238 | +3.132 | −0.342 | +466.882 |
| `ubi_dividend` | +255.738 | +2.432 | −0.520 | +432.788 |
| `healthcare_universal` | −3.584 | +2.833 | +0.008 | +362.847 |
| `lvt_enact` | +1.580 | −0.467 | −0.001 | −65.115 |

![Figure 3. Thirty-three isolated branch endpoints. Each point is a 12-turn within-engine contrast with identical pre-decision state. Positive real-GDP change can coincide with higher debt/GDP; zero endpoints can indicate absent channels or insufficient horizon rather than proof of no effect.](figures/figure3-counterfactual-map.png)

The infrastructure branch raises real GDP by 13.105 $bn while increasing debt/GDP by 0.267 points and deficit by 38.607 $bn. The UBI-labeled branches show larger modeled output and deficit responses, but their financing contracts must be inspected rather than inferred from labels. In particular, the Freedom Dividend text describes pairing with a VAT and approximate revenue neutrality, while the inspected legacy effect path specifies an outlay and zero associated revenue addition. This mismatch is an accounting-contract defect, not an empirical estimate of UBI.

Several branch/macro combinations have exactly zero endpoints. Social outcomes are not fully represented in the summarized branch CSV, and lagged effects can extend beyond 12 turns. The correct interpretation is therefore “no summarized endpoint response over this implementation and horizon,” not “the policy has no effect.” Fiscal-multiplier research provides a further warning against universal constants: estimated effects vary with country, period, slack, identification, and specification (Owyang et al., 2013).

### 3.5 A unique playthrough demonstrates confounding

The selected Nationalist run enacts Immigration Act reform at turn 0 and the Freedom Dividend at turn 15. During the RULE B window from turns 15 through 23, S falls from 52.7450 to 44.7371, a change of −8.0079 points. The same window contains 16 budget moves and six event records. It is therefore invalid to attribute the S decline to the dividend alone.

By turn 60, archived real GDP is 31,865.811 $bn, nominal GDP is 42,698.300 $bn, debt/GDP is 257.691%, unemployment is 5.039%, S is 49.615, and the stage is Early Decline. Relative to the actual no-op baseline, real GDP is 6,053.006 $bn higher, debt/GDP is 81.396 points higher, and S is 5.337 points higher. These contrasts describe the whole policy trajectory, not the marginal effect of any one Act.

The run also records 19 misinformation campaigns, four accepted lobbying offers, three election victories, and an end state with House 235, Senate 100, governors 50, and weighted approval 87.005. Such lopsided political outcomes are calibration diagnostics. They should not be publicized as plausible electoral predictions.

### 3.6 Research collection is not evidence promotion

On December 8, Observatory tests pass 9/9. Collection adds 16 pending-review records, of which 14 pass metadata relevance screening, with no duplicates or query errors. The resulting deck has 133 unique records: 35 foundations, 78 discoveries, 17 datasets, and three repositories. These counts measure research operations, not model validity. Promotion-gate tests appropriately reject endpoint-only, non-comparable, and missing-artifact candidates.

Targeted external checks reinforce the need for claim-level review. Spencer (2023) reports an Oregon synthetic-control estimate of 182 additional unintentional overdose deaths, a 23% increase, after decriminalization in a setting with relatively poor treatment access. That study rejects a universal assumed mortality decline but is not a transportable national game coefficient. Baxter et al. (2019) synthesize four Housing First randomized trials, all rated high risk of bias; they find improved housing stability but mixed or imprecise short-term health outcomes and no clear substance-use difference. Neither source supports a fixed universal homelessness or overdose elasticity.

## 4. Discussion

### 4.1 What the evidence supports

The strongest result is methodological: PoliSim-DBE can serve as a reproducible laboratory for inspecting assumptions, reproducing decisions, testing accounting identities, and comparing controlled branches. Complete traces make selected narratives auditable. No-op baselines expose systemic dynamics that would otherwise be misattributed to player choices. Source-aware research collection and explicit promotion gates create a route from interesting behavior to reviewable evidence.

The formal core is also well chosen. Deficit decomposition and debt-stock updating are exact algebraic commitments amenable to Lean. Logistic bounds can be proved independently of whether the chosen midpoint or premium is empirically plausible. Such proofs could prevent implementation drift if connected to executable fixtures.

### 4.2 What the evidence does not support

The current runs do not establish empirical accuracy, optimal policy, causal effects, electoral plausibility, or calibrated uncertainty. Determinism shows repeatability under an engine/input pair; it does not make the equations true. Structural tests show that specified rules execute; they do not validate those rules. Within-engine branch effects identify consequences of the implemented equations, not consequences in the real economy. Formal proofs preserve stated assumptions; they cannot decide whether those assumptions describe any population or period.

The absence of a pristine holdout is especially important. Replay improvements may reflect legitimate model corrections, but they remain in-sample until a versioned vintage and untouched temporal or episode holdout are evaluated against naive and rolling-origin benchmarks. Similarly, ten decision seeds cannot support P50–P90 intervals or structural robustness claims.

### 4.3 Development priorities

The immediate engineering priority is distribution integrity: synchronize the exact reviewed source on a non-main branch, inspect the full diff, execute portable tests, and verify an actual release artifact. The immediate accounting priority is to choose and test an explicit Freedom Dividend financing contract. The post-cap homelessness response ordering also requires correction so approval and sentiment consume realized, capped outcomes.

For calibration, debt changes should be decomposed across eras and cadences before any parameter change. Daily runs should remain read-only with respect to mechanics and coefficients: they can collect research, execute playthroughs, reproduce defects, and log findings. Weekly work can propose larger changes on a separate branch, backed by deduplicated daily evidence, accounting and cadence tests, counterfactuals, browser checks, multi-era evaluation, and holdout results. Neither workflow should silently merge into `main`.

For evidence governance, every promoted effect needs a claim-to-source mapping with population, intervention, comparator, outcome, unit, horizon, identification method, transportability limitation, model transformation, and sensitivity range. Pending review or metadata relevance is not approval.

## 5. Limitations

This study evaluates one recovered source snapshot and a small set of daily archives. The original chat was unavailable, GitHub main does not reproduce the reviewed build, and no verified public release exists. Browser and campaign-cadence suites did not execute locally. The candidate Lean code has not been compiled. Cross-day numeric tolerances are diagnostic choices, not proof of semantic equivalence. Historical replay lacks a pristine holdout; social and determinant references are partly authored. The counterfactual window is short, and selected branches omit some social outcomes. Persona objectives are stylized, and seed variation does not represent model uncertainty. Finally, no statistical inference across real-world populations is attempted or justified.

## 6. Conclusion

PoliSim-DBE v0.8.2 is best described as an **auditable counterfactual policy simulator under calibration**. Its daily runs reveal useful systemic behavior: pervasive debt escalation, stable decision traces amid tiny numeric differences, bounded replay improvement without holdout validity, and interpretable but confounded persona narratives. Its controlled branches provide a sound basis for within-engine experimentation, while its Observatory provides a governance structure for external evidence.

The path to a publishable validated model is therefore not more confident prose or larger batches of identical mechanics. It is stronger provenance, explicit accounting contracts, portable tests, immutable data vintages, untouched holdouts, parameter and structural uncertainty, longer-horizon counterfactuals, and machine-checked formal invariants connected to executable tests. Lean can prove the algebra; only empirical design can assess the economics.

## Data and code availability

The evidence used in this draft resides in the local project workspace under `analysis/`, `work/2026-12-08/game/reports/`, and `work/2026-12-08/research-observatory/reports/`. The accompanying audit, operations guides, social replay, and candidate Lean file are under `deliverables/`. These materials were created or verified locally on December 8, 2026. They were not pushed to GitHub as part of this draft, and no public release is claimed.

## Reproducibility appendix

From the workspace root, the principal commands are:

```bash
node work/2026-12-08/game/run_nightly.js 10 2026-12-08 work/2026-12-08/game/reports
python analysis/diagnose_runs.py
node deliverables/social/replay_and_render.js
python deliverables/social/verify_social_assets.py
node deliverables/paper/export_paper_data.js
```

The nightly command appends to calibration history and rewrites dated reports; use a separate output root for an isolated reproduction. The social replay verifies the archived trace, checks rounded claims, and records numeric differences. The paper-data export compares no-op end states with the December 8 archive under its documented numeric tolerance. The Lean compile command is intentionally not listed as completed evidence; it remains a future verification gate.

## References

Baxter, A. J., Tweed, E. J., Katikireddi, S. V., & Thomson, H. (2019). Effects of Housing First approaches on health and well-being of adults who are homeless or at risk of homelessness: Systematic review and meta-analysis of randomised controlled trials. *Journal of Epidemiology and Community Health, 73*(5), 379–387. [https://doi.org/10.1136/jech-2018-210981](https://doi.org/10.1136/jech-2018-210981)

Blanchard, O. (2019). Public debt and low interest rates. *American Economic Review, 109*(4), 1197–1229. [https://doi.org/10.1257/aer.109.4.1197](https://doi.org/10.1257/aer.109.4.1197)

de Moura, L., Kong, S., Avigad, J., van Doorn, F., & von Raumer, J. (2015). The Lean theorem prover (system description). In *Automated Deduction—CADE 25* (Lecture Notes in Computer Science, Vol. 9195, pp. 378–388). Springer. [https://doi.org/10.1007/978-3-319-21401-6_26](https://doi.org/10.1007/978-3-319-21401-6_26)

de Moura, L., & Ullrich, S. (2021). The Lean 4 theorem prover and programming language. In *Automated Deduction—CADE 28* (Lecture Notes in Computer Science, Vol. 12699, pp. 625–635). Springer. [https://doi.org/10.1007/978-3-030-79876-5_37](https://doi.org/10.1007/978-3-030-79876-5_37)

Escolano, J. (2010). *A practical guide to public debt dynamics, fiscal sustainability, and cyclical adjustment of budgetary aggregates*. International Monetary Fund. [IMF technical note](https://www.imf.org/-/media/Websites/IMF/imported-full-text-pdf/external/pubs/ft/tnm/2010/_tnm1002.ashx)

Federal Reserve Bank of St. Louis. (2026a). *Federal government debt: Total public debt as percent of gross domestic product (GFDEGDQ188S)* [Data set]. FRED. Retrieved December 8, 2026, from [https://fred.stlouisfed.org/series/GFDEGDQ188S](https://fred.stlouisfed.org/series/GFDEGDQ188S)

Federal Reserve Bank of St. Louis. (2026b). *Real gross domestic product (GDPC1)* [Data set]. FRED. Retrieved December 8, 2026, from [https://fred.stlouisfed.org/series/GDPC1](https://fred.stlouisfed.org/series/GDPC1)

Federal Reserve Bank of St. Louis. (2026c). *Unemployment rate (UNRATE)* [Data set]. FRED. Retrieved December 8, 2026, from [https://fred.stlouisfed.org/series/UNRATE](https://fred.stlouisfed.org/series/UNRATE)

Owyang, M. T., Ramey, V. A., & Zubairy, S. (2013). Are government spending multipliers greater during periods of slack? Evidence from twentieth-century historical data. *American Economic Review, 103*(3), 129–134. [https://doi.org/10.1257/aer.103.3.129](https://doi.org/10.1257/aer.103.3.129)

PoliSim-DBE Project. (2026a). *PoliSim-DBE v0.8.2 recovered source and consolidated audit* [Computer software source snapshot and audit]. Engine SHA-256 `c76635e3114de59f84ecb0fe4197718bd3629dc48722c37aeaa6c46b76d581de`.

PoliSim-DBE Project. (2026b). *Nightly persona traces, December 7–8, 2026* [Data set]. December 8 traces SHA-256 `40aab3a80c569956bc4cf537e6642619e96f090e0284e9b1788e9495f951aca6`.

PoliSim-DBE Project. (2026c). *Historical accuracy replay and controlled counterfactual diagnostics, December 8, 2026* [Data set]. Accuracy SHA-256 `6bb194a4c5a56fa524ae8d1a3b66fa1f09c5ae157de2ed369bdbff5659b278b7`; counterfactual SHA-256 `c416362d00f785fadd7c5fe229154927a3a0550fd48264354c6c51a201fa127f`.

Prachowny, M. F. J. (1993). Okun’s law: Theoretical foundations and revised estimates. *The Review of Economics and Statistics, 75*(2), 331–336. [https://doi.org/10.2307/2109440](https://doi.org/10.2307/2109440)

Sargent, R. G. (2013). Verification and validation of simulation models. *Journal of Simulation, 7*(1), 12–24. [https://doi.org/10.1057/jos.2012.20](https://doi.org/10.1057/jos.2012.20)

Spencer, N. (2023). Does drug decriminalization increase unintentional drug overdose deaths? Early evidence from Oregon Measure 110. *Journal of Health Economics, 91*, Article 102798. [https://doi.org/10.1016/j.jhealeco.2023.102798](https://doi.org/10.1016/j.jhealeco.2023.102798)

The mathlib Community. (2020). The Lean mathematical library. In *Proceedings of the 9th ACM SIGPLAN International Conference on Certified Programs and Proofs* (pp. 367–381). Association for Computing Machinery. [https://doi.org/10.1145/3372885.3373824](https://doi.org/10.1145/3372885.3373824)
