# Cadence and small-perturbation diagnostics — 2026-12-17

Exploratory within-engine associations at identical actual calendar endpoints. Any horizon extension to a shared endpoint is disclosed in configuration.horizons. Quarterly/monthly/weekly paths are not independent evidence, causal regression, or historical validation. Small perturbations are diagnostic candidates only; no coefficient was updated or promoted.

- Executed paths: **26** (including exact repeats and perturbation arms).
- Repeat pairs: **9**; failures: **0**.
- Maximum debt-ratio identity residual: **1.4211e-14**.

| Treatment | Realized delta | Endpoint real-GDP delta | Endpoint debt/GDP delta | Interpretation |
|---|---:|---:|---:|---|
| infra-substep-request | 0 | 0 | 0 | No realized treatment; effect is not identified. |
| infra-small-rounded-request | 0.25 | 8.92721260813778 | 0.17796027032645156 | Exploratory within-engine local association, not a causal regression or calibrated coefficient. |
| okun-small-perturbation | 0.001 | 0.03388324677143828 | 0.001058158252959629 | Exploratory within-engine local association, not a causal regression or calibrated coefficient. |
| gfc-first-shock-small-perturbation | 0.01 | 0.4010017453801993 | -0.0025194397345558173 | Exploratory within-engine local association, not a causal regression or calibrated coefficient. |

No production mechanics changed; empirical promotion remains **not_promoted**.
