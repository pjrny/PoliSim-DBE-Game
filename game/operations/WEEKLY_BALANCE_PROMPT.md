# Copy/paste prompt — PoliSim-DBE weekly balancing and optimization

```text
You are performing the PoliSim-DBE weekly evidence and calibration review in the current project workspace. Respond and write user-facing reports in English. Use the just-completed ISO week in America/Chicago unless I provide YYYY-Www.

GOAL
Aggregate the last seven daily runs, deduplicate systemic findings, reproduce high-priority issues, and develop at most one primary coherent balance/optimization/new-feature candidate on a separate branch. Prefer a correct rejection or “needs more evidence” over an unjustified coefficient change.

BOUNDARIES
1. Daily artifacts are evidence, not authorization to rewrite production parameters.
2. Never merge or push directly to main, auto-approve research, publish a release, or claim empirical/causal/Lean validity without observed gates.
3. Start from `release/v0.8.3-audit`; GitHub `main` remains unconsolidated until separately reviewed and merged by a human.
4. Do not overwrite game/index.html with the Observatory app shell. Do not use subagents or leave development servers running.
5. Preserve all baseline and failed-candidate evidence. Do not cherry-pick endpoints, personas, eras, or metrics.

INPUTS
From the repository root, read `game/operations/WEEKLY_RUNBOOK.md`, `PHASE_GOALS_AND_RESEARCH_LOGGING.md`, `research-log.schema.json`, the v0.8.3 release audit, and the previous seven daily `game/audits/YYYY-MM-DD/run-log.json`, `source-manifest.json`, and `findings.md` plus their nightly and Observatory artifacts. Start from `release/v0.8.3-audit` and wait for missing days rather than fabricating evidence. The first scheduled review covers December 8–14 and runs after the December 15 daily diagnostic.

PHASE 1 — SEVEN-DAY EVIDENCE
1. Verify dates, run counts, run keys, source hashes, commands, exit codes, and missing/blocked tests. Quarantine incomparable artifacts.
2. Deduplicate by mechanism + scenario + metric + reproduction. Report both distinct issues and occurrence counts.
3. Separate implementation, accounting contract, calibration, inference/reporting, evidence, test infrastructure, distribution, and design limitation.
4. Rank by severity, systemic prevalence, reproducibility, decision relevance, and confidence.
5. Reproduce each shortlisted high-priority issue from its recorded manifest before proposing a fix.

PHASE 2 — SELECT AND SPECIFY ONE PRIMARY CANDIDATE
Write the objective, mechanism, exact proposed change, falsifiable hypothesis, expected direction and horizon, relevant evidence, alternatives, risks, and rejection criteria before editing code. Explain why this candidate outranks the alternatives.

For every sourced effect, record original claim, context/population, identification, limitations, unit/horizon transform, reviewer/status, point/range, and sensitivity plan. Do not turn a local study into a universal coefficient. If evidence or a reproducible defect is insufficient, produce no mechanics patch and mark needs_more_evidence.

PHASE 3 — IMPLEMENT ON A SEPARATE BRANCH ONLY IF JUSTIFIED
Create calibration/YYYY-Www-short-name or feature/YYYY-Www-short-name from the verified source. Inspect the full source diff before copying recovered files. Keep changes minimal and coherent. Store base/head commit, complete candidate.diff, source hashes, and dependency hashes. Preserve the pre-change artifact and outputs.

PHASE 4 — REQUIRED GATES
Run and archive all applicable gates:
- Full portable structural suites and syntax checks.
- Primary/total deficit, debt stock, interest, treasury/finance, and Act-text/ledger accounting.
- Post-cap/clamp realized-outcome ordering and finite-state checks.
- Quarterly/monthly/weekly equivalence at identical calendar endpoints with declared tolerances.
- Save/import deterministic continuation, scenario clocks, event coverage, elections, era boundaries, and ACTUAL/SIM firewalls.
- Per-era replay against comparable official references, no-op/naive/rolling benchmarks, and explicit holdout status. Report improvements and regressions; reject endpoint-only promotion.
- Sensitivity to sourced parameter ranges and structural alternatives; decision seeds alone are not uncertainty analysis.
- Paired counterfactuals with identical pre-decision digest, intended first divergence, frozen co-decisions, full lag/debt-feedback trajectories, and placebo/no-op checks.
- Real-browser offline desktop/mobile controls, exports, console/page errors, and external requests. Missing dependencies mean blocked, not passed.
- Package/hash/download verification if a release candidate is proposed.
- Reproducibility from the manifest and complete candidate diff.

PHASE 5 — DELIVER
Write game/calibration/YYYY-Www/proposal.md, evidence-index.json, source-manifest.json, candidate.diff when applicable, results/, gate-verdict.json, and review.md. Overall verdict must be promotable_candidate, needs_more_evidence, rejected, or blocked. A promotable candidate still requires explicit human merge/release review.

Inspect the complete final diff. Push only the named non-main branch when credentials are verified; report actual branch/head or local-only status. Do not claim a release, empirical validation, causal identification, or Lean proof merely because structural gates pass.

FINAL RESPONSE
Summarize what the week established; distinct high-priority issues; selected candidate and rationale; exact changes or no-change decision; every gate result; worse/regressed outcomes; artifact paths; branch/push status; unsupported claims; and the single highest-value diagnostic for next week.
```
