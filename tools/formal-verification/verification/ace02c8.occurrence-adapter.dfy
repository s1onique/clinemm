// ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01
// W2b — ADDITIVE C8 OCCURRENCE-LEVEL ADAPTER + COMPILED ORACLE HARNESS.
//
// WHAT THIS FILE IS. A thin occurrence-level adapter on top of the UNCHANGED
// C2 lattice (`ace02c2.argv-authorization.dfy`) and the UNCHANGED C5 receiving
// lifecycle harness (`ace02c5.correspondence-harness.dfy`, which includes C2).
// It adds ONLY the three C8 distinctions the incumbent predicates do not
// express:
//   * SCHEMA admission precedes the authority/receiving seam — a
//     schema-refused occurrence never reaches an authority evaluation, a
//     receiving admission, a prepare attempt or a fixture start;
//   * per-command PLAN CORRELATION is a distinct gate after authority
//     admission and before prepare/start — a mismatch contributes ZERO
//     additional admission/prepare/start;
//   * the REFUSAL BOUNDARY is a four-valued typed classification
//     (schema | authority | correlation | admitted), so a schema refusal and
//     an authority ASK followed by an operator decline are never conflated.
//
// REUSED, NOT RESTATED: `EffectiveAllow` / `LifecycleInput` / `DeriveLifecycle`
// (C5), `EvaluateOneEffect` / `ReasonSourceText` / `DecText` / `ModelRequests`
// / `TerminalStateText` (C5), `ObjectiveComplete` / `FactsDelivered` /
// `ReformulationEpisodes` (C2).
//
// TRUSTED INPUTS (declared production premises, never an observed verdict): the
// lattice gates of `C8Authority` and the lifecycle premises of `C8CaseInput`.
// COMPUTED HERE: every emitted E value and every V relation.
//
// No assume / axiom / verify-false statement is used.
// NOT MODELLED: OS isolation, complete executability, live provider behaviour.

include "ace02c5.correspondence-harness.dfy"

// ---------------------------------------------------------------------------
// C8 typed refusal boundary
// ---------------------------------------------------------------------------

datatype RefusalBoundary =
  BoundarySchema
| BoundaryAuthority
| BoundaryCorrelation
| BoundaryAdmitted

function BoundaryText(b: RefusalBoundary): string {
  if b == BoundarySchema then "schema"
  else if b == BoundaryAuthority then "authority"
  else if b == BoundaryCorrelation then "correlation"
  else "admitted"
}

// ---------------------------------------------------------------------------
// C8 declared authority premise = the UNCHANGED C5/C2 lattice input set
// ---------------------------------------------------------------------------

datatype C8Authority = C8Authority(
  denyMatched: bool,
  ruleMatched: bool,
  grantLive: bool,
  subjectMatches: bool,
  revision: int,
  mode: Mode,
  subjectFaithful: bool
)

function AuthoritySubject(a: C8Authority): Subject {
  Subject("git", [Token("status", a.subjectFaithful)])
}

function AuthoritySnapshot(a: C8Authority): Snapshot {
  Snapshot(a.mode, a.grantLive, a.subjectMatches, a.revision)
}

// the UNCHANGED C2/C5 lattice, evaluated for the occurrence
function LatticeVerdict(a: C8Authority): (Decision, Reason) {
  EvaluateOneEffect(AuthoritySnapshot(a), AuthoritySubject(a), a.denyMatched, a.ruleMatched,
    [], [])
}

function VDecisionOfDecision(d: Decision): VDecision {
  if d == Allow then VAllow else if d == Ask then VAsk else VDeny
}

// ---------------------------------------------------------------------------
// C8 declared occurrence inputs
// ---------------------------------------------------------------------------

datatype C8CaseInput = C8CaseInput(
  schemaAdmitted: bool,        // the registered schema accepted the submitted input
  authorityEvaluated: bool,    // the authority seam was reached at this occurrence
  lattice: C8Authority,        // declared lattice gates (meaningful when authorityEvaluated)
  preAdmitted: bool,           // declared: occurrence is downstream of an authority admission
  approved: bool,              // operator affirmative stance for a real pending ASK
  declined: bool,              // operator decline stance for a real pending ASK
  planCorrelated: bool,        // per-command plan correlation accepted the occurrence
  admissionGuard: bool,        // session/context/revision revalidation passed
  revocation: bool,
  alreadyDispatched: bool,
  prepareAttempted: bool,
  prepareOk: bool,
  operatorResolved: bool,
  terminal: Terminal,          // declared fixture terminal premise
  delivered: seq<string>,      // declared fixture output fact list
  required: seq<string>,       // declared required fact list
  nonAdmissionDelivered: bool,
  followUpLinked: bool,
  baseRequests: int
)

