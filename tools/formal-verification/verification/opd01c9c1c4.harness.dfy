// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-04 — COMPILED EXECUTABLE ORACLE HARNESS
// for the composed accepted-owner lifecycle successor.
//
// This file includes the VERIFIED composed model and defines ONE `Main` that
// runs the ACTUAL verified `ComposedStep` / `ComposedTerminal` / `ComposedRelease`
// transition over a fixed, source-mapped scenario roster, emitting deterministic
// `KEY=VALUE` rows. It is compiled with `dafny build --target:js` and executed
// with Node — the EXPECTED rows come only from the compiled verified model.
//
// The scenario INPUTS are independent observations (a producer payload / context
// / environment), NEVER the desired outcome. Expected rows are produced by the
// verified composition and compared to the REAL production seam by the TS
// comparator.

include "opd01c9c1c4.composed-owner-lifecycle.dfy"

module Opd01C9C1C4Harness {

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

  function BoundState(): C8.State {
    C8.State(C8.YesRun(1), false, 1, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [1])
  }

  function AppliedObs(run: C8.RunId, interrupted: bool, committed: bool): M.TerminalObservation {
    M.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  function RequestedObs(run: C8.RunId): M.TerminalObservation {
    M.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Requested, C3.StagnationReasonToken, C3.YesEval(11)), false, false)
  }

  function NoBlock(): M.BlockerContext { M.BlockerContext(false, true, true) }
  function Blocked(): M.BlockerContext { M.BlockerContext(true, true, true) }

  method Main() {
    var c0 := M.InitComp(BoundState());
    var bc := NoBlock();

    // F4 applied interruption no-hold => Resumable, effective 1
    var r1 := M.ComposedTerminal(c0, AppliedObs(1, true, true), bc);
    print "F4_APPLIED_RESUMABLE=", TP(r1.truthful), "|", r1.effectiveCount, "\n";

    // F4 ordinary completion no committed response => AwaitingFollowup
    var r2 := M.ComposedTerminal(c0, AppliedObs(1, false, false), bc);
    print "F4_AWAITING_FOLLOWUP=", TP(r2.truthful), "|", r2.effectiveCount, "\n";

    // F4 completion WITH committed response => Completed
    var r3 := M.ComposedTerminal(c0, AppliedObs(1, false, true), bc);
    print "F4_COMMITTED_COMPLETED=", TP(r3.truthful), "|", r3.effectiveCount, "\n";

    // F4 valid hold withholds (blocker outstanding) => truthful stays Streaming
    var r4 := M.ComposedTerminal(c0, AppliedObs(1, true, true), Blocked());
    print "F4_HOLD_WITHHOLDS=", TP(r4.truthful), "|", r4.effectiveCount, "\n";

    // F6 requested-only => no authority, no settlement
    var r5 := M.ComposedTerminal(c0, RequestedObs(1), bc);
    print "F6_REQUESTED_ONLY=", TP(r5.truthful), "|", r5.effectiveCount, "\n";

    // F5 duplicate authentic matching terminal: effective count conserved
    var r6 := M.ComposedTerminal(r1, AppliedObs(1, true, true), bc);
    print "F5_DUPLICATE_EFFECTIVE=", TP(r6.truthful), "|", r6.effectiveCount, "\n";

    // F1 abandoned operation: total no-op
    var r7 := M.ComposedStep(c0, false, M.IActivate);
    print "F1_ABANDONED_PENDING=", r7.base.pendingStart, "|", r7.base.generation, "\n";

    // F1/F2 trusted activation: pending start, generation+1, owner NoRun
    var r8 := M.ComposedStep(c0, true, M.IActivate);
    print "F1_ACTIVATION_GEN=", r8.base.generation, "|", r8.base.pendingStart, "|", TP(r8.truthful), "\n";

    // F2 legal successor binds after activation
    var r9 := M.ComposedStep(r8, true, M.IBind(2, 2));
    print "F2_LEGAL_BIND_OWNER=", r9.base.owner.YesRun?, "|", r9.base.pendingStart, "|", r9.base.generation, "\n";

    // F2 raw older non-displaced replay binds (ADVERSARIAL_SYNTHETIC counterexample)
    var cRaw := M.InitComp(C8.State(C8.NoRun, true, 3, C8.YesRun(2), C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, C8.NoMarker, C3.Unavailable, [2]));
    var r10 := M.ComposedBind(cRaw, 1);
    print "F2_RAW_OLDER_BIND=", r10.base.owner.YesRun?, "|", r10.base.pendingStart, "|", r10.base.generation, "\n";

    // F2 displaced predecessor cannot bind
    var r11 := M.ComposedBind(cRaw, 2);
    print "F2_DISPLACED_NOOP=", r11.base.owner.YesRun?, "|", r11.base.generation, "\n";

    // F6 eligible interrupted marker release => Resumable, effective 1
    var mk := C8.YesMarker(C8.Marker(0, C8.YesRun(2), 2, true));
    var cElig := M.InitComp(C8.State(C8.YesRun(2), false, 2, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true, mk, C3.Unavailable, [1, 2]));
    var r12 := M.ComposedRelease(cElig, bc, C3.StagnationExhausted);
    print "F6_RELEASE_ELIGIBLE=", TP(r12.truthful), "|", r12.effectiveCount, "\n";

    // F6 blocked release retains marker/phase
    var r13 := M.ComposedRelease(cElig, Blocked(), C3.StagnationExhausted);
    print "F6_RELEASE_BLOCKED=", TP(r13.truthful), "|", r13.effectiveCount, "|", r13.base.marker.YesMarker?, "\n";

    // F6 obsolete marker discards without publication
    var cObs := M.InitComp(C8.State(C8.YesRun(2), false, 2, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 1, true,
      C8.YesMarker(C8.Marker(0, C8.YesRun(1), 1, true)), C3.Unavailable, [1, 2]));
    var r14 := M.ComposedRelease(cObs, bc, C3.StagnationExhausted);
    print "F6_OBSOLETE_DISCARD=", TP(r14.truthful), "|", r14.effectiveCount, "|", r14.base.marker.NoMarker?, "\n";
  }
}
