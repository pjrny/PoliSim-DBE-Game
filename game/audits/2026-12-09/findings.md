# Daily diagnostic findings — 2026-12-09

## Catch-up execution and source

- Scheduled date: **2026-12-09**; executed during the December 18 backlog recovery in `America/Chicago`.
- Source: local recovered `release/v0.8.3-audit` candidate; audited production pins match: **True**. Git commit identity is unavailable in the source-only copy and is not inferred.
- Nightly: **150/150 runs**; repeat comparison: **150 runs**, **0 decision-trace mismatches**, **0 runs with scalar end-state differences**.
- Test stages: **26 passed**, **0 failed/blocked**. See `release-checks/verification.json` and `commands.jsonl`.
- Research: **12 new pending-review records**, **10 metadata-relevant**, **0 approved**, **0 query errors**. Deck: **184 records**.
- Monte Carlo: model-based P50/P90/P99 scenario quantiles under authored priors; tails are weak and are not empirical confidence intervals.

## Open findings

### D20261209-C — systemic debt calibration — S1

RULE C tally: **150**. No-op debt/GDP increases were {'gfc2008': 49.6, 'realign2016': 71.7, 'dbe2030': 98.8}. These are systemic screening diagnostics, not independent causal findings or a justification for automatic coefficient changes.

### D20261209-B — policy-window inference — S2

RULE B tally: **1**. The recurring `realign2016/nationalist/s2` screen does not isolate budgets, events, statements, automatic stabilizers, or debt feedback. Paired counterfactuals are diagnostic only.

### D20261209-HOLDOUT — inspected references, not holdouts — S1

Annual observations through 2024 were inspected during discovery. Replay MAE/RMSE are in-sample diagnostics; social and determinant authored references are not independent ground truth. No 1–2% accuracy result or empirical validation is claimed.

## Largest comparable replay gaps

- 2008-2016: fred:med_income MAE 2924.1520 $ (N=9); fred:outlays_bn MAE 200.0704 $bn (N=9); fred:gdp_nominal MAE 175.9993 $bn (N=9); fred:gdp_level MAE 149.2433 $bn (N=9); fred:revenue_bn MAE 119.1543 $bn (N=9); fred:debt_gdp MAE 13.8958 percentage_points (N=9); fred:unemployment MAE 1.2893 percentage_points (N=9); fred:inflation MAE 0.7694 percentage_points (N=9).
- 2017-2024: fred:med_income MAE 3163.6052 $ (N=8); fred:gdp_nominal MAE 1232.2042 $bn (N=8); fred:outlays_bn MAE 501.0596 $bn (N=8); fred:revenue_bn MAE 322.6841 $bn (N=8); fred:gdp_level MAE 216.3616 $bn (N=8); fred:debt_gdp MAE 20.7228 percentage_points (N=8); fred:inflation MAE 1.7195 percentage_points (N=8); fred:unemployment MAE 1.7092 percentage_points (N=8).

## Disposition

- Preserve the systemic debt issue and missing-decision research queue for weekly review.
- Do not auto-promote research, counterfactual effects, or Monte Carlo priors.
- Any failed or blocked stage remains visible in the run log and must be resolved before a promotable weekly candidate.
