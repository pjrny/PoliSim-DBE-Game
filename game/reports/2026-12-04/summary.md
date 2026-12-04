# PoliSim-DBE — Nightly digest 2026-12-04

150 runs · 5 personas × 3 scenarios × 10 seeds (s0…s9) · deterministic · heuristic drivers on mechanical preview channels · Δ = vs no-op baseline; “act” columns = vs scripted ACTUAL (dual-track only)

## gfc2008 — Global Financial Crisis

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.33 | +154.7 | −32,696 | −104 | 47.2 (−11.4) | Early Decline | 52 | 0/0/0 |
| Statesman | +1.52 | +79.1 | −23,910 | −207 | 50.2 (−8.4) | Early Decline | 50 | 0/0/0 |
| Nationalist | +1.67 | +122.6 | −14,700 | −49 | 52.8 (−5.8) | Early Decline | 51 | 11.3/1/0.1 |
| Machine | +1.83 | +157.4 | −28,123 | −62 | 54 (−4.6) | Early Decline | 51 | 11.1/1/0.1 |
| Machiavelli | −0.07 | +47.9 | +130,562 | +1,789 | 48.9 (−9.7) | Early Decline | 43 | 17/2/9.5 |

## realign2016 — The Realignment

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.96 | +132.9 (act +203.7) | −43,059 (act −12,194) | −444 | 46.4 (+5.7) | Early Decline | 51 | 0/0/0 |
| Statesman | +2.33 | +69.1 (act +140) | −32,894 (act −2,030) | −501 | 49.1 (+8.4) | Early Decline | 49 | 0/0/0 |
| Nationalist | +2.15 | +117.3 (act +188.2) | −23,223 (act +7,642) | −313 | 48.9 (+8.2) | Early Decline | 38 | 18/3/0 |
| Machine | +2.49 | +151.7 (act +222.5) | −40,959 (act −10,094) | −242 | 49.6 (+8.9) | Early Decline | 43 | 19/3/0 |
| Machiavelli | +0.5 | +69.2 (act +140.1) | +177,554 (act +208,418) | +1,569 | 44.3 (+3.6) | Late Decline | 29 | 18.9/3/9.2 |

## dbe2030 — Dimensions Beyond Energy

| Persona | Δgrowth | Δdebt/GDP | Δoverdoses | Δhomeless | final S (ΔS) | stage | legit | camp/scand/corr |
|---|---|---|---|---|---|---|---|---|
| Humanitarian | +1.88 | +116.8 | −60,011 | −988 | 43.2 (+3) | Late Decline | 63 | 0/0/0 |
| Statesman | +2.24 | +64.1 | −48,128 | −1,047 | 46 (+5.8) | Early Decline | 61 | 0/0/0 |
| Nationalist | +1.59 | +129 | −43,180 | −746 | 46.6 (+6.3) | Early Decline | 55 | 21.4/3/0 |
| Machine | +2.4 | +129.5 | −56,572 | −701 | 48.7 (+8.4) | Early Decline | 62 | 20.3/2.2/0 |
| Machiavelli | +0.28 | +64.9 | +149,466 | +1,800 | 41.5 (+1.2) | Late Decline | 46 | 22/3/9.6 |

## Top findings

**S movers (mean ΔS, users vs non-users):** Public Journalism Fund Act (Act) +7.33 (n=21) · Democracy Dollars + RCV Act (Act) +4.78 (n=67) · Healthcare Act (Act) +3.97 (n=122) · Freedom Dividend Act (Act) +3.68 (n=120) · Housing Act (Act) +3.68 (n=120)

**Welfare movers (−½(Δod%+Δhomeless%)):** Freedom Dividend Act (Act) +221.4% (n=120) · Housing Act (Act) +221.4% (n=120) · Education Act (Act) +221.4% (n=120) · Healthcare Act (Act) +220.7% (n=122) · Democracy Dollars + RCV Act (Act) +92% (n=67)

**Convergence:**
- gfc2008: robust = Welfare Act, Law Enforcement Act, Immigration Act; solo signatures = Democracy Dollars + RCV Act (only humanitarian), Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)
- realign2016: robust = Welfare Act, Healthcare Act, Immigration Act, Law Enforcement Act; solo signatures = Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)
- dbe2030: robust = Welfare Act, Healthcare Act, Immigration Act, Law Enforcement Act; solo signatures = Land Value Tax Act (only humanitarian), Tariff Act (only nationalist)

