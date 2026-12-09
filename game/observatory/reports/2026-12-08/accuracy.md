# Accuracy Laboratory Report

Generated: 2026-12-09T04:52:55.984Z

## Meta

- Source: replay_historical_decisions.json
- Generated date: 2026-12-09T04:52:47.808Z
- Cadence: quarterly
- Normalization note: Per-metric per-era scores; never aggregated across incompatible units. comparable=false metrics are diagnostic-only and excluded from promotion judgment. Social metrics referenceClass=authored_bundled_reference (not independent ground truth).
- Related files:
  - accuracyJson: C:\Users\oscar\OneDrive\Documents\Kimi\Workspaces\PsyPoliEcoBusSim\repo\game\observatory\reports\2026-12-08\accuracy.json
  - counterfactualsJson: C:\Users\oscar\OneDrive\Documents\Kimi\Workspaces\PsyPoliEcoBusSim\repo\game\observatory\reports\2026-12-08\counterfactuals.json
  - counterfactualsTrajectoriesJson: C:\Users\oscar\OneDrive\Documents\Kimi\Workspaces\PsyPoliEcoBusSim\repo\game\observatory\reports\2026-12-08\counterfactuals_trajectories.json
  - accuracyMd: C:\Users\oscar\OneDrive\Documents\Kimi\Workspaces\PsyPoliEcoBusSim\repo\game\observatory\reports\2026-12-08\accuracy.md
  - promotionGateTestsJson: C:\Users\oscar\OneDrive\Documents\Kimi\Workspaces\PsyPoliEcoBusSim\repo\game\observatory\reports\2026-12-08\promotion_gate_tests.json

### Disclosures

Annual observations through 2024 were inspected during discovery; corrected GFC growth, early cyclical receipts, social equations and the replay-only overdose driver are calibration targets or fitted reduced-form components, so there is no pristine holdout through 2024 and internal determinism is not empirical accuracy.

## Isolation Audit

- Compared pre-decision quarters: 55
- First digest difference turn: 56
- Expected first difference turn: 56

## Harness Assertions

- Passed: true
- Failure count: 0

## Control — FRED Macro

### Era: 2008-2016

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| gdp_level | 9 | 149.2433 | 187.0088 | true | official_fred | $bn |
| gdp_nominal | 9 | 175.9993 | 229.6270 | true | official_fred | $bn |
| unemployment | 9 | 1.2893 | 1.5063 | true | official_fred | percentage_points |
| debt_gdp | 9 | 13.8958 | 14.8879 | true | official_fred | percentage_points |
| inflation | 9 | 0.7694 | 0.9297 | true | official_fred | percentage_points |
| med_income | 9 | 2924.1520 | 3548.5518 | true | official_fred | $ |
| revenue_bn | 9 | 119.1543 | 150.1441 | true | official_fred | $bn |
| outlays_bn | 9 | 200.0704 | 266.8894 | true | official_fred | $bn |

### Era: 2017-2024

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| gdp_level | 8 | 216.3616 | 273.4167 | true | official_fred | $bn |
| gdp_nominal | 8 | 1232.2042 | 1557.7595 | true | official_fred | $bn |
| unemployment | 8 | 1.7092 | 1.7378 | true | official_fred | percentage_points |
| debt_gdp | 8 | 20.7228 | 21.5279 | true | official_fred | percentage_points |
| inflation | 8 | 1.7195 | 2.6170 | true | official_fred | percentage_points |
| med_income | 8 | 3163.6052 | 3642.2369 | true | official_fred | $ |
| revenue_bn | 8 | 322.6841 | 431.3677 | true | official_fred | $bn |
| outlays_bn | 8 | 501.0596 | 557.0346 | true | official_fred | $bn |

## Control — Social (diagnostic only, authored bundled references)

### Era: 2008-2016

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| homelessness | 9 | 20.8515 | 23.5614 | false | authored_bundled_reference | k |
| overdoses | 9 | 1896.0559 | 2301.7283 | false | authored_bundled_reference | annual |
| incarcerated | 9 | 0.0147 | 0.0174 | false | authored_bundled_reference | millions |
| med_income | 9 | 2924.1520 | 3548.5518 | false | authored_bundled_reference | $ |

### Era: 2017-2024

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| homelessness | 8 | 46.3454 | 79.5117 | false | authored_bundled_reference | k |
| overdoses | 8 | 5865.2964 | 6629.1854 | false | authored_bundled_reference | annual |
| incarcerated | 8 | 0.1106 | 0.1476 | false | authored_bundled_reference | millions |
| med_income | 8 | 3163.6052 | 3642.2369 | false | authored_bundled_reference | $ |

## Control — Determinants (diagnostic only)

### Era: 2008-2016

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| education | 0 | N/A | N/A | false | authored_scenario | index |
| innovation | 0 | N/A | N/A | false | authored_scenario | index |
| competitiveness | 0 | N/A | N/A | false | authored_scenario | index |
| military | 0 | N/A | N/A | false | authored_scenario | index |
| trade | 0 | N/A | N/A | false | authored_scenario | index |
| output | 0 | N/A | N/A | false | authored_scenario | index |
| fincenter | 0 | N/A | N/A | false | authored_scenario | index |
| reserve_fx | 0 | N/A | N/A | false | authored_scenario | index |

