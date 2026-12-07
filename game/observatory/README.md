# PoliSim Evidence Observatory

A quality-gated evidence catalog and historical-accuracy laboratory for PoliSim-DBE.
Zero-build static deck (HTML/CSS/JS) — open `index.html` over file:// or any static host.
It consumes the validated simulation read-only: collection, replay, scoring, and
counterfactuals never edit production game files.

## Where the catalog list items live

The deck renders from a **compiled payload**: `data/observatory_data.js`
(generated file — do not hand-edit; it is rebuilt nightly).

The human-editable **source records** are the JSON files in `data/`:

| File | Contents |
|---|---|
| `data/foundations.json` | Curated foundational works — the originals that define mechanisms |
| `data/discovery_scholar.json` | Pending scholarly discovery metadata (screened, not yet reviewed) |
| `data/discovered_online.json` | Online discovery results (all `pending_review`) |
| `data/official_datasets.json` | Official registries and statistics |
| `data/foundation_registry_snapshot.json` | Registry snapshot feed |
| `data/repositories.json` | Research-code snapshots |
| `data/research_program.json` | Rotation program, gap ledger, targeting state |
| `data/taxonomy.json` | Evidence-class / pillar classification |
| `data/quality_gates.json` | Promotion gates and tier definitions |
| `data/historical_decision_coverage.json` | 60 reviewed historical decisions used by the accuracy lab and decision register |
| `data/discovery_state.json` | Collector run state |
| `data/rejected_matches.json` | First-hit mismatches kept in the audit trail |

Rebuild the payload from the research-observatory project root:

```
python3 scripts/build_deck_data.py --date <YYYY-MM-DD>
```

## Review discipline

Discovery metadata is not methodological approval. Coefficient extraction from
abstracts is prohibited. Research may propose changes, but only reproducible
multi-era benchmarks may promote them. Native-unit per-era/per-metric MAE/RMSE
only — never an aggregate accuracy percentage.

## Channel note

Files over the MCP push ceiling (`data/observatory_data.js`,
`data/foundations.json`, `data/discovery_scholar.json`, the PNG icons) ship in the
hash-verified release zip for manual `git add/commit/push`.
