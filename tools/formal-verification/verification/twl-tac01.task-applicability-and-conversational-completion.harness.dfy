// ACT-CLINEMM-TWL-TAC-01-C4 (c4-dafny / c4-correspondence) -- EXECUTABLE
// CORRESPONDENCE HARNESS for the bounded task-applicability and conversational
// completion model. Every emitted field is COMPUTED by the verified model
// functions; there is no expected-value table in this file.
//
// QUALIFICATION-ONLY. No production surface, no new dependency.
//
// Run with:  dafny run twl-tac01.task-applicability-and-conversational-completion.harness.dfy

include "twl-tac01.task-applicability-and-conversational-completion.dfy"

module TwlTac01Harness {

  import M = TwlTac01TaskApplicability

  function Obs(accepted: bool, nonempty: bool, current: bool, condition: M.ConditionKind,
               epoch: nat): M.AnswerObservation {
    M.AnswerObservation(7, accepted, nonempty, current, 0, condition, epoch)
  }

  function Eng(): M.ApplicabilityDecision {
    M.ApplicabilityDecision(M.Engineering, M.OperatorTaskScope)
  }

  function KindOf(s: M.AppState): M.ApplicabilityDecision {
    if s.binding.Just? then s.binding.value.decision
    else M.ApplicabilityDecision(M.Unestablished, M.UnestablishedDefault)
  }

  method Row(id: string, d: M.ApplicabilityDecision, checks: nat, resolved: bool,
             settles: bool, cause: nat, c: M.CompletionState) {
    print id,
      "|applicability=", d.kind,
      "|source=", d.source,
      "|checks=", checks,
      "|resolved=", resolved,
      "|settles=", settles,
      "|cause=", cause,
      "|c10=", M.C10Released(c),
      "|rows=", M.PublicationRows(c),
      "\n";
  }

  method TelemetryRow(id: string, a: M.AuthorityInputs) {
    var off := M.AuthorityOf(M.TelemetryOff, a);
    var on := M.AuthorityOf(M.TelemetryOn, a);
    var unavailable := M.AuthorityOf(M.TelemetryUnavailable, a);
    var throws := M.AuthorityOf(M.TelemetryThrows, a);
    print id,
      "|telemetryInvariant=", (off == on && off == unavailable && off == throws),
      "|applicability=", off.applicability,
      "|checks=", off.checks,
      "|settles=", off.settles,
      "|completionAuthorized=", off.completionAuthorized,
      "\n";
  }

