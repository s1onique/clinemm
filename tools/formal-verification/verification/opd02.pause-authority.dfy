// ACT-CLINEMM-OPD-02 — TOTAL TYPED PAUSE AUTHORITY (W4 Dafny model).
//
// A BOUNDED abstract model of the classification kernel repaired by this ACT:
// the compiled Elm `Policy.decide : Facts -> PauseDiagnosis` kernel invoked
// SYNCHRONOUSLY by the host adapter (`buildPauseAuthorityFacts` +
// `classifyPauseAuthority`) at the ATOMIC `TurnStateTracker.setWithWriter`
// publication boundary, plus the two consumer-side rules that read it.
//
// It models ONLY the closed classification / identity-binding / selection
// kernel. Side effects (storage, transport, React) are outside the model.
//
// SOURCE CORRESPONDENCE (executable — see opd02.formal-verify.ts):
//   Writer            <- the closed `resumable` writer roster
//                        (apps/vscode/src/sdk/turn-phase-contract.ts -> resumable)
//   HoldToken         <- Policy.elm holdReasonOf
//   EvidenceState     <- buildPauseAuthorityFacts (turn-abort-origin.ts)
//   AppliedEvidence   <- retained applied terminal + declared decision facts
//   Decide            <- Policy.elm decide
//   DecideApplied     <- Policy.elm decideApplied
//   DecideRuntimeHook <- Policy.elm decideRuntimeHook
//   Lookup/Acquire    <- lookupSnapshotsForOccurrence
//   SelectReason      <- webview-ui pause-reason-selection.ts
//                        selectSelectedPauseReason
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Every lemma is derived from the
// definitions below, not restated constants. Adversarial mutants live in
// verification/mutants/opd02_m*.dfy and are EXPECTED to fail verification.

module Opd02PauseAuthority {

  // ------------------------------------------------------------------
  // 1. Closed vocabularies (mirror Domain.elm exactly).
  // ------------------------------------------------------------------
  datatype HoldReason =
    | HoldSuppressOriginatingCompletion
    | HoldUnresolvedContainmentFailure
    | HoldOwnerStillRunning
    | HoldHeldObligation
    | HoldOutstandingAutonomousWork
    | HoldNone
    | HoldUnrecognized

  datatype PauseCause =
    | OperatorInterruption
    | ModeSwitch
    | ContainmentHold
    | CompletionBarrierHold(hold: HoldReason)
    | StagnationRecoveryExhausted
    | StagnationReconnaissanceExhausted
    | StagnationRecoveryUndelivered
    | BoundedRecoveryExhausted
    | ObservationCapacityExhausted
    | CompletionHoldDeadEnd
    | TwlControlPlaneBoundExhausted
    | TwlWorkPlaneAdmissionDenied
    | OperatorCancellation

  datatype PauseIntegrityFault =
    | MissingExpectedOccurrence
    | NoMatchingAppliedTerminal
    | AmbiguousAppliedTerminal
    | UnrecognizedProducerToken
    | PublicationIdentityMismatch
    | KernelExecutionFailure

  // A diagnosis is TOTAL: there is NO generic `unavailable`/`unknown`
  // constructor a valid producer could select.
  datatype PauseDiagnosis =
    | Caused(cause: PauseCause)
    | RestoredLegacyInterruptedTask
    | DiagnosisIntegrityFault(fault: PauseIntegrityFault)

  // ------------------------------------------------------------------
  // 2. Closed producer identity set: the seven reachable `resumable`
  //    writers of turn-phase-contract.ts plus "any other token".
  // ------------------------------------------------------------------
  datatype Writer =
    | WControllerCancelTask
    | WTaskControlCancelNoActiveSession
    | WModeCoordinatorModeSwitchResumable
    | WTurnCompleteContainmentFailedResumable
    | WBcbHoldResumable
    | WTaskControlResumableAsk
    | WTurnCompleteInterruptedResumable
    | WOtherToken

  // The canonical hold-reason token the COMMITTING route asserted.
  // `HtUnrecognized` stands for ABSENT or any token outside the vocabulary.
  datatype HoldToken =
    | HtSuppressOriginatingCompletion
    | HtUnresolvedContainmentFailure
    | HtOwnerStillRunning
    | HtHeldObligation
    | HtOutstandingAutonomousWork
    | HtNone
    | HtUnrecognized

  function HoldReasonOf(t: HoldToken): HoldReason
  {
    if t == HtSuppressOriginatingCompletion then HoldSuppressOriginatingCompletion
    else if t == HtUnresolvedContainmentFailure then HoldUnresolvedContainmentFailure
    else if t == HtOwnerStillRunning then HoldOwnerStillRunning
    else if t == HtHeldObligation then HoldHeldObligation
    else if t == HtOutstandingAutonomousWork then HoldOutstandingAutonomousWork
    else if t == HtNone then HoldNone
    else HoldUnrecognized
  }

