// ACT-CLINEMM-OPD-02-C1 W2 — PAIRED BASELINE CONTROLS for the 21 committed
// adverse modules `verification/mutants/opd02_m*.dfy`.
//
// WHY THIS FILE EXISTS. Each adverse module states a REQUIRED property over a
// MUTATED function and is rejected. A rejection alone does not prove the
// property is a discriminating contract: the lemma could be intrinsically
// false. This module restates the SAME property over the ORIGINAL frozen
// functions. Every lemma below must VERIFY (GREEN) — that pairing is what
// makes each adverse rejection attributable to its mutation.
//
// NOT a production/qualification model: control evidence only, never included
// by the harness, the gate roster or any shipped subject.
include "../../../../../tools/formal-verification/verification/opd02.pause-authority.dfy"

module Opd02C1AdverseBaselines {
  import opened Opd02PauseAuthority

  // m01 drop_reachable_writer — original: the mode-switch writer is CAUSED.
  lemma B01_ModeSwitchStillCaused(h: HoldToken, e: EvidenceState)
    ensures Decide(WModeCoordinatorModeSwitchResumable, h, e) == Caused(ModeSwitch)
  {
    T1_ModeSwitch(h, e);
  }

  // m02 drop_reachable_sdk_cause — original: the work-plane cause is PRESERVED.
  lemma B02_WorkPlaneCausePreserved()
    ensures DecideRuntimeHook(RTwlWorkPlaneAdmissionDenied) == Caused(TwlWorkPlaneAdmissionDenied)
  { }

  // m03 conflate_causes — original: reconnaissance is NOT conflated.
  lemma B03_ReconnaissanceNotConflated()
    ensures DecideTerminalAuthority(RStagnationReconnaissanceExhausted) ==
            Caused(StagnationReconnaissanceExhausted)
  { }

  // m04 accept_request_only — original: request-only yields the specific fault.
  lemma B04_RequestOnlyStillNoCause(o: Origin, a: Authority, r: StopReason)
    ensures DecideApplied(AppliedEvidence(SfAborted, OfOtherOutcome, o, a, r)) ==
            DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  {
    T3_RequestOnlyNoCause(o, a, r);
  }

  // m05 accept_wrong_authority — original: a wrong authority is a specific fault.
  lemma B05_WrongAuthorityRejected()
    ensures DecideTriple(ORuntimeControlledStop, AOtherAuthority, RStagnationRecoveryExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }

  // m06 accept_foreign_occurrence — original: a foreign occurrence NEVER binds.
  lemma B06_ForeignOccurrenceNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidence(snaps, s, o) == EvidenceNone
  {
    T4_ForeignNeverBinds(snaps, s, o);
  }

  // m07 accept_foreign_owner — original: a foreign OWNER never binds.
  lemma B07_ForeignOwnerNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidence(snaps, s, o) == EvidenceNone
  {
    T4_ForeignNeverBinds(snaps, s, o);
  }

