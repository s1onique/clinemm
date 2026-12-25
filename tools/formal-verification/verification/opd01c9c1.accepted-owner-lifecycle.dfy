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

  // =====================================================================
  // F4 — THE INDEPENDENT TERMINAL AUTHORITY (production-mapped, NOT a
  // caller-chosen target phase).
  // =====================================================================
  //
  // The admitted C9-C1 composition carried the committed phase as a FREE
  // parameter (`committedPhase: C8.Phase`), so its "progress" claim was
  // satisfied trivially and even admitted `Streaming`. That defect is pinned
  // below as `PriorComposed` / `Reachability_PriorStreamingCounterexample`.
  //
  // The corrected composition instead DERIVES the committed phase from the
  // incumbent production authorities:
  //
  //   * `TerminalResult` — the genuine terminal category, mapped from the
  //     frozen C3-C3 `Terminal` record (`outcome`/`status`/`reason`) which the
  //     C3-C3 `ClassifyTerminal` kernel already classifies:
  //       - `AppliedInterruption` = an APPLIED aborted terminal (the C3-C3
  //         "applied abort" domain that classifies to a real cause);
  //       - `NormalCompletion`    = the genuine normal stop;
  //       - `RequestedOnly`       = outcome `Requested` / `NotApplied` — a stop
  //         that was REQUESTED but NOT applied. C3-C3 classifies it
  //         `Unavailable`: a request confers no terminal authority.
  //   * `Hold` — the incumbent Q5 deferred-continuation barrier
  //     (`SdkSessionEventCoordinator.deferredContinuation`): a VALID
  //     current-generation hold WITHHOLDS the terminal phase until the
  //     documented blockers clear and the marker releases.
  //
  // `AuthoritativePhase` therefore has NO free parameter: it is a function of
  // the applied terminal result and the hold decision alone.

  datatype TerminalResult = NormalCompletion | AppliedInterruption | RequestedOnly
  datatype Hold = NoHold | ValidHold

  function AuthoritativePhase(tr: TerminalResult, hold: Hold): C8.Phase {
    match hold
    case ValidHold => C8.Streaming
    case NoHold =>
      match tr
      case NormalCompletion => C8.Completed
      case AppliedInterruption => C8.Resumable
      case RequestedOnly => C8.Streaming
  }

  // The state after the authentic terminal for `occ` is admitted following the
  // activation + independent bind, with the committed phase DERIVED from the
  // production-mapped terminal authority (no caller-chosen phase).
  function ComposedWithAuthority(
    st: C8.State,
    occ: C8.Occurrence,
    interrupted: bool,
    cause: C3.Cause,
    tr: TerminalResult,
    hold: Hold
  ): C8.State {
    C8.ApplyTerminal(BoundBySuccessor(st, occ), C8.YesRun(occ.runId), interrupted, cause, AuthoritativePhase(tr, hold))
  }

  // HISTORICAL NEGATIVE CONTROL: the PRIOR C9-C1 composition, retained so the
  // defect it carried is pinned and the corrected specification can be shown
  // to reject it. It passed the committed phase in as a free parameter.
  function PriorComposed(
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

  // The admitted successor's own start is ADMITTED at the terminal boundary
  // (owner == its own occurrence, pending-start cleared). This is the premise
  // that makes the composed terminal application non-vacuous.
  lemma F4_BoundSuccessorAdmitsOwnTerminal(st: C8.State, occ: C8.Occurrence)
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures C8.Admits(BoundBySuccessor(st, occ), C8.YesRun(occ.runId))
    ensures BoundBySuccessor(st, occ).owner == C8.YesRun(occ.runId)
    ensures !BoundBySuccessor(st, occ).pendingStart
  { }

  // Trusted activation -> independently delivered timely start -> admitted
  // authentic APPLIED terminal with NO valid hold => bounded progression to the
  // truthful terminal phase `Resumable` — derived from the production-mapped
  // authority, never passed in as a desired answer. The conclusion is NOT
  // `Streaming` (the pre-terminal stale phase).
  // (No unconditional async liveness/fairness; the premises are the activation,
  // the transport-admitted start, the not-displaced authentic occurrence, the
  // genuine applied-interruption result and the absence of a valid hold.)
  lemma F4_TerminalProgressOnTrustedActivation(
    st: C8.State,
    occ: C8.Occurrence,
    interrupted: bool,
    cause: C3.Cause
  )
    requires st.phase != C8.Idle
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, NoHold).phase == C8.Resumable
    ensures ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, NoHold).phase != C8.Streaming
    ensures ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, NoHold).stamp == BoundBySuccessor(st, occ).stamp + 1
    ensures ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, NoHold).owner == C8.YesRun(occ.runId)
    ensures !ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, NoHold).running
  {
    F4_BoundSuccessorAdmitsOwnTerminal(st, occ);
  }

  // The genuine NORMAL completion progresses to `Completed` (not `Streaming`).
  lemma F4_NormalCompletionProgresses(
    st: C8.State,
    occ: C8.Occurrence,
    cause: C3.Cause
  )
    requires st.phase != C8.Idle
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures ComposedWithAuthority(st, occ, false, cause, NormalCompletion, NoHold).phase == C8.Completed
    ensures ComposedWithAuthority(st, occ, false, cause, NormalCompletion, NoHold).phase != C8.Streaming
  {
    F4_BoundSuccessorAdmitsOwnTerminal(st, occ);
  }

  // A VALID HOLD withholds the terminal phase: a genuine applied terminal under
  // a live current-generation barrier MUST NOT be published as `Resumable` or
  // `Completed` before the documented blockers clear and the marker releases.
  lemma F4_ValidHoldWithholdsTerminalPhase(
    st: C8.State,
    occ: C8.Occurrence,
    interrupted: bool,
    cause: C3.Cause
  )
    requires st.phase != C8.Idle
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, ValidHold).phase != C8.Resumable
    ensures ComposedWithAuthority(st, occ, interrupted, cause, AppliedInterruption, ValidHold).phase != C8.Completed
  {
    F4_BoundSuccessorAdmitsOwnTerminal(st, occ);
  }

  // A REQUESTED-but-NOT-applied stop confers no terminal authority: the
  // authority selects the pre-terminal phase (no fabricated completion).
  lemma F4_RequestedOnlyConfersNoAuthority(
    st: C8.State,
    occ: C8.Occurrence,
    interrupted: bool,
    cause: C3.Cause
  )
    requires st.phase != C8.Idle
    requires C8.TransportAdmits(TrustedActivation(st), occ)
    requires !(TrustedActivation(st).displaced.YesRun? && TrustedActivation(st).displaced.r == occ.runId)
    ensures ComposedWithAuthority(st, occ, interrupted, cause, RequestedOnly, NoHold).phase != C8.Resumable
    ensures ComposedWithAuthority(st, occ, interrupted, cause, RequestedOnly, NoHold).phase != C8.Completed
  {
    F4_BoundSuccessorAdmitsOwnTerminal(st, occ);
  }

  // BOUNDED MARKER-RELEASE PROGRESSION: once the documented blockers clear the
  // incumbent release publishes the truthful terminal phase exactly once.
  lemma F4_HoldReleaseProgressesToResumable(st: C8.State, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation == st.generation
    ensures C8.Release(st, C8.Resumable, cause).phase == C8.Resumable
    ensures C8.Release(st, C8.Resumable, cause).stamp == st.stamp + 1
    ensures C8.Release(st, C8.Resumable, cause).marker == C8.NoMarker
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

  // PINNED FACT (F5): the raw C8.ApplyTerminal is NOT idempotent for a matching
  // authentic terminal. Because the accepted owner PERSISTS across a terminal,
  // a repeated authentic terminal is still ADMITTED and advances stamp/history
  // a second time. `F5_ReleaseAtMostOnce` above is a theorem about the MARKER
  // only and must NOT be read as direct-terminal idempotence.
  lemma F5_RawApplyTerminalNotIdempotent(
    st: C8.State,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  )
    requires st.owner.YesRun?
    ensures C8.Admits(st, C8.YesRun(st.owner.r))
    ensures C8.ApplyTerminal(C8.ApplyTerminal(st, C8.YesRun(st.owner.r), interrupted, cause, committedPhase),
                             C8.YesRun(st.owner.r), interrupted, cause, committedPhase).stamp == st.stamp + 2
  { }

  // The INCUMBENT STRAGGLER GUARD (production: `resumable` / `error` /
  // `completed` preserved against a late/duplicate terminal): an already
  // committed AUTHORITATIVE terminal phase is not re-published.
  function IsAuthoritativeTerminalPhase(p: C8.Phase): bool {
    p == C8.Resumable || p == C8.Completed
  }

  // EFFECTIVE terminal settlement: gated by the straggler guard, so the
  // authoritative PHASE settlement is genuinely at-most-once even though the
  // raw record write (history/stamp) above is not.
  function EffectiveTerminal(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    phase: C8.Phase
  ): C8.State {
    if IsAuthoritativeTerminalPhase(st.phase) then st
    else C8.ApplyTerminal(st, arriving, interrupted, cause, phase)
  }

  lemma F5_EffectiveSettlementAtMostOnce(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    phase: C8.Phase
  )
    requires C8.Admits(st, arriving)
    requires IsAuthoritativeTerminalPhase(phase)
    ensures EffectiveTerminal(EffectiveTerminal(st, arriving, interrupted, cause, phase), arriving, interrupted, cause, phase)
            == EffectiveTerminal(st, arriving, interrupted, cause, phase)
    ensures IsAuthoritativeTerminalPhase(EffectiveTerminal(st, arriving, interrupted, cause, phase).phase)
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

  // F6 — APPLIED vs REQUESTED. The frozen C3-C3 terminal classifier IS the
  // independent applied-vs-requested authority: a REQUESTED or NOT-APPLIED
  // terminal classifies to `Unavailable`; only an APPLIED aborted terminal
  // carrying the stagnation token classifies to a real cause. A requested-only
  // stop therefore cannot substitute for applied evidence (reuses C3-C3).
  lemma F6_RequestedOnlyCannotSubstituteForApplied()
    ensures C3.ClassifyTerminal(C3.Terminal(C3.AbortedStatus, C3.Requested, C3.StagnationReasonToken, C3.YesEval(1))) == C3.Unavailable
    ensures C3.ClassifyTerminal(C3.Terminal(C3.AbortedStatus, C3.NotApplied, C3.StagnationReasonToken, C3.YesEval(1))) == C3.Unavailable
    ensures C3.ClassifyTerminal(C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(1))) == C3.StagnationExhausted
  { }

  // F6 — A stale / missing / foreign occurrence cannot confer authority: an
  // absent expectation resolves to `Unavailable`, and a snapshot recorded under
  // a DIFFERENT run does not justify the expected one (reuses the frozen
  // C3-C3 QF2 kernels rather than re-proving them).
  lemma F6_MissingOrForeignOccurrenceConfersNoAuthority(s: C3.SessionId, runA: C3.RunId, runB: C3.RunId)
    requires runA != runB
    ensures C3.Resolve(C3.RuntimeInterruption, C3.NoExpected, []).cause == C3.Unavailable
    ensures C3.Resolve(C3.RuntimeInterruption, C3.YesExpected(C3.Expected(s, runB)),
              [C3.Snapshot(s, runA, C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(1)), [])]).cause == C3.Unavailable
  {
    C3.QF2_MissingExpectedUnavailable(C3.RuntimeInterruption, []);
    C3.QF2_ForeignRunDoesNotJustify(s, runA, runB);
  }

  // F6 — A genuine HELD completion cannot be published as completed before a
  // valid release: the ValidHold authority withholds it, and only the
  // current-generation release publishes it.
  lemma F6_HeldCompletionNotPublishedBeforeValidRelease(st: C8.State, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation == st.generation
    ensures AuthoritativePhase(NormalCompletion, ValidHold) != C8.Completed
    ensures C8.Release(st, C8.Completed, cause).phase == C8.Completed
    ensures C8.Release(st, C8.Completed, cause).marker == C8.NoMarker
  { }

  // =====================================================================
  // REACHABILITY / NONVACUITY WITNESSES (the obligations are not vacuous).
  // =====================================================================

  // A concrete reachable positive witness: a bound owner A, a trusted
  // activation to a pending successor, the authentic successor start binding,
  // and its admitted terminal progressing to `Resumable` through the
  // production-mapped authority (no caller-chosen phase).
  lemma Reachability_TrustedActivationToResumable()
    ensures
      var st0 := C8.State(C8.YesRun(1), false, 1, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1]);
      var occ := C8.Occurrence(2, 2);
      C8.TransportAdmits(TrustedActivation(st0), occ) &&
      !(TrustedActivation(st0).displaced.YesRun? && TrustedActivation(st0).displaced.r == occ.runId) &&
      ComposedWithAuthority(st0, occ, true, C3.StagnationExhausted, AppliedInterruption, NoHold).phase == C8.Resumable &&
      ComposedWithAuthority(st0, occ, true, C3.StagnationExhausted, AppliedInterruption, NoHold).owner == C8.YesRun(2)
  { }

  // NEGATIVE CONTROL for the prior C9-C1 F4 defect (P0). On the SAME reachable
  // witness state and the SAME premises, the PRIOR composition admitted a
  // caller-chosen `Streaming` committed phase and reported it as "progress"
  // (the stale pre-terminal phase). The corrected authority-derived
  // composition yields `Resumable`, so the prior counterexample is rejected at
  // the corrected specification boundary.
  lemma Reachability_PriorStreamingCounterexample()
    ensures
      var st0 := C8.State(C8.YesRun(1), false, 1, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1]);
      var occ := C8.Occurrence(2, 2);
      C8.TransportAdmits(TrustedActivation(st0), occ) &&
      !(TrustedActivation(st0).displaced.YesRun? && TrustedActivation(st0).displaced.r == occ.runId) &&
      st0.phase != C8.Idle &&
      // PRIOR (defective): the same premises pass the stale phase and "progress".
      PriorComposed(st0, occ, true, C3.StagnationExhausted, C8.Streaming).phase == C8.Streaming &&
      // CORRECTED: the production authority derives the truthful outcome.
      ComposedWithAuthority(st0, occ, true, C3.StagnationExhausted, AppliedInterruption, NoHold).phase == C8.Resumable &&
      ComposedWithAuthority(st0, occ, true, C3.StagnationExhausted, AppliedInterruption, NoHold).phase != C8.Streaming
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