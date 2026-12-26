// ACT-CLINEMM-OPD-01-C9-C2-C2 -- R/H SAME-TASK RESUME ACCEPTED-OWNER
// SUPERSESSION: BOUNDED SOURCE-MAPPED QUALIFICATION MODEL (versioned successor
// over the frozen C10 composed-owner lifecycle; every C10/C7/C6/C5/C4/C1/C8/C3
// byte is preserved UNTOUCHED and never edited).
//
// SCOPE (bounded R/H ACT only): the two genuine direct-send same-task Resume
// routes that C9-C2 repaired ---
//   (R) in-place same-task Resume  : `SdkFollowupCoordinator.continueIdleSession`
//   (H) history-rebuild same-task Resume : `SdkFollowupCoordinator.resumeSessionFromTask`
// and the ONE authority kernel both call synchronously immediately before the
// direct send: `SdkSessionEventCoordinator.notifyTrustedTaskActivation()`
// (== `supersedeAcceptedOwner()`).
//
// SOURCE-MAPPED RESUME ORDERING (NOT an assumed copy of the C18 initTask order):
//   In the C18 host task-start routes the order is HOOK THEN committed
//   streaming (`ITrustedActivation`). In the R/H RESUME routes the order is the
//   OPPOSITE and is modelled here exactly as the production source expresses it:
//     1. `askResponse` -> `performCanonicalTurnStart` commits `streaming`
//        (writer `controller-ask-response`),
//     2. the route's own `resetMessageTranslator()` epoch reseed commits
//        `streaming` again (writer `controller-epoch-transition-reseed`),
//     3. the current-operation identity fence,
//     4. `onTrustedTaskActivation()` == the SUPERSESSION HOOK (no phase write),
//     5. `fireAndForgetSend` == the direct send DISPATCH.
//   So the committed phase is ALREADY `Streaming` when the hook supersedes,
//   and the hook itself commits no phase write. `ICommittedStreaming` and
//   `IActivationHook` are therefore exercised SEPARATELY and in THAT order.
//
// QUALIFICATION-ONLY. NO production surface, no new dependency, no weakened
// inherited proof. This is a BOUNDED CONDITIONAL PROOF over the R/H traces below
// -- it is NOT a theorem about arbitrary concurrent replacements, queue/approval
// or the entire transport.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C2C2RhResume {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // CONSERVED PROJECTIONS (same semantics as the C18 harness).
  // =====================================================================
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

  // Source-mapped committed-cause projection: a committed cause exists ONLY
  // while the committed truthful phase is Resumable.
  function CauseProj(c: C4.Comp): string {
    if c.truthful == C4.TResumable then CauseTag(c.base.cause) else "unavailable"
  }

  // Source-mapped committed-occurrence projection: the interruption occurrence
  // is observable ONLY while the committed truthful phase is Resumable.
  function SrcProj(c: C4.Comp): nat {
    if c.truthful == C4.TResumable && c.base.translator.occurrence.YesRun?
    then c.base.translator.occurrence.r else 0
  }

  // =====================================================================
  // SOURCE-MAPPED WRITER IDENTITIES (production facts; see header).
  // =====================================================================
  function WInitTask(): string { "task-start-init-task" }
  function WTerminal(): string { "session-event-turn-complete-interrupted-resumable" }
  function WClearTask(): string { "controller-clear-task" }
  function WAskResponse(): string { "controller-ask-response" }
  function WEpochReseed(): string { "controller-epoch-transition-reseed" }
  function WNone(): string { "none" }

  // =====================================================================
  // THE BOUNDED QUALIFICATION-ONLY OBSERVATION STATE.
  //
  // `comp` is the frozen C10 composed accepted-owner state; the remaining
  // fields are the SOURCE-MAPPED transport/dispatch observations:
  //   registered  the production session-host subscription is installed
  //   armed       a direct-send DISPATCH permit is held (activation committed
  //               for the CURRENT operation and not yet consumed)
  //   dispatch    ACTUAL admitted direct-send dispatches (sdkHost.send)
  //   refused     dispatch attempts refused by the permission predicate
  //   admits      admitted REGISTERED-CALLBACK deliveries that CHANGED the
  //               accepted-owner authority snapshot (the corrected C1 measure)
  //   writer      the writer identity of the last committed phase write
  //
  // `delivery` is NOT a free counter: it is `admits + comp.effectiveCount`
  // (admitted authority-changing callbacks PLUS committed effective terminal
  // settlements) -- exactly the observable the witness reports.
  // =====================================================================
  datatype RhObs = RhObs(
    comp: C4.Comp,
    registered: bool,
    armed: bool,
    dispatch: nat,
    refused: nat,
    admits: nat,
    writer: string
  )

  function RhInit(): RhObs {
    RhObs(M10.FreshComp10(), false, false, 0, 0, 0, WNone())
  }

  function DeliveryOf(o: RhObs): nat { o.admits + o.comp.effectiveCount }

  // The declared composed/transport operation alphabet.
  datatype RhOp =
    | OpRegister                                   // production subscription
    | OpTaskClearControl                           // task-clear CONTROL write
    | OpCommittedStreaming(w: string)              // committed streaming write
    | OpRebind                                     // H: rebound subscription
    | OpActivationHook(cur: bool)                  // the supersession hook only
    | OpTrustedActivation(cur: bool, w: string)    // hook THEN streaming (C18 order)
    | OpDispatch(cur: bool)                        // the direct send
    | OpBind(runId: nat, cur: bool)                // registered B start
    | OpTerminal(runId: nat, cur: bool)            // registered B terminal

  // The composed substeps delegated to the frozen C10 composed transitions.
  function ComposedStreaming(c: C4.Comp, cur: bool): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.ICommittedStreaming)))
  }
  function ComposedHook(c: C4.Comp, cur: bool): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.IActivationHook)))
  }
  function ComposedTrustedActivation(c: C4.Comp, cur: bool): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.ITrustedActivation)))
  }
  function ComposedBind5(c: C4.Comp, cur: bool, r: nat): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.IBind5(r, 0))))
  }
  function ComposedTerminal5(c: C4.Comp, cur: bool, r: nat): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(
      M.ITerminal5(M10.AppliedObs10(r, true, true), NoBlock10()))))
  }

  // The accepted-owner blocker context of the immediate-settlement branch.
  function NoBlock10(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // =====================================================================
  // THE OBSERVATION TRANSITION. Every aggregate (dispatch / admits / armed /
  // writer) is an INDEPENDENT DELTA computed from the EXECUTED composed
  // operation -- never a phase-derived count and never an expected table.
  // =====================================================================
  function ApplyRh(o: RhObs, op: RhOp): RhObs {
    match op
    case OpRegister =>
      RhObs(o.comp, true, o.armed, o.dispatch, o.refused, o.admits, o.writer)
    case OpTaskClearControl =>
      RhObs(o.comp, o.registered, o.armed, o.dispatch, o.refused, o.admits, WClearTask())
    case OpCommittedStreaming(w) =>
      // The RESUME reordering: the committed streaming write is the operation's
      // activation boundary (the hook that follows commits NO phase write), so
      // it is what arms the direct-send permit. A committed streaming write
      // touches NO accepted-owner authority.
      var c2 := ComposedStreaming(o.comp, true);
      var committed := c2 != o.comp;
      RhObs(c2, o.registered,
        (if committed then true else o.armed),
        o.dispatch, o.refused, o.admits, w)
    case OpRebind =>
      RhObs(o.comp, true, o.armed, o.dispatch, o.refused, o.admits, o.writer)
    case OpActivationHook(cur) =>
      var c2 := ComposedHook(o.comp, cur);
      var committed := cur && c2 != o.comp;
      RhObs(c2, o.registered,
        (if committed then true else o.armed),
        o.dispatch, o.refused, o.admits, o.writer)
    case OpTrustedActivation(cur, w) =>
      var c2 := ComposedTrustedActivation(o.comp, cur);
      var committed := cur && c2 != o.comp;
      RhObs(c2, o.registered,
        (if committed then true else o.armed),
        o.dispatch, o.refused, o.admits,
        (if committed then w else o.writer))
    case OpDispatch(cur) =>
      // dispatch PERMISSION: the operation must be CURRENT and its activation
      // must have committed (`armed`). A refused attempt is counted, not
      // admitted.
      if cur && o.armed then
        RhObs(o.comp, o.registered, false, o.dispatch + 1, o.refused, o.admits, o.writer)
      else
        RhObs(o.comp, o.registered, o.armed, o.dispatch, o.refused + 1, o.admits, o.writer)
    case OpBind(r, cur) =>
      // a REGISTERED delivery is REQUIRED: without a real subscriber the
      // stimulus never reaches the production listener and no bind exists.
      var c2 := if cur && o.registered then ComposedBind5(o.comp, cur, r) else o.comp;
      var admitted := cur && o.registered && c2 != o.comp;
      RhObs(c2, o.registered, o.armed, o.dispatch, o.refused,
        o.admits + (if admitted then 1 else 0), o.writer)
    case OpTerminal(r, cur) =>
      var c2 := if cur && o.registered then ComposedTerminal5(o.comp, cur, r) else o.comp;
      var settled := c2.effectiveCount > o.comp.effectiveCount;
      RhObs(c2, o.registered, o.armed, o.dispatch, o.refused, o.admits,
        (if settled then WTerminal() else o.writer))
  }
}
