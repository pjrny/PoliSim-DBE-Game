# PoliSim-DBE — Math & Logic Reference (v0.8.2)

> **Authority and versioning.** This vNext addendum is authoritative for the current build. The v0.3–v0.7 material below is retained as a historical design/reference record. Where it conflicts with current behavior — quarterly-only time, the 3% unemployment floor, the 250% debt clamp, approval-threshold presidential elections, presidential-loss game-over, standalone Big Cycle state, or manual-only migration — this addendum and the cited current modules govern.

## A. Canonical calendar and cadence-equivalent mechanics

`js/time_kernel.js` defines weekly, monthly, and quarterly periods using ISO timestamps at UTC noon. A year contains exactly 52 weekly periods; the final period absorbs the calendar remainder. Monthly and quarterly periods use true calendar boundaries. Elapsed time is:

```
dtYears = (periodEnd − periodStart) / 365.2425 days
```

Recurring mechanics use elapsed time rather than assuming one turn equals one quarter:

```
compound:       x(t+dt) = x(t) · exp(log1p(rAnnual) · dt)
annual flow:    Δx       = annualFlow · dt
mean reversion: x(t+dt)  = x + (target−x) · (1−exp(−κ·dt))
half-life:      x(t+dt)  = x · 0.5^(dt/halfLifeYears)
hazard:         p        = 1−exp(−λ·dt)
legacy quarter coefficient a → κ = −4·ln(1−a)
```

`authoredTurnsInPeriod` maps every quarter-authored content row whose authored start date falls inside the current period. One-time shocks use `_shocksSeen` for deduplication; real-world and market event lists are processed in authored order. The same date-based approach drives scenario rows and statutory elections. Therefore weekly/monthly play does not merely rescale elections while leaving shocks on quarterly turn numbers.

Equivalence means the same elapsed-calendar process within tested numerical/gameplay tolerances. It does **not** mean that 52 weekly UI steps and four quarterly UI steps produce bit-for-bit identical state: player action opportunities, election-period aggregation, and rounding can differ.

## B. Current labor, inflation, growth, and debt blocks

`js/macro_v1.js` supersedes the historical labor/debt equations below.

### Labor market

```
Δu = [−0.4·(growth−g*) + 0.3·(uNatural−u) + datedShocks + policyU] · dt
uNatural = 5.0
uNext = max(0.3, u + Δu)       // numerical negativity guard only
```

The normal attractor is 5%, not 3%. Below-natural unemployment can add inflation pressure (`0.15` per point of gap) and subtract potential growth (`0.05` per point of gap).

### Growth and prices

```
gdpReal(t+dt)  = gdpReal · exp(log1p(growthAnnual/100) · dt)
price(t+dt)    = price · exp(log1p(inflationAnnual/100) · dt)
gdpNominal     = gdpReal · priceIndex
inflation(t+dt) = meanReversion(inflation, target, κ=−4·ln(0.75), dt)
```

### Interest and nominal debt

```
sigmoid(x; mid,k) = 1 / (1 + exp(−k·(x−mid)))
rEff = 1.5 + 1.0 + 3.5·sigmoid(debtGDP; 90,0.08)          // annual %
debtGrowthDrag = 1.5·sigmoid(debtGDP; 100,0.06)          // growth pp

primaryDeficit = (outlays−interest) − revenue
totalDeficit   = outlays − revenue = primaryDeficit + interest
debt(t+dt)     = debt + totalDeficit · dt
debtGDP        = 100 · debt / gdpNominal
```

Interest enters the stock identity once. Debt is not capped at 250%. Extreme debt changes a smooth crisis hazard rather than forcing the ratio back to a clamp. These identities do not establish realistic long-run calibration; the nightly RULE C findings below remain open.

## C. Current social dynamics and scoped policy timing

This section supersedes the historical median-income, overdose-drift, and quarterly-ramp equations retained below. It describes the accepted production merge in `js/engine.js`; calibration metadata and evidence labels live in `js/data.js`.

### Elapsed-time Act ramps

For a non-stalled Act, `qs = 4 × dtYears` is the elapsed time measured in quarter-equivalents. The opening ramp is `a`, the authored lag is measured in quarters, and:

```
s = qs / lag
b = min(1, a + s)       // closing ramp
```

Production still uses the **closing ramp** for demand, outlays, revenue, determinants, voter-group drift, and Act-budget links. Exact period-average integration is deliberately scoped to only `fx.odPct` and `fx.workersBonus`:

```
if a + s <= 1: average = (a + b) / 2
otherwise:     average = 1 − (1−a)^2 / (2s)
```

A general all-channel ramp rewrite was rejected after treated-policy benchmarks worsened outlay and GDP cadence, including linked Acts. `ENGINE.aggregateEffects(st)` without its optional ramp argument continues to expose closing-ramp effects. Act-budget consolidation therefore retains a disclosed small transient mismatch during social ramp-up; linked-Act endpoint and cadence gates pass.

### Real median household income

```
annualGrowth = 0.95 + 0.5 × (realGDPGrowth − potentialGrowth) + workersBonus
annualGrowth = clamp(annualGrowth, −95, 200)
income1      = clamp(income0 × (1 + annualGrowth/100)^dtYears, 30000, 200000)
```

The worker-policy channel uses the scoped period-average ramp above. The `0.95` and `0.5` coefficients are **evaluated locally** against the bundled FRED-derived annual reference series through 2024. Every reported era improved against the prior control, but those observations had been inspected: this is reduced-form calibration, not independent causal estimation or pristine holdout validation.

### Annual overdose-death flow

The metric is annual overdose deaths, not a cumulative population stock. Its carried level is integrated over elapsed time:

```
T       = 36000 + 2500 × (year − 2008) + replayOnlyDriver(year)
κ       = 0.80
r       = 4 ln(max(0.05, 1 + odPct/100))
gap     = κ − r
```

For nonzero `gap`:

```
effectiveEquilibrium = κT / gap
x1 = effectiveEquilibrium + (x0 − effectiveEquilibrium) exp(−gap × dtYears)
```

For near-zero `gap`, `x1 = x0 + κT × dtYears`. Integration precedes the `[5000,400000]` numerical bound and the existing enactment-anchor reduction cap. The policy channel uses the scoped period-average ramp.

Senior approval responds to the **realized post-cap** quarter-equivalent change, not to the authored policy coefficient alone:

```
odPctNow = qs > 0 && odOpen > 0
  ? 100 × ((max(overdoses1,0.01) / odOpen)^(1/qs) − 1)
  : 0
```

The existing senior update multiplies this signal by `qs` exactly once. Thus natural and replay-only trends affect voters as well as policy-driven changes.

### Replay firewalls and evidence status

The 2013–2024 epidemic-equilibrium table is **replay-only reduced-form fitted calibration**. Historical replay harnesses attach it explicitly after verifying that a newly created ordinary game is driver-free. It is not separately sourced causal evidence and is not holdout validation.

Ordinary counterfactual Realignment SIM tables remain empty:

```
realign: { shocks: {}, unempShock: {}, outlayShock: {} }
```

