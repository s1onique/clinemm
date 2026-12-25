// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05 — COMPOSED ACCEPTED-OWNER LIFECYCLE
// SUCCESSOR MODEL (W2 BOUNDED CORRECTION, versioned over the frozen C4 model).
//
// The predecessor `opd01c9c1c4.composed-owner-lifecycle.dfy` is included BYTE-
// EXACT and never modified. This successor closes exactly ONE demonstrated
// qualification inconsistency, the W3a RED:
//
//   F1  The production trusted activation is TWO composed substeps:
//         (1) the trusted activation HOOK — `SdkTaskStartCoordinator` calls
//             `onTrustedTaskActivation()` (== `notifyTrustedTaskActivation` ==
//             `supersedeAcceptedOwner`), which clears the bound owner, records
//             the single displaced slot, marks pending-start and advances the
//             generation, but RETAINS the committed phase;
//         (2) the COMMITTED STREAMING WRITE — the very next statement
//             `setTurnPhase("streaming", ...)` (writers
//             `task-start-init-task` / `task-start-reinit-existing-task`).
//       The frozen C4 model exposed ONLY the hook substep (`ComposedActivate`
//       == `C8.Supersede`, which retains `st.phase`). The W3a comparator then
//       observed, against the REAL seam, two divergences:
//         - at the activation boundary the model retained the prior phase
//           (`Idle` / `Resumable`) while production committed `Streaming`;
//         - after A settled `Resumable`, the retained terminal authority made
//           `IsTerminalAuthority` true, so the straggler guard suppressed B's
//           GENUINE terminal (model `eff` stayed 1 while production observed 2).
//       This successor models the hook AND the committed streaming write
//       precisely, keeping them SEPARATE (`IActivationHook` vs
//       `ICommittedStreaming`) and offering the FULL composed activation
//       (`ITrustedActivation`) the production route actually performs.
//
// Everything else is CONSERVED unchanged from the frozen C4 successor: the
// derived truthful phase (F4), the composed effective settlement (F5), the
// requested-vs-applied and marker deposit/release authority (F6), the legal
// local trace vs the unrestricted raw ingress (F2) and the atomic admission of
// terminals (F3). No accepted invariant is weakened and the preserved
// ADVERSARIAL_SYNTHETIC raw counterexample is untouched.

include "opd01c9c1c4.composed-owner-lifecycle.dfy"

module Opd01C9C1C5ComposedOwnerLifecycle {

  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // F1 CORRECTION — the two activation substeps, kept precise and separate.
  // =====================================================================

  // The COMMITTED `setTurnPhase("streaming")` write. It sets the committed
  // phase to Streaming (truthful + C8 representation) WITHOUT touching the
  // owner, pending-start, displaced slot, generation, stamp or effective count.
  function CommittedStreaming(c: C4.Comp): C4.Comp {
    var b := c.base;
    C4.Comp(
      C8.State(b.owner, b.pendingStart, b.generation, b.displaced, b.translator,
        C8.Streaming, b.stamp, b.running, b.marker, b.cause, b.history),
      C4.TStreaming,
      c.effectiveCount
    )
  }

  // The trusted activation HOOK only: production `notifyTrustedTaskActivation`
  // == `supersedeAcceptedOwner`. RETAINS the committed phase (frozen C4).
  function ActivationHook(c: C4.Comp): C4.Comp { C4.ComposedActivate(c) }

  // The FULL trusted activation the production coordinator performs: the hook
  // followed immediately by the committed streaming write.
  function TrustedActivation(c: C4.Comp): C4.Comp {
    CommittedStreaming(ActivationHook(c))
  }

  // =====================================================================
  // THE SINGLE COMPOSED TRANSITION (dispatched by operation, fenced by the
  // current operation). This is the verified function the compiled oracle runs.
  // =====================================================================
  datatype ComposedInput5 =
    | IActivationHook                                        // hook only
    | ICommittedStreaming                                    // committed streaming write
    | ITrustedActivation                                     // hook THEN streaming
    | IBind5(runId: C8.RunId, bornGen: C8.Gen)
    | ITerminal5(obs: C4.TerminalObservation, bc: C4.BlockerContext)
    | IDeposit5(obs: C4.TerminalObservation)
    | IRelease5(bc: C4.BlockerContext, cause: C3.Cause)

