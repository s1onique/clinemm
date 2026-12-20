# ACT-CLINEMM-VE-BRQ-04-B — B01–B12 witness matrix (delivered scope)

Structural kernel tests: `apps/vscode/elm/task-work-ledger/tests/Brq04bRelativeCriterionTest.elm`
(SYNTHETIC, actual compiled `Transition.apply`). Suite: 27 incumbent + 10 BRQ-04-B = 37/37 pass.

| ID | Discriminator | Status | Evidence |
| --- | --- | --- | --- |
| B01 | Legacy absolute eligible receipt produces identical kernel transition | DELIVERED | Brq04b test "B01 ..." + 27 incumbent TaskWorkLedgerTest |
| B02 | Legacy host/semantic/other assurance + source/cancel/replay/terminal unchanged | DELIVERED (incumbent suite) | TaskWorkLedgerTest 27/27; criterionGuard is a no-op for AbsoluteCriterion |
| B03 | Relative criterion + eligible PASS / BASELINE_PRESERVED separately represented (positive conditional kernel test only) | DELIVERED | Brq04b "B03 PASS", "B03 BASELINE_PRESERVED" |
| B04 | Cross-kind refusal both directions; assurance independence conserved | DELIVERED | Brq04b "B04 relative cannot satisfy absolute", "B04 absolute cannot satisfy relative" |
| B05 | Ineligible result / missing / mismatched binding refuse structurally | DELIVERED (regression, indeterminate, missing binding, requestRevision mismatch, condition mismatch) | Brq04b B05 tests |
| B06 | Legacy v3 decode unchanged; no inferred relative credit; round-trip idempotent | PARTIAL | additive absolute default in Codec; no dedicated v3 fixture round-trip witness |
| B07 | New relative-shaped state/receipt round-trip through real Elm Codec + TS validation/bridge | PARTIAL | Elm encode/decode implemented; TS bridge/contracts NOT modified; no round-trip witness yet |
| B08 | Unknown schema/invalid payload fails closed; older-reader behavior characterized | PARTIAL | decodeOptionalCriterion + strict-nullable + validateReceipt fail closed; older-reader behavior not separately characterized |
| B09 | Incumbent persisted-state/recovery + ambiguity/reconciliation controls green | DELIVERED (incumbent) | DependencySettlementRecovery01Test still passes; no new recovery authority |
| B10 | Production ingress disabled; no receipt/settlement from pure decision or cached evidence | DELIVERED (Elm ingress) | `Codec.decodeAdmittedCriterion` refuses relative criterion on initialize/breakdown; no host route activates it |
| B11 | Absolute audit/completion meaning preserved; relative Verified not absolute success | PARTIAL | receipt carries criterion/result so consumers can distinguish; audit/projection consumers not re-audited |
| B12 | Compiled artifact + formal/decision/conservation gates green | PARTIAL | Elm build source-qualified (artifact sha 916e3718…); BRQ-04-A correspondence 81/81; Dafny re-run + canonical VTK gate registration NOT done |

## Finite-matrix note (B03–B05)

The kernel guard domain exercised: criterion (absolute, baseline_relative) ×
receipt kind (absolute, relative) × result (pass, baseline_preserved, regression,
indeterminate) × binding (fresh, missing, stale-revision, wrong-condition) under the
incumbent `RequireHostVerification` + `VerifiedByHostObservation` assurance/source.
This is a finite structural exclusion — not a universal theorem. Adjacent positive
(B03 PASS) and independent refusal discriminators (B04/B05) show guard necessity.
