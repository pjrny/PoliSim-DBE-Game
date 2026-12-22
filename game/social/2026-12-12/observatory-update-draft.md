# PoliSim-DBE Observatory update — unpublished social draft

**UNPUBLISHED HANDOFF.** No social network action has been performed. Review the copy, destination, public branch availability, and claim-level evidence before posting.

## Proposed post copy

A simulation should show its uncertainty—and its errors.

The new PoliSim-DBE Evidence Observatory adds downloadable diagnostics, Monte Carlo scenario projections, ranked research gaps, external-event tracking, and machine-checked formal invariants.

What we verified:

- 150 nightly runs across five personas, three scenarios, and ten decision seeds.
- 1,200 genuine Monte Carlo sampled paths, plus 1,200 internal no-op baselines.
- A second full batch reproduced every raw sample byte-for-byte.
- 31 downloadable evidence artifacts and 25 passing release suites.
- Five formal refinement modules, with 20 kernel-accepted Lean declarations.

The most important result is not a victory claim. The 1–2% historical error target remains unmet. In the within-metric research triage, CPI inflation, unemployment, and debt/GDP have the largest inspected cross-era relative-error signals. Weekly optimization remains blocked by incomplete daily evidence. Ten external events are listed for review, but none has been executed, tested, or promoted. Campaign/party/voter drift is not yet measured.

No production mechanics were changed or promoted by this diagnostics change set.

Read the original methods paper and the new evidence addendum:
https://github.com/pjrny/PoliSim-DBE-Game/tree/feature/2026-W50-calibration-observatory/game/research/papers

*Simulation diagnostics, not real-world forecasts. Monte Carlo tails are conditional scenario quantiles, not empirical confidence intervals. Historical observations through 2024 are inspected calibration references, not pristine holdouts.*

#PoliSimDBE #PolicySimulation #OpenScience #FormalMethods

## Claim ledger for reviewers

- Nightly: 150 runs and 151 flags (150 Rule C, one Rule B); `game/observatory/reports/2026-12-12/daily_status.json`.
- Monte Carlo: 150 cells, eight samples per cell, 1,200 sampled paths and 1,200 no-op baselines; `monte_carlo.json` in the same directory.
- Reproduction: all 1,200 raw samples byte-identical, no excluded fields; raw SHA-256 `e67657e483056d0ef954cda80c109aa968933429a6233cd65dbfa515ed02e927`; `monte_carlo_reproduction.json`.
- Research triage leaders: inflation 49.55905265413804%, unemployment 28.96174789528215%, debt/GDP 16.377765562980116%; these are within-metric heuristics, not pooled accuracy or causal rankings; `research_priority_queue.json`.
- Weekly status: blocked, one complete daily input, next eligible review December 15, 2026; `weekly_balance_2026-W50.json`.
- External events: ten pending-review candidates, all not executed/not tested/not promoted; `external-events.json`.
- Formal verification: 20 declarations across the original core and refinement modules 1–5; standard foundational axioms only where reported; `formal-verification.json`.
- Release checks: 25 passed and zero failed; `game/audits/2026-12-12/release-checks/verification.json`.
- Production hashes remained `ff4605c1c8eafc7bb058c5724409fc7a7a66ba555438d18369cfc5218b3decfb` for `engine.js` and `a49404b1cfd491db52229a412a409e552e1b2607594ff1bf6769ff8a3130fb6b` for `data.js`.

## Do not say

- “1–2% accurate,” “validated forecaster,” “causal proof,” or “out-of-sample holdout result.”
- “Monte Carlo confidence intervals” or “posterior probabilities.”
- “Weekly optimization succeeded.”
- “Voter drift was measured.”
- “External events were implemented.”
- “Social post published.”