## Calibration flags (153)

Tally: RULE B × 3 · RULE C × 150.

- **RULE C** `gfc2008/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +194.7 pts over 60 turns (64.2% → 258.9%; threshold +40). The no-op baseline ALSO spirals (+40.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/statesman/s0` — RULE C (debt spiral): debt/GDP rose +122.6 pts over 60 turns (64.2% → 186.8%; threshold +40). The no-op baseline ALSO spirals (+40.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +162.4 pts over 60 turns (64.2% → 226.6%; threshold +40). The no-op baseline ALSO spirals (+40.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machine/s0` — RULE C (debt spiral): debt/GDP rose +202.8 pts over 60 turns (64.2% → 267%; threshold +40). The no-op baseline ALSO spirals (+40.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `gfc2008/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +90 pts over 60 turns (64.2% → 154.2%; threshold +40). The no-op baseline ALSO spirals (+40.6 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +206.4 pts over 60 turns (104.6% → 311%; threshold +40). The no-op baseline ALSO spirals (+71.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/statesman/s0` — RULE C (debt spiral): debt/GDP rose +141.7 pts over 60 turns (104.6% → 246.3%; threshold +40). The no-op baseline ALSO spirals (+71.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +190.3 pts over 60 turns (104.6% → 294.9%; threshold +40). The no-op baseline ALSO spirals (+71.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE B** `realign2016/nationalist/s4` — RULE B (single-Act |ΔS| > 8): Freedom Dividend Act → dividend at turn 15 moved S by −8 over turns 15–23 with no other Act in the window (S 52.4 → 44.4). Evidence-check candidate.
- **RULE B** `realign2016/nationalist/s5` — RULE B (single-Act |ΔS| > 8): Freedom Dividend Act → dividend at turn 15 moved S by −8.1 over turns 15–23 with no other Act in the window (S 52.5 → 44.4). Evidence-check candidate.
- **RULE B** `realign2016/nationalist/s9` — RULE B (single-Act |ΔS| > 8): Freedom Dividend Act → dividend at turn 15 moved S by −8.1 over turns 15–23 with no other Act in the window (S 52.5 → 44.4). Evidence-check candidate.
- **RULE C** `realign2016/machine/s0` — RULE C (debt spiral): debt/GDP rose +222.6 pts over 60 turns (104.6% → 327.2%; threshold +40). The no-op baseline ALSO spirals (+71.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `realign2016/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +149.2 pts over 60 turns (104.6% → 253.8%; threshold +40). The no-op baseline ALSO spirals (+71.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/humanitarian/s0` — RULE C (debt spiral): debt/GDP rose +202 pts over 60 turns (129.1% → 331.1%; threshold +40). The no-op baseline ALSO spirals (+84.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/statesman/s0` — RULE C (debt spiral): debt/GDP rose +147.6 pts over 60 turns (129.1% → 276.7%; threshold +40). The no-op baseline ALSO spirals (+84.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/nationalist/s0` — RULE C (debt spiral): debt/GDP rose +204.1 pts over 60 turns (129.1% → 333.2%; threshold +40). The no-op baseline ALSO spirals (+84.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machine/s0` — RULE C (debt spiral): debt/GDP rose +214.4 pts over 60 turns (129.1% → 343.5%; threshold +40). The no-op baseline ALSO spirals (+84.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- **RULE C** `dbe2030/machiavelli/s0` — RULE C (debt spiral): debt/GDP rose +150.1 pts over 60 turns (129.1% → 279.2%; threshold +40). The no-op baseline ALSO spirals (+84.3 pts over 60 turns) ⇒ engine/scenario-level spiral, not a persona artifact.
- …plus 135 seed-level RULE C entries with identical per-persona numbers (see calibration-ledger.jsonl).

_Rules V2: A untouched-metric divergence vs ACTUAL · B single-Act |ΔS|>8 · C debt/GDP +40pts spiral · D overdose cap breach · E cadence equivalence · F fiscal identities · G statutory elections (538/270, 435/100) · H save/import determinism + era continuity · I Court provenance/votes/dedup + AI rival fairness · J finite long-run, no 3% unemployment floor, no 250% debt clamp. Full report: report.html · data of record: traces.json_
