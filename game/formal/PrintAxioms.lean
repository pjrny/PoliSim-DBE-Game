import PoliSimDBE.Core
import PoliSimDBE.Refinement

-- Audit the theorem dependencies after compiling the formal core.
#print axioms PoliSimDBE.totalDeficit_eq_primaryDeficit_add_interest
#print axioms PoliSimDBE.nextDebt_eq_primary_plus_interest
#print axioms PoliSimDBE.nextDebt_ge_of_deficit_nonneg
#print axioms PoliSimDBE.nextDebt_le_of_deficit_nonpos
#print axioms PoliSimDBE.debtToGDP_nonneg
#print axioms PoliSimDBE.debtToGDP_pos
#print axioms PoliSimDBE.logistic_pos
#print axioms PoliSimDBE.logistic_lt_one
#print axioms PoliSimDBE.effectiveAnnualRate_bounds
#print axioms PoliSimDBE.debtGrowthDrag_bounds
#print axioms PoliSimDBE.categoryTotal_disjoint_append
#print axioms PoliSimDBE.subcategoryTotal_append
#print axioms PoliSimDBE.debtRatioAtClosingNominalGDP_def
#print axioms PoliSimDBE.debtRatioAfterStockFlow
#print axioms PoliSimDBE.flowForDays_additive
#print axioms PoliSimDBE.flowForDays_eq_elapsedYears
#print axioms PoliSimDBE.realizedDelta_bounds
#print axioms PoliSimDBE.realizedDelta_of_mem
#print axioms PoliSimDBE.firstCanonicalDecision_deterministic
#print axioms PoliSimDBE.canonicalFields_deterministic
