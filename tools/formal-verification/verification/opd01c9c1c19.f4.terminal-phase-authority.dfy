// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 -- F4 TERMINAL-PHASE AUTHORITY
// SUCCESSOR (versioned, QUALIFICATION-ONLY; the frozen C4/C10 bytes are
// included BYTE-EXACT and are never modified).
//
// THE GAP THIS SUCCESSOR CLOSES (source-mapped, not hypothesised):
// the frozen C4 `TruthfulPhase` domain is
//
//     TIdle | TStreaming | TAwaitingFollowup | TResumable | TCompleted
//
// and has NO `Error` constructor. Production DOES commit a distinct `error`
// phase through the `session-event-turn-complete-error` writer when the
// translator observed a NON-recoverable provider error (`wasErrorSeen()`):
// `SdkSessionEventCoordinator` turn-complete handler, guard order
//   1. the cancel/BCB-hold straggler preserve (phase stays `resumable`)
//   2. else if `messageTranslatorState.wasErrorSeen()`
//        -> setTurnPhase("error", undefined, "session-event-turn-complete-error")
// This successor therefore ADDS `F4Error` as a DISTINCT authority in a
// successor phase type. It is never folded into `TCompleted`/`TResumable` and
// it is never projected into the simplified `C8.Phase` (the projection is
// explicitly ABSENT, never silently coerced).
//
// The AWAITING_FOLLOWUP / RESUMABLE outcomes are NOT re-modelled here: the
// successor DELEGATES them to the frozen C10 `Release10` relation through
// `ComposedStep10`, and the compiled harness EXECUTES that delegated relation.
// The C10 conservation lemmas below prove the inherited semantics are
// preserved on the admitted route.
//
// The COMPLETED outcome is modelled at the coordinator commit seam
// (`wasAttemptCompletionSeen && wasTerminalResponseCommittedThisTurn`), which
// is DISTINCT from (a) a completion tool DECLARATION and (b) partial content:
// neither is an authoritative committed response.
//
// The ERROR outcome is modelled with the genuine producer/adapter/translator
// predicates: the production runtime-event adapter maps `run-failed` to a
// legacy `{type:"error", error, errorClass, recoverable:false, iteration}`
// object which carries NO `runId`, so the error route has NO source
// occurrence; `F4_NonRecoverableErrorIsDistinctAuthority` proves that absence
// from the route premise rather than inventing a correlation.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C1C19F4TerminalPhaseAuthority {

  import C10 = Opd01C9C1C10ComposedOwnerLifecycle
  import C7 = Opd01C9C1C7ComposedOwnerLifecycle
  import C5 = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // SUCCESSOR TRUTHFUL-PHASE / AUTHORITY DOMAIN.
  // =====================================================================
  datatype F4Phase = F4Inherited(p: C4.TruthfulPhase) | F4Error

  // Explicit projection into the simplified C8 domain. `F4Error` has NO C8
  // projection -- the absence is a declared, first-class value.
  datatype OptC8 = NoC8 | YesC8(p: C8.Phase)

  function C8Projection(p: F4Phase): OptC8 {
    match p
    case F4Inherited(q) => YesC8(C4.ToC8Phase(q))
    case F4Error => NoC8
  }

  // Recoverability of an observed provider error (tri-state: an absent error
  // premise is `RecovNone`, never "recoverable" and never "non-recoverable").
  datatype Recoverability = RecovNone | RecovYes | RecovNo

  // Is the F4 phase a terminal AUTHORITY phase? (`Error` is one; `Idle` and
  // `Streaming` are not.)
  function IsF4TerminalAuthority(p: F4Phase): bool {
    match p
    case F4Error => true
    case F4Inherited(q) => C4.IsTerminalAuthority(q)
  }

  // =====================================================================
  // COMPOSED F4 STATE.
  //
  // `comp` is the frozen C4/C10 composed state (inherited unchanged).
  // `phase` is the SUCCESSOR phase domain. `effSettlements` counts committed
  // terminal-settlement publications (writer-classified); `rawPubs` counts
  // EVERY committed phase write (control writes included). `srcOcc` is the
  // marker-bound source occurrence index committed with a `resumable` phase
  // (0 = declared absent).
  // =====================================================================
  datatype F4State = F4State(
    comp: C4.Comp,
    phase: F4Phase,
    errSeen: bool,
    recov: Recoverability,
    committedResp: bool,
    completionCommits: nat,
    authRows: nat,
    rawPubs: nat,
    effSettlements: nat,
    srcOcc: nat
  )

  function InitF4(): F4State {
    var base := C8.State(C8.NoRun, false, 0, C8.NoRun,
      C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker,
      C3.Unavailable, []);
    F4State(C4.InitComp(base), F4Inherited(C4.TIdle), false, RecovNone, false,
      0, 0, 0, 0, 0)
  }

  // =====================================================================
  // RELEASE PREMISE -- every field is a DIRECT production predicate of
  // `SdkSessionEventCoordinator.reevaluateDeferredContinuation()`.
  // =====================================================================
  datatype ReleasePremise = ReleasePremise(
    markerPresent: bool,       // `this.deferredContinuation` exists
    scopeBound: bool,          // sessionId == active AND taskId == task AND epoch == minter epoch
    authorityBound: bool,      // marker.ownerGeneration == acceptedOwnerGeneration
    authoritativePhase: bool,  // getTurnPhase() in {resumable, error, completed}
    ownerStillRunning: bool,   // hasRunningBackgroundJobForOwner(session)
    unattributableJob: bool,   // a running job whose ownerSessionId == null
    containmentFailed: bool,   // unresolvedContainmentFailuresForOwner(session).length > 0
    markerInterrupted: bool    // marker.interrupted
  )

  function ReleaseContextOf(p: ReleasePremise): C10.ReleaseContext {
    C10.ReleaseContext(p.scopeBound, p.authorityBound, p.authoritativePhase,
      p.ownerStillRunning, p.unattributableJob, p.containmentFailed)
  }

  // DERIVED publication predicate (source guard order 1..9: every guard that
  // DISCARDs or RETAINs withholds the publication).
  function ReleasePublishes(p: ReleasePremise): bool {
    p.markerPresent && p.scopeBound && p.authorityBound &&
    !p.authoritativePhase && !p.ownerStillRunning && !p.unattributableJob
  }

  // DERIVED committed writer identity (the SOURCE writer, never the phase
  // label). `none` means: this boundary committed NO phase write.
  function ReleaseWriter(p: ReleasePremise): string {
    if !ReleasePublishes(p) then "none"
    else if p.containmentFailed then "session-event-turn-complete-containment-failed-resumable"
    else if p.markerInterrupted then "session-event-turn-complete-interrupted-resumable"
    else "session-event-turn-complete-resumable-straggler-preserve"
  }

  function MarkerOccurrenceIndex(c: C4.Comp): nat {
    if c.base.marker.YesMarker? && c.base.marker.m.occurrence.YesRun? then
      c.base.marker.m.occurrence.r
    else 0
  }

  // =====================================================================
  // EXECUTED INHERITED-ROUTE TRANSITIONS (all DELEGATED to frozen C10).
  // =====================================================================
  function F4ApplyRelease(s: F4State, p: ReleasePremise, cause: C3.Cause): F4State {
    var next := C10.ComposedStep10(s.comp, true,
      C10.IRelease10(ReleaseContextOf(p), cause));
    var publishes := ReleasePublishes(p);
    var resumable := publishes && (p.containmentFailed || p.markerInterrupted);
    F4State(next, F4Inherited(next.truthful), s.errSeen, s.recov,
      s.committedResp, s.completionCommits, s.authRows,
      s.rawPubs + (if publishes then 1 else 0),
      s.effSettlements + (if publishes then 1 else 0),
      (if resumable then MarkerOccurrenceIndex(s.comp) else 0))
  }

  // An activation publishes `streaming` through the pending-prompt control
  // writer (raw publication, NOT a terminal settlement); a bind and a deposit
  // write no phase.
  function F4ApplyActivate(s: F4State): F4State {
    var next := C10.ComposedStep10(s.comp, true,
      C10.I7(C7.I6(C5.ITrustedActivation)));
    F4State(next, F4Inherited(next.truthful), s.errSeen, s.recov,
      s.committedResp, s.completionCommits, s.authRows, s.rawPubs + 1,
      s.effSettlements, s.srcOcc)
  }

  function F4ApplyBind(s: F4State, run: C8.RunId): F4State {
    var next := C10.ComposedStep10(s.comp, true,
      C10.I7(C7.I6(C5.IBind5(run, run))));
    F4State(next, F4Inherited(next.truthful), s.errSeen, s.recov,
      s.committedResp, s.completionCommits, s.authRows, s.rawPubs,
      s.effSettlements, s.srcOcc)
  }

  function F4ApplyDeposit(s: F4State, obs: C4.TerminalObservation): F4State {
    var next := C10.ComposedStep10(s.comp, true,
      C10.I7(C7.I6(C5.IDeposit5(obs))));
    F4State(next, F4Inherited(next.truthful), s.errSeen, s.recov,
      s.committedResp, s.completionCommits, s.authRows, s.rawPubs,
      s.effSettlements, s.srcOcc)
  }

  // =====================================================================
  // COMPLETION PREMISE -- the coordinator turn-complete commit seam.
  // =====================================================================
  datatype CompletionPremise = CompletionPremise(
    admitted: bool,                    // the turn-complete route is admitted
    attemptCompletionSeen: bool,       // translator: completion tool DECLARED
    terminalResponseCommitted: bool,   // translator: response CONTENT finalized/committed
    autonomousWorkOutstanding: bool    // completion barrier holds (Q5 defer)
  )

  // A completion commit requires an actually COMMITTED terminal response. A
  // tool declaration, a partial `content_start` or completed-looking text is
  // NOT sufficient.
  function CompletionCommits(p: CompletionPremise): bool {
    p.admitted && p.attemptCompletionSeen && p.terminalResponseCommitted &&
    !p.autonomousWorkOutstanding
  }

  function CompletionWriter(p: CompletionPremise): string {
    if CompletionCommits(p) then "session-event-turn-complete-completed"
    else if p.admitted && p.attemptCompletionSeen && !p.terminalResponseCommitted &&
      !p.autonomousWorkOutstanding then
      "session-event-turn-complete-awaiting-followup-liveness"
    else if p.admitted && !p.attemptCompletionSeen && p.terminalResponseCommitted &&
      !p.autonomousWorkOutstanding then
      "session-event-turn-complete-awaiting-followup"
    else "none"
  }

  function CompletionPublishes(p: CompletionPremise): bool {
    CompletionWriter(p) != "none"
  }

  // The Q5 deferral deposit observation: a no-response turn with outstanding
  // autonomous work defers and deposits the bounded marker (arriving absent).
  function DeferDepositObs(): C4.TerminalObservation {
    C4.TerminalObservation(C8.NoRun,
      C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)),
      false, false)
  }

  // The completion-tool DECLARATION with outstanding autonomous work and NO
  // committed response defers (Q5 deposit).
  function CompletionDefers(p: CompletionPremise): bool {
    p.autonomousWorkOutstanding && !p.attemptCompletionSeen
  }

  function CompletionDerivedPhase(s: F4State, p: CompletionPremise): F4Phase {
    if CompletionCommits(p) then F4Inherited(C4.TCompleted)
    else if CompletionPublishes(p) then F4Inherited(C4.TAwaitingFollowup)
    else s.phase
  }

  function F4ApplyCompletion(s: F4State, p: CompletionPremise): F4State {
    var commits := if CompletionCommits(p) then 1 else 0;
    var compNext := if CompletionDefers(p) then
        C10.ComposedStep10(s.comp, true, C10.I7(C7.I6(C5.IDeposit5(DeferDepositObs()))))
      else s.comp;
    F4State(compNext, CompletionDerivedPhase(s, p), s.errSeen, s.recov,
      p.terminalResponseCommitted, s.completionCommits + commits,
      s.authRows + commits,
      s.rawPubs + (if CompletionPublishes(p) then 1 else 0),
      s.effSettlements + (if CompletionPublishes(p) then 1 else 0),
      0)
  }

  // =====================================================================
  // ERROR PREMISE -- the coordinator turn-complete ERROR branch.
  //
  // Source facts: a thrown run error emits `run-failed` (never
  // `run-finished`); the adapter maps it to a legacy
  // `{type:"error", error, errorClass, recoverable, iteration}` object with
  // NO `runId`; the translator sets `errorSeen` ONLY for a non-recoverable
  // error; the coordinator's turn-complete handler then takes the ERROR
  // branch (writer `session-event-turn-complete-error`) with NO interruption
  // occurrence and NO pause cause.
  // =====================================================================
  datatype ErrorPremise = ErrorPremise(
    admitted: bool,                   // the turn-complete route is admitted for the session
    stragglerPreserved: bool,         // the cancel/BCB-hold straggler preserve branch matched first
    errSeen: bool,                    // translator wasErrorSeen() (NON-recoverable only)
    recoverable: bool,                // the observed error's own recoverability
    declaredError: bool,              // a legacy `{type:"error"}` event actually arrived
    terminalResponseCommitted: bool   // translator wasTerminalResponseCommittedThisTurn()
  )

  // NON-RECOVERABLE error authority: admitted, not straggler-preserved, the
  // translator recorded the error AND the error is NOT recoverable.
  function ErrorAuthoritative(p: ErrorPremise): bool {
    p.admitted && !p.stragglerPreserved && p.declaredError &&
    p.errSeen && !p.recoverable
  }

  function ErrorWriter(p: ErrorPremise): string {
    if ErrorAuthoritative(p) then "session-event-turn-complete-error"
    else "none"
  }

  function F4ApplyError(s: F4State, p: ErrorPremise): F4State {
    var auth := ErrorAuthoritative(p);
    var nextPhase := if auth then F4Error else s.phase;
    F4State(s.comp, nextPhase, p.errSeen,
      (if p.declaredError then (if p.recoverable then RecovYes else RecovNo)
       else RecovNone),
      p.terminalResponseCommitted, s.completionCommits, s.authRows,
      s.rawPubs + (if auth then 1 else 0),
      s.effSettlements + (if auth then 1 else 0),
      0)
  }

  // =====================================================================
  // F4 AUTHORITY THEOREMS -- direct over the SAME executed operations.
  // =====================================================================

  // (T1) The ORDINARY (non-interrupted) eligible release commits
  // AwaitingFollowup -- and NEVER Completed, never Error.
  lemma F4_OrdinaryReleaseIsAwaitingFollowup(s: F4State, p: ReleasePremise, cause: C3.Cause)
    requires !p.markerInterrupted
    requires ReleasePublishes(p)
    requires !p.containmentFailed
    requires s.comp.base.marker.YesMarker?
    requires s.comp.base.marker.m.interrupted == false
    ensures F4ApplyRelease(s, p, cause).phase == F4Inherited(C4.TAwaitingFollowup)
    ensures F4ApplyRelease(s, p, cause).phase != F4Inherited(C4.TCompleted)
    ensures F4ApplyRelease(s, p, cause).phase != F4Error
    ensures F4ApplyRelease(s, p, cause).effSettlements == s.effSettlements + 1
    ensures F4ApplyRelease(s, p, cause).srcOcc == 0
  {
  }

  // (T2) The INTERRUPTED eligible release commits Resumable with its OWN
  // marker-bound source occurrence.
  lemma F4_InterruptedReleaseIsResumable(s: F4State, p: ReleasePremise, cause: C3.Cause)
    requires p.markerInterrupted
    requires ReleasePublishes(p)
    requires !p.containmentFailed
    requires s.comp.base.marker.YesMarker?
    requires s.comp.base.marker.m.interrupted == true
    ensures F4ApplyRelease(s, p, cause).phase == F4Inherited(C4.TResumable)
    ensures F4ApplyRelease(s, p, cause).phase != F4Inherited(C4.TAwaitingFollowup)
    ensures F4ApplyRelease(s, p, cause).phase != F4Error
    ensures F4ApplyRelease(s, p, cause).effSettlements == s.effSettlements + 1
    ensures F4ApplyRelease(s, p, cause).srcOcc == MarkerOccurrenceIndex(s.comp)
  {
  }

  // (T3) A retained / discarded / straggler-guarded release commits NOTHING.
  // The premise is tied to the state's marker so the delegated C10 branch is
  // determined: one of the non-publishing guards must hold.
  lemma F4_WithheldReleaseCommitsNothing(s: F4State, p: ReleasePremise, cause: C3.Cause)
    requires p.markerPresent
    requires s.comp.base.marker.YesMarker?
    requires !p.scopeBound || !p.authorityBound || p.authoritativePhase ||
      p.ownerStillRunning || p.unattributableJob
    ensures F4ApplyRelease(s, p, cause).phase == F4Inherited(s.comp.truthful)
    ensures F4ApplyRelease(s, p, cause).effSettlements == s.effSettlements
    ensures F4ApplyRelease(s, p, cause).rawPubs == s.rawPubs
    ensures ReleaseWriter(p) == "none"
  {
  }

  // (T4) A true Completed commit REQUIRES an actually committed terminal
  // response; a declaration without the committed response yields the
  // awaiting_followup liveness phase, and never Completed.
  lemma F4_CompletedRequiresCommittedResponse(s: F4State, p: CompletionPremise)
    requires p.admitted
    requires !p.autonomousWorkOutstanding
    requires p.attemptCompletionSeen
    requires !p.terminalResponseCommitted
    ensures F4ApplyCompletion(s, p).phase != F4Inherited(C4.TCompleted)
    ensures F4ApplyCompletion(s, p).phase == F4Inherited(C4.TAwaitingFollowup)
    ensures F4ApplyCompletion(s, p).completionCommits == s.completionCommits
    ensures F4ApplyCompletion(s, p).authRows == s.authRows
  {
  }

  lemma F4_CompletedCommitPromotesOneAuthoritativeRow(s: F4State, p: CompletionPremise)
    requires CompletionCommits(p)
    ensures F4ApplyCompletion(s, p).phase == F4Inherited(C4.TCompleted)
    ensures F4ApplyCompletion(s, p).completionCommits == s.completionCommits + 1
    ensures F4ApplyCompletion(s, p).authRows == s.authRows + 1
    ensures F4ApplyCompletion(s, p).effSettlements == s.effSettlements + 1
    ensures F4ApplyCompletion(s, p).phase != F4Error
  {
  }

  // A hold (outstanding autonomous work) commits NOTHING.
  lemma F4_CompletionHoldCommitsNothing(s: F4State, p: CompletionPremise)
    requires p.autonomousWorkOutstanding
    ensures F4ApplyCompletion(s, p).phase == s.phase
    ensures F4ApplyCompletion(s, p).completionCommits == s.completionCommits
    ensures F4ApplyCompletion(s, p).rawPubs == s.rawPubs
  {
  }

  // (T5) The NON-RECOVERABLE, admitted error route commits the DISTINCT Error
  // authority through its own writer.
  lemma F4_NonRecoverableErrorIsDistinctAuthority(s: F4State, p: ErrorPremise)
    requires ErrorAuthoritative(p)
    ensures F4ApplyError(s, p).phase == F4Error
    ensures F4ApplyError(s, p).phase != F4Inherited(C4.TCompleted)
    ensures F4ApplyError(s, p).phase != F4Inherited(C4.TResumable)
    ensures F4ApplyError(s, p).phase != F4Inherited(C4.TAwaitingFollowup)
    ensures IsF4TerminalAuthority(F4ApplyError(s, p).phase)
    ensures C8Projection(F4ApplyError(s, p).phase) == NoC8
    ensures ErrorWriter(p) == "session-event-turn-complete-error"
    ensures F4ApplyError(s, p).srcOcc == 0
    ensures F4ApplyError(s, p).effSettlements == s.effSettlements + 1
  {
  }

  // (T6) A RECOVERABLE error is an in-run notice: NO terminal Error authority.
  lemma F4_RecoverableErrorConfersNoTerminalAuthority(s: F4State, p: ErrorPremise)
    requires p.recoverable
    requires p.declaredError
    requires s.phase != F4Error
    ensures !ErrorAuthoritative(p)
    ensures F4ApplyError(s, p).phase == s.phase
    ensures F4ApplyError(s, p).phase != F4Error
    ensures ErrorWriter(p) == "none"
    ensures F4ApplyError(s, p).effSettlements == s.effSettlements
    ensures F4ApplyError(s, p).rawPubs == s.rawPubs
    ensures F4ApplyError(s, p).recov == RecovYes
  {
  }

  // A straggler-preserved turn-complete commits NO error either.
  lemma F4_StragglerPreservedCommitsNoError(s: F4State, p: ErrorPremise)
    requires p.stragglerPreserved
    requires s.phase != F4Error
    ensures !ErrorAuthoritative(p)
    ensures F4ApplyError(s, p).phase == s.phase
    ensures F4ApplyError(s, p).phase != F4Error
  {
  }

  // (T7) The four terminal authorities are PAIRWISE DISTINCT.
  lemma F4_FourTerminalAuthoritiesArePairwiseDistinct()
    ensures F4Inherited(C4.TAwaitingFollowup) != F4Inherited(C4.TResumable)
    ensures F4Inherited(C4.TAwaitingFollowup) != F4Inherited(C4.TCompleted)
    ensures F4Inherited(C4.TResumable) != F4Inherited(C4.TCompleted)
    ensures F4Error != F4Inherited(C4.TAwaitingFollowup)
    ensures F4Error != F4Inherited(C4.TResumable)
    ensures F4Error != F4Inherited(C4.TCompleted)
  {
  }

  // (T8) INHERITED-SEMANTICS CONSERVATION on the admitted release route.
  lemma F4_ReleaseConservesC10(s: F4State, p: ReleasePremise, cause: C3.Cause)
    ensures F4ApplyRelease(s, p, cause).comp ==
      C10.ComposedStep10(s.comp, true, C10.IRelease10(ReleaseContextOf(p), cause))
    ensures F4ApplyRelease(s, p, cause).comp.truthful ==
      C10.ComposedStep10(s.comp, true, C10.IRelease10(ReleaseContextOf(p), cause)).truthful
    ensures F4ApplyRelease(s, p, cause).comp.effectiveCount ==
      C10.ComposedStep10(s.comp, true, C10.IRelease10(ReleaseContextOf(p), cause)).effectiveCount
  {
  }

  lemma F4_ActivationConservesC10(s: F4State)
    ensures F4ApplyActivate(s).comp ==
      C10.ComposedStep10(s.comp, true, C10.I7(C7.I6(C5.ITrustedActivation)))
    ensures F4ApplyActivate(s).phase == F4Inherited(C4.TStreaming)
  {
  }

  lemma F4_DepositWritesNoPhase(s: F4State, obs: C4.TerminalObservation)
    ensures F4ApplyDeposit(s, obs).rawPubs == s.rawPubs
    ensures F4ApplyDeposit(s, obs).effSettlements == s.effSettlements
  {
  }

  lemma F4_BindWritesNoPhase(s: F4State, run: C8.RunId)
    ensures F4ApplyBind(s, run).rawPubs == s.rawPubs
    ensures F4ApplyBind(s, run).effSettlements == s.effSettlements
  {
  }
  // =====================================================================
  // NON-VACUITY over the REAL executed trace states.
  // =====================================================================

  function OrdinaryDepositObs(): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(1),
      C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)),
      false, false)
  }

  function InterruptedDepositObs(): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(1),
      C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)),
      true, false)
  }

  // The exact state the REAL ordinary witness reaches: fresh -> activation ->
  // bind(1) -> ordinary (non-interrupted) deferred deposit.
  function OrdinaryDeposited(): F4State {
    var s0 := InitF4();
    var s1 := F4ApplyActivate(s0);
    var s2 := F4ApplyBind(s1, 1);
    F4ApplyDeposit(s2, OrdinaryDepositObs())
  }

  function InterruptedDeposited(): F4State {
    var s0 := InitF4();
    var s1 := F4ApplyActivate(s0);
    var s2 := F4ApplyBind(s1, 1);
    F4ApplyDeposit(s2, InterruptedDepositObs())
  }

  function EligibleOrdinary(): ReleasePremise {
    ReleasePremise(true, true, true, false, false, false, false, false)
  }

  function EligibleInterrupted(): ReleasePremise {
    ReleasePremise(true, true, true, false, false, false, false, true)
  }

  function HeldOrdinary(): ReleasePremise {
    ReleasePremise(true, true, true, false, true, false, false, false)
  }

  function HeldInterrupted(): ReleasePremise {
    ReleasePremise(true, true, true, false, true, false, false, true)
  }

  lemma Reachability_OrdinaryAndInterruptedRoutes()
    ensures
      var od := OrdinaryDeposited();
      od.phase == F4Inherited(C4.TStreaming) && od.rawPubs == 1 && od.effSettlements == 0 &&
      od.comp.base.marker.YesMarker? && !od.comp.base.marker.m.interrupted &&
      F4ApplyRelease(od, HeldOrdinary(), C3.Unavailable).phase == F4Inherited(C4.TStreaming) &&
      F4ApplyRelease(od, HeldOrdinary(), C3.Unavailable).effSettlements == 0 &&
      F4ApplyRelease(od, EligibleOrdinary(), C3.Unavailable).phase ==
        F4Inherited(C4.TAwaitingFollowup) &&
      F4ApplyRelease(od, EligibleOrdinary(), C3.Unavailable).effSettlements == 1 &&
      F4ApplyRelease(od, EligibleOrdinary(), C3.Unavailable).srcOcc == 0 &&
      var id := InterruptedDeposited();
      id.phase == F4Inherited(C4.TStreaming) &&
      id.comp.base.marker.YesMarker? && id.comp.base.marker.m.interrupted &&
      F4ApplyRelease(id, HeldInterrupted(), C3.StagnationExhausted).effSettlements == 0 &&
      F4ApplyRelease(id, EligibleInterrupted(), C3.StagnationExhausted).phase ==
        F4Inherited(C4.TResumable) &&
      F4ApplyRelease(id, EligibleInterrupted(), C3.StagnationExhausted).srcOcc == 1 &&
      F4ApplyRelease(id, EligibleInterrupted(), C3.StagnationExhausted).effSettlements == 1
  {
  }

  lemma Reachability_CompletedAndErrorRoutes()
    ensures
      var s := InitF4();
      F4ApplyCompletion(s, CompletionPremise(true, true, true, true)).phase ==
        F4Inherited(C4.TIdle) &&
      F4ApplyCompletion(s, CompletionPremise(true, true, true, true)).rawPubs == 0 &&
      F4ApplyCompletion(s, CompletionPremise(true, true, false, false)).phase ==
        F4Inherited(C4.TAwaitingFollowup) &&
      F4ApplyCompletion(s, CompletionPremise(true, true, false, false)).completionCommits == 0 &&
      F4ApplyCompletion(s, CompletionPremise(true, true, false, false)).authRows == 0 &&
      F4ApplyCompletion(s, CompletionPremise(true, true, true, false)).phase ==
        F4Inherited(C4.TCompleted) &&
      F4ApplyCompletion(s, CompletionPremise(true, true, true, false)).completionCommits == 1 &&
      F4ApplyCompletion(s, CompletionPremise(true, true, true, false)).authRows == 1 &&
      F4ApplyError(s, ErrorPremise(true, false, true, false, true, false)).phase == F4Error &&
      F4ApplyError(s, ErrorPremise(true, false, true, false, true, false)).effSettlements == 1 &&
      F4ApplyError(s, ErrorPremise(true, false, true, false, true, false)).srcOcc == 0 &&
      F4ApplyError(s, ErrorPremise(true, false, false, true, true, false)).phase != F4Error &&
      F4ApplyError(s, ErrorPremise(true, false, false, true, true, false)).effSettlements == 0
  {
  }






}
