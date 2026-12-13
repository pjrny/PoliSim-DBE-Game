# External Lean legal and tax sources

**Review date:** December 11, 2026  
**Status:** source and integration review; no third-party Lean source has been imported into PoliSim-DBE.  
**Decision boundary:** statutory consistency and tax arithmetic are separate from runtime conformance, economic calibration, behavioral elasticities, causal effects, and forecasting.

## 1. Recommendations

| Repository | Exact reviewed commit | Toolchain and reuse status | Weekly-balancing role | Verdict |
|---|---|---|---|---|
| [`lexifina/lean-us-law`](https://github.com/lexifina/lean-us-law/tree/07d1dc154aefdea4e156a0fdb794ed8ac71d43cc) | `07d1dc154aefdea4e156a0fdb794ed8ac71d43cc` | Lean `4.35.0`; core only, no Lake dependencies; CC0-1.0 license text present | Selected legal-structure and citation checks in an isolated Lean 4.35 project | **Candidate for a later, named-module spike; not integrated now** |
| [`kavanaghpatrick/us-tax-code-lean`](https://github.com/kavanaghpatrick/us-tax-code-lean/tree/c666da3ccd0ce0e6c00cb0a3dc77f9984066f3d1) | `c666da3ccd0ce0e6c00cb0a3dc77f9984066f3d1` | Lean `4.27.0-rc1`; Mathlib `022cc92e66feb7b064abd19068898cae8bf10227`; no license text found | None until substantive correctness, proof-trust, year-coverage, and licensing blockers are resolved | **Reject as current balancing evidence** |
| [`platonicsocrates/lean-us-tax-code`](https://github.com/platonicsocrates/lean-us-tax-code/tree/ac91b60c28c8861033f8701d8d279a4a4be06573) | `ac91b60c28c8861033f8701d8d279a4a4be06573` | Lean `4.19.0`, matching the game's formal toolchain; standalone Lean plus `Std`; no license text found | Research oracle for selected Title 26 structure/citation checks and narrow §11(b) arithmetic | **Strongest technical candidate; `research_only` for code reuse until licensing is clarified** |

No repository validates the game's macroeconomic revenue equation, supplies an economy-wide tax-base estimate, or establishes authority for a broad current-law US federal VAT. Public source availability is not, by itself, permission to copy and redistribute code. An independently authored formalization based on primary statutory text is the preferred production route.

## 2. Review method and claim boundary

The three repositories were cloned at the commits above. Local HEADs matched those pins. The review inspected source, proof scripts, toolchain files, dependency pins, and license files; computed SHA-256 anchors; and ran targeted checks described below. Third-party clones and outputs remain under the ignored `.work/lean-law-review/` review area.

A Lean theorem can establish a proposition about encoded data or arithmetic under stated definitions. It does not, by itself, establish that:

- generated parsing correctly interpreted every legal text;
- a human legal reading, applicability decision, exception, or effective-date judgment is correct;
- JavaScript implements the same rule with the same numeric semantics;
- a tax base, avoidance rate, compliance rate, elasticity, or macroeconomic response is empirically calibrated; or
- a simulated policy improves real-world outcomes.

The existing PoliSim-DBE Lean 4.19.0/Mathlib `v4.19.0` real-number core and its passed verification evidence are unchanged. External projects must not trigger an implicit upgrade of that core.

## 3. PlatonicSocrates: technical findings

### 3.1 Actual scope

The repository combines three different things:

1. Title 26 source structure and citation-lookup certificates over pinned USC/eCFR snapshots;
2. a deliberately narrow 26 USC §11(b) corporate-rate arithmetic model; and
3. selected retirement-rule conflict findings.

It is not a complete taxpayer-liability calculator. In particular, `Tax/Section11.lean` defines:

```lean
def exactTax (taxableCents : Nat) : Nat :=
  Tax.PublishedRate.section11b * taxableCents
```

`Tax.PublishedRate.section11b` is the natural number `21`. Input is nonnegative taxable income in cents after §11(a) applicability and taxable income have already been established. Output is hundredths of a cent. The accompanying theorems establish additivity, the `20 + 1` rate decomposition, lossless whole-cent/remainder splitting, and a fractional-remainder bound.

The model does not encode eligibility, exceptions, credits, filing status, taxable-year dispatch, taxable-income determination, economy-wide revenue, or macroeconomic behavior. Those omissions are boundaries, not defects in the narrow arithmetic theorem.

### 3.2 Source snapshots

The bundled source ledger identifies House Title 26 through Public Law 119-154, December 2, 2026, and a GovInfo eCFR Title 26 snapshot retrieved in December 2026. These are secondary formalizations of official publications, not replacements for checking the primary USC/eCFR text and historical effective-date material for the rule and taxable year being modeled.

| Snapshot artifact | SHA-256 |
|---|---|
| `usc26-119-154.zip` | `c34378ca29f93817213ee7fcf550b09cdb74096da4ba3e059c6b7c5dce2da605` |
| `usc26.xml` | `6f352050ca855d7ff28ffafdb5da3a3c5b6242b563946324660c16d06b348acf` |
| `ecfr26.xml` | `439478fa07d1dacde51679c7621167d6ca5ed5d8495f7f48fd021ddbc46ce616` |

### 3.3 Independent checks run in this review

The proof scripts were inspected before execution. The replay used the existing isolated Lean `4.19.0` compiler, not the game's Lake/Mathlib project.

| Check | Observed result |
|---|---|
| `python audit/inventory.py` | **Passed, exit 0.** Recomputed USC/eCFR inventories directly from the bundled publisher snapshots and their hashes. |
| `python audit/concordance.py` | **Passed, exit 0.** Recomputed 65,606 ordered outline/provenance records, 204,867 reference-row outcomes, 72,408 target records/aliases, and 119,802 publisher-tagged reference rows; checked report concordance and source hashes. |
| `python audit/proof_inputs.py` | **Initial run failed**, because the host's default `cp1252` decoding turned Lean's `⟨…⟩` brackets into mojibake and the audit reported `ValueError: invalid outline literal cfr0_0`. **Unmodified rerun with `python -X utf8` passed, exit 0.** It decoded 97,020 indexed reference occurrences, 72,408 target records, 21,600 distinct query addresses, 791 reachable query pages, and 1,228 USC plus 140 CFR outline pages. No upstream source was patched. |
| `python scripts/verify.py --proof-only --jobs 4` with the pinned Lean executable | **Initial replay failed, exit 1; it is not recorded as a clean end-to-end pass.** It compiled all 174 generated data modules and the aggregate root (179 modules total) and reached the script's completed root axiom-policy checks. The separate retirement-source comparison then raised `ValueError: The checked-in Lean inputs disagree with the pinned source` under the host's `cp1252` default. The exception prevented archival of new JSON and raw root-axiom stdout, so this review does not claim to have observed that raw output. |
| `python -X utf8 scripts/check_retirement.py` with the pinned Lean executable | **Unmodified UTF-8 rerun passed, exit 0.** It verified nine theorems using 29 statutory passages with Lean `--trust=0`; Lean rejected all three false controls. This resolved the wrapper's encoding-sensitive retirement-source comparison. The initial compilation/root-check result and this subsequent isolated retirement result are reported separately, not combined into a claimed full-wrapper pass. No upstream source was patched. |

The source-audit results support concordance between the bundled snapshots, generated proof inputs, and recorded outputs. They do not independently establish that the selected snapshot is the right law for every simulated taxable year. Upstream README/report claims not reproduced by this review remain upstream claims, not PoliSim-DBE verification results.

### 3.4 Source and verification-script anchors

| File | SHA-256 |
|---|---|
| `README.md` | `10dd6a2b2ed0762c0eae0d5fcc8951873cb85f2e2c32d31f723323bffd1133fc` |
| `lean-toolchain` | `f28855f24b5253d7e8949f38027066a06cdde238520086d421ba7ad24c27a691` |
| `Tax.lean` | `427e07c05a6fb8cb3a98f09a1016d22875bed1af9c54c9800256d678231d7c8a` |
| `Tax/Kernel.lean` | `71801f413640aaa7d8727dfea8a7860dfc979242a3c081cb659d08c6f3c4cece` |
| `Tax/PublishedRate.lean` | `b682b28227ec6bad8489e3253a0962cbbb13377d09b6ed283edce89a94b86e3b` |
| `Tax/Section11.lean` | `0d1f3b9ddcbe97043b11214f3dd2b79078e463cc7bca863a151e07cd70ca188d` |
| `scripts/verify.py` | `7f50f1d2126af150256ce09e93f43c1b0921be419bd17f95818d5def2f349e20` |
| `scripts/check_retirement.py` | `6e328acfbaf6f437f666f33a6b61fc93dcebd794b04c7e584f4bfd75fcdd0b4c` |
| `findings/RetirementConflicts.lean` | `d129e3c894764fa9a039ea243cef3ca213739a301bb9ebdbfe5c00974db569ae` |
| Upstream `reports/kernel-run.json` | `4a885c655bb62a5a6820de2e4e2b8f1518f07f33111134ce8104077a65372d45` |
| Upstream `reports/summary.json` | `1d99b93a90946d09b11202b974aeabe250f6fb15a840779c64e4957f9c9330cf` |

The two report hashes identify upstream evidence only; they are not represented as this review's output.

## 4. Lexifina: useful legal structure, not a tax calculator

The repository models current in-force federal and state legal structure, references, typed rules, and faults. Its own documentation correctly distinguishes kernel-proved structural findings from mechanical checks and human readings. Generated parsing and legal interpretation remain outside the kernel.

The reviewed Title 26 structure records §11 as in force with subdivisions including (a), (b), (c), and (d). That can support a citation/existence fixture; it does not encode or prove the 21% rate.

Important integration limits:

- Lean `4.35.0` is not directly toolchain-matched to the game's Lean `4.19.0` core. Use a separate project and named modules.
- Its README describes a full build of a few thousand modules requiring about 30 GB with ten workers. No full build was attempted in this review.
- `tools/audit.sh` scans `UsLaw` and `UsLaw.lean`, not `Logic`, `States`, or `Godel`, and prints axioms only for sample theorems. A PoliSim-DBE gate must scan the complete used closure and audit the exact declarations used.
- Targeted scans of the selected `UsLaw` and `Logic` modules found no `sorry`, `native_decide`, custom `axiom`, `implemented_by`, extern, or kernel-check-bypass constructs. This is not a corpus-wide claim.
- Upstream fault totals and build claims were not independently reproduced. A fault or typed legal rule is not automatically a validated simulation event or decision effect.

### Selected source anchors

| File | SHA-256 |
|---|---|
| `README.md` | `20b6c106b0a08e910ee0bf9b9a94e9d7216cd75eb37f81e19783318442345fad` |
| `LICENSE` | `f4e7f373b9b996950337e8d41a4a2939c2d90b7725e9baf3d5084a22717ad328` |
| `lean-toolchain` | `27e73059e3a4d568450f74e39c2f79676c4f8d41373fff15170690f124e3bacd` |
| `lakefile.toml` | `6389b04b1df39378cdfc78a5e0d4e9ab8b3edac7c9a953eef64a0410bca5d3a1` |
| `lake-manifest.json` | `f58538d2c495ab4f84db166bd78a4bfdd1c3692ad1abb87ccaad6a43b8ed1f2d` |
| `UsLaw.lean` | `bfedd9f4b14471098bb643d04f17c7e60f5e8fd277fc5529edcffc98fea28532` |
| `UsLaw/Kernel/Basic.lean` | `6ebe62ee50b450b0b382e6c5d7a34bb66718c6ef8ad1d2f3c985cb4c55b0771e` |
| `UsLaw/Kernel/Index.lean` | `b39b4bd92783e7ad288b768df7262e1ba019a0660252422598553b3c39f6d048` |
| `Logic/Kernel/Sound.lean` | `ecec050ff240849081dd10286eb6ef9d0602aca3cef7de96ff53a7faabc3c3e3` |
| `UsLaw/Usc/T26.lean` | `8a4ccba4d5733b6abc7398b4876912161025788c3c7f57b0030068481be2d643` |
| `UsLaw/Usc/T26/Index.lean` | `4d76911469360724441a9b28e0f7c0311272cf2147cd615d38798d1b2be2f73d` |
| `UsLaw/Usc/T26/S0.lean` | `53b2884881841bb693001b57b56aa794fa50cf86ff59e8915fc5a1b674c2ce46` |
| `tools/audit.sh` | `4c9f2603df44a3b13b34fcec2653fef2210d44fa17271bb629f9a0a305ab2043` |
| `results/summary.json` | `93faaea5f9150cf8f3e12c10a3d627f21e418b29b1adc6683458c7bbdc00b564` |

## 5. Kavanagh: reasons for rejection

This is not a safe source of current weekly-balancing evidence at the reviewed commit:

- The actual toolchain is `4.27.0-rc1`, despite a README badge saying 4.14.0 and generated source headers saying 4.24.0.
- No `LICENSE`, `COPYING`, or `NOTICE` file was found in the complete local tree. A README MIT badge is not license text.
- `Section11.lean` returns `some 0` for §594/subchapter L/M exceptions, conflating “not taxed under this section” with zero total liability; its `TaxYear` argument is unused.
- `Section63.lean` returns zero deductions for every non-2024 year, explicitly as a placeholder, and contains `sorry`.
- `Section1.lean` has hard-coded brackets without taxable-year dispatch and uses `native_decide`.
- Live `sorry`s and custom axiom `section2001_c_rate_schedule_monotone_axiom` are present. `native_decide` additionally expands compiler/codegen trust; that does not make every result false, but it fails PoliSim-DBE's narrow trust policy.
- README, `VALIDATION_REPORT.md`, and the earlier `REALITY_CHECK.md` report different remaining-placeholder counts and maturity. Headline coverage percentages are not treated as verified coverage.

A local build was not run because these source-level blockers already justify rejection. This is a suitability decision, not a claim that every declaration in the repository is incorrect.

| File | SHA-256 |
|---|---|
| `README.md` | `d4e00b1e84880bd3d3eab56c686526afdc2db4d5b06ea4ab6ed4409d85f35d70` |
| `lean-toolchain` | `d71f508cc546aeb22c1687e8ed95fc7e371795a448134142d5e1a262fab2051e` |
| `lake-manifest.json` | `6b694b12a93e416f2741e4e3a51e91add9f7cdb84bed10a7b152cb4ada44b5f8` |
| `src/TaxCode/Section1.lean` | `7cba5fb399aa2358777b2233a33092727eee78645eb623052270248ef1782d4e` |
| `src/TaxCode/Section11.lean` | `409c40a4143bef2f25f16940aec8e244a305a4671ba8a39fce861fda0e28347d` |
| `src/TaxCode/Section63.lean` | `899965fdc12c7542adf0acca3183919a5a9deaa35baf7591d00b5942cc3f540b` |
| `VALIDATION_REPORT.md` | `84b3f7dccdb63c333f10184770e843c8a6e5a91a52ebd618d27a06499cb49048` |

## 6. What this means for the running game

`game/js/fiscal_data.js` currently sets the corporate rate to `0.21`, a one-element statutory-rate array, a GDP base share of `0.095`, avoidance of `0.12`, and behavioral elasticity of `-0.25`. `game/js/fiscal_engine.js` computes statutory yield from base share × nominal GDP × rate, then applies deductions, credits, avoidance, compliance, and a one-sided behavioral adjustment.

That is a macroeconomic revenue model, not taxpayer-level IRC liability. The reviewed §11(b) model can inform a **year-scoped statutory-rate and arithmetic fixture for corporations to which the selected statutory text applies**. It cannot validate:

- the GDP base share or its conversion to an IRC tax base;
- avoidance, compliance, deductions, or credits;
- the behavioral elasticity or one-sided response;
- net federal revenue or macroeconomic feedback;
- historical 2008–2017 corporate rates; or
- any causal or forecasting claim.

VAT is explicitly counterfactual with a zero baseline in the game. Its GDP base share, compliance, credits, administration, and transition costs are authored scenario assumptions. None of these repositories establishes legal authority for a broad current-law US federal VAT. VAT must remain labeled as an authored scenario unless separate primary legal evidence is supplied.

## 7. Prioritized integration route

1. **Independent §11(b) fixture first.** Choose a taxable year, retrieve and hash the official statutory text and effective-date evidence, and author a small PoliSim-DBE specification and JavaScript conformance fixture. State applicability, units, and rounding explicitly. Use PlatonicSocrates only as a differential research oracle unless reuse permission is documented.
2. **Selected Title 26 citation checks second.** Add only citations actually used by a modeled rule, with source-to-official-text concordance and negative controls. Do not describe citation existence as substantive legal correctness.
3. **Lexifina isolated-module spike later, if it answers a specific need.** Pin the 4.35 toolchain and used modules, audit exact declarations, and keep it outside the existing real-number core.
4. **Exclude Kavanagh from current evidence.** Reconsider only at a new pinned commit after independent review demonstrates that the blockers above are resolved.
5. **Keep empirical balancing empirical.** Daily/weekly runs, official statistics, holdouts, sensitivity analyses, and research evidence remain the route for calibration and policy-response estimates. Lean is a consistency tool, not a coefficient-fitting method.

The conditional execution and archival requirements are in `game/operations/WEEKLY_BALANCE_PROMPT.md`; the longer-term formal sequence is in `game/formal/PROOF_ROADMAP.md`.
