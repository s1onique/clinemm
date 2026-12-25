// ACT-CLINEMM-OPD-01-C9-C1 — ACCEPTED-OWNER LIFECYCLE SUCCESSOR MODEL (F1-F6).
//
// VERSIONED SUCCESSOR of the frozen C8 terminal-admission-atomicity model
// (included BYTE-EXACT, never modified). Models the activation -> independent
// start -> terminal composition closed by C9:
//
//   A genuine task-start activation (`SdkTaskStartCoordinator.initTask` /
//   `reinitExistingTaskFromId`) and the admitted queued successor supersede the
//   incumbent accepted owner BEFORE the successor's own independently identified
//   runtime start can bind. The C9 repair is the trusted activation boundary
//   `onTrustedTaskActivation -> notifyTrustedTaskActivation ->
//   supersedeAcceptedOwner`; at the model level a trusted activation is exactly
//   the C8 supersession, applied BEFORE the successor streaming write.
//
// F1  Trusted activation scopes ownership + establishes pending-start +
//     advances generation monotonically; a repeated SAME-run start does not
//     transfer authority.
// F2  An independent genuine successor start binds only under the authorized
//     current activation; displaced/older starts cannot self-certify.
// F3  A rejected terminal is a no-op over the whole current-owner state; an
//     admitted terminal samples its exact accepted occurrence.
// F4  Conditional terminal progress: trusted activation -> independently
//     delivered timely start -> admitted authentic terminal implies bounded
//     progression to the truthful committed phase (not stale streaming).
// F5  Replay/duplicate + superseded deferred-generation marker preserve the
//     newer owner's lifecycle and at-most-once effective settlement.
// F6  Applied vs requested stop and the terminal occurrence are preserved; the
//     lifecycle effect is independent of the diagnostic cause.
//
// TRANSPORT PREMISE (source-mapped, not assumed as the conclusion): the C8
// `TransportAdmits` / `Occurrence.bornGen` constraint models the producer's
// emission rule (a run's independent start is emitted only while it is the
// current run). The C9-C1 R1/R2/R3 executable witnesses establish the
// activation-before-start ordering on the real route.

include "opd01c3c8.terminal-admission-atomicity.dfy"

module Opd01C9C1AcceptedOwnerLifecycle {

  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // The trusted activation transition + bounded composition helpers.
  // =====================================================================

  // A trusted task-start / queued activation supersedes the incumbent accepted
  // owner (C8.Supersede) BEFORE the successor start can bind.
  function TrustedActivation(st: C8.State): C8.State {
    C8.Supersede(st)
  }

  // The state after the authentic successor occurrence `occ` independently
  // binds following a trusted activation.
  function BoundBySuccessor(st: C8.State, occ: C8.Occurrence): C8.State {
    C8.BindStart(TrustedActivation(st), occ.runId)
  }

  // The state after the authentic terminal for `occ` is admitted following the
  // activation + independent bind (the full activation->start->terminal
  // composition).
  function Composed(
    st: C8.State,
    occ: C8.Occurrence,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  ): C8.State {
    C8.ApplyTerminal(BoundBySuccessor(st, occ), C8.YesRun(occ.runId), interrupted, cause, committedPhase)
  }

  // =====================================================================
  // F1 — TRUSTED ACTIVATION SCOPES OWNERSHIP + ESTABLISHES PENDING-START
  // =====================================================================

  lemma F1_TrustedActivationEstablishesPendingStart(st: C8.State)
    ensures TrustedActivation(st).pendingStart
    ensures TrustedActivation(st).owner.NoRun?
    ensures TrustedActivation(st).generation == st.generation + 1
    ensures TrustedActivation(st).generation > st.generation
    ensures TrustedActivation(st).displaced == (if st.owner.YesRun? then st.owner else st.displaced)
  { }

  // A repeated start of the SAME current run does not transfer authority nor
  // advance the generation (conserves the accepted owner).
  lemma F1_RepeatedSameRunStartDoesNotTransfer(st: C8.State, r: C8.RunId)
    requires st.owner == C8.YesRun(r)
    ensures C8.BindStart(st, r).owner == C8.YesRun(r)
    ensures C8.BindStart(st, r).generation == st.generation
    ensures !C8.BindStart(st, r).pendingStart
  { }

  // Generation monotonicity across the activation + bind composition: the
  // bound successor's generation is strictly greater than the pre-activation
  // generation.
  lemma F1_GenerationAdvancesAcrossActivation(st: C8.State, occ: C8.Occurrence)
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures BoundBySuccessor(st, occ).generation > st.generation
    ensures BoundBySuccessor(st, occ).owner == C8.YesRun(occ.runId)
    ensures !BoundBySuccessor(st, occ).pendingStart
  { }