A laboratory may create an empty `inflationShock` table, but restored ordinary Realignment tables contain no active drivers. COVID macro shocks and the laboratory inflation transform are not production Realignment mechanics. Generated/authored weekly briefings are not historical-decision inputs.

The combined social-plus-exogenous laboratory passes all 17 structural checks, including exact debt identities, deterministic continuation, arm isolation, driver consistency, ordinary-game firewalls, Q4 inflation alignment, and social cadence. Its 2020–2022 GDP MAE improves sharply, but 2023–2024 GDP MAE worsens to 310.3 versus 236.9 for control. It therefore remains `DIAGNOSTIC_ONLY_LIMITED`; no production exogenous merge is authorized.

## D. Continuous campaign, era reports, and opposition

`js/campaign_state.js` carries one authoritative state through:

```
gfc2008 → 2015 era report → realign2016 → 2029 era report → dbe2030 → continued play
```

Activating the next content pack does not recreate the game. `protectedHash` covers policies, budget, sectors, determinants, approval, party, legacy repeal/disruption, Act-budget links, campaign use, dark tactics, and event state; history, funds, metrics, and subsystem state remain on the same object. Era reports record start/end dates, metrics, elections, Acts, party control, and the continuity hash. Their start boundary is the era's initial `start` record or its actual `transition` record, and election/midterm arrays are filtered to the inclusive `[turnStart, turnEnd]` interval rather than copied cumulatively.

Presidential loss sets `party.president=false` and activates opposition. Six actions remain playable: bargain, obstruct, oversight, amend, court challenge, and state lab. A later constitutional victory deactivates opposition and restores executive play without resetting the campaign. Legitimacy ≤15 remains a collapse condition.

Executive restrictions are enforced in the underlying APIs as well as the UI. Sector transitions, tax changes, SWF transfers/purchases, acquisitions/nationalization, and governing-only conversions reject opposition or game-over calls before mutation. AI administration proposals use the reserved `_aiAdminAction` path rather than impersonating player executive authority.

## E. Elections, institutions, candidates, and third parties

General elections use statutory November dates and are resolved once per date. Presidential resolution uses 538 electoral votes and 270 for an outright majority, including Maine/Nebraska district handling. Without a majority, the contingent House vote uses 50 state delegations, requires 26, excludes DC, and records an explicit deadlock if no candidate reaches 26.

The House has 435 seats using 2020 apportionment and persistent state delegations. The Senate has 100 persistent seats across three classes; institutional membership remains integral and unchanged between elections.

Candidate previews do not commit nominees. Only the explicit persistence path writes race candidates. Bounded score-differential modifiers are:

```
president: ±1.5 lean/support points
senator/governor: ±1.2
House: ±1.0
modifier = clamp(2.5·(candidateScoreDifference), −officeCap, +officeCap)
```

Player party codes are D, R, and N. Positive state `lean` remains Democratic-leaning. D/R approval effects apply to the player's own ballot line. N presidential and gubernatorial contests use an explicitly stylized three-way support model, not a claim of estimated real-world third-party probabilities.

## F. Budget, taxes, finance, and validation invariants

The consolidated model separates campaign, Super PAC, Treasury, SWF/public assets, and Influence. Internal transfers are ledger movements; external Super PAC receipts alone receive the Court's campaign-finance modifier. SWF unrealized gains are not spendable cash. Acquisitions record purchase value, assumed debt, funding source, operating flows, employment, and strategic capacity separately.

For an ordinary enabled tax instrument:

```
base           = baseShareOfGDP · nominalGDP
statutoryYield = base · rate
net            = statutoryYield − deductions − credits − avoidance − complianceLoss − behavioralAdjustment
dedicated      = dedicatedTax ? max(0,net) · swfEarmark : 0
```

VAT replacement is counted once:

```
vatNet = grossVAT·complianceFactor − standardCredits − administration
incomeTaxLost = individualIncomeTaxBase · replacementShare
transitionCostAnnual = nominalGDP·transitionCostPctOfGDP / transitionYears
netRevenueChange = vatNet − incomeTaxLost − transitionCostAnnual
```

`applyTaxChange` accepts only known instruments and fields, requires finite numeric values in `[0,1]` and a boolean `enabled`, rejects enabling a zero-baseline tax without a positive rate, validates the entire change before mutation, and retains at most 100 tax-change log entries. Monetary APIs reject negative, NaN, and infinite values as appropriate. Super PAC creation validates the committee name and available shared-pool funds before creating or debiting anything. Rejected executive, transfer, conversion, acquisition, and PAC calls leave account/ownership state unchanged.

## G. Integrated 18-determinant Big Cycle

`initBigCycle` and `tickBigCycle` run in `js/engine.js`. The authoritative object is `st.bigCycle` with `det`, `stage`, `couplingMemory`, evidence labeling, and last-period dates. Engine-provided targets link debt, inflation, education, innovation, military, reserve currency, legitimacy, financial-center status, and voter polarization into the 18-determinant process. Coupling and stage hysteresis consume `dtYears`.

Campaign → Big Cycle reads `st.bigCycle.det` and `st.bigCycle.stage` directly. It does not initialize `bigCycleDets`, call `classifyStage`, increment `stageTurns`, or create `bigCycleState`. This is both an integration rule and a render-purity requirement. The model remains authored/deterministic, not an empirical forecast; the older eight-determinant dashboard and world dataset remain separate legacy presentations with their documented scale differences.

## H. Supreme Court provenance and decisions

The Court contains nine active seats when full. Nomination requires a genuine vacancy, presidential control, and 10 PC. D nominees use deterministic ideology in `[0,0.35)`; R nominees in `[0.65,1)`; N nominees in `[0.35,0.65)`, so a third-party nomination is not silently treated as D or R.

For justice `j` and a case:

```
pConservative = clamp(0.08 + 0.84·ideology_j, 0.05, 0.95)
```

The deterministic case/justice seed resolves the vote. `appointedBy` is preserved and reported in majority provenance, but adds no second hidden bonus beyond ideology. Duplicate year/topic cases return the existing record, case effects apply once, and an even-justice tie produces no national model effect.

## I. Delayed outcomes, attribution, media, and retention

Delayed outcome records carry cause, metric, onset/peak/end turns and dates, and effect-at-peak. Materialization is linked back to related news/social entries. Domestic/external/cyclical decomposition is model attribution, not proof of real-world causality.

Owned-media deletion spends resources, records the attempted suppression and related story, adds heat/exposure and voter memory, and decays those pressures by elapsed time. It does not silently erase the authoritative campaign record.

The bottom-right live feed is presentation-only. It stores at most 120 items and `visibleItems()` returns at most 40 after filtering. It neither advances nor rewinds the simulation. Full campaign logs, snapshots, era reports, and exports are separate from this display retention rule. The old 600-item `newsLog` truncation is removed: long campaigns retain early news for Report/export instead of confusing display bounding with historical deletion.

Automatic era reports are generated on the first clock step of the following year, before that period's macro update. Their `yearEnd` and `turnEnd` refer to the completed 2015/2029 era; their `yearStart` and `turnStart` come from the era's actual start/transition boundary. The transition itself neither rewinds the canonical clock nor stamps the scenario's default quarter into its boundary. Thus the verified weekly reports span turns 0–416 / 2008–2015 and 417–1144 / 2016–2029, with only their own presidential and midterm records.

