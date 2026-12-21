# ACT-CLINEMM-HAA-04-03 — compact formal coverage

Model: `tools/formal-verification/verification/haa0403.context-economics-attribution.dfy`
Harness: `haa0403.harness.dfy` · Cross-check: `haa0403.cross-check.ts` · Mutants: `haa0403.mutants.ts`.
Dafny 4.11.0. `dafny verify haa0403.context-economics-attribution.dfy` = **49 verified, 0 errors**
(`haa0403-dafny-verify-model.txt`). `dafny audit …` = **0 findings** (`haa0403-dafny-audit.txt`).
No assume/axiom/verify-false/expect/extern (NO-BYPASS scan in the cross-check: 0 failures).
Prior HAA-04-02-C2 include set conserved: `dafny verify --verify-included-files
haa0402c2.composed-omission-conservation.dfy` = **176 verified, 0 errors**
(`haa0403-dafny-verify-c2-conservation.txt`); predecessor sources/evidence untouched.

| Obligation | Theorems / symbols | Production symbol | Receipt / correspondence | Scope & limits |
| --- | --- | --- | --- | --- |
| E1 Identity & membership | `ReceiptSet`, `Theorem_E1_DuplicateReceiptIdempotent`, `Theorem_E1_DistinctAttemptsNotConflated`, `ConflictDuplicate`, `Theorem_E1_ConflictNotMergeable`, `SumTokens`, `Theorem_E1_IdenticalReplayAddsNothing` | `reconcileObservations` (identity.ts), receipt dedup in `aggregateSessionCacheAccounting` / `cache-economics-export` | cross-check E5 rows `identical_duplicate`/`conflict_duplicate`/`equal_usage_distinct_receipt`; mutants `a`,`b` | dedup by receipt identity only; equal usage never conflates distinct attempts; conflict never silently merged |
| E2 Projection conservation | `SignedDelta`, `SumEdges`, `Theorem_E2_Telescoping`, `Theorem_E2_GrowthNotClipped`, `Theorem_E2_MissingEdgeUnknown`, `Theorem_E2_IncompatibleNoEdge`, `RefusedContribution`/`Theorem_E2_RefusalZero` | `computeStageConservation` (context-economics-attribution.ts, new) | cross-check E2/E2E rows (shrink, growth, zero, absent, incompatible); mutants `e` (clip growth, double edge) | signed telescoping same unit/scope; growth negative & unclipped; missing/incompatible → no exact net; hard refusal contributes zero; not provider tokens |
| E3 Surface / series classification | `Surface`, `SeriesClass`, `ClassifySeries`, `Theorem_E3_RetryRequiresEqualSurface`, `Theorem_E3_NewRequestNotRetry`, `Theorem_E3_SameIdChangedSurfaceConflicts`, `Theorem_E3_UnknownNeverAssertsRetry` | `classifyRequestSeries` (context-economics-attribution.ts, new) | cross-check E3 rows (10-row total grid); mutant `d` | retry needs same logical id AND equal surface; new request+equal surface is fresh; same id+changed surface = conflict; unknown comparator = unknown; no hash collision-freedom claimed |
| E4 Usage conservation | `Semantics`, `MaybeNat`, `Fits`/`MaxSafe`, `DeriveTotal`, `Contradictory`, `DeriveUncached`, `RatioDerivable`, Theorems `E4_NoAbsentToZero_Excludes`, `E4_ExactTotal_RequiresComponents`, `E4_Ratio_RequiresPositiveTotal`, `E4_Contradictory_Refused`, `E4_Inclusive_Conservation`, `E4_OverflowRefused`, `E4_KnownZeroNotUnknown` | `deriveTokenAccounting` / `validateTokenCount` (token-accounting.ts, repaired this ACT) | cross-check E4 13-row grid vs real `deriveTokenAccounting`; mutants `c` (missing→zero, overlapping) | inclusive vs exclusive disjoint arithmetic; absent/invalid never zero; safe-sum & safe-integer overflow refused; known zero ≠ unknown; raw admitted values preserved |
| E5 Rollup & nonvacuity | `DistinctReceipts`, `RollupOutcome`, `Rollup`, `ValidRatio`, Theorems `E5_ExactRequiresComplete`, `E5_PartialNotExact`, `E5_DuplicateNotDoubleCounted`, `E5_RatioNeedsDenominator`, `E5_Nonvacuity`, `E5_EqualUsageDistinctReceiptsNotConflated` | `computeAttemptPopulation` + `reconcileObservations` (population/identity) | cross-check E5 6-row grid vs real `reconcileObservations`+`computeAttemptPopulation`; mutant `f` | exact iff distinct receipts AND complete; partial/conflict never exact; duplicate receipt not double-counted; ratio needs nonzero known denominator; positive/incomplete/conflict witnesses |

## Executable model ↔ production correspondence
`haa0403.cross-check.ts` translates the harness with verification ENABLED and runs it under bun;
it compares the Dafny oracle row-for-row against the REAL production functions:
E4 → `deriveTokenAccounting`; E2/E2E → `computeStageConservation`; E3 → `classifyRequestSeries`;
E5 → `reconcileObservations` + `computeAttemptPopulation`. Result: **40/40 rows OK, 0 failures**
(`haa0403-cross-check.txt`, `haa0403-cross-check-receipt.json`; model/harness SHA-256 recorded).
Evidence class: SYNTHETIC_REAL (non-network; no provider call). One degenerate case
(single-stage observation) is compared on edges-only because the pure model has no edge.

## Negative discriminators (mutants, disposable copies)
Pristine model green before AND after. 8/8 rejected (`haa0403-mutants-receipt.json`):
`a-dedup-by-usage-value` (1 err) · `b-repeated-receipt-counted-twice` (2) ·
`c-missing-component-zero` (3) · `c-overlapping-counted-twice` (1) ·
`d-retry-by-logical-id-only` (2) · `e-clip-growth` (1) ·
`e-duplicate-stage-attribution` (1) · `f-exact-despite-partial` (3).

## Explicit limits (not claimed)
- Token COUNTS / UTF-16 slot units are exact integers; the model is NOT provider token accounting.
- The pure model is an executable abstraction; whole-runtime concerns (mutable TS, sticky
  builder state, provider adapter usage correspondence) are bound by the executed cross-check,
  not a theorem.
- Finite adversarial grid ≠ universal JS equivalence.
- No hash collision-freedom or provider cache-hit causality is asserted.
- `TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED`, `LIVE_QUALIFICATION=NOT_EXECUTED`.