### Era: 2017-2024

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| education | 8 | 3.8750 | 4.9117 | false | authored_scenario | index |
| innovation | 8 | 4.1505 | 4.2195 | false | authored_scenario | index |
| competitiveness | 8 | 12.6747 | 12.7777 | false | authored_scenario | index |
| military | 8 | 3.8750 | 3.9528 | false | authored_scenario | index |
| trade | 8 | 1.3750 | 1.9685 | false | authored_scenario | index |
| output | 8 | 24.8890 | 25.1058 | false | authored_scenario | index |
| fincenter | 8 | 3.9551 | 4.0418 | false | authored_scenario | index |
| reserve_fx | 8 | 16.5200 | 16.6442 | false | authored_scenario | index |

## Bounded — FRED Macro

### Era: 2008-2016

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| gdp_level | 9 | 149.2433 | 187.0088 | true | official_fred | $bn |
| gdp_nominal | 9 | 175.9993 | 229.6270 | true | official_fred | $bn |
| unemployment | 9 | 1.2893 | 1.5063 | true | official_fred | percentage_points |
| debt_gdp | 9 | 13.8958 | 14.8879 | true | official_fred | percentage_points |
| inflation | 9 | 0.7694 | 0.9297 | true | official_fred | percentage_points |
| med_income | 9 | 2924.1520 | 3548.5518 | true | official_fred | $ |
| revenue_bn | 9 | 119.1543 | 150.1441 | true | official_fred | $bn |
| outlays_bn | 9 | 200.0704 | 266.8894 | true | official_fred | $bn |

### Era: 2017-2024

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| gdp_level | 8 | 210.7139 | 264.8632 | true | official_fred | $bn |
| gdp_nominal | 8 | 1220.7944 | 1538.9821 | true | official_fred | $bn |
| unemployment | 8 | 1.6980 | 1.7258 | true | official_fred | percentage_points |
| debt_gdp | 8 | 20.5898 | 21.4014 | true | official_fred | percentage_points |
| inflation | 8 | 1.7155 | 2.6135 | true | official_fred | percentage_points |
| med_income | 8 | 3148.4091 | 3628.2628 | true | official_fred | $ |
| revenue_bn | 8 | 318.6550 | 425.8446 | true | official_fred | $bn |
| outlays_bn | 8 | 470.6381 | 521.0397 | true | official_fred | $bn |

## Bounded — Social (diagnostic only, authored bundled references)

### Era: 2008-2016

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| homelessness | 9 | 20.8515 | 23.5614 | false | authored_bundled_reference | k |
| overdoses | 9 | 1896.0559 | 2301.7283 | false | authored_bundled_reference | annual |
| incarcerated | 9 | 0.0147 | 0.0174 | false | authored_bundled_reference | millions |
| med_income | 9 | 2924.1520 | 3548.5518 | false | authored_bundled_reference | $ |

### Era: 2017-2024

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| homelessness | 8 | 46.4076 | 79.6093 | false | authored_bundled_reference | k |
| overdoses | 8 | 5865.2964 | 6629.1854 | false | authored_bundled_reference | annual |
| incarcerated | 8 | 0.1106 | 0.1476 | false | authored_bundled_reference | millions |
| med_income | 8 | 3148.4091 | 3628.2628 | false | authored_bundled_reference | $ |

## Bounded — Determinants (diagnostic only)

### Era: 2008-2016

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| education | 0 | N/A | N/A | false | authored_scenario | index |
| innovation | 0 | N/A | N/A | false | authored_scenario | index |
| competitiveness | 0 | N/A | N/A | false | authored_scenario | index |
| military | 0 | N/A | N/A | false | authored_scenario | index |
| trade | 0 | N/A | N/A | false | authored_scenario | index |
| output | 0 | N/A | N/A | false | authored_scenario | index |
| fincenter | 0 | N/A | N/A | false | authored_scenario | index |
| reserve_fx | 0 | N/A | N/A | false | authored_scenario | index |

### Era: 2017-2024

| Metric | N | MAE | RMSE | Comparable | Reference Class | Unit |
|--------|---|-----|------|------------|-----------------|------|
| education | 8 | 3.8750 | 4.9117 | false | authored_scenario | index |
| innovation | 8 | 4.1505 | 4.2195 | false | authored_scenario | index |
| competitiveness | 8 | 12.6747 | 12.7777 | false | authored_scenario | index |
| military | 8 | 3.8750 | 3.9528 | false | authored_scenario | index |
| trade | 8 | 1.3750 | 1.9685 | false | authored_scenario | index |
| output | 8 | 24.8893 | 25.1062 | false | authored_scenario | index |
| fincenter | 8 | 3.9551 | 4.0418 | false | authored_scenario | index |
| reserve_fx | 8 | 16.5200 | 16.6442 | false | authored_scenario | index |

