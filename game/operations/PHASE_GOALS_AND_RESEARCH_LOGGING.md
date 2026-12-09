# PoliSim-DBE — Phase Goals, Acceptance Gates, and Research Logging

**Version:** 2026-12-08  
**Baseline:** synchronized v0.8.3 release candidate; archived v0.8.2 evidence remains separately labeled  
**Primary objective:** build an accurate, transparent, replayable educational simulation of interacting political, economic, social, and business decisions; distinguish authored assumptions from empirical evidence; and make every improvement reproducible.

> “Accurate” means demonstrated against versioned observations and untouched evaluation periods with appropriate benchmarks. It does not mean internally deterministic, visually plausible, or structurally test-passing.

## 1. Phase-by-phase goals and current status

Status terms:

- **Verified here:** directly observed in the current audit environment.
- **Partially verified:** some components observed, but important acceptance gates remain open.
- **Historical only:** reported in recovered project history, not reproduced here.
- **Not established:** no adequate current evidence.

### Phase 0 — Foundations, scope, provenance, and access

**Goal:** establish one authoritative design history, source tree, evidence inventory, and access model before changing mechanics.

**Required outputs**

1. Original idea/briefs copied into the working evidence set.
2. GitHub source state and local candidate identified independently.
3. Engine, data, dependency, and report hashes recorded.
4. Explicit separation of source recovery, implementation, calibration, research, and distribution.
5. Write access and release targets tested without claiming success before observation.

**Acceptance gate:** every artifact can be traced to exact source and inputs; stale/incomplete distributions are visibly flagged; missing access is disclosed.

**Current status:** **partially verified**. Original chat is unavailable, but Drive/local briefs, review files, and GitHub history were recovered. The synchronized v0.8.3 release candidate is on `release/v0.8.3-audit`; source and artifact hashes are logged. GitHub `main` remains unconsolidated pending human review.

**Daily contribution:** check source identity, missing inputs, remote drift, task failures, and unresolved provenance warnings before running experiments.

### Phase 1 — Playable static single-player MVP

**Goal:** deliver an offline-capable quarterly game loop in which policy choices, budgets, metrics, voter groups, elections, and reports work through one consistent state model.

**Acceptance gate**

- Cold offline launch on desktop and mobile viewport with zero console/page errors and zero external dependency requests.
- Every visible control has a tested effect or is explicitly disabled.
- Export/import round trip preserves authoritative state and deterministic continuation.
- No placeholder outcome is presented as measured fact.
- Source ZIP/release exactly matches the reviewed build.

**Current status:** **verified locally; GitHub archive verification pending**. The final release ledger executed 21 processes with zero failures, including 92/92 real-browser checks and offline/critical-control coverage. A fresh HTTP preview also loaded the game and all six Report resources with zero browser errors. GitHub `main` remains stale and unconsolidated; the downloaded tag archive is verified separately before distribution is claimed.

**Daily contribution:** smoke-test current game startup and critical interactions when browser dependencies are available; record untested controls rather than inferring success from historical logs.

### Phase 2 and 2.x — Acts, budgets, scenarios, ecosystems, and nightly laboratory

**Goal:** represent lagged policy interventions, federal accounts, historical/counterfactual scenarios, political feedback, social outcomes, business/market context, and five objective-driven personas in a replayable nightly laboratory.

**Acceptance gate**

- All monetary stocks/flows reconcile exactly once at the correct cadence.
- Act text, displayed effects, ledger effects, and actual engine outcomes share one contract.
- All clamps/caps occur before downstream political/sentiment responses consume “realized” changes.
- Events and public statements are dated, scenario-scoped, replayable, and do not contaminate historical-decision inputs.
- Nightly flags link to paired counterfactuals; descriptive persona associations are not called causal movers.
- Cross-cadence tests compare the same calendar endpoint and disclose tolerances.
- Systemic no-op failures block claims of calibration success.