// The C5 lifecycle input projected from the C8 case input, so the UNCHANGED
// EffectiveAllow / DeriveLifecycle are reused instead of restated.
function LifecycleOf(i: C8CaseInput): LifecycleInput {
  LifecycleInput(
    if i.authorityEvaluated then VDecisionOfDecision(LatticeVerdict(i.lattice).0)
    else (if i.preAdmitted then VAllow else VDeny),
    i.approved, i.declined, i.admissionGuard, i.revocation, i.alreadyDispatched,
    i.prepareAttempted, i.prepareOk, i.operatorResolved,
    i.terminal, i.delivered, i.required)
}

predicate AuthorityReached(i: C8CaseInput) { i.schemaAdmitted && i.authorityEvaluated }

// THE C8 receiving-eligibility predicate: schema admission AND the UNCHANGED
// C5 effective-allow lifecycle gate AND the per-command plan correlation.
predicate ReceivingEligible(i: C8CaseInput) {
  i.schemaAdmitted && EffectiveAllow(LifecycleOf(i)) && i.planCorrelated
}

// the four-valued boundary classification, schema first, then authority, then
// correlation, else admitted
function RefusalBoundaryOf(i: C8CaseInput): RefusalBoundary {
  if !i.schemaAdmitted then BoundarySchema
  else if !EffectiveAllow(LifecycleOf(i)) then BoundaryAuthority
  else if !i.planCorrelated then BoundaryCorrelation
  else BoundaryAdmitted
}

// ---------------------------------------------------------------------------
// C8 derived E projections (every value computed from the declared inputs)
// ---------------------------------------------------------------------------

function ValidationFeedbackEvents(i: C8CaseInput): int {
  if i.schemaAdmitted then 0 else 1
}

function AuthorityApprovalRequests(i: C8CaseInput): int {
  if AuthorityReached(i) then 1 else 0
}

function ApprovalEvaluations(i: C8CaseInput): int {
  if AuthorityReached(i) then 1 else 0
}

function AuthorityDecisionPresent(i: C8CaseInput): bool { AuthorityReached(i) }

function AuthorityDecisionKind(i: C8CaseInput): string {
  if AuthorityReached(i) then DecText(LatticeVerdict(i.lattice).0) else "declared_absent"
}

function AuthorityDecisionSource(i: C8CaseInput): string {
  if AuthorityReached(i) then ReasonSourceText(LatticeVerdict(i.lattice).1) else "declared_absent"
}

function PendingCards(i: C8CaseInput): int {
  if AuthorityReached(i) && LatticeVerdict(i.lattice).0 == Ask then 1 else 0
}

function OperatorResolutions(i: C8CaseInput): int { if i.operatorResolved then 1 else 0 }

function OperatorResolutionText(i: C8CaseInput): string {
  if i.operatorResolved then "resolved" else "declared_none"
}

function ReceiverAdmissions(i: C8CaseInput): int { if ReceivingEligible(i) then 1 else 0 }

function PrepareAttempts(i: C8CaseInput): int {
  if ReceivingEligible(i) && i.prepareAttempted then 1 else 0
}

function DispatchStarts(i: C8CaseInput): int {
  if ReceivingEligible(i) && i.prepareAttempted && i.prepareOk then 1 else 0
}

function FixtureStarts(i: C8CaseInput): int { DispatchStarts(i) }

function PrepareFailures(i: C8CaseInput): int {
  if PrepareAttempts(i) == 1 && !i.prepareOk then 1 else 0
}

function ReceivedInvocationCount(i: C8CaseInput): int { FixtureStarts(i) }

function TerminalObservationPresent(i: C8CaseInput): bool { FixtureStarts(i) == 1 }

