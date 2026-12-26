// ACT-CLINEMM-OPD-01-C9-C2-C2 -- R/H SAME-TASK RESUME ACCEPTED-OWNER
// SUPERSESSION: EXECUTABLE CORRESPONDENCE HARNESS (versioned successor over the
// frozen C10 composed-owner lifecycle; every C10/C7/C6/C5/C4/C1/C8/C3 byte is
// preserved UNTOUCHED).
//
// QUALIFICATION-ONLY. NO production surface, no new dependency.
//
// The compiled oracle executes the SAME verified functions the lemmas below
// prove, and emits one raw `ID|k=v|...` line per declared boundary. The strict
// comparator compares these rows field-by-field against the raw rows emitted by
// the REAL-SEAM witness (`apps/vscode/src/sdk/__tests__/
// opd01c9c2c2.rh-resume-correspondence.test.ts`). No expected state table exists
// anywhere.

include "opd01c9c2c2.rh-resume.dfy"

module Opd01C9C2C2RhHarness {

  import MR = Opd01C9C2C2RhResume
  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // THE SHARED A LIFECYCLE (a genuine initTask producer occurrence).
  // The A route is the production task-start route: task-clear CONTROL write,
  // trusted activation (hook THEN streaming), dispatch, authentic start bind,
  // authentic own terminal.
  // =====================================================================
  function Subscribed(): MR.RhObs { MR.ApplyRh(MR.RhInit(), MR.OpRegister) }
  function AClear(): MR.RhObs { MR.ApplyRh(Subscribed(), MR.OpTaskClearControl) }
  function AActivate(): MR.RhObs {
    MR.ApplyRh(AClear(), MR.OpTrustedActivation(true, MR.WInitTask()))
  }
  function ADispatch(): MR.RhObs { MR.ApplyRh(AActivate(), MR.OpDispatch(true)) }
  function ABind(): MR.RhObs { MR.ApplyRh(ADispatch(), MR.OpBind(1, true)) }
  function ASettle(): MR.RhObs { MR.ApplyRh(ABind(), MR.OpTerminal(1, true)) }

  // =====================================================================
  // TRACE R -- IN-PLACE SAME-TASK RESUME (`continueIdleSession`).
  // Occurrence map: A = runId index 1, B = runId index 2.
  // =====================================================================

  // The resume PRELUDE: the two committed streaming writes (canonical turn
  // start, then the epoch reseed). Both are BEFORE the activation hook and
  // touch NO accepted-owner authority.
  function R_Prelude(): MR.RhObs {
    var o1 := MR.ApplyRh(ASettle(), MR.OpCommittedStreaming(MR.WAskResponse()));
    MR.ApplyRh(o1, MR.OpCommittedStreaming(MR.WEpochReseed()))
  }
  // The direct-send ENTRY: the supersession HOOK, then the dispatch.
  function R_SendEntry(): MR.RhObs {
    var o := MR.ApplyRh(R_Prelude(), MR.OpActivationHook(true));
    MR.ApplyRh(o, MR.OpDispatch(true))
  }
  function R_BStart(): MR.RhObs { MR.ApplyRh(R_SendEntry(), MR.OpBind(2, true)) }
  function R_BTerminal(): MR.RhObs { MR.ApplyRh(R_BStart(), MR.OpTerminal(2, true)) }
  // SEND COMPLETION: the repeated same-run B start conserves authority.
  function R_SendCompletion(): MR.RhObs { MR.ApplyRh(R_BTerminal(), MR.OpBind(2, true)) }