**Current status:** **partially verified; calibration open**. A fresh v0.8.3 150-run batch succeeded, and a second batch produced the identical trace SHA-256 `ccd7956fa36a545777354f8f157f6997d45d4f8e8e2afab78ea9fe7ff1184500`. All 150 runs triggered debt RULE C; one RULE B case remains a screening signal rather than causal evidence. The Freedom Dividend/VAT text contract and pre-cap homelessness response were corrected with regressions. All listed structural suites, 92 real-browser checks, the Observatory JavaScript suite, nine Python tests, and JSON Schema validation have executed successfully; see the dated verification ledger for the final process count.

**Daily contribution:** run deterministic batches, isolate anomalies, inspect no-op baselines, verify hashes and accounting identities, and write issue/proposal records without changing mechanics.

### Phase 3 — Cloudflare backend, persistence, and multi-device play

**Goal:** add authenticated save/resume, authoritative turn submission, versioned game state, and reliable static/API deployment using Workers/D1/Pages or an explicitly approved alternative.

**Acceptance gate**

- Migration schema, atomic writes, authorization, idempotency, rate limits, and rollback are tested.
- Server and client use the same versioned engine contract.
- A saved game resumes to the same state and continuation across supported devices.
- Secrets never enter the public repository or client bundle.
- Backend failure does not destroy the local offline game.

**Current status:** **not established in the current evidence**. Historical plans defer real backend/multiplayer work.

**Daily contribution:** none until Phase 2 correctness/distribution gates are under control; thereafter run contract and migration tests and archive API/version evidence.

### Phase 4 — Normalized real-data pipeline, calibration, and backtesting

**Goal:** maintain normalized, vintage-aware official series and evaluate simulation paths against untouched observations with transparent transforms and benchmarks.

**Acceptance gate**

- Source, query, units, seasonal adjustment, frequency, retrieval time, realtime vintage, transformation, and hashes are stored.
- Training/calibration and evaluation vintages are separated; every inspection of a proposed holdout is logged.
- Per-era MAE/RMSE use comparable units only; no aggregate score mixes dollars, percentages, and indices.
- Naive and rolling-origin benchmarks are reported alongside model errors.
- Social/determinant references are not mislabeled as official ground truth.
- Candidate promotion requires multi-era and holdout evidence plus accounting, cadence, policy-behavior, and reproducibility gates.

**Current status:** **partially verified**. GDPC1, UNRATE, and GFDEGDQ188S common displayed values match after normalization; no pristine holdout exists through 2024. Historical replay and counterfactual harnesses ran; the bounded IIJA arm is a partial proxy.

**Daily contribution:** collect only scheduled/public data and research, preserve source snapshots, compare replay errors by era, and log any newly compromised holdout.

### Phase 5 — Multiplayer and empirically credible elections

**Goal:** support multiple parties/players, campaigns, coalitions, and election reporting while preserving deterministic replay, authoritative rules, and calibrated electoral behavior.

**Acceptance gate**

- Real multi-user turn flow and conflict handling are server-tested.
- Statutory election structure, ties, vacancies, candidate/rival fairness, and era boundaries pass structural tests.
- Outcome distributions are compared with historical benchmarks; one dominant run is not treated as calibration.
- Player/AI information access is symmetric where required and logged.
- No real-money or external account action occurs without explicit authorization.

**Current status:** **partially verified for structural election modules only; multiplayer not established**. Selected persona output is electorally lopsided and requires distribution-level calibration.

**Daily contribution:** run election distribution diagnostics, check statutory and replay invariants, and record implausible clusters rather than cherry-picking a single outcome.

### Phase 6+ — Live research, true uncertainty, additional countries, and integrations

**Goal:** add versioned live inputs, genuine Monte Carlo/model uncertainty, upload-paper extraction, additional countries, and optional integrations only after the core model is reliable.

**Acceptance gate**

