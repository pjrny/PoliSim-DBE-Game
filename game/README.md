# PoliSim-DBE — auditable release handoff (v0.8.3)

**v0.8.3 engineering corrections:** the Report tab now links the archived v0.8.2 research paper, Lean roadmap, next-version roadmap, release audit, and Observatory. Freedom Dividend text no longer claims automatic VAT financing; homelessness-cap enforcement now precedes downstream political/sentiment responses. Verification scripts are portable and use local pinned Node development dependencies. Empirical debt calibration (RULE C), untouched holdouts, and causal/forecast claims remain open—not waived by this release. See `audits/PoliSim-DBE-v0.8.3-release-audit.md` and `NEXT_VERSION_ROADMAP.md`.

## Run and verify v0.8.3

Open `index.html` directly for offline play, or run `npm run dev -- --host 127.0.0.1 --port 7100` for a local preview. The game itself has no package/build dependency. For verification, run `npm ci --ignore-scripts`, then `npm run test:release`. On Windows the browser suite uses the installed Microsoft Edge; `POLISIM_BROWSER_EXECUTABLE` can select another Chromium executable.

The December 8 ledger records 21 passing release-check processes (including 92 browser checks and the Observatory JavaScript suite), nine passing Observatory Python tests, two byte-identical 150-run batches, refreshed replay/counterfactual evidence, and a schema-valid research log under `audits/2026-12-08/`. The unpublished social handoff is under `social/2026-12-08/`. These are engineering and diagnostics results, not empirical validation.

## v0.8.2 — recovered industrial-dynamics source

**Current playable scope.** The game is a zero-build, offline-capable political/economic simulation. Open `index.html` directly; Tailwind CSS and Chart.js are vendored, so startup makes no external network requests. The seven main tabs are Dashboard, Acts, Budget & Tax, Network & Compass, Party, Report, and Campaign.

- **Weekly, monthly, and quarterly play** (`js/time_kernel.js`) — dated ISO UTC-noon periods, 52 weekly periods per year, calendar months/quarters, and actual `dtYears`. Annual rates compound, annual flows scale by elapsed time, and mean reversion uses `1−exp(−κ·dt)`. Statutory elections and quarter-authored shocks, real-world events, market events, and scenario rows map into the containing period at every cadence. Cadence equivalence is checked against documented tolerances, not claimed as bit-for-bit identity.
- **Macro v1** (`js/macro_v1.js`) — Okun plus labor-market mean reversion replaces the artificial 3% unemployment floor; only a 0.3-point numerical negativity guard remains. Nominal debt follows the deficit-funded stock identity with primary/total deficit separation and a smooth sigmoid risk premium. The former 250% debt clamp is removed.
- **Integrated 18-determinant Big Cycle** (`js/big_cycle.js`) — deterministic initialization, elapsed-time drift, lead/lag coupling, and stage hysteresis run inside the authoritative engine. Campaign → Big Cycle reads that same `st.bigCycle` model; rendering neither classifies nor mutates a parallel copy.
- **Continuous campaign and opposition** (`js/campaign_state.js`, `js/opposition.js`) — 2008→2015 era report→2016→2029 era report→2030 and beyond, with protected-state hashes and no reset of party, Acts, policies, metrics, funds, or history. Each report uses its actual start/transition boundary and contains only elections and midterms inside its own completed turn interval; transition records preserve the canonical activation date. Losing the presidency activates six playable opposition actions and preserves a route back to power. Executive APIs independently reject opposition/game-over calls; disabled buttons are not the only enforcement layer.
- **States, Congress, presidency, candidates, and Court** — synthetic, clearly labeled state baselines; governors and regional decisions; 435 House seats; persistent 100-seat Senate; Electoral College 538/270 with Maine/Nebraska handling; contingent House election by 50 delegations with 26 required and explicit deadlock. Candidate previews are pure, nominee modifiers are bounded, and third-party races use a labeled stylized support model. The nine-seat Court records appointments and case votes; N nominees receive deterministic centrist ideology, and provenance is reported rather than given a hidden extra vote bonus.
- **Budget, tax, and five financial domains** (`js/fiscal_data.js`, `js/fiscal_engine.js`, `js/tax_ui.js`) — editable/eliminable federal tax instruments with atomic validation and a bounded change log; consolidated Act/budget accounting; explicit campaign, Super PAC, Treasury, SWF/public-asset, and Influence accounts; conversions with cooldowns/diminishing returns/exposure; Super PAC receipts and independent spending; SWF transfers and asset purchases; acquisitions and nationalization paths. VAT replacement reports `vatNetRevenue − incomeTaxRevenueLost − transitionCosts` instead of presenting gross VAT yield as net gain.
- **Consequences and media** — delayed onset/peak/end outcome records linked to causes, news, and social entries; domestic/external/cyclical model attribution; state events; owned-media suppression with cost, heat, exposure, and voter memory; desktop live news/social feed docked left and Event Center docked right. The presentation feed retains at most 120 items and renders at most 40; campaign history and report/export logs are separate, and the former 600-item authoritative-news truncation has been removed.
- **Legacy Acts, compass, sectors, mods, and vice modules** — 16 preloaded US Acts with stock-decay repeal; automatic Act/budget consolidation; eight-axis Filteries-style compass; four-state sector ownership; evidence-tiered vice-policy content; validated JSON mod packs. Mod-pack Acts still cannot declare `delayedFx`.
- **Personas, reporting, and themes** — selectable deterministic AI rival persona with an isolated counterfactual state; full campaign JSON save/import, JSON/CSV reports, nightly HTML/Markdown/trace outputs, and share-card generation. System/light/dark themes follow the stored preference and live OS changes; reduced motion and keyboard focus are supported. `ENGINE.importJSON` automatically invokes fiscal and Court migration and rebuilds missing Big Cycle state.