## J. Saves, reports, migration, and deterministic continuation

`ENGINE.exportJSON` writes report schema 2 plus `saveSchemaVersion:3` and the authoritative `state`. `_calendar` is omitted and rebuilt deterministically from the canonical clock. `ENGINE.importJSON` accepts a full campaign save, restores party/cadence/persona options, rebuilds the calendar, invokes fiscal and Court migration automatically, initializes delayed outcomes, and creates Big Cycle state if missing. A report-only legacy export without authoritative state is rejected honestly rather than pretending to be resumable.

Full-state export/import tests compare continued simulation, not merely successful parsing. CSV exports contain dated snapshots; nightly outputs retain traces, HTML/Markdown reports, metadata, and a calibration ledger.

## K. Verification and calibration status

Current targeted checks include 90 real-browser offline interactions, 27 permanent industrial-dynamics diagnostics, 102 campaign/snapback cadence checks, 32 fiscal sections, 44 Court assertions, 52 election assertions, 16 rival-isolation assertions, and 38 theme checks, plus the main, macro/cadence, integration, support, candidate, media/outcome, nightly-rule, weekly-event, and four-gate validation suites. Browser checks use actual UI controls under `file://`; fixtures only make branches reachable. They also check render purity, mobile/desktop overflow, keyboard-accessible education dialogs, visible curated source links, computed dark surfaces, zero browser errors, and zero external requests. Separate cold desktop and 390px mobile education captures pass with readable title contrast and no page-width overflow.

A dedicated full-campaign test plays 1,148 weekly periods from 2008 into 2030 in approximately 1.3 seconds. It verifies two automatic reports spanning 2008–2015 and 2016–2029, contiguous turn intervals, exactly era-scoped election/midterm records, exact protected-state and calendar preservation at both transitions, integer institutions, finite macro state, 7,395 retained news entries including the first, and deterministic three-period continuation after a roughly 14 MB save/import round trip. The separate weekly-event run covers 1,145 turns with 1,143 generated events, 37 historical events, all 50 states, and 1,180 event-log entries.

The scoped social candidate and its production merge were independently accepted. The combined social-plus-exogenous laboratory was independently accepted for **limited diagnostics only**: all 17 structural checks pass, but its 2023–2024 GDP MAE is 310.3 versus 236.9 for control. That candidate is not merged into production. Historical observations through 2024 have been inspected, so replay comparisons are evaluated-local calibration rather than pristine holdout validation; the replay epidemic driver is reduced-form fitting, not independent causal identification.

The final 2026-12-02 nightly batch ran 150 games in approximately 12.4 seconds. Its tally is RULE B ×3 and RULE C ×150, with no RULE E–J flags. RULE B identifies three Freedom Dividend single-Act `|ΔS|>8` windows for evidence review. RULE C identifies debt/GDP growth beyond the warning threshold; no-op baselines also spiral, so this is an engine/scenario calibration issue rather than solely a persona artifact. Structural rule passes must not be described as calibration-clean results.

Open limitations include synthetic state baselines, stylized candidate/third-party behavior, no mod-pack `delayedFx`, no completed full WCAG AA contrast audit, unresolved fiscal/elasticity calibration, and deferred backend multiplayer.

---

# Historical reference (v0.4 and earlier)

> **v0.4 additions:** (1) scenario system — `window.SCENARIOS` (GFC 2008 classic /
> The Realignment 2016 dual-track), scenario clock (`clockYearOf`, `turnToYear`, era-based
> election constants `electConsts`), era-calibrated interest `{base, knee, slope}` per
> scenario start; (2) sub-department mechanics — child slider 0–200% of own base
> (1 PC per 10%, min 2), parent multiplier = Σ(base_bn·mult) / Σ(base_bn) over ALL
> children incl. deleted (delete ⇒ contributes 0, denominator keeps full baseline),
> child delete = 5 PC with fxShare-scaled backlash, restore = 5 PC; (3) repeal — effects
> ramp off along the reverse build-up curve at the same lag, group deltas unwind
> linearly, upkeep stops, metric anchors released, cost = max(enactment cost, 8 PC);
> (4) dual-track — SIM = counterfactual engine (PC from `shadowParty`, no scripted
> shocks), ACTUAL = scripted `SCENARIO_2016.byTurn` rows (turn 1 = Q1 2017) + Influence
> nudges with 0.9975/qtr persistence decay; SIM election loss costs 3 legitimacy and
> does not end the game.


Every formula in `js/engine.js`, with rationale and source pointers. This is an
**educational, stylized** model: elasticities are chosen to be directionally correct
and pedagogically legible, not econometrically estimated.

Conventions: 1 turn = 1 quarter. Growth/inflation/interest rates are **annualized %**;
per-quarter application divides by 4 (or 400 for compound terms). `clamp(x,lo,hi)` bounds x.

> **Attribution note (v0.3 audit).** Ray Dalio's *Principles for Dealing with the Changing
> World Order* (2021) supplies the **8 determinants** and the qualitative **three-stage
> rise/top/decline archetype**. It does **not** contain numeric thresholds. The following
> are **DESIGNER CALIBRATION** choices, not Dalio citations: the composite formula
> `S = mean(dets) − 0.25·debt_burden − 0.25·internal_conflict` (both 0.25 discounts),
> `debt_burden = clamp(debt_gdp − 60, 0, 100)`, the **five** phase labels and their
> thresholds 70/58/46/36, the voter-group list and weights, the ≥50% election win rule,
> and the legitimacy-collapse threshold ≤ 15. They are tuned so a 2008 start lands in
> "The Top" (see §5) and play feels like Dalio's narrative; they are not in the book.

---

## 1. Growth block

**Potential growth**
```
g* = 2.0 + 0.03·(innovation−60) + 0.02·(education−60) + 0.02·(competitiveness−60)   [pp/yr]
```
Long-run supply-side growth anchored at the ~2% US post-war productivity trend (CBO
potential-GDP assumptions). Determinants above/below 60 shift potential — this is the
core Dalio mechanism: *investing in education and innovation raises the speed limit.*

**Actual growth**
```
growth = g* + demand_stimulus − 0.08·tariff% − max(0, debt_gdp−90)·0.012 + gapBoost + shock
gapBoost = clamp(0.25·(unemployment − 5.5), 0, 2.5)
```
- `demand_stimulus` = Σ act demand effects (Infrastructure & R&D: +0.25 pp per 1% of GDP;
  Welfare: +0.4–0.8 pp; military increase +0.2 pp; **military reallocation +0.15/+0.3 pp**;
  Freedom Dividend +1.2 pp) + Σ budget-category demand effects (§3). Magnitudes follow
  CBO/CRS fiscal-multiplier ranges for slack economies (~0.5–1.5) compressed into a single
  demand term.
- **Tariff drag** −0.08 pp per tariff point: order-of-magnitude consistent with
  Penn Wharton Budget Model / IMF estimates of tariff GDP costs.
- **Debt drag** above 90% debt/GDP: threshold-and-erosion pattern after
  Reinhart–Rogoff (2010, directionally; we use the weaker post-critique magnitude,
  cf. Herndon–Ash–Pollin 2013) and CBO long-term outlook crowding-out.
