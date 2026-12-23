# 05 — W3 successor Dafny, audit, correspondence and isolated negative controls

ACT: `ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01`

## Successor model (additive; C1 model preserved byte-for-byte)

`tools/formal-verification/verification/sdt02c1c1.revision-conditional-lifecycle.dfy`
sha256 `a2cb9ba510abac92215fcdf4bca393df98d58f581694c51e6a0d1e5bfecdd20c`

Explicit phase separation: `Obs` (baseline/version), `DispatchEv`, `HostEffect` +
`GuardedHostPremise` (receiving-side guard premise), `Ack`
(`AckAccepted | AckRejected | AckAmbiguous | AckNone`), `Readback` (later readback,
never a guard value). The consumed lifecycle `Step`/`RunFrom`/`Run` mirrors
`RevisionConditionalOperationRegistry` (single dispatch slot, terminal absorption,
ReusedEv identity refusal).

Theorem map (ACT ids):

| ACT theorem | Dafny lemmas |
| --- | --- |
| C1-F1 | `C1F1_AdmittedConservesAuthority`, `C1F1_RefusalPrecedenceIsFrozen` |
| C1-F2 | `C1F2_AcceptanceCompatibleWithOriginalCapturedVersion`, `C1F2_LaterReadbackDoesNotRefuteAcceptance`, `C1F2_LaterReadbackDoesNotEstablishGuardRejection` |
| C1-F3 | `C1F3_AdmittedProposalValidated`, `C1F3_ValidEditWithinLineLengths`, `C1F3_SamePositionInsertionRefused`, `C1F3_ValidPlanExists`, `WitnessTwoOverlappingOrSamePointEdits` |
| C1-F4 | `C1F4_StepPreservesInv`, `C1F4_RunFromPreservesInv`, `C1F4_RunPreservesInv`, `C1F4_TerminalAbsorption`, `C1F4_DuplicateSubmitWhileDispatched`, `C1F4_SecondDispatchRefused`, `C1F4_RetryAfterAmbiguousCannotRedispatch`, `C1F4_RetryAfterRejectedUnchangedCannotRedispatch`, `C1F4_ReusedIdentifierCannotReopen` |
| C1-F5 | `C1F5_RefusalNoDispatch`, `C1F5_PreEffectCancelNoDispatch`, `C1F5_LateCancelCannotManufactureKnownNonmutation`, `C1F5_GuardedStaleRejectionConservesNewerContent` |
| C1-F6 | `C1F6_CommittedImpliesAcceptedNotNoOp`, `C1F6_NoOpGroundedInPlanFact`, `C1F6_AmbiguousIsNotSuccessOrStale`, `C1F6_BareRejectionWithoutGuardCauseIsUnknown`, `C1F6_GuardRejectionIsStale`, `C1F6_ConfirmedAcceptanceSurvivesReadbackAndLateCancel`, `C1F6_UnavailableReadbackCannotDowngrade` |
| C1-F7 | `C1F7_StepNeverWritesDisk`, `C1F7_RunNeverWritesDisk` |
| nonvacuous admission | `C1F3_ValidPlanExists`, `WitnessValidCommit`, `WitnessDefinedNoOp`, `WitnessOrdinaryPostCommitVersionAdvance`, `WitnessIndependentReadbackMutationOrReversion`, `WitnessStaleBeforeDispatch`, `WitnessStaleAtHost`, `WitnessSameUriNewIncarnation`, `WitnessAuthorityDenial`, `WitnessInvalidLineOrCharacter`, `WitnessDuplicateInFlight`, `WitnessAcknowledgementException`, `WitnessLateCancellationAfterCommit`, `WitnessUnavailableReadback` |

External assumption (explicit, not proved): `GuardedHostPremise`
(`accepted ==> modelVersionAtApply == capturedVersion`;
`guardRejected ==> modelVersion != captured && !accepted`). No `assume`, no
`axiom`, no `verify false` anywhere in the model.

