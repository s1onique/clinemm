# ACT-CLINEMM-HAA-04-02-C1 — formal coverage map

Scope of this map: the bounded eligible structured tool-result projection
(`ToolOperationResult`-shaped text-record array, per-occurrence UTF-16 CHARACTER
cap) and its composition with the late aggregate byte-target stage. It is not a
project-wide formal-completeness claim.

Identities

| Artifact | Path | sha256 |
| --- | --- | --- |
| Model (composed) | `tools/formal-verification/verification/haa0402c1.composed-structured-projection.dfy` | `48535f09155aa944768ec45b5bfbf8b4cc2856b23afa749548cb82d75fe98dbf` |
| Harness (translated oracle) | `tools/formal-verification/verification/haa0402c1.structured-harness.dfy` | `42abbb7d6247307cc29b6fb7e1d0eab491b65e3162e4058876089f3043df7146` |
| Executable cross-check | `tools/formal-verification/verification/haa0402c1.structured-cross-check.ts` | `f291c56ff8d0dc04b46e1a8dde904c6c8ba9326503649eb71559ed88e2e20ecd` |
| Parent kernel model | `tools/formal-verification/verification/haa0401.shape-invariant-tool-result-projection.dfy` | `20f6d6e92a09ae23e643c5e2f8e8390d0df7a0ae6798523e9f19f1e37f2df481` |
| Production projection | `sdk/packages/core/src/session/services/message-builder.ts` | `567f7b0fde52a7637eb19c9b2f1c3cf9094287697473179c7b46cc02891046fc` |
| Composed witness suite | `sdk/packages/core/src/session/services/message-builder-composed-projection.haa0402c1.test.ts` | `7469f8a16406c521e1d57b1cf4d096be33e99a002ec7dc30447ef031c87dc6d4` |
| HAA-03-04 carrier fixture | `sdk/packages/core/src/session/services/read-result-source-revision-carrier.haa0304.test.ts` | `eb2748d171d8c25fdaae9351201b14160e90effb9e85dd31c213cc65ec0749a3` |

Model scope statement (explicit). The composed model models the CHARACTER cap
only in UTF-16 code units (`Nat` lengths in the `SRecord` string slots). The
independent aggregate text BYTE target (`maxTotalTextBytes`) and the final
request-token ceiling are separate authorities: the byte-target candidate
selection is the `AggStep` relation (mutable slots only, protected identity
untouched, revision dropped only on change) and the actual byte measurement is
witnessed executably, never claimed as proved in TypeScript. Runtime canonical
mutation-freedom, provider formatting and refusal settlement are witnessed by
the executable cross-check, not mechanically proved.

## Mandatory obligations

