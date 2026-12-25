// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10 -- COMPOSED ACCEPTED-OWNER LIFECYCLE
// SCOPE-DISCARD CORRECTION (versioned successor over the frozen C7 model, which
// is included BYTE-EXACT and never modified).
//
// THE DEFECT THIS SUCCESSOR CORRECTS (demonstrated, not hypothesised):
// the frozen C4 `ComposedRelease` conflated an INVALID SCOPE/AUTHORITY with a
// BLOCKER RETENTION:
//
//     else if !(bc.scopeOk && bc.authorityOk && !bc.blockerOutstanding) then c   // RETAIN
//
// The real production `SdkSessionEventCoordinator.reevaluateDeferredContinuation()`
// does NOT retain on invalid scope. It DISCARDS the marker (clears it, writes
// nothing else, publishes nothing) BEFORE it ever evaluates a blocker:
//
//   1. `!marker`                          -> bare no-op
//   2. `!activeSession`                   -> DISCARD marker
//   3. `marker.sessionId != session`      -> DISCARD marker
//   4. `marker.taskId != taskId`          -> DISCARD marker
//   5. `marker.epoch != currentEpoch`     -> DISCARD marker
//   6. `ownerGeneration != accepted`      -> DISCARD marker (obsolete marker)
//   7. phase in {resumable,error,completed} -> DISCARD marker (no publication)
//   8. owner still running                -> RETAIN (bare return)
//   9. unattributable running job         -> RETAIN (fail closed)
//  10. unresolved containment failure     -> clear + publish `resumable`
//  11. otherwise                          -> marker-derived release, once
//
// Branches 2-5 are the release SCOPE guard (`scopeBound`), branch 6 is the
// accepted-owner AUTHORITY fence (`authorityBound`), branch 7 is the committed
// authority PHASE guard, 8/9 are the real BLOCKER retention, 10 is the
// unresolved-owner/containment recovery path and 11 is the eligible release.
//
// QUALIFICATION-ONLY. NO production repair is performed and no production
// semantics are redefined here: this model is a QUALIFICATION MODEL of the
// behaviour the production seam actually exhibits.
//
// `C4.ComposedRelease` (the frozen predecessor relation) is left untouched so
// the conserved historical rows (F6_0..F6_12) remain reproducible. The corrected
// relation `Release10` below is a NEW verified transition and the compiled
// harness DISPATCHES the corrected release case through it.

include "opd01c9c1c7.composed-owner-lifecycle.dfy"

module Opd01C9C1C10ComposedOwnerLifecycle {

  import C7 = Opd01C9C1C7ComposedOwnerLifecycle
  import C5 = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // THE QUALIFICATION-ONLY VERIFIED DISCARD TRANSFORMATION.
  //
  // It preserves EVERY load-bearing field of the composed state -- truthful
  // phase, committed phase, raw stamp, cause, translator, history, owner,
  // pending-start, displaced slot, generation, running, effective count -- and
  // changes ONLY the marker, which becomes `NoMarker`.
  //
  // It deliberately does NOT reuse `C8.Release` for a same-generation marker:
  // `C8.Release` on a matching generation increments the raw stamp and
  // overwrites phase/cause (that is the PUBLICATION behaviour). Calling it with
  // the same phase is NOT a discard.
  // =====================================================================
  function DiscardMarker(c: C4.Comp): C4.Comp {
    var b := c.base;
    C4.Comp(
      C8.State(b.owner, b.pendingStart, b.generation, b.displaced, b.translator,
        b.phase, b.stamp, b.running, C8.NoMarker, b.cause, b.history),
      c.truthful,
      c.effectiveCount
    )
  }

  // =====================================================================
  // SOURCE-MAPPED RELEASE CONTEXT.
  //
  // Every field is a DIRECT production predicate of
  // `reevaluateDeferredContinuation()` -- no invented scope equivalence:
  //   scopeBound         <- activeSession present AND marker.sessionId ==
  //                         activeSession.sessionId AND marker.taskId ==
  //                         current taskId AND marker.epoch == minter epoch
  //   authorityBound     <- marker.ownerGeneration == acceptedOwnerGeneration
  //   authoritativePhase <- getTurnPhase() in {resumable, error, completed}
  //   ownerStillRunning  <- hasRunningBackgroundJobForOwner(session) == true
  //   unattributableJob  <- a running job with ownerSessionId == null
  //   containmentFailed  <- unresolvedContainmentFailuresForOwner(...).length > 0
  // =====================================================================
  datatype ReleaseContext = ReleaseContext(
    scopeBound: bool,
    authorityBound: bool,
    authoritativePhase: bool,
    ownerStillRunning: bool,
    unattributableJob: bool,
    containmentFailed: bool
  )

