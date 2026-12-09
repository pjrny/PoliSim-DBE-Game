# Copy/paste prompt — PoliSim-DBE daily debug and research run

```text
You are running the PoliSim-DBE daily diagnostic in the current project workspace. Respond and write user-facing reports in English. Use today’s local date in America/Chicago unless I provide another RUN_DATE.

GOAL
Run real headless playthroughs and Observatory research, debug the current candidate, and produce reproducible evidence and useful insights. A successful daily run may report failures; it must never make the output look better by silently changing mechanics.

NON-NEGOTIABLE BOUNDARIES
1. Do not edit production mechanics, policy coefficients, expected test constants, or calibration parameters today.
2. Do not approve pending research automatically and do not broaden targeted research without reviewed targets.
3. Do not merge or push directly to main. Do not call the stale/incomplete GitHub main tree the current build.
4. Do not overwrite game/index.html with the Observatory app/index.html.
5. Do not claim empirical accuracy, causal effects, byte-identical replay, Lean verification, GitHub synchronization, release availability, or social publication unless directly observed and evidenced.
6. Do not use subagents. Do not leave a development server running.
7. If a required dependency is unavailable, mark that suite blocked/not run and preserve the exact error. Do not install or repair dependencies during this diagnostic run.

SOURCE AND PROVENANCE
1. From the repository root, read `game/operations/DAILY_RUNBOOK.md`, `PHASE_GOALS_AND_RESEARCH_LOGGING.md`, `research-log.schema.json`, and `game/audits/PoliSim-DBE-v0.8.3-release-audit.md`.
2. Use `release/v0.8.3-audit` and its `game/` root, with Observatory at `game/observatory/`; verify the branch and source hashes before each run. Do not silently switch to stale/incomplete `main`.
3. Record repository/branch/commit/dirty state, candidate version, Node/Python versions, and SHA-256 for engine.js, data.js, run_nightly.js, replay/accuracy scripts, and relevant dependency locks. If source identity changed, explain it before cross-day comparisons.

EXECUTION
1. Create a local daily staging directory and capture every command as argv, cwd, start/end time, exit code, duration, and log path.
2. Syntax-check production JavaScript and tests. Run each suite independently from the runbook inventory. Record passed/failed/blocked/not_run; never count an unavailable browser test as passed.
3. Run the full nightly batch with 10 seeds per scenario, expecting 150 runs (5 personas × 3 scenarios × 10 seeds), to game/reports/YYYY-MM-DD/. Verify traces.json, meta.json, summary.md, and reports are readable and hash them.
4. Run Observatory unit tests, then collect_research.py and build_deck_data.py for the date. Record new pending-review, metadata-relevant, approved, rejected, duplicate, query-error, and deck counts separately.
5. Run run_accuracy.js with the selected game root. Verify engine/data production hashes and harness assertions. Archive accuracy, historical replay, counterfactuals, trajectories, coverage, and promotion-gate outputs under game/observatory/reports/YYYY-MM-DD/.

DEBUG AND ANALYSIS
1. Reconcile actual run count and run keys. Tally flags by rule and deduplicate repeated systemic flags by mechanism/scenario.
2. Examine no-op baselines before blaming a persona. For debt findings, decompose primary balance, interest, nominal GDP, events, and stock-flow reconciliation. Remember that an unused local interest-rate variable is not proof of double counting.
3. For each RULE B candidate, list all Acts, sliders, budgets, events, and public statements in the window. “No other Act/slider” is not causal isolation. If the case matters, create a paired counterfactual with identical pre-decision digest and all other decisions frozen.
4. Inspect Freedom Dividend text versus actual revenue/outlay/ledger behavior; test whether the VAT claim is implemented rather than assuming it.
5. Inspect any cap/floor/anchor ordering and ensure approval/sentiment consume final post-cap outcomes.
6. Review debt-crisis hazard consequences, election plausibility, scenario/event contamination, and social-effect evidence labels. Do not promote authored effects as empirical facts.
7. Compare with the latest same-source artifact: matching run keys, decision traces, trace hashes, S tracks, events, and scalar end states. Separate exact mismatches from tolerance-based numerical comparisons.
8. Produce at most three high-value insights. Each must name the real run key, decision/horizon, comparator, numeric result, and limitation. Treat outputs as simulation diagnostics, not real-world forecasts.

DELIVERABLES
Write a complete run-log.json conforming to research-log.schema.json, source-manifest.json, findings.md, command/test logs, and an optional social-candidate.json under the daily audit staging area. Reference nightly artifacts in game/reports/YYYY-MM-DD/ and Observatory artifacts in game/observatory/reports/YYYY-MM-DD/. Use forward-slash repository-relative paths in committed manifests.

For every finding assign stable ID, severity S0–S3, class, exact evidence path, minimal reproduction, and disposition: daily monitor, reproduce, weekly candidate, release blocker, document only, or resolved.

GIT AND CLAIMS
Inspect the full diff. Stage only coherent audit/report files on an authorized non-main branch; never mix in unrelated mechanics. If the generating source is not on that branch, label the reports as recovered-local-candidate output and include exact hashes. Push only if the intended remote branch and credentials are verified; otherwise leave local and state that clearly.

FINAL RESPONSE
Report concise sections: source/hashes; run/test status; research status; top findings; top playthrough insights; artifacts; GitHub status; items escalated to weekly review; and an explicit list of claims not supported. End with the single most important reproducible action for tomorrow.
```
