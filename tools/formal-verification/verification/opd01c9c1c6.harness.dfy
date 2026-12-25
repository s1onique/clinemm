// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06 -- W3b/COMPILED EXECUTABLE ORACLE
// HARNESS for the CORRECTED composed accepted-owner lifecycle successor (W2).
//
// This file includes the VERIFIED C6 composed model
// `opd01c9c1c6.composed-owner-lifecycle.dfy` (which includes the frozen C5 model
// BYTE-EXACT) and defines ONE `Main` that runs the ACTUAL verified
// `ComposedStep5` transition over the full decisive trace, emitting
// deterministic `KEY=VALUE|...` rows. It is compiled with
// `dafny build --target:js` and executed with Node -- the EXPECTED rows come
// only from the compiled verified model.
//
// DIFFERENCES from the frozen C5 harness (both corrections are the W3b S7
// milestone, NOT a new theorem):
//   * S7 now starts from the SETTLED B state (`c6`) -- the context the real
//     seam actually reaches -- instead of from the settled A state (`c3`).
//   * S8 is the POSITIVE CONTROL: from the same settled B state a CURRENT
//     permitted operation still proceeds.
//
// The scenario inputs are independent observations, NEVER the desired outcome.

include "opd01c9c1c6.composed-owner-lifecycle.dfy"

module Opd01C9C1C6Harness {

  import M6 = Opd01C9C1C6ComposedOwnerLifecycle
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

  // Emit one row: the truthful phase, its committed C8 projection, the accepted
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

  method Main() {
    // Fresh coordinator state: no owner, no pending start, generation 0, Idle.
    var c0 := C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    EmitRow("S0_FRESH", c0);

    // A trusted activation: hook THEN committed streaming write.
    var c1 := M.ComposedStep5(c0, true, M.ITrustedActivation);
    EmitRow("S1_A_ACTIVATION", c1);

    // A binds its own authentic successor run 1 (bornGen == generation).
    var c2 := M.ComposedStep5(c1, true, M.IBind5(1, 1));
    EmitRow("S2_A_BIND", c2);

    // A genuine applied interruption terminal (committed response).
    var c3 := M.ComposedStep5(c2, true, M.ITerminal5(AppliedObs(1, true, true), NoBlock()));
    EmitRow("S3_A_TERMINAL", c3);

    // B trusted activation (full: hook + committed streaming).
    var c4 := M.ComposedStep5(c3, true, M.ITrustedActivation);
    EmitRow("S4_B_ACTIVATION", c4);

    // B binds its own authentic successor run 2.
    var c5 := M.ComposedStep5(c4, true, M.IBind5(2, 2));
    EmitRow("S5_B_BIND", c5);

    // B genuine applied interruption terminal (committed response).
    var c6 := M.ComposedStep5(c5, true, M.ITerminal5(AppliedObs(2, true, true), NoBlock()));
    EmitRow("S6_B_TERMINAL", c6);

    // S7 -- ABANDONED in-flight A operation, observed AFTER the independent
    // current B settled. Starts from c6 (settled B), NOT from c3 (settled A).
    var c7 := M.ComposedStep5(c6, false, M.ITrustedActivation);
    EmitRow("S7_ABANDONED_A_AFTER_B_SETTLED", c7);

    // S8 -- POSITIVE CONTROL: from the SAME settled B state a CURRENT permitted
    // operation still proceeds.
    var c8 := M.ComposedStep5(c6, true, M.ITrustedActivation);
    EmitRow("S8_CURRENT_OPERATION_PROCEEDS", c8);
  }
}