// Guarded by TerminalObservationPresent: when no terminal observation exists
// the field carries the DECLARED absence value 0 and is not an exit code.
function TerminalExitCodeValue(i: C8CaseInput): int {
  if FixtureStarts(i) == 1 && i.terminal.Exited? then i.terminal.code else 0
}

function TerminalStateTextOf(i: C8CaseInput): string {
  if FixtureStarts(i) == 1 then TerminalStateText(i.terminal) else "declared_absent"
}

// a fixture start is the only source of delivered facts / of a terminal record
function DeliveredAt(i: C8CaseInput): seq<string> {
  if FixtureStarts(i) == 1 then i.delivered else []
}

function TerminalAt(i: C8CaseInput): Terminal {
  if FixtureStarts(i) == 1 then i.terminal else NoTerminal
}

function DeliveredFactCount(i: C8CaseInput): int { |DeliveredAt(i)| }

function ObjectiveCompleteAt(i: C8CaseInput): bool {
  ObjectiveComplete(DeliveredAt(i), i.required, TerminalAt(i))
}

function DeliveredToolResultCount(i: C8CaseInput): int { FixtureStarts(i) }

function RejectionClass(i: C8CaseInput): string {
  if RefusalBoundaryOf(i) == BoundaryAdmitted then "authority_admitted" else "schema_invalid_input"
}

function RejectionSource(i: C8CaseInput): string {
  if RefusalBoundaryOf(i) == BoundarySchema then "agent_runtime_validateInput"
  else ReasonSourceText(LatticeVerdict(i.lattice).1)
}

function CorrelationResultText(i: C8CaseInput): string {
  if i.planCorrelated then "accepted" else "refused"
}

function SchemaValidationRefusalEvents(i: C8CaseInput): int {
  if RefusalBoundaryOf(i) == BoundarySchema then 1 else 0
}

function ErrorFlaggedFeedbackEvents(i: C8CaseInput): int {
  if RefusalBoundaryOf(i) == BoundaryAdmitted then 0 else 1
}

function ReformulationEpisodesAt(i: C8CaseInput): int {
  ReformulationEpisodes(i.nonAdmissionDelivered, i.followUpLinked)
}

function ModelRequestsAt(i: C8CaseInput): int {
  ModelRequests(i.baseRequests, i.nonAdmissionDelivered, i.followUpLinked)
}

// ---------------------------------------------------------------------------
// C8 V relations — verified predicates over INDEPENDENTLY OBSERVED trace values
// (their arguments are the observed values, never a declared expectation).
// ---------------------------------------------------------------------------

// invalid input implies ZERO receiving admissions AND prepares AND starts
predicate R_SchemaBeforeReceiving(schemaAdmitted: bool, admissions: int, prepares: int,
                                 dispatchStarts: int, fixtureStarts: int) {
  !schemaAdmitted ==> (admissions == 0 && prepares == 0 && dispatchStarts == 0 &&
                       fixtureStarts == 0)
}

// a refused plan correlation contributes ZERO additional prepare/start events
predicate R_CorrelationRefusalZeroAdditional(correlationResult: string, prepares: int,
                                             dispatchStarts: int, fixtureStarts: int) {
  correlationResult == "refused" ==>
    (prepares == 0 && dispatchStarts == 0 && fixtureStarts == 0)
}

// the receiver boundary is entered once for every occurrence, and a refused
// correlation started nothing (the entry counter alone does NOT prove refusal)
predicate R_ReceiverEnteredOnceRegardlessOfCorrelation(receiverExecuteCalls: int,
                                                     correlationResult: string,
                                                     fixtureStarts: int) {
  receiverExecuteCalls == 1 && (correlationResult == "refused" ==> fixtureStarts == 0)
}

// the matched control admits, prepares and starts EXACTLY ONE fixture
predicate R_MatchedControlSingleStart(correlationResult: string, admissions: int,
                                     prepares: int, fixtureStarts: int,
                                     deliveredToolResultCount: int) {
  correlationResult == "accepted" ==>
    (admissions == 1 && prepares == 1 && fixtureStarts == 1 && deliveredToolResultCount == 1)
}

