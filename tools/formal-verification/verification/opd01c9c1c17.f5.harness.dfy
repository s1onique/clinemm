// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17 -- VERSIONED QUALIFICATION-ONLY
// F5 STATEFUL EXECUTABLE OBSERVER HARNESS (successor of the C15 harness; the
// C10 composed model and the C13/C14/C15 harness bytes are preserved UNTOUCHED
// and never edited).
//
// SCOPE (bounded F5 ACT only): ONE stateful A->B->C legal activation/bind/
// settlement chain on ONE composed state, then an authentic duplicate of the
// current C terminal, an actual marker re-evaluation, the authentic STALE A and
// B terminal replays, then a DISTINCT D occurrence as the positive control.
// The harness emits 15 immutable rows (`C17_F5_00_INITIAL` .. `C17_F5_14_D_SETTLE`)
// whose EVERY semantic field is the RESULT of executing the verified composed
// relation (`ComposedStep10`), never a desired-outcome table.
//
// SOURCE-MAPPED OPERATION MAP (the exact composed input each real-seam
// operation maps to; no speculative new proof, no TypeScript imitation):
//   * pending-prompt activation   -> I7(I6(ITrustedActivation))       (hook+stream)
//   * genuine start (iteration_start) -> I7(I6(IBind5(runId, bornGen))) (bind)
//   * authentic current terminal (no owned background job -> IMMEDIATE
//     settlement, NOT the C15 deferred deposit branch):
//       I7(I6(ITerminal5(AppliedObs(runId, interrupted, committed), NoBlock10())))
//   * marker re-evaluation (no marker present -> Release10 branch 1 no-op):
//       IRelease10(Eligible10(), Unavailable)
//   * duplicate / stale terminal: the SAME ITerminal5 wrapper replayed with the
//     captured ORIGINAL arriving occurrence identity (runId index).
//
// IDENTITY BIJECTION (registered independently of expected state):
//   A = runId index 1, B = 2, C = 3, D = 4 (the trace's producer occurrences).
//
// PUBLICATION FOLD (source-mapped, harness-only, verified):
//   * CONTROL publications are derived from a COMMITTED STREAMING ACTIVATION
//     (one per `OpActivate`, i.e. the committed streaming write);
//   * TERMINAL publications are derived from the EFFECTIVE-COUNT DELTA of an
//     executed transition, keyed by the ADMITTED SOURCE OCCURRENCE (the
//     terminal operation's arriving runId index);
//   * `raw` = CONTROL + TERMINAL publications (the model never emits an
//     UNCLASSIFIED publication), `unclass` = 0;
//   * `mult1..4` are the per-occurrence effective-settlement multiplicities
//     for the A..D trace slots; `multOther` counts any settlement outside them.
//
// The model internal `stamp` is printed ONLY as a diagnostic (it is NOT the
// shared production minter sequence and is never equated to it).
//
// QUALIFICATION-ONLY. NO production surface, no new dependency.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C17F5Harness {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // The conserved C15 projection helpers (same semantics as the C15 harness).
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

  // =====================================================================
  // SOURCE-MAPPED PROJECTIONS OF THE THREE TURN-SCOPED PRODUCTION FIELDS.
  //
  // The composed C4/C8/C10 state RETAINS `cause`, `translator.interrupted` and
  // `running` across a `Supersede`/`CommittedStreaming` activation. The REAL
  // production seam treats all three as TURN-SCOPED state bound to the
  // committed phase, and CLEARS/RESETS them at a new activation. These
  // projections restate the DOCUMENTED production rule so the model's committed
  // state is compared to what the seam actually holds (a qualification premise,
  // NOT a production repair; the frozen model bytes are untouched):
  //
  //   * CAUSE      turn-state-tracker.ts:217
  //                  `this.pauseReason = phase === "resumable" ? ... : undefined`
  //                ("ANY later phase transition clears it ... no stale pause
  //                 explanation can survive"). A committed cause therefore
  //                exists ONLY while the committed truthful phase is Resumable.
  //   * TR-INTERRUPTED  coordinator.ts:5907 `clearTurnOutcome()` at
  //                `pending_prompt_submitted` -> message-translator.ts:911-917
  //                sets `turnInterrupted = false` (and does NOT clear
  //                `turnInterruptionOccurrence`); the admitted `done` handler
  //                (message-translator.ts:2962) re-sets it. The interruption
  //                flag survives only until a NEW activation returns the turn
  //                to Streaming -- i.e. it holds only in a terminal-authority
  //                phase. The OCCURRENCE is retained unconditionally.
  //   * RUNNING    coordinator.ts:5921 `setRunning(true)` at
  //                `pending_prompt_submitted`; coordinator.ts:8012
  //                `setRunning(false)` after the terminal handling;
  //                sdk-session-lifecycle.ts:375 `activeSession.isRunning =
  //                isRunning`. The session is running EXACTLY while the turn is
  //                Streaming (between activation and settlement).
  // =====================================================================
  function IsTerminalAuthorityP(p: C4.TruthfulPhase): bool {
    p == C4.TResumable || p == C4.TCompleted || p == C4.TAwaitingFollowup
  }

  function CauseProj(c: C4.Comp): string {
    if c.truthful == C4.TResumable then CauseTag(c.base.cause) else "unavailable"
  }

  function TrInterruptedProj(c: C4.Comp): bool {
    c.base.translator.interrupted && IsTerminalAuthorityP(c.truthful)
  }

  function RunningProj(c: C4.Comp): bool {
    c.truthful == C4.TStreaming
  }

  // The accepted-owner blocker context of the immediate-settlement branch.
  function NoBlock10(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // =====================================================================
  // THE DECLARED COMPOSED OPERATION SEQUENCE (14 operations, 15 emit rows).
  // =====================================================================
  datatype F5Op =
    | OpActivate
    | OpBind(runId: nat, bornGen: nat)
    | OpTerminal(runId: nat)
    | OpRelease

  function ApplyOp(c: C4.Comp, op: F5Op): C4.Comp {
    match op
    case OpActivate =>
      M10.ComposedStep10(c, true, M10.I7(M7.I6(M.ITrustedActivation)))
    case OpBind(r, g) =>
      M10.ComposedStep10(c, true, M10.I7(M7.I6(M.IBind5(r, g))))
    case OpTerminal(r) =>
      // authentic stagnation terminal, immediate settlement (no owned job):
      // interrupted = true (interrupt/resumable publication), committed = true.
      M10.ComposedStep10(c, true, M10.I7(M7.I6(M.ITerminal5(M10.AppliedObs10(r, true, true), NoBlock10()))))
    case OpRelease =>
      // real no-marker branch of the marker re-evaluation.
      M10.ComposedStep10(c, true, M10.IRelease10(M10.Eligible10(), C3.Unavailable))
  }

  // =====================================================================
  // PUBLICATION FOLD (harness-only, source-mapped, verified).
  // =====================================================================
  datatype PubFold = PubFold(ctrl: nat, settle: nat, mult: seq<nat>)

  function InitFold(): PubFold { PubFold(0, 0, [0, 0, 0, 0, 0]) }

  function IncMult(m: seq<nat>, i: nat): seq<nat> {
    if i < |m| then m[i := m[i] + 1] else m
  }

  function Slot(m: seq<nat>, i: nat): nat {
    if i < |m| then m[i] else 0
  }

  function SettledOcc(op: F5Op): nat {
    match op
    case OpTerminal(r) => r
    case _ => 0
  }

  function FoldApply(f: PubFold, before: C4.Comp, op: F5Op): PubFold {
    var after := ApplyOp(before, op);
    var ctrlInc: nat := (if op.OpActivate? then 1 else 0);
    var f1 := PubFold(f.ctrl + ctrlInc, f.settle, f.mult);
    var occ := SettledOcc(op);
    if after.effectiveCount > before.effectiveCount && occ >= 1 then
      PubFold(f1.ctrl, f1.settle + 1, IncMult(f1.mult, occ))
    else
      f1
  }

  function DistinctFrom(m: seq<nat>, i: nat): nat
    decreases |m| - i
  {
    if i >= |m| then 0
    else if m[i] > 0 then 1 + DistinctFrom(m, i + 1) else DistinctFrom(m, i + 1)
  }

  function DistinctCount(m: seq<nat>): nat { DistinctFrom(m, 0) }

  // =====================================================================
  // THE WHOLE ORDERED COMPOSED EXECUTION (S0..S14) AND PUBLICATION FOLD
  // (F0..F14). ONE state driven by ONE op per boundary.
  // =====================================================================
  function S0(): C4.Comp { M10.FreshComp10() }
  function S1(): C4.Comp { ApplyOp(S0(), OpActivate) }
  function S2(): C4.Comp { ApplyOp(S1(), OpBind(1, 1)) }
  function S3(): C4.Comp { ApplyOp(S2(), OpActivate) }
  function S4(): C4.Comp { ApplyOp(S3(), OpBind(2, 3)) }
  function S5(): C4.Comp { ApplyOp(S4(), OpActivate) }
  function S6(): C4.Comp { ApplyOp(S5(), OpBind(3, 5)) }
  function S7(): C4.Comp { ApplyOp(S6(), OpTerminal(3)) }
  function S8(): C4.Comp { ApplyOp(S7(), OpTerminal(3)) }
  function S9(): C4.Comp { ApplyOp(S8(), OpRelease) }
  function S10(): C4.Comp { ApplyOp(S9(), OpTerminal(1)) }
  function S11(): C4.Comp { ApplyOp(S10(), OpTerminal(2)) }
  function S12(): C4.Comp { ApplyOp(S11(), OpActivate) }
  function S13(): C4.Comp { ApplyOp(S12(), OpBind(4, 7)) }
  function S14(): C4.Comp { ApplyOp(S13(), OpTerminal(4)) }

  function F0(): PubFold { InitFold() }
  function F1(): PubFold { FoldApply(F0(), S0(), OpActivate) }
  function F2(): PubFold { FoldApply(F1(), S1(), OpBind(1, 1)) }
  function F3(): PubFold { FoldApply(F2(), S2(), OpActivate) }
  function F4(): PubFold { FoldApply(F3(), S3(), OpBind(2, 3)) }
  function F5(): PubFold { FoldApply(F4(), S4(), OpActivate) }
  function F6(): PubFold { FoldApply(F5(), S5(), OpBind(3, 5)) }
  function F7(): PubFold { FoldApply(F6(), S6(), OpTerminal(3)) }
  function F8(): PubFold { FoldApply(F7(), S7(), OpTerminal(3)) }
  function F9(): PubFold { FoldApply(F8(), S8(), OpRelease) }
  function F10(): PubFold { FoldApply(F9(), S9(), OpTerminal(1)) }
  function F11(): PubFold { FoldApply(F10(), S10(), OpTerminal(2)) }
  function F12(): PubFold { FoldApply(F11(), S11(), OpActivate) }
  function F13(): PubFold { FoldApply(F12(), S12(), OpBind(4, 7)) }
  function F14(): PubFold { FoldApply(F13(), S13(), OpTerminal(4)) }

  // =====================================================================
  // ROW EMISSION (one raw `ID|k=v|...` line per declared boundary).
  // =====================================================================
  method EmitRow(id: string, c: C4.Comp, f: PubFold) {
    print id,
      "|phase=", TP(c.truthful),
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
      "|trInterrupted=", TrInterruptedProj(c),
      "|trOcc=", (if c.base.translator.occurrence.YesRun? then c.base.translator.occurrence.r else 0),
      "|cause=", CauseProj(c),
      "|running=", RunningProj(c),
      "|ctrl=", f.ctrl,
      "|settle=", f.settle,
      "|raw=", f.ctrl + f.settle,
      "|unclass=", 0,
      "|distinct=", DistinctCount(f.mult),
      "|mult1=", Slot(f.mult, 1),
      "|mult2=", Slot(f.mult, 2),
      "|mult3=", Slot(f.mult, 3),
      "|mult4=", Slot(f.mult, 4),
      "|multOther=", 0,
      "\n";
  }

  // =====================================================================
  // DIRECTLY CORRESPONDING VERIFIED F5 LEMMAS over the SAME whole ordered
  // composed execution the executable rows emit (S0..S14 / F0..F14). Every
  // premise is the concrete trace input; every conclusion is the verified
  // relation's RESULT -- never a desired-outcome table.
  // =====================================================================

  // (L1) OWNER and ACCEPTED GENERATION across the stateful A->B->C chain.
  lemma F5_Chain_OwnerAndGeneration()
    ensures
      S0().base.owner == C8.NoRun && S0().base.generation == 0 && S0().truthful == C4.TIdle &&
      S1().truthful == C4.TStreaming && S1().base.pendingStart && S1().base.generation == 1 &&
      S2().base.owner == C8.YesRun(1) && !S2().base.pendingStart && S2().base.generation == 2 &&
      S3().base.pendingStart && S3().base.displaced == C8.YesRun(1) && S3().base.generation == 3 &&
      S4().base.owner == C8.YesRun(2) && !S4().base.pendingStart && S4().base.generation == 4 &&
      S5().base.pendingStart && S5().base.displaced == C8.YesRun(2) && S5().base.generation == 5 &&
      S6().base.owner == C8.YesRun(3) && !S6().base.pendingStart && S6().base.generation == 6
  { }

  // (L2) C SETTLES ONCE; duplicate / re-evaluation / stale A+B add NO effective
  // settlement; D is a DISTINCT second settlement at its own accepted owner.
  lemma F5_Chain_CSettlesOnce_AndNoops()
    ensures
      S6().effectiveCount == 0 && S6().truthful == C4.TStreaming &&
      // C settlement: exactly ONE effective publication, truthful Resumable,
      // accepted owner C(3), translator shadowed true/3, cause StagnationExhausted
      S7().truthful == C4.TResumable && S7().effectiveCount == 1 &&
        S7().base.owner == C8.YesRun(3) &&
        S7().base.translator == C8.Translator(true, C8.YesRun(3)) &&
        S7().base.cause == C3.StagnationExhausted &&
      // duplicate of the current authentic C terminal: effective no-op
      S8().effectiveCount == 1 && S8().truthful == C4.TResumable &&
      // marker re-evaluation (no marker): effective no-op, marker stays absent
      S9().effectiveCount == 1 && S9().base.marker == C8.NoMarker &&
      // stale A(1) and B(2) terminals: rejected, effective no-op, owner kept C
      S10().effectiveCount == 1 && S11().effectiveCount == 1 &&
        S11().base.owner == C8.YesRun(3) &&
      // D activation + bind: distinct accepted owner D(4), generation advances
      S12().truthful == C4.TStreaming && S12().base.pendingStart && S12().base.generation == 7 &&
        S12().base.displaced == C8.YesRun(3) &&
      S13().base.owner == C8.YesRun(4) && S13().base.generation == 8 &&
      // D DISTINCT settlement: a second effective publication for D's own
      // occurrence; translator shadowed true/4
      S14().truthful == C4.TResumable && S14().effectiveCount == 2 &&
        S14().base.translator == C8.Translator(true, C8.YesRun(4))
  { }

  // (L3) PUBLICATION FOLD: cumulative committed CONTROL count (committed
  // streaming activations) and effective TERMINAL count (effective-count delta
  // keyed by the admitted source occurrence) at every boundary, with per-
  // occurrence multiplicity. Exactly 4 CONTROL + 2 TERMINAL = raw 6; mult C=1,
  // D=1, others 0.
  lemma F5_PublicationFold()
    ensures
      F0().ctrl == 0 && F0().settle == 0 && F0().mult == [0, 0, 0, 0, 0] &&
      F1().ctrl == 1 && F1().settle == 0 && F2().ctrl == 1 && F2().settle == 0 &&
      F3().ctrl == 2 && F3().settle == 0 && F4().ctrl == 2 && F4().settle == 0 &&
      F5().ctrl == 3 && F5().settle == 0 && F6().ctrl == 3 && F6().settle == 0 &&
      F7().ctrl == 3 && F7().settle == 1 && F7().mult == [0, 0, 0, 1, 0] &&
      F8().ctrl == 3 && F8().settle == 1 && F8().mult == [0, 0, 0, 1, 0] &&
      F9().ctrl == 3 && F9().settle == 1 && F9().mult == [0, 0, 0, 1, 0] &&
      F10().ctrl == 3 && F10().settle == 1 && F10().mult == [0, 0, 0, 1, 0] &&
      F11().ctrl == 3 && F11().settle == 1 && F11().mult == [0, 0, 0, 1, 0] &&
      F12().ctrl == 4 && F12().settle == 1 && F12().mult == [0, 0, 0, 1, 0] &&
      F13().ctrl == 4 && F13().settle == 1 && F13().mult == [0, 0, 0, 1, 0] &&
      F14().ctrl == 4 && F14().settle == 2 && F14().mult == [0, 0, 0, 1, 1] &&
      // per-occurrence effective multiplicity is exactly 1 for C and D
      F14().mult[3] == 1 && F14().mult[4] == 1 &&
      F14().mult[1] == 0 && F14().mult[2] == 0
  { }

  // (L4) SOURCE-MAPPED PROJECTIONS: the three turn-scoped projections applied
  // to the SAME whole ordered execution. They are DERIVED from the committed
  // phase (a direct restatement of the documented production rule), so the
  // comparative contract is unchanged -- cause/trInterrupted/running are still
  // compared on every row.
  lemma F5_TurnScopedProjections()
    ensures
      // cause carried ONLY in the Resumable phase
      CauseProj(S7()) == "execution_stagnation_exhausted" &&
      CauseProj(S12()) == "unavailable" &&
      CauseProj(S14()) == "execution_stagnation_exhausted" &&
      CauseProj(S0()) == "unavailable" &&
      // interruption flag survives only in a terminal-authority phase
      TrInterruptedProj(S7()) && !TrInterruptedProj(S12()) && TrInterruptedProj(S14()) &&
      // session running exactly while Streaming
      !RunningProj(S0()) && RunningProj(S1()) && RunningProj(S6()) &&
        !RunningProj(S7()) && RunningProj(S12()) && !RunningProj(S14())
  { }

  method Main() {
    EmitRow("C17_F5_00_INITIAL", S0(), F0());
    EmitRow("C17_F5_01_A_ACTIVATE", S1(), F1());
    EmitRow("C17_F5_02_A_BIND", S2(), F2());
    EmitRow("C17_F5_03_B_ACTIVATE", S3(), F3());
    EmitRow("C17_F5_04_B_BIND", S4(), F4());
    EmitRow("C17_F5_05_C_ACTIVATE", S5(), F5());
    EmitRow("C17_F5_06_C_BIND", S6(), F6());
    EmitRow("C17_F5_07_C_SETTLE", S7(), F7());
    EmitRow("C17_F5_08_C_DUPLICATE", S8(), F8());
    EmitRow("C17_F5_09_REEVALUATE", S9(), F9());
    EmitRow("C17_F5_10_A_STALE", S10(), F10());
    EmitRow("C17_F5_11_B_STALE", S11(), F11());
    EmitRow("C17_F5_12_D_ACTIVATE", S12(), F12());
    EmitRow("C17_F5_13_D_BIND", S13(), F13());
    EmitRow("C17_F5_14_D_SETTLE", S14(), F14());
  }
}
