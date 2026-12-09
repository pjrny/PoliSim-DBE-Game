# PoliSim-DBE — Nightly digest 2026-12-08

150 runs · 5 personas × 3 scenarios × 10 seeds (s0…s9) · deterministic · heuristic drivers on mechanical preview channels · Δ = vs no-op baseline; “act” columns = vs scripted ACTUAL (dual-track only)

## gfc2008 — Global Financial Crisis

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.06 | +146.8 | −6,476 | +6 | 44.7 (−15.8) | Late Decline | 49 | 0/0/0 |
| Statesman | +1.55 | +34.6 | −3,807 | −161 | 53.1 (−7.4) | Early Decline | 47 | 0/0/0 |
| Nationalist | +1.69 | +95.2 | −3,685 | −85 | 53.1 (−7.4) | Early Decline | 49 | 11.9/1/0.1 |
| Machine | +1.79 | +150.2 | −6,251 | −76 | 53.6 (−6.9) | Early Decline | 48 | 11/1/0.1 |
| Machiavelli | −0.01 | +44.4 | +6,365 | +86 | 47.8 (−12.6) | Early Decline | 43 | 17/2/9.5 |

## realign2016 — The Realignment

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.7 | +74.3 (act +145.5) | −5,012 (act +1,830) | +1 | 44.1 (−0.2) | Late Decline | 45 | 0/0/0 |
| Statesman | +2.05 | +28.7 (act +99.9) | +4,903 (act +11,744) | −90 | 48.7 (+4.4) | Early Decline | 46 | 0/0/0 |
| Nationalist | +1.93 | +86.2 (act +157.5) | +5,496 (act +12,338) | −18 | 49.8 (+5.5) | Early Decline | 38 | 19/3/0 |
| Machine | +2.2 | +146.3 (act +217.5) | +2,546 (act +9,388) | −52 | 49.3 (+5) | Early Decline | 38 | 18.8/3/0 |
| Machiavelli | +0.26 | +67.2 (act +138.5) | +17,492 (act +24,334) | +164 | 44.9 (+0.6) | Late Decline | 30 | 19.2/3/9.2 |

## dbe2030 — Dimensions Beyond Energy

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.63 | +88.8 | −10,678 | +169 | 42.6 (+1.7) | Late Decline | 59 | 0/0/0 |
| Statesman | +1.91 | +29.8 | −7,951 | −128 | 45.5 (+4.6) | Late Decline | 58 | 0/0/0 |
| Nationalist | +1.38 | +103.7 | −6,281 | +55 | 46.7 (+5.7) | Early Decline | 52 | 22/3/0 |
| Machine | +2.09 | +109.7 | −10,566 | −30 | 48.5 (+7.6) | Early Decline | 60 | 16.8/1.4/0 |
| Machiavelli | −0.03 | +48.7 | +10,028 | +137 | 41.5 (+0.6) | Late Decline | 46 | 22/3/9.6 |

## Top findings

**S movers (mean ΔS, users vs non-users):** Public Journalism Fund Act (Act) +7.64 (n=14) · Rural Broadband Act (Act) +4.27 (n=100) · Freedom Dividend Act (Act) +3.57 (n=120) · Housing Act (Act) +3.57 (n=120) · Healthcare Act (Act) +3.57 (n=120)

**Welfare movers (−½(Δod%+Δhomeless%)):** Freedom Dividend Act (Act) +27.6% (n=120) · Housing Act (Act) +27.6% (n=120) · Healthcare Act (Act) +27.6% (n=120) · Mental Health Expansion Act (Act) +27.6% (n=120) · Education Act (Act) +21.6% (n=110)

**Convergence:**
- gfc2008: robust = Welfare Act, Immigration Act, Law Enforcement Act, Tax Reform Act; solo signatures = Democracy Dollars + RCV Act (only humanitarian), Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)
- realign2016: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Tariff Act (only nationalist), Public Journalism Fund Act (only machine)
- dbe2030: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)

## Calibration flags (151)

Tally: RULE B × 1 · RULE C × 150.

- **RULE C** `gfc2008/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +200.5 pts over 60 turns (64.2% → 264.7%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/statesman/s0` — RULE C (debt spiral): debt/GDP rose +82.4 pts over 60 turns (64.2% → 146.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +145.4 pts over 60 turns (64.2% → 209.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machine/s0` — RULE C (debt spiral): debt/GDP rose +200 pts over 60 turns (64.2% → 264.2%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +83.1 pts over 60 turns (64.2% → 147.3%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +146.1 pts over 60 turns (104.6% → 250.7%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/statesman/s0` — RULE C (debt spiral): debt/GDP rose +97.7 pts over 60 turns (104.6% → 202.3%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +161.3 pts over 60 turns (104.6% → 265.9%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE B** `realign2016/nationalist/s2` — RULE B (single-Act |ΔS| > 8): Freedom Dividend Act → dividend at turn 15 moved S by −8 over turns 15–23 with no other Act in the window (S 52.7 → 44.7). Evidence-check candidate.
- **RULE C** `realign2016/machine/s0` — RULE C (debt spiral): debt/GDP rose +219.8 pts over 60 turns (104.6% → 324.4%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +148.8 pts over 60 turns (104.6% → 253.4%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +189.9 pts over 60 turns (129.1% → 319%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/statesman/s0` — RULE C (debt spiral): debt/GDP rose +130.2 pts over 60 turns (129.1% → 259.3%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +200.3 pts over 60 turns (129.1% → 329.4%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machine/s0` — RULE C (debt spiral): debt/GDP rose +206.2 pts over 60 turns (129.1% → 335.3%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +149.7 pts over 60 turns (129.1% → 278.8%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- …plus 135 seed-level RULE C entries with identical per-persona numbers (see calibration-ledger.jsonl).

_Rules V2: A untouched-metric divergence vs ACTUAL · B single-Act |ΔS|>8 · C debt/GDP +40pts spiral · D overdose cap breach · E cadence equivalence · F fiscal identities · G statutory elections (538/270, 435/100) · H save/import determinism + era continuity · I Court provenance/votes/dedup + AI rival fairness · J finite long-run, no 3% unemployment floor, no 250% debt clamp. Full report: report.html · data of record: traces.json_