  function ComposedStep5(c: C4.Comp, opCurrent: bool, input: ComposedInput5): C4.Comp {
    if !opCurrent then c   // abandoned / non-current operation: total no-op
    else
      match input
      case IActivationHook => ActivationHook(c)
      case ICommittedStreaming => CommittedStreaming(c)
      case ITrustedActivation => TrustedActivation(c)
      case IBind5(r, _) => C4.ComposedBind(c, r)
      case ITerminal5(obs, bc) => C4.ComposedTerminal(c, obs, bc)
      case IDeposit5(obs) => C4.ComposedDeposit(c, obs)
      case IRelease5(bc, cause) => C4.ComposedRelease(c, bc, cause)
  }

  // =====================================================================
  // F1 — TRUSTED ACTIVATION (hook + committed streaming), PRECISE.
  // =====================================================================

  // The HOOK alone retains the committed phase (frozen C4 behavior), so the
  // two substeps are genuinely distinct and independently reachable.
  lemma F1_ActivationHookRetainsPhase(c: C4.Comp)
    ensures ActivationHook(c).truthful == c.truthful
    ensures ActivationHook(c).base.phase == c.base.phase
    ensures ActivationHook(c).base.pendingStart
    ensures ActivationHook(c).base.owner.NoRun?
    ensures ActivationHook(c).base.generation == c.base.generation + 1
  { }

  // The COMMITTED STREAMING WRITE commits Streaming and touches NOTHING else.
  lemma F1_CommittedStreamingCommitsStreaming(c: C4.Comp)
    ensures CommittedStreaming(c).truthful == C4.TStreaming
    ensures CommittedStreaming(c).base.phase == C8.Streaming
    ensures CommittedStreaming(c).base.owner == c.base.owner
    ensures CommittedStreaming(c).base.pendingStart == c.base.pendingStart
    ensures CommittedStreaming(c).base.generation == c.base.generation
    ensures CommittedStreaming(c).base.displaced == c.base.displaced
    ensures CommittedStreaming(c).effectiveCount == c.effectiveCount
  { }

  // The FULL trusted activation: pending-start, cleared owner, generation+1,
  // committed Streaming, effective count conserved.
  lemma F1_TrustedActivationCommitsStreaming(c: C4.Comp)
    ensures TrustedActivation(c).base.pendingStart
    ensures TrustedActivation(c).base.owner.NoRun?
    ensures TrustedActivation(c).base.generation == c.base.generation + 1
    ensures TrustedActivation(c).truthful == C4.TStreaming
    ensures TrustedActivation(c).base.phase == C8.Streaming
    ensures TrustedActivation(c).effectiveCount == c.effectiveCount
    ensures !C4.IsTerminalAuthority(TrustedActivation(c).truthful)
  { }

  // Abandoned / non-current operation mutates NOTHING attributable to it.
  lemma F1_AbandonedOperationIsTotalNoOp5(c: C4.Comp, input: ComposedInput5)
    ensures ComposedStep5(c, false, input) == c
  { }

  // A same-run repeated start conserves authority (no generation increment).
  lemma F1_RepeatedSameRunDoesNotAdvance5(c: C4.Comp, r: C8.RunId)
    requires c.base.owner == C8.YesRun(r)
    ensures C4.ComposedBind(c, r).base.owner == C8.YesRun(r)
    ensures C4.ComposedBind(c, r).base.generation == c.base.generation
    ensures !C4.ComposedBind(c, r).base.pendingStart
    ensures C4.ComposedBind(c, r).effectiveCount == c.effectiveCount
  { }

  // =====================================================================
  // F2 — legal local trace vs RAW unrestricted admission (CONSERVED).
  // =====================================================================
  lemma F2_RawBindAdmitsNonDisplaced5(c: C4.Comp, r: C8.RunId)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires !(c.base.displaced.YesRun? && c.base.displaced.r == r)
    ensures C4.ComposedBind(c, r).base.owner == C8.YesRun(r)
    ensures !C4.ComposedBind(c, r).base.pendingStart
    ensures C4.ComposedBind(c, r).base.generation == c.base.generation + 1
  { }

  lemma F2_LegalExcludesOlderOccurrence5(c: C4.Comp, occ: C8.Occurrence)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires occ.bornGen < c.base.generation
    ensures !C8.TransportAdmits(c.base, occ)
  { }

  lemma F2_DisplacedPredecessorCannotBind5(c: C4.Comp, r: C8.RunId)
    requires c.base.pendingStart
    requires c.base.owner.NoRun?
    requires c.base.displaced == C8.YesRun(r)
    ensures C4.ComposedBind(c, r) == c
  { }

