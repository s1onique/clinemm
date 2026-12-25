// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05 — W3a PRE-CORRECTION DECISIVE TRACE
// HARNESS (RED).
//
// This file includes the FROZEN C4 composed model
// `opd01c9c1c4.composed-owner-lifecycle.dfy` BYTE-EXACT and extends ONLY its
// harness input/observation surface (the ACT explicitly permits exposing the
// existing model behavior unchanged). It does NOT alter the model.
//
// PURPOSE. Emit the EXPECTED per-step rows for the decisive activation-to-
// terminal trace that the real production seam is driven through by the W3a
// comparator:
//
//   A trusted activation -> A bind -> A genuine terminal (settled truthful
//   phase) -> B trusted activation -> B bind -> B genuine terminal.
//
// EXPECTED rows come ONLY from the compiled verified model. The production
// OBSERVED rows are produced separately by the TypeScript comparator through
// the REAL Controller/registered-callback/adapter/producer seam.
//
// The production `SdkTaskStartCoordinator` performs the trusted activation as
// TWO composed substeps: the trusted activation HOOK (`notifyTrustedTaskActivation`
// -> `supersedeAcceptedOwner`, which RETAINS the committed phase) followed
// immediately by the committed `setTurnPhase("streaming")` write. The C4 model
// exposes only the first substep (`ComposedActivate` == `Supersede`). This
// harness records the model's state after EACH step so the divergence at the
// committed-streaming boundary is directly observable.

include "opd01c9c1c4.composed-owner-lifecycle.dfy"

module Opd01C9C1C5PreHarness {

  import M = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  function TP(p: M.TruthfulPhase): string {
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

  function AppliedObs(run: C8.RunId, interrupted: bool, committed: bool): M.TerminalObservation {
    M.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  function NoBlock(): M.BlockerContext { M.BlockerContext(false, true, true) }

  method EmitRow(id: string, c: M.Comp) {
    print id, "|phase=", TP(c.truthful),
      "|c8phase=", PH(c.base.phase),
      "|ownerBound=", c.base.owner.YesRun?,
      "|ownerRun=", (if c.base.owner.YesRun? then c.base.owner.r else 0),
      "|pending=", c.base.pendingStart,
      "|gen=", c.base.generation,
      "|displacedBound=", c.base.displaced.YesRun?,
      "|displacedRun=", (if c.base.displaced.YesRun? then c.base.displaced.r else 0),
      "|eff=", c.effectiveCount, "\n";
  }

  method Main() {
    // Fresh coordinator state: no owner, no pending start, generation 0, Idle.
    var c0 := M.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []));
    EmitRow("S0_FRESH", c0);

    // --- A trusted activation (hook substep only: C4 ComposedActivate) ---
    var c1 := M.ComposedStep(c0, true, M.IActivate);
    EmitRow("S1_A_ACTIVATION", c1);

    // --- A binds its own authentic successor run 1 (bornGen == generation) ---
    var c2 := M.ComposedStep(c1, true, M.IBind(1, 1));
    EmitRow("S2_A_BIND", c2);

    // --- A genuine applied interruption terminal (committed response) ---
    var c3 := M.ComposedStep(c2, true, M.ITerminal(AppliedObs(1, true, true), NoBlock()));
    EmitRow("S3_A_TERMINAL", c3);

    // --- B trusted activation (hook substep only: C4 ComposedActivate) ---
    // C4 retains the settled truthful phase here.
    var c4 := M.ComposedStep(c3, true, M.IActivate);
    EmitRow("S4_B_ACTIVATION", c4);

    // --- B binds its own authentic successor run 2 ---
    var c5 := M.ComposedStep(c4, true, M.IBind(2, 2));
    EmitRow("S5_B_BIND", c5);

    // --- B genuine applied interruption terminal (committed response) ---
    var c6 := M.ComposedStep(c5, true, M.ITerminal(AppliedObs(2, true, true), NoBlock()));
    EmitRow("S6_B_TERMINAL", c6);

    // --- abandoned-operation negative control: a non-current op mutates nothing ---
    var c7 := M.ComposedStep(c3, false, M.IActivate);
    EmitRow("S7_ABANDONED_NOOP", c7);
  }
}