**Historical v0.8.2 verification baseline (superseded by the v0.8.3 dated ledger):** 90 real-browser offline interaction checks; 27 permanent industrial-dynamics diagnostics; 102 campaign/snapback cadence checks; 32 fiscal/finance sections; 44 Court assertions; 52 authoritative-election assertions; 16 rival-isolation assertions; 38 theme checks; plus the main, cadence/macro, integration, support, candidate, media/outcome, nightly-rule, weekly-event, and four-gate validation suites. Browser checks exercise actual controls under `file://`, verify desktop/mobile overflow, keyboard-accessible education and real source links, and record zero console/page errors and zero external requests. The dedicated weekly campaign test plays 1,148 periods from 2008 into 2030 in approximately 1.3 seconds, verifies automatic era reports spanning 2008–2015 and 2016–2029 with era-scoped election records and exact transition-state/calendar preservation, retains 7,395 news records including the first, and deterministically continues after a roughly 14 MB full-save round trip. A separate weekly-content run covers 1,145 turns with 1,143 generated events, 37 historical events, all 50 states, and 1,180 event-log entries.

**Nightly calibration status (not calibration-clean):** the final 2026-12-02 batch completed 150 runs (10 seeds × 5 personas × 3 scenarios) in approximately 12.4 seconds. It reported RULE B ×3 (Freedom Dividend single-Act `|ΔS| > 8` windows) and RULE C ×150 (debt/GDP increases above the warning threshold), with no RULE E–J flags in the tally. RULE C remains an engine/scenario calibration finding: the report also shows no-op baselines spiraling. These warnings are preserved in `reports/2026-12-02/` and are not hidden or reclassified as passes.

**Remaining limitations:** state baselines are synthetic pending sourced import; candidate and third-party behavior is stylized; mod packs cannot declare `delayedFx`; a full WCAG AA contrast audit has not been performed; long-run fiscal/elasticity calibration remains open as shown by RULE B/C; multiplayer is deferred and requires a backend. Historical observations through 2024 have been inspected, so replay calibration is not pristine holdout validation; fitted replay drivers are reduced-form, not causal identification. The combined COVID/exogenous laboratory remains diagnostic-only because it worsens 2023–2024 GDP error, and long-horizon social stability beyond the tested seventeen-year period remains open. Browser-local profiles/settings are not secure accounts or cross-device persistence.