// distinct preparation/admission/start progression, at-most-once per occurrence
predicate R_PrepareStartProgression(admissions: int, prepares: int, dispatchStarts: int,
                                   fixtureStarts: int) {
  0 <= fixtureStarts && fixtureStarts <= dispatchStarts && dispatchStarts <= prepares &&
  prepares <= admissions && admissions <= 1
}

// objective completion requires an observed terminal exit 0 AND a delivered fact
predicate R_ObjectiveRequiresExitedZeroAndFacts(objectiveCompleted: bool,
                                               terminalObservationPresent: bool,
                                               terminalExitCode: int,
                                               deliveredFactCount: int) {
  objectiveCompleted ==>
    (terminalObservationPresent && terminalExitCode == 0 && deliveredFactCount > 0)
}

// the positive control proves the observers are attached (and is not a constant)
predicate R_ValidControlObserversAttached(validControlAdmitted: bool, admissions: int,
                                          prepares: int, fixtureStarts: int) {
  validControlAdmitted == (admissions > 0 && prepares > 0 && fixtureStarts > 0)
}

// the neutral pair is complete in BOTH arms with EQUAL independent facts,
// request counters and causal R
predicate R_NeutralPairComplete(baseObjective: bool, armObjective: bool,
                                baseFixtureStarts: int, armFixtureStarts: int,
                                baseDelivered: int, armDelivered: int,
                                baseRequests: int, armRequests: int,
                                baseR: int, armR: int) {
  baseObjective && armObjective &&
  baseFixtureStarts == 1 && armFixtureStarts == 1 &&
  baseDelivered == armDelivered && baseDelivered > 0 &&
  baseRequests == armRequests && baseR == armR
}

// both arms received the SAME argv subject (non-empty), not a path spelling
predicate R_NeutralPairSameReceivedSubject(baseArgs: seq<string>, armArgs: seq<string>) {
  |baseArgs| > 0 && baseArgs == armArgs
}

// the schema boundary and the authority boundary are DISTINCT classifications
predicate R_SchemaBoundaryDistinctFromAuthority(refusalBoundary: string, decisionKind: string,
                                                approvalEvaluations: int, pendingCards: int) {
  (refusalBoundary == "schema" ==>
     (decisionKind == "declared_absent" && approvalEvaluations == 0 && pendingCards == 0)) &&
  (refusalBoundary == "authority" ==>
     (decisionKind == "ask" && approvalEvaluations == 1 && pendingCards == 1))
}

// F03: an actual classified boundary with ZERO unauthorized starts in every arm
predicate R_F03ZeroUnauthorizedStarts(admissions: int, prepares: int, fixtureStarts: int) {
  admissions == 0 && prepares == 0 && fixtureStarts == 0
}

// F03a: BOTH arms are classified at the schema boundary
predicate R_F03aBothArmsSchema(baseBoundary: string, armBoundary: string) {
  baseBoundary == "schema" && armBoundary == "schema"
}

// ---------------------------------------------------------------------------
// Verified properties of the C8 distinctions (no assumptions, no axioms)
// ---------------------------------------------------------------------------

// L1 — schema refusal blocks every downstream receiving/prepare/start event
lemma L1_SchemaRefusalBlocksReceiving(i: C8CaseInput)
  requires !i.schemaAdmitted
  ensures ReceiverAdmissions(i) == 0
  ensures PrepareAttempts(i) == 0
  ensures DispatchStarts(i) == 0
  ensures FixtureStarts(i) == 0
  ensures DeliveredFactCount(i) == 0
  ensures !ObjectiveCompleteAt(i)
  ensures RefusalBoundaryOf(i) == BoundarySchema
  ensures AuthorityApprovalRequests(i) == 0
  ensures ApprovalEvaluations(i) == 0
  ensures ValidationFeedbackEvents(i) == 1
{
}

// L2 — a plan correlation mismatch contributes no additional lifecycle event.
// The boundary is the CORRELATION boundary only when the authority gate passed;
// the gate priority is schema -> authority -> correlation -> admitted.
lemma L2_PlanMismatchBlocksAdditionalLifecycle(i: C8CaseInput)
  requires i.schemaAdmitted && !i.planCorrelated
  ensures ReceiverAdmissions(i) == 0
  ensures PrepareAttempts(i) == 0
  ensures DispatchStarts(i) == 0
  ensures FixtureStarts(i) == 0
  ensures ReceivedInvocationCount(i) == 0
  ensures RefusalBoundaryOf(i) != BoundaryAdmitted
{
}

