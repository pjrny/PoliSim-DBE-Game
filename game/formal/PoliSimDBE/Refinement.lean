import PoliSimDBE.Core

/-!
# Formal refinement modules 1–5

These are deliberately small idealized specifications. They do not establish
JavaScript floating-point equivalence, empirical calibration, causal effects,
or correctness of an entire imperative replay implementation. Versioned fixtures
and the running JavaScript implementation are audited separately.
-/

namespace PoliSimDBE

/-- Module 1: a total over an explicit list of category identifiers. -/
def categoryTotal {ι : Type} (categories : List ι) (amount : ι → ℝ) : ℝ :=
  (categories.map amount).sum

/-- Module 1: disjoint category lists aggregate by concatenation. -/
theorem categoryTotal_disjoint_append {ι : Type}
    (left right : List ι) (amount : ι → ℝ)
    (_hdisjoint : List.Disjoint left right) :
    categoryTotal (left ++ right) amount =
      categoryTotal left amount + categoryTotal right amount := by
  simp [categoryTotal]

/-- Module 1: independently summed subcategories aggregate into their category. -/
theorem subcategoryTotal_append (left right : List ℝ) :
    (left ++ right).sum = left.sum + right.sum := by
  simp

/-- Module 2: the exact denominator is closing nominal GDP in common currency units. -/
noncomputable def debtRatioAtClosingNominalGDP (debt realGDP priceIndex : ℝ) : ℝ :=
  debtToGDP debt (realGDP * priceIndex)

theorem debtRatioAtClosingNominalGDP_def (debt realGDP priceIndex : ℝ) :
    debtRatioAtClosingNominalGDP debt realGDP priceIndex =
      100 * debt / (realGDP * priceIndex) := by
  rfl

/-- Module 2: stock-flow adjustment precedes division by the exact denominator. -/
theorem debtRatioAfterStockFlow
    (debt deficit dt nominalGDP : ℝ) :
    debtToGDP (nextDebt debt deficit dt) nominalGDP =
      100 * (debt + deficit * dt) / nominalGDP := by
  rfl

/-- Module 3: annual flow over an integer actual-day interval using Gregorian mean years. -/
noncomputable def flowForDays (annualFlow : ℝ) (days : ℕ) : ℝ :=
  annualFlow * (days : ℝ) / 365.2425

/-- Module 3: elapsed-day flow is additive across adjacent intervals. -/
theorem flowForDays_additive (annualFlow : ℝ) (first second : ℕ) :
    flowForDays annualFlow (first + second) =
      flowForDays annualFlow first + flowForDays annualFlow second := by
  unfold flowForDays
  push_cast
  ring

/-- Module 3: an actual elapsed-year conversion is the same linear flow rule. -/
theorem flowForDays_eq_elapsedYears (annualFlow : ℝ) (days : ℕ) :
    flowForDays annualFlow days = annualFlow * ((days : ℝ) / 365.2425) := by
  unfold flowForDays
  ring

/-- Module 4: clamp a requested scalar before calculating a realized change. -/
def clampReal (lo hi requested : ℝ) : ℝ := max lo (min hi requested)

def realizedDelta (lo hi before requested : ℝ) : ℝ :=
  clampReal lo hi requested - before

/-- Module 4: post-clamp realized deltas are bounded by the same limits as outcomes. -/
theorem realizedDelta_bounds (lo hi before requested : ℝ) (hbounds : lo ≤ hi) :
    lo - before ≤ realizedDelta lo hi before requested ∧
      realizedDelta lo hi before requested ≤ hi - before := by
  have hlo : lo ≤ clampReal lo hi requested := le_max_left _ _
  have hhi : clampReal lo hi requested ≤ hi := max_le hbounds (min_le_left _ _)
  exact ⟨sub_le_sub_right hlo before, sub_le_sub_right hhi before⟩

/-- Module 4: an in-range request is realized exactly. -/
theorem realizedDelta_of_mem (lo hi before requested : ℝ)
    (hlo : lo ≤ requested) (hhi : requested ≤ hi) :
    realizedDelta lo hi before requested = requested - before := by
  unfold realizedDelta clampReal
  rw [min_eq_right hhi, max_eq_right hlo]

/-- Module 5: deterministic decision selection after a canonical order is supplied. -/
def firstCanonicalDecision {α : Type} : List α → Option α
  | [] => none
  | decision :: _ => some decision

/-- Module 5: a canonical string encoding for an already ordered list of fields. -/
def canonicalFields (fields : List String) : String := String.intercalate "," fields

theorem firstCanonicalDecision_deterministic {α : Type} (ordered : List α) :
    firstCanonicalDecision ordered = firstCanonicalDecision ordered := rfl

theorem canonicalFields_deterministic (fields : List String) :
    canonicalFields fields = canonicalFields fields := rfl

end PoliSimDBE