- **gapBoost** (output-gap closure): slack labor markets support above-trend catch-up
  growth. **v0.3 fix (A8): coefficient 0.4 → 0.25** — with 0.4 the simulated 2009–2017
  baseline recovery ran ~4.5%/yr against the actual ~2.5%/yr; 0.25 reproduces the
  realized pace while still closing the Okun gap.
- **shock**: scripted GFC growth shocks, turns 1–5: −2.5, −6.5, −4.0, −1.5, 0 pp
  (calibrated to the actual real-GDP path Q1 2008 – Q1 2009).

**Inflation** (acceleration-lite Phillips logic)
```
target = 2 + 0.25·(growth − g*) + 0.04·tariff%  (−1.2 during GFC)
inflation += 0.25·(target − inflation);  clamp −2…12
```
The starting value 2.4 is **core CPI** (%) at end-2007 — headline CPI spiked higher in
2008 on oil; core is the steadier policy-relevant measure.

**GDP accounting**
```
gdp_level   *= 1 + growth/400            (real, $bn chained-2017)
priceIndex  *= 1 + inflation/400         (start = nominal/real ratio of 2007 ≈ 0.870)
gdp_nominal  = gdp_level · priceIndex
```

## 2. Labor market — Okun's law

```
Δunemployment = −0.4·(growth − g*)/4  per quarter   + GFC scarring shock
```
Okun's classic coefficient is ≈ −0.5; we use −0.4 for the post-1990 weakening
(Ball, Leigh & Loungani, IMF 2013). The GFC adds direct quarterly unemployment shocks
(+0.2…+0.9 pp, turns 1–8) for labor-market scarring/hysteresis that pure Okun misses.
> **Superseded historical equation:** current production uses §C annual compounding.

Median income: `growth_qtr = (growth − 0.5)/4 + workersBonus/4`, where workersBonus
comes from Welfare/Education/Freedom-Dividend transfers — the "shared prosperity" channel.

## 3. Budget model (v0.3) & debt dynamics

**Category budget.** The federal budget is now explicit: 15 categories with FY2008
approximate baselines ($bn, NIPA-ish): defense 616, Social Security 615, Medicare 390,
Medicaid 201, income security 261, other health 265, veterans 47, education 57,
transport 64, environment 30, international 29, science 25, justice 48, **net interest 253
(auto)**, other/adjustments 90 — total ≈ **$2,991bn ≈ 20.5% of 2008 nominal GDP**
($14,608bn; actuals in `data/history.json` are FRED FGRECPT/FGEXPND **Q4 SAAR, NIPA basis**).

Each category carries a multiplier (slider 0–200%, 10% steps; deletion = 0% with a
one-time 10 PC backlash; a move costs 2 PC per 10%):
```
outlay_share = Σ_categories share_i·mult_i + Σ_sectors gdpPct·mult + act outlays + crisis stabilizers
share_i      = base_bn,i / 14608.209 · 100        (category baseline as % of GDP)
```
Category deviations from baseline carry per-+10% effects (e.g. Medicaid: overdoses
−0.08%/qtr; income security: demand +0.03 pp, homelessness −0.08%/qtr; education:
education determinant +0.05/turn; science: innovation +0.06/turn; justice: incarceration
+0.05%/qtr…). Added sectors (green energy 0.2% GDP, universal pre-K 0.15%, mental health
0.1% with overdoses −0.5%/qtr at full funding, broadband 0.08%) scale effects with funding.

**Net interest is automatic** (locked slider):
```
interest_share = debt_gdp · r_eff / 100,   r_eff = 2.7 + max(0, debt_gdp−90)·0.05
```
r_eff ≈ 2.7% matches the 2008 effective average rate on the debt stock (253bn / 64.2% of
GDP); the surcharge models rising risk premia at high debt.

**Receipts** are act-driven:
```
revenue_share = 17.5% + 4.5%·VAT_share + revPerPt·tariff% + act revAdd
revPerPt      = 0.35% · 10 / max(10, tariff%)        ← v0.3 fix (A9): Laffer saturation
```
Above a ~10% average tariff, revenue per point decays hyperbolically (import-base erosion
and avoidance), while the growth/trade drag keeps scaling linearly — high tariffs become
all pain, little gain. Church taxation at "taxed like charity" yields **0.35% of GDP**
(v0.3 fix A6): the gross anchor is $70–80bn/yr of forgone religious-exemption revenue
(~0.5% of 2008 GDP), discounted ~30% for behavioral response (reincorporation, reduced
religious giving/changes in charitable structure).

**Debt dynamics (r − g)**
```
debt_gdp += (deficit/gdp_nominal·100)/4  +  (r − g_nominal)·debt_gdp/400
r         = 2 + max(0, debt_gdp−90)·0.05        (policy-ish short rate)
g_nominal = growth + inflation
```
The standard government budget constraint in `r−g` form (Blanchard 2019; Dalio's
"beautiful deleveraging" framing). While g > r debt melts relative to GDP; once debt
passes 90%, rising r flips the arithmetic — the debt-spiral risk that drives the Big
Cycle's decline phase.

## 4. Social trajectories

**Homelessness (thousands, HUD PIT-anchored; 2007 history value 671.9k)**
```
%/qtr = 0.8·Δunemployment + 1.2·rent_pressure + act/budget homelessPct effects
rent_pressure = +1 (2008–2012), +2 (2013+) baseline; zoning reform −0.6; LVT −1
Housing First: −2.5 %/qtr after 2-turn lag (Finland/Utah evidence: strong but gradual)
Freedom Dividend: −2.0 %/qtr, cumulative reduction CAPPED at −25% vs enactment level
Rental-market ban (v0.3 fix A1): +6 %/qtr shock for 4 turns, then NO relief —
  sustained rent pressure +1.5 while the ban is active (supply collapse persists)
```
The pre-v0.3 rental ban switched to −4%/qtr forever after its shock, which made it the
*best* housing policy — contradicting the rent-control evidence (e.g. Diamond, McQuade &
Qian 2019 on San Francisco: controlled rentals lost ~15% of rental supply). Now the
aftermath keeps homelessness pressure **above baseline drift** and Housing First clearly
outperforms the ban long-run. Overall homelessness remains deliberately stylized vs the
flat-to-down 2008–2017 PIT actuals (HUD AHAR) to keep the lever meaningful.

**Overdose deaths (CDC/NCHS-anchored)**
```
# SUPERSEDED — current production uses the elapsed-time ODE in §C
base drift: +2 %/qtr (2008–2012), +3.5 %/qtr (2013–2015 fentanyl ramp), +2 %/qtr (2016+)
Legal+Taxed: −3 %/qtr; Decriminalized: −0.8 %/qtr; treatment (Healthcare ≥ public): −1.5 %/qtr
v0.3 fix (A4): cumulative reduction vs the enactment level is CAPPED per policy —
  legal: −15% (requires Healthcare = public or universal — the treatment-capacity gate);
  −7% without it; decriminalized: −7%. Reductions never exceed the cap.
```
Legal-status effects (revenue, incarceration) are immediate-ish; treatment effects lag
(6-turn policy lag, v0.3 fix A7).