  // ------------------------------------------------------------------
  // 3. Applied-stop evidence vocabulary (Maybe String fields mirrored
  //    with explicit ABSENT constructors; an out-of-vocabulary string is
  //    the `Other*` constructor).
  // ------------------------------------------------------------------
  datatype StatusField = SfAborted | SfOtherStatus | SfStatusAbsent

  datatype OutcomeField = OfApplied | OfOtherOutcome | OfOutcomeAbsent

  datatype Origin =
    | OExplicitAbortRequest
    | ORuntimeControlledStop
    | OOtherOrigin
    | OOriginAbsent

  datatype Authority =
    | ATerminalAuthority
    | ABoundedRecoveryLatch
    | AObservationCapacity
    | ACompletionGate
    | ARuntimeHook
    | AOtherAuthority
    | AAuthorityAbsent

  datatype StopReason =
    | RStagnationRecoveryExhausted
    | RStagnationReconnaissanceExhausted
    | RStagnationRecoveryUndelivered
    | ROperatorCancellation
    | RBoundedRecoveryExhausted
    | RObservationCapacityExhausted
    | RCompletionHoldDeadEnd
    | RTwlCompletionHoldDeadEndDetail
    | RTwlWorkPlaneAdmissionDenied
    | RTwlWorkPlaneAdmissionDeniedDetail
    | RTwlControlPlaneBoundExhausted
    | RTwlControlPlaneBoundNoItem
    | RTwlControlPlaneBoundNoSuccessor
    | ROtherReason
    | RReasonAbsent

  datatype AppliedEvidence = AppliedEvidence(
    status: StatusField,
    outcome: OutcomeField,
    origin: Origin,
    authority: Authority,
    reason: StopReason
  )

  datatype EvidenceState =
    | EvidenceIdentityMissing
    | EvidenceNone
    | EvidenceAmbiguous
    | EvidenceUnique(evidence: AppliedEvidence)

  // ------------------------------------------------------------------
  // 4. The classification kernel (mirrors Policy.elm).
  // ------------------------------------------------------------------
  function IsCompletionHoldDeadEnd(r: StopReason): bool
  {
    r == RCompletionHoldDeadEnd || r == RTwlCompletionHoldDeadEndDetail
  }

  function DecideTerminalAuthority(r: StopReason): PauseDiagnosis
  {
    if r == RStagnationRecoveryExhausted then Caused(StagnationRecoveryExhausted)
    else if r == RStagnationReconnaissanceExhausted then Caused(StagnationReconnaissanceExhausted)
    else if r == RStagnationRecoveryUndelivered then Caused(StagnationRecoveryUndelivered)
    else if r == ROperatorCancellation then Caused(OperatorCancellation)
    else DiagnosisIntegrityFault(UnrecognizedProducerToken)
  }

  function DecideRuntimeHook(r: StopReason): PauseDiagnosis
  {
    if r == RTwlWorkPlaneAdmissionDenied || r == RTwlWorkPlaneAdmissionDeniedDetail then
      Caused(TwlWorkPlaneAdmissionDenied)
    else if
      r == RTwlControlPlaneBoundExhausted
        || r == RTwlControlPlaneBoundNoItem
        || r == RTwlControlPlaneBoundNoSuccessor
    then
      Caused(TwlControlPlaneBoundExhausted)
    else if r == RTwlCompletionHoldDeadEndDetail then
      Caused(CompletionHoldDeadEnd)
    else
      DiagnosisIntegrityFault(UnrecognizedProducerToken)
  }

  // The (origin, authority, reason) triple decides an applied stop. A REQUEST
  // alone never reaches here — `DecideApplied` requires the terminal
  // APPLICATION facts (aborted + applied) BEFORE any triple is consulted.
  function DecideTriple(origin: Origin, authority: Authority, r: StopReason): PauseDiagnosis
  {
    if origin == OExplicitAbortRequest then
      Caused(OperatorInterruption)
    else if origin == ORuntimeControlledStop then
      if r == RReasonAbsent then
        DiagnosisIntegrityFault(UnrecognizedProducerToken)
      else if authority == ATerminalAuthority then
        DecideTerminalAuthority(r)
      else if authority == ABoundedRecoveryLatch then
        if r == RBoundedRecoveryExhausted then Caused(BoundedRecoveryExhausted)
        else DiagnosisIntegrityFault(UnrecognizedProducerToken)
      else if authority == AObservationCapacity then
        if r == RObservationCapacityExhausted then Caused(ObservationCapacityExhausted)
        else DiagnosisIntegrityFault(UnrecognizedProducerToken)
      else if authority == ACompletionGate then
        if IsCompletionHoldDeadEnd(r) then Caused(CompletionHoldDeadEnd)
        else DiagnosisIntegrityFault(UnrecognizedProducerToken)
      else if authority == ARuntimeHook then
        DecideRuntimeHook(r)
      else
        DiagnosisIntegrityFault(UnrecognizedProducerToken)
    else
      DiagnosisIntegrityFault(UnrecognizedProducerToken)
  }