| ID | Theorem(s) / model element | Production symbol(s) | Executed receipt | Correspondence scope |
| --- | --- | --- | --- | --- |
| P01/P02 | Parent `haa0401` kernel F1–F6 + C1 admission composition (`Admission`, `DecideAdmission`, `Theorem_C1_F1_AdmissionBound`, `Theorem_C1_F2_RefusalConservation`, `Theorem_C1_F3_NonVacuity`, `Theorem_C1_F4_CanonicalIdentity`) | `projectEligibleAllText`, `truncateToolResultContent`, `recordRefusedEligibleResult`, installed `beforeModel` refusal consumption | `haa0402c1-parent-dafny-verify.txt` (52 verified, 0 errors); `haa0402c1-dafny-verify-included.txt` (122 verified, 0 errors); production: `message-builder-shape-invariant.haa0401.test.ts` (12), `message-builder-refusal-authority.haa0401c1.test.ts` (5), `haa0402c1-targeted-tests.txt` | Parent kernel re-verified on this subject unchanged; no weakening; parent all-text ordinary/refusal behavior conserved by its own production tests |
| S1 | `SRecord`, `ProtectedOf`, `SlotsOf`, `CountedOriginal` (each in-scope slot counted exactly once, 2 slots per record) | `isEligibleOperationRecord`, `recognizedFactTextLength`, `ELIGIBLE_OPERATION_KEYS` | `haa0402c1-dafny-verify.txt` (70 verified); `haa0402c1-cross-check-rows.txt` (13 rows: exact per-record code-unit comparison) | Eligibility classification is the production predicate mirrored by the model datatype; unsupported/mixed/media/file/unknown-field shapes keep incumbent behavior |
| S2 | `Lemma_ProtectedApply`, `Lemma_SlotsOfLen`, `Lemma_AggCounted`, `Theorem_C1_F1_Bound` | `projectEligibleStructuredOperations`, `truncateToTotalTextBudget` (`AggStep`) | `haa0402c1-cross-check-rows.txt`: `TS_COUNT == DAFNY_COUNT`, `totalCount ≤ cap` for every admitted row | Aggregate admitted counted total includes markers + protected values; no per-leaf multiplication; byte target distinct |
| S3 | `Theorem_S3_Transparency`, `Theorem_S3_OrderConservation`, `Lemma_ApplyIdentity` | `projectEligibleStructuredOperations` unchanged branch; array order | cross-check `exact_cap` (UNCHANGED 6), `duplicate_query` (99), `mixed_success_failure` (499), `many_supported` (99); tests "exact cap", "many small records and two IDENTICAL queries" | Under/exact cap transparency; ordered occurrences, cardinality, query/status/facts exact |
| S4 | `Theorem_S4_StructuredOmission`, `Lemma_SlotShape`, `Lemma_SlotBound`, `IsValidTruncated` (parent) | `SlotText`, marker factory, `projectEligibleStructuredOperations` per-slot shaping | cross-check `utf16_emoji` (47), `marker_digit_boundary` (200), exact code-unit arrays; mutant (c) fails 4 errors | Shaped slot is a surrogate-safe truthful truncation of the ORIGINAL slot with exact `omitted`; unused slots carry no marker; UTF-16 code units |
| S5 | `Theorem_S5_RevisionValidity`, `Lemma_ApplyRevision`, `Lemma_ApplyRevisionRetained`, `Lemma_SlotLen` | `projectEligibleStructuredOperations` revision handling; `collectStructuredMutableCandidates` setter (`delete sourceRevision` only on change) | cross-check `revision_unchanged` (15, retained), `revision_shaped` (56, dropped); composed test P0-A; mutant (e) fails 2 errors | Retained `sourceRevision` implies the supporting observation is unchanged; any shape alteration removes it; no minting/rewrite |
| S6 | `Theorem_S6_AdmissionAuthority`, `DecideStructuredAdmission`, `MayDispatchStructured` | `getRefusedEligibleToolResults`, `SessionRuntime.createRuntimeHooks().beforeModel`, `AgentBeforeModelResult.stop` → `AgentRuntime` `ControlledStopError` | cross-check `infeasible_protected`, `infeasible_marker` (TS_ADMIT=false, DAFNY_ADMIT=false, DISPATCH_COUNT=0, TERMINAL=aborted); `under_cap`, `feasible_empty_slots` (DISPATCH_COUNT=1, TERMINAL=completed); `message-builder-structured-aggregate.haa0402.test.ts` (9) | Refusal stops the actual containing request pre-dispatch; admitted result bounded; refusal cannot be reinterpreted for another preparation |
| S7 | `Theorem_C1_F1_Feasibility` (non-refusal when protected + per-slot minimum fits), `Theorem_C1_F1_Bound` (no feasibility precondition), totality/termination of `AllocFrom`/`ApplySlotsFrom`/`ProjectStructured` | `minimumStructuredSlotCost`, `projectEligibleStructuredOperations`, `truncateMiddleToBytes` | cross-check `feasible_empty_slots` (admitted, 100) vs `infeasible_protected`/`infeasible_marker` (refused); composed tests P1-C feasible/infeasible; mutant (b) fails 1 error | Non-vacuity witnessed executably by the feasible and genuinely-infeasible rows; no blanket refusal and no precondition excludes the three W1 REDs |
| S8 | `Theorem_S8_PureProjection` (sequences are values); canonical mutation-freedom and formatting are runtime-witnessed | `MessageBuilder.buildForApi` (never mutates input), `cloneContentBlockForMutation`, `deepCloneJsonLike` | cross-check receipt: canonical input unmutated on every row; composed tests assert `messages` deep-equal before/after | Pure preservation proved for the model; runtime mutation-freedom/formatting/settlement witnessed, not claimed proved in TS |
| C1-F1 | `Theorem_C1_F1_Feasibility`, `Theorem_C1_F1_Bound`, `Lemma_AllocDominates`, `Lemma_AllocFromLen`, `Lemma_AllocFromSum`, `Lemma_MinTotalZero`, `Lemma_MinCostZero`, `MinCost`, `MinCosts`, `AllocFrom` | `minimumStructuredSlotCost`, deterministic remainder allocation in `projectEligibleStructuredOperations` | cross-check `feasible_empty_slots` ([1000,0,0,0] / cap 100 / protected 15 → 100); ablation `haa0402c1-ablation-feasibility-repair-red.txt`; mutant (b) 1 error | Feasible under the frozen protected reservation + realizable per-slot minimum ⇒ admitted and bounded; no unused slot quota causes refusal; no global optimality claim |
| C1-F2 | `Theorem_C1_F2_ComposedProtectedIdentity`, `AggRecord`, `AggStep`, `Lemma_AggProtected`, `Lemma_AggRecordProtected` | `collectStructuredMutableCandidates` (only `result`/`error` mutable), `truncateToTotalTextBudget` | cross-check P0-B rows (`revision_shaped`, `fact_heavy`, `mixed_success_failure`); composed test P0-B; mutant (d) 2 errors | Protected query/status/facts/order/cardinality exact in the FINAL admitted outcome after aggregate shaping |
| C1-F3 | `Theorem_C1_F3_ComposedRevision`, `Theorem_S5_RevisionValidity`, `Lemma_ApplyRevisionRetained`, `Lemma_SlotLen` | same as S5 + aggregate candidate setter | cross-check `revision_unchanged`/`revision_shaped`; composed test P0-A; mutants (c) 4 errors, (e) 2 errors | Observation-unchanged status carried through ALL shaping; assertion not delivered when final output no longer supports it; unchanged observations keep valid assertion |
| C1-F4 | `Theorem_C1_F4_ComposedAdmission`, `DecideStructuredAdmission`, `MayDispatchStructured` | installed beforeModel/stop + `AgentRuntime`; `AggStep` for the byte stage | cross-check dispatch/terminal columns; composed selected-path tests (admitted once; infeasible blocks dispatch; P0-B final query exact); mutant (f) 1 error | Admitted occurrence stays bounded and identity-exact after aggregate shaping; refusal never reinterpreted; character-cap model bound to the real invocation authority by executable witness; byte target and token ceiling modelled separately and not claimed |

