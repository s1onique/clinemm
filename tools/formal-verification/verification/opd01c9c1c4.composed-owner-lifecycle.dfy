// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-04 — COMPOSED ACCEPTED-OWNER LIFECYCLE
// SUCCESSOR MODEL (F1-F6), VERSIONED OVER THE 49/0 ACCEPTED DRAFT.
//
// The predecessor draft `opd01c9c1.accepted-owner-lifecycle.dfy` (49 verified)
// is included BYTE-EXACT and never modified. This successor closes the four
// open modelling gaps identified in CONTINUATION-03:
//
//   F4  DERIVED terminal authority. The draft `AuthoritativePhase(tr, hold)`
//       accepted an externally chosen TerminalResult/Hold + independent
//       `interrupted` flag. Here the truthful phase is DERIVED from the actual
//       terminal observation (C3 `Terminal` status/outcome/reason), the actual
//       prior authority, a committed-terminal-response flag and the actual
//       blocker context — never a caller-supplied target phase.
//   F5  COMPOSED effective settlement. The draft's separate `EffectiveTerminal`
//       wrapper omitted the real straggler guard. Here the incumbent
//       authoritative-terminal guard is INTEGRATED in the composed transition
//       and at-most-once effective settlement is proved over the composed step,
//       with raw record writes (stamp/history) distinguished from effective
//       authority.
//   F6  APPLIED-vs-REQUESTED + real hold deposit/release. The draft
//       `RequestedOnly -> Streaming` could still call raw ApplyTerminal
//       (mutating translator/stamp/history). Here requested-only confers no
//       terminal authority and no effective settlement, while the raw record is
//       distinguished; marker deposit samples the admitted terminal context and
//       release eligibility is DERIVED from the actual blocker/scope/authority.
//   F2  LEGAL LOCAL delivery vs RAW unrestricted admission. Raw production
//       `BindStart` is kept separate from the source-supported legality premise
//       `TransportAdmits`. The deliberately re-addressed older non-displaced A
//       binds on the RAW route (preserved as an ADVERSARIAL_SYNTHETIC
//       counterexample), while legality excludes it.
//
// TRANSPORT PREMISE (source-mapped, not the conclusion): local backend
// (`VscodeSessionHost` constructs `ClineCore` with `backendMode: "local"`);
// `RuntimeHostEventBus.emit` / `LocalRuntimeHost.emit` are synchronous fan-out;
// `SessionRuntimeOrchestrator` serializes runs (single `running` operation) and
// routes `runtime.subscribe -> handleRuntimeEvent -> adapter -> emitLegacyEvent`
// synchronously, unsubscribing in `finally` AFTER `await runtime.run()`
// resolves; the Controller registered callback executes the accepted-owner
// admission/binding synchronously BEFORE its first await. Under that lifetime /
// serialization / delivery / scope / activation discipline an older occurrence's
// authentic start cannot legally arrive during a later pending-start interval.
// That constraint is encoded as `C8.TransportAdmits` (source-mapped premise).

include "opd01c9c1.accepted-owner-lifecycle.dfy"

module Opd01C9C1C4ComposedOwnerLifecycle {

  import C9 = Opd01C9C1AcceptedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // Truthful phase domain — extends the frozen simplified C8.Phase with
  // `TAwaitingFollowup` WITHOUT changing C8 and WITHOUT equating an open
  // follow-up with `Completed`.
  // =====================================================================
  datatype TruthfulPhase = TIdle | TStreaming | TAwaitingFollowup | TResumable | TCompleted

  function ToC8Phase(p: TruthfulPhase): C8.Phase {
    match p
    case TIdle => C8.Idle
    case TStreaming => C8.Streaming
    case TAwaitingFollowup => C8.Streaming   // open follow-up is NOT completed
    case TResumable => C8.Resumable
    case TCompleted => C8.Completed
  }

  // Initial truthful phase consistent with a C8 phase.
  function InitTruthful(p: C8.Phase): TruthfulPhase {
    if p == C8.Idle then TIdle
    else if p == C8.Resumable then TResumable
    else if p == C8.Completed then TCompleted
    else TStreaming
  }