  function DecideApplied(ev: AppliedEvidence): PauseDiagnosis
  {
    if ev.status != SfAborted then
      DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    else if ev.outcome != OfApplied then
      DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    else
      DecideTriple(ev.origin, ev.authority, ev.reason)
  }

  function DecideRuntime(ev: EvidenceState): PauseDiagnosis
  {
    match ev
    case EvidenceIdentityMissing => DiagnosisIntegrityFault(MissingExpectedOccurrence)
    case EvidenceNone => DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    case EvidenceAmbiguous => DiagnosisIntegrityFault(AmbiguousAppliedTerminal)
    case EvidenceUnique(inner) => DecideApplied(inner)
  }

  function Decide(writer: Writer, hold: HoldToken, evidence: EvidenceState): PauseDiagnosis
  {
    match writer
    case WControllerCancelTask => Caused(OperatorInterruption)
    case WTaskControlCancelNoActiveSession => Caused(OperatorInterruption)
    case WModeCoordinatorModeSwitchResumable => Caused(ModeSwitch)
    case WTurnCompleteContainmentFailedResumable => Caused(ContainmentHold)
    case WBcbHoldResumable => Caused(CompletionBarrierHold(HoldReasonOf(hold)))
    case WTaskControlResumableAsk => RestoredLegacyInterruptedTask
    case WTurnCompleteInterruptedResumable => DecideRuntime(evidence)
    case WOtherToken => DiagnosisIntegrityFault(UnrecognizedProducerToken)
  }

  // ------------------------------------------------------------------
  // 5. Identity-bound evidence acquisition (mirrors
  //    lookupSnapshotsForOccurrence + buildPauseAuthorityFacts).
  //
  //    A retained snapshot is bound ONLY when BOTH its own session AND its
  //    own execution occurrence EQUAL the EXPECTED identity supplied
  //    independently by the accepted transition. Two matching records make
  //    the binding AMBIGUOUS; a missing expected occurrence binds NOTHING.
  // ------------------------------------------------------------------
  type SessionId = nat
  type OccurrenceId = nat

  datatype RetainedSnapshot = RetainedSnapshot(
    session: SessionId,
    occurrence: OccurrenceId,
    evidence: AppliedEvidence
  )

  function MatchCount(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): nat
    decreases |snaps|
  {
    if |snaps| == 0 then 0
    else
      (if snaps[0].session == s && snaps[0].occurrence == o then 1 else 0)
        + MatchCount(snaps[1..], s, o)
  }

  function FirstMatch(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): RetainedSnapshot
    requires MatchCount(snaps, s, o) > 0
    decreases |snaps|
  {
    if snaps[0].session == s && snaps[0].occurrence == o then snaps[0]
    else FirstMatch(snaps[1..], s, o)
  }

  function AcquireEvidence(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): EvidenceState
  {
    if MatchCount(snaps, s, o) == 0 then EvidenceNone
    else if MatchCount(snaps, s, o) == 1 then EvidenceUnique(FirstMatch(snaps, s, o).evidence)
    else EvidenceAmbiguous
  }

  datatype OptOccurrence = NoExpectedOccurrence | ExpectedOccurrence(id: OccurrenceId)

  function AcquireForRuntime(expected: OptOccurrence, snaps: seq<RetainedSnapshot>, s: SessionId): EvidenceState
  {
    match expected
    case NoExpectedOccurrence => EvidenceIdentityMissing
    case ExpectedOccurrence(o) => AcquireEvidence(snaps, s, o)
  }

  // The COMPLETE host entry: the adapter acquires evidence ONLY for the
  // accepted runtime-interruption writer; every host-owned route carries
  // the closed `identity_missing` state (which its writer identity ignores).
  function Resolve(
    writer: Writer,
    hold: HoldToken,
    expected: OptOccurrence,
    snaps: seq<RetainedSnapshot>,
    s: SessionId
  ): PauseDiagnosis
  {
    if writer == WTurnCompleteInterruptedResumable then
      Decide(writer, hold, AcquireForRuntime(expected, snaps, s))
    else
      Decide(writer, hold, EvidenceIdentityMissing)
  }