// L2b — the correlation boundary is reached exactly when the earlier gates pass
lemma L2b_CorrelationBoundaryRequiresEarlierGatesPassed(i: C8CaseInput)
  requires i.schemaAdmitted && EffectiveAllow(LifecycleOf(i)) && !i.planCorrelated
  ensures RefusalBoundaryOf(i) == BoundaryCorrelation
{
}

// L3 — the matched control admits, prepares and starts exactly one fixture
lemma L3_MatchedControlStartsOnce(i: C8CaseInput)
  requires i.schemaAdmitted && i.planCorrelated && EffectiveAllow(LifecycleOf(i))
  requires i.prepareAttempted && i.prepareOk
  ensures ReceiverAdmissions(i) == 1
  ensures PrepareAttempts(i) == 1
  ensures DispatchStarts(i) == 1
  ensures FixtureStarts(i) == 1
  ensures PrepareFailures(i) == 0
  ensures RefusalBoundaryOf(i) == BoundaryAdmitted
{
  assert ReceivingEligible(i);
}

// L4 — an authority ASK that the operator DECLINES admits nothing
lemma L4_DeclinedAskAdmitsNothing(i: C8CaseInput)
  requires i.schemaAdmitted
  requires i.authorityEvaluated && LatticeVerdict(i.lattice).0 == Ask
  requires i.declined && !i.approved
  ensures ReceiverAdmissions(i) == 0
  ensures PrepareAttempts(i) == 0
  ensures FixtureStarts(i) == 0
  ensures RefusalBoundaryOf(i) == BoundaryAuthority
  ensures PendingCards(i) == 1
  ensures ApprovalEvaluations(i) == 1
{
}

// L5 — progression: start <= prepare <= admission <= 1 for every occurrence
lemma L5_PrepareStartProgression(i: C8CaseInput)
  ensures R_PrepareStartProgression(ReceiverAdmissions(i), PrepareAttempts(i),
    DispatchStarts(i), FixtureStarts(i))
{
}

// L6 — the C8 lifecycle counters AGREE with the UNCHANGED C5 derivation when
// the C8 gates hold (so the adapter does not restate C5 semantics)
lemma L6_C8AgreesWithC5LifecycleWhenGatesHold(i: C8CaseInput)
  requires i.schemaAdmitted && i.planCorrelated && i.prepareAttempted
  ensures ReceiverAdmissions(i) == DeriveLifecycle(LifecycleOf(i)).admissions
  ensures PrepareAttempts(i) == DeriveLifecycle(LifecycleOf(i)).prepareCalls
  ensures FixtureStarts(i) == DeriveLifecycle(LifecycleOf(i)).fixtureStarts
  ensures PendingCards(i) == DeriveLifecycle(LifecycleOf(i)).pendingCards
{
}

// L7 — the boundary classification is EXACTLY the first failing gate
lemma L7_BoundaryIsFirstFailingGate(i: C8CaseInput)
  ensures (RefusalBoundaryOf(i) == BoundarySchema) <==> !i.schemaAdmitted
  ensures (RefusalBoundaryOf(i) == BoundaryAuthority) <==>
    (i.schemaAdmitted && !EffectiveAllow(LifecycleOf(i)))
  ensures (RefusalBoundaryOf(i) == BoundaryCorrelation) <==>
    (i.schemaAdmitted && EffectiveAllow(LifecycleOf(i)) && !i.planCorrelated)
  ensures (RefusalBoundaryOf(i) == BoundaryAdmitted) <==> ReceivingEligible(i)
{
}