**Incarcerated (millions, BJS-anchored)**
```
base drift −0.2 %/qtr; Tough-on-crime +1.0; Community −0.3; Reform −0.8; Legal drugs −1.2
```

## 5. The Big Cycle — determinants & power score

Eight determinants (Dalio 2021): education, innovation & technology, competitiveness,
military, trade, economic output, financial-center status, reserve-currency status.

Per-turn drift (all clamped 0–100):
| Determinant | Drivers |
|---|---|
| education | +0.3/+0.45/+0.7 per Education reform tier (lag 8 turns — human capital is slow, A7); +0.05 per +10% education budget; +0.4 universal pre-K |
| innovation | +0.1 baseline; +0.25 if Infra&R&D ≥ 1.5% GDP; +0.2/0.35 military reallocation; +0.06 per +10% science budget |
| competitiveness | +0.05 baseline; −0.05·tariff%; +0.1 zoning/immigration reform; +0.15 LVT; small VAT efficiency gain |
| military | +1 increase; −1 / −2 for 25% / 50% reallocation; +0.04 per +10% defense budget |
| trade | −0.1·tariff%; +0.15 / +0.25 immigration reform/open; +0.02 per +10% international budget |
| output | mean-reverts (0.3/turn) toward 88 + 60·(GDP vs 2007 baseline) |
| fincenter | −0.15/turn if debt > 110% GDP; else +0.02 |
| reserve_fx | −0.1/turn if debt > 120% GDP; −0.05 if inflation > 5%; else +0.005 |