  // ------------------------------------------------------------------
  // 6. Consumer-side selection (mirrors selectSelectedPauseReason).
  //
  //    The diagnosis is used ONLY when the reason carrier and the SELECTED
  //    publication projection share the SAME committed sequence. On any
  //    disagreement the surfaces keep the selected phase and render the
  //    SPECIFIC `publication_identity_mismatch` fault — never a borrowed
  //    foreign reason, never the generic phrase.
  // ------------------------------------------------------------------
  type SeqNo = nat

  function SelectDiagnosis(selectedSeq: SeqNo, carrierSeq: SeqNo, d: PauseDiagnosis): PauseDiagnosis
  {
    if selectedSeq == carrierSeq then d
    else DiagnosisIntegrityFault(PublicationIdentityMismatch)
  }

  // ------------------------------------------------------------------
  // 7. Published phase: a NON-resumable publication carries NO diagnosis.
  // ------------------------------------------------------------------
  datatype PublishedPhase =
    | ActiveOrTerminal
    | Resumable(diagnosis: PauseDiagnosis)

  function CarriesDiagnosis(p: PublishedPhase): bool
  {
    match p
    case ActiveOrTerminal => false
    case Resumable(_) => true
  }

  // Diagnostic projection NEVER changes the lifecycle phase: the phase is a
  // separate authority and is invariant under classification.
  datatype LifecyclePhase = PhaseActive | PhaseResumable | PhaseCompleted

  function ResumeEligible(phase: LifecyclePhase): bool
  {
    phase == PhaseResumable
  }

  // ------------------------------------------------------------------
  // 8. T1 — TOTALITY: every writer yields a CLOSED diagnosis. There is no
  //    generic/bottom outcome, and every host-owned writer's diagnosis is
  //    decided by its own identity alone (independent of the evidence).
  // ------------------------------------------------------------------
  lemma T1_Totality(w: Writer, h: HoldToken, e: EvidenceState)
    ensures Decide(w, h, e).Caused? || Decide(w, h, e).RestoredLegacyInterruptedTask? ||
            Decide(w, h, e).DiagnosisIntegrityFault?
  { }

  lemma T1_HostOwnedIdentityDecides(w: Writer, h: HoldToken, e1: EvidenceState, e2: EvidenceState)
    requires w != WTurnCompleteInterruptedResumable
    ensures Decide(w, h, e1) == Decide(w, h, e2)
  { }

  lemma T1_OperatorCancel(h: HoldToken, e: EvidenceState)
    ensures Decide(WControllerCancelTask, h, e) == Caused(OperatorInterruption)
    ensures Decide(WTaskControlCancelNoActiveSession, h, e) == Caused(OperatorInterruption)
  { }

  lemma T1_ModeSwitch(h: HoldToken, e: EvidenceState)
    ensures Decide(WModeCoordinatorModeSwitchResumable, h, e) == Caused(ModeSwitch)
  { }

  lemma T1_ContainmentHold(h: HoldToken, e: EvidenceState)
    ensures Decide(WTurnCompleteContainmentFailedResumable, h, e) == Caused(ContainmentHold)
  { }

  lemma T1_CompletionBarrierHoldCarriesReason(h: HoldToken, e: EvidenceState)
    ensures Decide(WBcbHoldResumable, h, e) == Caused(CompletionBarrierHold(HoldReasonOf(h)))
  { }

  lemma T1_LegacyRestore(h: HoldToken, e: EvidenceState)
    ensures Decide(WTaskControlResumableAsk, h, e) == RestoredLegacyInterruptedTask
  { }