  // =====================================================================
  // TRACE H -- HISTORY-REBUILD SAME-TASK RESUME (`resumeSessionFromTask`).
  // Same operations; the only difference is the REBOUND subscription of the
  // rebuilt session and the rebuilt run's own occurrence (also index 2).
  // =====================================================================
  function H_Rebind(): MR.RhObs { MR.ApplyRh(ASettle(), MR.OpRebind) }
  function H_Prelude(): MR.RhObs {
    var o1 := MR.ApplyRh(H_Rebind(), MR.OpCommittedStreaming(MR.WAskResponse()));
    MR.ApplyRh(o1, MR.OpCommittedStreaming(MR.WEpochReseed()))
  }
  function H_SendEntry(): MR.RhObs {
    var o := MR.ApplyRh(H_Prelude(), MR.OpActivationHook(true));
    MR.ApplyRh(o, MR.OpDispatch(true))
  }
  function H_BStart(): MR.RhObs { MR.ApplyRh(H_SendEntry(), MR.OpBind(2, true)) }
  function H_BTerminal(): MR.RhObs { MR.ApplyRh(H_BStart(), MR.OpTerminal(2, true)) }
  function H_SendCompletion(): MR.RhObs { MR.ApplyRh(H_BTerminal(), MR.OpBind(2, true)) }

  // =====================================================================
  // THE MISSING-HOOK ABLATION TRACE (REVERSIBLE NEGATIVE CONTROL model).
  // The hook is REMOVED from the current operation: the committed streaming
  // writes still arm the send and the dispatch still occurs, but the
  // predecessor A is never superseded, so the independently identified
  // successor B can neither bind nor settle.
  // =====================================================================
  function Abl_Dispatch(): MR.RhObs { MR.ApplyRh(R_Prelude(), MR.OpDispatch(true)) }
  function Abl_BStart(): MR.RhObs { MR.ApplyRh(Abl_Dispatch(), MR.OpBind(2, true)) }
  function Abl_BTerminal(): MR.RhObs { MR.ApplyRh(Abl_BStart(), MR.OpTerminal(2, true)) }

  // =====================================================================
  // THE NO-SUBSCRIPTION (registration-negative) MODEL TRACE.
  // The authentic producer is still dispatched, but with no registered
  // session-host subscriber the delivery never reaches the production listener,
  // so NO bind and NO terminal settlement can exist.
  // =====================================================================
  function NoSub_Prelude(): MR.RhObs {
    var o1 := MR.ApplyRh(MR.RhInit(), MR.OpCommittedStreaming(MR.WAskResponse()));
    MR.ApplyRh(o1, MR.OpCommittedStreaming(MR.WEpochReseed()))
  }
  function NoSub_SendEntry(): MR.RhObs {
    var o := MR.ApplyRh(NoSub_Prelude(), MR.OpActivationHook(true));
    MR.ApplyRh(o, MR.OpDispatch(true))
  }
  function NoSub_BStart(): MR.RhObs { MR.ApplyRh(NoSub_SendEntry(), MR.OpBind(1, true)) }
  function NoSub_BTerminal(): MR.RhObs { MR.ApplyRh(NoSub_BStart(), MR.OpTerminal(1, true)) }

  // The SAME stimulus WITH a registered subscription (positive control).
  function Pos_BStart(): MR.RhObs { MR.ApplyRh(R_SendEntry(), MR.OpBind(2, true)) }

  // =====================================================================
  // ROW EMISSION. One raw `ID|k=v|...` line per declared boundary, in the
  // FROZEN print order the strict comparator validates. `stamp` is model-only
  // DIAGNOSTIC (declared diagnostic-only by the comparator, never compared).
  // =====================================================================
  method EmitRow(id: string, o: MR.RhObs) {
    var c := o.comp;
    var run := if c.base.owner.YesRun? then c.base.owner.r else 0;
    var drun := if c.base.displaced.YesRun? then c.base.displaced.r else 0;
    print id,
      "|phase=", MR.TP(c.truthful),
      "|c8phase=", MR.PH(c.base.phase),
      "|ownerBound=", c.base.owner.YesRun?,
      "|ownerRun=", run,
      "|pending=", c.base.pendingStart,
      "|gen=", c.base.generation,
      "|displacedBound=", c.base.displaced.YesRun?,
      "|displacedRun=", drun,
      "|writer=", o.writer,
      "|dispatch=", o.dispatch,
      "|delivery=", MR.DeliveryOf(o),
      "|eff=", c.effectiveCount,
      "|reg=", o.registered,
      "|srcOcc=", MR.SrcProj(c),
      "|cause=", MR.CauseProj(c),
      "|stamp=", c.base.stamp,
      "\n";
  }

