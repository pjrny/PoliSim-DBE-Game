# PoliSim-DBE — Daily Debug and Observatory Runbook

**Purpose:** produce a trustworthy daily diagnostic record from real playthroughs, not to tune coefficients automatically.  
**Default timezone:** `America/Chicago`  
**Daily authority:** read/run/log only for production mechanics. No coefficient edits, no evidence auto-approval, no direct push to `main`, no release/publication claim without observed verification.

## 1. Inputs and source selection

1. Use the current workspace as the execution root.
2. Use `release/v0.8.3-audit`; from the repository root the game is `game/` and the Observatory is `game/observatory/`. Do not use stale/incomplete `main`.
3. Record candidate version, branch/commit if any, dirty state, runtime versions, and SHA-256 for engine, data, nightly runner, and Observatory scripts.
4. If source identity differs from the prior day, stop automatic cross-day comparisons until the change is explained.
5. Never copy `app/index.html` over `game/index.html`.

Suggested local variables in Git Bash:

```bash
export RUN_DATE="$(date +%F)"
export GAME_ROOT="game"
export OBS_ROOT="game/observatory"
mkdir -p "$GAME_ROOT/audits/$RUN_DATE"
```

Use the actual current candidate when it changes; do not silently keep running an old recovered directory.

## 2. Preflight and test ledger

1. Confirm Node, Python, required files, available disk space, and Git identity/access.
2. Parse-check production JavaScript and the test file before execution.
3. Run every listed suite independently and capture stdout/stderr, exit code, duration, and log hash.
4. Use statuses `passed`, `failed`, `not_run`, or `blocked`. Missing Playwright means the browser suite is **blocked**, not passed or mechanically failed.
5. Do not repair tests, change expected constants, or install dependencies during the diagnostic run. Write a proposal for weekly/development work instead.

Minimum suite inventory from the reviewed candidate:

```text
test.js
test_time_macro.js
fiscal_test.js
test_finance_corrections.js
test_media_outcomes.js
test_industrial_dynamics.js
test_campaign_cadence.js
test_vnext_integration.js
test_nightly_rules.js
test_ai_isolation.js
test_candidate_elections.js
test_election_resolution.js
test_court.js
support_vnext_test.js
test_theme_static.js
test_vice_balance.js
test_weekly_events.js
validate.js
test_browser_controls.js
```

## 3. Run the nightly laboratory

From the workspace root:

```bash
node "$GAME_ROOT/run_nightly.js" 10 "$RUN_DATE" "$GAME_ROOT/reports" \
  > "$GAME_ROOT/audits/$RUN_DATE/nightly.txt" 2>&1
```

Expected configuration for a full daily run:

- 5 personas × 3 scenarios × 10 seeds = 150 runs.
- 60 quarterly turns unless the versioned configuration says otherwise.
- Data of record: `$GAME_ROOT/reports/$RUN_DATE/traces.json`.
- Human digest: `summary.md`; machine metadata: `meta.json`.

Do not compare an incomplete batch with a complete prior batch without marking the missing run keys.

## 4. Run Observatory tests, collection, and replay

From the Observatory directory:

```bash
cd "$OBS_ROOT"
python -m unittest discover -s tests -v
python scripts/collect_research.py --date "$RUN_DATE"
python scripts/build_deck_data.py --date "$RUN_DATE"
node run_accuracy.js --date "$RUN_DATE" --game-root "$(cd ".." && pwd -W)"
```

Return to the workspace root afterward. If the working-directory conversion is not available, pass the absolute Windows game path explicitly.

Rules:

- Collection produces **pending-review** candidates, not approved evidence.
- Preserve query errors and low-yield outcomes; do not repeatedly broaden queries when targeted review prerequisites are absent.
- Verify that replay production hashes match the selected candidate.
- Treat IIJA and other bounded decisions as the partial proxies documented by the harness.
- Record whether annual observations were already inspected. Never relabel them as a fresh holdout.

## 5. Analyze playthroughs and bugs

For every high-priority flag:

1. Identify scenario/persona/seed, decision turn, trace hash, and complete relevant event/budget history.
2. Compare against the actual no-op baseline from the same artifact, not only an “actual” scripted track.
3. Classify as implementation, accounting contract, calibration, inference/reporting, evidence, test infrastructure, distribution, or design limitation.
4. Determine whether RULE B’s window includes budget moves, events, statements, debt feedback, or automatic stabilizers. If yes, reject causal wording.
5. Reproduce with an isolated paired branch: identical pre-decision digest and seed; freeze every other decision; record first divergence and full trajectory.
6. Check debt identity, finite state, cadence, clamps/floors, election timing, save/import, and scenario firewall where relevant.
7. Deduplicate systemic flags by mechanism and scenario so 150 seed rows do not look like 150 independent bugs.

Daily insight standard:

- State the observed result, comparator, horizon, unit, and uncertainty/limitation in the same paragraph.
- Prefer a surprising decision pattern, trade-off, nonlinear response, or failed expectation over a generic leaderboard.
- Never say a policy “works” in the real world based solely on the game.

## 6. Cross-day reproducibility

Compare today with the most recent artifact from the same code/data hashes:

- Matching run keys and decision traces.
- Trace hashes and scalar end states.
- S tracks and event sequences.
- Exact mismatches separately from tolerance-based numerical differences.
- Changed decisions at any scale are high priority; floating-point-scale state changes require tolerance rules, not a byte-identical claim.

The 2026-12-07/08 audit found 0 decision mismatches, 86/150 runs with scalar differences, and maximum absolute scalar change `7.275957614183426e-11`. This is the baseline interpretation example, not a permanent tolerance.

## 7. Required outputs

Write locally under `game/audits/$RUN_DATE/` in the synchronized source branch, or stage under `deliverables/daily/$RUN_DATE/` when the source branch is not writable:

```text
run-log.json                 conforms to research-log.schema.json
source-manifest.json          exact source/input/output hashes
findings.md                  ranked findings with reproduction and evidence
commands.jsonl               exact command/cwd/exit/duration records
nightly.log                  full runner output
observatory-tests.log        test output
collect-research.log         collection result
accuracy.log                 replay result
social-candidate.json        optional, only when a genuine run supports it
```

Reference, rather than duplicate when appropriate:

```text
game/reports/$RUN_DATE/
game/observatory/reports/$RUN_DATE/
```

## 8. GitHub disposition

1. Inspect the full diff before staging.
2. Use a reviewed non-`main` operations/audit branch. Do not commit unrelated source changes with reports.
3. Bind every report to the source hash that produced it. If that source is not in the branch, say “generated from recovered local candidate” and include its hashes.
4. Keep large trace/trajectory artifacts as separate files or verified release/CI artifacts; never embed them in JavaScript/HTML.
5. Push only when credentials and the intended remote branch are confirmed. Report the observed branch/head; otherwise mark artifacts **local only**.
6. Never claim a release or download is available until the actual downloaded artifact passes integrity and smoke checks.

## 9. Daily completion template

```markdown
# Daily diagnostic — YYYY-MM-DD

- Source/version/hashes:
- Runs completed / expected:
- Tests passed / failed / blocked / not run:
- Observatory records added / relevant / approved:
- New or recurring high-priority findings:
- Most interesting supported playthrough insight:
- Reproducibility comparison:
- Items escalated to weekly review:
- Local paths and GitHub branch/head (or local-only):
- Claims not supported today: empirical validation / causality / Lean / release / publication
```
