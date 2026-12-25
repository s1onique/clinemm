// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 -- W3b A CORRECTED-RELATION
// ORDINARY-Q5 EXECUTABLE HARNESS (versioned successor of the C10 harness; the
// C10 model/harness bytes and every earlier include are preserved untouched).
//
// This successor EMITS the ordinary (non-interrupted) Q5 rows through the
// CORRECTED relation `ComposedStep10` / `Release10` -- the OLD-relation
// `F6_7_DEPOSIT_ORDINARY` / `F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP` rows are
// historical C8 conservation evidence and are NOT the final comparison target.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C11Harness {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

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

  function NoBlock(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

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

  // The ORDINARY deposited precondition (non-interrupted marker): the SAME
  // C7 deposit path the frozen F6_7 row used (deposit is not a release).
  function OrdinaryDeposited(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, false, false))))
  }

  // =====================================================================
  // W3b A -- ORDINARY Q5 THROUGH THE CORRECTED RELATION `Release10`.
  // =====================================================================
  method EmitOrdinaryCorrected() {
    var d := OrdinaryDeposited();

    // (o1) the ordinary deposit state itself (markerBound true, interrupted
    // false, gen 2, eff 0) -- the precondition the corrected release starts from.
    EmitRowF6("C11_F6_7_DEPOSIT_ORDINARY_CORRECTED", d);

    // (o2) ELIGIBLE ordinary release: marker-derived `awaiting_followup`
    // (NOT completed), ONE effective publication, marker cleared.
    var e1 := M10.ComposedStep10(d, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED", d, e1);

    // (o3) DUPLICATE release: no second effective publication.
    var e2 := M10.ComposedStep10(e1, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_8B_DUPLICATE_RELEASE_NOOP_CORRECTED", e1, e2);

    // (o4) RETAIN under the valid matching blocker: marker retained, no write.
    var e3 := M10.ComposedStep10(d, true, M10.IRelease10(M10.ValidBlockerRetain10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED", d, e3);
  }

  // INTERRUPTED deposited precondition (the A2b/A2d real scenario): marker
  // interrupted=true, occurrence run 1, generation 2.
  function InterruptedDeposited(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))))
  }

  // W3b B: the ACTUAL A2b/A2d rows re-expressed against the CORRECTED
  // relation `Release10` (the C10 ten real comparisons still consume the OLD
  // ComposedStep7 / IRelease5 relation).
  method EmitInterruptedCorrected() {
    var d := InterruptedDeposited();
    EmitRowF6("C11_F6_3_DEPOSIT_INTERRUPTED_CORRECTED", d);

    // RETAIN under the valid matching blocker (no write).
    var r := M10.ComposedStep10(d, true, M10.IRelease10(M10.ValidBlockerRetain10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_4_RETAIN_BLOCKER_CORRECTED", d, r);

    // ELIGIBLE interrupted release -> marker-derived `resumable`, ONE publication.
    var g := M10.ComposedStep10(d, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED", d, g);

    // DUPLICATE release -> no second effective publication.
    var g2 := M10.ComposedStep10(g, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED", g, g2);

    // SUPERSEDE the accepted generation (A2d), then discard the OBSOLETE marker.
    var sup := M10.ComposedStep10(d, true, M10.I7(M7.I6(M.ITrustedActivation)));
    EmitRowF6Release("C11_F6_10_SUPERSEDE_GENERATION_CORRECTED", d, sup);
    var dis := M10.ComposedStep10(sup, true, M10.IRelease10(M10.ReleaseContext(true, false, false, false, false, false), C3.Unavailable));
    EmitRowF6Release("C11_F6_11_OBSOLETE_DISCARD_CORRECTED", sup, dis);
  }

  method Main() {
    EmitOrdinaryCorrected();
    EmitInterruptedCorrected();
  }
}