  method Main() {
    EmitRow("RH_R_00_A_SETTLED", ASettle());
    EmitRow("RH_R_01_RESUME_PRELUDE", R_Prelude());
    EmitRow("RH_R_02_SEND_ENTRY", R_SendEntry());
    EmitRow("RH_R_03_B_START", R_BStart());
    EmitRow("RH_R_04_B_TERMINAL", R_BTerminal());
    EmitRow("RH_R_05_SEND_COMPLETION", R_SendCompletion());
    EmitRow("RH_H_00_A_SETTLED", ASettle());
    EmitRow("RH_H_01_RESUME_PRELUDE", H_Prelude());
    EmitRow("RH_H_02_SEND_ENTRY", H_SendEntry());
    EmitRow("RH_H_03_B_START", H_BStart());
    EmitRow("RH_H_04_B_TERMINAL", H_BTerminal());
    EmitRow("RH_H_05_SEND_COMPLETION", H_SendCompletion());
  }

  // =====================================================================
  // SOURCE-MAPPED BOUNDED TRANSITION INVARIANTS over the SAME executed traces
  // and the SAME mapped operations the compiled rows emit. This is a BOUNDED
  // CONDITIONAL proof for the two direct-send Resume routes -- it is NOT a
  // theorem about arbitrary concurrent replacements, queue/approval or the
  // entire transport.
  // =====================================================================

  // (L1) RESUME ORDERING SEPARATION. In the R/H RESUME ordering the committed
  // streaming write comes FIRST and arms the send, the supersession HOOK is a
  // SEPARATE later operation that commits NO phase write, and the prelude
  // touches NO accepted-owner authority.
  lemma RH_ResumeOrderingSeparation()
    ensures
      var pre := ASettle();
      // the prelude commits Streaming while RETAINING the predecessor's authority
      R_Prelude().comp.truthful == C4.TStreaming &&
      R_Prelude().comp.base.phase == C8.Streaming &&
      R_Prelude().comp.base.owner == pre.comp.base.owner &&
      R_Prelude().comp.base.pendingStart == pre.comp.base.pendingStart &&
      R_Prelude().comp.base.generation == pre.comp.base.generation &&
      R_Prelude().comp.base.displaced == pre.comp.base.displaced &&
      R_Prelude().comp.effectiveCount == pre.comp.effectiveCount &&
      R_Prelude().writer == MR.WEpochReseed() &&
      R_Prelude().dispatch == pre.dispatch &&
      R_Prelude().admits == pre.admits &&
      // the hook retains the committed phase and writes NO phase identity
      R_SendEntry().comp.truthful == R_Prelude().comp.truthful &&
      R_SendEntry().comp.base.phase == R_Prelude().comp.base.phase &&
      R_SendEntry().writer == R_Prelude().writer &&
      // the hook IS the supersession (and the prelude was NOT)
      R_Prelude().comp.base.owner == C8.YesRun(1) &&
      R_SendEntry().comp.base.owner == C8.NoRun &&
      R_SendEntry().comp.base.pendingStart
  { }

  // (L2) CONDITIONAL CURRENT-OPERATION DIRECT-SEND ADMISSION. A dispatch is
  // admitted ONLY when the operation is CURRENT and its committed streaming
  // write armed it; every other attempt is REFUSED and counted.
  lemma RH_DirectSendAdmissionConditional()
    ensures
      // un-armed (settled, permit consumed) dispatch is refused
      !ASettle().armed &&
      MR.ApplyRh(ASettle(), MR.OpDispatch(true)).dispatch == ASettle().dispatch &&
      MR.ApplyRh(ASettle(), MR.OpDispatch(true)).refused == ASettle().refused + 1 &&
      // a NON-CURRENT operation's dispatch is refused even when armed
      MR.ApplyRh(R_Prelude(), MR.OpDispatch(false)).dispatch == R_Prelude().dispatch &&
      MR.ApplyRh(R_Prelude(), MR.OpDispatch(false)).refused == R_Prelude().refused + 1 &&
      // the current operation's dispatch after the committed streaming write
      R_Prelude().armed &&
      R_SendEntry().dispatch == R_Prelude().dispatch + 1 &&
      R_SendEntry().dispatch == 2 &&
      R_SendEntry().refused == R_Prelude().refused
  { }