  lemma F2_BoundSuccessorCannotBeRebound5(c: C4.Comp, r: C8.RunId)
    requires c.base.owner.YesRun?
    requires r != c.base.owner.r
    ensures C4.ComposedBind(c, r) == c
  { }

  // =====================================================================
  // F3 — atomic admission before translation (CONSERVED).
  // =====================================================================
  lemma F3_RejectedTerminalNoOp5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires !C8.Admits(c.base, obs.arriving)
    ensures C4.ComposedTerminal(c, obs, bc) == c
  { }

  lemma F3_AdmittedTerminalSamplesOccurrence5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    requires !C4.IsTerminalAuthority(c.truthful)
    requires obs.arriving.YesRun?
    ensures C4.ComposedTerminal(c, obs, bc).base.translator == C8.Translator(true, obs.arriving)
    ensures C4.ComposedTerminal(c, obs, bc).base.history == c.base.history + [obs.arriving.r]
    ensures C4.ComposedTerminal(c, obs, bc).base.owner == c.base.owner
  { }

  // =====================================================================
  // F4 — DERIVED terminal authority (CONSERVED; no caller-supplied phase).
  // =====================================================================
  lemma F4_DerivedResumable5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    ensures C4.DerivedTruthfulPhase(c, obs, bc) == C4.TResumable
  { }

  lemma F4_DerivedAwaitingFollowup5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires !obs.interrupted
    requires !obs.committedResponse
    ensures C4.DerivedTruthfulPhase(c, obs, bc) == C4.TAwaitingFollowup
    ensures C4.DerivedTruthfulPhase(c, obs, bc) != C4.TCompleted
  { }

  lemma F4_ComposedHoldWithholds5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires bc.blockerOutstanding
    ensures C4.ComposedTerminal(c, obs, bc).truthful == c.truthful
    ensures C4.ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount
  { }

  // =====================================================================
  // F5 — EFFECTIVE SETTLEMENT: the CORRECTION's load-bearing consequence.
  // =====================================================================

  // After a FULL trusted activation the truthful phase is Streaming, which is
  // NOT terminal authority — so, once the successor's own start BINDS (leaving
  // pending-start), the straggler guard no longer suppresses its genuine
  // terminal: it settles EFFECTIVELY exactly once.
  lemma F5_TrustedActivationBindThenTerminalSettles(
    c: C4.Comp, r: C8.RunId, obs: C4.TerminalObservation, bc: C4.BlockerContext
  )
    requires C8.Admits(C4.ComposedBind(TrustedActivation(c), r).base, obs.arriving)
    requires obs.terminal.outcome == C3.Applied
    requires !bc.blockerOutstanding
    requires obs.interrupted
    ensures C4.ComposedTerminal(C4.ComposedBind(TrustedActivation(c), r), obs, bc).truthful == C4.TResumable
    ensures C4.ComposedTerminal(C4.ComposedBind(TrustedActivation(c), r), obs, bc).effectiveCount == c.effectiveCount + 1
  { }

