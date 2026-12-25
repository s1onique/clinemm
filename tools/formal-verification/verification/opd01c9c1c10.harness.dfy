// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10 -- W3b/F6 COMPILED EXECUTABLE ORACLE
// HARNESS (versioned successor of the C8 harness; the C8 harness/model bytes
// and every earlier include are preserved untouched).
//
// This successor CONSERVES the 39 C8 rows unchanged (26 S0-S8/F2 + 12 F6 +
// the historic F6_12 retaining row) and EXTENDS the executable case input /
// output with the CORRECTED scope-discard relation `ComposedStep10` /
// `Release10`, plus the required positive controls. The corrected cases are
// EXECUTED through the NEW verified transition -- not a lemma, not a helper
// that bypasses the relation.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C10Harness {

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
  function BlockOutstanding(): C4.BlockerContext { C4.BlockerContext(true, true, true) }
  function ScopeInvalid(): C4.BlockerContext { C4.BlockerContext(false, false, true) }

  // Accepted S0-S8/F2 row: EXACTLY the C7 schema (26 rows conserved).
  method EmitRow(id: string, c: C4.Comp) {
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
      "|eff=", c.effectiveCount, "\n";
  }

  // F6 row: the accepted schema PLUS the marker's own fields.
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

  // C10 release row: the F6 schema PLUS the exact PRE/POST comparison fields
  // the corrected case must assert (phase, raw stamp, cause, marker).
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

  // =====================================================================
  // S0-S8 -- the accepted CONTINUATION-06 rows, CONSERVED unchanged.
  // =====================================================================
  method EmitAcceptedS0S8() {
    var c0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    EmitRow("S0_FRESH", c0);

    var c1 := M.ComposedStep5(c0, true, M.ITrustedActivation);
    EmitRow("S1_A_ACTIVATION", c1);

    var c2 := M.ComposedStep5(c1, true, M.IBind5(1, 1));
    EmitRow("S2_A_BIND", c2);

    var c3 := M.ComposedStep5(c2, true, M.ITerminal5(AppliedObs(1, true, true), NoBlock()));
    EmitRow("S3_A_TERMINAL", c3);

    var c4 := M.ComposedStep5(c3, true, M.ITrustedActivation);
    EmitRow("S4_B_ACTIVATION", c4);

    var c5 := M.ComposedStep5(c4, true, M.IBind5(2, 2));
    EmitRow("S5_B_BIND", c5);

    var c6 := M.ComposedStep5(c5, true, M.ITerminal5(AppliedObs(2, true, true), NoBlock()));
    EmitRow("S6_B_TERMINAL", c6);

    var c7 := M.ComposedStep5(c6, false, M.ITrustedActivation);
    EmitRow("S7_ABANDONED_A_AFTER_B_SETTLED", c7);

    var c8 := M.ComposedStep5(c6, true, M.ITrustedActivation);
    EmitRow("S8_CURRENT_OPERATION_PROCEEDS", c8);
  }

  // =====================================================================
  // F2 -- the accepted CONTINUATION-07 family, CONSERVED unchanged.
  // =====================================================================
  method EmitF2Scenario() {
    var f0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    EmitRow("F2_0_FRESH", f0);

    var f1 := M7.ComposedStep7(f0, true, M7.I6(M.ITrustedActivation));
    EmitRow("F2_1_A_ACTIVATION", f1);

    var f2 := M7.ComposedStep7(f1, true, M7.I6(M.IBind5(1, 1)));
    EmitRow("F2_2_A_BIND", f2);

    var f3 := M7.ComposedStep7(f2, true, M7.I6(M.ITerminal5(AppliedObs(1, true, true), NoBlock())));
    EmitRow("F2_3_A_TERMINAL", f3);

    var f4 := M7.ComposedStep7(f3, true, M7.I6(M.ITrustedActivation));
    EmitRow("F2_4_B_ACTIVATION", f4);

    var f5 := M7.ComposedStep7(f4, true, M7.I6(M.IBind5(2, 2)));
    EmitRow("F2_5_B_BIND", f5);

    var f6 := M7.ComposedStep7(f5, true, M7.I6(M.ITerminal5(AppliedObs(2, true, true), NoBlock())));
    EmitRow("F2_6_B_TERMINAL", f6);

    var f7 := M7.ComposedStep7(f6, true, M7.I6(M.ITrustedActivation));
    EmitRow("F2_7_C_ACTIVATION", f7);

    var f8 := M7.ComposedStep7(f7, true, M7.I6(M.IBind5(1, 1)));
    EmitRow("F2_8_OLDER_A_REPLAY_BINDS", f8);

    var f9 := M7.ComposedStep7(f8, true, M7.I6(M.ITrustedActivation));
    EmitRow("F2_9_REACTIVATION", f9);

    var f10 := M7.ComposedStep7(f9, true, M7.I6(M.IBind5(1, 1)));
    EmitRow("F2_10_DISPLACED_A_REPLAY_REJECTED", f10);

    var f11 := M7.ComposedStep7(f10, true, M7.IMissingIdentity7);
    EmitRow("F2_11_MISSING_IDENTITY_REJECTED", f11);

    var f12 := M7.ComposedStep7(f11, true, M7.I6(M.IBind5(3, 3)));
    EmitRow("F2_12_C_BIND", f12);

    var f13 := M7.ComposedStep7(f12, true, M7.I6(M.ITerminal5(AppliedObs(3, true, true), NoBlock())));
    EmitRow("F2_13_C_TERMINAL", f13);

    var f14 := M7.ComposedStep7(f13, true, M7.I6(M.IBind5(3, 3)));
    EmitRow("F2_14_SAME_RUN_REPEAT", f14);

    var f15 := M7.ComposedStep7(f14, true, M7.I6(M.ITerminal5(AppliedObs(1, true, true), NoBlock())));
    EmitRow("F2_15_STALE_A_TERMINAL", f15);

    var f16 := M7.ComposedStep7(f15, true, M7.I6(M.ITerminal5(AppliedObs(2, true, true), NoBlock())));
    EmitRow("F2_16_STALE_B_TERMINAL", f16);
  }

  // =====================================================================
  // F6 -- the FROZEN C8 F6 marker scenario, CONSERVED row-for-row
  // (F6_0..F6_12, including the historic F6_12 retaining row that is the
  // documented historical RED record).
  // =====================================================================
  method EmitF6ScenarioFrozen() {
    var g0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    EmitRowF6("F6_0_FRESH", g0);
    var g1 := M7.ComposedStep7(g0, true, M7.I6(M.ITrustedActivation));
    EmitRowF6("F6_1_ACTIVATION", g1);
    var g2 := M7.ComposedStep7(g1, true, M7.I6(M.IBind5(1, 1)));
    EmitRowF6("F6_2_BIND", g2);
    var g3 := M7.ComposedStep7(g2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))));
    EmitRowF6("F6_3_DEPOSIT_INTERRUPTED", g3);
    var g4 := M7.ComposedStep7(g3, true, M7.I6(M.IRelease5(BlockOutstanding(), C3.Unavailable)));
    EmitRowF6("F6_4_RETAIN_BLOCKER", g4);
    var g5 := M7.ComposedStep7(g4, true, M7.I6(M.IRelease5(NoBlock(), C3.Unavailable)));
    EmitRowF6("F6_5_RELEASE_INTERRUPTED_RESUMABLE", g5);
    var g6 := M7.ComposedStep7(g5, true, M7.I6(M.IRelease5(NoBlock(), C3.Unavailable)));
    EmitRowF6("F6_6_DUPLICATE_RELEASE_NOOP", g6);

    var h0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var h1 := M7.ComposedStep7(h0, true, M7.I6(M.ITrustedActivation));
    var h2 := M7.ComposedStep7(h1, true, M7.I6(M.IBind5(1, 1)));
    var h3 := M7.ComposedStep7(h2, true, M7.I6(M.IDeposit5(AppliedObs(1, false, false))));
    EmitRowF6("F6_7_DEPOSIT_ORDINARY", h3);
    var h4 := M7.ComposedStep7(h3, true, M7.I6(M.IRelease5(NoBlock(), C3.Unavailable)));
    EmitRowF6("F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP", h4);

    var k0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var k1 := M7.ComposedStep7(k0, true, M7.I6(M.ITrustedActivation));
    var k2 := M7.ComposedStep7(k1, true, M7.I6(M.IBind5(1, 1)));
    var k3 := M7.ComposedStep7(k2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))));
    EmitRowF6("F6_9_DEPOSIT_BEFORE_SUPERSEDE", k3);
    var k4 := M7.ComposedStep7(k3, true, M7.I6(M.ITrustedActivation));
    EmitRowF6("F6_10_SUPERSEDE_GENERATION", k4);
    var k5 := M7.ComposedStep7(k4, true, M7.I6(M.IRelease5(NoBlock(), C3.Unavailable)));
    EmitRowF6("F6_11_OBSOLETE_DISCARD_NO_PUBLICATION", k5);

    var s0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var s1 := M7.ComposedStep7(s0, true, M7.I6(M.ITrustedActivation));
    var s2 := M7.ComposedStep7(s1, true, M7.I6(M.IBind5(1, 1)));
    var s3 := M7.ComposedStep7(s2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))));
    var s4 := M7.ComposedStep7(s3, true, M7.I6(M.IRelease5(ScopeInvalid(), C3.Unavailable)));
    EmitRowF6("F6_12_SCOPE_INVALID_RETAIN", s4);
  }


  // The exact deposited precondition state the corrected cases start from.
  function DepositedPrecondition(): C4.Comp {
    var t0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var t1 := M7.ComposedStep7(t0, true, M7.I6(M.ITrustedActivation));
    var t2 := M7.ComposedStep7(t1, true, M7.I6(M.IBind5(1, 1)));
    M7.ComposedStep7(t2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))))
  }

  // =====================================================================
  // F6 CORRECTED CASES -- EXECUTED through the NEW verified relation
  // `ComposedStep10` -> `Release10` (never a lemma/helper bypass).
  // =====================================================================
  method EmitF6CorrectionScenario() {
    var d := DepositedPrecondition();

    // (e1) SCOPE-INVALID DISCARD (corrected successor of F6_12_SCOPE_INVALID_RETAIN).
    // Provenance: old F6_12 expected markerBound=true (retain); the corrected
    // relation discards ONLY the marker (marker false/none/-1/-1) with no
    // publication and everything else conserved.
    var e1 := M10.ComposedStep10(d, true, M10.IRelease10(M10.ScopeInvalid10(), C3.Unavailable));
    EmitRowF6Release("F6_12_SCOPE_INVALID_DISCARD", d, e1);

    // (e2) POSITIVE CONTROL -- a VALID matching outstanding blocker RETAINS the
    // marker (no blanket discard can pass).
    var e2 := M10.ComposedStep10(d, true, M10.IRelease10(M10.ValidBlockerRetain10(), C3.Unavailable));
    EmitRowF6Release("F6_13_VALID_BLOCKER_RETAIN_CONTROL", d, e2);

    // (e3) AUTHORITATIVE PHASE GUARD -> discard BEFORE the blocker, NO
    // publication (no effective count increment). Distinct from e2.
    var e3 := M10.ComposedStep10(d, true, M10.IRelease10(M10.AuthorityPhaseGuard10(), C3.Unavailable));
    EmitRowF6Release("F6_14_AUTHORITATIVE_PHASE_GUARD_DISCARD", d, e3);

    // (e4) OBSOLETE ACCEPTED GENERATION -> same discard-only-marker behaviour.
    var e4 := M10.ComposedStep10(d, true, M10.IRelease10(
      M10.ReleaseContext(true, false, false, false, false, false), C3.Unavailable));
    EmitRowF6Release("F6_15_AUTHORITY_INVALID_DISCARD_CONTROL", d, e4);

    // (e5) ELIGIBLE RELEASE -> marker-derived resumable, ONE publication,
    // marker cleared; and (e6) the REPEATED release is a no-op with NO second
    // effective publication.
    var e5 := M10.ComposedStep10(d, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("F6_16_ELIGIBLE_RELEASE_AFTER_DISCARD_PRECONDITION", d, e5);
    var e6 := M10.ComposedStep10(e5, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable));
    EmitRowF6Release("F6_17_DUPLICATE_RELEASE_NOOP", e5, e6);

    // (e7) REPEATED DISCARD is idempotent with no publication.
    var e7 := M10.ComposedStep10(e1, true, M10.IRelease10(M10.ScopeInvalid10(), C3.Unavailable));
    EmitRowF6Release("F6_18_DISCARD_IDEMPOTENT_NOOP", e1, e7);

    // (e8) CONTAINMENT RECOVERY (unresolved owner/containment failure) -> clear
    // marker and publish truthful resumable ONCE.
    var e8 := M10.ComposedStep10(d, true, M10.IRelease10(
      M10.ReleaseContext(true, true, false, false, false, true), C3.Unavailable));
    EmitRowF6Release("F6_19_CONTAINMENT_RECOVERY_RESUMABLE", d, e8);
  }

  method Main() {
    EmitAcceptedS0S8();
    EmitF2Scenario();
    EmitF6ScenarioFrozen();
    EmitF6CorrectionScenario();
  }
}