  // (L3) THE H REBIND PREMISE AND THE REGISTRATION NEGATIVE. The rebuilt
  // session's subscription is REQUIRED for the authentic start to reach the
  // production listener; without ANY subscription the same stimulus binds
  // nothing and settles nothing.
  lemma RH_HistoryRebindPremiseAndRegistrationNegative()
    ensures
      // H keeps a registered subscription across its whole trace
      H_Rebind().registered && H_Prelude().registered &&
      H_SendEntry().registered && H_BStart().registered && H_BTerminal().registered &&
      // the negative control: dispatched producer, NO subscriber
      !NoSub_Prelude().registered && !NoSub_SendEntry().registered &&
      NoSub_SendEntry().dispatch == NoSub_Prelude().dispatch + 1 &&
      NoSub_BStart() == NoSub_SendEntry() &&
      NoSub_BTerminal() == NoSub_BStart() &&
      NoSub_BTerminal().comp.base.owner == C8.NoRun &&
      NoSub_BTerminal().comp.base.pendingStart &&
      NoSub_BTerminal().comp.base.generation == 1 &&
      NoSub_BTerminal().comp.effectiveCount == 0 &&
      // the SAME registered route DOES bind
      Pos_BStart().comp.base.owner == C8.YesRun(2) &&
      Pos_BStart().comp.base.generation == 4
  { }

  // (L4) EXACT SUPERSESSION / BIND GENERATION EFFECTS, AND NO OWNER BEFORE THE
  // AUTHENTIC START. Each boundary moves the generation by an EXACT amount.
  lemma RH_ExactGenerationEffectsAndNoOwnerBeforeStart()
    ensures
      ASettle().comp.base.generation == 2 &&
      R_Prelude().comp.base.generation == 2 &&
      R_SendEntry().comp.base.generation == 3 &&   // exactly ONE supersession
      R_SendEntry().comp.base.owner == C8.NoRun &&
      R_SendEntry().comp.base.displaced == C8.YesRun(1) &&
      R_SendEntry().comp.base.pendingStart &&
      R_BStart().comp.base.generation == 4 &&      // bind FROM pending: +1
      R_BStart().comp.base.owner == C8.YesRun(2) &&
      !R_BStart().comp.base.pendingStart &&
      R_BStart().comp.base.displaced == C8.NoRun &&
      R_BTerminal().comp.base.generation == 4 &&
      R_SendCompletion().comp.base.generation == 4 &&
      // nothing owns / nothing has an occurrence before the authentic start
      R_Prelude().comp.base.owner == C8.YesRun(1) &&
      MR.SrcProj(R_Prelude().comp) == 0 &&
      MR.SrcProj(R_SendEntry().comp) == 0 &&
      MR.SrcProj(R_BStart().comp) == 0 &&
      // the H route is generation-identical
      H_SendEntry().comp.base.generation == 3 &&
      H_BStart().comp.base.generation == 4
  { }

  // (L5) A DISPLACED / STALE TERMINAL CANNOT APPLY.
  lemma RH_DisplacedAndStaleTerminalCannotApply()
    ensures
      // at the pending boundary the displaced predecessor's terminal cannot apply
      MR.ApplyRh(R_SendEntry(), MR.OpTerminal(1, true)) == R_SendEntry() &&
      // nor can the not-yet-bound successor's terminal
      MR.ApplyRh(R_SendEntry(), MR.OpTerminal(2, true)) == R_SendEntry() &&
      // once B owns, the displaced predecessor can neither rebind nor revoke
      MR.ApplyRh(R_BStart(), MR.OpBind(1, true)) == R_BStart() &&
      MR.ApplyRh(R_BStart(), MR.OpTerminal(1, true)) == R_BStart() &&
      MR.ApplyRh(R_BTerminal(), MR.OpTerminal(1, true)) == R_BTerminal() &&
      // and the successor's own settlement is not revoked by the stale arrival
      R_BTerminal().comp.truthful == C4.TResumable
  { }