  // During pending-start (after the hook + streaming commit, BEFORE the
  // successor binds) a terminal is REJECTED by atomic admission — the
  // pending-start interval protects the lifecycle (conserved C8 invariant).
  lemma F5_PendingStartRejectsTerminal(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires TrustedActivation(c).base.pendingStart
    ensures !C8.Admits(TrustedActivation(c).base, obs.arriving)
    ensures C4.ComposedTerminal(TrustedActivation(c), obs, bc) == TrustedActivation(c)
  { }

  // Straggler guard (conserved): an already-authoritative terminal phase is
  // not re-settled.
  lemma F5_StragglerGuardStable5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C4.IsTerminalAuthority(c.truthful)
    requires C8.Admits(c.base, obs.arriving)
    ensures C4.ComposedTerminal(c, obs, bc).truthful == c.truthful
    ensures C4.ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount
  { }

  // At-most-once effective settlement over the composed transition.
  lemma F5_ComposedEffectiveAtMostOnce5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    ensures C4.ComposedTerminal(C4.ComposedTerminal(c, obs, bc), obs, bc).truthful == C4.ComposedTerminal(c, obs, bc).truthful
    ensures C4.ComposedTerminal(C4.ComposedTerminal(c, obs, bc), obs, bc).effectiveCount == C4.ComposedTerminal(c, obs, bc).effectiveCount
  { }

  // Two successive trusted activations leave the newest in pending-start and
  // generation advanced by 2 (A->B->C structure).
  lemma F5_TwoSuccessiveTrustedActivations(c: C4.Comp)
    ensures TrustedActivation(TrustedActivation(c)).base.pendingStart
    ensures TrustedActivation(TrustedActivation(c)).base.owner.NoRun?
    ensures TrustedActivation(TrustedActivation(c)).base.generation == c.base.generation + 2
    ensures TrustedActivation(TrustedActivation(c)).truthful == C4.TStreaming
  { }

  // =====================================================================
  // F6 — requested vs applied + marker deposit/release authority (CONSERVED).
  // =====================================================================
  lemma F6_RequestedOnlyNoSettlement5(c: C4.Comp, obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires C8.Admits(c.base, obs.arriving)
    requires obs.terminal.outcome != C3.Applied
    ensures C4.ComposedTerminal(c, obs, bc).truthful == c.truthful
    ensures C4.ComposedTerminal(c, obs, bc).effectiveCount == c.effectiveCount
  { }

  lemma F6_AdmittedDepositSamplesGeneration5(c: C4.Comp, obs: C4.TerminalObservation)
    requires C8.Admits(c.base, obs.arriving)
    ensures C4.ComposedDeposit(c, obs).base.marker.YesMarker?
    ensures C4.ComposedDeposit(c, obs).base.marker.m.generation == c.base.generation
    ensures C4.ComposedDeposit(c, obs).effectiveCount == c.effectiveCount
  { }

  lemma F6_RejectedDepositNoOp5(c: C4.Comp, obs: C4.TerminalObservation)
    requires !C8.Admits(c.base, obs.arriving)
    ensures C4.ComposedDeposit(c, obs) == c
  { }

  lemma F6_EligibleReleaseMarkerDerived5(c: C4.Comp, bc: C4.BlockerContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.generation == c.base.generation
    requires bc.scopeOk && bc.authorityOk && !bc.blockerOutstanding
    requires !C4.IsTerminalAuthority(c.truthful)
    ensures C4.ComposedRelease(c, bc, cause).truthful == C4.MarkerDerivedPhase(c)
    ensures C4.ComposedRelease(c, bc, cause).effectiveCount == c.effectiveCount + 1
    ensures C4.ComposedRelease(c, bc, cause).base.marker.NoMarker?
  { }

  lemma F6_BlockedReleaseRetains5(c: C4.Comp, bc: C4.BlockerContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.generation == c.base.generation
    requires bc.blockerOutstanding
    ensures C4.ComposedRelease(c, bc, cause) == c
  { }

  lemma F6_ObsoleteMarkerDiscardNoPublication5(c: C4.Comp, bc: C4.BlockerContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires c.base.marker.m.generation != c.base.generation
    ensures C4.ComposedRelease(c, bc, cause).truthful == c.truthful
    ensures C4.ComposedRelease(c, bc, cause).effectiveCount == c.effectiveCount
    ensures C4.ComposedRelease(c, bc, cause).base.phase == c.base.phase
    ensures C4.ComposedRelease(c, bc, cause).base.stamp == c.base.stamp
    ensures C4.ComposedRelease(c, bc, cause).base.marker.NoMarker?
  { }

  // =====================================================================
  // REACHABILITY / NONVACUITY WITNESSES (positive + adverse across F1-F6,
  // including the conserved RAW counterexample and the corrected route).
  // =====================================================================

  function SampleBoundState5(): C8.State {
    C8.State(C8.YesRun(1), false, 1, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1])
  }

  function AppliedObs5(run: C8.RunId, interrupted: bool, committed: bool): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  function NoBlock5(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // POSITIVE F1/F5: a bound A settles Resumable; a FULL trusted activation for B
  // commits Streaming (so the straggler guard is cleared); B's OWN start binds
  // (leaving pending-start); B's genuine terminal then settles EFFECTIVELY
  // (effective count advances). This is the corrected route the production seam
  // actually performs.
  lemma Reachability_TrustedActivationThenGenuineTerminalSettles()
    ensures
      var a := C4.InitComp(SampleBoundState5());
      var aTerm := C4.ComposedTerminal(a, AppliedObs5(1, true, true), NoBlock5());
      var bAct := TrustedActivation(aTerm);
      var bBound := C4.ComposedBind(bAct, 2);
      var bTerm := C4.ComposedTerminal(bBound, AppliedObs5(2, true, true), NoBlock5());
      aTerm.truthful == C4.TResumable && aTerm.effectiveCount == 1 &&
      bAct.truthful == C4.TStreaming && !C4.IsTerminalAuthority(bAct.truthful) &&
      bAct.base.pendingStart && bBound.base.owner == C8.YesRun(2) && !bBound.base.pendingStart &&
      bTerm.truthful == C4.TResumable && bTerm.effectiveCount == 2
  { }

  // NEGATIVE (contrast): the HOOK alone retains the settled A terminal phase,
  // so the straggler guard WOULD suppress a following genuine terminal. This
  // conservation witness shows why the streaming substep is load-bearing.
  lemma Reachability_HookOnlyRetainsTerminalAuthority()
    ensures
      var a := C4.InitComp(SampleBoundState5());
      var aTerm := C4.ComposedTerminal(a, AppliedObs5(1, true, true), NoBlock5());
      var hookOnly := ActivationHook(aTerm);
      var after := C4.ComposedTerminal(hookOnly, AppliedObs5(1, true, true), NoBlock5());
      hookOnly.truthful == C4.TResumable &&
      C4.IsTerminalAuthority(hookOnly.truthful) &&
      after.effectiveCount == aTerm.effectiveCount
  { }

  // NEGATIVE F2 (CONSERVED): the RAW route binds an OLDER non-displaced arrival
  // (deliberately re-addressed A) — the preserved ADVERSARIAL_SYNTHETIC
  // counterexample. Legal transport EXCLUDES it.
  lemma Reachability_RawOlderNonDisplacedReplayBinds5()
    ensures
      var c := C4.InitComp(C8.State(C8.NoRun, true, 3, C8.YesRun(2), C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [2]));
      var older := C8.Occurrence(1, 2);
      older.bornGen < c.base.generation &&
      !C8.TransportAdmits(c.base, older) &&
      C4.ComposedBind(c, older.runId).base.owner == C8.YesRun(older.runId) &&
      !C4.ComposedBind(c, older.runId).base.pendingStart &&
      C4.ComposedBind(c, older.runId).base.generation == c.base.generation + 1
  { }

  // NEGATIVE F1: abandoned (non-current) operation is a total no-op.
  lemma Reachability_AbandonedOperationNoOp5()
    ensures
      var c := C4.InitComp(SampleBoundState5());
      ComposedStep5(c, false, ITrustedActivation) == c &&
      ComposedStep5(c, false, IBind5(2, 2)) == c
  { }

  // POSITIVE F4: ordinary applied completion WITHOUT committed response yields
  // awaiting_followup (NOT completed).
  lemma Reachability_AwaitingFollowup5()
    ensures
      var c := C4.InitComp(SampleBoundState5());
      var obs := AppliedObs5(1, false, false);
      C8.Admits(c.base, obs.arriving) &&
      C4.ComposedTerminal(c, obs, NoBlock5()).truthful == C4.TAwaitingFollowup &&
      C4.ComposedTerminal(c, obs, NoBlock5()).truthful != C4.TCompleted
  { }

  // POSITIVE F6: eligible marker release is marker-derived and settles once;
  // blocked release retains; obsolete marker discards without publication.
  lemma Reachability_HoldReleaseBranches5()
    ensures
      var mk := C8.YesMarker(C8.Marker(0, C8.YesRun(2), 2, true));
      var cElig := C4.InitComp(C8.State(C8.YesRun(2), false, 2, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, mk, C3.Unavailable, [1, 2]));
      var bcElig := C4.BlockerContext(false, true, true);
      var bcBlock := C4.BlockerContext(true, true, true);
      C4.ComposedRelease(cElig, bcElig, C3.StagnationExhausted).truthful == C4.TResumable &&
      C4.ComposedRelease(cElig, bcElig, C3.StagnationExhausted).effectiveCount == 1 &&
      C4.ComposedRelease(cElig, bcBlock, C3.StagnationExhausted) == cElig &&
      C4.ComposedRelease(
        C4.InitComp(C8.State(C8.YesRun(2), false, 2, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true,
          C8.YesMarker(C8.Marker(0, C8.YesRun(1), 1, true)), C3.Unavailable, [1, 2])),
        bcElig, C3.StagnationExhausted).base.phase == C8.Streaming
  { }

}
