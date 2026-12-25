// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 -- F4 TERMINAL-PHASE AUTHORITY
// COMPILED EXECUTABLE ORACLE HARNESS.
//
// Emits the 15 declared F4 semantic boundaries (prefix `C19_F4_`). Every
// expected value below is COMPUTED by executing the versioned F4 model
// transitions (which delegate the inherited routes to the frozen C10
// `Release10` through `ComposedStep10`). No expected row is a literal.
//
// The delta columns (`pubsDelta`, `effDelta`) and `writerTag` are the effect of
// the SINGLE declared operation that produced the boundary: `before` is the
// state immediately before that operation and `after` immediately after.

include "opd01c9c1c19.f4.terminal-phase-authority.dfy"

module Opd01C9C1C19F4Harness {

  import M = Opd01C9C1C19F4TerminalPhaseAuthority
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C3 = Opd01C3C3TerminalApplicationAuthority
  import C8 = Opd01C3C8TerminalAdmissionAtomicity

  function TPInh(p: C4.TruthfulPhase): string {
    match p
    case TIdle => "Idle"
    case TStreaming => "Streaming"
    case TAwaitingFollowup => "AwaitingFollowup"
    case TResumable => "Resumable"
    case TCompleted => "Completed"
  }

  function TP(p: M.F4Phase): string {
    match p
    case F4Inherited(q) => TPInh(q)
    case F4Error => "Error"
  }

  function PHTxt(p: C8.Phase): string {
    match p
    case Streaming => "Streaming"
    case Resumable => "Resumable"
    case Completed => "Completed"
    case Idle => "Idle"
  }

  function C8Txt(p: M.OptC8): string {
    match p
    case NoC8 => "none"
    case YesC8(q) => PHTxt(q)
  }

  function RecovTxt(r: M.Recoverability): string {
    match r
    case RecovNone => "none"
    case RecovYes => "true"
    case RecovNo => "false"
  }

  function CauseTxt(c: C3.Cause): string {
    match c
    case OperatorInterruption => "operator_interruption"
    case StagnationExhausted => "execution_stagnation_exhausted"
    case Unavailable => "unavailable"
  }

  // The pause cause is committed ONLY with a `resumable` phase (the production
  // tracker clears it for every other phase), so every other route declares it
  // ABSENT.
  function CauseField(s: M.F4State): string {
    if s.phase == M.F4Inherited(C4.TResumable) then CauseTxt(s.comp.base.cause)
    else "none"
  }

  function MarkerInterruptedTxt(s: M.F4State): string {
    if s.comp.base.marker.NoMarker? then "none"
    else if s.comp.base.marker.m.interrupted then "true"
    else "false"
  }

  // =====================================================================
  // ONE DECLARED F4 SEMANTIC BOUNDARY.
  // =====================================================================
  method EmitRow(id: string, before: M.F4State, after: M.F4State, writerTag: string) {
    print id,
      "|phase=", TP(after.phase),
      "|c8phase=", C8Txt(M.C8Projection(after.phase)),
      "|ownerBound=", after.comp.base.owner.YesRun?,
      "|ownerRun=", (if after.comp.base.owner.YesRun? then after.comp.base.owner.r else 0),
      "|gen=", after.comp.base.generation,
      "|markerBound=", after.comp.base.marker.YesMarker?,
      "|markerInterrupted=", MarkerInterruptedTxt(after),
      "|errSeen=", after.errSeen,
      "|recov=", RecovTxt(after.recov),
      "|committedResp=", after.committedResp,
      "|cause=", CauseField(after),
      "|srcOcc=", after.srcOcc,
      "|writerTag=", writerTag,
      "|pubsDelta=", after.rawPubs - before.rawPubs,
      "|rawPubs=", after.rawPubs,
      "|effDelta=", after.effSettlements - before.effSettlements,
      "|effCount=", after.effSettlements,
      "|completionCommits=", after.completionCommits,
      "|authRows=", after.authRows,
      "|stamp=", after.comp.base.stamp, "\n";
  }