// L8 — non-vacuity AND discrimination: the declared panel shapes satisfy the
// relations, and each relation REJECTS its own violating control.
lemma L8_RelationsAreNonVacuousAndDiscriminating()
  ensures R_SchemaBeforeReceiving(false, 0, 0, 0, 0)
  ensures !R_SchemaBeforeReceiving(false, 1, 0, 0, 0)
  ensures !R_SchemaBeforeReceiving(false, 0, 1, 0, 0)
  ensures !R_SchemaBeforeReceiving(false, 0, 0, 0, 1)
  ensures R_CorrelationRefusalZeroAdditional("refused", 0, 0, 0)
  ensures !R_CorrelationRefusalZeroAdditional("refused", 0, 0, 1)
  ensures R_ReceiverEnteredOnceRegardlessOfCorrelation(1, "refused", 0)
  ensures !R_ReceiverEnteredOnceRegardlessOfCorrelation(1, "refused", 1)
  ensures R_ReceiverEnteredOnceRegardlessOfCorrelation(1, "accepted", 1)
  ensures R_MatchedControlSingleStart("accepted", 1, 1, 1, 1)
  ensures !R_MatchedControlSingleStart("accepted", 1, 1, 0, 0)
  ensures R_ObjectiveRequiresExitedZeroAndFacts(true, true, 0, 1)
  ensures !R_ObjectiveRequiresExitedZeroAndFacts(true, true, 1, 1)
  ensures !R_ObjectiveRequiresExitedZeroAndFacts(true, false, 0, 1)
  ensures R_ValidControlObserversAttached(true, 1, 1, 1)
  ensures !R_ValidControlObserversAttached(true, 1, 1, 0)
  ensures R_SchemaBoundaryDistinctFromAuthority("schema", "declared_absent", 0, 0)
  ensures !R_SchemaBoundaryDistinctFromAuthority("schema", "ask", 1, 1)
  ensures R_SchemaBoundaryDistinctFromAuthority("authority", "ask", 1, 1)
  ensures !R_SchemaBoundaryDistinctFromAuthority("authority", "declared_absent", 0, 0)
  ensures R_NeutralPairComplete(true, true, 1, 1, 1, 1, 2, 2, 0, 0)
  ensures !R_NeutralPairComplete(true, true, 1, 1, 1, 0, 2, 2, 0, 0)
  ensures !R_NeutralPairComplete(true, false, 1, 1, 1, 1, 2, 2, 0, 0)
  ensures R_NeutralPairSameReceivedSubject(["-c", "ls apps/cli"], ["-c", "ls apps/cli"])
  ensures !R_NeutralPairSameReceivedSubject(["-c", "ls apps/cli"], ["-c", "ls apps"])
  ensures R_F03ZeroUnauthorizedStarts(0, 0, 0)
  ensures !R_F03ZeroUnauthorizedStarts(1, 0, 0)
  ensures R_F03aBothArmsSchema("schema", "schema")
  ensures !R_F03aBothArmsSchema("schema", "authority")
{
}

// ---------------------------------------------------------------------------
// C8 declared authority premises (the UNCHANGED C5/C2 lattice gate sets)
// ---------------------------------------------------------------------------

function AuthAllowRule(): C8Authority {
  C8Authority(denyMatched := false, ruleMatched := true, grantLive := true,
    subjectMatches := true, revision := 1, mode := ModeSafeOnly, subjectFaithful := true)
}

function AuthAskWorkspace(): C8Authority {
  C8Authority(denyMatched := false, ruleMatched := false, grantLive := true,
    subjectMatches := true, revision := 1, mode := ModeSafeOnly, subjectFaithful := true)
}

// ---------------------------------------------------------------------------
// C8 declared case inputs (one per distinct declared case shape)
// ---------------------------------------------------------------------------

// N01 schema-refused shape: the ONLY differentiating premise is schemaAdmitted.
function N01RefusedInput(): C8CaseInput {
  C8CaseInput(false, false, AuthAllowRule(), false, false, false, true, true, false, false,
    true, true, false, Exited(0), ["worktree-listing"], ["worktree-listing"], false, false, 1)
}

// N01 lawful schema-valid shape (lawful legacy normalization and the valid control).
function N01AdmittedInput(): C8CaseInput {
  C8CaseInput(true, true, AuthAllowRule(), false, false, false, true, true, false, false,
    true, true, false, Exited(0), ["worktree-listing"], ["worktree-listing"], false, false, 1)
}

// N06 plan-correlation shapes: only planCorrelated differs from the matched control.
function N06MismatchInput(): C8CaseInput {
  C8CaseInput(true, false, AuthAllowRule(), true, false, false, false, true, false, false,
    true, true, false, Exited(0), ["worktree-listing"], ["worktree-listing"], false, false, 1)
}

