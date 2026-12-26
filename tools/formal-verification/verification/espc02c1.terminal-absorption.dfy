// ============================================================================
// ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01
// W2 — F08 SUCCESSOR MODEL: TERMINAL LIFECYCLE (LEGITIMATE DECISION,
//      EXACT APPLICATION, ABSORPTION AND DISPATCH ADMISSION)
// ============================================================================
//
// SUBJECT (production bytes at ENTRY HEAD
//   61fcbd07b356af5c4c35aec3c4d62d723c100bf9,
//   SHA-256 b5e8914fb9a742ccc2695f2b9f700249edf867c4e486668dfd801b350022572b):
//   sdk/packages/shared/src/agents/execution-stagnation.ts
//     decideExecutionStagnationTermination / isCorrectiveInstructionAvailable /
//     resolveAbsoluteRecoveryCeiling / resolveRunWideRecoveryAuthorityRetired
//   sdk/packages/agents/src/agent-runtime.ts
//     consultTerminalAuthorityAtToolContinuation -> applyStopControl ->
//     ControlledStopError -> terminal aborted disposition;
//     observeExecutionStagnationTerminalApplication (terminal_application,
//     terminalOutcome "applied", joined to terminalEvaluationSeq).
//
// PREDECESSOR STATUS (HISTORICAL, SUPERSEDED, PRESERVED BYTE-EXACT)
//   The parent model espc02.epistemic-progress-authority.dfy modelled ONLY the
//   terminal PREDICATE `Terminates(s, k, p)` and proved F08_TerminalAbsorption
//   (`!Injectable(s,p)` and `Terminates(s, Inspected, p)`). Its State field
//   `terminated: bool` was NEVER SET by any function: the parent has no
//   application transition, no occurrence correlation, no uniqueness of
//   application and no dispatch/admission operation. This file is the
//   operative F08 qualification; the parent file is preserved byte-exact as a
//   historical receipt and is NOT part of the C1 proof-bearing include set.
//
// SCOPE LIMITS: the absorption claim is scoped to the mapped owning boundaries
// (the AgentRuntime autonomous model-dispatch admission and the terminal stop
// latch of ONE authority/run). It does NOT claim global host/UI quiescence, and
// it distinguishes an authorized operator Resume/new run and permitted late
// settlement from autonomous dispatch.
//
// PINNED Dafny 4.11.0. No assume / axiom / {:verify false}.

datatype RoundKind = Inspected | Edited | Executed | Awaiting | Failed | Idle

// `containment` is the published authority composition
// (`ExecutionStagnationContainment`): when both flags hold, the run-wide
// recovery counter is retired (SPM-01) and only the EPISODE allowance admits.
datatype Containment = Containment(
  finiteTaskGlobalLogicalAuthority: bool,
  singleAgentExecution: bool
)

// Policy carries the ACTUAL CONFIGURED numbers:
//   threshold        = unproductiveRoundThreshold
//   episodeAllowance = maxRecoveryInstructions
//   runCeiling       = resolveAbsoluteRecoveryCeiling(policy)
// The incident 5/2/4 is an applicable EXAMPLE, never a universal constant.
datatype Policy = Policy(
  threshold: nat,
  episodeAllowance: nat,
  runCeiling: nat,
  enabled: bool
)

// The runtime-owned facts handed to the terminal authority. `deliveryUnresolved`
// abstracts the RID-01/C1 delivery-reconciliation verdict (it selects the
// Reason only; it never changes terminate-vs-continue).
//
// ACT-CLINEMM-ESPC-03-C1-C6 — F01: `exhaustedContinuationRounds` and
// `authorizedInterventionActionable` are ADDED because the incumbent terminal
// authority consults them. `exhaustedContinuationRounds` is the production
// over-bound continuation run; `authorizedInterventionActionable` is an ACTUAL
// pending/active authorized intervention (as opposed to merely PROSPECTIVE
// `authorizedInterventionReachable`).
datatype Observation = Observation(
  unproductiveRounds: nat,
  roundProductivity: RoundKind,
  recoveryInstructionsInjected: nat,
  runRecoveryInstructionsInjected: nat,
  authorizedInterventionReachable: bool,
  containment: Containment,
  deliveryUnresolved: bool,
  exhaustedContinuationRounds: nat,
  authorizedInterventionActionable: bool
)

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/P07: THREE distinct typed terminal causes.
// The predecessor carried only RecoveryExhausted and DeliveryUnresolved and
// therefore had NO WAY to represent the incumbent's independent
// reconnaissance-continuation terminal (production
// `EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON`), which it would have
// had to collapse into the ordinary stagnation reason.
datatype TerminalReason =
  | RecoveryExhausted
  | DeliveryUnresolved
  | ReconnaissanceContinuationExhausted