  // =====================================================================
  // F2 — INDEPENDENT GENUINE SUCCESSOR START BINDS ONLY UNDER AUTHORITY
  // =====================================================================

  // The displaced immediate predecessor cannot take ownership back.
  lemma F2_DisplacedPredecessorCannotBind(st: C8.State, r: C8.RunId)
    requires st.pendingStart
    requires st.owner.NoRun?
    requires st.displaced == C8.YesRun(r)
    ensures C8.BindStart(st, r) == st
  { }

  // An OLDER occurrence (born before the current activation generation) is
  // excluded by the modelled transport premise.
  lemma F2_OlderOccurrenceExcludedByTransport(st: C8.State, occ: C8.Occurrence)
    requires st.pendingStart
    requires st.owner.NoRun?
    requires occ.bornGen < st.generation
    ensures !C8.TransportAdmits(st, occ)
  { }

  // An admitted authentic successor binds and leaves pending-start.
  lemma F2_AdmittedSuccessorBinds(st: C8.State, occ: C8.Occurrence)
    requires st.pendingStart
    requires st.owner.NoRun?
    requires C8.TransportAdmits(st, occ)
    requires !(st.displaced.YesRun? && st.displaced.r == occ.runId)
    ensures C8.BindStart(st, occ.runId).owner == C8.YesRun(occ.runId)
    ensures !C8.BindStart(st, occ.runId).pendingStart
  { }

  // A bound successor cannot be rebound by a differing occurrence without a
  // fresh supersession.
  lemma F2_BoundSuccessorCannotBeRebound(st: C8.State, r: C8.RunId)
    requires st.owner.YesRun?
    requires r != st.owner.r
    ensures C8.BindStart(st, r) == st
  { }

  // =====================================================================
  // F3 — REJECTED TERMINAL NO-OP + ADMITTED TERMINAL SAMPLES OCCURRENCE
  // =====================================================================

