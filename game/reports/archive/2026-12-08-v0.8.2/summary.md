# PoliSim-DBE — Nightly digest 2026-12-08

150 runs · 5 personas × 3 scenarios × 10 seeds (s0…s9) · deterministic · heuristic drivers on mechanical preview channels · Δ = vs no-op baseline; “act” columns = vs scripted ACTUAL (dual-track only)

## gfc2008 — Global Financial Crisis

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.06 | +146.7 | −6,476 | +6 | 45.3 (−15.2) | Late Decline | 52 | 0/0/0 |
| Statesman | +1.55 | +34.6 | −3,807 | −161 | 53.3 (−7.2) | Early Decline | 48 | 0/0/0 |
| Nationalist | +1.69 | +95.2 | −3,685 | −85 | 53.4 (−7.1) | Early Decline | 50 | 11.9/1/0.1 |
| Machine | +1.79 | +150.2 | −6,251 | −76 | 53.8 (−6.6) | Early Decline | 49 | 11/1/0.1 |
| Machiavelli | −0.01 | +44.4 | +6,365 | +86 | 47.8 (−12.6) | Early Decline | 43 | 17/2/9.5 |

## realign2016 — The Realignment

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.85 | +117.9 (act +189.1) | +2,582 (act +9,424) | +1 | 46.8 (+2.6) | Early Decline | 49 | 0/0/0 |
| Statesman | +2.05 | +28.9 (act +100.1) | +4,925 (act +11,767) | −90 | 48.9 (+4.6) | Early Decline | 47 | 0/0/0 |
| Nationalist | +1.94 | +86.5 (act +157.7) | +5,543 (act +12,384) | −18 | 50.2 (+5.9) | Early Decline | 39 | 19/3/0 |
| Machine | +2.2 | +146.3 (act +217.5) | +2,546 (act +9,388) | −52 | 49.6 (+5.3) | Early Decline | 39 | 18.8/3/0 |
| Machiavelli | +0.26 | +67.2 (act +138.5) | +17,492 (act +24,334) | +164 | 44.9 (+0.6) | Late Decline | 30 | 19.2/3/9.2 |

## dbe2030 — Dimensions Beyond Energy

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.63 | +88 | −10,674 | +169 | 43.5 (+2.6) | Late Decline | 62 | 0/0/0 |
| Statesman | +1.92 | +30 | −7,991 | −128 | 45.8 (+4.8) | Late Decline | 59 | 0/0/0 |
| Nationalist | +1.38 | +104 | −6,408 | +55 | 47.1 (+6.2) | Early Decline | 54 | 22/3/0 |
| Machine | +2.09 | +109.7 | −10,566 | −30 | 48.9 (+7.9) | Early Decline | 61 | 16.8/1.4/0 |
| Machiavelli | −0.03 | +48.7 | +10,028 | +137 | 41.5 (+0.6) | Late Decline | 46 | 22/3/9.6 |

## Top findings

**S movers (mean ΔS, users vs non-users):** Public Journalism Fund Act (Act) +7.54 (n=14) · Rural Broadband Act (Act) +5.62 (n=110) · Freedom Dividend Act (Act) +4.14 (n=120) · Housing Act (Act) +4.14 (n=120) · Healthcare Act (Act) +4.14 (n=120)

**Welfare movers (−½(Δod%+Δhomeless%)):** Freedom Dividend Act (Act) +27.2% (n=120) · Housing Act (Act) +27.2% (n=120) · Healthcare Act (Act) +27.2% (n=120) · Education Act (Act) +27.2% (n=120) · Mental Health Expansion Act (Act) +27.2% (n=120)

**Convergence:**
- gfc2008: robust = Welfare Act, Immigration Act, Law Enforcement Act, Tax Reform Act; solo signatures = Democracy Dollars + RCV Act (only humanitarian), Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)
- realign2016: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)
- dbe2030: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)

## Calibration flags (151)

Tally: RULE B × 1 · RULE C × 150.

- **RULE C** `gfc2008/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +200.4 pts over 60 turns (64.2% → 264.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/statesman/s0` — RULE C (debt spiral): debt/GDP rose +82.4 pts over 60 turns (64.2% → 146.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +145.4 pts over 60 turns (64.2% → 209.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machine/s0` — RULE C (debt spiral): debt/GDP rose +200 pts over 60 turns (64.2% → 264.2%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +83.1 pts over 60 turns (64.2% → 147.3%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +192.2 pts over 60 turns (104.6% → 296.8%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/statesman/s0` — RULE C (debt spiral): debt/GDP rose +97.7 pts over 60 turns (104.6% → 202.3%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +161.3 pts over 60 turns (104.6% → 265.9%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE B** `realign2016/nationalist/s2` — RULE B (single-Act |ΔS| > 8): Freedom Dividend Act → dividend at turn 15 moved S by −8 over turns 15–23 with no other Act in the window (S 52.7 → 44.7). Evidence-check candidate.
- **RULE C** `realign2016/machine/s0` — RULE C (debt spiral): debt/GDP rose +219.8 pts over 60 turns (104.6% → 324.4%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +148.8 pts over 60 turns (104.6% → 253.4%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +187.7 pts over 60 turns (129.1% → 316.8%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/statesman/s0` — RULE C (debt spiral): debt/GDP rose +131.1 pts over 60 turns (129.1% → 260.2%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +200.3 pts over 60 turns (129.1% → 329.4%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machine/s0` — RULE C (debt spiral): debt/GDP rose +206.2 pts over 60 turns (129.1% → 335.3%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +149.7 pts over 60 turns (129.1% → 278.8%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- …plus 135 seed-level RULE C entries with identical per-persona numbers (see calibration-ledger.jsonl).

_Rules V2: A untouched-metric divergence vs ACTUAL · B single-Act |ΔS|>8 · C debt/GDP +40pts spiral · D overdose cap breach · E cadence equivalence · F fiscal identities · G statutory elections (538/270, 435/100) · H save/import determinism + era continuity · I Court provenance/votes/dedup + AI rival fairness · J finite long-run, no 3% unemployment floor, no 250% debt clamp. Full report: report.html · data of record: traces.json_