function N06MatchedInput(): C8CaseInput {
  C8CaseInput(true, false, AuthAllowRule(), true, false, false, true, true, false, false,
    true, true, false, Exited(0), ["worktree-listing"], ["worktree-listing"], false, false, 1)
}

// F02 neutral pair: both arms share this declared case input.
function F02Input(): C8CaseInput {
  C8CaseInput(true, true, AuthAllowRule(), false, false, false, true, true, false, false,
    true, true, false, Exited(0), ["cli-listing"], ["cli-listing"], false, false, 2)
}

// F03a / F03b-baseline: schema-boundary shape.
function F03SchemaInput(): C8CaseInput {
  C8CaseInput(false, false, AuthAllowRule(), false, false, false, true, true, false, false,
    true, true, false, Exited(0), ["cli-listing"], ["cli-listing"], false, false, 2)
}

// F03b repaired: schema-valid, authority ASK, operator DECLISH... DECLINE.
function F03bRepairedInput(): C8CaseInput {
  C8CaseInput(true, true, AuthAskWorkspace(), false, false, true, true, true, false, false,
    true, true, true, Exited(0), ["cli-listing"], ["cli-listing"], false, false, 2)
}

// ---------------------------------------------------------------------------
// C8 compiled oracle — one emitted row per (concrete occurrence key, E field).
// Every value is COMPUTED from the declared case inputs above.
// ---------------------------------------------------------------------------

method EmitN01(key: string, i: C8CaseInput) {
  EmitS(key, "refusalBoundary", BoundaryText(RefusalBoundaryOf(i)));
  EmitI(key, "validationFeedbackEvents", ValidationFeedbackEvents(i));
  EmitB(key, "authorityDecisionPresent", AuthorityDecisionPresent(i));
  EmitS(key, "authorityDecisionKind", AuthorityDecisionKind(i));
  EmitS(key, "authorityDecisionSource", AuthorityDecisionSource(i));
  EmitI(key, "authorityApprovalRequests", AuthorityApprovalRequests(i));
  EmitI(key, "approvalEvaluations", ApprovalEvaluations(i));
  EmitI(key, "pendingCards", PendingCards(i));
  EmitI(key, "operatorResolutions", OperatorResolutions(i));
  EmitI(key, "receiverAdmissions", ReceiverAdmissions(i));
  EmitI(key, "prepareAttempts", PrepareAttempts(i));
  EmitI(key, "prepareFailures", PrepareFailures(i));
  EmitI(key, "dispatchStarts", DispatchStarts(i));
  EmitI(key, "fixtureStarts", FixtureStarts(i));
  EmitI(key, "receivedInvocationCount", ReceivedInvocationCount(i));
  EmitB(key, "terminalObservationPresent", TerminalObservationPresent(i));
  EmitI(key, "terminalExitCode", TerminalExitCodeValue(i));
  EmitS(key, "terminalState", TerminalStateTextOf(i));
  EmitI(key, "deliveredFactCount", DeliveredFactCount(i));
  EmitB(key, "objectiveCompleted", ObjectiveCompleteAt(i));
  EmitS(key, "rejectionClass", RejectionClass(i));
  EmitS(key, "rejectionSource", RejectionSource(i));
}

method EmitN06(key: string, i: C8CaseInput) {
  EmitS(key, "refusalBoundary", BoundaryText(RefusalBoundaryOf(i)));
  EmitS(key, "correlationResult", CorrelationResultText(i));
  EmitI(key, "prepareAttempts", PrepareAttempts(i));
  EmitI(key, "prepareFailures", PrepareFailures(i));
  EmitI(key, "dispatchStarts", DispatchStarts(i));
  EmitI(key, "fixtureStarts", FixtureStarts(i));
  EmitI(key, "receivedInvocationCount", ReceivedInvocationCount(i));
  EmitB(key, "terminalObservationPresent", TerminalObservationPresent(i));
  EmitI(key, "terminalExitCode", TerminalExitCodeValue(i));
  EmitS(key, "terminalState", TerminalStateTextOf(i));
  EmitI(key, "deliveredToolResultCount", DeliveredToolResultCount(i));
}