  method Main() {
    var nothing := M.Request(M.Nothing, false);
    var fresh0 := M.Resolve(nothing);
    var answerOnly := M.Resolve(M.Request(M.Just(M.AnswerOnly), false));
    var readOnly := M.Resolve(M.Request(M.Just(M.ReadOnly), false));
    var opEng := M.Resolve(M.Request(M.Just(M.Engineering), false));
    var hostEng := M.Resolve(M.Request(M.Nothing, true));
    var unknownToken := M.Resolve(M.Request(M.Just(M.Unestablished), false));

    Row("C4_01_ORDINARY_NO_COMMAND", fresh0, M.AutomaticChecks(fresh0, 2), true, true, 0,
      M.CompletionState(true, true, true, 0));
    Row("C4_02_EXPLICIT_ANSWER_ONLY", answerOnly, M.AutomaticChecks(answerOnly, 2), true, true, 0,
      M.CompletionState(true, true, true, 0));
    Row("C4_03_READ_ONLY_INQUIRY", readOnly, M.AutomaticChecks(readOnly, 2), true, true, 0,
      M.CompletionState(true, true, true, 0));
    Row("C4_04_OPERATOR_ENGINEERING", opEng, M.AutomaticChecks(opEng, 2), false, false, 0,
      M.CompletionState(false, true, false, 0));
    Row("C4_05_HOST_ENGINEERING", hostEng, M.AutomaticChecks(hostEng, 2), false, false, 0,
      M.CompletionState(false, true, false, 0));
    Row("C4_06_UNKNOWN_TOKEN", unknownToken, M.AutomaticChecks(unknownToken, 2), true, true, 0,
      M.CompletionState(true, true, true, 0));

    // F01 — one grant, one request; captured ownership; restore discrimination
    var s1 := M.Create(M.EmptyApp(), opEng);
    var s2 := M.Create(s1, fresh0);
    Row("C4_07_ONE_GRANT_ONE_REQUEST", KindOf(s2), 0, false, false, 0,
      M.CompletionState(false, true, false, 0));

    var released := M.Release(s1, M.Just(M.Ownership(0, 1)));
    var recreated := M.Create(released, Eng());
    var staleOwner := M.Release(recreated, M.Just(M.Ownership(0, 1)));
    Row("C4_08_STALE_EQUAL_VALUED_OWNER_RELEASE", KindOf(staleOwner), 0, false, false, 0,
      M.CompletionState(false, true, false, 0));

    var ownerless := M.Release(recreated, M.Nothing);
    Row("C4_09_OWNERLESS_RELEASE", KindOf(ownerless), 0, false, false, 0,
      M.CompletionState(false, true, false, 0));

    var owned := M.Release(recreated, M.Live(recreated));
    Row("C4_10_VALID_OWNED_RELEASE", KindOf(owned), 0, false, false, 0,
      M.CompletionState(false, true, false, 0));

    var conserved := M.Restore(M.Just(Eng()), M.RestoreOrReattach, nothing);
    Row("C4_11_RESTORE_CONSERVES_SCOPE", conserved, M.AutomaticChecks(conserved, 2), false, false, 0,
      M.CompletionState(false, true, false, 0));

    var restoreMissing := M.Restore(M.Nothing, M.RestoreOrReattach, M.Request(M.Nothing, true));
    Row("C4_12_RESTORE_MISSING_FAILS_CLOSED", restoreMissing, M.AutomaticChecks(restoreMissing, 2),
      false, false, 0, M.CompletionState(false, true, false, 0));

    var impossible := M.Restore(M.Just(M.ApplicabilityDecision(M.Engineering, M.UnestablishedDefault)),
      M.RestoreOrReattach, M.Request(M.Nothing, true));
    Row("C4_13_RESTORE_IMPOSSIBLE_KIND_SOURCE", impossible, M.AutomaticChecks(impossible, 2),
      false, false, 0, M.CompletionState(false, true, false, 0));

    var ownScope := M.Restore(M.Nothing, M.FreshInitiation, M.Request(M.Just(M.AnswerOnly), false));
    Row("C4_14_FRESH_NEW_OCCURRENCE_OWN_SCOPE", ownScope, M.AutomaticChecks(ownScope, 2), true, true, 0,
      M.CompletionState(true, true, true, 0));

    // F03 / F04 — accepted-answer occurrence evidence and lawful settlement
    var acceptedRef := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    Row("C4_15_ACCEPTED_DELIVERY", fresh0, 0, acceptedRef,
      M.CanSettle(M.SettleRequest(acceptedRef, M.AnswerDelivery, true, true, true)), 0,
      M.CompletionState(acceptedRef, true, true, 0));

    var unaccepted := M.ResolveAnswerRef(M.Just(Obs(false, true, true, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    Row("C4_16_UNACCEPTED_INTERMEDIATE", fresh0, 0, unaccepted,
      M.CanSettle(M.SettleRequest(unaccepted, M.AnswerDelivery, true, true, true)), 0,
      M.CompletionState(unaccepted, true, true, 0));

    var empty := M.ResolveAnswerRef(M.Just(Obs(true, false, true, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    Row("C4_17_EMPTY_ANSWER", fresh0, 0, empty, false, 0,
      M.CompletionState(empty, true, true, 0));

    var superseded := M.ResolveAnswerRef(M.Just(Obs(true, true, false, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    Row("C4_18_SUPERSEDED_CANDIDATE", fresh0, 0, superseded, false, 0,
      M.CompletionState(superseded, true, true, 0));

    var wrongEpoch := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 5)),
      7, 0, M.AnswerDelivery, 4);
    Row("C4_19_WRONG_EPOCH", fresh0, 0, wrongEpoch, false, 0,
      M.CompletionState(wrongEpoch, true, true, 0));

    var wrongOccurrence := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 4)),
      8, 0, M.AnswerDelivery, 4);
    Row("C4_20_WRONG_OCCURRENCE", fresh0, 0, wrongOccurrence, false, 0,
      M.CompletionState(wrongOccurrence, true, true, 0));

    var foreignOwner := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 4)),
      7, 1, M.AnswerDelivery, 4);
    Row("C4_21_FOREIGN_OWNER", fresh0, 0, foreignOwner, false, 0,
      M.CompletionState(foreignOwner, true, true, 0));

    var noCandidate := M.ResolveAnswerRef(M.Nothing, 7, 0, M.AnswerDelivery, 4);
    Row("C4_22_NO_CANDIDATE", fresh0, 0, noCandidate, false, 0,
      M.CompletionState(noCandidate, true, true, 0));

    var artifactCond := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.ArtifactExists, 4)),
      7, 0, M.AnswerDelivery, 4);
    Row("C4_23_TRANSCRIPT_NOT_ARTIFACT_EVIDENCE", fresh0, 0, artifactCond,
      M.CanSettle(M.SettleRequest(artifactCond, M.ArtifactExists, true, true, true)), 0,
      M.CompletionState(artifactCond, true, true, 0));

    var machineCond := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.MachineCondition, 4)),
      7, 0, M.MachineCondition, 4);
    Row("C4_24_TRANSCRIPT_NOT_MACHINE_EVIDENCE", fresh0, 0, machineCond, false, 0,
      M.CompletionState(machineCond, true, true, 0));

    var engCond := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.EngineeringObligation, 4)),
      7, 0, M.EngineeringObligation, 4);
    Row("C4_25_TRANSCRIPT_NOT_ENGINEERING_EVIDENCE", fresh0, 0, engCond, false, 0,
      M.CompletionState(engCond, true, true, 0));

    var unresolvedChild := M.CanSettle(
      M.SettleRequest(acceptedRef, M.AnswerDelivery, false, true, true));
    Row("C4_26_UNRESOLVED_CHILD", fresh0, 0, acceptedRef, unresolvedChild, 0,
      M.CompletionState(unresolvedChild, true, true, 0));

    var unauthorizedActor := M.CanSettle(
      M.SettleRequest(acceptedRef, M.AnswerDelivery, true, false, true));
    Row("C4_27_UNAUTHORIZED_ACTOR", fresh0, 0, acceptedRef, unauthorizedActor, 0,
      M.CompletionState(unauthorizedActor, true, true, 0));

    var inexactRevision := M.CanSettle(
      M.SettleRequest(acceptedRef, M.AnswerDelivery, true, true, false));
    Row("C4_28_INEXACT_REVISION", fresh0, 0, acceptedRef, inexactRevision, 0,
      M.CompletionState(inexactRevision, true, true, 0));

    // F05 — the applied completion-dead-end cause projection
    var appliedCause := M.CauseOf(
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true)));
    Row("C4_29_APPLIED_TWL_COMPLETION_DEAD_END", fresh0, 0, true, true, appliedCause,
      M.CompletionState(true, false, false, 0));

    var requestedOnly := M.CauseOf(M.Just(M.StopEvidence(M.NoStop, M.CompletionGate, true)));
    Row("C4_30_REQUESTED_ONLY_NOT_APPLIED", fresh0, 0, true, true, requestedOnly,
      M.CompletionState(true, true, false, 0));

    var wrongAuthority := M.CauseOf(
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.NoAuthority, true)));
    Row("C4_31_WRONG_STOP_AUTHORITY", fresh0, 0, true, true, wrongAuthority,
      M.CompletionState(true, true, false, 0));

    var noPrefix := M.CauseOf(
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, false)));
    Row("C4_32_MISSING_CANONICAL_PREFIX", fresh0, 0, true, true, noPrefix,
      M.CompletionState(true, true, false, 0));

    var unknownStop := M.CauseOf(M.Nothing);
    Row("C4_33_UNKNOWN_STOP_EVIDENCE", fresh0, 0, true, true, unknownStop,
      M.CompletionState(true, true, false, 0));

    var operatorCause := M.CauseOf(
      M.Just(M.StopEvidence(M.ExplicitAbortRequest, M.CompletionGate, true)));
    Row("C4_34_OPERATOR_INTERRUPTION", fresh0, 0, true, true, operatorCause,
      M.CompletionState(true, true, false, 0));

    var stagnationCause := M.CauseOf(
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.StagnationAuthority, true)));
    Row("C4_35_EXECUTION_STAGNATION", fresh0, 0, true, true, stagnationCause,
      M.CompletionState(true, true, false, 0));

    var priorConserved := M.ComposeCause(2,
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true)));
    Row("C4_36_PRIOR_CAUSE_CONSERVED", fresh0, 0, true, true, priorConserved,
      M.CompletionState(true, false, false, 0));

    // F06 — a stop never commits; C10 precedes and bounds publication
    Row("C4_37_STOP_NEVER_COMMITS", fresh0, 0, true, true, appliedCause,
      M.CompletionState(true, true, M.CommitSuccess(appliedCause, true), 0));

    Row("C4_38_C10_RELEASED_NOT_COMMITTED", fresh0, 0, true, true, 0,
      M.CompletionState(true, true, false, 0));

    Row("C4_39_UNSETTLED_NO_C10", fresh0, 0, false, false, 0,
      M.CompletionState(false, true, false, 0));

    Row("C4_40_QUALIFICATION_UNSATISFIED_NO_C10", fresh0, 0, true, true, 0,
      M.CompletionState(true, false, true, 0));

    // F07 — paired optional-telemetry dispositions over the same authority inputs
    TelemetryRow("C4_41_TELEMETRY_ORDINARY_ANSWER",
      M.AuthorityInputs(nothing, M.Nothing, M.FreshInitiation, M.AnswerDelivery, true, true));
    TelemetryRow("C4_42_TELEMETRY_ENGINEERING",
      M.AuthorityInputs(M.Request(M.Nothing, true), M.Nothing, M.FreshInitiation,
        M.AnswerDelivery, false, false));
    TelemetryRow("C4_43_TELEMETRY_RESTORED_SCOPE",
      M.AuthorityInputs(M.Request(M.Nothing, true), M.Just(Eng()), M.RestoreOrReattach,
        M.AnswerDelivery, true, true));
  }
}