  // m08 use_latest_not_expected — original: the LATEST record is not identity.
  lemma B08_LatestIsNotIdentity(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidence(snaps, s, o) == EvidenceNone
  {
    T4_ForeignNeverBinds(snaps, s, o);
  }

  // m09 duplicate_as_new — original: TWO matches stay AMBIGUOUS.
  lemma B09_TwoMatchesStillAmbiguous(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId,
                                     i: int, j: int)
    requires 0 <= i < |snaps| && 0 <= j < |snaps| && i != j
    requires snaps[i].session == s && snaps[i].occurrence == o
    requires snaps[j].session == s && snaps[j].occurrence == o
    ensures AcquireEvidence(snaps, s, o) == EvidenceAmbiguous
  {
    T4_TwoMatchesAmbiguous(snaps, s, o, i, j);
  }

  // m10 foreign_as_duplicate — original: a foreign record is NONE, not ambiguous.
  lemma B10_ForeignNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidence(snaps, s, o) == EvidenceNone
  {
    T4_ForeignNeverBinds(snaps, s, o);
  }

  // m11 copy_previous_pause — original: a missing occurrence is its OWN fault.
  lemma B11_MissingOccurrenceIsSpecificFault()
    ensures DecideRuntime(EvidenceIdentityMissing) ==
            DiagnosisIntegrityFault(MissingExpectedOccurrence)
  { }

  // m12 missing_reason_on_valid_commit — original: a resumable publication
  // ALWAYS carries a diagnosis. The adverse module introduced an extra
  // `ResumableNoDiagnosisM12` constructor; the frozen `PublishedPhase` has no
  // such constructor, so the SAME property holds over the original type.
  lemma B12_NoResumableWithoutDiagnosis(p: PublishedPhase)
    requires p != ActiveOrTerminal
    ensures CarriesDiagnosis(p)
  { }

  // m13 retain_reason_on_non_pause — original: a NON-resumable carries none.
  lemma B13_NonResumableHasNoDiagnosis()
    ensures !CarriesDiagnosis(ActiveOrTerminal)
  {
    T6_NonResumableHasNoDiagnosis();
  }

  // m14 bypass_strict_decoder — original: an unknown shape fails CLOSED.
  lemma B14_UnknownShapeFailsClosed()
    ensures DecodeWire(WireUnknownShape) == DiagnosisIntegrityFault(KernelExecutionFailure)
  {
    T8_UnknownWireShapeIsKernelFailure();
  }

  // m15 generic_fallback — original: the unrecognized writer token yields the
  // SPECIFIC unrecognized-producer fault; the frozen `PauseDiagnosis` has no
  // generic constructor for it to fall into.
  lemma B15_NoGenericFallback(h: HoldToken, e: EvidenceState)
    ensures Decide(WOtherToken, h, e) == DiagnosisIntegrityFault(UnrecognizedProducerToken)
  {
    T1_UnrecognizedWriterIsFault(h, e);
  }

  // m16 leak_unbounded_prose — original: the projected detail is drawn ONLY
  // from the closed vocabulary (`PauseDetail` has no prose-carrying
  // constructor). The adverse module introduced `UnboundedProseM16(string)`.
  lemma B16_NoUnboundedProse(d: PauseDiagnosis)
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
  {
    T9_DetailIsClosed(d);
  }

  // m17 publish_reason_asynchronously — original: the publication is ATOMIC
  // with the classification. The frozen model has no `Publish` that could
  // return a placeholder: a `Resumable` publication carries the diagnosis
  // that `Decide` produced, by construction of the datatype.
  lemma B17_PublicationIsAtomic(w: Writer, h: HoldToken, e: EvidenceState)
    ensures Resumable(Decide(w, h, e)).diagnosis == Decide(w, h, e)
    ensures CarriesDiagnosis(Resumable(Decide(w, h, e)))
  { }

  // m18 ignore_selector_identity — original: a mismatched sequence is the
  // SPECIFIC publication-identity fault.
  lemma B18_MismatchIsSpecificFault(sel: SeqNo, car: SeqNo, d: PauseDiagnosis)
    requires sel != car
    ensures SelectDiagnosis(sel, car, d) == DiagnosisIntegrityFault(PublicationIdentityMismatch)
  {
    T5_MismatchIsSpecificFault(sel, car, d);
  }

  // m19 promote_rejection_to_applied — original: a non-`aborted` status is NOT
  // an applied stop; it is the specific no-matching-applied-terminal fault.
  lemma B19_NotAbortedIsNoCause(ev: AppliedEvidence)
    requires ev.status != SfAborted
    ensures DecideApplied(ev) == DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  {
    T3_NotAbortedNoCause(ev);
  }

  // m20 integrity_fault_permits_recovery — original: a non-resumable phase
  // NEVER authorizes recovery, whatever the diagnosis is.
  lemma B20_NonResumablePhaseNeverAuthorizes(phase: LifecyclePhase, d: PauseDiagnosis)
    requires phase != PhaseResumable
    ensures !RecoveryAuthorized(phase, d)
  {
    T7_NonResumablePhaseNeverAuthorizes(phase, d);
  }

  // m21 collapse_hold_reason — original: canonical hold reasons stay DISTINCT.
  lemma B21_HoldReasonsStayDistinct()
    ensures HoldReasonOf(HtOwnerStillRunning) == HoldOwnerStillRunning
    ensures HoldReasonOf(HtHeldObligation) == HoldHeldObligation
  {
    T2_HoldReasonDistinct();
  }
}