**Composite power score — DESIGNER CALIBRATION (see attribution note)**
```
S = mean(8 determinants) − 0.25·debt_burden − 0.25·internal_conflict
debt_burden       = clamp(debt_gdp − 60, 0, 100)
internal_conflict = clamp(70 − sentiment + 0.3·(max−min group approval), 0, 100)
```
This encodes Dalio's qualitative claim: measured strengths are *discounted* by debt excess
and internal conflict. The conflict base was raised 60 → 70 in v0.3 (fix A5) so the game
**opens in "The Top"**: with start determinants education 55 / innovation 80 /
competitiveness 62 / military 85 / trade 68 / output 85 / fincenter 92 / reserve_fx 90
(mean 77.1, discounted from v0.2's 81.9 — a post-peak US), debt 64.2% and sentiment 42,
S ≈ 68.4 — inside the 58–70 band.

**Cycle phases — DESIGNER CALIBRATION**: S ≥ 70 *The Rise* · 58–70 *The Top* ·
46–58 *Early Decline* · 36–46 *Late Decline* · < 36 *Reset / New Order*. (Dalio's book
describes three big stages without numeric thresholds; five labels give finer feedback.)

## 6. Politics — party model, sentiment, legitimacy, voters, elections

```
sentiment  = 30 + 0.3·(50 − 5·unemployment) + 0.5·(4·mi_growth_qtr) − 0.3·homelessness%/qtr
             + goodwill + act sentAdd
goodwill   = clamp((mean group approval − 50)/5, −6, +6)
legitimacy += 0.25·(sentiment − legitimacy) + act legitAdd      (collapse at ≤ 15 — DESIGNER CALIBRATION)
```

**Party & political capital (v0.3).** The player is a party operator holding
House 255/435, Senate 59/100, Governors 28/50 and the presidency:
```
pc cap   = 60 + 0.4·(house + senate)
pc regen = 4 + 4·house/435 + 3·senate/100 + 2·governors/50 + 2·president  (+ act pcRegen)
```
Seats drift 3%/quarter toward the approval-implied share. **Midterms** (turns 12, 28, 44…)
move House/Governors 50% and the Senate 25% toward the share implied by approval **minus a
5-pp penalty for holding the presidency** (the empirically reliable midterm loss pattern).
**Presidential elections** (turns 20, 36, 52… — Q4 2012, Q4 2016, then every 4 years):
weighted approval ≥ 50% keeps the White House (legitimacy +12, +30 PC mandate); below 50%
ends the game — "Your party loses the White House." (v0.3 fixes A3: elections were at
16/32 with a hard turn-40 stop; v0.3 is **endless**, and campaign windows are turns
(e−3)…e → [17,20], [33,36], …)

**Acts are heavy (v0.3):** each non-baseline option has an upfront PC cost plus
`upkeep = {perTurn, turns}`. Each turn upkeep is paid before effects are computed; if PC
is short the act is **stalled** — its effects pause (ramp frozen) and the card shows amber.

Seven voter groups, weights Workers 22 / Capitalists 14 / Youth 14 / Seniors 18 /
Religious 12 / Immigrants 10 / Technocrats 10 (**DESIGNER CALIBRATION**). Approval 0–100
moves via policy affinities (one-time, over the lag), outcome drift (unemployment↓ →
Workers↑; debt↑ → Capitalists↓; overdoses↓ → Seniors↑; income → Youth↑; homelessness↓ →
Immigrants↑; rising S → Technocrats↑; Religious mean-reverts) and **bloc courting**:
Ad Blitz $25M (+1.5 all), Debate $15M, Grassroots $20M, Endorsement $15M — available
**every turn** with ×0.85ⁿ diminishing returns, ×1.5 during campaign windows. The
Democracy Dollars + RCV act cuts party funds income 10% but adds +2 PC/turn regen and
legitimacy/sentiment drift (small-donor vouchers crowd out big money — the trade-off is
the point).

## 7. Network model (v0.3)

`computeNetwork(state, previewFx)` returns deterministic node sizes and edge deltas for the
Network tab. Nodes: 8 determinants (inner ring) + 8 metrics (outer ring: gdp, unemployment,
debt, homelessness, overdoses, incarcerated, med_income, sentiment). Metric node radii map
live values to a 5–100-ish scale (`debt` radius ∝ debt_gdp — the debt bubble visibly grows).
Edges are the static `NETWORK_DEF` list (~23 entries: education→innovation +,
education→output +, unemployment→homelessness +, debt→fincenter −, reserve_fx→debt −
(easier financing), military→innovation +, trade→output +, gdp→debt − …) with
sign (+1/−1 → green/red) and strength 1–3 (→ edge width and CSS dash-flow speed).
**Live preview**: a hovered Act option or budget-slider position is converted to an fx
bundle (`previewPolicyFx` / `previewBudgetFx`), mapped onto node deltas (demand→gdp/output/
unemployment, det→determinant nodes, homelessPct→homelessness, outlay→debt, …); edges
touching a moved node brighten/thicken, others dim, and each moved node gets a ▲/▼ chip.

## 8. News system (v0.3)

The strip above the footer fires every turn, in priority order:
1. **Player alerts** — the top 2 cause→effect ledger entries from *your own* Acts/budget
   effects (e.g. "Your VAT begins raising revenue (+$180bn/yr)"), including stall warnings
   and **BLUNT detection**: during scripted shock turns, if your net demand stimulus
   exceeds +0.5 pp, "Your stimulus blunted the recession shock".
2. **1–2 historical items** from `NEWS.turns[turn].h` (through turn 40; `NEWS.generic`
   thereafter) — `js/news.js` content pack with a small built-in fallback.
3. **1 social post** from `NEWS.turns[turn].s`, rendered in a distinct "social" lane.
Act reactions (`NEWS.actReacts[policyId]`) fire on enactment. Items rotate (4s interval,
pause on hover); the Report tab keeps the full scrollable log.

## 9. Lag & ledger mechanics

> **Superseded historical timing:** current production advances by `qs/lag`; only overdose and worker-income channels use exact period-average ramps (§C).

Each act change sets `ramp = 0`; every non-stalled turn `ramp += 1/lag` until 1.
v0.3 fix (A7) lag floors: education 8, housing zoning reform 8 (permits → construction),
drug policy 6 (immediate legal-status effects vs 4–12-quarter treatment lag, split
approximated by a single 6-turn lag). One-time approval deltas are queued and released in
`1/lag` slices. Every turn pushes a ledger entry — the Report tab renders it as the
cause→effect log, and CSV/JSON exports contain the full per-turn snapshot history.

## v0.5 mechanics

### Act ↔ Budget redundancy links (WS1)
Each link `(act, option, target, coeff, eff)` gives a redundancy ratio
`R = coeff × ramp(option)` per turn. When the linked budget line is cut, its
group backlash and demand loss are absorbed: `fx_absorbed = R × eff × 0.5`
(`groupFxAbsorptionMult`), and the delete cost discounts to
`PC × (1 − 0.8·R)` (min 1 PC). Badges: full ≥ 0.5, partial ≥ 0.15, inverse
(coeff < 0) means the Act *raises* the line's importance. Repeal/stall while
the line is cut triggers a snapback cushion: the uncovered need (R < 0.15)
re-inflates over `snapbackTurns = 4`. Overlapping double coverage
(e.g. UBI + welfare UBI) pays a 0.5 demand-fx penalty on the overlap.

### Real-world statement events (WS2)
Config: `js/realworld_events.js` (`spec_realworld_events.md`). Effects are
SIM-track only — statements never move scripted ACTUAL metrics, scripted
polling, demand, outlays or growth. Bloc deltas enter `st.groupQueue`
(half this turn, half next, `groupSpreadTurns = 2`); sentiment/legitimacy
enter a 2-turn decaying `stmtFx` queue (sentiment is recomputed from
fundamentals each turn, so statements ride the channel, never write it).
One-turn response window: anything pending at advance is auto-resolved as
`no_comment`. Max 2 popups/turn, major tier first; each event fires once.

### Political Compass & cycle stage (WS4)
Reverse-engineered from the Filteries Political Simulator spec
(`spec_compass_integration.md`). 8 axes: STA, LFT, REG, OWN, HSP, AUT, TRD,
NTV (0–100). Baseline = US archetype 8 (STA 45, LFT 38, REG 45, OWN 12,
AUT 30, TRD 45, NTV 50, HSP 50). Acts shift axes via `COMPASS_ACT_DELTAS`
(per-unit slider deltas × ramp, with the C3 VAT×transfers interaction:
LFT −3 alone, +2 paired). Budget deviations shift ±8 max per
`COMPASS_BUDGET_DELTAS` (+10% deviation = listed unit, capped). HSP is a
fiscal bridge: federal outlays + 14.5% state/local offset, mapped
5%→0 … 65%→100 of revenue, anchored 35%→50. Labels: 4 gated classifiers
(structure / governing / economic / social). Cycle stage: 4-stage classifier
over the power-index mean, annualized trend, running debt/conflict peaks,
and 18 Dalio markers; provisional below 12 turns; sub-cycle gauges for debt,
internal order, external order.

### Dimensions Beyond Energy (WS6, scenario dbe2030)
Read-only inspiration: github.com/pjrny/DBE_V0 (dimensions-beyond-energy).
The DBE device is fictional; every macro number is our calibration, chained
to the realign2016 ACTUAL projection end (turn 56 ≈ Q4 2030: GDP level
25,974.7 chained-2017 $bn, debt 129.1% GDP, determinants as listed in
`js/data.js`). Shock calendar (own calibration): 2030 capex boom
(+1.5/+1.2/+0.8 pp), 2030Q4–2031 stranded-asset credit stress (−1.8 pp peak),
2033 Q-Day crypto panic (−1.6 pp peak, `outlayShock` 1.0% GDP for the
post-quantum migration), 2034–35 scale-up dividend, 2038 commercial-viability
boom (+1.5 pp). New engine channel: `EVENTS.dbe.detShock` applies direct
determinant hits per turn (Q-Day: reserve_fx −4, fincenter −2). The repo's
"stabilized money markets" framing has no in-repo support — its own
quantum-crypto material implies destabilization — so the money-market beat
is modeled as a crisis. The repo's "2038 presidency" vignette is re-dated:
breakeven in 2030, commercial viability as the 2038 payoff (turn 33).
`keepPlayingOnLoss`: election loss costs legitimacy −8 and the presidency
but the transition arc continues (next election is a comeback chance).

### Custom Act studio (WS5)
The "Create your own Act" studio (Acts tab → 🛠️) registers player-authored Acts
into the same `POLICY_DEFS` array the engine and rail already iterate
(`ENGINE.registerCustomAct(def)` — schema-validated, duplicate ids rejected),
so a custom Act behaves exactly like a built-in one: PC cost, upkeep, lag,
ramp, repeal, voter-group and determinant effects. Games started after
registration init `st.pol` automatically; mid-game registration patches the
current game's `st.pol[id]` with the createGame shape. Every custom Act is a
`kind:'select'` def with three options (off / Moderate ×0.6 / Ambitious ×1.2 of
the designer's base settings) priced by one **balance formula**:

    weight  = |demand| + Σ|det|/2 + Σ|groups|/4 + |odPct|/2 + |homelessPct|/2
              + |incarcPct|/2 + |outlay|×0.5
    pc      = clamp(round(6 + 3×weight), 8, 40)
    upkeep  = { perTurn: clamp(round(pc/5), 1, 8), turns: clamp(round(4+weight), 4, 16) }
    lag     = clamp(round(2 + weight/3), 2, 8)

Caps: any single |group| delta ≤ 10, any single |det| delta ≤ 1.0/turn
(applied to the final, scaled option values). The studio's drag-drop/paste
**pre-fill is an honest keyword heuristic, not an AI analysis**: it counts
terms against a small hand-authored lexicon (`ACT_STUDIO.LEXICON`), guesses a
title/category and suggests modest lever values; every number is the player's
to calibrate, and the six bundled template Acts carry a `sourceNote` saying so.
Custom defs persist in `localStorage["polisim_custom_acts"]`, are re-registered
on page load, and can be shared as JSON (Download/Load on the Enact step).
Deletion removes the def from `POLICY_DEFS`/`POLICY_MAP`/localStorage and is
blocked while the Act is in force mid-game.

### Game modes (WS-C): Govern vs Challenge (dual-track opposition race)
`st.mode ∈ {'govern','challenge'}` (default `'govern'`; older saves imply it).
Mode is picked on a second card step after the scenario card; Multiplayer is a
disabled placeholder ("needs the backend, Phase 3"). Challenge is available only
where an ACTUAL record exists — gfc2008 and realign2016; dbe2030 is a
projection scenario, so its Challenge card is disabled.

**Incumbent track** (`js/modes.js`, `MODES.computeIncumbent`, deterministic,
computed once at game start into `st.incumbent.approvalByTurn`, index = turn):
the engine's own per-turn voter-group drift rules (workers ← −Δunemployment,
capitalists ← −Δdebt⁺, seniors ← −overdose% + 0.05, youth ← median-income
growth, immigrants ← −homelessness%, technocrats ← power-proxy Δ, religious →
52 mean reversion, all clamped as in `advanceTurn`) replayed over the ACTUAL
metric timeline instead of the player's simulated one, then read out as the
weighted approval each turn:
- *gfc2008* — `data/history.json` annual actuals (FRED/HUD/CDC), linearly
  interpolated to quarters (turn 4 = Q4 2008 = the 2008 annual value); turns
  0–72. Label: "Bush→Obama record".
- *realign2016* — the scripted ACTUAL/projection rows of `js/scenario_2016.js`
  (quarterly, carry-forward; turns 0–56), **blended 50/50 with the scripted
  polling** (`SCENARIO_2016.polling` — Gallup/generic-ballot of the party
  holding the White House that quarter: R 2017–20, D 2021–24, R 2025+).
  Rationale: the metric-only replay smooths over real scandals/rallies; raw
  polling alone would not extend into the 2026+ projection. Label:
  "Trump→Biden record".

**Race mechanics**: each turn `MODES.updateRace` logs `{turn, you, incumbent,
gap}` to `st.race.history`; a below→at-or-above cross records one overtake turn
(toast + report entry; re-crossings re-fire, holding does not). **Elections**:
presidentials replace the 50% bar with `appr ≥ incumbentAt(t)` — winning flips
`st.mode` to `'govern'` ("now you own the record"); losing costs legitimacy −3
and the race continues (no game-over; legitimacy collapse ≤15 remains the only
loss condition). Midterms are scored against `incumbentAt(t) − midtermPenalty`
(the stylized −5 congressional benchmark) and recorded on the midterm report as
`challengeBar`/`challengeWon`.

### Legacy repeal & devolution (WS-E)
Full removal of the 8 preloaded Acts-in-Force (`js/devolution.js`,
`window.DEVOLUTION.LEGACY_REPEALS`, keyed by the `ACT_TIMELINES` ids).
**No double-counting:** these Acts' effects are baked into the baseline, so the
registry describes only the *removal delta* — while an Act is in force it
contributes exactly nothing (a no-repeal run is bit-for-bit identical to the
pre-WS-E engine; test xxv-b).

Repeal (`ENGINE.repealLegacyAct`, one-way — no re-enact) does five things:
1. **Budget.** Each mapped line drops by `pct` of its *current* multiplier
   (`mult → mult × (1−pct)`; children scale in lockstep, mirroring
   `applyBudget`). The line's own fx coefficients then ripple the cut through
   demand/groups — the existing budget-cut mechanics, reused. A line the
   player already deleted yields zero savings (savings are computed from the
   actual line size at repeal time) and scales the removal deltas to the
   still-funded share (`scale = base-weighted min(1, mult)` across the lines).
2. **Removal deltas** ramp in over `LEGACY_UNWIND = 4` turns (mirrors the
   repeal-unwind path): `k = unwind/4` per turn. Channels: `demand`, `unemp`,
   `inflation`, `odPct`, `homelessPct`, `incarcPct`, `medIncomePct` (rides the
   `workersBonus` median-income channel), `det{}`, `groups{}`, plus fiscal
   (`outlayPct`, `revenue` — earmarked payroll/gas taxes end with the mandate,
   which is why Social Security's ~$558bn/yr headline savings come with
   ~$618bn/yr of ended payroll revenue) and political (`sentAdd`, `legitAdd`).
3. **Devolution mitigation.** States/cities pick up `share` of the removed
   function at `efficiency < 1`, funded *outside* the federal budget. Service
   metrics are mitigated exactly:

   `applied_delta = delta × (1 − share × efficiency) × scale × k`

   Fiscal/political channels and backlash are *not* mitigated (voters react to
   the repeal itself, and the federal books are federal).
4. **Backlash.** One-time group deltas spread over the 4-turn unwind via the
   standard `groupQueue` (mirrors `repealAct`).
5. **Disruption.** `{demand, sent, turns}` shock: each turn applies
   `value × left/total` then decrements, so it decays linearly to 0 after
   `turns` quarters.

Per-act parameters are conservative derivations from each Act's
`ACT_TIMELINES` evidence panel (documented inline in `devolution.js`); e.g.
Social Security: line −90%, mitigation `1 − 0.25×0.60 = 0.85` (pensions pool
risk nationally — states replace little), PC 40, backlash seniors −20.
Blocked edge: a live player-enacted Act with a v0.5 redundancy link covering
any mapped line (R ≥ `uncoveredBelow`) blocks the repeal until it is unwound.
UI: confirm-step repeal buttons on the Acts-in-Force panels, ⛅ devolved
badges on the affected budget lines, and a Structural Repeals section in the
Report (`st.legacyRepealed` ledger).

### Dark tactics (WS-N2)
Two optional "dark" systems — **misinformation campaigns** and **lobbying
quid-pro-quo** — usable by the player (Party tab) and by scripted agents via
clean engine exports. The engine has no RNG, so all draws are deterministic:
`detRand(str)` = FNV-1a hash of the string → xorshift mix → /2³², seeded by
`scenarioId` (+ turn / scandal index). A run that never touches dark tactics
is bit-for-bit identical to the pre-WS-N2 engine (test xxvi-a replays a
captured 30-turn baseline to exact `===` equality).

**Misinformation** (`ENGINE.runMisinfo(st, target)`, target = a voter group or
`'national'`). Cost: **8 PC + $10M** funds.
- Immediate effect: targeted group **+10** approval, or national blast **+6**
  to every bloc; both scaled by `0.9^count` (diminishing) × `1.5` inside
  campaign windows (same window rule as bloc courting). Plus **+2 sentiment
  for 2 turns** via the `stmtFx` decay queue.
- Exposure clock: each run adds **+1.0** (targeted) / **+0.75** (broad)
  exposure; each turn `exposure += 0.1 × totalCampaigns − 0.5` (floor 0) — so
  a light user (≤4 lifetime campaigns) cools off, a heavy one carries
  permanently rising heat. The UI shows heat qualitatively
  (low < 40%, medium < 75%, high ≥ 75% of the hidden threshold).
- Scandal: when exposure ≥ threshold — `threshold = 12 + floor(detRand × 9)`
  ∈ [12,20] per scenario (~12–20 campaigns if spammed) — the network is
  exposed: **legitimacy −(10..15)**, **every bloc −(4..8)** (both
  deterministic draws per scandal index), education **−1**, competitiveness
  **−0.5**, sentiment −4 for 2 turns, and **+⌊corruption/2⌋** extra
  legitimacy damage if the lobbying ledger is dirty. Exposure then drops by
  one threshold's worth.
- Misinformed-electorate tax: **education determinant −0.05 per campaign**,
  cumulative — which bleeds into potential growth via
  `gstar += 0.02 × (education − 60)`.

**Lobbying** (offers from turn 2; 0–2 fresh per turn,
`count = floor(detRand × 3)`, industry drawn without replacement from an
8-entry authored table — fossil, pharma, finance, tech, ag, defense, media,
health; offers expire after 3 turns and cannot duplicate a pending offer or
active obligation).
- Accept (`ENGINE.acceptLobby`): **+$15–30M funds + 10–15 PC now** (funds may
  stack above the war-chest cap — regen simply pauses while above it; PC is
  hard-capped because the PC cap floats with seats), a one-time bloc hit
  (e.g. workers −2), **corruption +0.3**, and an **obligation** for
  `turns = 3–5` quarters: per-turn inflation drift (+0.02..+0.05, added to the
  inflation target) and determinant drift (e.g. fossil: trade −0.3/turn; some
  deals carry small perks like defense → military +0.2/turn). Obligations tick
  once per `advanceTurn` inside `darkTacticsFx` (exactly `turns` applications)
  and log their fulfilment.
- Corruption ledger (0–10): past **5**, **legitimacy −0.2/turn** (via
  `legitAdd`) and **fincenter −0.05/turn** every turn; decays **0.1/turn only
  while no obligation is active**; feeds misinformation-scandal severity
  (above). Declining costs nothing and is recorded.
- Plumbing note: the `output` and `fincenter` determinant lines now consume
  `fx.det.*` (previously ignored — an additive `+ 0` in baseline), so both
  lobbying drift and legacy-repeal det deltas land on all 8 determinants.

**Balance intent:** campaigns are strictly stronger per dollar than honest
bloc courting *short-run* (that's the temptation), but exposure accrual makes
spam self-defeating (a 30-turn spam run ends ~1.5 legitimacy below the honest
baseline plus eroded education — test xxvi-c), and lobbying is a loan against
the future whose corruption drag outlasts the cash. UI: Party tab 🌀/🤝 cards
(target selector, cost readout, exposure heat meter, offer cards with
Accept/Decline, active-obligations list) and a Dark Tactics Ledger in the
Report tab; glossary `mech_darktactics`.

### v0.5.1 presentation & UX notes (user-feedback patch)
- **World chart, dual axes (user decision).** The game's determinants run hot
  (USA composite ≈ 77) vs the world dataset's cross-country normalization
  (USA 2008 S = 58.8), so a single shared scale hid a ~19 pt calibration gap.
  Per the user's choice, the chart now plots dataset nations on the left axis
  and sim/ACTUAL on a right axis (both 0–100) — the gap stays visible rather
  than being silently renormalized away.
- **Cycle visualization consolidated (user request).** Big Cycle determinant
  gauges moved from Dashboard → top of the Network & Compass tab, so all
  cycle views (gauges, world chart, compass, stage classifier) live on one tab
  with a single computation path; the Dashboard keeps economy + market panels.
- **Event modal tab-gating + badge fix (freeze bug).** The event popup
  auto-opens only on the Dashboard tab; elsewhere the pending-event badge
  pulses inside Next Quarter and the player responds within the 1-turn window.
  Root cause of the reported freeze: the badge's `stopPropagation()` ran
  unconditionally, so on side tabs the Next click never advanced the turn and
  the gated modal never opened. The badge now swallows the click only on the
  Dashboard (where the modal will open); elsewhere the click bubbles through.
- **Social Democracy label gate** stays at 140% entitlements (user decision;
  spec suggested 125%, gate trips at 140 — see test xvii comment).

## Source references

- **Okun's law** — Okun (1962); Ball, Leigh & Loungani, IMF WP/13/10 (2013).
- **Debt dynamics r−g** — Blanchard (2019) AEA Presidential Address; Dalio (2018) *Big Debt Crises*.
- **Tariff drag & Laffer saturation** — Penn Wharton Budget Model trade analyses (2019–2024); IMF WEO tariff boxes.
- **Budget baseline** — CBO *Long-Term Budget Outlook*; FY2008 category splits after CBO/OMB
  budget-of-the-US-government tables; historical receipts/outlays in `data/history.json`
  (FRED FGRECPT/FGEXPND, **Q4 SAAR, NIPA basis**).
- **Military reallocation multipliers** — spend-neutral reallocation logic
  ΔY = (m_new − m_def)·ΔG with ΔG = 0; multiplier gap ≈ 0.4 between R&D/health/cyber and
  defense procurement, after Ramey (2011) and Auerbach–Gorodnichenko recession-multiplier
  estimates — so net savings ≈ 0 (≤ −0.05% GDP admin saving) and demand rises slightly.
- **Rent control supply effects** — Diamond, McQuade & Qian (2019, SF rent control):
  large supply contraction behind the v0.3 rental-ban aftermath fix.
- **Housing First** — HUD & Finnish Housing First evaluations (strong, lagged reductions).
- **Drug policy caps** — treatment-capacity gating after the Portugal decriminalization
  literature and V0.15 design note: legalization's mortality benefit is bounded without
  treatment capacity.
- **Church taxation** — $70–80bn/yr gross anchor (Cragun/Yeung-style estimates of forgone
  religious exemptions), discounted ~30% for behavioral response → 0.35% of GDP.
- **Debt thresholds** — Reinhart & Rogoff (2010) directional motivation; magnitudes
  weakened per Herndon–Ash–Pollin (2013) and Cecchetti et al. (BIS 2011).
- **Big Cycle determinants & phase archetype** — Dalio (2021), chs. 1–5. All numeric
  thresholds/weights are designer calibration (see attribution note).
- **Midterm penalty** — the long-run empirical regularity that the president's party loses
  Congress seats midterm (≈ −5 pp vote-share adjustment, stylized).
- **Data** — FRED (GDPC1, GDP, UNRATE, GFDEGDQ188S, PAYEMS, MEHOINUSA672N, CPIAUCSL,
  FGRECPT, FGEXPND — pulled 2026-09-19 via the igo_open_data plugin); HUD AHAR PIT counts;
  CDC/NCHS NVSS overdose deaths; BJS correctional populations. See `data/history.json → _sources`.

## Known simplifications

- No monetary-policy agent (Fed reaction function implicit in `r` and inflation drift).
- No international sector; trade/fincenter determinants are scalar drifts.
- Housing rent-pressure baseline intentionally hotter than realized 2008–2017 PIT data (§4).
- Budget category baselines are FY2008-approximate and outlays scale with GDP share, not
  with beneficiary counts or prices.
- All elasticities are hand-set for pedagogy.

## Deferred scope (not yet modeled)

- Poverty metric (distinct from median income / homelessness).
- STI metric (drug-policy side channel).
- Housing-affordability index (price-to-income), distinct from rent pressure.
- Monte Carlo bands (P50–P90) around trajectories — model is currently deterministic.
- Yearly determinant z-scores against historical cross-country data.
- Shapley-style attribution of outcomes to individual acts.
- Sex-work policy, media policy and technocracy are only **partially** covered — the new
  Public Journalism Fund and Democracy Dollars + RCV Acts touch media/technocracy channels
  but dedicated levers remain future work.