**v0.8.2 — industrial-dynamics and education corrective release:**
- Accepted scoped social dynamics: exact elapsed-time overdose ODE, realized senior-voter response, annual-compounding median-income growth, and period-average integration limited to the overdose and worker-income Act channels. General all-channel ramp averaging was benchmarked and rejected. Ordinary SIM/Realignment play remains free of replay-only COVID and epidemic drivers.
- Current equations, evidence status, replay firewalls, and calibration limits are documented in `MATH_AND_LOGIC.md`; fifteen curated source citations across eleven empirical metric explainers now render as safe links. Non-native education triggers support Enter/Space, Escape closes the dialog, and focus returns to the originating control.
- Education title contrast and desktop-to-mobile chart resizing are fixed and permanently checked. The final cold offline load passes at 1440px and 390px with zero console errors, zero external requests, and no page-width overflow.
- Historical decision replay and combined social/exogenous diagnostics remain audit artifacts rather than claims of forecast accuracy. The exogenous inflation transform is not in production because its late-era GDP degradation fails the merge gate.

**v0.7 — the Nightly Simulation Lab:**
- **Dark tactics** — two new real mechanics in the Party tab: 🌀 misinformation campaigns (targeted approval boosts with an exposure meter that builds toward a scandal — legitimacy and bloc damage plus a slow erosion of education) and 🤝 lobbying quid-pro-quo (industry offers of funds + political capital now, paid back through inflation/determinant drifts over 3–5 turns, with a corruption ledger that drags legitimacy if you stack deals).
- **Persona player-agents** (`js/personas.js`) — five preset agents (🕊 Humanitarian, 🏛 Statesman, 🦅 Nationalist, 🐘 Machine, 🐍 Machiavelli) defined by three sliders: risk appetite, ethics (humanity→party/unethical), and win-focus. Each plays full games headlessly by scoring every feasible move against its own objective function. Deterministic seeds, fully reproducible.
- **Nightly batch** (`run_nightly.js`) — 5 personas × 3 scenarios × 10 seeds = 150 full games. Schedule locally with `scripts/nightly.sh` (cron/launchd) or `scripts/nightly.bat` (Task Scheduler), or via a Kimi scheduled task. See the current corrective-build runtime and calibration status above.
- **Morning report** (`reports/<date>/`) — self-contained HTML + markdown digest: per-persona run cards with full decision traces, end-state matrices vs baseline vs ACTUAL, dual-scale world charts (US S per ideology vs the six nations), cross-run analysis, and an append-only **calibration ledger** of sim-vs-evidence divergence flags that feeds engine tuning.
- **Mobile UX overhaul (v0.6.1)** — zero horizontal overflow at 360–390px, compact header, stacked budget rows, fixed Acts-tab overlap; desktop untouched.

*v0.6 notes follow.*

# PoliSim-DBE — v0.6

**v0.6 adds:**
- **Fully self-contained boot** — Tailwind is compiled to a static stylesheet and Chart.js is vendored locally; the game loads with zero external requests (fixes "fails to load" in browsers and accelerated mobile modes that block CDNs).
- **Player profiles & settings** — a lightweight local login (header profile bar): create/switch profiles, per-player settings (UI complexity, default scenario, event frequency, world chart, reduced motion), and a seeded **admin** profile (password `XXX`) that unlocks every option with full settings on load. This is a convenience gate, not security — real accounts arrive with the multiplayer backend.
- **Game modes** — after picking a scenario, choose **Govern** (single-track, the classic game) or **Challenge** (dual-track): lead the opposition against the incumbent's *actual* record, with an approval race, OVERTAKE moments, and elections decided against the incumbent benchmark. **Multiplayer** shows as a locked card until the backend lands. (Challenge is disabled for the 2030 projection scenario — no actual record to race.)
- **Event Center** — real-world statement events no longer hijack the screen. New events slide into a compact bottom-right queue; a dashboard banner and a badge remind you; the full response modal opens only when you ask for it. The turn always advances, on every tab.
- **Legacy Act repeal + devolution** — the eight Acts-in-Force (Social Security 1935 → Clean Air 1970) can now be permanently repealed: federal budget lines shrink by the researched amount, metrics move over a 4-quarter unwind, and states/cities pick up a share of the function (mitigated, never free). One-way, PC-priced, with honest savings estimates before you confirm.
- **Act studio templates** — the studio's source step now offers all 16 built-in Acts as research-backed starting templates ("Start from an existing Act"), each carrying its Evidence blurb and honest notes about mechanics that don't carry over.

