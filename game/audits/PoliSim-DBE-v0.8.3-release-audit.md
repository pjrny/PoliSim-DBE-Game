# PoliSim-DBE v0.8.3 — release audit

**Date:** December 8, 2026  
**Release branch:** `release/v0.8.3-audit`  
**Intended tag:** `v0.8.3`  
**Consolidation:** remains pending; this audit does not merge into `main`.

## Scope and evidence boundary

This handoff synchronizes the recovered playable v0.8.2 candidate and Observatory, then applies a narrow v0.8.3 engineering correction set. “Release audit” refers to executable, distribution, and provenance checks. It does not mean that the model is empirically calibrated, causal, or predictive.

The v0.8.2 manuscript and social kit remain historical evidence from their original source hashes. Their archived figures are not silently recaptured as v0.8.3 results.

## Corrections

1. `test_campaign_cadence.js` resolves the game directory from its own location instead of a Linux-only absolute path.
2. The two captured baseline comparisons use explicit floating-point tolerances (absolute ≤ 1e-9 or relative ≤ 1e-12); expected constants and mechanics were not changed to suppress these failures.
3. Freedom Dividend copy now matches the legacy Act contract: `outlay: 2.9`, `revAdd: 0`. It does not automatically enact a VAT or create offsetting revenue. Tax Reform remains separate.
4. The homelessness reduction floor is applied before computing the realized change used by immigrant approval and sentiment. A regression isolates the cap boundary and checks both downstream responses.
5. Browser verification uses local `playwright` or `playwright-core`, supports `POLISIM_BROWSER_EXECUTABLE`, and defaults to Microsoft Edge on Windows. JSON run logs are checked with Ajv JSON Schema 2020-12 and date/time formats.
6. The Report tab exposes the archived v0.8.2 paper in PDF and Markdown, the Lean roadmap, the next-version roadmap, this audit, and the Observatory.

## Open gates — not waived

- **RULE C debt calibration remains open.** The v0.8.2 diagnostic batch reported RULE C in all 150 runs, including no-op debt/GDP escalation. No coefficient was changed to make that warning disappear.
- **No pristine empirical holdout exists through 2024.** Existing replay comparisons are in-sample diagnostics, not out-of-sample validation.
- **Within-engine policy contrasts are not real-world causal effects.** The highlighted Freedom Dividend window contains budget and event co-interventions.
- State baselines, election distributions, and long-run social behavior still require sourced and distribution-level evaluation.
- Lean 4.19.0 compiled the formal core and completed `lake build`; all ten listed theorems passed the axiom audit. Formal proofs cover only an idealized real-number subset and do not prove JavaScript floating-point equivalence, economic elasticities, causal effects, or forecast accuracy.

## Verification ledger

Machine-readable commands, logs, source hashes, and final counts are under `audits/2026-12-08/`. The authoritative pre-distribution status is recorded there and in `verification-summary.json`; post-push archive evidence is recorded separately in `distribution-verification.json` on the release branch. Earlier v0.8.2 status statements are historical, not claims about this repair.

Observed locally: 21/21 release processes passed; 92/92 browser checks passed; nine Observatory Python tests passed; the 150-run batch and same-source replay were byte-identical; Lean compiled/built and ten theorem axiom audits passed; the HTTP preview returned all six Report resources with zero browser errors.

## Distribution and social handoff

The source archive is `https://github.com/pjrny/PoliSim-DBE-Game/archive/refs/tags/v0.8.3.zip`. Availability must be verified from the pushed tag before the social CTA is treated as live. No Facebook or other external publication is performed by this release process.