datatype Decision = Continue | Terminate(reason: TerminalReason)

function EffectiveThreshold(p: Policy): nat {
  if p.threshold == 0 then 1 else p.threshold
}

function RunAuthorityRetired(c: Containment): bool {
  c.finiteTaskGlobalLogicalAuthority && c.singleAgentExecution
}

// The SAME shared admission calculation production consumes
// (`isCorrectiveInstructionAvailable`).
function CorrectiveAvailable(o: Observation, p: Policy): bool {
  if RunAuthorityRetired(o.containment) then
    o.recoveryInstructionsInjected < p.episodeAllowance
  else
    o.recoveryInstructionsInjected < p.episodeAllowance &&
    o.runRecoveryInstructionsInjected < p.runCeiling
}

predicate ProductiveKind(k: RoundKind) {
  k == Edited || k == Executed || k == Awaiting
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01: THE INDEPENDENT RECONNAISSANCE TERMINAL
// AUTHORITY.
//
// Production (`decideExecutionStagnationTermination`) terminates an over-bound
// reconnaissance trajectory BELOW the ordinary streak threshold, gated ONLY on
// the ACTUAL actionable fact — never on prospective reachability. The
// predecessor model had no such branch and could not represent the distinct
// reason at all.
predicate ReconnaissanceTerminal(o: Observation, p: Policy) {
  p.enabled &&
  !ProductiveKind(o.roundProductivity) &&
  o.unproductiveRounds < EffectiveThreshold(p) &&
  o.exhaustedContinuationRounds >= EffectiveThreshold(p) &&
  !o.authorizedInterventionActionable
}

// "the effective policy permits continuation"
predicate ContinuationPermitted(o: Observation, p: Policy) {
  !p.enabled ||
  ProductiveKind(o.roundProductivity) ||
  (o.unproductiveRounds < EffectiveThreshold(p) &&
     !ReconnaissanceTerminal(o, p)) ||
  (o.unproductiveRounds >= EffectiveThreshold(p) &&
     (o.authorizedInterventionReachable || CorrectiveAvailable(o, p)))
}

function IsTerminate(d: Decision): bool {
  match d
  case Continue => false
  case Terminate(reason) => true
}

// The exact production terminal decision composition, in production's own
// branch order.
function Decide(o: Observation, p: Policy): Decision {
  if !p.enabled then Continue
  else if ProductiveKind(o.roundProductivity) then Continue
  else if o.unproductiveRounds < EffectiveThreshold(p) then
    if o.exhaustedContinuationRounds >= EffectiveThreshold(p) &&
       !o.authorizedInterventionActionable then
      Terminate(ReconnaissanceContinuationExhausted)
    else
      Continue
  else if o.authorizedInterventionReachable then Continue
  else if CorrectiveAvailable(o, p) then Continue
  else if o.deliveryUnresolved then Terminate(DeliveryUnresolved)
  else Terminate(RecoveryExhausted)
}

// ============================================================================
// F08a — LEGITIMATE TERMINAL DECISION
// ============================================================================

// ACT-CLINEMM-ESPC-03-C1-C6 — F01/P07: THE TERMINAL CAUSE IS EXACT AND TYPED.
//
// The predecessor clause claimed EVERY termination requires
// `o.unproductiveRounds >= EffectiveThreshold(p)`. That is FALSE of the
// incumbent: the independent reconnaissance-continuation authority terminates
// BELOW the ordinary threshold. The contract is therefore split by the TYPED
// reason, which is what the incumbent's distinct reason vocabulary carries.
lemma F08a_TerminateImpliesGuards(o: Observation, p: Policy, r: TerminalReason)
  requires Decide(o, p) == Terminate(r)
  ensures p.enabled
  ensures !ProductiveKind(o.roundProductivity)
{
}

// The ORDINARY recovery-exhaustion cause.
lemma F08a_RecoveryExhaustedRequiresGuards(o: Observation, p: Policy)
  requires Decide(o, p) == Terminate(RecoveryExhausted)
  ensures o.unproductiveRounds >= EffectiveThreshold(p)
  ensures !o.authorizedInterventionReachable
  ensures !CorrectiveAvailable(o, p)
  ensures !o.deliveryUnresolved
{
}

// The DELIVERY-FAULT cause: same decision guards, distinct reason.
lemma F08a_DeliveryUnresolvedRequiresGuards(o: Observation, p: Policy)
  requires Decide(o, p) == Terminate(DeliveryUnresolved)
  ensures o.unproductiveRounds >= EffectiveThreshold(p)
  ensures !o.authorizedInterventionReachable
  ensures !CorrectiveAvailable(o, p)
  ensures o.deliveryUnresolved
{
}

// The INDEPENDENT reconnaissance-continuation cause: BELOW the ordinary streak
// threshold, above the over-bound continuation bound, and gated ONLY on the
// ACTUAL actionable fact.
lemma F08a_ReconnaissanceTerminalRequiresGuards(o: Observation, p: Policy)
  requires Decide(o, p) == Terminate(ReconnaissanceContinuationExhausted)
  ensures o.unproductiveRounds < EffectiveThreshold(p)
  ensures o.exhaustedContinuationRounds >= EffectiveThreshold(p)
  ensures !o.authorizedInterventionActionable
  ensures p.enabled
  ensures !ProductiveKind(o.roundProductivity)
{
}

// A merely PROSPECTIVE reachability cannot prevent the independent terminating
// decision (P06). Only an ACTUAL actionable opportunity can.
lemma F08a_ProspectiveReachabilityCannotBlockIndependentTerminal()
  ensures exists o: Observation, p: Policy ::
            o.authorizedInterventionReachable &&
            Decide(o, p) == Terminate(ReconnaissanceContinuationExhausted)
{
  var c := Containment(true, true);
  var o := Observation(0, Inspected, 0, 0, true, c, false, 5, false);
  var p := Policy(5, 2, 4, true);
  assert EffectiveThreshold(p) == 5;
  assert o.unproductiveRounds < EffectiveThreshold(p);
  assert o.exhaustedContinuationRounds >= EffectiveThreshold(p);
  assert !o.authorizedInterventionActionable;
  assert Decide(o, p) == Terminate(ReconnaissanceContinuationExhausted);
}

// An ACTUAL actionable opportunity is never preempted by the independent cap.
lemma F08a_ActionableIsNeverPreemptedBelowThreshold(o: Observation, p: Policy)
  requires p.enabled
  requires !ProductiveKind(o.roundProductivity)
  requires o.unproductiveRounds < EffectiveThreshold(p)
  requires o.exhaustedContinuationRounds >= EffectiveThreshold(p)
  requires o.authorizedInterventionActionable
  ensures Decide(o, p) == Continue
{
}

lemma F08a_ContinuationPermittedDoesNotTerminate(o: Observation, p: Policy)
  requires ContinuationPermitted(o, p)
  ensures Decide(o, p) == Continue
{
}

// AMENDED (F01): a merely prospective reachable intervention no longer implies
// continuation below the threshold — it does above it. The clause is stated
// with the ACTUAL actionable fact, which is the guard production consults.
lemma F08a_NoPreemptAuthorizedIntervention(o: Observation, p: Policy)
  requires o.authorizedInterventionReachable
  requires o.authorizedInterventionActionable
  ensures Decide(o, p) == Continue
{
}

// AMENDED (F01): the corrective-availability guard applies on the ORDINARY
// branch (streak at/over the threshold); below the threshold the independent
// reconnaissance branch decides on the actionable fact instead.
lemma F08a_CorrectiveAvailableDoesNotTerminate(o: Observation, p: Policy)
  requires CorrectiveAvailable(o, p)
  requires o.unproductiveRounds >= EffectiveThreshold(p)
  ensures Decide(o, p) == Continue
{
}

// AMENDED (F01): below the ordinary threshold a round does not terminate
// UNLESS the independent reconnaissance bound is over and no ACTUAL actionable
// opportunity exists.
lemma F08a_BelowThresholdDoesNotTerminate(o: Observation, p: Policy)
  requires o.unproductiveRounds < EffectiveThreshold(p)
  requires !(o.exhaustedContinuationRounds >= EffectiveThreshold(p) &&
             !o.authorizedInterventionActionable)
  ensures Decide(o, p) == Continue
{
}

lemma F08a_ProductiveNeverTerminates(o: Observation, p: Policy)
  requires ProductiveKind(o.roundProductivity)
  ensures Decide(o, p) == Continue
{
}

lemma F08a_DisabledPolicyNeverTerminates(o: Observation, p: Policy)
  requires !p.enabled
  ensures Decide(o, p) == Continue
{
}

lemma F08a_RunAuthorityRetiredEpisodeOnly(o: Observation, p: Policy)
  requires RunAuthorityRetired(o.containment)
  ensures CorrectiveAvailable(o, p) <==>
          o.recoveryInstructionsInjected < p.episodeAllowance
{
}

// The threshold is the ACTUAL CONFIGURED policy value: the same observation
// can continue under one configured threshold and terminate under another.
lemma F08a_ThresholdIsPolicyDerived()
  ensures exists o: Observation, p1: Policy, p2: Policy ::
            o.unproductiveRounds == 3 &&
            Decide(o, p1) == Continue &&
            Decide(o, p2) == Terminate(RecoveryExhausted)
{
  var c := Containment(true, true);
  var o := Observation(3, Inspected, 0, 0, false, c, false, 0, false);
  var p1 := Policy(5, 0, 0, true);
  var p2 := Policy(2, 0, 0, true);
  assert EffectiveThreshold(p1) == 5;
  assert EffectiveThreshold(p2) == 2;
  assert !CorrectiveAvailable(o, p1);
  assert Decide(o, p1) == Continue;
  assert Decide(o, p2) == Terminate(RecoveryExhausted);
}

// The incident 5/2/4 is an APPLICABLE EXAMPLE (qualified retired composition),
// not a universal constant: with the episode allowance spent and the streak at
// the threshold, an unproductive round terminates under that example policy.
lemma F08a_IncidentPolicyApplicableExample()
  ensures exists o: Observation ::
            Decide(o, Policy(5, 2, 4, true)) == Terminate(RecoveryExhausted)
{
  var c := Containment(true, true);
  var o := Observation(5, Inspected, 2, 4, false, c, false, 0, false);
  assert EffectiveThreshold(Policy(5, 2, 4, true)) == 5;
  assert RunAuthorityRetired(c);
  assert !CorrectiveAvailable(o, Policy(5, 2, 4, true));
  assert !ContinuationPermitted(o, Policy(5, 2, 4, true));
  assert Decide(o, Policy(5, 2, 4, true)) == Terminate(RecoveryExhausted);
}

// ============================================================================
// F08b — EXACT APPLICATION: OCCURRENCE CORRELATION AND AT-MOST-ONE APPLICATION
// ============================================================================

// The task/run occurrence authority an application is correlated to.
datatype Authority = Authority(taskId: nat, runId: nat)

// A REQUESTED/EVALUATED terminal decision is NOT an applied terminal state.
datatype Application = NotApplied | Applied(evaluationSeq: nat)

function IsApplied(app: Application): bool {
  match app
  case NotApplied => false
  case Applied(evaluationSeq) => true
}

datatype RuntimeState = RuntimeState(
  authority: Authority,
  pendingEvaluationSeq: nat,
  pendingDecision: Decision,
  application: Application,
  applications: nat,
  stopLatch: bool,
  dispatchCount: nat,
  queuedWork: nat,
  settled: bool
)

function InitialRuntime(a: Authority): RuntimeState {
  RuntimeState(a, 0, Continue, NotApplied, 0, false, 0, 0, false)
}

// Evaluation is RECORDED at the terminal authority boundary; it does NOT apply.
function RecordEvaluation(s: RuntimeState, evaluationSeq: nat, d: Decision): RuntimeState {
  RuntimeState(s.authority, evaluationSeq, d, s.application, s.applications, s.stopLatch,
    s.dispatchCount, s.queuedWork, s.settled)
}

// THE EXPLICIT STATE-CHANGING APPLICATION. The only transition that applies
// the terminal state requires the CORRECT authority, the CORRECT evaluation
// occurrence, the CORRECT decision, an unapplied state and a terminating
// decision. Everything else is non-authoritative (a no-op).
function ApplyTerminal(
  s: RuntimeState,
  requestAuthority: Authority,
  evaluationSeq: nat,
  decision: Decision
): RuntimeState {
  if requestAuthority != s.authority then s
  else if evaluationSeq != s.pendingEvaluationSeq then s
  else if decision != s.pendingDecision then s
  else if s.application != NotApplied then s
  else if !IsTerminate(decision) then s
  else RuntimeState(s.authority, s.pendingEvaluationSeq, s.pendingDecision,
    Applied(evaluationSeq), s.applications + 1, true, s.dispatchCount,
    s.queuedWork, s.settled)
}

lemma F08b_RequestedEvaluationIsNotApplied(s: RuntimeState, evaluationSeq: nat, d: Decision)
  ensures RecordEvaluation(s, evaluationSeq, d).application == s.application
  ensures RecordEvaluation(s, evaluationSeq, d).applications == s.applications
  ensures RecordEvaluation(s, evaluationSeq, d).stopLatch == s.stopLatch
  ensures RecordEvaluation(s, evaluationSeq, d).dispatchCount == s.dispatchCount
{
}

lemma F08b_AdmissibleApplicationChangesState(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires auth == s.authority
  requires evaluationSeq == s.pendingEvaluationSeq
  requires d == s.pendingDecision
  requires s.application == NotApplied
  requires IsTerminate(d)
  ensures ApplyTerminal(s, auth, evaluationSeq, d).application == Applied(evaluationSeq)
  ensures ApplyTerminal(s, auth, evaluationSeq, d).applications == s.applications + 1
  ensures ApplyTerminal(s, auth, evaluationSeq, d).stopLatch
  ensures IsApplied(ApplyTerminal(s, auth, evaluationSeq, d).application)
{
}

lemma F08b_ForeignAuthorityNoEffect(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires auth != s.authority
  ensures ApplyTerminal(s, auth, evaluationSeq, d) == s
{
}

lemma F08b_StaleEvaluationNoEffect(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires evaluationSeq != s.pendingEvaluationSeq
  ensures ApplyTerminal(s, auth, evaluationSeq, d) == s
{
}

lemma F08b_DecisionMismatchNoEffect(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires d != s.pendingDecision
  ensures ApplyTerminal(s, auth, evaluationSeq, d) == s
{
}

lemma F08b_DuplicateApplicationNoEffect(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires s.application != NotApplied
  ensures ApplyTerminal(s, auth, evaluationSeq, d) == s
{
}

lemma F08b_NonTerminalDecisionNoEffect(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires !IsTerminate(d)
  ensures ApplyTerminal(s, auth, evaluationSeq, d) == s
{
}

lemma F08b_OnlyAdmissibleChangesApplicationCount(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires ApplyTerminal(s, auth, evaluationSeq, d).applications != s.applications
  ensures auth == s.authority
  ensures evaluationSeq == s.pendingEvaluationSeq
  ensures d == s.pendingDecision
  ensures s.application == NotApplied
  ensures IsTerminate(d)
  ensures ApplyTerminal(s, auth, evaluationSeq, d).applications == s.applications + 1
{
}

lemma IsAppliedNotNotApplied(app: Application)
  ensures IsApplied(app) <==> app != NotApplied
{
}

// WELL-FORMEDNESS INVARIANT: at most ONE applied terminal transition, and an
// applied terminal state always carries the stop latch that governs
// autonomous dispatch admission.
predicate WellFormedRuntime(s: RuntimeState) {
  s.applications <= 1 &&
  (!IsApplied(s.application) ==> s.applications == 0) &&
  (IsApplied(s.application) ==> s.applications == 1 && s.stopLatch)
}

lemma F08b_InitialWellFormed(a: Authority)
  ensures WellFormedRuntime(InitialRuntime(a))
{
}

lemma F08b_RecordEvaluationPreservesWellFormed(s: RuntimeState, evaluationSeq: nat, d: Decision)
  requires WellFormedRuntime(s)
  ensures WellFormedRuntime(RecordEvaluation(s, evaluationSeq, d))
{
}

lemma F08b_ApplyTerminalPreservesWellFormed(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires WellFormedRuntime(s)
  ensures WellFormedRuntime(ApplyTerminal(s, auth, evaluationSeq, d))
{
}

datatype ApplyAttempt = ApplyAttempt(authority: Authority, evaluationSeq: nat, decision: Decision)

function ApplyAttemptStep(s: RuntimeState, a: ApplyAttempt): RuntimeState {
  ApplyTerminal(s, a.authority, a.evaluationSeq, a.decision)
}

function RunApplyAttempts(s: RuntimeState, attempts: seq<ApplyAttempt>): RuntimeState
  decreases |attempts|
{
  if |attempts| == 0 then s
  else RunApplyAttempts(ApplyAttemptStep(s, attempts[0]), attempts[1..])
}

lemma F08b_ApplyAttemptsPreserveWellFormed(s: RuntimeState, attempts: seq<ApplyAttempt>)
  requires WellFormedRuntime(s)
  ensures WellFormedRuntime(RunApplyAttempts(s, attempts))
  decreases |attempts|
{
  if |attempts| > 0 {
    F08b_ApplyTerminalPreservesWellFormed(s, attempts[0].authority,
      attempts[0].evaluationSeq, attempts[0].decision);
    F08b_ApplyAttemptsPreserveWellFormed(ApplyAttemptStep(s, attempts[0]), attempts[1..]);
  }
}

// ============================================================================
// F08c — ABSORPTION, AUTONOMOUS DISPATCH ADMISSION, RESUME AND SETTLEMENT
// ============================================================================

// THE AUTONOMOUS DISPATCH ADMISSION PREMISE. In the runtime the stop latch is
// the ControlledStopError / aborted-run stop boundary that terminates the model
// loop; a dispatch is admitted only while no stop latch is set. This is a
// modelled premise of the owning boundary, NOT the desired conclusion.
predicate AutonomousDispatchAdmitted(s: RuntimeState) {
  !s.stopLatch && s.queuedWork > 0
}

function AutonomousDispatchAttempt(s: RuntimeState): RuntimeState {
  if AutonomousDispatchAdmitted(s) then
    RuntimeState(s.authority, s.pendingEvaluationSeq, s.pendingDecision,
      s.application, s.applications, s.stopLatch,
      s.dispatchCount + 1, s.queuedWork - 1, s.settled)
  else s
}

lemma F08c_ApplicationStopsAutonomousDispatch(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires auth == s.authority
  requires evaluationSeq == s.pendingEvaluationSeq
  requires d == s.pendingDecision
  requires s.application == NotApplied
  requires IsTerminate(d)
  ensures ApplyTerminal(s, auth, evaluationSeq, d).stopLatch
  ensures !AutonomousDispatchAdmitted(ApplyTerminal(s, auth, evaluationSeq, d))
  ensures AutonomousDispatchAttempt(ApplyTerminal(s, auth, evaluationSeq, d)) ==
          ApplyTerminal(s, auth, evaluationSeq, d)
  ensures AutonomousDispatchAttempt(ApplyTerminal(s, auth, evaluationSeq, d)).dispatchCount ==
          ApplyTerminal(s, auth, evaluationSeq, d).dispatchCount
{
}

lemma F08c_QueuedWorkNotDispatchedAfterApplication(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision)
  requires WellFormedRuntime(s)
  requires auth == s.authority
  requires evaluationSeq == s.pendingEvaluationSeq
  requires d == s.pendingDecision
  requires s.application == NotApplied
  requires IsTerminate(d)
  requires s.queuedWork > 0
  ensures AutonomousDispatchAttempt(ApplyTerminal(s, auth, evaluationSeq, d)).queuedWork ==
          ApplyTerminal(s, auth, evaluationSeq, d).queuedWork
  ensures AutonomousDispatchAttempt(ApplyTerminal(s, auth, evaluationSeq, d)).dispatchCount ==
          ApplyTerminal(s, auth, evaluationSeq, d).dispatchCount
{
}

lemma F08c_AutonomousDispatchPreservesWellFormed(s: RuntimeState)
  requires WellFormedRuntime(s)
  ensures WellFormedRuntime(AutonomousDispatchAttempt(s))
{
}

datatype Attempt =
  | ApplyCall(authority: Authority, evaluationSeq: nat, decision: Decision)
  | DispatchCall

function AttemptStep(s: RuntimeState, a: Attempt): RuntimeState {
  match a
  case ApplyCall(authority, evaluationSeq, decision) =>
    ApplyTerminal(s, authority, evaluationSeq, decision)
  case DispatchCall => AutonomousDispatchAttempt(s)
}

function RunAttempts(s: RuntimeState, attempts: seq<Attempt>): RuntimeState
  decreases |attempts|
{
  if |attempts| == 0 then s
  else RunAttempts(AttemptStep(s, attempts[0]), attempts[1..])
}

lemma F08c_AttemptPreservesWellFormed(s: RuntimeState, a: Attempt)
  requires WellFormedRuntime(s)
  ensures WellFormedRuntime(AttemptStep(s, a))
{
  match a {
    case ApplyCall(authority, evaluationSeq, decision) =>
      F08b_ApplyTerminalPreservesWellFormed(s, authority, evaluationSeq, decision);
    case DispatchCall =>
      F08c_AutonomousDispatchPreservesWellFormed(s);
  }
}

lemma F08c_AttemptsPreserveWellFormed(s: RuntimeState, attempts: seq<Attempt>)
  requires WellFormedRuntime(s)
  ensures WellFormedRuntime(RunAttempts(s, attempts))
  decreases |attempts|
{
  if |attempts| > 0 {
    F08c_AttemptPreservesWellFormed(s, attempts[0]);
    F08c_AttemptsPreserveWellFormed(AttemptStep(s, attempts[0]), attempts[1..]);
  }
}

lemma F08c_AppliedStepNoChange(s: RuntimeState, a: Attempt)
  requires WellFormedRuntime(s)
  requires IsApplied(s.application)
  ensures AttemptStep(s, a).application == s.application
  ensures AttemptStep(s, a).dispatchCount == s.dispatchCount
{
  IsAppliedNotNotApplied(s.application);
  assert s.applications == 1;
  assert s.stopLatch;
  match a {
    case ApplyCall(authority, evaluationSeq, decision) =>
      assert ApplyTerminal(s, authority, evaluationSeq, decision) == s;
    case DispatchCall =>
      assert !AutonomousDispatchAdmitted(s);
      assert AutonomousDispatchAttempt(s) == s;
  }
}

lemma F08c_AppliedAbsorbingAcrossAttempts(s: RuntimeState, attempts: seq<Attempt>)
  requires WellFormedRuntime(s)
  requires IsApplied(s.application)
  ensures RunAttempts(s, attempts).application == s.application
  ensures RunAttempts(s, attempts).dispatchCount == s.dispatchCount
  decreases |attempts|
{
  if |attempts| > 0 {
    F08c_AppliedStepNoChange(s, attempts[0]);
    F08c_AttemptPreservesWellFormed(s, attempts[0]);
    IsAppliedNotNotApplied(AttemptStep(s, attempts[0]).application);
    F08c_AppliedAbsorbingAcrossAttempts(AttemptStep(s, attempts[0]), attempts[1..]);
  }
}

lemma F08c_ApplicationAbsorbsSubsequentAttempts(s: RuntimeState, auth: Authority, evaluationSeq: nat, d: Decision, attempts: seq<Attempt>)
  requires WellFormedRuntime(s)
  requires auth == s.authority
  requires evaluationSeq == s.pendingEvaluationSeq
  requires d == s.pendingDecision
  requires s.application == NotApplied
  requires IsTerminate(d)
  ensures RunAttempts(ApplyTerminal(s, auth, evaluationSeq, d), attempts).application ==
          Applied(evaluationSeq)
  ensures RunAttempts(ApplyTerminal(s, auth, evaluationSeq, d), attempts).dispatchCount ==
          ApplyTerminal(s, auth, evaluationSeq, d).dispatchCount
{
  F08b_AdmissibleApplicationChangesState(s, auth, evaluationSeq, d);
  F08b_ApplyTerminalPreservesWellFormed(s, auth, evaluationSeq, d);
  assert IsApplied(ApplyTerminal(s, auth, evaluationSeq, d).application);
  F08c_AppliedAbsorbingAcrossAttempts(ApplyTerminal(s, auth, evaluationSeq, d), attempts);
}

// SEPARATELY AUTHORIZED OPERATOR RESUME / NEW RUN. This is NOT an autonomous
// restart: it requires explicit authorization and creates a NEW authority
// identity; the terminated old authority is untouched and cannot be resurrected.
function OperatorResume(s: RuntimeState, freshAuthority: Authority, authorized: bool, queuedWork: nat): RuntimeState {
  if !authorized then s
  else RuntimeState(freshAuthority, 0, Continue, NotApplied, 0, false, 0, queuedWork, false)
}

lemma F08c_OperatorResumeRequiresAuthorization(s: RuntimeState, freshAuthority: Authority, authorized: bool, queuedWork: nat)
  requires WellFormedRuntime(s)
  ensures !authorized ==> OperatorResume(s, freshAuthority, authorized, queuedWork) == s
  ensures authorized ==> OperatorResume(s, freshAuthority, authorized, queuedWork).authority == freshAuthority
  ensures authorized ==> OperatorResume(s, freshAuthority, authorized, queuedWork).application == NotApplied
  ensures authorized ==> WellFormedRuntime(OperatorResume(s, freshAuthority, authorized, queuedWork))
{
}

lemma F08c_OperatorResumeDoesNotResurrectOldAuthority(s: RuntimeState, freshAuthority: Authority, authorized: bool, queuedWork: nat, evaluationSeq: nat, d: Decision)
  requires WellFormedRuntime(s)
  requires IsApplied(s.application)
  requires authorized
  requires freshAuthority != s.authority
  ensures OperatorResume(s, freshAuthority, authorized, queuedWork).authority != s.authority
  ensures ApplyTerminal(OperatorResume(s, freshAuthority, authorized, queuedWork), s.authority, evaluationSeq, d) ==
          OperatorResume(s, freshAuthority, authorized, queuedWork)
  ensures s.stopLatch
  ensures AutonomousDispatchAttempt(s) == s
{
  IsAppliedNotNotApplied(s.application);
  assert !AutonomousDispatchAdmitted(s);
}

// PERMITTED LATE SETTLEMENT is NOT a dispatch: it preserves the application,
// the dispatch count and the queued work, and does not re-open dispatch.
function SettleLate(s: RuntimeState): RuntimeState {
  RuntimeState(s.authority, s.pendingEvaluationSeq, s.pendingDecision,
    s.application, s.applications, s.stopLatch, s.dispatchCount, s.queuedWork, true)
}

lemma F08c_LateSettlementIsNotDispatch(s: RuntimeState)
  requires WellFormedRuntime(s)
  ensures SettleLate(s).settled
  ensures SettleLate(s).dispatchCount == s.dispatchCount
  ensures SettleLate(s).application == s.application
  ensures SettleLate(s).queuedWork == s.queuedWork
  ensures WellFormedRuntime(SettleLate(s))
  ensures AutonomousDispatchAdmitted(SettleLate(s)) == AutonomousDispatchAdmitted(s)
{
}
