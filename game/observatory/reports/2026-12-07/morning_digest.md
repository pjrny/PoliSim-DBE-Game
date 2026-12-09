# PoliSim-DBE nightly + Evidence Observatory — 2026-12-07

## Production integrity

- Engine SHA-256: `c76635e3114de59f84ecb0fe4197718bd3629dc48722c37aeaa6c46b76d581de` — matched.
- Data SHA-256: `2d84be901f6899ff29789c4359b948d64ae16eccef451b1184e0c55122524763` — matched.
- No production equations, data files, candidates, or promotion decisions were changed.

## Existing persona simulation

- Completed 150 deterministic runs: 5 personas × 3 scenarios × 10 seeds.
- Calibration flags: 151 total — RULE B ×1 and RULE C ×150. These remain open calibration findings, not automatic change requests.
- Full game report: `/mnt/agents/output/game/reports/2026-12-07/summary.md`.

## Foundational research collection

- Mode/domain: foundational rotation / `debt_accounts`.
- New discovery metadata: 16 records; 2 conservatively screened as relevant review candidates.
- Screened out: 14; duplicates: 0; query errors: 0.
- Low-yield runs: 0; domain stopped: false.
- No methodology or coefficients were approved. Discovery metadata remains pending review.

## Historical replay and accuracy

- Replay/accuracy timestamp: `2026-12-07T04:06:37.162Z`.
- Harness assertions passed with zero failures.
- The matched raw replay, coverage input, normalized accuracy, counterfactuals, and trajectories are stored together in `reports/2026-12-07/`.
- Historical coverage contains 60 reviewed entries. The executed IIJA action remains a bounded partial proxy, not an exact reconstruction.
- The bounded proxy's 2017–2024 GDP-level MAE is 210.7139 $bn versus control 216.3616 $bn. This is a diagnostic result, not a promotion.
- Social, determinant, and polling references retain their comparability warnings. Scores remain per-era and per-metric in native units; no aggregate accuracy percentage is used.

## Independent counterfactuals

- 33 branches generated from fresh states with exactly one executed policy decision per treatment branch.
- All branches have matching pre-decision full-state digests and first divergence at decision turn 6.
- All 33 treatment and control endpoints pass the debt-stock identity check at the 0.5-percentage-point tolerance.
- Replay-only epidemic drivers remain firewalled from these branches.

## Promotion status

No production promotion occurred. Canonical endpoint-only, non-comparable-primary, and missing-artifact probes were all rejected. Research may propose changes, but only reproducible multi-era benchmarks satisfying all policy, identity, cadence, comparability, counterfactual, disclosure, and reproducibility gates may promote them.

Through-2024 observations are inspected calibration references, not pristine holdouts. Internal determinism is not empirical accuracy.
