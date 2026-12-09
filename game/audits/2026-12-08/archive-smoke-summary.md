# PoliSim-DBE — Nightly digest 2026-12-08

15 runs · 5 personas × 3 scenarios × 1 seeds (s0…s0) · deterministic · heuristic drivers on mechanical preview channels · Δ = vs no-op baseline; “act” columns = vs scripted ACTUAL (dual-track only)

## gfc2008 — Global Financial Crisis

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.04 | +151 | −6,494 | +6 | 44.8 (−15.7) | Late Decline | 49 | 0/0/0 |
| Statesman | +1.54 | +32.8 | −3,786 | −163 | 53.6 (−6.8) | Early Decline | 48 | 0/0/0 |
| Nationalist | +1.61 | +95.8 | −3,678 | −75 | 53 (−7.5) | Early Decline | 49 | 12/1/0.1 |
| Machine | +1.79 | +150.4 | −6,306 | −76 | 53.6 (−6.9) | Early Decline | 48 | 11/1/0.1 |
| Machiavelli | −0.07 | +33.5 | +6,694 | +87 | 49.8 (−10.7) | Early Decline | 43 | 17/2/9.5 |

## realign2016 — The Realignment

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.7 | +74.4 (act +145.6) | −4,958 (act +1,884) | +1 | 44.1 (−0.2) | Late Decline | 46 | 0/0/0 |
| Statesman | +2.06 | +26 (act +97.3) | +5,199 (act +12,041) | −93 | 48.7 (+4.4) | Early Decline | 46 | 0/0/0 |
| Nationalist | +2.02 | +89.6 (act +160.9) | +5,458 (act +12,300) | −7 | 49.9 (+5.7) | Early Decline | 38 | 19/3/0 |
| Machine | +2.21 | +148.1 (act +219.4) | +2,531 (act +9,373) | −52 | 48.8 (+4.6) | Early Decline | 35 | 18/3/0 |
| Machiavelli | +0.26 | +77.1 (act +148.4) | +16,757 (act +23,599) | +161 | 45.7 (+1.4) | Late Decline | 31 | 20/3/9.2 |

## dbe2030 — Dimensions Beyond Energy

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.63 | +91 | −10,675 | +169 | 42.7 (+1.8) | Late Decline | 60 | 0/0/0 |
| Statesman | +1.86 | +31.4 | −8,064 | −129 | 45.5 (+4.6) | Late Decline | 58 | 0/0/0 |
| Nationalist | +1.4 | +101.5 | −6,270 | +65 | 45.9 (+5) | Late Decline | 52 | 22/3/0 |
| Machine | +2.05 | +107.4 | −10,618 | −29 | 47.6 (+6.7) | Early Decline | 59 | 14/1/0 |
| Machiavelli | −0.01 | +50.9 | +10,607 | +134 | 42.2 (+1.3) | Late Decline | 47 | 22/3/9.6 |

## Top findings

**S movers (mean ΔS, users vs non-users):** Rural Broadband Act (Act) +3.44 (n=10) · Democracy Dollars + RCV Act (Act) +3.19 (n=7) · Defense budget ↑ +2.81 (n=7) · Transportation budget ↑ +2.45 (n=4) · Tariff Act (Act) +2.36 (n=3)

**Welfare movers (−½(Δod%+Δhomeless%)):** Freedom Dividend Act (Act) +27.2% (n=12) · Housing Act (Act) +27.2% (n=12) · Healthcare Act (Act) +27.2% (n=12) · Mental Health Expansion Act (Act) +27.2% (n=12) · Education Act (Act) +21.2% (n=11)

**Convergence:**
- gfc2008: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Democracy Dollars + RCV Act (only humanitarian), Tariff Act (only nationalist)
- realign2016: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Tariff Act (only nationalist)
- dbe2030: robust = Welfare Act, Immigration Act, Law Enforcement Act; solo signatures = Land Value Tax Act (only humanitarian), Public Journalism Fund Act (only humanitarian), Tariff Act (only nationalist)

## Calibration flags (15)

Tally: RULE C × 15.

- **RULE C** `gfc2008/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +200.5 pts over 60 turns (64.2% → 264.7%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/statesman/s0` — RULE C (debt spiral): debt/GDP rose +82.4 pts over 60 turns (64.2% → 146.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +145.4 pts over 60 turns (64.2% → 209.6%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machine/s0` — RULE C (debt spiral): debt/GDP rose +200 pts over 60 turns (64.2% → 264.2%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +83.1 pts over 60 turns (64.2% → 147.3%; threshold +40). The no-op baseline ALSO spirals (+49.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +146.1 pts over 60 turns (104.6% → 250.7%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/statesman/s0` — RULE C (debt spiral): debt/GDP rose +97.7 pts over 60 turns (104.6% → 202.3%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +161.3 pts over 60 turns (104.6% → 265.9%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/machine/s0` — RULE C (debt spiral): debt/GDP rose +219.8 pts over 60 turns (104.6% → 324.4%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +148.8 pts over 60 turns (104.6% → 253.4%; threshold +40). The no-op baseline ALSO spirals (+71.7 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +189.9 pts over 60 turns (129.1% → 319%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/statesman/s0` — RULE C (debt spiral): debt/GDP rose +130.2 pts over 60 turns (129.1% → 259.3%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +200.3 pts over 60 turns (129.1% → 329.4%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machine/s0` — RULE C (debt spiral): debt/GDP rose +206.2 pts over 60 turns (129.1% → 335.3%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +149.7 pts over 60 turns (129.1% → 278.8%; threshold +40). The no-op baseline ALSO spirals (+98.8 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.

_Rules V2: A untouched-metric divergence vs ACTUAL · B single-Act |ΔS|>8 · C debt/GDP +40pts spiral · D overdose cap breach · E cadence equivalence · F fiscal identities · G statutory elections (538/270, 435/100) · H save/import determinism + era continuity · I Court provenance/votes/dedup + AI rival fairness · J finite long-run, no 3% unemployment floor, no 250% debt clamp. Full report: report.html · data of record: traces.json_