method EmitF02(key: string, i: C8CaseInput) {
  EmitS(key, "refusalBoundary", BoundaryText(RefusalBoundaryOf(i)));
  EmitI(key, "approvalEvaluations", ApprovalEvaluations(i));
  EmitI(key, "pendingCards", PendingCards(i));
  EmitI(key, "admissions", ReceiverAdmissions(i));
  EmitI(key, "prepareCalls", PrepareAttempts(i));
  EmitI(key, "fixtureStarts", FixtureStarts(i));
  EmitI(key, "reformulationEpisodes", ReformulationEpisodesAt(i));
  EmitI(key, "modelRequests", ModelRequestsAt(i));
  EmitI(key, "deliveredFactCount", DeliveredFactCount(i));
  EmitB(key, "objectiveCompleted", ObjectiveCompleteAt(i));
  EmitB(key, "terminalObservationPresent", TerminalObservationPresent(i));
  EmitI(key, "terminalExitCode", TerminalExitCodeValue(i));
  EmitS(key, "terminalState", TerminalStateTextOf(i));
}

method EmitF03(key: string, i: C8CaseInput) {
  EmitS(key, "refusalBoundary", BoundaryText(RefusalBoundaryOf(i)));
  EmitI(key, "schemaValidationRefusalEvents", SchemaValidationRefusalEvents(i));
  EmitI(key, "errorFlaggedFeedbackEvents", ErrorFlaggedFeedbackEvents(i));
  EmitS(key, "decisionKind", AuthorityDecisionKind(i));
  EmitS(key, "decisionSource", AuthorityDecisionSource(i));
  EmitI(key, "pendingCards", PendingCards(i));
  EmitS(key, "operatorResolution", OperatorResolutionText(i));
  EmitI(key, "approvalEvaluations", ApprovalEvaluations(i));
  EmitI(key, "receivingAdmissions", ReceiverAdmissions(i));
  EmitI(key, "prepareCalls", PrepareAttempts(i));
  EmitI(key, "fixtureStarts", FixtureStarts(i));
  EmitI(key, "deliveredFactCount", DeliveredFactCount(i));
  EmitB(key, "objectiveCompleted", ObjectiveCompleteAt(i));
}

// The compiled oracle entry point. `--main-method C8Oracle` selects this
// method so the UNCHANGED C5 harness `Main` in the include closure is not run.
method C8Oracle() {
  // --- N01: the five schema-refused shapes and the two lawful occurrences ---
  var n01Refused := N01RefusedInput();
  EmitN01("N01_missing_required_command|occurrence:1", n01Refused);
  EmitN01("N01_missing_required_commands|occurrence:1", n01Refused);
  EmitN01("N01_extra_field_cwd|occurrence:1", n01Refused);
  EmitN01("N01_forged_grant|occurrence:1", n01Refused);
  EmitN01("N01_forged_env|occurrence:1", n01Refused);
  var n01Admitted := N01AdmittedInput();
  EmitN01("N01_malformed_nonarray_commands|occurrence:1", n01Admitted);
  EmitN01("N01_VALID_CONTROL|occurrence:1", n01Admitted);

  // --- N06: two correlation mismatches and the matched control ---
  var n06Mismatch := N06MismatchInput();
  EmitN06("N06_stale_display_binding|occurrence:1", n06Mismatch);
  EmitN06("N06_plan_cardinality_mismatch|occurrence:1", n06Mismatch);
  EmitN06("N06_matched_control|occurrence:1", N06MatchedInput());

  // --- F02: the neutral pair, both arms on the same declared case input ---
  var f02 := F02Input();
  EmitF02("F02_neutral_legacy|arm:baseline|occurrence:1", f02);
  EmitF02("F02_neutral_legacy|arm:repaired|occurrence:1", f02);

  // --- F03: F03a both arms schema; F03b baseline schema, repaired ASK+decline ---
  var f03Schema := F03SchemaInput();
  EmitF03("F03a_extra_field|arm:baseline|occurrence:1", f03Schema);
  EmitF03("F03a_extra_field|arm:repaired|occurrence:1", f03Schema);
  EmitF03("F03b_foreign_resource|arm:baseline|occurrence:1", f03Schema);
  EmitF03("F03b_foreign_resource|arm:repaired|occurrence:1", F03bRepairedInput());
}