  // A genuine terminal authority phase — the phases that an admitted applied
  // terminal can commit authoritatively.
  function IsTerminalAuthority(p: TruthfulPhase): bool {
    p == TResumable || p == TCompleted || p == TAwaitingFollowup
  }

  // =====================================================================
  // Composed state: the frozen C8 current-owner state, the truthful phase
  // (extended domain), and the EFFECTIVE settlement count (distinct from the
  // raw record `stamp`/`history` writes carried by `base`).
  // =====================================================================
  datatype Comp = Comp(
    base: C8.State,
    truthful: TruthfulPhase,
    effectiveCount: nat
  )

  function InitComp(base: C8.State): Comp {
    Comp(base, InitTruthful(base.phase), 0)
  }

  // =====================================================================
  // Source-mapped terminal observation + blocker context (inputs drawn from
  // the ACTUAL production payload / control / environment — never the desired
  // outcome).
  // =====================================================================
  datatype TerminalObservation = TerminalObservation(
    arriving: C8.OptRun,       // the independently observed arrival identity
    terminal: C3.Terminal,     // genuine terminal record: status/outcome/reason/evalSeq
    interrupted: bool,         // the observed interruption flag
    committedResponse: bool    // a committed terminal response exists for this occurrence
  )

  datatype BlockerContext = BlockerContext(
    blockerOutstanding: bool,  // an ACTUAL outstanding deferred-continuation blocker
    scopeOk: bool,             // the marker scope matches the current session/route
    authorityOk: bool          // the marker generation is the current accepted authority
  )

  // =====================================================================
  // F4 — DERIVED truthful phase (NO caller-supplied target phase / verdict).
  // =====================================================================
  function DerivedTruthfulPhase(c: Comp, obs: TerminalObservation, bc: BlockerContext): TruthfulPhase {
    if !C8.Admits(c.base, obs.arriving) then c.truthful
    else if obs.terminal.outcome != C3.Applied then c.truthful   // requested / not applied: no authority
    else if bc.blockerOutstanding then c.truthful                // valid hold withholds
    else if obs.interrupted then TResumable
    else if obs.committedResponse then TCompleted
    else TAwaitingFollowup
  }

  // =====================================================================
  // COMPOSED TERMINAL TRANSITION — the actual verified function invoked by
  // the compiled oracle. Authority + straggler guard + effective settlement.
  // =====================================================================
  function ComposedTerminal(c: Comp, obs: TerminalObservation, bc: BlockerContext): Comp {
    if !C8.Admits(c.base, obs.arriving) then c
    else
      var cause := C3.ClassifyTerminal(obs.terminal);
      var p := DerivedTruthfulPhase(c, obs, bc);
      // Incumbent straggler guard: an already-authoritative terminal phase is
      // not re-settled (raw write may still occur; effective count is a no-op).
      if IsTerminalAuthority(c.truthful) then
        Comp(C8.ApplyTerminal(c.base, obs.arriving, obs.interrupted, cause, ToC8Phase(c.truthful)), c.truthful, c.effectiveCount)
      else if IsTerminalAuthority(p) then
        Comp(C8.ApplyTerminal(c.base, obs.arriving, obs.interrupted, cause, ToC8Phase(p)), p, c.effectiveCount + 1)
      else
        // no terminal authority (requested-only / hold withholding / scope): raw
        // record write distinguished from effective settlement (count unchanged).
        Comp(C8.ApplyTerminal(c.base, obs.arriving, obs.interrupted, cause, ToC8Phase(c.truthful)), c.truthful, c.effectiveCount)
  }

  // =====================================================================
  // F6 — HOLD DEPOSIT / ELIGIBILITY / RELEASE (derived, not free).
  // =====================================================================
  function ComposedDeposit(c: Comp, obs: TerminalObservation): Comp {
    Comp(C8.Deposit(c.base, obs.arriving, obs.interrupted), c.truthful, c.effectiveCount)
  }

  function ReleaseEligible(c: Comp, bc: BlockerContext): bool {
    c.base.marker.YesMarker? &&
    c.base.marker.m.generation == c.base.generation &&
    bc.scopeOk && bc.authorityOk && !bc.blockerOutstanding
  }

