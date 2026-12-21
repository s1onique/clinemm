# ACT-CLINEMM-HAA-04-02-C2 — compact formal coverage

Model: `tools/formal-verification/verification/haa0402c2.composed-omission-conservation.dfy`
(include `haa0402c1.composed-structured-projection.dfy` → `haa0401.shape-invariant-tool-result-projection.dfy`).
Dafny 4.11.0. `dafny verify --verify-included-files …` = 176 verified, 0 errors
(122 baseline + 54 new). Default `dafny verify …` = 54 verified, 0 errors.
No assume/axiom/verify-false/expect/extern. Harness `haa0402c2.late-harness.dfy`;
correspondence `haa0402c2.late-cross-check.ts`; negatives `haa0402c2.mutants.ts`.

| Obligation | Theorems / symbols | Production symbol | Receipt / correspondence | Scope & limits |
| --- | --- | --- | --- | --- |
| P01/P02 (parent) | `Project`, `IsValidTruncated`, `BoundOutcome`, `Theorem_Project_Bound`, `Marker`, `MarkerLengthFloor` (included) | `projectEligibleAllText` (incumbent) | parent + C1 suites re-run (HAA0401 12, HAA0401C1 5) | conserved by include; unchanged |
| S1–S8 / C1-F1–F4 | `ProjectStructured`, `ApplySlots`, `SlotText`, `AggRecord`/`AggStep`, `DecideStructuredAdmission`, `Theorem_C1_F1_Bound`, `Theorem_S4_StructuredOmission`, `Theorem_S5_RevisionValidity`, `Theorem_C1_F3_ComposedRevision`, `Theorem_C1_F4_ComposedAdmission` (included) | `projectEligibleStructuredOperations`, `collectStructuredMutableCandidates` | C1 suite 7/7, HAA0402 9, cross-check PS/QS; mutants `iii`,`iv` re-exercise | conserved; C2 composes via `AggStep(ps,qs)` |
| C2-F1 origin & truthful composed omission | `Theorem_C2_F1_OriginPartition`, `Theorem_C2_F1_ComposedOmission`, `Lemma_LateSlotValueNonEmpty`, `Lemma_ComposedSlotNonEmpty`, `Lemma_LateSlotValueTruthful`, `IsValidLateTruncated`, `ComposedTruthfulSlot` | `projectOriginStructuredSlotForByteBudget`, `collectStructuredMutableCandidates.lateShape` | cross-check rows feasible_300 / successive_500 / emoji_* / digit*; `assertTruthfulProjection`-style origin partition; mutant `ii` (4,1 errors) | UTF-16 retained+omitted=origin; marker separate; nonempty preserved |
| C2-F2 budget & infeasible target | `Theorem_C2_F2_ByteBound`, `Theorem_C2_F2_MarkerFloor`, `Theorem_C2_F2_TinyTargetNoFit`, `Theorem_C2_F2_FeasibleShape`, `Lemma_LateSlotValueNonEnlarge`, `Utf8Bytes` | `projectOriginStructuredSlotForByteBudget` (`fits`: markerLen/totalChars `<= maxChars`, `utf8<=maxBytes`), `truncateToTotalTextBudget` | cross-check tiny_100/30/10, floor_63/62, under_6000000; dispatch rows | char cap non-enlarge; byte bound at declared `Utf8Bytes` interface; no token bound |
| C2-F3 revision & composition | `Theorem_C2_F3_ComposedRevision`, `Lemma_LateRecordIsAggRecord`, `Lemma_LateComposedIsAggStep`, `Lemma_LateInfeasibleRetains`, `Lemma_LateNoOpKeepsRevision` | `LateRecord` revision drop iff changed; setter `delete record.sourceRevision` | cross-check REVISION rows retained_T62 keeps / shaped_T300 drops; mutant `iii` (1 error) | no stale revision; failed soft attempt preserves |
| C2-F4 final admission & canonical identity | `Theorem_C2_F4_ComposedAdmission`, `Theorem_C2_F4_RefusalAuthority`, `Lemma_LateComposedIsAggStep` | `DecideStructuredAdmission`, installed `beforeModel`, `AgentRuntime` | cross-check dispatch rows (5 admitted → dispatch 1 completed; cap_refusal → 0 aborted); mutant `iv` (1 error) | pure model fragment; runtime bound by executed witness, not a whole-runtime theorem |

## Negative discriminators (mutants, disposable copies)
`i-infeasible-empty` (4 err) · `ii-marker-counted-as-origin` (4 err) ·
`ii-off-by-one-omitted` (1 err) · `iii-changed-keeps-revision` (1 err) ·
`iv-refused-admitted` (1 err). Pristine model green before and after.

## Explicit limits (not claimed)
- Not provider tokens; char cap is UTF-16, byte target is a declared `Utf8Bytes` interface.
- Whole-runtime concerns (mutable TS, JSON/formatter overhead, aggregate `targetBytes`
  across multiple candidates, request-token ceiling, `AgentRuntime` loop) are bound by
  executed correspondence/dispatch witnesses, not theorems.
- Finite adversarial grid != universal JS equivalence.
- No claim of project-wide formal completeness.