  // The scope-only negative context (branches 2-5 fail, everything else clean).
  function ScopeInvalid10(): ReleaseContext {
    ReleaseContext(false, true, false, false, false, false)
  }

  // The valid-matching-outstanding-blocker control (branch 8 retains).
  function ValidBlockerRetain10(): ReleaseContext {
    ReleaseContext(true, true, false, true, false, false)
  }

  // The eligible context (branches 2-9 all clean, 10 absent).
  function Eligible10(): ReleaseContext {
    ReleaseContext(true, true, false, false, false, false)
  }

  // The authoritative-phase guard context (branch 7 discards BEFORE the blocker).
  function AuthorityPhaseGuard10(): ReleaseContext {
    ReleaseContext(true, true, true, false, false, false)
  }

  // =====================================================================
  // THE CORRECTED RELEASE RELATION (source-ordered).
  // =====================================================================
  function Release10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause): C4.Comp {
    if c.base.marker.NoMarker? then c                    // branch 1: bare no-op
    else if !rc.scopeBound then DiscardMarker(c)         // branches 2-5
    else if !rc.authorityBound then DiscardMarker(c)     // branch 6 (obsolete)
    else if rc.authoritativePhase then DiscardMarker(c)  // branch 7: before blocker
    else if rc.ownerStillRunning then c                  // branch 8: RETAIN
    else if rc.unattributableJob then c                  // branch 9: RETAIN
    else if rc.containmentFailed then                    // branch 10: recovery
      // PHCF01/PHCF03: the marker is cleared and the truthful `resumable`
      // recovery phase is published (writer
      // `session-event-turn-complete-containment-failed-resumable`).
      C4.Comp(C8.Release(c.base, C8.Resumable, cause), C4.TResumable, c.effectiveCount + 1)
    else                                                 // branch 11: eligible
      var p := C4.MarkerDerivedPhase(c);
      C4.Comp(C8.Release(c.base, C4.ToC8Phase(p), cause), p, c.effectiveCount + 1)
  }

  // =====================================================================
  // THE COMPOSED TRANSITION (dispatched by operation, fenced by the current
  // operation). The conserved C7 case inputs delegate UNCHANGED; the corrected
  // release case is the NEW verified relation.
  // =====================================================================
  datatype ComposedInput10 =
    | I7(inner: C7.ComposedInput7)                    // a C7/C6/C5 case input
    | IRelease10(rc: ReleaseContext, cause: C3.Cause) // the corrected release

  function ComposedStep10(c: C4.Comp, opCurrent: bool, input: ComposedInput10): C4.Comp {
    if !opCurrent then c   // abandoned / non-current operation: total no-op
    else
      match input
      case I7(inner) => C7.ComposedStep7(c, opCurrent, inner)
      case IRelease10(rc, cause) => Release10(c, rc, cause)
  }

  // =====================================================================
  // F6 SCOPE-INVALID DISCARD -- the corrected branch stated precisely.
  // =====================================================================

  // (S1) NO MARKER -> no-op (source branch 1).
  lemma F6_NoMarkerReleaseNoOp10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.NoMarker?
    ensures Release10(c, rc, cause) == c
  { }

  // (S2) ABSENT/MISMATCHED SCOPE -> discard ONLY the marker. Truthful and
  // committed phase, stamp, cause, translator, history, owner, pending-start,
  // displaced slot, generation, running and effective count are ALL conserved.
  lemma F6_ScopeInvalidDiscardsOnlyMarker10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires !rc.scopeBound
    ensures Release10(c, rc, cause) == DiscardMarker(c)
    ensures Release10(c, rc, cause).base.marker == C8.NoMarker
    ensures Release10(c, rc, cause).truthful == c.truthful
    ensures Release10(c, rc, cause).base.phase == c.base.phase
    ensures Release10(c, rc, cause).base.stamp == c.base.stamp
    ensures Release10(c, rc, cause).base.cause == c.base.cause
    ensures Release10(c, rc, cause).base.translator == c.base.translator
    ensures Release10(c, rc, cause).base.history == c.base.history
    ensures Release10(c, rc, cause).base.owner == c.base.owner
    ensures Release10(c, rc, cause).base.pendingStart == c.base.pendingStart
    ensures Release10(c, rc, cause).base.displaced == c.base.displaced
    ensures Release10(c, rc, cause).base.generation == c.base.generation
    ensures Release10(c, rc, cause).base.running == c.base.running
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount
  { }

  // (S3) OBSOLETE ACCEPTED GENERATION -> same discard-only-marker behaviour
  // (source branch 6). Distinct from the matching-outstanding-blocker retain.
  lemma F6_AuthorityInvalidDiscardsOnlyMarker10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound
    requires !rc.authorityBound
    ensures Release10(c, rc, cause) == DiscardMarker(c)
    ensures Release10(c, rc, cause).base.marker == C8.NoMarker
    ensures Release10(c, rc, cause).truthful == c.truthful
    ensures Release10(c, rc, cause).base.stamp == c.base.stamp
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount
  { }

  // (S4) AUTHORITATIVE PHASE GUARD -> discard BEFORE the blocker, no publication.
  // `awaiting_followup` is NOT a guard: this branch is exactly the three-phase
  // guard the source expresses.
  lemma F6_AuthoritativePhaseGuardDiscardsBeforeBlocker10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound
    requires rc.authorityBound
    requires rc.authoritativePhase
    ensures Release10(c, rc, cause) == DiscardMarker(c)
    ensures Release10(c, rc, cause).base.marker == C8.NoMarker
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount
    ensures Release10(c, rc, cause).base.stamp == c.base.stamp
  { }

  // (S5) VALID MATCHING OUTSTANDING BLOCKER -> RETAIN (marker preserved,
  // nothing written). This is the POSITIVE CONTROL that makes a blanket
  // discard unprovable.
  lemma F6_ValidMatchingBlockerRetains10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound && rc.authorityBound
    requires !rc.authoritativePhase
    requires rc.ownerStillRunning
    ensures Release10(c, rc, cause) == c
    ensures Release10(c, rc, cause).base.marker == c.base.marker
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount
  { }

  lemma F6_UnattributableJobRetains10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound && rc.authorityBound
    requires !rc.authoritativePhase
    requires !rc.ownerStillRunning
    requires rc.unattributableJob
    ensures Release10(c, rc, cause) == c
  { }

  // (S6) UNRESOLVED OWNER/CONTAINMENT RECOVERY -> clear the marker and publish
  // the truthful `resumable` recovery phase ONCE (source branch 10).
  lemma F6_ContainmentRecoveryPublishesResumable10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound && rc.authorityBound
    requires !rc.authoritativePhase
    requires !rc.ownerStillRunning
    requires !rc.unattributableJob
    requires rc.containmentFailed
    ensures Release10(c, rc, cause).base.marker == C8.NoMarker
    ensures Release10(c, rc, cause).truthful == C4.TResumable
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount + 1
  { }

  // (S7) ELIGIBLE RELEASE -> marker-derived truthful phase, ONE effective
  // publication, marker cleared (source branch 11).
  lemma F6_EligibleReleaseMarkerDerived10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound && rc.authorityBound
    requires !rc.authoritativePhase
    requires !rc.ownerStillRunning
    requires !rc.unattributableJob
    requires !rc.containmentFailed
    ensures Release10(c, rc, cause).truthful == C4.MarkerDerivedPhase(c)
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount + 1
    ensures Release10(c, rc, cause).base.marker == C8.NoMarker
  { }

  // The interrupted marker resumes; the ordinary marker is an open follow-up.
  lemma F6_ReleasePhaseDistinction10(c: C4.Comp)
    requires c.base.marker.YesMarker?
    ensures c.base.marker.m.interrupted ==> C4.MarkerDerivedPhase(c) == C4.TResumable
    ensures !c.base.marker.m.interrupted ==> C4.MarkerDerivedPhase(c) == C4.TAwaitingFollowup
    ensures !c.base.marker.m.interrupted ==> C4.MarkerDerivedPhase(c) != C4.TCompleted
  { }

  // A repeated release after a successful one is a total no-op: the marker is
  // gone, so branch 1 fires. NO second effective publication.
  lemma F6_DuplicateReleaseNoop10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires rc.scopeBound && rc.authorityBound
    requires !rc.authoritativePhase
    requires !rc.ownerStillRunning
    requires !rc.unattributableJob
    requires !rc.containmentFailed
    ensures Release10(Release10(c, rc, cause), rc, cause) == Release10(c, rc, cause)
    ensures Release10(Release10(c, rc, cause), rc, cause).effectiveCount == c.effectiveCount + 1
  { }

  // A DISCARD is a no-op on a second application too, and it never publishes.
  lemma F6_DiscardIdempotentNoPublication10(c: C4.Comp, rc: ReleaseContext, cause: C3.Cause)
    requires c.base.marker.YesMarker?
    requires !rc.scopeBound
    ensures Release10(Release10(c, rc, cause), rc, cause) == Release10(c, rc, cause)
    ensures Release10(c, rc, cause).effectiveCount == c.effectiveCount
  { }

  // =====================================================================
  // CONSERVATION OF THE FROZEN C7 CASE INPUTS.
  // =====================================================================
  lemma F6_DelegatedInputConserved10(c: C4.Comp, opCurrent: bool, inner: C7.ComposedInput7)
    ensures ComposedStep10(c, opCurrent, I7(inner)) == C7.ComposedStep7(c, opCurrent, inner)
  { }

  lemma F6_AbandonedOperationIsTotalNoOp10(c: C4.Comp, input: ComposedInput10)
    ensures ComposedStep10(c, false, input) == c
  { }


  // =====================================================================
  // NON-VACUITY / REACHABILITY (evidence-driven, over the REAL harness state).
  // =====================================================================

  function FreshComp10(): C4.Comp {
    C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []))
  }

  function AppliedObs10(run: C8.RunId, interrupted: bool, committed: bool): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  // The exact deposited state the REAL scope-invalid witness reaches:
  // fresh -> trusted activation -> bind(1) -> admitted interrupted deposit.
  function DepositedState10(): C4.Comp {
    var t0 := FreshComp10();
    var t1 := C7.ComposedStep7(t0, true, C7.I6(C5.ITrustedActivation));
    var t2 := C7.ComposedStep7(t1, true, C7.I6(C5.IBind5(1, 1)));
    C7.ComposedStep7(t2, true, C7.I6(C5.IDeposit5(AppliedObs10(1, true, true))))
  }

  // POSITIVE (same witness, corrected relation): the deposited state is
  // reachable, the marker is genuinely present, and an out-of-scope release
  // DISCARDS it with NO publication (effective count unchanged) while the
  // truthful/committed phase, owner, generation and stamp are conserved.
  lemma Reachability_ScopeInvalidDiscardsMarker10()
    ensures
      var d := DepositedState10();
      d.base.marker.YesMarker? && d.base.marker.m.generation == 2 &&
      d.truthful == C4.TStreaming && d.effectiveCount == 0 &&
      Release10(d, ScopeInvalid10(), C3.Unavailable).base.marker == C8.NoMarker &&
      Release10(d, ScopeInvalid10(), C3.Unavailable).effectiveCount == 0 &&
      Release10(d, ScopeInvalid10(), C3.Unavailable).truthful == C4.TStreaming &&
      Release10(d, ScopeInvalid10(), C3.Unavailable).base.stamp == d.base.stamp &&
      Release10(d, ScopeInvalid10(), C3.Unavailable).base.generation == 2
  { }

  // POSITIVE CONTROL (required): the SAME deposited state under a VALID
  // matching outstanding blocker RETAINS the marker (a blanket discard cannot
  // pass), and the SAME state under the eligible context RELEASES once.
  lemma Reachability_BlockerRetainAndEligibleReleaseDiffer10()
    ensures
      var d := DepositedState10();
      Release10(d, ValidBlockerRetain10(), C3.Unavailable) == d &&
      Release10(d, Eligible10(), C3.Unavailable).base.marker == C8.NoMarker &&
      Release10(d, Eligible10(), C3.Unavailable).truthful == C4.TResumable &&
      Release10(d, Eligible10(), C3.Unavailable).effectiveCount == 1 &&
      Release10(d, AuthorityPhaseGuard10(), C3.Unavailable).base.marker == C8.NoMarker &&
      Release10(d, AuthorityPhaseGuard10(), C3.Unavailable).effectiveCount == 0
  { }

  // F6_12 PROVENANCE: the historic retaining relation is NOT the corrected one.
  // The frozen C4 release RETAINS the out-of-scope marker (the documented
  // historical RED); the corrected C10 release DISCARDS it.
  lemma F6_HistoricRetainIsCorrectedToDiscard10()
    ensures
      var d := DepositedState10();
      C4.ComposedRelease(d, C4.BlockerContext(false, false, true), C3.Unavailable) == d &&
      C4.ComposedRelease(d, C4.BlockerContext(false, false, true), C3.Unavailable).base.marker.YesMarker? &&
      Release10(d, ScopeInvalid10(), C3.Unavailable).base.marker == C8.NoMarker
  { }

}

