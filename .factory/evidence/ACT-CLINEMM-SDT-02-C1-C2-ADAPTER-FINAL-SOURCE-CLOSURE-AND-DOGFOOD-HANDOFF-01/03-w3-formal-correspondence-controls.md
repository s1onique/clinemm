# 03 — W3 successor Dafny qualification, correspondence and isolated negative controls

## Successor model (additive; C1 and C1-C1 models preserved byte-intact)

`tools/formal-verification/verification/sdt02c1c2.revision-conditional-source-closure.dfy`
INCLUDES the frozen `sdt02c1c1.revision-conditional-lifecycle.dfy` and states only the changed
relations (no whole-lifecycle re-implementation; inherited lemmas cited, not duplicated).

| ACT theorem | Dafny declarations |
| --- | --- |
| C2-F1 operation binding integrity | `Rec`, `Empty`, `BSubmit`, `ExactReplay`, `BDecide`, `C2F1_DifferentPlanConflicts`, `C2F1_DifferentPlanCannotInheritReceipt`, `C2F1_UnboundedPlanAlwaysConflicts`, `C2F1_ExactReplayIsTheOnlyReplay`, `C2F1_ConflictNeverDispatches` |
| C2-F2 single consumed slot / terminal absorption | `Consume`, `Complete`, `C2F2_PlanChangeDoesNotReopenTerminal`, `C2F2_SingleSlotConserved`, `C2F2_IndependentOperationAdmissible` |
| C2-F3 observation boundary truth | `LocalRefusal`, `NativeInvocation`, `BindingConsistent`, `C2F3_LocalRefusalIsNeverGuardRejection`, `C2F3_LocalRefusalOutcomeIndependentOfGuardFlag`, `C2F3_ConsumedSlotDoesNotEstablishNativeInvocation`, `C2F3_BareFalseIsUnknownNotStale` |
| C2-F4 validated plan/no-op truth | `EolKind`, `PlanFact`, `PlanFactSound`, `C2F4_UnsupportedEolIsUnknown`, `C2F4_UnestablishedFactIsSound`, `C2F4_AcceptedWithUnknownNeverProvesChange`, `C2F4_CommittedRequiresProvenChange`, `C2F4_NoOpRequiresProvenNoChange`, `Middle`, `ApplyPlanLines`, `WrongCrlfLines`, `MiddleIdentity`, `C2F4_WitnessCrlfIdentityPlanIsNoChange`, `C2F4_WitnessLfSplitMisreportsCrlfIdentityPlan`, `C2F4_WitnessCrlfGenuineChange`, `C2F4_WitnessLfIdentityPlanIsNoChange` |
| C2-F5 C1-F1..F7 conservation at the changed boundary | `Lift`, `ToPlan`, `C2F5_KnownFactsAgreeWithInheritedClassifier`, `C2F5_RefusalPreserved`, `C2F5_InheritedLifecycleStillApplies` (calls the inherited `C1F7_RunNeverWritesDisk`) |

External assumptions (explicit, not proved): `GuardedHostPremise` (inherited); the installed
host normalizes inserted line endings to the document EOL and its line model excludes EOL
bytes. No `assume`, no `axiom`, no `verify false` — confirmed by the audit below.

## Actual Dafny commands and results

```
$ /run/current-system/sw/bin/dafny --version
4.11.0
$ /run/current-system/sw/bin/dafny verify tools/formal-verification/verification/sdt02c1c2.revision-conditional-source-closure.dfy
Dafny program verifier finished with 40 verified, 0 errors        (exit 0) -> w3/dafny-verify.log
$ /run/current-system/sw/bin/dafny audit tools/formal-verification/verification/sdt02c1c2.revision-conditional-source-closure.dfy
Dafny auditor completed with 0 findings                          (exit 0) -> w3/dafny-audit.log
$ /run/current-system/sw/bin/dafny verify tools/formal-verification/verification/sdt02c1c2.correspondence-harness.dfy
Dafny program verifier finished with 1 verified, 0 errors         (exit 0)
```

(The 40 verified includes the inherited C1-C1 declarations reached through the `include`.)

## Correspondence (oracle vs REAL production)

Oracle: `tools/formal-verification/verification/sdt02c1c2.correspondence-harness.dfy`
compiled+run with `dafny run --target:py` → `w3/oracle-rows-c2.txt` (24 successor delta rows).
Observed: `w3/observed-rows-emitter.ts` imports the REAL production module
(`decideRevisionConditionalAdmission`, `classifyRevisionConditionalOutcome`, `planChangeFact`,
`RevisionConditionalOperationRegistry`, `applyRevisionConditionalEdit`) →
`w3/observed-rows-c2.txt` (141 rows = 117 inherited + 24 successor delta).

```
$ python3 compare-rows-c2.py <frozen C1-C1 oracle-rows.txt>
CORRESPONDENCE_PASS
inherited_rows=117 matched=117 successor_delta_rows=24 matched=24 problems=0
-> w3/correspondence-receipt.json
```

### Lineage of the C1 98 and C1-C1 117 denominators

* C1 98 rows (frozen C1 evidence) → C1-C1 lineage: 34 retained unchanged + 64 superseded, as
  recorded in the frozen C1-C1 receipt. **Unchanged here** (predecessor bytes preserved).
* C1-C1 117 rows (frozen `.../w3/oracle-rows.txt`) → this successor: **all 117 rows retained
  and byte-identical** when the successor production rows are normalized (`_OBS|` → `_ROW|`)
  and the no-op dimension is mapped `np → planChange (proven_no_change|proven_change)` with
  `localRefusal = "none"`. No row's expectation changed, so no supersession was needed and no
  row was deleted.
* Successor delta adds 24 new rows (13 boundary observations, 5 exact LF/CRLF plan facts,
  6 plan-identity binding decisions) — none replaces an inherited row.

## Isolated negative controls (all discriminated, exit 1 each)

| Control | Mutation | Result |
| --- | --- | --- |
| `w3/nc1-plan-identity-omitted.mutation.ts` | binding rule with the plan identity omitted | `duplicate_terminal` for a DIFFERENT plan → exits 1; the corrected production registry returns `identity_conflict` |
| `w3/nc2-local-refusal-as-guard.mutation.ts` | local pre-native refusal labelled `receivingGuardRejected:true` | mutant claims a guard observation with `native_invocations=0` → exits 1; the corrected production mapping yields the typed local-refusal outcome |
| `w3/nc3-unknown-as-known-change.mutation.ts` | `unknown` plan fact coerced to a known change | mutant outcome `committed` for an unestablished fact → exits 1; the corrected production outcome is `accepted_change_unknown` |

Harmless in-memory fixtures only; no live authorization path mutated; none is part of the
default test suite.

## Honest composition boundary

Established: formal logical relation + production correspondence + validation/control fixtures
+ source-qualified installed-host premise. NOT established by Dafny or by these fixtures: a
native race witness, Seatbelt/security effectiveness, filesystem/disk atomicity, or formatting
quality.