  // (L6) THE MISSING-HOOK ABLATION: A IS NEVER SUPERSEDED, B CANNOT BIND OR
  // SETTLE, AND THE COMMITTED PHASE STAYS Streaming (post-terminal boundary).
  lemma RH_MissingHookLeavesAAndRejectsIndependentB()
    ensures
      // the dispatch STILL occurs (the hook is removed, not the send)
      Abl_Dispatch().dispatch == R_Prelude().dispatch + 1 &&
      // A is still the accepted owner: nothing was superseded
      Abl_Dispatch().comp.base.owner == C8.YesRun(1) &&
      Abl_Dispatch().comp.base.generation == 2 &&
      !Abl_Dispatch().comp.base.pendingStart &&
      Abl_Dispatch().comp.base.displaced == C8.NoRun &&
      // the independent B start cannot bind
      Abl_BStart() == Abl_Dispatch() &&
      Abl_BStart().comp.base.owner == C8.YesRun(1) &&
      Abl_BStart().comp.base.generation == 2 &&
      // and the independent B terminal cannot publish terminal authority
      Abl_BTerminal() == Abl_BStart() &&
      Abl_BTerminal().comp.truthful == C4.TStreaming &&
      Abl_BTerminal().comp.base.phase == C8.Streaming &&
      Abl_BTerminal().comp.effectiveCount == 1 &&
      Abl_BTerminal().writer == MR.WEpochReseed() &&
      MR.SrcProj(Abl_BTerminal().comp) == 0 &&
      // the register is DISPLACED/stale -- it was never admitted
      Abl_BTerminal().comp.base.displaced == C8.NoRun &&
      Abl_BTerminal().admits == R_Prelude().admits
  { }

  // (L7) SAME-RUN CONSERVATION: a repeated same-run start after the successor
  // bound advances nothing (no generation, no delivery, no settlement).
  lemma RH_SameRunRepeatedStartConserved()
    ensures
      R_SendCompletion() == R_BTerminal() &&
      R_BTerminal().comp.base.generation == R_BStart().comp.base.generation &&
      R_BTerminal().admits == R_BStart().admits &&
      R_BTerminal().admits == R_BStart().admits &&
      MR.DeliveryOf(R_BTerminal()) == MR.DeliveryOf(R_BStart()) + 1 &&
      R_BTerminal().comp.effectiveCount == R_BStart().comp.effectiveCount + 1 &&
      MR.ApplyRh(R_BTerminal(), MR.OpBind(2, true)) == R_BTerminal() &&
      MR.ApplyRh(R_BStart(), MR.OpBind(2, true)) == R_BStart()
  { }

  // (L8) AUTHORITATIVE Resumable / cause / occurrence AND PUBLICATION
  // MULTIPLICITY: one effective settlement per authentic terminal.
  lemma RH_AuthoritativeResumableCauseOccurrenceMultiplicity()
    ensures
      R_BTerminal().comp.truthful == C4.TResumable &&
      R_BTerminal().comp.base.phase == C8.Resumable &&
      MR.SrcProj(R_BTerminal().comp) == 2 &&
      MR.CauseProj(R_BTerminal().comp) == "execution_stagnation_exhausted" &&
      R_BTerminal().comp.effectiveCount == 2 &&
      R_BTerminal().writer == MR.WTerminal() &&
      ASettle().comp.effectiveCount == 1 &&
      ASettle().comp.truthful == C4.TResumable &&
      MR.SrcProj(ASettle().comp) == 1 &&
      MR.CauseProj(ASettle().comp) == "execution_stagnation_exhausted" &&
      R_BTerminal().comp.effectiveCount == ASettle().comp.effectiveCount + 1 &&
      // delivery is admits + effective settlements (an INDEPENDENT delta)
      MR.DeliveryOf(ASettle()) == 2 &&
      MR.DeliveryOf(R_SendEntry()) == 2 &&
      MR.DeliveryOf(R_BStart()) == 3 &&
      MR.DeliveryOf(R_BTerminal()) == 4 &&
      // H mirrors R exactly on the authoritative triple
      H_BTerminal().comp.effectiveCount == 2 &&
      MR.SrcProj(H_BTerminal().comp) == 2 &&
      MR.CauseProj(H_BTerminal().comp) == "execution_stagnation_exhausted"
  { }
}