  lemma T1_UnrecognizedWriterIsFault(h: HoldToken, e: EvidenceState)
    ensures Decide(WOtherToken, h, e) == DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }

  // ------------------------------------------------------------------
  // 9. T2 — HOLD REASON CONSERVATION: every reachable canonical hold token
  //    maps to its OWN distinct HoldReason; no two collapse together and
  //    an absent/unknown token is explicitly `HoldUnrecognized`.
  // ------------------------------------------------------------------
  lemma T2_HoldReasonDistinct()
    ensures HoldReasonOf(HtSuppressOriginatingCompletion) == HoldSuppressOriginatingCompletion
    ensures HoldReasonOf(HtUnresolvedContainmentFailure) == HoldUnresolvedContainmentFailure
    ensures HoldReasonOf(HtOwnerStillRunning) == HoldOwnerStillRunning
    ensures HoldReasonOf(HtHeldObligation) == HoldHeldObligation
    ensures HoldReasonOf(HtOutstandingAutonomousWork) == HoldOutstandingAutonomousWork
    ensures HoldReasonOf(HtNone) == HoldNone
    ensures HoldReasonOf(HtUnrecognized) == HoldUnrecognized
  { }

  // ------------------------------------------------------------------
  // 10. T3 — APPLIED-STOP SOUNDNESS.
  //     A cause from the runtime interruption route requires the terminal
  //     APPLICATION facts: `aborted` AND `applied`. A request-only record,
  //     a `not_applied` outcome, a generic abnormal termination and an
  //     absent outcome can NEVER yield a cause — each is the SPECIFIC
  //     `no_matching_applied_terminal` fault.
  // ------------------------------------------------------------------
  lemma T3_NotAppliedNoCause(ev: AppliedEvidence)
    requires ev.outcome != OfApplied
    ensures DecideApplied(ev) == DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  { }

  lemma T3_NotAbortedNoCause(ev: AppliedEvidence)
    requires ev.status != SfAborted
    ensures DecideApplied(ev) == DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  { }

  lemma T3_RequestOnlyNoCause(o: Origin, a: Authority, r: StopReason)
    ensures DecideApplied(AppliedEvidence(SfAborted, OfOtherOutcome, o, a, r)) ==
            DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    ensures DecideApplied(AppliedEvidence(SfAborted, OfOutcomeAbsent, o, a, r)) ==
            DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  { }

  lemma T3_RuntimeCauseNeedsApplication(h: HoldToken, ev: EvidenceState)
    requires DecideRuntime(ev).Caused?
    ensures ev.EvidenceUnique? && ev.evidence.status == SfAborted && ev.evidence.outcome == OfApplied
  { }

  // ------------------------------------------------------------------
  // 11. T4 — OCCURRENCE / OWNER ISOLATION.
  //     A retained snapshot binds ONLY when BOTH the session AND the
  //     occurrence EQUAL the expected identity the accepted transition
  //     supplied INDEPENDENTLY. A foreign record never binds; two matching
  //     records are AMBIGUOUS; a missing expected occurrence binds nothing.
  // ------------------------------------------------------------------
  lemma T4_PositiveCountHasWitness(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    ensures MatchCount(snaps, s, o) > 0 ==>
      exists i :: 0 <= i < |snaps| && snaps[i].session == s && snaps[i].occurrence == o
  {
    if |snaps| > 0 && MatchCount(snaps, s, o) > 0 {
      if !(snaps[0].session == s && snaps[0].occurrence == o) {
        T4_PositiveCountHasWitness(snaps[1..], s, o);
      }
    }
  }

  lemma T4_ForeignNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidence(snaps, s, o) == EvidenceNone
  {
    T4_PositiveCountHasWitness(snaps, s, o);
  }

  lemma T4_FirstMatchIsMatching(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires MatchCount(snaps, s, o) > 0
    ensures FirstMatch(snaps, s, o).session == s
    ensures FirstMatch(snaps, s, o).occurrence == o
    ensures FirstMatch(snaps, s, o) in snaps
  {
    if snaps[0].session == s && snaps[0].occurrence == o {
      assert FirstMatch(snaps, s, o) == snaps[0];
    } else {
      T4_FirstMatchIsMatching(snaps[1..], s, o);
    }
  }

  lemma T4_UniqueBindingIsExact(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId,
                                e: AppliedEvidence)
    requires AcquireEvidence(snaps, s, o) == EvidenceUnique(e)
    ensures MatchCount(snaps, s, o) == 1
    ensures exists i :: 0 <= i < |snaps| && snaps[i].session == s && snaps[i].occurrence == o
    ensures forall i :: 0 <= i < |snaps| ==>
      (snaps[i].session == s && snaps[i].occurrence == o) ==> snaps[i].evidence == e
  {
    T4_PositiveCountHasWitness(snaps, s, o);
    T4_FirstMatchIsMatching(snaps, s, o);
    var fm := FirstMatch(snaps, s, o);
    assert fm in snaps;
    var k :| 0 <= k < |snaps| && snaps[k] == fm;
    forall i | 0 <= i < |snaps| && snaps[i].session == s && snaps[i].occurrence == o
      ensures snaps[i].evidence == e
    {
      if i != k {
        T4_TwoMatchesCount(snaps, s, o, i, k);
        assert false;
      } else {
        assert snaps[i] == fm;
        assert fm.evidence == e;
      }
    }
  }

  lemma T4_TwoMatchesAmbiguous(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId,
                               i: int, j: int)
    requires 0 <= i < |snaps| && 0 <= j < |snaps| && i != j
    requires snaps[i].session == s && snaps[i].occurrence == o
    requires snaps[j].session == s && snaps[j].occurrence == o
    ensures MatchCount(snaps, s, o) >= 2
    ensures AcquireEvidence(snaps, s, o) == EvidenceAmbiguous
  {
    T4_TwoMatchesCount(snaps, s, o, i, j);
  }

  lemma T4_TwoMatchesCount(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId,
                           i: int, j: int)
    requires 0 <= i < |snaps| && 0 <= j < |snaps| && i != j
    requires snaps[i].session == s && snaps[i].occurrence == o
    requires snaps[j].session == s && snaps[j].occurrence == o
    ensures MatchCount(snaps, s, o) >= 2
  {
    if i == 0 || j == 0 {
      var k := if i == 0 then j else i;
      T4_MatchAtLeastOne(snaps[1..], s, o, k - 1);
    } else {
      T4_TwoMatchesCount(snaps[1..], s, o, i - 1, j - 1);
    }
  }

  lemma T4_MatchAtLeastOne(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId, i: int)
    requires 0 <= i < |snaps|
    requires snaps[i].session == s && snaps[i].occurrence == o
    ensures MatchCount(snaps, s, o) >= 1
  {
    if i > 0 {
      T4_MatchAtLeastOne(snaps[1..], s, o, i - 1);
    }
  }

  lemma T4_NoExpectedOccurrenceBindsNothing(expected: OptOccurrence)
    requires expected == NoExpectedOccurrence
    ensures AcquireForRuntime(expected, [], 0) == EvidenceIdentityMissing
  { }

  // ------------------------------------------------------------------
  // 12. T5 — SELECTION COHERENCE.
  // ------------------------------------------------------------------
  lemma T5_MatchSelectsDiagnosis(sq: SeqNo, d: PauseDiagnosis)
    ensures SelectDiagnosis(sq, sq, d) == d
  { }

  lemma T5_MismatchIsSpecificFault(sel: SeqNo, car: SeqNo, d: PauseDiagnosis)
    requires sel != car
    ensures SelectDiagnosis(sel, car, d) == DiagnosisIntegrityFault(PublicationIdentityMismatch)
  { }

  // ------------------------------------------------------------------
  // 13. T6 — NON-RESUMABLE CARRIES NO DIAGNOSIS.
  // ------------------------------------------------------------------
  lemma T6_NonResumableHasNoDiagnosis()
    ensures !CarriesDiagnosis(ActiveOrTerminal)
    ensures forall d :: CarriesDiagnosis(Resumable(d))
  { }

  // ------------------------------------------------------------------
  // 14. T7 — NO RECOVERY AUTHORITY FROM DIAGNOSIS.
  //     Recovery authorization depends on the lifecycle PHASE only: a
  //     diagnosis (a cause, a restoration or an integrity fault) can never
  //     change it, and a non-resumable phase is never recovery-eligible.
  // ------------------------------------------------------------------
  function RecoveryAuthorized(phase: LifecyclePhase, d: PauseDiagnosis): bool
  {
    ResumeEligible(phase)
  }

  lemma T7_DiagnosisCannotChangeRecoveryAuthority(phase: LifecyclePhase, d1: PauseDiagnosis,
                                                  d2: PauseDiagnosis)
    ensures RecoveryAuthorized(phase, d1) == RecoveryAuthorized(phase, d2)
  { }

  lemma T7_NonResumablePhaseNeverAuthorizes(phase: LifecyclePhase, d: PauseDiagnosis)
    requires phase != PhaseResumable
    ensures !RecoveryAuthorized(phase, d)
  { }

  // ------------------------------------------------------------------
  // 15. T8 — STRICT FAIL-CLOSED WIRE DECODE (mirrors
  //     decodePauseAuthorityOutbound): an out-of-vocabulary outbound shape
  //     is the explicit `kernel_execution_failure` fault, never a guessed
  //     cause; an empty cause token likewise.
  // ------------------------------------------------------------------
  datatype WireShape =
    | WireCaused(cause: PauseCause)
    | WireRestored
    | WireFault(fault: PauseIntegrityFault)
    | WireUnknownShape
    | WireEmptyCauseToken

  function DecodeWire(w: WireShape): PauseDiagnosis
  {
    match w
    case WireCaused(c) => Caused(c)
    case WireRestored => RestoredLegacyInterruptedTask
    case WireFault(f) => DiagnosisIntegrityFault(f)
    case WireUnknownShape => DiagnosisIntegrityFault(KernelExecutionFailure)
    case WireEmptyCauseToken => DiagnosisIntegrityFault(KernelExecutionFailure)
  }

  lemma T8_UnknownWireShapeIsKernelFailure()
    ensures DecodeWire(WireUnknownShape) == DiagnosisIntegrityFault(KernelExecutionFailure)
    ensures DecodeWire(WireEmptyCauseToken) == DiagnosisIntegrityFault(KernelExecutionFailure)
  { }

  lemma T8_DecodedCauseEqualsEncodedCause(c: PauseCause)
    ensures DecodeWire(WireCaused(c)) == Caused(c)
  { }

  // ------------------------------------------------------------------
  // 16. T9 — BOUNDED DETAIL VOCABULARY.
  //     The projected detail is drawn ONLY from closed constructors; there
  //     is no constructor that can carry raw prose, a command or a path.
  // ------------------------------------------------------------------
  datatype PauseDetail =
    | DetailNone
    | DetailOperator
    | DetailModeSwitch
    | DetailContainment
    | DetailCompletionBarrierHold
    | DetailStagnationRecovery
    | DetailStagnationReconnaissance
    | DetailStagnationUndelivered
    | DetailBoundedRecovery
    | DetailObservationCapacity
    | DetailCompletionHoldDeadEnd
    | DetailTwlWorkPlane
    | DetailTwlControlPlane
    | DetailLegacyRestore
    | DetailIntegrityFault

  function DetailOf(d: PauseDiagnosis): PauseDetail
  {
    match d
    case DiagnosisIntegrityFault(_) => DetailIntegrityFault
    case RestoredLegacyInterruptedTask => DetailLegacyRestore
    case Caused(c) =>
      match c
      case OperatorInterruption => DetailOperator
      case ModeSwitch => DetailModeSwitch
      case ContainmentHold => DetailContainment
      case CompletionBarrierHold(_) => DetailCompletionBarrierHold
      case StagnationRecoveryExhausted => DetailStagnationRecovery
      case StagnationReconnaissanceExhausted => DetailStagnationReconnaissance
      case StagnationRecoveryUndelivered => DetailStagnationUndelivered
      case BoundedRecoveryExhausted => DetailBoundedRecovery
      case ObservationCapacityExhausted => DetailObservationCapacity
      case CompletionHoldDeadEnd => DetailCompletionHoldDeadEnd
      case TwlControlPlaneBoundExhausted => DetailTwlControlPlane
      case TwlWorkPlaneAdmissionDenied => DetailTwlWorkPlane
      case OperatorCancellation => DetailOperator
  }

  // Every diagnosis projects to a CLOSED detail constructor (the datatype has
  // no prose-carrying constructor, so this holds by construction).
  lemma T9_DetailIsClosed(d: PauseDiagnosis)
    ensures DetailOf(d) == DetailNone
      || DetailOf(d) == DetailOperator
      || DetailOf(d) == DetailModeSwitch
      || DetailOf(d) == DetailContainment
      || DetailOf(d) == DetailCompletionBarrierHold
      || DetailOf(d) == DetailStagnationRecovery
      || DetailOf(d) == DetailStagnationReconnaissance
      || DetailOf(d) == DetailStagnationUndelivered
      || DetailOf(d) == DetailBoundedRecovery
      || DetailOf(d) == DetailObservationCapacity
      || DetailOf(d) == DetailCompletionHoldDeadEnd
      || DetailOf(d) == DetailTwlWorkPlane
      || DetailOf(d) == DetailTwlControlPlane
      || DetailOf(d) == DetailLegacyRestore
      || DetailOf(d) == DetailIntegrityFault
  { }
  // ------------------------------------------------------------------
  // 17. T10 — ADMITTED TRIPLE PINS.
  //
  // WHY THESE PINS EXIST (established by the W4 mutant campaign, not by
  // assumption): the T1 totality lemmas pin each WRITER to its cause, but
  // nothing pinned the admitted (origin, authority, reason) TABLE. A mutant
  // that DROPPED a reachable runtime cause (e.g. mapped reconnaissance
  // exhaustion to a fault) or MERGED two independently meaningful causes
  // still satisfied totality/soundness. These pins make a dropped or
  // conflated cause a verification failure.
  // ------------------------------------------------------------------
  lemma T10_AdmittedTriplePins()
    ensures DecideTriple(OExplicitAbortRequest, AAuthorityAbsent, RReasonAbsent) ==
            Caused(OperatorInterruption)
    ensures DecideTriple(ORuntimeControlledStop, ATerminalAuthority, RStagnationRecoveryExhausted) ==
            Caused(StagnationRecoveryExhausted)
    ensures DecideTriple(ORuntimeControlledStop, ATerminalAuthority, RStagnationReconnaissanceExhausted) ==
            Caused(StagnationReconnaissanceExhausted)
    ensures DecideTriple(ORuntimeControlledStop, ATerminalAuthority, RStagnationRecoveryUndelivered) ==
            Caused(StagnationRecoveryUndelivered)
    ensures DecideTriple(ORuntimeControlledStop, ATerminalAuthority, ROperatorCancellation) ==
            Caused(OperatorCancellation)
    ensures DecideTriple(ORuntimeControlledStop, ABoundedRecoveryLatch, RBoundedRecoveryExhausted) ==
            Caused(BoundedRecoveryExhausted)
    ensures DecideTriple(ORuntimeControlledStop, AObservationCapacity, RObservationCapacityExhausted) ==
            Caused(ObservationCapacityExhausted)
    ensures DecideTriple(ORuntimeControlledStop, ACompletionGate, RCompletionHoldDeadEnd) ==
            Caused(CompletionHoldDeadEnd)
    ensures DecideTriple(ORuntimeControlledStop, ACompletionGate, RTwlCompletionHoldDeadEndDetail) ==
            Caused(CompletionHoldDeadEnd)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RTwlWorkPlaneAdmissionDenied) ==
            Caused(TwlWorkPlaneAdmissionDenied)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RTwlWorkPlaneAdmissionDeniedDetail) ==
            Caused(TwlWorkPlaneAdmissionDenied)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RTwlControlPlaneBoundExhausted) ==
            Caused(TwlControlPlaneBoundExhausted)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RTwlControlPlaneBoundNoItem) ==
            Caused(TwlControlPlaneBoundExhausted)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RTwlControlPlaneBoundNoSuccessor) ==
            Caused(TwlControlPlaneBoundExhausted)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RTwlCompletionHoldDeadEndDetail) ==
            Caused(CompletionHoldDeadEnd)
  { }

  // Independently meaningful causes are DISTINCT diagnoses — no two are
  // folded together (the discriminator the "map two causes together" mutant
  // attacks).
  lemma T10_IndependentCausesAreDistinct()
    ensures Caused(StagnationRecoveryExhausted) != Caused(StagnationReconnaissanceExhausted)
    ensures Caused(StagnationReconnaissanceExhausted) != Caused(StagnationRecoveryUndelivered)
    ensures Caused(StagnationRecoveryUndelivered) != Caused(BoundedRecoveryExhausted)
    ensures Caused(BoundedRecoveryExhausted) != Caused(ObservationCapacityExhausted)
    ensures Caused(CompletionHoldDeadEnd) != Caused(CompletionBarrierHold(HoldHeldObligation))
    ensures Caused(TwlWorkPlaneAdmissionDenied) != Caused(TwlControlPlaneBoundExhausted)
    ensures Caused(OperatorInterruption) != Caused(OperatorCancellation)
    ensures Caused(ModeSwitch) != Caused(ContainmentHold)
  { }

  // The cross-product tuples that are NOT admitted are the SPECIFIC
  // `unrecognized_producer_token` fault — a wrong authority or an absent
  // reason never buys a cause.
  lemma T10_UnadmittedTripleIsSpecificFault()
    ensures DecideTriple(ORuntimeControlledStop, ABoundedRecoveryLatch, RStagnationRecoveryExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(ORuntimeControlledStop, AObservationCapacity, RStagnationRecoveryExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(ORuntimeControlledStop, ATerminalAuthority, RReasonAbsent) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(ORuntimeControlledStop, ATerminalAuthority, RCompletionHoldDeadEnd) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(ORuntimeControlledStop, ACompletionGate, RTwlWorkPlaneAdmissionDenied) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(ORuntimeControlledStop, ARuntimeHook, RObservationCapacityExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(OOtherOrigin, ATerminalAuthority, RStagnationRecoveryExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures DecideTriple(OOriginAbsent, ATerminalAuthority, RStagnationRecoveryExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }

  // The runtime acquisition binds the EXPECTED occurrence — never a nearby,
  // stale or latest one.
  lemma T4_AcquireForRuntimeUsesExpectedOccurrence(o: OccurrenceId, snaps: seq<RetainedSnapshot>,
                                                  s: SessionId)
    ensures AcquireForRuntime(ExpectedOccurrence(o), snaps, s) == AcquireEvidence(snaps, s, o)
  { }

  // A snapshot that matches the OCCURRENCE but belongs to a FOREIGN session
  // must not bind: identity is the (session, occurrence) PAIR, and the
  // session half is not optional.
  //
  // WHY THIS PIN EXISTS (W4 mutant campaign): the "accept foreign occurrence"
  // mutant (MatchCount dropping the session comparison) was previously caught
  // only INDIRECTLY, at T4_PositiveCountHasWitness — the discriminating lemma
  // itself was discharged from the callee's assumed postcondition. This pin
  // names the foreign-session discrimination directly.
  lemma T4_ForeignSessionSameOccurrenceNeverBinds(e: AppliedEvidence)
    ensures AcquireEvidence([RetainedSnapshot(5, 7, e)], 9, 7) == EvidenceNone
  {
    assert MatchCount([RetainedSnapshot(5, 7, e)], 9, 7) == 0;
  }
}
