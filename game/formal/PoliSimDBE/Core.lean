import Mathlib

/-!
# PoliSim-DBE formal core

Scope: exact real-number accounting identities and elementary bounds. This file
does not formalize JavaScript floating-point arithmetic, prove empirical
elasticities, identify causal effects, or establish forecast accuracy.
-/

namespace PoliSimDBE

/-- Primary deficit: non-interest outlays minus revenue. -/
def primaryDeficit (outlays interest revenue : ℝ) : ℝ :=
  (outlays - interest) - revenue

/-- Total deficit: all outlays, including interest, minus revenue. -/
def totalDeficit (outlays revenue : ℝ) : ℝ :=
  outlays - revenue

/-- Nominal debt-stock update over a period of length `dt` years. -/
def nextDebt (debt deficit dt : ℝ) : ℝ :=
  debt + deficit * dt

/-- Debt/GDP expressed in percentage points when both inputs use one currency unit. -/
noncomputable def debtToGDP (debt nominalGDP : ℝ) : ℝ :=
  100 * debt / nominalGDP

/-- Logistic response used by the candidate bounded-rate specification. -/
noncomputable def logistic (x : ℝ) : ℝ :=
  1 / (1 + Real.exp (-x))

/-- Debt-responsive annual effective interest rate, in percent. -/
noncomputable def effectiveAnnualRate (debt : ℝ) : ℝ :=
  1.5 + 1.0 + 3.5 * logistic (0.08 * (debt - 90))

/-- Debt-responsive annual growth drag, in percentage points. -/
noncomputable def debtGrowthDrag (debt : ℝ) : ℝ :=
  1.5 * logistic (0.06 * (debt - 100))

/-- The total deficit equals the primary deficit plus interest. -/
theorem totalDeficit_eq_primaryDeficit_add_interest
    (outlays interest revenue : ℝ) :
    totalDeficit outlays revenue =
      primaryDeficit outlays interest revenue + interest := by
  unfold totalDeficit primaryDeficit
  ring

/-- The debt update can be written using primary deficit and interest explicitly. -/
theorem nextDebt_eq_primary_plus_interest
    (debt outlays interest revenue dt : ℝ) :
    nextDebt debt (totalDeficit outlays revenue) dt =
      debt + (primaryDeficit outlays interest revenue + interest) * dt := by
  rw [← totalDeficit_eq_primaryDeficit_add_interest]
  rfl

/-- A nonnegative deficit over a nonnegative period cannot reduce nominal debt. -/
theorem nextDebt_ge_of_deficit_nonneg
    (debt deficit dt : ℝ) (hdeficit : 0 ≤ deficit) (hdt : 0 ≤ dt) :
    debt ≤ nextDebt debt deficit dt := by
  unfold nextDebt
  have hproduct : 0 ≤ deficit * dt := mul_nonneg hdeficit hdt
  linarith

/-- A nonpositive deficit over a nonnegative period cannot increase nominal debt. -/
theorem nextDebt_le_of_deficit_nonpos
    (debt deficit dt : ℝ) (hdeficit : deficit ≤ 0) (hdt : 0 ≤ dt) :
    nextDebt debt deficit dt ≤ debt := by
  unfold nextDebt
  have hproduct : deficit * dt ≤ 0 := mul_nonpos_of_nonpos_of_nonneg hdeficit hdt
  linarith

/-- Nonnegative debt and strictly positive nominal GDP imply nonnegative debt/GDP. -/
theorem debtToGDP_nonneg
    (debt nominalGDP : ℝ) (hdebt : 0 ≤ debt) (hgdp : 0 < nominalGDP) :
    0 ≤ debtToGDP debt nominalGDP := by
  unfold debtToGDP
  exact div_nonneg (mul_nonneg (by norm_num) hdebt) (le_of_lt hgdp)

/-- Debt/GDP is strictly positive when debt and nominal GDP are strictly positive. -/
theorem debtToGDP_pos
    (debt nominalGDP : ℝ) (hdebt : 0 < debt) (hgdp : 0 < nominalGDP) :
    0 < debtToGDP debt nominalGDP := by
  unfold debtToGDP
  exact div_pos (mul_pos (by norm_num) hdebt) hgdp

/-- The logistic response is strictly positive. -/
theorem logistic_pos (x : ℝ) : 0 < logistic x := by
  unfold logistic
  exact div_pos (by norm_num) (by positivity)

/-- The logistic response is strictly below one. -/
theorem logistic_lt_one (x : ℝ) : logistic x < 1 := by
  unfold logistic
  have hexp : 0 < Real.exp (-x) := Real.exp_pos (-x)
  have hden : 0 < 1 + Real.exp (-x) := by positivity
  apply (div_lt_one hden).2
  linarith

/-- The modeled effective annual rate is bounded strictly between 2.5% and 6%. -/
theorem effectiveAnnualRate_bounds (debt : ℝ) :
    2.5 < effectiveAnnualRate debt ∧ effectiveAnnualRate debt < 6 := by
  have hlo := logistic_pos (0.08 * (debt - 90))
  have hhi := logistic_lt_one (0.08 * (debt - 90))
  unfold effectiveAnnualRate
  constructor <;> norm_num <;> nlinarith

/-- The modeled debt growth drag is bounded strictly between 0 and 1.5 points. -/
theorem debtGrowthDrag_bounds (debt : ℝ) :
    0 < debtGrowthDrag debt ∧ debtGrowthDrag debt < 1.5 := by
  have hlo := logistic_pos (0.06 * (debt - 100))
  have hhi := logistic_lt_one (0.06 * (debt - 100))
  unfold debtGrowthDrag
  constructor <;> nlinarith

end PoliSimDBE