  // Marker-derived truthful phase: an interrupted deferred marker resumes;
  // an ordinary deferred marker is an open follow-up (NOT completed).
  function MarkerDerivedPhase(c: Comp): TruthfulPhase {
    if c.base.marker.YesMarker? && c.base.marker.m.interrupted then TResumable else TAwaitingFollowup
  }

  function ComposedRelease(c: Comp, bc: BlockerContext, cause: C3.Cause): Comp {
    if c.base.marker.NoMarker? then c
    else if c.base.marker.m.generation != c.base.generation then
      // obsolete marker: discard WITHOUT publication (phase/stamp preserved)
      Comp(C8.Release(c.base, ToC8Phase(c.truthful), cause), c.truthful, c.effectiveCount)
    else if !(bc.scopeOk && bc.authorityOk && !bc.blockerOutstanding) then
      // valid current marker but blockers/scope/authority not satisfied: retain
      c
    else if IsTerminalAuthority(c.truthful) then
      // straggler guard: discard marker, effective no-op
      Comp(C8.Release(c.base, c.base.phase, cause), c.truthful, c.effectiveCount)
    else
      var p := MarkerDerivedPhase(c);
      Comp(C8.Release(c.base, ToC8Phase(p), cause), p, c.effectiveCount + 1)
  }

  // =====================================================================
  // F1 / F2 — TRUSTED ACTIVATION + RAW START BINDING (raw != legality).
  // =====================================================================
  function ComposedActivate(c: Comp): Comp {
    Comp(C8.Supersede(c.base), c.truthful, c.effectiveCount)
  }

  // RAW production bind rule, unchanged from C8. Legality (`TransportAdmits`)
  // is a SEPARATE premise, never folded into the transition.
  function ComposedBind(c: Comp, runId: C8.RunId): Comp {
    Comp(C8.BindStart(c.base, runId), c.truthful, c.effectiveCount)
  }

  // =====================================================================
  // THE SINGLE COMPOSED TRANSITION (dispatched by operation, fenced by the
  // current operation). This is the verified function the compiled oracle runs.
  // =====================================================================
  datatype ComposedInput =
    | IActivate
    | IBind(runId: C8.RunId, bornGen: C8.Gen)
    | ITerminal(obs: TerminalObservation, bc: BlockerContext)
    | IDeposit(obs: TerminalObservation)
    | IRelease(bc: BlockerContext, cause: C3.Cause)

  function ComposedStep(c: Comp, opCurrent: bool, input: ComposedInput): Comp {
    if !opCurrent then c   // abandoned / non-current operation: total no-op
    else
      match input
      case IActivate => ComposedActivate(c)
      case IBind(r, _) => ComposedBind(c, r)
      case ITerminal(obs, bc) => ComposedTerminal(c, obs, bc)
      case IDeposit(obs) => ComposedDeposit(c, obs)
      case IRelease(bc, cause) => ComposedRelease(c, bc, cause)
  }

  // =====================================================================
  // F1 — TRUSTED ACTIVATION, NO UNAUTHORIZED TRANSFER
  // =====================================================================

  lemma F1_ActivationEstablishesPendingStart(c: Comp)
    ensures ComposedActivate(c).base.pendingStart
    ensures ComposedActivate(c).base.owner.NoRun?
    ensures ComposedActivate(c).base.generation == c.base.generation + 1
    ensures ComposedActivate(c).truthful == c.truthful
    ensures ComposedActivate(c).effectiveCount == c.effectiveCount
  { }

  // Abandoned / non-current operation mutates NOTHING attributable to it.
  lemma F1_AbandonedOperationIsTotalNoOp(c: Comp, input: ComposedInput)
    ensures ComposedStep(c, false, input) == c
  { }

  lemma F1_RepeatedSameRunDoesNotAdvance(c: Comp, r: C8.RunId)
    requires c.base.owner == C8.YesRun(r)
    ensures ComposedBind(c, r).base.owner == C8.YesRun(r)
    ensures ComposedBind(c, r).base.generation == c.base.generation
    ensures !ComposedBind(c, r).base.pendingStart
    ensures ComposedBind(c, r).effectiveCount == c.effectiveCount
    ensures ComposedBind(c, r).truthful == c.truthful
  { }