## Changed load-bearing decisions → theorem

| Decision (this ACT) | Theorem / lemma | Receipt |
| --- | --- | --- |
| Reserve `minimumStructuredSlotCost` per mutable slot BEFORE deterministic remainder allocation | `Theorem_C1_F1_Feasibility`, `Theorem_C1_F1_Bound`, `Lemma_AllocDominates` | verify 70; ablation RED; mutant (b) |
| Only `result`/`error` are mutable in the qualified structured domain at the aggregate stage | `Theorem_C1_F2_ComposedProtectedIdentity`, `AggRecord`, `Lemma_AggProtected` | verify; mutant (d); ablation RED |
| Setter drops `sourceRevision` only when a slot actually changes (no pre-emptive removal) | `Theorem_C1_F3_ComposedRevision`, `Theorem_S5_RevisionValidity`, `Lemma_ApplyRevisionRetained`, `Lemma_SlotLen` | verify; mutant (e); ablation RED |
| Refusal consumed by the same installed beforeModel typed stop; per-build reset | `Theorem_S6_AdmissionAuthority`, `Theorem_C1_F4_ComposedAdmission` | cross-check dispatch rows; parent refusal suite; mutant (f) |
| Marker/omission arithmetic across stages reuses parent `IsValidTruncated` | `Theorem_S4_StructuredOmission` + parent kernel | include-set verify 122; mutant (c) |

## Out of scope (separate follow-up only)

Adaptive model-window sizing, mixed-media/file projection redesign, request-token
ceiling changes, HAA-04-03 and any other recent epic are NOT covered by this map
and are not claimed. Live/paid qualification is NOT_EXECUTED.
