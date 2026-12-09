# PoliSim-DBE — Weekly Balance, Optimization, and Branch Runbook

**Purpose:** turn seven days of reproducible diagnostics into reviewed mechanism changes, larger optimizations, or new branches without confusing calibration with curve fitting.  
**Default review week:** ISO week, `YYYY-Www`, in `America/Chicago`  
**Authority:** weekly work may create a candidate on a separate non-`main` branch. It may not silently merge, promote evidence, publish a release, or claim empirical validation.

## 1. Aggregate the week before changing anything

1. Collect the seven daily `run-log.json`, manifests, findings, nightly traces, replay reports, counterfactuals, and test ledgers.
2. Reject or quarantine incomplete/unmatched runs; do not compare different code/data hashes as though they were one sample.
3. Deduplicate findings using stable mechanism + scenario + metric + reproduction fingerprints. Preserve occurrence counts but do not treat seed duplicates as independent evidence.
4. Separate implementation/accounting/distribution defects from calibration, inference, evidence, and design issues.
5. Rank by severity, systemic prevalence, decision relevance, reproducibility, and confidence—not by how easy a coefficient is to adjust.

## 2. Select a coherent weekly objective

Choose one primary objective and, at most, a small set of coupled changes:

- Correct an accounting or event-ordering defect.
- Repair systemic no-op debt dynamics with an identified mechanism.
- Replace a confounded report with controlled comparisons.
- Add parameter/structural uncertainty rather than more decision jitter.
- Optimize runtime/report size without changing results.
- Add a new policy/scenario branch with explicit evidence and tests.
- Synchronize/package the reviewed source and repair release distribution.

Do not combine unrelated mechanics merely because they share a metric. A weekly candidate needs a falsifiable hypothesis, expected direction/mechanism, relevant horizon, and rejection criteria.

## 3. Create the candidate branch safely

1. Start from the exact reviewed source, not stale/incomplete `main`.
2. If source recovery is needed, inspect the complete diff and file hashes before copying anything.
3. Use `calibration/YYYY-Www-short-name` or `feature/YYYY-Www-short-name`; never work directly on `main`.
4. Store the base/head commits, dirty state, complete patch, and hashes in the proposal.
5. Preserve the pre-change artifact and baseline outputs. Never overwrite the evidence used to justify the candidate.

## 4. Evidence and modeling requirements

For every new or changed effect, record:

- Source and exact claim supported.
- Population, geography, institutional context, identification method, and study limitations.
- Original outcome/unit/horizon and transformation into simulator units/cadence.
- Evidence status (`pending`, `approved`, `rejected`) and reviewer.
- Authored assumption versus estimated parameter; point value, range, and rationale.
- Alternative model/structure where evidence is ambiguous.
- Expected policy, distributional, fiscal, and temporal behavior.
- What result would reject or defer the proposal.

A single local study cannot become a universal national coefficient without an explicit transportability argument. Metadata relevance is not evidence approval.

## 5. Required candidate evaluation

### Correctness and accounting

- All applicable structural suites pass from a clean, portable checkout.
- Debt stock, primary/total deficits, interest, and treasury/finance flows reconcile exactly once.
- Displayed Act financing and actual ledger behavior agree.
- Post-cap/clamp outcomes drive every downstream realized-change response.
- States remain finite; guards are documented numerical limits, not hidden economic equilibria.

### Cadence and replay

- Quarterly/monthly/weekly comparisons use identical calendar endpoints and declared tolerances.
- Same-seed continuation after save/import is deterministic under the stated contract.
- Scenario clocks, events, elections, era reports, and ACTUAL/SIM firewalls remain correct.
- Exact trace/hash checks and numerical tolerance checks are reported separately.

### Calibration and evaluation

- Report per-era/per-metric errors with units and reference class; do not average incomparable metrics.
- Include no-op, naive, and rolling benchmarks.
- Use genuinely untouched holdouts where available. If none exist, that blocks “validated” language and may block promotion.
- Report worse eras/years as well as improvements; no endpoint-only promotion.
- Run sensitivity across sourced ranges and structural alternatives, not only decision seeds.

### Counterfactual and policy behavior

- Identical pre-decision digests; first divergence at the intervention turn.
- All other decisions and exogenous inputs frozen within a paired branch.
- Full trajectories over a horizon covering all lags and debt feedback, not only a 12-turn endpoint.
- Placebo/no-op interventions and direction/magnitude sanity checks.
- No causal real-world language from within-engine contrasts.

### Browser, package, and distribution

- Execute real-browser offline controls and archive results; unavailable dependencies block the gate.
- Check desktop/mobile layout, console/page errors, external requests, exports, and save/import.
- Verify source file hashes and test the actual packaged/downloaded artifact.
- Keep large data/traces as separate files; do not inline them into HTML/JS.

## 6. Weekly outputs

Write to `game/calibration/YYYY-Www/`:

```text
proposal.md                 objective, hypothesis, mechanism, evidence, limitations
evidence-index.json         seven daily logs plus source/artifact hashes
candidate.diff              complete reviewed patch, if a candidate exists
source-manifest.json        base/candidate code and dependency hashes
results/                    per-era replay, counterfactual, cadence, browser, runtime evidence
gate-verdict.json           every gate, observed result, and overall decision
review.md                   human approval/rejection and required follow-up
```

`gate-verdict.json` overall states:

- `promotable_candidate`: all applicable gates pass; still requires explicit human merge/release decision.
- `needs_more_evidence`: promising but holdout/source/horizon/etc. is insufficient.
- `rejected`: predefined rejection criterion or regression gate failed.
- `blocked`: required tests/source/access could not run.

## 7. Optimization and new branches

**Performance optimization:** require identical decision traces and end states within a declared numerical contract, then compare runtime and memory distributions. Never trade accuracy or delete history merely to make a report smaller.

**New policy/scenario branch:** include units, initial state, lag/ramp, repeal behavior, budget/financing, event interactions, persona visibility, evidence label, counterfactuals, and long-run behavior. A new branch is not accepted merely because it creates dramatic results.

**Large architecture branch:** preserve schema/version migration and replay compatibility; split independent changes into reviewable commits; document deferred scope honestly.

## 8. Weekly review output

Conclude with:

1. What the seven days established and what they did not.
2. The one primary candidate and why it outranked alternatives.
3. Exact changes and evidence, or why no change was justified.
4. Gate verdict and every failed/blocked/not-run item.
5. Branch/head and push status actually observed.
6. Release, empirical, causal, and Lean claims explicitly supported or withheld.
7. The next week’s single highest-value diagnostic.