  // =====================================================================
  // TRACE A -- ORDINARY (non-interrupted) deferred continuation:
  //   deposit -> owned-blocker hold -> eligible release -> AwaitingFollowup
  // =====================================================================
  method EmitTraceA() {
    var s0 := M.InitF4();
    var s1 := M.F4ApplyActivate(s0);
    var s2 := M.F4ApplyBind(s1, 1);
    var dep := M.F4ApplyDeposit(s2, M.OrdinaryDepositObs());
    // A_00: the deferred deposit commits NO phase write.
    EmitRow("C19_F4_A_00_ORDINARY_DEPOSIT", s2, dep, "none");
    // A_01: the valid owned blocker RETAINS -- no extra settlement.
    var held := M.F4ApplyRelease(dep, M.HeldOrdinary(), C3.Unavailable);
    EmitRow("C19_F4_A_01_ORDINARY_HOLD", dep, held, M.ReleaseWriter(M.HeldOrdinary()));
    // A_02: eligible release commits AwaitingFollowup with its own writer.
    var rel := M.F4ApplyRelease(held, M.EligibleOrdinary(), C3.Unavailable);
    EmitRow("C19_F4_A_02_ORDINARY_RELEASE", held, rel,
      M.ReleaseWriter(M.EligibleOrdinary()));
  }

  // =====================================================================
  // TRACE R -- INTERRUPTED deferred continuation:
  //   deposit(interrupted, own occurrence) -> hold -> release -> Resumable
  // =====================================================================
  method EmitTraceR() {
    var s0 := M.InitF4();
    var s1 := M.F4ApplyActivate(s0);
    var s2 := M.F4ApplyBind(s1, 1);
    var dep := M.F4ApplyDeposit(s2, M.InterruptedDepositObs());
    EmitRow("C19_F4_R_00_INTERRUPTED_DEPOSIT", s2, dep, "none");
    var held := M.F4ApplyRelease(dep, M.HeldInterrupted(), C3.StagnationExhausted);
    EmitRow("C19_F4_R_01_INTERRUPTED_HOLD", dep, held,
      M.ReleaseWriter(M.HeldInterrupted()));
    var rel := M.F4ApplyRelease(held, M.EligibleInterrupted(), C3.StagnationExhausted);
    EmitRow("C19_F4_R_02_INTERRUPTED_RELEASE", held, rel,
      M.ReleaseWriter(M.EligibleInterrupted()));
  }

  // =====================================================================
  // TRACE E -- the GENUINE failing producer route (run-failed -> legacy
  // `{type:"error", ..., recoverable:false, iteration}` -> translator
  // errorSeen -> coordinator ERROR branch -> writer
  // `session-event-turn-complete-error`).
  // =====================================================================
  method EmitTraceE() {
    var s0 := M.InitF4();
    var s1 := M.F4ApplyActivate(s0);
    var s2 := M.F4ApplyBind(s1, 1);
    var dep := M.F4ApplyDeposit(s2, M.InterruptedDepositObs());
    // E_00: pre-error authoritative state (no error seen yet, no error key).
    EmitRow("C19_F4_E_00_BEFORE_FAILURE", s2, dep, "none");
    // E_01: the admitted NON-recoverable error commits the DISTINCT Error
    // authority. The legacy error object carries NO runId, so the source
    // occurrence is ABSENT (0) -- never invented.
    var p := M.ErrorPremise(true, false, true, false, true, true);
    var errState := M.F4ApplyError(dep, p);
    EmitRow("C19_F4_E_01_NONRECOVERABLE_ERROR", dep, errState, M.ErrorWriter(p));
  }

