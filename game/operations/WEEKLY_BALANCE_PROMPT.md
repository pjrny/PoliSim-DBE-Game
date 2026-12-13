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
6. Keep legal/formal validity, JavaScript runtime conformance, and empirical calibration as separate verdicts. A Lean proof cannot validate an elasticity, tax base, causal effect, or forecast. Never change a statutory rate automatically or infer authority for a broad current-law federal VAT from the reviewed repositories.

INPUTS
From the repository root, read `game/operations/WEEKLY_RUNBOOK.md`, `PHASE_GOALS_AND_RESEARCH_LOGGING.md`, `research-log.schema.json`, the v0.8.3 release audit, and the previous seven daily `game/audits/YYYY-MM-DD/run-log.json`, `source-manifest.json`, and `findings.md` plus their nightly and Observatory artifacts. When a candidate touches a legal or tax rule, also read `game/formal/EXTERNAL_LEGAL_SOURCES.md` and `game/formal/PROOF_ROADMAP.md`. Start from `release/v0.8.3-audit` and wait for missing days rather than fabricating evidence. The first scheduled review covers December 8–14 and runs after the December 15 daily diagnostic.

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

PHASE 4A — CONDITIONAL LEGAL/TAX FORMAL GATES
If the candidate changes or relies on a statutory, regulatory, or tax rule, complete this track before proposing promotion. Otherwise record `not_applicable`; do not run a full legal-corpus build merely as a weekly ritual.

1. SOURCE IDENTITY AND REUSE: Pin the immutable upstream commit. Hash the exact source files, source snapshots, toolchain, dependency lockfiles, and verification scripts used. Review license text before copying or redistributing code; a badge or public repository alone is insufficient. Preserve independently authored versus copied code status. Follow the repository-specific classifications in `game/formal/EXTERNAL_LEGAL_SOURCES.md` rather than treating all Lean sources as equivalent.
2. PRIMARY LAW: Record the official USC/eCFR citation and URL, publisher edition or release point, retrieval date, effective date, taxable year, applicability, exceptions, units, and rounding. Historical runs require contemporaneous and effective-date evidence, not a silent application of current law. Route ambiguous legal readings to human review.
3. ISOLATED BUILD: Compile the named used modules in a separate project with the upstream pinned toolchain and declared resource budget. Do not upgrade or replace the game's Lean 4.19.0/Mathlib v4.19.0 core. Missing tools, excess resource needs, or uncompiled modules are `blocked`, never `passed`.
4. PROOF TRUST: Scan the complete used source/dependency closure for `sorry`, `admit`, custom `axiom`, `native_decide`, `implemented_by`, `extern`, unsafe declarations, kernel-check bypasses, and warning/trust suppressions. Audit the exact declarations used with `#print axioms`; permit only the explicitly declared standard logical axioms `propext`, `Classical.choice`, and `Quot.sound`. `native_decide` is not automatically a counterexample, but it fails this narrow trust policy. Record negative controls and do not generalize a selected-file scan to an entire repository.
5. RUNTIME CONFORMANCE: Cross-check the formal specification against JavaScript fixtures covering percent-versus-fraction rate scale, cents-versus-$bn units, rounding, bracket boundaries, filing status where applicable, taxable-year boundaries, applicability/exceptions, and negative controls. Use explicit floating-point tolerances where needed. A proof about natural or real numbers is not proof of IEEE-754 runtime behavior.
6. THREE INDEPENDENT VERDICTS: Report `legal_formal`, `runtime_conformance`, and `empirical_calibration` separately, each as passed/failed/blocked/not_applicable with evidence. Never substitute one for another. Statutory arithmetic does not calibrate the GDP tax base, avoidance, compliance, behavioral elasticity, net revenue, or macroeconomic effects.
7. ARCHIVE: Store applicable commands, logs, source/dependency hashes, axiom output, fixtures, negative controls, and verdicts under `game/calibration/YYYY-Www/results/legal/`; link them from `evidence-index.json`, `source-manifest.json`, and `gate-verdict.json`. Preserve failed and blocked evidence.
8. SCENARIO FIREWALL: Keep VAT and any other counterfactual tax authority explicitly labeled as authored scenario assumptions unless separate primary legal evidence supports them. Do not auto-apply a statutory-rate update or promote a legal module without human review.

PHASE 5 — DELIVER
Write game/calibration/YYYY-Www/proposal.md, evidence-index.json, source-manifest.json, candidate.diff when applicable, results/, gate-verdict.json, and review.md. Include the three legal/tax verdicts and their artifact links when applicable. Overall verdict must be promotable_candidate, needs_more_evidence, rejected, or blocked. A promotable candidate still requires explicit human merge/release review.

Inspect the complete final diff. Push only the named non-main branch when credentials are verified; report actual branch/head or local-only status. Do not claim a release, empirical validation, causal identification, or Lean proof merely because structural gates pass.

FINAL RESPONSE
Summarize what the week established; distinct high-priority issues; selected candidate and rationale; exact changes or no-change decision; every gate result, including legal/formal, runtime-conformance, and empirical-calibration verdicts when applicable; worse/regressed outcomes; artifact paths; branch/push status; unsupported claims; and the single highest-value diagnostic for next week.
```
