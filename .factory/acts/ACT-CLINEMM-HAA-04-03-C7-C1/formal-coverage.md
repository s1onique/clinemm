# ACT-CLINEMM-HAA-04-03-C7-C1 — FORMAL COVERAGE (C1-S2a .. C1-S2d)

Model: `tools/formal-verification/verification/ha0403c7c1.exact-submission-scope.dfy`
(name `haa0403c7c1.exact-submission-scope.dfy`) — INCLUDES the verified C7 model
(`haa0403c7.submission-lineage-authority.dfy`), and through it the verified
C6-C1 model and the HAA-04-03 E3 kernel. Reuses `BindingFacts`,
`BindsNewSubmission`, `StepSubmission`, `LineageScratch`, `RepresentationFact`,
`AdmitPhysical` UNCHANGED.

Harness: `haa0403c7c1.harness.dfy` (`dafny translate js --include-runtime`, bun).
Mutants: `haa0403c7c1.mutants.ts` (5 semantic mutants, all rejected).
Correspondence: `apps/vscode/src/sdk/__tests__/haa0403c7c1-exact-submission-scope-oracle-correspondence.test.ts`
(29 tests). Consumer ingress witness: `haa0403c7c1-exact-submission-scope.witness.test.ts`
(4 tests). Dafny 4.11.0, no assume / axiom / verify-false / extern / expect.

Explicit authority assumptions: `TaskFact` / `EpochFact` are OPAQUE producer
observations (the orchestrator's preparation context and the certified
`LogicalInvocationKey`). The model does NOT prove that two producer strings
denote the same real-world task, nor JS scheduler ordering, nor provider-wire
identity. Task-namespace correspondence is established by the EXECUTED
real-route witness (C7-ROW1..ROW6 + C7C1-*), not by the model.

| Contract | Production seam | Theorem / lemma | Receipt | Limit |
| --- | --- | --- | --- | --- |
| C1-S2a exact identity | `observeSubmittedRequestLineage` (task guard); `notifySubmittedLineage` (`taskId: key.taskId`) | `Lemma_C1S2a_ExactTaskScopeRequired`, `Lemma_C1S2a_AbsentTaskNeverMatches`, `Lemma_C1S2a_TaskFactIsLoadBearing` | `c7c1-red-entry.log`, `c7c1-green-subject.log`, `haa0403c7c1-mutants-receipt.json` (c1s2a-drop-task-comparison, c1s2a-accept-absent-task rejected); SCOPE rows s01–s05, s15–s16 | Producer task strings are opaque; equality is the declared namespace relation. |
| C1-S2b no mutation for ineligible binding | same guard placed BEFORE attempt conservation and record mutation | `Lemma_C1S2b_KnownTaskMismatchDominates`, `Lemma_C1S2b_MismatchDominatesMatchingFacts`, `Lemma_C1S2b_IneligibleScopeNeverAdvances`, `Lemma_C1S2b_IncumbentGuardsConserved` | C7C1-RED / C7C1-MISMATCH; SCOPE s02, s13, s18; `c7c1-ablation-B-task-guard-removed.log` | TDP's independent certified-attempt/usage authority is NOT weakened and is not modelled here. |
| C1-S2c positive bind once; duplicates/retries conserve | `BindsNewSubmission` over composed facts; `alreadySubmitted` / duplicate / capacity guards | `Lemma_C1S2c_ExactPositiveBindingNonvacuous`, `Lemma_C1S2c_DuplicateAttemptIsIdempotent`, `Lemma_C1S2c_DistinctRetryConservesOneRow`, `Lemma_C1S2c_AttemptCapacityConserved` | C7C1-POSITIVE; SCOPE s01, s10, s11, s12; LIN2 n1/h1/h5/h6 | Finite oracle roster, not universal JS equivalence. |
| C1-S2d provenance / epoch | `PreparationObservationContext` has NO epoch field; the observation contract carries NO epoch field | `Lemma_C1S2d_AbsentEpochNeverAssertsAgreement`, `Lemma_C1S2d_NoEpochContinuityFromMissingFacts`, `Lemma_C1S2d_KnownEpochMismatchIsNotAgreement`, `Lemma_C1S2d_TaskScopeDecisionIndependentOfEpoch` | EPOCH row e5 (absent/absent); mutant c1s2d-missing-epoch-is-agreement rejected | Preparation-side epoch is UNAVAILABLE: no epoch comparability or continuity is claimed; broader same-task supersession/history deferred. |
| Conservation of C7 | C7 model unchanged (130 verified / 0 errors; its own receipt records 130) | `Lemma_C1_Conserve_S1_SubmissionEligibility`, `Lemma_C1_Conserve_S3_FinalRepresentationPolicy`, `Lemma_C1_Conserve_S4_AdmissionIndependentOfObserver` | C7 correspondence PASS 94 rows / 95 tests; C7 12/12 mutants | Domain not generalised beyond the modelled facts. |

## Oracle roster (28 unique rows, 29 tests)

- `SCOPE` 18 rows — task presence/equality × incumbent facts, including the
  foreign-task (s02), absent-submission-task (s03), absent-pending-task (s04),
  duplicate (s10), capacity (s11), already-submitted (s12, s13), model conflict
  (s17, s18), and lexical-prefix non-identity (s15 `task-1` vs `task-10`).
- `EPOCH` 1 row — the production-reachable (absent, absent) pair.
- `LIN2` 9 rows — lineage outcome for eligible/ineligible task and
  no-history/observed/lost-history/equal/differing/duplicate/retry states.

Every row is decided by executing the REAL production binder, not a
re-implementation. The runner fails on a skipped suite or a row-count mismatch.

## Mutation roster (5/5 rejected, pristine baseline green before and after)

`c1s2a-drop-task-comparison`, `c1s2a-accept-absent-task`,
`c1s2b-compare-session-prep-only`, `c1s2b-mismatched-task-advances-predecessor`,
`c1s2d-missing-epoch-is-agreement`.