## Counterfactuals

- Window: Counterfactual window: gfc2008 quarterly from turn 1 through 12 (decision applied at turn 6). Pre-decision quarters up to turn 5 are used for digest isolation.
- Branches: 33
- Driver note: No replay-only epidemic/exogenous drivers attached. Firewall from replay-only drivers is explicit.

### Branch Summary

| Branch | Policy | Decision Turn | From | To | Isolated | Deterministic Hash |
|--------|--------|---------------|------|----|----------|--------------------|
| infra_step_0.25 | infra | 6 | 0 | 0.25 | true | c56123c9caa1fe49... |
| military_increase | military | 6 | hold | increase | true | 47151c029debd0d6... |
| military_cut25 | military | 6 | hold | cut25 | true | 01180a789c98d2d1... |
| military_cut50 | military | 6 | hold | cut50 | true | 222337e27bbf51a1... |
| drug_decriminalized | drug | 6 | prohibited | decriminalized | true | 280f7c4125709154... |
| drug_legal | drug | 6 | prohibited | legal | true | 6dc4a9e53b311a20... |
| church_property | church | 6 | exempt | property | true | 3f15d2d47ed0405d... |
| church_charity | church | 6 | exempt | charity | true | ad9d822c4a266bbf... |
| housing_zoning | housing | 6 | statusquo | zoning | true | a6500c856ee2e3df... |
| housing_housingfirst | housing | 6 | statusquo | housingfirst | true | 55d66c555c79390e... |
| housing_rentban | housing | 6 | statusquo | rentban | true | 9991ba3942d58a9c... |
| immigration_restrictive | immigration | 6 | statusquo | restrictive | true | c386a409036bf6b4... |
| immigration_reformed | immigration | 6 | statusquo | reformed | true | ed249d07dc62a58b... |
| immigration_open | immigration | 6 | statusquo | open | true | dc63ef1535d171fa... |
| welfare_expanded | welfare | 6 | statusquo | expanded | true | be9765ba46ba73b4... |
| welfare_cash | welfare | 6 | statusquo | cash | true | 7cad287e0a73ecca... |
| welfare_ubi | welfare | 6 | statusquo | ubi | true | dbcc99e8d4803099... |
| education_vocational | education | 6 | statusquo | vocational | true | 8883d168fd729b30... |
| education_yearround | education | 6 | statusquo | yearround | true | ff5bbf1cef5d0f96... |
| education_full | education | 6 | statusquo | full | true | 0a93c6f0420e91a4... |
| healthcare_public | healthcare | 6 | statusquo | public | true | 5e87897e1015860d... |
| healthcare_universal | healthcare | 6 | statusquo | universal | true | 53ce0cdc41de0bd0... |
| law_community | law | 6 | statusquo | community | true | 03ae2e520bbd5a73... |
| law_reform | law | 6 | statusquo | reform | true | 1c16df5d6118de06... |
| law_tough | law | 6 | statusquo | tough | true | 2e7e9d707c71af56... |
| green_energy_enact | green_energy | 6 | off | enact | true | 2fdbebdecd3049b9... |
| universal_prek_enact | universal_prek | 6 | off | enact | true | 0f02a36b0db5a35b... |
| mental_health_enact | mental_health | 6 | off | enact | true | bed0ce1b9fb97c82... |
| broadband_enact | broadband | 6 | off | enact | true | ad3177327746b889... |
| ubi_dividend | ubi | 6 | off | dividend | true | 6eb35220c02147ee... |
| lvt_enact | lvt | 6 | off | enact | true | aeb24dac13f162c3... |
| media_enact | media | 6 | off | enact | true | 74b32d66148aacb4... |
| democracy_enact | democracy | 6 | off | enact | true | 425f60c0f69087bf... |

### Isolation Audit Detail

| Branch | Pre-digest match | Control digest (prefix) | Treatment digest (prefix) | First diff turn |
|--------|------------------|------------------------|---------------------------|-----------------|
| infra_step_0.25 | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| military_increase | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| military_cut25 | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| military_cut50 | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| drug_decriminalized | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| drug_legal | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| church_property | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| church_charity | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| housing_zoning | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| housing_housingfirst | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| housing_rentban | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| immigration_restrictive | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| immigration_reformed | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| immigration_open | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| welfare_expanded | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| welfare_cash | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| welfare_ubi | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| education_vocational | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| education_yearround | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| education_full | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| healthcare_public | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| healthcare_universal | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| law_community | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| law_reform | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| law_tough | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| green_energy_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| universal_prek_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| mental_health_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| broadband_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| ubi_dividend | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| lvt_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| media_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |
| democracy_enact | true | 6f4e96f2bd3964f1... | 6f4e96f2bd3964f1... | 6 |

---
This report is generated by the accuracy-laboratory backend. It does not claim historical validation; through-2024 observations are inspected calibration references, not pristine holdouts.