  lemma F3_RejectedTerminalNoOp(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  )
    requires !C8.Admits(st, arriving)
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase) == st
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).translator == st.translator
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).marker == st.marker
  { }

  // An admitted terminal samples its exact accepted occurrence into the
  // translator interruption state and advances the committed phase/stamp.
  lemma F3_AdmittedTerminalSamplesOccurrence(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  )
    requires C8.Admits(st, arriving)
    requires interrupted && arriving.YesRun?
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).translator == C8.Translator(true, arriving)
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).phase == committedPhase
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).stamp == st.stamp + 1
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).owner == st.owner
  { }

  // An unidentified terminal is not admitted while an owner is bound nor while
  // pending-start holds (missing provenance is not lifecycle authority).
  lemma F3_UnidentifiedTerminalRejected(st: C8.State)
    requires st.phase != C8.Idle
    requires st.owner.YesRun? || st.pendingStart
    ensures !C8.Admits(st, C8.NoRun)
  { }

  // =====================================================================
  // F4 — CONDITIONAL TERMINAL PROGRESS OVER THE FULL COMPOSITION
  // =====================================================================

  // Trusted activation -> independently delivered timely start -> admitted
  // authentic terminal => bounded progression to the truthful committed phase.
  // (No unconditional async liveness/fairness; the premises are the activation,
  // the transport-admitted start, the not-displaced authentic occurrence and
  // the admitted terminal.)
  lemma F4_TerminalProgressOnTrustedActivation(
    st: C8.State,
    occ: C8.Occurrence,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  )
    requires st.phase != C8.Idle
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures Composed(st, occ, interrupted, cause, committedPhase).phase == committedPhase
    ensures Composed(st, occ, interrupted, cause, committedPhase).stamp == BoundBySuccessor(st, occ).stamp + 1
    ensures Composed(st, occ, interrupted, cause, committedPhase).owner == C8.YesRun(occ.runId)
    ensures !Composed(st, occ, interrupted, cause, committedPhase).running
  { }

  // =====================================================================
  // F5 — REPLAY / SUPERSEDED DEFERRED MARKER / AT-MOST-ONCE SETTLEMENT
  // =====================================================================

  // A deferred marker released once cannot settle again (at-most-once
  // effective settlement).
  lemma F5_ReleaseAtMostOnce(st: C8.State, committedPhase: C8.Phase, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation == st.generation
    ensures C8.Release(st, committedPhase, cause).marker.NoMarker?
    ensures C8.Release(C8.Release(st, committedPhase, cause), committedPhase, cause) == C8.Release(st, committedPhase, cause)
  { }

  // A superseded deferred-generation marker cannot mutate the successor.
  lemma F5_SupersededMarkerCannotMutateSuccessor(st: C8.State, committedPhase: C8.Phase, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation == st.generation
    ensures C8.Release(TrustedActivation(st), committedPhase, cause).phase == TrustedActivation(st).phase
    ensures C8.Release(TrustedActivation(st), committedPhase, cause).stamp == TrustedActivation(st).stamp
    ensures C8.Release(TrustedActivation(st), committedPhase, cause).owner == C8.NoRun
    ensures C8.Release(TrustedActivation(st), committedPhase, cause).pendingStart
  { }

  // A→B→C: two successive trusted activations leave the newest activation in
  // pending-start, remembering the immediate predecessor as displaced.
  lemma F5_TwoSuccessiveActivationsPreserveNewest(st: C8.State)
    ensures TrustedActivation(TrustedActivation(st)).pendingStart
    ensures TrustedActivation(TrustedActivation(st)).owner.NoRun?
    ensures TrustedActivation(TrustedActivation(st)).generation == st.generation + 2
  { }

  // A rejected (stale/duplicate) terminal cannot deposit a marker that could
  // later adopt the successor generation.
  lemma F5_RejectedTerminalDepositsNoMarker(st: C8.State, arriving: C8.OptRun, interrupted: bool)
    requires !C8.Admits(st, arriving)
    ensures C8.Deposit(st, arriving, interrupted) == st
    ensures C8.Deposit(st, arriving, interrupted).marker == st.marker
  { }

  // =====================================================================
  // F6 — APPLIED VS REQUESTED / OCCURRENCE PRESERVED / NO FAKE COMPLETION
  // =====================================================================

  // The lifecycle effect (phase/stamp/owner/translator) of an admitted terminal
  // is independent of the diagnostic cause, so a requested-but-not-applied stop
  // cannot fabricate completion nor change the lifecycle by diagnostics.
  lemma F6_DiagnosticNonInterference(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    c1: C3.Cause,
    c2: C3.Cause,
    committedPhase: C8.Phase
  )
    requires C8.Admits(st, arriving)
    ensures C8.ApplyTerminal(st, arriving, interrupted, c1, committedPhase).phase ==
            C8.ApplyTerminal(st, arriving, interrupted, c2, committedPhase).phase
    ensures C8.ApplyTerminal(st, arriving, interrupted, c1, committedPhase).stamp ==
            C8.ApplyTerminal(st, arriving, interrupted, c2, committedPhase).stamp
    ensures C8.ApplyTerminal(st, arriving, interrupted, c1, committedPhase).owner ==
            C8.ApplyTerminal(st, arriving, interrupted, c2, committedPhase).owner
    ensures C8.ApplyTerminal(st, arriving, interrupted, c1, committedPhase).translator ==
            C8.ApplyTerminal(st, arriving, interrupted, c2, committedPhase).translator
  { }

  // The admitted terminal records the occurrence in the separate historical
  // record (provenance preserved), and the current-owner authority is NOT
  // cleared at terminal (owner unchanged).
  lemma F6_AdmittedTerminalPreservesOwnerAndRecordsOccurrence(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  )
    requires C8.Admits(st, arriving)
    requires arriving.YesRun?
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).owner == st.owner
    ensures C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).history == st.history + [arriving.r]
  { }

  // =====================================================================
  // REACHABILITY / NONVACUITY WITNESSES (the obligations are not vacuous).
  // =====================================================================

  // A concrete reachable positive witness: a bound owner A, a trusted
  // activation to a pending successor, the authentic successor start binding,
  // and its admitted terminal progressing to `Resumable`.
  lemma Reachability_TrustedActivationToResumable()
    ensures
      var st0 := C8.State(C8.YesRun(1), false, 1, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1]);
      var occ := C8.Occurrence(2, 2);
      C8.TransportAdmits(TrustedActivation(st0), occ) &&
      !(TrustedActivation(st0).displaced.YesRun? && TrustedActivation(st0).displaced.r == occ.runId) &&
      Composed(st0, occ, true, C3.StagnationExhausted, C8.Resumable).phase == C8.Resumable &&
      Composed(st0, occ, true, C3.StagnationExhausted, C8.Resumable).owner == C8.YesRun(2)
  { }

  // A concrete reachable negative witness: an older occurrence (born before the
  // activation generation) is transport-excluded at the pending-start boundary.
  lemma Reachability_OlderStartExcluded()
    ensures
      var st := C8.State(C8.NoRun, true, 3, C8.YesRun(1), C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1]);
      var older := C8.Occurrence(1, 2);
      older.bornGen < st.generation && !C8.TransportAdmits(st, older)
  { }
}