## Dafny verify and audit (actual commands and results)

```
$ /run/current-system/sw/bin/dafny --version
4.11.0

$ /run/current-system/sw/bin/dafny verify tools/formal-verification/verification/sdt02c1c1.revision-conditional-lifecycle.dfy
Dafny program verifier finished with 75 verified, 0 errors      (exit 0)   -> w3/dafny-verify.log

$ /run/current-system/sw/bin/dafny audit tools/formal-verification/verification/sdt02c1c1.revision-conditional-lifecycle.dfy
Dafny auditor completed with 0 findings                         (exit 0)   -> w3/dafny-audit.log
```

(The T6 gap — C1 shipped verify but no executed audit receipt — is closed by this
audit receipt; no historical receipt was rewritten.)

## Correspondence (oracle vs REAL production)

Harness: `tools/formal-verification/verification/sdt02c1c1.correspondence-harness.dfy`
sha256 `dc26dfe137384329489f701e833a4fa43975f6bf2c4024a8c4737cf9d39df808`
Compiled + run with `dafny run --target:py` → `w3/oracle-rows.txt`.

Observed rows: `w3/observed-rows-emitter.ts` imports the REAL production module
(`decideRevisionConditionalAdmission`, `classifyRevisionConditionalOutcome`,
`applyRevisionConditionalEdit` + `RevisionConditionalOperationRegistry`) →
`w3/observed-rows.txt`.

```
$ python3 compare-rows.py --selftest oracle-rows.txt observed-rows.txt correspondence-receipt.json \
    ../../ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01/w2/oracle-rows.txt
CORRESPONDENCE_PASS
oracle_rows=117 observed_rows=117 matched=117 problems=0    (exit 0)
-> w3/correspondence.log, w3/correspondence-receipt.json
```

### C1 98-row lineage (explicit, no silent deletion)

`C1_98_ROW_LINEAGE`: `c1_historical_rows=98`,
`retained_unchanged_rows=34` (32 `adm:*` rows + `cls:stale-refusal` +
`cls:auth-refusal` — byte-equal to the historical C1 oracle),
`superseded_by_successor_rows=64` (the C1 64-row effect block, whose `EffObs`
shape conflated acknowledgement-time readback with the receiving-side guard;
superseded by the 64-row successor block ack×guard×noop),
`successor_rows_total=117` (34 retained + 64 successor effect + 19 lifecycle
traces through the REAL adapter entrypoint).

### Isolated failing negative controls (disposable pure copies only)

Not part of the default suite: named `*.mutation.ts`, excluded by the vitest
include (`src/**/*.test.ts`).

| Control | File | Observed |
| --- | --- | --- |
| Temporal-boundary corruption (readback substituted for guard) | `apps/vscode/src/sdk/sdt02c1c1.temporal-readback-mutation.mutation.ts` | exit **1**, `TEMPORAL_BOUNDARY_MISMATCH_DETECTED oracle=committed mutant=rejected_stale production=committed` |
| Lifecycle/cardinality mutation (duplicate/reopened operation) | `apps/vscode/src/sdk/sdt02c1c1.lifecycle-cardinality-mutation.mutation.ts` | exit **1**, `LIFECYCLE_CARDINALITY_MISMATCH_DETECTED oracle=...dispatches=01... mutant=...dispatches=02...` |

Range/ack negative cases are executed in the comparator selftest
(`SELFTEST_ALL_REJECTED=True`): `missing_row`, `extra_row`, `duplicate_row`,
`admission_mismatch`, `guard_cause_mismatch`, `dispatch_cardinality_mismatch`,
`reopened_operation_mismatch`, `malformed_row` — every one rejected.

## Formal boundary

Verifies the logical relation and its production correspondence. The native host
identity/version guard, actual API/RPC ordering, real document identity/range
conversion and authority facts are separately qualified premises — NOT
Dafny-proved editor internals and NOT OS/disk atomicity.
