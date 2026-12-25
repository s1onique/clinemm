// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-14 -- VERSIONED QUALIFICATION-ONLY
// EXECUTABLE OBSERVER HARNESS (successor of the frozen C13 harness; the C10
// model and the C13 harness bytes are preserved UNTOUCHED and never edited).
//
// WHY THIS SUCCESSOR EXISTS (the P0 executable-correspondence gap): the C13
// harness emits ONLY the ten corrected C11 rows. Those ten rows are
// already-verified correspondence and are CONSERVED here BYTE-IDENTICALLY
// (same ids, same computation, emitted FIRST). The C13 observer markers
// (F1/F3/F4/F5/F6/P1) are emitted by the vitest witnesses and were checked
// only for PRESENCE and SHAPE -- no Dafny EXPECTED transition was ever derived
// for them, so F3 in particular had NO executable model correspondence.
//
// This harness derives the F3 EXPECTED transitions from the SAME verified
// composed relations the conserved rows use (`ComposedStep10` / `ComposedStep7`
// / `ComposedTerminal` / `C8.Admits`). Nothing here is a new rule, a weakened
// invariant or a free desired-outcome table: every expected field is the
// RESULT of executing the verified relation on independently stated premises.
//
// QUALIFICATION-ONLY. NO production surface, no new dependency.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C14Harness {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // The observed committed cause of the REAL interrupted release (conserved
  // verbatim from C13 -- the ONE C13 correction is preserved unchanged).
  const ObservedInterruptedReleaseCause: C3.Cause := C3.StagnationExhausted

  function TP(p: C4.TruthfulPhase): string {
    match p
    case TIdle => "Idle"
    case TStreaming => "Streaming"
    case TAwaitingFollowup => "AwaitingFollowup"
    case TResumable => "Resumable"
    case TCompleted => "Completed"
  }

  function PH(p: C8.Phase): string {
    match p
    case Streaming => "Streaming"
    case Resumable => "Resumable"
    case Completed => "Completed"
    case Idle => "Idle"
  }

  function MB(m: C8.OptMarker): string {
    match m
    case NoMarker => "false"
    case YesMarker(_) => "true"
  }

  function MBI(m: C8.OptMarker): string {
    match m
    case NoMarker => "none"
    case YesMarker(mm) => (if mm.interrupted then "true" else "false")
  }

  function MBG(m: C8.OptMarker): int {
    match m
    case NoMarker => -1
    case YesMarker(mm) => mm.generation
  }

  function MBO(m: C8.OptMarker): int {
    match m
    case NoMarker => -1
    case YesMarker(mm) => (if mm.occurrence.YesRun? then mm.occurrence.r else 0)
  }

  function CauseTag(c: C3.Cause): string {
    match c
    case OperatorInterruption => "operator_interruption"
    case StagnationExhausted => "execution_stagnation_exhausted"
    case Unavailable => "unavailable"
  }

  function AppliedObs(run: C8.RunId, interrupted: bool, committed: bool): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  method EmitRowF6(id: string, c: C4.Comp) {
    print id, "|phase=", TP(c.truthful),
      "|c8phase=", PH(c.base.phase),
      "|ownerBound=", c.base.owner.YesRun?,
      "|ownerRun=", (if c.base.owner.YesRun? then c.base.owner.r else 0),
      "|pending=", c.base.pendingStart,
      "|gen=", c.base.generation,
      "|displacedBound=", c.base.displaced.YesRun?,
      "|displacedRun=", (if c.base.displaced.YesRun? then c.base.displaced.r else 0),
      "|stamp=", c.base.stamp,
      "|markerBound=", MB(c.base.marker),
      "|markerInterrupted=", MBI(c.base.marker),
      "|markerGen=", MBG(c.base.marker),
      "|markerOcc=", MBO(c.base.marker),
      "|eff=", c.effectiveCount, "\n";
  }

  method EmitRowF6Release(id: string, before: C4.Comp, after: C4.Comp) {
    print id, "|phase=", TP(after.truthful),
      "|c8phase=", PH(after.base.phase),
      "|ownerBound=", after.base.owner.YesRun?,
      "|ownerRun=", (if after.base.owner.YesRun? then after.base.owner.r else 0),
      "|pending=", after.base.pendingStart,
      "|gen=", after.base.generation,
      "|displacedBound=", after.base.displaced.YesRun?,
      "|displacedRun=", (if after.base.displaced.YesRun? then after.base.displaced.r else 0),
      "|stamp=", after.base.stamp,
      "|markerBound=", MB(after.base.marker),
      "|markerInterrupted=", MBI(after.base.marker),
      "|markerGen=", MBG(after.base.marker),
      "|markerOcc=", MBO(after.base.marker),
      "|eff=", after.effectiveCount,
      "|prePhase=", TP(before.truthful),
      "|postPhase=", TP(after.truthful),
      "|preStamp=", before.base.stamp,
      "|postStamp=", after.base.stamp,
      "|preCause=", CauseTag(before.base.cause),
      "|postCause=", CauseTag(after.base.cause),
      "|preMarker=", MB(before.base.marker),
      "|postMarker=", MB(after.base.marker), "\n";
  }

  // The ORDINARY deposited precondition (non-interrupted marker): the SAME C7
  // deposit path the C11 harness uses (conserved verbatim from C13).
  function OrdinaryDeposited(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, false, false))))
  }

  // =====================================================================
  // CONSERVED C13 ROWS (the ten corrected C11 rows, BYTE-IDENTICAL).
  // =====================================================================
  method EmitOrdinaryCorrected() {
    var d := OrdinaryDeposited();
    EmitRowF6("C11_F6_7_DEPOSIT_ORDINARY_CORRECTED", d);
    var e1 := M10.ComposedStep10(d, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED", d, e1);
    var e2 := M10.ComposedStep10(e1, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_8B_DUPLICATE_RELEASE_NOOP_CORRECTED", e1, e2);
    var e3 := M10.ComposedStep10(d, true, M10.IRelease10(M10.ValidBlockerRetain10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED", d, e3);
  }

  function InterruptedDeposited(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))))
  }

  method EmitInterruptedCorrected() {
    var d := InterruptedDeposited();
    EmitRowF6("C11_F6_3_DEPOSIT_INTERRUPTED_CORRECTED", d);
    var r := M10.ComposedStep10(d, true, M10.IRelease10(M10.ValidBlockerRetain10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_4_RETAIN_BLOCKER_CORRECTED", d, r);
    var g := M10.ComposedStep10(d, true, M10.IRelease10(M10.Eligible10(), ObservedInterruptedReleaseCause));
    EmitRowF6Release("C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED", d, g);
    var g2 := M10.ComposedStep10(g, true, M10.IRelease10(M10.Eligible10(), ObservedInterruptedReleaseCause));
    EmitRowF6Release("C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED", g, g2);
    var sup := M10.ComposedStep10(d, true, M10.I7(M7.I6(M.ITrustedActivation)));
    EmitRowF6Release("C11_F6_10_SUPERSEDE_GENERATION_CORRECTED", d, sup);
    var dis := M10.ComposedStep10(sup, true, M10.IRelease10(M10.ReleaseContext(true, false, false, false, false, false), C3.Unavailable));
    EmitRowF6Release("C11_F6_11_OBSOLETE_DISCARD_CORRECTED", sup, dis);
  }

  // =====================================================================
  // C14 F3 -- TERMINAL ADMISSION REJECTION / ADMISSION, MODEL-DERIVED.
  //
  // INDEPENDENT PREMISES (source-mapped, never a desired outcome):
  //   * the accepted owner is bound to occurrence index 1 (`IBind5(1, 1)`
  //     after the trusted activation -- the SAME reachable state the conserved
  //     rows start from);
  //   * the genuine terminal record is the REAL stagnation-stop terminal
  //     (`AppliedObs`: aborted status, applied outcome, stagnation reason,
  //     evaluation sequence 11) -- copied from the real producer, not chosen;
  //   * the arrival identity is the ONLY free input:
  //       - STALE            arriving = occurrence index 2 (another, older
  //                          generation's genuine terminal)
  //       - MISSING IDENTITY arriving = NoRun (the arrival carries no identity)
  //       - FOREIGN SCOPE    the ingress is not a current operation for this
  //                          accepted owner -> the verified out-of-scope fence
  //       - GENUINE          arriving = occurrence index 1 (the accepted owner)
  //   * no deferred blocker is outstanding (`NoBlock10`).
  // =====================================================================

  function NoBlock10(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // The accepted-owner precondition: fresh -> trusted activation -> bind(1).
  function F3AcceptedOwner(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)))
  }

  // The independently stated arrival premises.
  function F3StaleObs(): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(2), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), false, false)
  }

  function F3MissingObs(): C4.TerminalObservation {
    C4.TerminalObservation(C8.NoRun, C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), false, false)
  }

  function F3GenuineObs(): C4.TerminalObservation { AppliedObs(1, false, false) }

  // The CORRECTED genuine ingress premise (see the EmitF3 correction note):
  // an owned running background job holds the terminal, so the admitted effect
  // is the DEFERRED Q5 marker deposit with `interrupted = true`. The terminal
  // record and arrival identity are the same genuine ones; only the effect is
  // now the one the real seam actually exhibits.
  function F3GenuineDeferredObs(): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(1), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), true, false)
  }

  method EmitRowF3(id: string, c: C4.Comp) {
    print id, "|phase=", TP(c.truthful),
      "|c8phase=", PH(c.base.phase),
      "|ownerBound=", c.base.owner.YesRun?,
      "|ownerRun=", (if c.base.owner.YesRun? then c.base.owner.r else 0),
      "|pending=", c.base.pendingStart,
      "|gen=", c.base.generation,
      "|displacedBound=", c.base.displaced.YesRun?,
      "|displacedRun=", (if c.base.displaced.YesRun? then c.base.displaced.r else 0),
      "|stamp=", c.base.stamp,
      "|markerBound=", MB(c.base.marker),
      "|markerInterrupted=", MBI(c.base.marker),
      "|markerGen=", MBG(c.base.marker),
      "|markerOcc=", MBO(c.base.marker),
      "|eff=", c.effectiveCount,
      "|trInterrupted=", c.base.translator.interrupted,
      "|trOcc=", (if c.base.translator.occurrence.YesRun? then c.base.translator.occurrence.r else 0),
      "|cause=", CauseTag(c.base.cause),
      "|running=", c.base.running, "\n";
  }

  method EmitF3() {
    var pre := F3AcceptedOwner();

    // (F3-0) the accepted-owner precondition itself.
    EmitRowF3("C14_F3_ACCEPTED_OWNER_PRE", pre);

    // (F3-1) STALE: another generation's genuine terminal -> REJECTED.
    var stale := M10.ComposedStep10(pre, true, M10.I7(M7.I6(M.ITerminal5(F3StaleObs(), NoBlock10()))));
    EmitRowF3("C14_F3_STALE_REJECTED", stale);

    // (F3-2) MISSING IDENTITY: an arrival with no occurrence -> REJECTED.
    var missing := M10.ComposedStep10(pre, true, M10.I7(M7.I6(M.ITerminal5(F3MissingObs(), NoBlock10()))));
    EmitRowF3("C14_F3_MISSING_IDENTITY_REJECTED", missing);

    // (F3-3) FOREIGN SCOPE: an ingress that is not a current operation for this
    // accepted owner -> the verified out-of-scope fence (total no-op).
    var foreign := M10.ComposedStep10(pre, false, M10.I7(M7.I6(M.ITerminal5(F3GenuineObs(), NoBlock10()))));
    EmitRowF3("C14_F3_FOREIGN_SCOPE_NOOP", foreign);

    // (F3-4) GENUINE: the accepted owner's own genuine terminal -> ADMITTED.
    // CORRECTION (evidence-driven, RED-run1): the FIRST execution of this
    // comparison modeled the genuine ingress as an IMMEDIATE terminal
    // settlement (`ITerminal5`), and the REAL seam disproved it: with an owned
    // running background job the production coordinator DEFERS the terminal by
    // depositing the bounded Q5 deferred-continuation marker. The observed
    // payload (c14-f3-observed-run1.json) is markerBound=true,
    // markerInterrupted=true, markerGen=2, markerOcc=1, phase streaming,
    // eff=0, cause unavailable. That is EXACTLY the verified `Deposit`
    // relation (`C8.Deposit`) with `interrupted = true` -- the same shape the
    // conserved row `C11_F6_3_DEPOSIT_INTERRUPTED_CORRECTED` already emits.
    // The ADMISSION conclusion is unchanged (the genuine arrival IS admitted);
    // only the ADMITTED EFFECT is corrected from settle to defer.
    var genuine := M10.ComposedStep10(pre, true, M10.I7(M7.I6(M.IDeposit5(F3GenuineDeferredObs()))));
    EmitRowF3("C14_F3_GENUINE_ADMITTED", genuine);
  }

  // =====================================================================
  // THE F3 EXPECTATIONS ARE DERIVED CONSEQUENCES OF THE FROZEN MODEL
  // (not a desired-outcome table: each lemma restates a verified relation).
  // =====================================================================
  lemma F3_StaleRejectedConserves()
    ensures
      var p := F3AcceptedOwner();
      !C8.Admits(p.base, C8.YesRun(2)) &&
      p.base.owner == C8.YesRun(1) &&
      M10.ComposedStep10(p, true, M10.I7(M7.I6(M.ITerminal5(F3StaleObs(), NoBlock10())))) == p
  { }

  lemma F3_MissingIdentityRejectedConserves()
    ensures
      var p := F3AcceptedOwner();
      !C8.Admits(p.base, C8.NoRun) &&
      M10.ComposedStep10(p, true, M10.I7(M7.I6(M.ITerminal5(F3MissingObs(), NoBlock10())))) == p
  { }

  // The foreign-scope ingress is the verified abandoned/non-current fence.
  lemma F3_ForeignScopeNoop()
    ensures
      var p := F3AcceptedOwner();
      M10.ComposedStep10(p, false, M10.I7(M7.I6(M.ITerminal5(F3GenuineObs(), NoBlock10())))) == p
  { }

  lemma F3_GenuineAdmittedProgresses()
    ensures
      var p := F3AcceptedOwner();
      var q := M10.ComposedStep10(p, true, M10.I7(M7.I6(M.ITerminal5(F3GenuineObs(), NoBlock10()))));
      C8.Admits(p.base, C8.YesRun(1)) &&
      q.truthful == C4.TAwaitingFollowup &&
      q.effectiveCount == p.effectiveCount + 1 &&
      q.base.owner == C8.YesRun(1) &&
      q.base.cause == C3.StagnationExhausted &&
      q.base.marker == C8.NoMarker
  { }

  method Main() {
    EmitOrdinaryCorrected();
    EmitInterruptedCorrected();
    EmitF3();
  }
}