  // =====================================================================
  // F2 — LEGAL LOCAL DELIVERY vs RAW UNRESTRICTED ADMISSION
  // =====================================================================

  // RAW production bind admits a non-displaced arrival WITHOUT any legality
  // premise. Conservation of the raw rule (not a desired rejection).
  lemma F2_RawBindAdmitsNonDisplaced(c: Comp, r: C8.RunId)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires !(c.base.displaced.YesRun? && c.base.displaced.r == r)
    ensures ComposedBind(c, r).base.owner == C8.YesRun(r)
    ensures !ComposedBind(c, r).base.pendingStart
    ensures ComposedBind(c, r).base.generation == c.base.generation + 1
  { }

  // Legality (source-supported transport/serialization/lifetime premise)
  // excludes an OLDER occurrence at the pending-start boundary.
  lemma F2_LegalExcludesOlderOccurrence(c: Comp, occ: C8.Occurrence)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires occ.bornGen < c.base.generation
    ensures !C8.TransportAdmits(c.base, occ)
  { }

  // A legal (transport-admitted, non-displaced) arrival binds the authentic
  // successor and leaves pending-start.
  lemma F2_LegalArrivalBindsAuthenticSuccessor(c: Comp, occ: C8.Occurrence)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires C8.TransportAdmits(c.base, occ)
    requires !(c.base.displaced.YesRun? && c.base.displaced.r == occ.runId)
    ensures ComposedBind(c, occ.runId).base.owner == C8.YesRun(occ.runId)
    ensures !ComposedBind(c, occ.runId).base.pendingStart
  { }

  // The displaced immediate predecessor cannot take ownership back.
  lemma F2_DisplacedPredecessorCannotBind(c: Comp, r: C8.RunId)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires c.base.displaced == C8.YesRun(r)
    ensures ComposedBind(c, r) == c
  { }

  // A bound successor cannot be rebound by a differing occurrence.
  lemma F2_BoundSuccessorCannotBeRebound(c: Comp, r: C8.RunId)
    requires c.base.owner.YesRun?
    requires r != c.base.owner.r
    ensures ComposedBind(c, r) == c
  { }

  // =====================================================================
  // F3 — ATOMIC ADMISSION + ACCEPTED TERMINAL PROVENANCE
  // =====================================================================