- Decision, shock, parameter, and structural randomness are separate and reproducible.
- Priors/model families and interval semantics are published; model-based intervals are not called empirical confidence intervals.
- Live feeds cannot silently mutate past runs or bypass evidence review.
- Country transfers have local institutions/data and are not simple coefficient reuse.
- Odoo or other external writes require explicit authorization and audit logs.
- Lean proofs identify the exact formal subset covered and do not claim empirical truth.

**Current status:** **observatory and the first formal-core gate verified; true Monte Carlo and integrations not established**. Nine Observatory Python tests passed; 133 deck records were built. Lean 4.19.0 with Mathlib v4.19.0 compiled the core and completed `lake build`; all ten listed theorems passed the axiom audit with no placeholders or custom axioms. Current nightly seeds only jitter decision scores. Formal coverage remains limited to the stated real-number subset.

**Daily contribution:** collect/deduplicate research, preserve pending-review status, maintain source-to-claim mappings, and propose formal invariants for later machine checking.

## 2. Daily operating goal

Each daily run answers five questions, in order:

1. **Identity:** exactly what code, data, dependencies, and inputs ran?
2. **Integrity:** did the run complete, and which tests or invariants failed or were not run?
3. **Behavior:** what did each persona do, and which decisions or trajectories differed from baseline/actual references?
4. **Diagnosis:** which findings are implementation bugs, accounting inconsistencies, calibration concerns, evidence gaps, or merely gameplay variation?
5. **Disposition:** what should be reproduced tomorrow, escalated to the weekly review, or left unchanged?

A daily run succeeds when its artifacts are complete and interpretable—even if the simulation fails tests. It must never hide a failure by editing coefficients.

## 3. GitHub artifact layout

The following paths are repository-relative and must be used consistently:

| Artifact | Correct repository location | Data of record |
|---|---|---|
| Persona/nightly batch | `game/reports/YYYY-MM-DD/` | `traces.json` plus `meta.json`, `summary.md`, report HTML |
| Observatory replay/accuracy/counterfactuals | `game/observatory/reports/YYYY-MM-DD/` | `accuracy.json`, `replay_historical_decisions.json`, `counterfactuals.json`, trajectories, gate tests |
| Observatory registries/state | `game/observatory/data/` | Source registries, discovery state, research program, reviewed decisions |
| Daily audit/index | `game/audits/YYYY-MM-DD/` | `run-log.json`, `source-manifest.json`, `findings.md`, diagnostics references |
| Weekly calibration proposal | `game/calibration/YYYY-Www/` | Proposal, seven-day evidence index, candidate patch, per-era results, gate verdict |
| Formal specification/proofs | `game/formal/` | `.lean` files, toolchain version, machine-check log, coverage statement |
| Research paper version | `game/research/papers/YYYY-MM-DD/` | Manuscript, references, figure data, artifact hashes |

Rules:

1. Never replace `game/index.html` with the Observatory `app/index.html`; the app shell adds Observatory UI and is not a drop-in game shell.
2. Never treat GitHub `main` as the current build until the source synchronization gates pass.
3. Store large traces/data as separate artifacts, not embedded JavaScript/HTML blobs.
4. Small committed summaries may link to release/CI artifacts for oversized traces; never fabricate a link or omit the hash.
5. Every result directory contains a source manifest binding outputs to the exact engine/data/input hashes.
6. Reports generated from uncommitted local source say so prominently.

## 4. Required `run-log.json` fields

Use `research-log.schema.json` alongside this document. `research-log.example.json` is a **populated illustrative template, not an archived run of record**. Its `started_at` and `finished_at` values are synthetic envelope fields, not observed execution timestamps; its cited metrics and trace hash/byte count summarize separately verified evidence. Replace every field from actual execution records before operational use, and never cite the example itself as run evidence.

Each daily record includes:

