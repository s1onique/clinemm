// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07 -- W3b/COMPILED EXECUTABLE ORACLE
// HARNESS (versioned successor of the C6 harness; the C6 harness/model bytes
// are preserved untouched).
//
// CONTINUATION-06's `Main` emitted S0-S8 only. This successor EXTENDS the
// EXECUTABLE CASE INPUT/OUTPUT of the SAME compiled oracle with the FIRST
// missing production-comparison family -- F2 (the C3 T1d discriminator the real
// seam actually drives) -- and CONSERVES the accepted S0-S8 rows unchanged.
//
// Every row is produced by EXECUTING the verified composed transition
// (`ComposedStep7`, which delegates every ordinary case to the frozen C5
// `ComposedStep5`). NOTHING is handwritten and NO scenario input is the desired
// outcome: each step's input is the INDEPENDENT observation the real seam
// supplies (a trusted activation, a start occurrence identity, a terminal
// observation with its interruption/response flags, or a missing identity).

include "opd01c9c1c7.composed-owner-lifecycle.dfy"

module Opd01C9C1C7Harness {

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

  function AppliedObs(run: C8.RunId, interrupted: bool, committed: bool): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  function NoBlock(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // Emit one row: truthful phase, its committed C8 projection, the accepted
  // owner/pending/displaced/generation, the raw publication stamp, marker
  // presence and the EFFECTIVE settlement count.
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
  // F2 -- the FIRST missing production-comparison family (C3 T1d trace).
  // Scenario inputs are the INDEPENDENT observations the real seam supplies.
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

    // RAW older NON-displaced A replay: the single displaced slot holds B, so
    // the raw bind rule admits the re-addressed older A (observed effect of an
    // ADVERSARIAL_SYNTHETIC arrival -- never a legal local delivery).
    var f8 := M7.ComposedStep7(f7, true, M7.I6(M.IBind5(1, 1)));
    EmitRow("F2_8_OLDER_A_REPLAY_BINDS", f8);

    // Explicit trusted reactivation: pending-start re-established, the
    // adversarially bound A becomes the single DISPLACED slot.
    var f9 := M7.ComposedStep7(f8, true, M7.I6(M.ITrustedActivation));
    EmitRow("F2_9_REACTIVATION", f9);

    // A is now displaced: its replay is a strict no-op.
    var f10 := M7.ComposedStep7(f9, true, M7.I6(M.IBind5(1, 1)));
    EmitRow("F2_10_DISPLACED_A_REPLAY_REJECTED", f10);

    // Missing identity: an arrival carrying NO run identity.
    var f11 := M7.ComposedStep7(f10, true, M7.IMissingIdentity7);
    EmitRow("F2_11_MISSING_IDENTITY_REJECTED", f11);

    // Genuine C from its OWN authentic start (run 3).
    var f12 := M7.ComposedStep7(f11, true, M7.I6(M.IBind5(3, 3)));
    EmitRow("F2_12_C_BIND", f12);

    var f13 := M7.ComposedStep7(f12, true, M7.I6(M.ITerminal5(AppliedObs(3, true, true), NoBlock())));
    EmitRow("F2_13_C_TERMINAL", f13);

    // Same-run repeated start conserves authority (no generation advance).
    var f14 := M7.ComposedStep7(f13, true, M7.I6(M.IBind5(3, 3)));
    EmitRow("F2_14_SAME_RUN_REPEAT", f14);

    // Stale foreign terminals cannot mutate the bound current owner C.
    var f15 := M7.ComposedStep7(f14, true, M7.I6(M.ITerminal5(AppliedObs(1, true, true), NoBlock())));
    EmitRow("F2_15_STALE_A_TERMINAL", f15);

    var f16 := M7.ComposedStep7(f15, true, M7.I6(M.ITerminal5(AppliedObs(2, true, true), NoBlock())));
    EmitRow("F2_16_STALE_B_TERMINAL", f16);
  }

  method Main() {
    EmitAcceptedS0S8();
    EmitF2Scenario();
  }
}
