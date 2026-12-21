# ACT-CLINEMM-HAA-04-03-C7 — FORMAL COVERAGE (C7-S1 .. C7-S4)

Model: `tools/formal-verification/verification/haa0403c7.submission-lineage-authority.dfy`
(INCLUDES the verified C6-C1 model and the verified HAA-04-03 E3 kernel; reuses
`GateClassify`, `Surface`, `SeriesClass`, `PredecessorPresence`,
`LogicalIdentityRelation`, `ScopeComparability` unchanged).
Harness: `haa0403c7.harness.dfy` (translated with `dafny translate js --include-runtime`, executed under bun).
Mutants: `haa0403c7.mutants.ts` (12 semantic mutants, all rejected).
Correspondence: `haa0403c7.formal-correspondence.ts` →
`apps/vscode/src/sdk/__tests__/haa0403c7-submission-lineage-oracle-correspondence.test.ts`.

Dafny 4.11.0. No assume / axiom / `{:verify false}` / extern / expect
(static scan in the correspondence runner). Verified: model include set 138
verified / 0 errors (`haar0403c7-dafny-verify.log`).

| Contract | Production seam | Theorem / lemma | Receipt | Limit |
| --- | --- | --- | --- | --- |
| S1 submission authority | `AgentRuntime.openTaskLifecycleStream` (admission before observation); `enforcePhysicalAdmission`; `ResourceAdmissionError` | `CertifiesSubmission`, `AdmitPhysical`, `Lemma_S1_OnlyAdmittedInvocationCertifies`, `Lemma_S1_PostInvocationFailureStillEligible`, `Lemma_S1_DeniedBeyondCeilingIsNotEligible`, `Lemma_S1_PreparationNeverAdvances` | `haa0403c7-mutants.log` S1 mutants (4/4 rejected); `C7-RED-PHYSICAL-1` RED→GREEN (ablation.md); ROW2/ROW3 | Event ordering in the mutable JS scheduler is NOT modelled; `CertifiesSubmission` states WHICH event may certify. The invocation is observed immediately before `model.stream(request)`; a synchronous throw is still an invocation. |
| S2 exact binding | `observeSubmittedRequestLineage` (pending index keyed by `sessionId+preparationRequestId`, certified attempt id, conflict + duplicate + capacity guards); `observeDispatchFromProviderSubmission` (TDP certification) | `BindsNewSubmission`, `ConservesDistinctAttempt`, `Lemma_S2_IneligibleBindingNeverBinds`, `Lemma_S2_DistinctAttemptConservedWithoutSecondRow` | S2 mutants (3/3 rejected); ROW5; BIND rows b1..b8 in the oracle (94-row roster) | Bounded pending capacity (256) and bounded per-preparation attempt capacity (8): an evicted pending entry is disclosed as unsubmitted/unknown, never as "first". |
| S3 lineage eligibility | `observePreparationAttribution` (E2 only) vs `observeSubmittedRequestLineage` (E3 only on eligible submission); `classifyFinalRepresentationRelation`; `classifyGatedRequestSeries` gate; incumbent `computeFinalProjectionFingerprint` producer | `CompareFinalRepresentation`, `SurfaceOfFinalRelation`, `StepSubmission`, `Lemma_S3_SurfaceNeverAppendOrReplaced`, `Lemma_S3_EqualityRequiresCompleteSameVersion`, `Lemma_S3_DiffersDisclosesWithoutClassification`, `Lemma_S3_AbsentOrIncomparableIsUnknown`, `Lemma_S3_VersionOrKindMismatchIsUnknown`, `Lemma_S3_OnlyBindingSubmissionAdvances`, `Lemma_S3_ObservedHistoryNeverFirstObservation`, `Lemma_S3_LostHistoryIsUnknownNeverFirst`, `Lemma_S3_BoundSurfaceIsFinalRelationOnly` | S3 mutants (4/4 rejected); LINEAGE+REL rows (86 of 94) in the oracle; ROW1/ROW2/ROW4 | Fingerprint equality is ABSTRACT value equality conditional on the same declared representation/version. It is NOT provider-wire identity, NOT a message-prefix chain and NOT a provider cache hit. The production scope seam supplies only taskId/modelId/requestedProviderId, so a positive E3 series classification is not reachable from this seam (scope comparability is `unknown`); the equal relation itself is truthfully disclosed. |
| S4 conservation | Bounded ring (256) + bounded pending map (256) + bounded scope scratch (32) + bounded attempt set (8); retention accounting; no digest exported | `Lemma_S4_AdmissionIndependentOfObserver`, `Lemma_S4_ChargingCardinalityUnchanged`; non-vacuity witnesses `Lemma_Nonvacuity_EligibleAndIneligibleBranches`, `Lemma_Nonvacuity_FirstSubmissionClassifiesFirstObservation` | ROW6 (observer OFF/FAULT); ROW1 ZIP readback (no digest, no raw content); S4 mutant rejected | The transport call and the terminal result are not modelled; their conservation is established by the executed real-route witness (ROW6) and the unchanged admission/charging code. |

## Oracle roster (94 unique rows, 95 vitest assertions)

- `REL` 36 rows — every pair of the six abstract representation facts
  (`A`, `p:x`, `c:x:final:1`, `c:y:final:1`, `c:x:final:2`, `c:x:other:1`).
- `LINEAGE` 50 rows — states `N` (no history), `L` (lost predecessor),
  `H` (observed history, scope unknown), `HX` (observed history, scope
  changed), over 4 previous × 5 current representation facts.
- `BIND` 8 rows — valid binding, missing attempt/preparation/session, foreign
  preparation, conflicting model, duplicate attempt, distinct attempt after a
  bound submission.

Each row is decided by executing the REAL core capture module
(`observePreparationAttribution` / `observeSubmittedRequestLineage`), not a
re-implementation. The runner fails on a skipped glossary (0 skipped required),
on a row-count mismatch (`rows == total - 1`), and emits a receipt only on PASS.

## Mutation roster (12/12 rejected, pristine baseline green before and after)

S1: certify-denied-before-admission, certify-preparation,
certify-unadmitted-invocation, certify-completion.
S2: conflicting-scope-joins, foreign-preparation-joins,
replay-advances-twice.
S3: missing-representation-equal, unequal-digest-asserted-append,
history-gap-claimed-first, preparation-advances-predecessor.
S4: observer-changes-admission.
