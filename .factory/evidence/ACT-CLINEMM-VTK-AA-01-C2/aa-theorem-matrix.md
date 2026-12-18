# ACT-CLINEMM-VTK-AA-01-C2 — AA01–AA10 theorem matrix and non-vacuity roster

Model: `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` sha256 `640f8623567b8a34be184ee3518e093420a1b24f9d36602497d216a62eb8a9d9` (`aa01-formal-verify-receipt.json`).
Dafny 4.11.0: 99 verified, 0 errors, 0 timeouts; audit 0 findings; static no-bypass CLEAN; 72 lemmas; 16 witness methods.

| Family | Refined acceptance contract | Model lemmas |
| --- | --- | --- |
| AA01 | valid task ALL -> eligible ordinary auto-grant; identity-bearing path/root evidence and independent restrictions conserved across mode composition; stale override cannot manufacture authority | `AA01_CompositionConserves`, `AA01_EvidenceConserved`, `AA01_AutoGrantUnderValidAll`, `AA01_StaleOverrideNoAuthority`, `AA01_ManualBaseAsks`, `AA01_EvidenceNotBoundNeverGrants`, `AA01_EvidenceSubstitutionRejected`, `AA01_NoEvidenceFabrication`, `AA01_ModelHintCannotDefeatAll`, `AA01_ModelHintEscalates` |
| AA02 | hard deny + unfulfilled non-waivable/separate authority cannot reach dispatch via ALL, ordinary YES, re-admission or stale fact; full decision->pending->response->dispatch sequence proven | `AA02_HardDenyAbsorbing`, `AA02_IndependentRequirementBlocked`, `AA02_DenyNotGrantable`, `AA02_MissingMandatoryNotGrantable`, `AA02_BlockedAskRecordsBlocked`, `AA02_OrdinaryApprovalCannotSatisfyBlocked`, `AA02_BlockedOrdinaryYesTraceNeverDispatches`, `AA02_SeparateAuthoritySatisfiesBlocked` |
| AA03 | ordinary grantable ASK creates owned pending; independent requirements distinct; valid YES only satisfies authorized class; matching NO settles without grant | `AA03_OrdinaryManualIsAsk`, `AA03_ManualCreatesOwnedPending`, `AA03_ValidApprovalGrants`, `AA06_MatchingRejectionSettles` |
| AA04 | auto-grant creates no own pending; duplicate admission cannot create another authority or obligation | `AA04_AutoGrantNoOwnPending`, `AA04_DenyRecordsNothing`, `AA04_DuplicateAdmissionNoAuthority`, `AA04_StaleAdmissionRefused` |
| AA05 | each emitted dispatch/admission event has a valid grant for exact occurrence/operation and applicable freshness; no dispatch without grant | `AA05_DispatchRequiresValidGrant`, `AA05_NoGrantNoDispatch`, `TraceDispatchEventsCarryGrants` |
| AA06 | foreign/stale/duplicate/mismatched responses inert; matching rejection terminal, cannot be revived by later YES; stale identity after transition invalid | `AA06_InvalidResponseInert`, `AA06_NonAnswerLeavesPendingOpen`, `AA06_ForeignOccurrenceInert`, `AA06_StaleBindingInert`, `AA06_StaleRevisionInert`, `AA06_ForeignOrStaleRejectionDoesNotCancelPending`, `AA06_RejectionNotRevivedByLaterApproval`, `AA08_SwitchIdentityBlocksStalePending` |
| AA07 | at most one emitted dispatch event per authorized occurrence across attempts; distinct legitimate same-text occurrences not coalesced; key substitution rejected | `AA07_AtMostOneDispatch`, `AA07_DuplicateAttemptEmitsNoNewEvent`, `AA07_DistinctSameTextNotCoalesced`, `AA07_KeySubstitutionRefused`, `TraceDispatchLogAtMostOnePerOccurrence`, `TraceNoDuplicateDispatchEvent` |
| AA08 | cancellation/revocation/invalidation before dispatch boundary blocks later stale admission/grant; after dispatch preserve historical effect | `AA08_PreDispatchRevokeBlocks`, `AA08_PreDispatchRevokeClearsPending`, `AA08_PostDispatchRevokeKeepsDispatch`, `AA08_RevokedCannotBeReAdmitted`, `AA08_RejectedCannotBeReAdmitted`, `AA08_SwitchIdentityBlocksStalePending`, `TraceRejectedOrRevokedNeverDispatches` |
| AA09 | projection conserves owned pending, independent pending, valid rejection and stale/publication ordering; no projection-originated authority | `AA09_ProjectionIsOwnedPending`, `AA09_AutoGrantNoProjectedOwnPending`, `AA09_IndependentPendingSurvivesForeignResponse`, `AA09_IndependentPendingSurvivesAutoDispatch`, `AA09_StalePublicationIgnored`, `AA09_PublicationNeverGrants`, `AA09_ProjectionConfersNoAuthority` |
| AA10 | eligible valid auto-grant enables next dispatch without human response under declared conditions; no vacuous safety proof eliminating legitimate auto/manual progress | `AA10_AutoGrantEnablesDispatch`, `AA10_DispatchNeedsNoResponse`, `AA10_ManualApprovalEnablesDispatch` |
| Trace / invariant composition | total guarded transition relation over ALL admitted events (negative events in the domain); initial state; trace induction; conservation theorems | `InitSatisfiesValid`, `AdmitRefusedIsNoOp`, `AdmitPreservesValid`, `ConsumePreservesValid`, `SeparatePreservesValid`, `DispatchPreservesValid`, `RevokePreservesValid`, `SwitchIdentityPreservesValid`, `StepPreservesValid`, `TracePreservesValid`, `TraceFromInitialSatisfiesValid`, `LogCountAtMostOneIfDistinct`, `LogCountAbsentZero` |

## Non-vacuity witness roster (16 methods, all verified)

- `WitnessAutoGrant` — auto-grant + dispatch, |dispatchLog| == 1
- `WitnessManualWait` — ordinary pending with revision
- `WitnessManualApprovalDispatch` — matching YES approves and dispatches
- `WitnessDeny` — deny records nothing executable
- `WitnessPreDispatchRevoke` — revoke blocks the grant
- `WitnessRejectionSettlement` — matching NO settles; later YES does not dispatch
- `WitnessForeignRejectionDoesNotCancelPending` — foreign NO inert; pending survives
- `WitnessBlockedRequirementOrdinaryYes` — blocked + ordinary YES -> no dispatch
- `WitnessRequirementSatisfiedSeparately` — separate authority satisfies blocked and dispatches
- `WitnessInvalidAdmissionAfterRevocation` — re-admission after revoke creates no authority
- `WitnessStaleTaskSwitch` — switch leaves old pending stale; dispatch history preserved
- `WitnessEqualTextDistinctDispatchEvents` — equal-text distinct occurrences -> 2 dispatch events; duplicate attempt adds none
- `WitnessEvidenceSubstitutionRefused` — substituted root evidence refused although presence bits true
- `WitnessIndependentPendingSurvivesDispatch` — independent pending survives unrelated auto-dispatch and projects to its owner
- `WitnessHardDenyNoDispatch` — deny cannot be dispatched by ordinary YES
- `WitnessFreshOccurrenceAfterRejection` — a legitimately fresh occurrence after rejection is admitted and dispatched normally

Positive reachability: valid ALL auto-grant (WitnessAutoGrant), manual approval (WitnessManualApprovalDispatch), fresh occurrence after rejection (WitnessFreshOccurrenceAfterRejection).
