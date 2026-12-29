// ACT-CLINEMM-TWL-TAC-01-C4 (c4-correspondence) -- THE COMPILED ORACLE.
//
// This is an EXECUTABLE artifact: every field it prints is COMPUTED by the
// verified model functions (TwlTac01TaskApplicability). It contains no
// expected-value table. Tokens are the CANONICAL vocabulary frozen in
// twl-tac01.correspondence-roster.json so the independent production collector
// can emit the same shape.
//
// Run (compiled):  dafny build --target:py --output <dir> <this-file>
//                  python3 <dir>-py

include "twl-tac01.task-applicability-and-conversational-completion.dfy"

module TwlTac01CorrespondenceOracle {

  import M = TwlTac01TaskApplicability

  function KindToken(k: M.ScopeKind): string {
    if k == M.AnswerOnly then "ANSWER_ONLY"
    else if k == M.ReadOnly then "READ_ONLY"
    else if k == M.Engineering then "ENGINEERING"
    else "UNESTABLISHED"
  }

  function SourceToken(s: M.ScopeSource): string {
    if s == M.OperatorTaskScope then "operator_task_scope"
    else if s == M.HostTaskAuthorization then "host_task_authorization"
    else "unestablished_default"
  }

  // The model's CauseOf returns the numeric taxonomy; the production classifier
  // speaks the canonical tokens. This is the ONE serialisation mapping.
  function CauseToken(c: nat): string {
    if c == 1 then "operator_interruption"
    else if c == 2 then "execution_stagnation_exhausted"
    else if c == 3 then "completion_hold_dead_end"
    else "unavailable"
  }

  function KindOf(s: M.AppState): M.ApplicabilityDecision {
    if s.binding.Just? then s.binding.value.decision
    else M.ApplicabilityDecision(M.Unestablished, M.UnestablishedDefault)
  }

  function LiveToken(s: M.AppState): string {
    if s.binding.Just? then "true" else "false"
  }

  function BoolToken(b: bool): string {
    if b then "true" else "false"
  }

  function CondToken(k: M.ConditionKind): string {
    if k == M.AnswerDelivery then "true" else "false"
  }

  method ScopeRow(id: string, d: M.ApplicabilityDecision) {
    print id,
      "|applicability=", KindToken(d.kind),
      "|source=", SourceToken(d.source),
      "|checks=", M.AutomaticChecks(d, 2),
      "\n";
  }

  method OwnershipRow(id: string, s: M.AppState) {
    var d := KindOf(s);
    print id,
      "|applicability=", KindToken(d.kind),
      "|source=", SourceToken(d.source),
      "|bindingLive=", LiveToken(s),
      "\n";
  }

  method AnswerRow(id: string, resolved: bool, conditionAuthorized: bool) {
    print id,
      "|answerResolved=", BoolToken(resolved),
      "|conditionAuthorized=", BoolToken(conditionAuthorized),
      "\n";
  }

  method CauseRow(id: string, e: M.Maybe<M.StopEvidence>) {
    print id, "|cause=", CauseToken(M.CauseOf(e)), "\n";
  }

  function Obs(accepted: bool, nonempty: bool, current: bool, condition: M.ConditionKind,
               epoch: nat): M.AnswerObservation {
    M.AnswerObservation(7, accepted, nonempty, current, 0, condition, epoch)
  }

  function Eng(): M.ApplicabilityDecision {
    M.ApplicabilityDecision(M.Engineering, M.OperatorTaskScope)
  }

