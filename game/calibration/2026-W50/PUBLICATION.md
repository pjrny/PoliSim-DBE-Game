# Recovered daily and weekly evidence — 2026-W50

## Publication scope

- Target branch: `feature/2026-W50-calibration-observatory`
- Branch base before this recovery commit: `96b01224ff39cd8f772c94d10dd515b8b363b7d8`
- Recovered scheduled dates: 2026-12-09, 2026-12-10, 2026-12-11, 2026-12-13, 2026-12-14, 2026-12-15, 2026-12-16, 2026-12-17, 2026-12-18; existing December 8 and December 12 evidence is reused.
- All nine fresh `run-log.json` files passed JSON Schema validation. The aggregate verification is in `game/operations/recovery/2026-W50/daily-recovery-verification.json`.
- Weekly verdict: **needs_more_evidence**. No mechanics or coefficient candidate was promoted.
- Optimization: the archived recovery orchestrator uses equivalent batched syntax checks; the branch's existing Observatory production sources were not overwritten.

## Where to look

- Weekly narrative: `game/calibration/2026-W50/review.md`
- Gates: `game/calibration/2026-W50/gate-verdict.json`
- Daily evidence index: `game/calibration/2026-W50/evidence-index.json`
- Optimization digest: `game/calibration/2026-W50/optimization/optimization.md`
- Daily run logs: `game/audits/YYYY-MM-DD/run-log.json`
- Compact nightly reports: `game/reports/YYYY-MM-DD/`
- Observatory diagnostics: `game/observatory/reports/YYYY-MM-DD/`
- Recovery tools and verification: `game/operations/recovery/2026-W50/`

## Call or reproduce

From a fresh checkout, install the locked dependencies and validate a daily log:

```bash
cd game
npm ci
node scripts/validate_research_log.js audits/2026-12-18/run-log.json
```

Run the branch's current Observatory diagnostics for a new dated run:

```bash
cd game
node observatory/run_daily_diagnostics.js --date YYYY-MM-DD
```

That command uses the branch's current sources and creates new evidence; it does not rewrite the recovered historical records or claim byte-identical reproduction of their original workspace. The archived recovery scripts retain their original workspace paths and commands for auditability.

## Raw-data boundary

Large raw nightly traces, repeat traces, Monte Carlo sample ledgers, and full cadence trajectories are not republished. Their sizes and SHA-256 hashes are listed in `publication-manifest.json`; compact reports, counterfactuals, accuracy results, quantiles, CSV/Markdown summaries, and run manifests are included. This preserves retrievable evidence without bypassing the repository's raw-trace size policy.

No empirical accuracy, causal identification, Lean runtime verification, release availability, or external cloud deployment is implied by this branch publication.
