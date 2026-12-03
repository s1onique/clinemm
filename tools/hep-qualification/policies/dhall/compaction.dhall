-- ACT-CLINEMM-HEP-FOUNDATION-01 — Dhall policy, workload A (scalar decision).
--
-- The adapter materialises the fixture input as ./input.dhall next to this
-- file, so the policy reads it through a relative import.
--
-- Output encoding (Dhall adapter boundary): a single Text literal holding
-- one of "COMPACT", "DEFER", "USE_DEFAULT".
--
-- Semantics (identical to the CEL and CUE policies):
--   - no measurement available            -> USE_DEFAULT
--   - measurement available, no pressure   -> USE_DEFAULT
--   - pressure high, no experiment         -> COMPACT
--   - pressure high, experiment, boundary   -> COMPACT
--   - pressure high, experiment, mid-work  -> DEFER
let input = ./input.dhall

in  if input.measurementAvailable then
      (if input.pressureHigh then
         (if input.experimentActive then
            (if input.atWorkBoundary then "COMPACT" else "DEFER")
          else "COMPACT")
       else "USE_DEFAULT")
    else "USE_DEFAULT"
