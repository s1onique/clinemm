// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-08 -- W3b/F6 COMPILED EXECUTABLE ORACLE
// HARNESS (versioned successor of the C7 harness; the C7 harness/model bytes and
// every earlier include are preserved untouched).
//
// CONTINUATION-07's `Main` emitted S0-S8 + F2 only. This successor CONSERVES
// those 26 accepted rows unchanged and EXTENDS the EXECUTABLE CASE INPUT/OUTPUT
// of the SAME compiled oracle with the FIRST remaining production family -- F6
// (the real Q5 deferred-continuation marker deposit / retain / release / discard
// lifecycle). Every F6 row is produced by EXECUTING the verified composed
// transition (`ComposedStep7`, delegating to the frozen C5 `ComposedStep5`),
// via the existing verified `IDeposit5` / `IRelease5` case inputs. NOTHING is
// handwritten and NO scenario input is the desired outcome.

include "opd01c9c1c7.composed-owner-lifecycle.dfy"

module Opd01C9C1C8Harness {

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

  // Marker-derived observations (only meaningful when a marker is present).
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
  // F6 -- real Q5 deferred-continuation marker lifecycle.
  // Scenario inputs are the INDEPENDENT observations the real seam supplies.
  // =====================================================================
  method EmitF6Scenario() {
    // (a) INTERRUPTED deferred marker: deposit -> retain under blocker ->
    //     eligible release (marker-derived Resumable), eff exactly once.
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

    // (b) ORDINARY deferred marker: deposit -> eligible release ->
    //     marker-derived AwaitingFollowup (NOT Completed), eff exactly once.
    var h0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var h1 := M7.ComposedStep7(h0, true, M7.I6(M.ITrustedActivation));
    var h2 := M7.ComposedStep7(h1, true, M7.I6(M.IBind5(1, 1)));
    var h3 := M7.ComposedStep7(h2, true, M7.I6(M.IDeposit5(AppliedObs(1, false, false))));
    EmitRowF6("F6_7_DEPOSIT_ORDINARY", h3);
    var h4 := M7.ComposedStep7(h3, true, M7.I6(M.IRelease5(NoBlock(), C3.Unavailable)));
    EmitRowF6("F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP", h4);

    // (c) OBSOLETE marker: deposit at generation 2, newer activation advances
    //     the generation (3), release is a DISCARD with NO publication.
    var k0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var k1 := M7.ComposedStep7(k0, true, M7.I6(M.ITrustedActivation));
    var k2 := M7.ComposedStep7(k1, true, M7.I6(M.IBind5(1, 1)));
    var k3 := M7.ComposedStep7(k2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))));
    EmitRowF6("F6_9_DEPOSIT_BEFORE_SUPERSEDE", k3);
    var k4 := M7.ComposedStep7(k3, true, M7.I6(M.ITrustedActivation));
    EmitRowF6("F6_10_SUPERSEDE_GENERATION", k4);
    var k5 := M7.ComposedStep7(k4, true, M7.I6(M.IRelease5(NoBlock(), C3.Unavailable)));
    EmitRowF6("F6_11_OBSOLETE_DISCARD_NO_PUBLICATION", k5);

    // (d) SCOPE-INVALID release: a current marker with invalid scope is RETAINED
    //     by the frozen model (no publication).
    var s0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    var s1 := M7.ComposedStep7(s0, true, M7.I6(M.ITrustedActivation));
    var s2 := M7.ComposedStep7(s1, true, M7.I6(M.IBind5(1, 1)));
    var s3 := M7.ComposedStep7(s2, true, M7.I6(M.IDeposit5(AppliedObs(1, true, true))));
    var s4 := M7.ComposedStep7(s3, true, M7.I6(M.IRelease5(ScopeInvalid(), C3.Unavailable)));
    EmitRowF6("F6_12_SCOPE_INVALID_RETAIN", s4);
  }

  method Main() {
    EmitAcceptedS0S8();
    EmitF2Scenario();
    EmitF6Scenario();
  }
}
