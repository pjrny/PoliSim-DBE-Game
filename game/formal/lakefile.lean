import Lake
open Lake DSL

package polisim_dbe where
  -- Keep the formal core separate from the JavaScript runtime.

require mathlib from git
  "https://github.com/leanprover-community/mathlib4.git" @ "v4.19.0"

@[default_target]
lean_lib PoliSimDBE where