- `schema_version`, `run_id`, `date`, `kind`, `status`, `started_at`, `finished_at`, `timezone`.
- `source`: repository, branch, commit, dirty state, source root, candidate version, and whether source equals the audited candidate.
- `code_hashes`: engine, data, runner, observatory scripts, and dependency lockfile hashes.
- `commands`: exact argv-style command, working directory, exit code, log artifact, and runtime.
- `configuration`: scenarios, personas, seeds, cadence, turns, decision/counterfactual horizons.
- `artifacts`: path, SHA-256, bytes, media type, and role for every output.
- `tests`: suite, status (`passed`, `failed`, `not_run`, `blocked`), counts, failure messages, and log hash.
- `metrics`: flags by rule, no-op changes, replay errors by era/metric, counterfactual branch checks, and reproducibility comparisons.
- `research`: records added/screened/approved/rejected, query errors, source snapshot hashes, and holdout disclosures.
- `findings`: stable ID, severity, class, summary, reproduction, linked evidence, and disposition.
- `claims`: explicit booleans for deterministic replay, empirical holdout, causal identification, Lean machine check, GitHub push, release verification, and external publication.

## 5. Source/hash manifest convention

`source-manifest.json` must include:

```json
{
  "schema_version": "1.0.0",
  "generated_at": "RFC3339 timestamp",
  "hash_algorithm": "sha256",
  "source_identity": {
    "repository": "pjrny/PoliSim-DBE-Game",
    "branch": "name-or-local",
    "commit": "commit-or-null",
    "dirty": true,
    "candidate_version": "v0.8.3"
  },
  "files": [
    {
      "path": "game/js/engine.js",
      "bytes": 0,
      "sha256": "64-lowercase-hex",
      "role": "production-source"
    }
  ],
  "inputs": [],
  "outputs": [],
  "notes": [
    "A hash binds an artifact to bytes; it does not establish empirical validity."
  ]
}
```

Use forward-slash repository-relative paths in committed manifests, even when runs execute on Windows. Null commit plus `dirty: true` is more honest than attributing local output to an unrelated HEAD.

## 6. Finding taxonomy and disposition

| Class | Daily action | Weekly action |
|---|---|---|
| Implementation bug | Minimal reproduction, state/trace capture, failing regression specification | Patch on topic branch; run all affected and full gates |
| Accounting contract | Reconcile displayed/budget/debt flows; identify the authoritative definition | Correct text or mechanics together; prove relevant identities |
| Calibration concern | Compare no-op, baseline, actual reference, era, cadence, and horizon | Source ranges; multi-era/holdout evaluation; sensitivity and rejection criteria |
| Inference/reporting | Remove causal wording; pair with controlled branch | Redesign estimator/report and validate against known interventions |
| Evidence gap | Mark pending; collect source/context/limitations | Review, approve/reject, map claims, never auto-promote |
| Test infrastructure | Mark blocked/not run with exact error | Repair portability/dependencies and rerun from clean checkout |
| Distribution defect | Stop CTA/release; identify corrupt/stale files | Build/package from reviewed commit and test the downloaded artifact |
| Design limitation | Document scope and prohibited interpretation | Approve explicit architecture work, not hidden coefficient edits |

## 7. Weekly promotion gate

A weekly candidate remains a proposal until all applicable answers are “yes”:

1. Is the motivating issue reproduced across the seven-day evidence set and not merely one selected run?
2. Is the exact source/input/candidate diff hash-recorded on a non-`main` branch?
3. Are accounting identities, finite-state rules, cadence, policy behavior, save/import, and replay checks green?
4. Does the candidate improve predefined comparable metrics across required eras without unacceptable regressions?
5. Is there a genuinely untouched evaluation set, or is the absence explicitly blocking “validated” language?
6. Are placebo/no-op and isolated counterfactual trajectories sensible over adequate horizons?
7. Are browser/offline/package tests executed and archived?
8. Are source quality, context, units, transformations, uncertainty, and limitations recorded?
9. Can another operator reproduce the result from the manifest?
10. Has a human reviewed and approved promotion rather than a scheduled task merging automatically?

Failure of any applicable gate produces a documented rejection or “needs more evidence,” not a silent parameter adjustment.
