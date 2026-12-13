# Daily diagnostic findings — December 12, 2026

## Baseline preserved

- Source: `release/v0.8.3-audit` at base commit `60f6793c899a`; v0.8.3 engine/data hashes match the release pins.
- Release verification: **21 passed, 0 failed**. Observatory Python: **9 passed, 0 failed**.
- Nightly: **150 runs** (10 seeds × 5 personas × 3 scenarios), 60 quarterly turns per run.
- Repeatability: both December 12 batches produced SHA-256 `b5da6b50675f9d951fe5a0c9be312b10a43323d23bae2546fd21957be94deaa9`; 150/150 decision traces match and no numeric end-state differences were observed.
- Research: 8 new pending records, 5 metadata-screened relevant, 0 approved. One Crossref query returned HTTP 429; the run is inconclusive, not a clean collection pass.
- The Observatory payload contains 141 unique records. Its baseline payload intentionally has no counterfactual run because that stage failed.
- Research collector wall-clock duration was not recovered. Its command record uses `duration_seconds: null`; null means unavailable, not a measured zero.

## Open findings

### D20261212-ACCURACY-PATH — accuracy orchestration path failure — S2

The replay and per-era accuracy scoring completed and the harness assertions passed. Counterfactuals then failed with `Cannot find module '../js/data.js'` when invoked using `--game-root ..`. No counterfactual artifact was produced. The original failure log is retained before the portability repair.

### D20261212-C — systemic debt calibration — S1

All 150 runs triggered RULE C, with no-op debt/GDP increases of 49.6 points (`gfc2008`), 71.7 points (`realign2016`), and 98.8 points (`dbe2030`). These are screening diagnostics, not 150 independent causal findings. No coefficient was tuned to hide them.

### D20261212-B — policy-window inference — S2

One RULE B screen remains for `realign2016/nationalist/s2`. It does not isolate budgets, events, statements, automatic stabilizers, or debt feedback and is not causal evidence.

### D20261212-HOLDOUT — inspected references, not holdouts — S1

Annual observations through 2024 were inspected during discovery. Replay MAE/RMSE are in-sample diagnostics; social and determinant authored references are not independent ground truth. No 1–2% accuracy result or empirical validation is claimed.

### Largest confirmed comparable replay gaps

For 2017–2024 control replay: nominal GDP MAE **1232.2042 $bn**, outlays **501.0596 $bn**, revenue **322.6841 $bn**, real GDP **216.3616 $bn**, debt/GDP **20.7228 percentage points**, median income **3163.6052 dollars**, inflation **1.7195 percentage points**, and unemployment **1.7092 percentage points** (N=8 each).

For 2008–2016 control replay, the largest native-unit MAE values include outlays **200.0704 $bn**, nominal GDP **175.9993 $bn**, and real GDP **149.2433 $bn**. Rankings never combine incompatible units.

## Disposition

- Repair the accuracy path defect with a regression test, then rerun the failed stage.
- Keep debt and missing-decision work as pending weekly candidates; do not auto-promote research or mechanics.
- A full December 8–14 weekly review cannot be completed on December 12; missing days remain explicitly blocked.
