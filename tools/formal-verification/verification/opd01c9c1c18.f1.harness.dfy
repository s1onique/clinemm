// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18 -- VERSIONED QUALIFICATION-ONLY
// F1 TRUSTED-ACTIVATION / REAL-TRANSPORT CORRESPONDENCE HARNESS (successor of
// the C10 composed model; the C10/C7/C6/C5/C4/C1/C8/C3 model bytes are
// preserved UNTOUCHED and never edited).
//
// SCOPE (bounded F1 ACT only): FOUR genuine production F1 traces plus ONE
// harness-only registration negative control, executed over ONE composed
// accepted-owner state each, with a bounded qualification-only SOURCE-MAPPED
// transport/dispatch observation state.
//
// CRITICAL SEPARATION (activation != committed streaming != dispatch != launch
// != occurrence binding):
//   * activation hook      IActivationHook   (supersedes owner/pending/gen,
//                                             RETAINS the committed phase)
//   * committed streaming  ICommittedStreaming (commits Streaming, touches NO
//                                             owner authority)
//   * trusted activation   ITrustedActivation (the production combined boundary:
//                                             hook THEN streaming)
//   * dispatch             the observer `OpDispatch` event: permitted ONLY on a
//                                             CURRENT operation whose activation+
//                                             streaming committed (`armed`). It is
//                                             an INDEPENDENT event -- no dispatch
//                                             count is derived from the phase.
//   * binding              IBind5 -- only the admitted registered arrival binds;
//                                             nothing binds before an authentic
//                                             start.
//
// SOURCE-MAPPED WRITER/PUBLICATION PREMISES (production facts, declared here,
// NEVER inferred from the observed rows):
//   * a host task-start route commits a task-clear CONTROL write
//     (writer `controller-clear-task`) BEFORE its trusted activation;
//   * the host routes' committed streaming write uses `task-start-init-task` /
//     `task-start-reinit-existing-task` -- writers the incumbent C11 classifier
//     leaves UNCLASSIFIED (`unclass`), so one such write per host activation;
//   * the queued `pending_prompt_submitted` trusted activation commits ONE
//     CONTROL write (writer `session-event-pending-prompt-submitted`);
//   * an admitted interruption terminal commits the terminal writer
//     `session-event-turn-complete-interrupted-resumable`.
//
// QUALIFICATION-ONLY. NO production surface, no new dependency.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C18F1Harness {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // The conserved projections (same semantics as the C17 F5 harness).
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

  function CauseTag(c: C3.Cause): string {
    match c
    case OperatorInterruption => "operator_interruption"
    case StagnationExhausted => "execution_stagnation_exhausted"
    case Unavailable => "unavailable"
  }

  // The source-mapped committed-cause projection: a committed cause exists ONLY
  // while the committed truthful phase is Resumable (production turn-state
  // tracker clears `pauseReason` on any later phase transition).
  function CauseProj(c: C4.Comp): string {
    if c.truthful == C4.TResumable then CauseTag(c.base.cause) else "unavailable"
  }

  // The accepted-owner blocker context of the immediate-settlement branch.
  function NoBlock10(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // Source-mapped writer identities (production facts; see header).
  function WInitTask(): string { "task-start-init-task" }
  function WReinit(): string { "task-start-reinit-existing-task" }
  function WPendingPrompt(): string { "session-event-pending-prompt-submitted" }
  function WTerminal(): string { "session-event-turn-complete-interrupted-resumable" }
  function WClearTask(): string { "controller-clear-task" }

  // =====================================================================
  // THE BOUNDED QUALIFICATION-ONLY OBSERVATION STATE.
  //
  // `comp` is the frozen C10 composed state; the remaining fields are the
  // SOURCE-MAPPED translport/dispatch observation state:
  //   registered  the production session-host subscription is installed
  //   armed       a CURRENT operation committed activation + committed
  //               streaming and has not consumed its dispatch permit
  //   dispatch    ACTUAL admitted dispatch events (sdkHost.send)
  //   refused     dispatch attempts refused by the permission predicate
  //   delivery    admitted registered-callback deliveries (authority change)
  //   ctrl        committed CONTROL writes
  //   unclass     committed phase writes the incumbent classifier leaves
  //               unclassified (the host task-start streaming writers)
  //   settle      committed EFFECTIVE terminal settlements
  //   writer      the writer identity of the last committed phase write
  // =====================================================================
  datatype F1Obs = F1Obs(
    comp: C4.Comp,
    registered: bool,
    armed: bool,
    dispatch: nat,
    refused: nat,
    delivery: nat,
    ctrl: nat,
    unclass: nat,
    settle: nat,
    writer: string
  )

  function F1Init(): F1Obs {
    F1Obs(M10.FreshComp10(), false, false, 0, 0, 0, 0, 0, 0, "none")
  }

  // The declared composed/transport operation alphabet.
  datatype F1Op =
    | OpRegister                                        // production subscription
    | OpTaskClearControl                                // task-clear CONTROL write
    | OpActivation(cur: bool, routeWriter: string, viaTransport: bool)
    | OpBind(runId: nat, cur: bool)
    | OpTerminal(runId: nat, cur: bool)
    | OpDispatch(cur: bool)

  // The composed trusted activation (the C10 wrapper over the C7/C5 input).
  function ComposedTrustedActivation(c: C4.Comp, cur: bool): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.ITrustedActivation)))
  }
  function ComposedBind5(c: C4.Comp, cur: bool, r: nat): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.IBind5(r, 0))))
  }
  function ComposedTerminal5(c: C4.Comp, cur: bool, r: nat): C4.Comp {
    M10.ComposedStep10(c, cur,
      M10.I7(M7.I6(M.ITerminal5(M10.AppliedObs10(r, true, true), NoBlock10()))))
  }

  // =====================================================================
  // THE OBSERVATION TRANSITION. Every aggregate (dispatch/delivery/ctrl/
  // unclass/settle) is an INDEPENDENT DELTA computed from the EXECUTED composed
  // operation (`after != before` is the executed commit witness) -- never a
  // phase-derived count and never an expected-from-observed table.
  // =====================================================================
  function ApplyObs(o: F1Obs, op: F1Op): F1Obs {
    match op
    case OpRegister =>
      F1Obs(o.comp, true, o.armed, o.dispatch, o.refused, o.delivery,
        o.ctrl, o.unclass, o.settle, o.writer)
    case OpTaskClearControl =>
      F1Obs(o.comp, o.registered, o.armed, o.dispatch, o.refused, o.delivery,
        o.ctrl + 1, o.unclass, o.settle, WClearTask())
    case OpActivation(cur, routeWriter, viaTransport) =>
      var c2 := ComposedTrustedActivation(o.comp, cur);
      var committed := cur && c2 != o.comp;
      F1Obs(c2,
        o.registered,
        (if committed then true else o.armed),
        o.dispatch,
        o.refused,
        o.delivery + (if committed && viaTransport then 1 else 0),
        o.ctrl + (if committed && viaTransport then 1 else 0),
        o.unclass + (if committed && !viaTransport then 1 else 0),
        o.settle,
        (if committed then routeWriter else o.writer))
    case OpBind(r, cur) =>
      // a registered delivery is REQUIRED: without a real subscriber (NC1) the
      // stimulus never reaches the production listener and no bind exists.
      var c2 := if cur && o.registered then ComposedBind5(o.comp, cur, r) else o.comp;
      var admitted := cur && o.registered && c2 != o.comp;
      F1Obs(c2, o.registered, o.armed, o.dispatch, o.refused,
        o.delivery + (if admitted then 1 else 0),
        o.ctrl, o.unclass, o.settle, o.writer)
    case OpTerminal(r, cur) =>
      var c2 := if cur && o.registered then ComposedTerminal5(o.comp, cur, r) else o.comp;
      var admitted := cur && o.registered && c2 != o.comp;
      var settled := admitted && c2.effectiveCount > o.comp.effectiveCount;
      F1Obs(c2,
        o.registered,
        (if admitted then false else o.armed),
        o.dispatch,
        o.refused,
        o.delivery + (if admitted then 1 else 0),
        o.ctrl,
        o.unclass,
        o.settle + (if settled then 1 else 0),
        (if admitted then WTerminal() else o.writer))
    case OpDispatch(cur) =>
      // dispatch PERMISSION: the operation must be CURRENT and its activation +
      // committed streaming must have committed (`armed`).
      if cur && o.armed then
        F1Obs(o.comp, o.registered, false, o.dispatch + 1, o.refused, o.delivery,
          o.ctrl, o.unclass, o.settle, o.writer)
      else
        F1Obs(o.comp, o.registered, o.armed, o.dispatch, o.refused + 1, o.delivery,
          o.ctrl, o.unclass, o.settle, o.writer)
  }

  // A committed publication total: every committed write is exactly one of
  // CONTROL, UNCLASSIFIED (host task-start streaming) or TERMINAL SETTLEMENT.
  function RawOf(o: F1Obs): nat { o.ctrl + o.unclass + o.settle }

  // =====================================================================
  // THE FOUR GENUINE F1 TRACES + THE REGISTRATION NEGATIVE CONTROL.
  // Each trace derives its initial and pre-state from the EXECUTED composed
  // operations, never from an injected observation.
  // Occurrence map (ONE consistent bijection per trace):
  //   A = runId index 1, B = runId index 2.
  // =====================================================================

  // The genuine production session-host subscription is installed at the first
  // task start (production `subscribeSessionHost`).
  function Subscribed(): F1Obs { ApplyObs(F1Init(), OpRegister) }

  // ---- the SHARED A lifecycle (a genuine initTask producer occurrence) ----
  function AClear(): F1Obs { ApplyObs(Subscribed(), OpTaskClearControl) }
  function AActivate(): F1Obs { ApplyObs(AClear(), OpActivation(true, WInitTask(), false)) }
  function ADispatch(): F1Obs { ApplyObs(AActivate(), OpDispatch(true)) }
  function ABind(): F1Obs { ApplyObs(ADispatch(), OpBind(1, true)) }
  function ASettle(): F1Obs { ApplyObs(ABind(), OpTerminal(1, true)) }

  // ---- R1a: public reinitExistingTaskFromId ----
  function R1A_Clear(): F1Obs { ApplyObs(ASettle(), OpTaskClearControl) }
  function R1A_Reinit(): F1Obs { ApplyObs(R1A_Clear(), OpActivation(true, WReinit(), false)) }

  // ---- R1b: the genuine queued (pending-prompt) producer ----
  function R1B_Queued(): F1Obs {
    ApplyObs(R1A_Reinit(), OpActivation(true, WPendingPrompt(), true))
  }
  function R1B_BindB(): F1Obs { ApplyObs(R1B_Queued(), OpBind(2, true)) }
  function R1B_SettleB(): F1Obs { ApplyObs(R1B_BindB(), OpTerminal(2, true)) }
  function R1B_StaleAStart(): F1Obs { ApplyObs(R1B_SettleB(), OpBind(1, true)) }
  function R1B_StaleADone(): F1Obs { ApplyObs(R1B_StaleAStart(), OpTerminal(1, true)) }

  // ---- R2: a fresh initTask whose emission is dispatched FROM sdkHost.send ----
  function R2_Clear(): F1Obs { ApplyObs(ASettle(), OpTaskClearControl) }
  function R2_Activate(): F1Obs { ApplyObs(R2_Clear(), OpActivation(true, WInitTask(), false)) }
  function R2_Dispatch(): F1Obs { ApplyObs(R2_Activate(), OpDispatch(true)) }
  function R2_BindB(): F1Obs { ApplyObs(R2_Dispatch(), OpBind(2, true)) }
  function R2_SettleB(): F1Obs { ApplyObs(R2_BindB(), OpTerminal(2, true)) }

  // ---- R3: the abandoned initiation fence + the newer B positive control ----
  function R3_AbandonedClear(): F1Obs { ApplyObs(ASettle(), OpTaskClearControl) }
  function R3_AbandonedFencedActivation(): F1Obs {
    ApplyObs(R3_AbandonedClear(), OpActivation(false, WInitTask(), false))
  }
  function R3_ClearB(): F1Obs { ApplyObs(R3_AbandonedFencedActivation(), OpTaskClearControl) }
  function R3_ActivateB(): F1Obs { ApplyObs(R3_ClearB(), OpActivation(true, WInitTask(), false)) }
  function R3_DispatchB(): F1Obs { ApplyObs(R3_ActivateB(), OpDispatch(true)) }
  function R3_BindB(): F1Obs { ApplyObs(R3_DispatchB(), OpBind(2, true)) }
  function R3_SettleB(): F1Obs { ApplyObs(R3_BindB(), OpTerminal(2, true)) }
  function R3_AbandonedFencedActivation2(): F1Obs {
    ApplyObs(R3_SettleB(), OpActivation(false, WInitTask(), false))
  }
  function R3_AbandonedFencedDispatch(): F1Obs {
    ApplyObs(R3_AbandonedFencedActivation2(), OpDispatch(false))
  }

  // ---- NC1: no-op subscription (harness-only registration control) ----
  function NC1_Clear(): F1Obs { ApplyObs(F1Init(), OpTaskClearControl) }
  function NC1_Activate(): F1Obs { ApplyObs(NC1_Clear(), OpActivation(true, WInitTask(), false)) }
  function NC1_Dispatch(): F1Obs { ApplyObs(NC1_Activate(), OpDispatch(true)) }
  function NC1_UndeliveredStart(): F1Obs { ApplyObs(NC1_Dispatch(), OpBind(1, true)) }

  // =====================================================================
  // ROW EMISSION (one raw `ID|k=v|...` line per declared boundary).
  // The model-only `stamp` is printed as a DIAGNOSTIC (never equated to the
  // shared production minter sequence).
  // =====================================================================
  function SrcOcc(c: C4.Comp): nat {
    if c.truthful == C4.TResumable && c.base.translator.occurrence.YesRun?
    then c.base.translator.occurrence.r else 0
  }

  method EmitRow(id: string, o: F1Obs) {
    var c := o.comp;
    var run := if c.base.owner.YesRun? then c.base.owner.r else 0;
    var drun := if c.base.displaced.YesRun? then c.base.displaced.r else 0;
    print id,
      "|phase=", TP(c.truthful),
      "|c8phase=", PH(c.base.phase),
      "|ownerBound=", c.base.owner.YesRun?,
      "|ownerRun=", run,
      "|pending=", c.base.pendingStart,
      "|gen=", c.base.generation,
      "|displacedBound=", c.base.displaced.YesRun?,
      "|displacedRun=", drun,
      "|writer=", o.writer,
      "|dispatch=", o.dispatch,
      "|delivery=", o.delivery,
      "|eff=", c.effectiveCount,
      "|ctrl=", o.ctrl,
      "|raw=", RawOf(o),
      "|unclass=", o.unclass,
      "|reg=", o.registered,
      "|srcOcc=", SrcOcc(c),
      "|cause=", CauseProj(c),
      "|stamp=", c.base.stamp,
      "\n";
  }

  method Main() {
    EmitRow("C18_F1_R1A_00_A_SETTLED", ASettle());
    EmitRow("C18_F1_R1A_01_REINIT_PENDING", R1A_Reinit());
    EmitRow("C18_F1_R1B_00_A_SETTLED", ASettle());
    EmitRow("C18_F1_R1B_01_REINIT_PENDING", R1A_Reinit());
    EmitRow("C18_F1_R1B_02_QUEUED_ACTIVATION", R1B_Queued());
    EmitRow("C18_F1_R1B_03_B_BOUND", R1B_BindB());
    EmitRow("C18_F1_R1B_04_B_SETTLED", R1B_SettleB());
    EmitRow("C18_F1_R1B_05_STALE_A_START", R1B_StaleAStart());
    EmitRow("C18_F1_R1B_06_STALE_A_DONE", R1B_StaleADone());
    EmitRow("C18_F1_R2_00_A_SETTLED", ASettle());
    EmitRow("C18_F1_R2_01_B_AT_SEND", R2_Dispatch());
    EmitRow("C18_F1_R2_02_B_BOUND", R2_BindB());
    EmitRow("C18_F1_R2_03_B_SETTLED", R2_SettleB());
    EmitRow("C18_F1_R3_00_A_SETTLED", ASettle());
    EmitRow("C18_F1_R3_01_B_AT_SEND", R3_DispatchB());
    EmitRow("C18_F1_R3_02_B_BOUND", R3_BindB());
    EmitRow("C18_F1_R3_03_B_SETTLED_BEFORE_RELEASE", R3_SettleB());
    EmitRow("C18_F1_R3_04_ABANDONED_RETURN", R3_AbandonedFencedDispatch());
    EmitRow("C18_F1_NC1_00_NO_SUBSCRIPTION_PENDING", NC1_Dispatch());
    EmitRow("C18_F1_NC1_01_UNDELIVERED_START", NC1_UndeliveredStart());
  }

  // =====================================================================
  // DIRECTLY CORRESPONDING VERIFIED F1 LEMMAS over the SAME executed traces
  // and the SAME mapped operations the compiled rows emit.
  // =====================================================================

  // (L1) ACTIVATION HOOK vs COMMITTED STREAMING vs COMBINED TRUSTED ACTIVATION.
  // Over the pre-state the reinit trace actually reaches (A settled), the hook
  // alone supersedes ownership/generation/pending while RETAINING the committed
  // phase; the committed streaming write commits Streaming and changes NO owner
  // authority; the combined trusted activation is exactly streaming-after-hook.
  lemma F1_HookVsStreamingSeparated()
    ensures
      var c := ASettle().comp;
      var h := M10.ComposedStep10(c, true, M10.I7(M7.I6(M.IActivationHook)));
      var st := M10.ComposedStep10(c, true, M10.I7(M7.I6(M.ICommittedStreaming)));
      // hook: supersedes, retains the committed phase
      h.base.pendingStart && h.base.owner == C8.NoRun &&
      h.base.generation == c.base.generation + 1 &&
      h.base.displaced == c.base.owner &&
      h.truthful == c.truthful && h.base.phase == c.base.phase &&
      // streaming: commits Streaming, touches nothing else
      st.truthful == C4.TStreaming && st.base.phase == C8.Streaming &&
      st.base.owner == c.base.owner && st.base.pendingStart == c.base.pendingStart &&
      st.base.generation == c.base.generation && st.base.displaced == c.base.displaced &&
      st.effectiveCount == c.effectiveCount &&
      // the composed trusted activation IS streaming after the hook
      ComposedTrustedActivation(c, true) ==
        M10.ComposedStep10(h, true, M10.I7(M7.I6(M.ICommittedStreaming))) &&
      R1A_Reinit().comp == ComposedTrustedActivation(c, true)
  { }

  // (L2) REINIT PENDING SUPERSESSION DISPATCHES NOTHING. The reinit trace's
  // dispatched count is UNCHANGED from the settled predecessor, its pending
  // boundary is Streaming with the superseded predecessor in the displaced
  // slot, and NO occurrence is bound.
  lemma F1_ReinitPendingNoDispatch()
    ensures
      R1A_Reinit().dispatch == ASettle().dispatch &&
      R1A_Reinit().dispatch == 1 &&
      R1A_Reinit().armed &&
      R1A_Reinit().comp.base.pendingStart &&
      R1A_Reinit().comp.base.owner == C8.NoRun &&
      R1A_Reinit().comp.base.displaced == C8.YesRun(1) &&
      R1A_Reinit().comp.base.generation == ASettle().comp.base.generation + 1 &&
      R1A_Reinit().comp.truthful == C4.TStreaming &&
      R1A_Reinit().writer == WReinit() &&
      R1A_Reinit().delivery == ASettle().delivery &&
      R1A_Reinit().settle == ASettle().settle
  { }

  // (L3) QUEUED SUCCESSOR SUPERSESSION + REGISTERED BIND. The genuine queued
  // pending-prompt producer commits a SECOND supersession (one CONTROL write,
  // no unclassified streaming write), and the successor B binds its OWN
  // occurrence through the registered callback; A can neither rebind nor
  // mutate the settled successor.
  lemma F1_QueuedSuccessorSupersessionAndBind()
    ensures
      R1B_Queued().comp.base.generation == R1A_Reinit().comp.base.generation + 1 &&
      R1B_Queued().comp.base.pendingStart &&
      R1B_Queued().comp.base.owner == C8.NoRun &&
      R1B_Queued().comp.base.displaced == C8.YesRun(1) &&
      R1B_Queued().comp.truthful == C4.TStreaming &&
      R1B_Queued().ctrl == R1A_Reinit().ctrl + 1 &&
      R1B_Queued().unclass == R1A_Reinit().unclass &&
      R1B_Queued().writer == WPendingPrompt() &&
      R1B_Queued().delivery == R1A_Reinit().delivery + 1 &&
      // B binds its OWN occurrence, only through the registered callback
      R1B_BindB().comp.base.owner == C8.YesRun(2) &&
      !R1B_BindB().comp.base.pendingStart &&
      R1B_BindB().comp.base.generation == R1B_Queued().comp.base.generation + 1 &&
      R1B_BindB().comp.base.displaced == C8.NoRun &&
      R1B_BindB().delivery == R1B_Queued().delivery + 1 &&
      // B settles on its OWN occurrence / cause, ONE further settlement
      R1B_SettleB().comp.truthful == C4.TResumable &&
      R1B_SettleB().comp.effectiveCount == 2 &&
      SrcOcc(R1B_SettleB().comp) == 2 &&
      R1B_SettleB().comp.base.cause == C3.StagnationExhausted &&
      R1B_SettleB().writer == WTerminal() &&
      // the stale A start cannot rebind and the stale A terminal cannot revoke
      R1B_StaleAStart() == R1B_SettleB() &&
      R1B_StaleADone() == R1B_StaleAStart() &&
      SrcOcc(R1B_StaleADone().comp) == 2
  { }

  // (L4) A FRESH SEND IS PERMITTED ONLY AFTER ACTIVATION + COMMITTED STREAMING.
  // Before the activation the dispatch permit is absent (a dispatch attempt is
  // REFUSED, not counted); at the send entry the activation + streaming already
  // committed and NO occurrence is bound yet.
  lemma F1_FreshSendPermittedOnlyAfterActivationStreaming()
    ensures
      // un-armed dispatch is refused, never counted
      !ASettle().armed &&
      ApplyObs(ASettle(), OpDispatch(true)).dispatch == ASettle().dispatch &&
      ApplyObs(ASettle(), OpDispatch(true)).refused == ASettle().refused + 1 &&
      ApplyObs(F1Init(), OpDispatch(true)).dispatch == 0 &&
      // the activation arms; the dispatch follows the committed streaming write
      R2_Activate().armed && R2_Activate().dispatch == ASettle().dispatch &&
      R2_Dispatch().dispatch == R2_Activate().dispatch + 1 &&
      R2_Dispatch().comp.truthful == C4.TStreaming &&
      R2_Dispatch().comp.base.pendingStart &&
      R2_Dispatch().comp.base.owner == C8.NoRun &&
      R2_Dispatch().writer == WInitTask() &&
      R2_Dispatch().refused == R2_Activate().refused &&
      // no binding exists before the authentic start
      R2_Dispatch().comp.base.owner == C8.NoRun &&
      SrcOcc(R2_Dispatch().comp) == 0 &&
      R2_Dispatch().delivery == R2_Activate().delivery &&
      // the authentic B start then binds its own occurrence and settles
      R2_BindB().comp.base.owner == C8.YesRun(2) &&
      R2_BindB().delivery == R2_Dispatch().delivery + 1 &&
      R2_SettleB().comp.effectiveCount == 2 && SrcOcc(R2_SettleB().comp) == 2
  { }

  // (L5) THE ABANDONED START FENCE. Once newer B has settled, the released
  // abandoned initiation performs NO activation, NO committed write and NO
  // dispatch: the composed state, the authority, the publication aggregates and
  // the dispatch count are all conserved; only the REFUSED-attempt counter moves.
  lemma F1_AbandonedFenceNoActivationAfterB()
    ensures
      // the fenced activation of the abandoned intent changed nothing
      R3_AbandonedFencedActivation().comp == R3_AbandonedClear().comp &&
      R3_AbandonedFencedActivation().dispatch == R3_AbandonedClear().dispatch &&
      R3_AbandonedFencedActivation().ctrl == R3_AbandonedClear().ctrl &&
      R3_AbandonedFencedActivation().unclass == R3_AbandonedClear().unclass &&
      R3_AbandonedFencedActivation().writer == R3_AbandonedClear().writer &&
      // abandoned operation is a TOTAL no-op at the composed seam
      ComposedTrustedActivation(R3_AbandonedClear().comp, false) == R3_AbandonedClear().comp &&
      // the newer B positive control binds and settles normally
      R3_BindB().comp.base.owner == C8.YesRun(2) &&
      R3_SettleB().comp.truthful == C4.TResumable &&
      R3_SettleB().comp.effectiveCount == 2 &&
      // the abandoned return is a strict no-op for EVERYTHING observable
      R3_AbandonedFencedActivation2() == R3_SettleB() &&
      R3_AbandonedFencedDispatch().comp == R3_SettleB().comp &&
      R3_AbandonedFencedDispatch().dispatch == R3_SettleB().dispatch &&
      R3_AbandonedFencedDispatch().delivery == R3_SettleB().delivery &&
      R3_AbandonedFencedDispatch().ctrl == R3_SettleB().ctrl &&
      R3_AbandonedFencedDispatch().unclass == R3_SettleB().unclass &&
      R3_AbandonedFencedDispatch().settle == R3_SettleB().settle &&
      R3_AbandonedFencedDispatch().writer == R3_SettleB().writer &&
      R3_AbandonedFencedDispatch().armed == R3_SettleB().armed &&
      // the fenced dispatch attempt is REFUSED, never counted
      R3_AbandonedFencedDispatch().refused == R3_SettleB().refused + 1
  { }

  // (L6) A MISSING SUBSCRIPTION IS NOT A DELIVERY. With no registered
  // production subscriber the stimulus maps to NO composed operation: the
  // pending boundary is conserved, no owner binds, the generation does not
  // move and nothing is delivered. This is a REGISTRATION negative control --
  // it is neither an abandoned operation nor an admitted terminal no-op.
  lemma F1_MissingSubscriptionNotDelivered()
    ensures
      !NC1_Dispatch().registered &&
      NC1_Dispatch().comp.base.pendingStart &&
      NC1_Dispatch().comp.base.owner == C8.NoRun &&
      NC1_Dispatch().comp.base.generation == 1 &&
      NC1_Dispatch().delivery == 0 &&
      NC1_Dispatch().dispatch == 1 &&
      NC1_UndeliveredStart() == NC1_Dispatch() &&
      NC1_UndeliveredStart().comp.base.generation == 1 &&
      NC1_UndeliveredStart().comp.base.owner == C8.NoRun &&
      NC1_UndeliveredStart().delivery == 0 &&
      // the same operation WITH a subscription WOULD have been admitted
      ApplyObs(ApplyObs(NC1_Dispatch(), OpRegister), OpBind(1, true)).comp.base.owner == C8.YesRun(1)
  { }

  // (L7a) PUBLICATION ACCOUNTING over the shared A lifecycle and the reinit row.
  lemma F1_PublicationAccountingA()
    ensures
      (forall o: F1Obs :: RawOf(o) == o.ctrl + o.unclass + o.settle) &&
      ASettle().settle == ASettle().comp.effectiveCount &&
      R1A_Reinit().settle == R1A_Reinit().comp.effectiveCount &&
      ASettle().settle == 1 && ASettle().ctrl == 1 && ASettle().unclass == 1 &&
      RawOf(ASettle()) == 3 &&
      R1A_Reinit().ctrl == 2 && R1A_Reinit().unclass == 2 && RawOf(R1A_Reinit()) == 5 &&
      ASettle().dispatch == 1 && R1A_Reinit().dispatch == 1 &&
      ASettle().refused == 0 && R1A_Reinit().refused == 0 &&
      F1Init().comp.base.generation == 0 && F1Init().dispatch == 0 &&
      F1Init().delivery == 0 && RawOf(F1Init()) == 0
  { }

  // (L7b) PUBLICATION ACCOUNTING over the queued-successor trace.
  lemma F1_PublicationAccountingR1B()
    ensures
      R1B_SettleB().settle == R1B_SettleB().comp.effectiveCount &&
      R1B_SettleB().ctrl == 3 && R1B_SettleB().unclass == 2 &&
      R1B_SettleB().settle == 2 && RawOf(R1B_SettleB()) == 7 &&
      R1B_SettleB().dispatch == 1 && R1B_SettleB().refused == 0 &&
      R1B_Queued().dispatch == 1 && R1B_BindB().dispatch == 1
  { }

  // (L7c) PUBLICATION ACCOUNTING over the fresh-initTask send trace.
  lemma F1_PublicationAccountingR2()
    ensures
      R2_SettleB().settle == R2_SettleB().comp.effectiveCount &&
      R2_SettleB().ctrl == 2 && R2_SettleB().unclass == 2 &&
      R2_SettleB().settle == 2 && RawOf(R2_SettleB()) == 6 &&
      R2_Dispatch().dispatch == 2 && R2_Activate().dispatch == 1 &&
      R2_SettleB().dispatch == 2 && R2_SettleB().refused == 0 &&
      RawOf(R2_Dispatch()) == 5
  { }

  // (L7d) PUBLICATION ACCOUNTING over the abandoned-fence trace.
  lemma F1_PublicationAccountingR3()
    ensures
      R3_SettleB().settle == R3_SettleB().comp.effectiveCount &&
      R3_SettleB().ctrl == 3 && R3_SettleB().unclass == 2 &&
      R3_SettleB().settle == 2 && RawOf(R3_SettleB()) == 7 &&
      R3_DispatchB().dispatch == 2 && R3_SettleB().dispatch == 2 &&
      R3_SettleB().refused == 0 && RawOf(R3_DispatchB()) == 6 &&
      R3_AbandonedClear().ctrl == 2
  { }

}
