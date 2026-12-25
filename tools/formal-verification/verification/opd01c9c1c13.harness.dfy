// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- versioned qualification successor
// of the C11 ordinary-Q5 corrected-relation harness.
//
// The frozen C10 model and the frozen C11 harness bytes are preserved
// UNTOUCHED; this successor re-includes the same model and emits the SAME ten
// corrected row ids. The ONE correction is evidence-driven and bounded:
//
//   The `cause` argument of `Release10` is a FREE MODEL INPUT -- the committed
//   cause the release writes. The C11 harness instantiates it as
//   `C3.Unavailable` for every release row. The REAL production interrupted
//   release (writer `session-event-turn-complete-interrupted-resumable`)
//   commits the interrupted terminal's OWN cause, observed at the real seam as
//   `execution_stagnation_exhausted` (C13 raw observation:
//   C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED.postCause and the F6_6
//   pre/post cause). A free constant standing in for an observed input is not a
//   correspondence, so this successor PROJECTS the observed cause into the
//   interrupted-release input. Nothing else changes: the ordinary release
//   (`cause == Unavailable`, matching the observed `cause: null`), the retained
//   blocker (no write), the supersede (no effective publication) and the
//   obsolete discard (no write) keep the C11 instantiation exactly.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C13Harness {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // The observed committed cause of the REAL interrupted release. Source-mapped
  // from the real producer (a stagnation stop) and the real release writer.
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
  // deposit path the C11 harness uses (deposit is not a release).
  function OrdinaryDeposited(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, false, false))))
  }

  // =====================================================================
  // ORDINARY Q5 THROUGH THE CORRECTED RELATION `Release10` (conserved from
  // C11: the ordinary release commits `unavailable`, matching the observed
  // `cause: null` at the real seam).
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

  // INTERRUPTED deposited precondition (the A2b/A2d real scenario): marker
  // interrupted=true, occurrence run 1, generation 2.
  function InterruptedDeposited(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))))
  }

  // =====================================================================
  // THE INTERRUPTED ROWS. The ONE C13 correction lives here: the eligible
  // interrupted release is fed the OBSERVED interruption cause
  // (`ObservedInterruptedReleaseCause`) instead of the free `Unavailable`
  // constant, so the committed cause of the release and of every state derived
  // from it (the duplicate re-evaluation's pre/post state) are the real ones.
  // Retention, supersession and the obsolete discard still write nothing, so
  // their cause stays `unavailable` exactly as observed.
  // =====================================================================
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

  method Main() {
    EmitOrdinaryCorrected();
    EmitInterruptedCorrected();
  }
}