*v0.5.1 notes follow.*

# PoliSim-DBE — v0.5.1

**v0.5.1 adds (user-feedback patch):**
- **Freeze fix** — the event popup no longer hijacks the whole screen on side tabs. It auto-opens only on the Dashboard; on other tabs a pulsing badge inside Next Quarter reminds you, and the turn always advances (previously the badge swallowed the click and the game appeared frozen).
- **Dual-axis world chart** — the six-nation dataset runs on the left axis and your simulation/actual lines on the right axis, so the known calibration gap between the two scales is visible instead of being silently merged.
- **One cycle home** — the Big Cycle determinant gauges moved from the Dashboard into the Network & Compass tab, consolidating every cycle visualization in one place.
- **Fully self-contained (load fix)** — Tailwind and Chart.js are vendored locally (`css/tailwind.css`, `js/vendor/chart.umd.min.js`); the game no longer depends on any CDN at boot, which fixes "fails to load" in browsers and accelerated mobile modes that block CDN traffic. Verified playable with 100% of external requests blocked. Boot guard shows a visible warning if a library is ever missing.

*v0.5 notes follow.*

# PoliSim-DBE — v0.5

**v0.5 adds:**
- **Act ↔ Budget balance** — every Act is wired to the budget lines it absorbs or raises: redundancy badges (full/part/inverse), Consolidate buttons, one-click cut suggestions, and snapback cushions if you repeal an Act whose budget line you deleted (UBI enacted ⇒ Social Security/welfare cuts get cheap; universal healthcare ⇒ Medicare/Medicaid can be consolidated).
- **Real-world events** — 36 public-record events across both scenarios (21 for The Realignment, 15 for the GFC) surface as statement popups: respond within the turn or eat the no-comment penalty. Statements move voter blocs only — never the scripted actual timeline, never the economy. Plus 11 company/market headline beats in the news wire.
- **World Big Cycle** — the great powers 2000–2024: six nations scored on Dalio's 8 determinants from real data (composite S, 0–100), with your simulation overlaid live and the scripted ACTUAL line dashed underneath. Radar comparison included.
- **Political Compass & cycle stage** (Network tab) — 8 Filteries-style axes (statism, economic left, regulation, ownership, high-spending, authority, traditionalism, nativism) computed from your Acts, budget deviations and fiscal stance; 4 governance label classifiers; Dalio's 18 decline markers; the 4-stage Big-Cycle classifier with debt/internal/external sub-cycle gauges and a your-inputs→determinants→stage flow map.
- **Dimensions Beyond Energy (2030)** — a third scenario: a quantum-assisted fusion device crosses net-electric breakeven and your party holds the presidency. Manage the ten-year transition (inspired by the DBE_V0 research branch, read-only): stranded fossil assets, the Q-Day cryptography panic, the DBE monopoly fight, post-work abundance, longevity math, ecological rebound, digital rights — 15 authored transition events, scripted macro shocks, and a `detShock` engine channel for determinant hits. Losing an election is a heavy blow here, not the end — the transition outlives any one administration.
- **Create-your-own-Act studio** (Acts tab → 🛠️) — drop or paste source material (or pick one of six pre-analyzed templates), calibrate its effects on a live balance-formula readout, and register it as a real Act of Congress: PC cost, upkeep, lag, ramp, repeal, voter-group and determinant effects, saved in your browser and shareable as JSON.

---
*v0.4 notes follow.*
# v0.4