  method Main() {
    // ---- scope: the trusted per-request decision -------------------------
    var nothing := M.Request(M.Nothing, false);
    var fresh0 := M.Resolve(nothing);
    var answerOnly := M.Resolve(M.Request(M.Just(M.AnswerOnly), false));
    var readOnly := M.Resolve(M.Request(M.Just(M.ReadOnly), false));
    var opEng := M.Resolve(M.Request(M.Just(M.Engineering), false));
    var hostEng := M.Resolve(M.Request(M.Nothing, true));
    var unknownToken := M.Resolve(M.Request(M.Just(M.Unestablished), false));

    ScopeRow("C4_01_ORDINARY_NO_COMMAND", fresh0);
    ScopeRow("C4_02_EXPLICIT_ANSWER_ONLY", answerOnly);
    ScopeRow("C4_03_READ_ONLY_INQUIRY", readOnly);
    ScopeRow("C4_04_OPERATOR_ENGINEERING", opEng);
    ScopeRow("C4_05_HOST_ENGINEERING", hostEng);
    ScopeRow("C4_06_UNKNOWN_TOKEN", unknownToken);

    // E05 conflict: the operator's explicit choice governs; a host engineering
    // mandate overrides nothing.
    ScopeRow("C4_26_CONFLICT_ANSWER_ONLY_WITH_HOST_MANDATE",
      M.Resolve(M.Request(M.Just(M.AnswerOnly), true)));
    ScopeRow("C4_27_CONFLICT_READ_ONLY_WITH_HOST_MANDATE",
      M.Resolve(M.Request(M.Just(M.ReadOnly), true)));

    // ---- ownership: captured occurrence ownership -------------------------
    var s1 := M.Create(M.EmptyApp(), opEng);
    var s2 := M.Create(s1, fresh0);
    OwnershipRow("C4_07_ONE_GRANT_ONE_REQUEST", s2);

    var released := M.Release(s1, M.Just(M.Ownership(0, 1)));
    var recreated := M.Create(released, Eng());
    var staleOwner := M.Release(recreated, M.Just(M.Ownership(0, 1)));
    OwnershipRow("C4_08_STALE_EQUAL_VALUED_OWNER_RELEASE", staleOwner);

    var ownerless := M.Release(recreated, M.Nothing);
    OwnershipRow("C4_09_OWNERLESS_RELEASE", ownerless);

    var owned := M.Release(recreated, M.Live(recreated));
    OwnershipRow("C4_10_VALID_OWNED_RELEASE", owned);

    // ---- restore: fresh initiation vs restore ----------------------------
    var conserved := M.Restore(M.Just(Eng()), M.RestoreOrReattach, nothing);
    ScopeRow("C4_11_RESTORE_CONSERVES_SCOPE", conserved);

    var restoreMissing := M.Restore(M.Nothing, M.RestoreOrReattach, M.Request(M.Nothing, true));
    ScopeRow("C4_12_RESTORE_MISSING_FAILS_CLOSED", restoreMissing);

    var impossible := M.Restore(M.Just(M.ApplicabilityDecision(M.Engineering, M.UnestablishedDefault)),
      M.RestoreOrReattach, M.Request(M.Nothing, true));
    ScopeRow("C4_13_RESTORE_IMPOSSIBLE_KIND_SOURCE", impossible);

    var ownScope := M.Restore(M.Nothing, M.FreshInitiation, M.Request(M.Just(M.AnswerOnly), false));
    ScopeRow("C4_14_FRESH_NEW_OCCURRENCE_OWN_SCOPE", ownScope);

    // ---- answer: the accepted-answer occurrence reference ----------------
    var acceptedRef := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_15_ACCEPTED_DELIVERY", acceptedRef, CondToken(M.AnswerDelivery) == "true");

    var unaccepted := M.ResolveAnswerRef(M.Just(Obs(false, true, true, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_16_UNACCEPTED_INTERMEDIATE", unaccepted, CondToken(M.AnswerDelivery) == "true");

    var empty := M.ResolveAnswerRef(M.Just(Obs(true, false, true, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_17_EMPTY_ANSWER", empty, CondToken(M.AnswerDelivery) == "true");

    var superseded := M.ResolveAnswerRef(M.Just(Obs(true, true, false, M.AnswerDelivery, 4)),
      7, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_18_SUPERSEDED_CANDIDATE", superseded, CondToken(M.AnswerDelivery) == "true");

    var wrongEpoch := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 5)),
      7, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_19_WRONG_EPOCH", wrongEpoch, CondToken(M.AnswerDelivery) == "true");

    var wrongOccurrence := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 4)),
      8, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_20_WRONG_OCCURRENCE", wrongOccurrence, CondToken(M.AnswerDelivery) == "true");

    var foreignOwner := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.AnswerDelivery, 4)),
      7, 1, M.AnswerDelivery, 4);
    AnswerRow("C4_21_FOREIGN_OWNER", foreignOwner, CondToken(M.AnswerDelivery) == "true");

    var noCandidate := M.ResolveAnswerRef(M.Nothing, 7, 0, M.AnswerDelivery, 4);
    AnswerRow("C4_22_NO_CANDIDATE", noCandidate, CondToken(M.AnswerDelivery) == "true");

    var artifactCond := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.ArtifactExists, 4)),
      7, 0, M.ArtifactExists, 4);
    AnswerRow("C4_23_TRANSCRIPT_NOT_ARTIFACT_EVIDENCE", artifactCond,
      CondToken(M.ArtifactExists) == "true");

    var machineCond := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.MachineCondition, 4)),
      7, 0, M.MachineCondition, 4);
    AnswerRow("C4_24_TRANSCRIPT_NOT_MACHINE_EVIDENCE", machineCond,
      CondToken(M.MachineCondition) == "true");

    var engCond := M.ResolveAnswerRef(M.Just(Obs(true, true, true, M.EngineeringObligation, 4)),
      7, 0, M.EngineeringObligation, 4);
    AnswerRow("C4_25_TRANSCRIPT_NOT_ENGINEERING_EVIDENCE", engCond,
      CondToken(M.EngineeringObligation) == "true");

    // ---- cause: the applied completion-dead-end projection ---------------
    CauseRow("C4_29_APPLIED_TWL_COMPLETION_DEAD_END",
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true)));

    CauseRow("C4_30_REQUESTED_ONLY_NOT_APPLIED",
      M.Just(M.StopEvidence(M.NoStop, M.CompletionGate, true)));

    CauseRow("C4_31_WRONG_STOP_AUTHORITY",
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.NoAuthority, true)));

    CauseRow("C4_32_MISSING_CANONICAL_PREFIX",
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, false)));

    CauseRow("C4_33_UNKNOWN_STOP_EVIDENCE", M.Nothing);

    CauseRow("C4_34_OPERATOR_INTERRUPTION",
      M.Just(M.StopEvidence(M.ExplicitAbortRequest, M.CompletionGate, true)));

    CauseRow("C4_35_EXECUTION_STAGNATION",
      M.Just(M.StopEvidence(M.RuntimeControlledStop, M.StagnationAuthority, true)));
  }
}