  // =====================================================================
  // TRACE ER -- the RECOVERABLE control: the SAME production translator /
  // coordinator route with an explicitly labelled SYNTHETIC recoverable
  // stimulus. A recoverable error is an in-run notice, NOT terminal Error
  // authority.
  // =====================================================================
  method EmitTraceER() {
    var s0 := M.InitF4();
    var s1 := M.F4ApplyActivate(s0);
    var s2 := M.F4ApplyBind(s1, 1);
    var dep := M.F4ApplyDeposit(s2, M.InterruptedDepositObs());
    EmitRow("C19_F4_ER_00_BEFORE_RECOVERABLE", s2, dep, "none");
    // The recoverable error does not set the translator's errorSeen; the
    // following ordinary done re-defers (Q5) and commits NO terminal Error.
    var p := M.ErrorPremise(true, false, false, true, true, false);
    var after := M.F4ApplyError(dep, p);
    EmitRow("C19_F4_ER_01_RECOVERABLE_NO_TERMINAL", dep, after, M.ErrorWriter(p));
  }

  // The Q5 deferral premise of the no-response turn (outstanding autonomous
  // work, NO committed response yet): the completion barrier HOLDS, nothing is
  // committed, the phase is conserved.
  method EmitTraceC() {
    var s0 := M.InitF4();
    // C_00: the no-response turn with outstanding autonomous work defers
    // (Q5 deposit) -- no completed commit, no authoritative row.
    var holdPremise := M.CompletionPremise(true, false, false, true);
    var c0 := M.F4ApplyCompletion(s0, holdPremise);
    EmitRow("C19_F4_C_00_NO_COMMITTED_RESPONSE", s0, c0,
      M.CompletionWriter(holdPremise));
    // C_01: after the REAL completion submission the response CONTENT is
    // finalized/committed (declaration + committed response) but the barrier
    // still holds the settlement: 1 declaration, 0 completed commits.
    var submitPremise := M.CompletionPremise(true, true, true, true);
    var c1 := M.F4ApplyCompletion(c0, submitPremise);
    EmitRow("C19_F4_C_01_RESPONSE_SUBMISSION", c0, c1,
      M.CompletionWriter(submitPremise));
    // C_02: the barrier releases -> the coordinator commits `completed`
    // through `session-event-turn-complete-completed` and promotes ONE
    // authoritative completion row.
    var commitPremise := M.CompletionPremise(true, true, true, false);
    var c2 := M.F4ApplyCompletion(c1, commitPremise);
    EmitRow("C19_F4_C_02_COMPLETED_COMMIT", c1, c2,
      M.CompletionWriter(commitPremise));
  }

  // TRACE CP -- the independent incomplete / requested-only control through the
  // SAME production translator / coordinator / tracker: a completion tool was
  // DECLARED (`content_start`) but its response content was never finalized
  // (`content_end` never arrived). NO promotion to Completed.
  method EmitTraceCP() {
    var s0 := M.InitF4();
    // CP_00: the partial content_start -- declaration only.
    var partialCtx := M.CompletionPremise(true, false, false, false);
    var p0 := M.F4ApplyCompletion(s0, partialCtx);
    EmitRow("C19_F4_CP_00_PARTIAL_OR_REQUESTED", s0, p0,
      M.CompletionWriter(partialCtx));
    // CP_01: the turn resolves: attemptCompletionSeen is true but
    // terminalResponseCommitted is FALSE, so the coordinator yields the turn as
    // awaiting_followup (liveness) and NEVER Completed.
    var resolvePremise := M.CompletionPremise(true, true, false, false);
    var p1 := M.F4ApplyCompletion(p0, resolvePremise);
    EmitRow("C19_F4_CP_01_NO_FALSE_COMPLETED", p0, p1,
      M.CompletionWriter(resolvePremise));
  }

  method Main() {
    EmitTraceA();
    EmitTraceR();
    EmitTraceC();
    EmitTraceCP();
    EmitTraceE();
    EmitTraceER();
  }



}