**v0.4 adds:** 8 Act categories · budget sub-departments (FY2008 researched splits, per-child sliders, delete/restore) · **The Realignment (2016)** dual-track scenario — America's real 2017–2025 timeline plays out under your counterfactual, with a tiny real caucus you nudge via **Influence** · researched **Acts-in-Force** evidence panels (8 Acts, 1935→2025) · **Act repeal** (effects unwind in reverse) · scenario picker + era-clocked charts, 3-line polling, scripted 2017–2025 news feed, glossary for all new mechanics.

---
## How to run

Double-click `index.html`. It works over `file://`, needs no server or build step, and makes no external requests. Keep the adjacent `css/`, `js/`, `data/`, and `mods/` folders together. Campaign saves and profile settings are local to the browser; use Report → full JSON export for a portable campaign file.

Optional Node verification from this directory:

```bash
node test.js
node test_vnext_integration.js
node fiscal_test.js
node test_browser_controls.js   # requires Playwright/Chromium
node validate.js
```

## How to play the current build

1. **Choose scenario, mode, persona, and cadence.** Weekly, monthly, and quarterly use the same calendar-driven campaign. Quarterly remains the classic default.
2. **Dashboard** — follow simulated metrics against available actual-history comparisons, dated shocks, market information, and the legacy eight-determinant cycle view.
3. **Acts** — enact, stall, repeal, consolidate, or create Acts. Every built-in Act states its costs, upkeep, lag, predicted effects, and evidence limits. Legacy Acts can have durable stock and constituency consequences after repeal.
4. **Budget & Tax** — edit category and sub-department spending, consolidate overlapping Acts/budget lines, and change or eliminate tax instruments. Program ideas are enacted through Acts rather than free-standing budget add-ons. VAT replacement shows lost income-tax revenue and transition costs explicitly.
5. **Network & Compass** — inspect the causal network, the legacy cycle presentation, world comparisons, and political-compass consequences before and after decisions.
6. **Party** — court voter blocs and manage dark-tactics exposure and lobbying obligations. Campaign-finance rules apply to external PAC receipts, not internal account transfers.
7. **Campaign** — use Overview for opposition, delayed outcomes, attribution, and owned media; States for regional decisions and election/candidate previews; Court for vacancy-aware nominations; Sectors and Finance for executive economic decisions; Big Cycle and Compass for the integrated models; Rival for the selected AI competitor.
8. **Report** — read the cause/effect, election, event, news/social, attribution, and era-report records; export CSV or a full authoritative JSON save.

The presidency is won through the Electoral College, not a simple approval-over-50% rule. If no candidate reaches 270 electoral votes, the contingent House process uses state delegations. Losing the presidency moves the player into opposition rather than ending the campaign; later elections provide a return path. Legitimacy collapse at or below 15 remains a failure condition.

Every tab retains the educational footer and glossary. Model outputs are stylized and evidence-labeled; they are not empirical forecasts.

## File map