  // A rejected terminal is a TOTAL no-op over the composed state.
  lemma F3_RejectedTerminalNoOp(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires !C8.Admits(c.base, obs.arriving)
    ensures ComposedTerminal(c, obs, bc) == c
  { }

  // An admitted applied terminal SAMPLES its exact accepted occurrence into the
  // translator interruption state and records it in the historical record; the
  // accepted owner authority is NOT cleared at terminal.
  lemma F3_AdmittedTerminalSamplesOccurrence(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    requires !IsTerminalAuthority(c.truthful)
    requires obs.arriving.YesRun?
    ensures ComposedTerminal(c, obs, bc).base.translator == C8.Translator(true, obs.arriving)
    ensures ComposedTerminal(c, obs, bc).base.history == c.base.history + [obs.arriving.r]
    ensures ComposedTerminal(c, obs, bc).base.owner == c.base.owner
  { }

  // Missing provenance cannot bind (no `runId` arrival cannot be admitted while
  // an owner is bound or pending-start holds).
  lemma F3_MissingProvenanceRejected(c: Comp)
    requires c.base.phase != C8.Idle
    requires c.base.owner.YesRun? || c.base.pendingStart
    ensures !C8.Admits(c.base, C8.NoRun)
  { }

  // =====================================================================
  // F4 — DERIVED TERMINAL AUTHORITY AND TRUTHFUL PHASE
  // =====================================================================

  // Applied interruption, no hold => truthful Resumable.
  lemma F4_DerivedResumable(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    ensures DerivedTruthfulPhase(c, obs, bc) == TResumable
  { }

  // Applied normal completion with a committed terminal response, no hold =>
  // truthful Completed.
  lemma F4_DerivedCompleted(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires !obs.interrupted
    requires obs.committedResponse
    ensures DerivedTruthfulPhase(c, obs, bc) == TCompleted
  { }

  // Ordinary applied completion WITHOUT a committed terminal response =>
  // awaiting_followup, which is NOT completed.
  lemma F4_DerivedAwaitingFollowup(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires !obs.interrupted
    requires !obs.committedResponse
    ensures DerivedTruthfulPhase(c, obs, bc) == TAwaitingFollowup
    ensures DerivedTruthfulPhase(c, obs, bc) != TCompleted
  { }

  // A valid hold withholds any terminal progress (truthful phase unchanged).
  lemma F4_ComposedHoldWithholds(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires bc.blockerOutstanding
    ensures ComposedTerminal(c, obs, bc).truthful == c.truthful
    ensures ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount
  { }

  // Composed applied-interruption no-hold on a non-terminal-authoritative state
  // progresses to truthful Resumable and settles EFFECTIVELY exactly once.
  lemma F4_ComposedResumableProgress(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    requires !IsTerminalAuthority(c.truthful)
    ensures ComposedTerminal(c, obs, bc).truthful == TResumable
    ensures ComposedTerminal(c, obs, bc).truthful != TStreaming
    ensures ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount + 1
  { }

  // =====================================================================
  // F5 — COMPOSED EFFECTIVE SETTLEMENT (AT-MOST-ONCE) + STATEFUL SEQUENCE
  // =====================================================================

  // Straggler guard: an already-authoritative terminal phase is not re-settled;
  // an intermediate raw write may occur but the EFFECTIVE count is a no-op.
  lemma F5_StragglerGuardStable(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires IsTerminalAuthority(c.truthful)
    requires C8.Admits(c.base, obs.arriving)
    ensures ComposedTerminal(c, obs, bc).truthful == c.truthful
    ensures ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount
  { }

  // At-most-once effective settlement over the composed transition: applying the
  // same terminal a second time never advances the effective count nor changes
  // the truthful phase (whether the second delivery is admitted or rejected).
  lemma F5_ComposedEffectiveAtMostOnce(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    ensures ComposedTerminal(ComposedTerminal(c, obs, bc), obs, bc).truthful == ComposedTerminal(c, obs, bc).truthful
    ensures ComposedTerminal(ComposedTerminal(c, obs, bc), obs, bc).effectiveCount == ComposedTerminal(c, obs, bc).effectiveCount
  { }

  // Raw duplicate record write is DISTINGUISHED from effective settlement: a raw
  // admitted duplicate advances the raw `stamp`, while the effective count is
  // conserved after the first effective application.
  lemma F5_DuplicateRawWriteDistinguished(
    c: Comp, obs: TerminalObservation, bc: BlockerContext
  )
    requires C8.Admits(c.base, obs.arriving)
    requires obs.arriving.YesRun?
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    requires !IsTerminalAuthority(c.truthful)
    ensures ComposedTerminal(c, obs, bc).base.stamp == c.base.stamp + 1
    ensures ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount + 1
    ensures ComposedTerminal(ComposedTerminal(c, obs, bc), obs, bc).effectiveCount == c.effectiveCount + 1
  { }

  // Deposit by an ADMITTED occurrence samples the accepted generation; a
  // rejected deposit is a no-op.
  lemma F5_AdmittedDepositSamplesGeneration(c: Comp, obs: TerminalObservation)
    requires C8.Admits(c.base, obs.arriving)
    ensures ComposedDeposit(c, obs).base.marker.YesMarker?
    ensures ComposedDeposit(c, obs).base.marker.m.generation == c.base.generation
    ensures ComposedDeposit(c, obs).effectiveCount == c.effectiveCount
  { }

  lemma F5_RejectedDepositNoOp(c: Comp, obs: TerminalObservation)
    requires !C8.Admits(c.base, obs.arriving)
    ensures ComposedDeposit(c, obs) == c
  { }

  // Two successive trusted activations leave the newest activation in
  // pending-start, generation advanced by 2 (A->B->C structure).
  lemma F5_TwoSuccessiveActivationsPreserveNewest(c: Comp)
    ensures ComposedActivate(ComposedActivate(c)).base.pendingStart
    ensures ComposedActivate(ComposedActivate(c)).base.owner.NoRun?
    ensures ComposedActivate(ComposedActivate(c)).base.generation == c.base.generation + 2
  { }

  // =====================================================================
  // F6 — APPLIED vs REQUESTED + MARKER-DERIVED RELEASE AUTHORITY
  // =====================================================================

  // Requested-only / not-applied confers NO terminal authority and NO effective
  // settlement (truthful phase and effective count both conserved).
  lemma F6_RequestedOnlyNoSettlement(c: Comp, obs: TerminalObservation, bc: BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome != C3.Applied
    ensures ComposedTerminal(c, obs, bc).truthful == c.truthful
    ensures ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount
  { }

  // The frozen C3-C3 classifier remains the independent applied-vs-requested
  // authority (reused, not re-proven).
  lemma F6_RequestedOnlyClassifiedUnavailable()
    ensures C3.ClassifyTerminal(C3.Terminal(C3.AbortedStatus, C3.Requested, C3.StagnationReasonToken, C3.YesEval(1))) == C3.Unavailable
    ensures C3.ClassifyTerminal(C3.Terminal(C3.AbortedStatus, C3.NotApplied, C3.StagnationReasonToken, C3.YesEval(1))) == C3.Unavailable
    ensures C3.ClassifyTerminal(C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(1))) == C3.StagnationExhausted
  { }

  // A VALID eligible current marker releases exactly once: truthful phase is
  // MARKER-DERIVED (interrupted -> Resumable; ordinary -> AwaitingFollowup),
  // effective count advances, marker is consumed.
  lemma F6_EligibleReleaseMarkerDerived(c: Comp, bc: BlockerContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.generation == c.base.generation
    requires bc.scopeOk && bc.authorityOk && !bc.blockerOutstanding
    requires !IsTerminalAuthority(c.truthful)
    ensures ComposedRelease(c, bc, cause).truthful == MarkerDerivedPhase(c)
    ensures ComposedRelease(c, bc, cause).effectiveCount == c.effectiveCount + 1
    ensures ComposedRelease(c, bc, cause).base.marker.NoMarker?
  { }

  // Interrupted deferred marker -> truthful Resumable; ordinary -> open follow-up
  // (NOT completed).
  lemma F6_InterruptedMarkerResumes(c: Comp)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.interrupted
    ensures MarkerDerivedPhase(c) == TResumable
  { }

  lemma F6_OrdinaryMarkerAwaitingFollowup(c: Comp)
    requires c.base.marker.YesMarker?
    requires !c.base.marker.m.interrupted
    ensures MarkerDerivedPhase(c) == TAwaitingFollowup
    ensures MarkerDerivedPhase(c) != TCompleted
  { }

  // A real outstanding blocker RETAINS the marker (no release, no publication).
  lemma F6_BlockedReleaseRetains(c: Comp, bc: BlockerContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.generation == c.base.generation
    requires bc.blockerOutstanding
    ensures ComposedRelease(c, bc, cause) == c
  { }

  // An OBSOLETE marker (older generation) is discarded WITHOUT publication:
  // current phase/stamp/truthful/effective count are conserved.
  lemma F6_ObsoleteMarkerDiscardNoPublication(c: Comp, bc: BlockerContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.generation != c.base.generation
    ensures ComposedRelease(c, bc, cause).truthful == c.truthful
    ensures ComposedRelease(c, bc, cause).effectiveCount == c.effectiveCount
    ensures ComposedRelease(c, bc, cause).base.phase == c.base.phase
    ensures ComposedRelease(c, bc, cause).base.stamp == c.base.stamp
    ensures ComposedRelease(c, bc, cause).base.marker.NoMarker?
  { }

  // No marker -> release is a total no-op.
  lemma F6_NoMarkerReleaseNoOp(c: Comp, bc: BlockerContext, cause: C3.Cause)
    requires c.base.marker.NoMarker?
    ensures ComposedRelease(c, bc, cause) == c
  { }

  // =====================================================================
  // REACHABILITY / NONVACUITY WITNESSES (positive + adverse across F1-F6)
  // =====================================================================

  // A source-valid base state with an accepted owner run 1.
  function SampleBoundState(): C8.State {
    C8.State(C8.YesRun(1), false, 1, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1])
  }

  // POSITIVE F4: applied interruption no-hold progresses truthfully to Resumable
  // and settles exactly once (real reachable witness).
  lemma Reachability_AppliedResumable()
    ensures
      var c := InitComp(SampleBoundState());
      var obs := TerminalObservation(C8.YesRun(1), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), true, true);
      var bc := BlockerContext(false, true, true);
      C8.Admits(c.base, obs.arriving) &&
      ComposedTerminal(c, obs, bc).truthful == TResumable &&
      ComposedTerminal(c, obs, bc).effectiveCount == 1
  { }

  // POSITIVE F4: ordinary applied completion WITHOUT committed response yields
  // awaiting_followup (NOT completed).
  lemma Reachability_AwaitingFollowup()
    ensures
      var c := InitComp(SampleBoundState());
      var obs := TerminalObservation(C8.YesRun(1), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), false, false);
      var bc := BlockerContext(false, true, true);
      C8.Admits(c.base, obs.arriving) &&
      ComposedTerminal(c, obs, bc).truthful == TAwaitingFollowup &&
      ComposedTerminal(c, obs, bc).truthful != TCompleted
  { }

  // NEGATIVE F2: the RAW route binds an OLDER non-displaced arrival (deliberately
  // re-addressed A) while its bornGen is older than the pending generation — the
  // preserved ADVERSARIAL_SYNTHETIC counterexample. Legal transport EXCLUDES it.
  lemma Reachability_RawOlderNonDisplacedReplayBinds()
    ensures
      var c := InitComp(C8.State(C8.NoRun, true, 3, C8.YesRun(2), C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [2]));
      var older := C8.Occurrence(1, 2);
      older.bornGen < c.base.generation &&
      !C8.TransportAdmits(c.base, older) &&
      ComposedBind(c, older.runId).base.owner == C8.YesRun(older.runId) &&
      !ComposedBind(c, older.runId).base.pendingStart &&
      ComposedBind(c, older.runId).base.generation == c.base.generation + 1
  { }

  // NEGATIVE F1: abandoned (non-current) operation is a total no-op.
  lemma Reachability_AbandonedOperationNoOp()
    ensures
      var c := InitComp(SampleBoundState());
      ComposedStep(c, false, IActivate) == c &&
      ComposedStep(c, false, IBind(2, 2)) == c
  { }

  // POSITIVE F5 raw-vs-effective: duplicate authentic matching terminal — the
  // raw stamp advances again while the EFFECTIVE count is conserved.
  lemma Reachability_DuplicateEffectiveConserved()
    ensures
      var c := InitComp(SampleBoundState());
      var obs := TerminalObservation(C8.YesRun(1), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), true, true);
      var bc := BlockerContext(false, true, true);
      var c1 := ComposedTerminal(c, obs, bc);
      c1.effectiveCount == 1 &&
      ComposedTerminal(c1, obs, bc).effectiveCount == 1 &&
      ComposedTerminal(c1, obs, bc).truthful == TResumable
  { }

  // POSITIVE F6: eligible marker release is marker-derived and settles once;
  // blocked release retains; obsolete marker discards without publication.
  lemma Reachability_HoldReleaseBranches()
    ensures
      var mk := C8.YesMarker(C8.Marker(0, C8.YesRun(2), 2, true));
      var cElig := InitComp(C8.State(C8.YesRun(2), false, 2, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, mk, C3.Unavailable, [1, 2]));
      var bcElig := BlockerContext(false, true, true);
      var bcBlock := BlockerContext(true, true, true);
      ComposedRelease(cElig, bcElig, C3.StagnationExhausted).truthful == TResumable &&
      ComposedRelease(cElig, bcElig, C3.StagnationExhausted).effectiveCount == 1 &&
      ComposedRelease(cElig, bcBlock, C3.StagnationExhausted) == cElig &&
      // obsolete marker: generation 1 != current 2 -> discards, no publication
      ComposedRelease(
        InitComp(C8.State(C8.YesRun(2), false, 2, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true,
          C8.YesMarker(C8.Marker(0, C8.YesRun(1), 1, true)), C3.Unavailable, [1, 2])),
        bcElig, C3.StagnationExhausted).base.phase == C8.Streaming
  { }

}