| File | Purpose |
|---|---|
| `index.html` | Single-page shell; six base tabs plus the Campaign tab injected by `vnext_ui.js`; offline scripts/styles, footer, glossary, and scenario/mode setup |
| `css/style.css` / `css/vnext_ui.css` | Semantic light/dark surfaces and controls, responsive layout, network/budget/news/modal and Campaign styles |
| `js/news.js` | `window.NEWS` — per-turn historical headlines & social posts, act reactions *(content pack)* |
| `js/glossary.js` | `window.GLOSSARY` — 3-slide explainers keyed by `data-tip` *(content pack)* |
| `js/acts_content.js` | `window.ACT_CONTENT` — Act summaries/options evidence, preloaded Acts, budget help *(content pack)* |
| `js/data.js` | `window.HISTORY` (real US data 2004–2024), `window.POLICY_DEFS` (16 Acts), `window.VOTER_GROUPS`, `window.BUDGET_CATS`, `window.NEW_SECTORS`, `window.NETWORK_DEF`, `window.EVENTS`, `window.SCENARIOS` (gfc2008 / realign2016 / **dbe2030**), `window.ACT_BUDGET_LINKS` — **all moddable config lives here** |
| `js/scenario_2016.js` | `window.SCENARIO_2016` — scripted ACTUAL track for The Realignment (generated) |
| `js/realworld_events.js` | `window.REALWORLD_EVENTS` — 36 statement events + 11 market beats (spec: `spec_realworld_events.md`) |
| `js/scenario_2030.js` | `window.EVENTS.dbe` shocks + `REALWORLD_EVENTS.scenarios.dbe2030` — the fusion-transition crisis content |
| `js/world_powers.js` | `window.WORLD_POWERS` — 6 nations × 13 metrics × 2000–2024 + normalization block |
| `js/compass_data.js` / `js/compass.js` | Filteries-style compass axes, baselines, deltas, label gates + cycle-stage classifier (UMD) |
| `js/engine.js` | Authoritative pure simulation: elapsed-time macro, budget/debt identity, policies and legacy Acts, statutory elections, era transitions, subsystem ticks, exports/imports, and news/event assembly |
| `js/time_kernel.js` / `js/macro_v1.js` / `js/big_cycle.js` | Canonical calendars and cadence transforms; labor/inflation/debt processes; integrated 18-determinant Big Cycle |
| `js/campaign_state.js` / `js/opposition.js` / `js/states.js` / `js/electoral_college.js` | Continuous era states and reports, opposition actions, regional systems, and constitutional election resolution |
| `js/candidates.js` / `js/supreme_court.js` / `js/ai_rival.js` | Bounded nominee effects, Court provenance/votes, and isolated persona rival |
| `js/fiscal_data.js` / `js/fiscal_engine.js` / `js/tax_ui.js` | Tax and finance definitions, validated atomic operations, ledgers, VAT accounting, and playable tax editor |
| `js/delayed_outcomes.js` / `js/attribution.js` / `js/media_control.js` / `js/live_feed.js` | Dated consequences, model decomposition, owned-media risk, and bounded presentation feed |
| `js/ui.js` | Base-tab rendering, charts, glossary, event UX, theme handling, network preview, and CSV/JSON download |
| `js/vnext_ui.js` | Campaign tab and its Overview/States/Court/Sectors/Finance/Big Cycle/Compass/Rival controls |
| `test.js` and focused `test_*.js` suites | Legacy regression plus cadence, integration, elections, Court, finance, media, candidates, theme, rival, nightly-rule, and real-browser checks |
| `data/history.json` | Source data (FRED, HUD AHAR, CDC/NCHS, BJS) — kept verbatim |
| `MATH_AND_LOGIC.md` | Current vNext authoritative addendum plus historical formula/reference record |

## Remaining roadmap

- Replace synthetic state baselines with a sourced, versioned import and retain the synthetic set only as an explicit scenario option.
- Resolve RULE B/RULE C through evidence review and calibration rather than hiding the warnings or restoring artificial clamps.
- Add `delayedFx` support to validated mod packs and broaden literature-based elasticity calibration.
- Complete a formal WCAG AA contrast audit, including every semantic status color in both themes.
- Add real multiplayer only with a backend, authoritative validation, and cross-device persistence. The current local game does not claim multiplayer or secure accounts.

## Learning path

1. **Play once doing nothing** — watch the crisis unfold and the 2012 election resolve. If you lose, use Opposition Command and the Report tab to understand the result and prepare a later return rather than restarting.
2. **Play as a crisis firefighter** — stimulus early, consolidation later. Compare your
   GDP/unemployment/debt lines against the grey actual-history lines.
3. **Experiment** — 25% tariffs (watch the Laffer saturation), a rental-market ban (watch
   the supply collapse linger), the Freedom Dividend (watch the −25% homelessness cap) —
   and read the determinant gauges: the Big Cycle score translates policy into long-run power.
4. **Read `MATH_AND_LOGIC.md`** — every equation is documented with its source
   (Okun's law, CBO baselines, r−g debt dynamics, Dalio's 8 determinants).
5. **Mod the game** — all acts, budget lines, voter groups and events are plain data in `js/data.js`.
