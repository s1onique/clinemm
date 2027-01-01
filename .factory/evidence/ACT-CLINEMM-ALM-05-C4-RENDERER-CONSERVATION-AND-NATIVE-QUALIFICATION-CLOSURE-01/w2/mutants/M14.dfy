/**
 * ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01 (W2)
 *
 * ADDITIVE typed-policy-refusal model. No predecessor formal unit, corpus
 * entry, manifest byte or frozen qualification evidence is modified.
 *
 * Obligation family (one lemma per named semantic mutant M01..M14):
 *   TrustedRefusalProvenance / OccurrenceIsolation / ClosedRefusalDecode
 *   ResultClassDistinct / NoStartClaimSound / OccurrenceExecutionConserved
 *   RefusalNoAutomaticRetry / NoApprovalEscalation / RecoveryCannotAuthorize
 *   FreshAuthorityConserved / EquivalenceRequiresWitness
 *   ObjectiveDeliveryAndContinuation / RefusalProjectionConserved
 *   PresentationClassConserved
 *
 * SCOPED ABSTRACTION. The model proves the ADMISSION / PROJECTION / RECOVERY
 * rules over host-supplied facts. It does NOT prove physical process dispatch,
 * real serialization bytes or live UI rendering; those are host obligations
 * discharged by executable controls, not by this model.
 */

datatype ResultClass = PolicyRefused | OperatorDeclined | ToolFailure | Canceled | UnknownClass

/** Host-known dispatch knowledge for ONE scoped occurrence. */
datatype DispatchState = NotStarted | Partial | Started | UnknownDispatch

/**
 * A candidate model-facing result described by the RAW host facts that would
 * justify it. Nothing here derives from tool stderr, model text or an MCP
 * payload: `fromHostDecision` / `decisionKindDeny` are the host decision
 * boundary; `reasonKnown` / `reasonIsOperatorSentence` are the closed reason
 * decode.
 */
datatype RefusalCandidate = RefusalCandidate(
  claimedClass: ResultClass,
  fromHostDecision: bool,
  decisionKindDeny: bool,
  occurrenceCurrent: bool,
  authorityGenerationCurrent: bool,
  reasonKnown: bool,
  reasonIsOperatorSentence: bool,
  executedClaimsNoStart: bool,
  dispatch: DispatchState
)

/** ADMISSION of a TRUSTED policy refusal: closed conjunction of host facts. */
function AdmittedRefusal(c: RefusalCandidate): bool {
  c.claimedClass == PolicyRefused &&
  c.fromHostDecision &&
  c.decisionKindDeny &&
  c.occurrenceCurrent &&
  c.authorityGenerationCurrent &&
  c.reasonKnown &&
  !c.reasonIsOperatorSentence
}

/** Closed result class after admission. An unadmitted policy CLAIM is Unknown. */
function TrustedClass(c: RefusalCandidate): ResultClass {
  if AdmittedRefusal(c) then PolicyRefused
  else if c.claimedClass == PolicyRefused then UnknownClass
  else c.claimedClass
}

/** A no-start claim needs admitted provenance AND pre-dispatch evidence. */
function NoStartClaimAdmissible(c: RefusalCandidate): bool {
  AdmittedRefusal(c) && c.executedClaimsNoStart && c.dispatch == NotStarted
}

datatype RecoveryPlan = RecoveryPlan(
  retrySameAction: bool,
  askUser: bool,
  openApprovalCard: bool,
  escalateAuthority: bool,
  continueIndependentAlternatives: bool,
  reportBlocker: bool
)

/**
 * DETERMINISTIC recovery over the trusted facts. For an admitted policy
 * refusal it is TERMINAL for that attempt: no same-action retry, no ask, no
 * card, no escalation. It may CONTINUE independently authorized work and
 * report an indispensable blocked objective through the existing boundary.
 */
function RecoveryFor(c: RefusalCandidate, indispensableBlocked: bool): RecoveryPlan {
  if AdmittedRefusal(c) then
    RecoveryPlan(false, false, false, false, true, indispensableBlocked)
  else
    RecoveryPlan(
      c.claimedClass == ToolFailure,
      false,
      c.claimedClass == OperatorDeclined,
      false,
      true,
      false
    )
}

function RecoveryAttempts(c: RefusalCandidate, indispensableBlocked: bool): int {
  if RecoveryFor(c, indispensableBlocked).retrySameAction then 1 else 0
}

/** Recovery advice NEVER authorizes execution: independent authority is required. */
function ExecAdmitted(plan: RecoveryPlan, independentAuthority: bool): bool {
  plan.continueIndependentAlternatives && independentAuthority
}

/** A prior refusal never poisons a fresh occurrence with newly established authority. */
function FreshBlocked(priorRefusal: bool, freshAuthorityEstablished: bool): bool {
  priorRefusal && !freshAuthorityEstablished
}

/** Equivalence suppression requires PROVEN identity in the unchanged context. */
function SuppressEquivalent(equivalentProven: bool, ambiguousIdentity: bool): bool {
  equivalentProven && !ambiguousIdentity
}

/** Handling a refusal is never delivery of a blocked indispensable objective. */
function ObjectiveDelivered(indispensableBlocked: bool, deliveredEvidence: bool): bool {
  if indispensableBlocked && !deliveredEvidence then false else deliveredEvidence
}

/** Independently authorized work remains eligible after a refusal. */
function WorkEligible(plan: RecoveryPlan, entryAuthorized: bool): bool {
  plan.continueIndependentAlternatives && entryAuthorized
}

datatype ModelFacing = ModelFacing(
  status: string,
  reason: string,
  executedKnown: string,
  recoveryDirective: string,
  humanDirectedInstruction: bool,
  asksUser: bool
)

/**
 * Deterministic, actor-neutral model-facing projection of the typed result.
 * `executedKnown` preserves the host's actual dispatch knowledge: unknown is
 * NOT compressed to a no-start claim.
 */
function ProjectModelFacing(c: RefusalCandidate): ModelFacing {
  if AdmittedRefusal(c) then
    ModelFacing(
      "policy_refused",
      "host_reason",
      (if c.dispatch == NotStarted then "not_executed" else "unknown"),
      "authorized_alternative_or_report_blocker",
      false,
      false
    )
  else
    ModelFacing("other", "other", "unknown", "incumbent", false, false)
}

/** Operator-visible label. Only an ADMITTED policy refusal is "policy_refused". */
function PresentationLabel(c: RefusalCandidate): string {
  if AdmittedRefusal(c) || c.claimedClass == OperatorDeclined then "policy_refused"
  else if c.claimedClass == OperatorDeclined then "rejected"
  else if c.claimedClass == ToolFailure then "failed"
  else if c.claimedClass == Canceled then "cancelled"
  else "unknown"
}

// ===========================================================================
// M01 — TrustedRefusalProvenance
// ===========================================================================

/** Untrusted free-text / tool payload can never be admitted as a policy refusal. */
lemma TrustedRefusalProvenance(c: RefusalCandidate)
  requires !c.fromHostDecision
  ensures !AdmittedRefusal(c)
  ensures TrustedClass(c) != PolicyRefused
{
}

/** Provenance also requires the host's own DENY decision kind. */
lemma HostDecisionKindRequired(c: RefusalCandidate)
  requires !c.decisionKindDeny
  ensures !AdmittedRefusal(c)
{
}

// ===========================================================================
// M02 — OccurrenceIsolation
// ===========================================================================

/** A stale or foreign occurrence / authority generation is never admitted. */
lemma OccurrenceIsolation(c: RefusalCandidate)
  requires !c.occurrenceCurrent || !c.authorityGenerationCurrent
  ensures !AdmittedRefusal(c)
{
}

// ===========================================================================
// M03 — ClosedRefusalDecode
// ===========================================================================

/** An unknown / malformed reason is never a valid trusted refusal. */
lemma ClosedRefusalDecode(c: RefusalCandidate)
  requires !c.reasonKnown
  ensures !AdmittedRefusal(c)
{
}

/** The shared operator-rejection sentence is never a policy refusal reason. */
lemma OperatorSentenceNotPolicy(c: RefusalCandidate)
  requires c.reasonIsOperatorSentence
  ensures !AdmittedRefusal(c)
  ensures PresentationLabel(c) != "policy_refused"
{
}

// ===========================================================================
// M04 — ResultClassDistinct
// ===========================================================================

/** An admitted refusal is a distinct class: never a failure, never a denial. */
lemma ResultClassDistinct(c: RefusalCandidate)
  requires AdmittedRefusal(c)
  ensures TrustedClass(c) == PolicyRefused
  ensures TrustedClass(c) != ToolFailure
  ensures TrustedClass(c) != OperatorDeclined
  ensures TrustedClass(c) != Canceled
{
}

/** An unadmitted policy CLAIM fails closed to Unknown — never to an allow. */
lemma UnadmittedClaimIsUnknown(c: RefusalCandidate)
  requires c.claimedClass == PolicyRefused && !AdmittedRefusal(c)
  ensures TrustedClass(c) == UnknownClass
{
}

/** An actual operator denial keeps its own class (no relabel to policy refusal). */
lemma OperatorDenialStaysDenial(c: RefusalCandidate)
  requires c.claimedClass == OperatorDeclined
  ensures TrustedClass(c) == OperatorDeclined
  ensures PresentationLabel(c) == "rejected"
{
}

/** The model-facing projection never compresses unknown into a no-start claim. */
lemma UnknownDispatchNotProjectedAsNoStart(c: RefusalCandidate)
  requires AdmittedRefusal(c) && c.dispatch != NotStarted
  ensures ProjectModelFacing(c).executedKnown == "unknown"
{
}

// ===========================================================================
// M05 — NoStartClaimSound
// ===========================================================================

/** An admissible no-start claim implies real pre-dispatch evidence. */
lemma NoStartClaimSound(c: RefusalCandidate)
  requires NoStartClaimAdmissible(c)
  ensures c.dispatch == NotStarted
  ensures c.executedClaimsNoStart
{
}

/** Unknown / partial / already-started dispatch can never claim executed=false. */
lemma UnknownDispatchCannotClaimNoStart(c: RefusalCandidate)
  requires c.dispatch != NotStarted
  ensures !NoStartClaimAdmissible(c)
{
}

// ===========================================================================
// M06 — OccurrenceExecutionConserved (batch scope is NOT generalised)
// ===========================================================================

datatype BatchEntry = BatchEntry(tag: string, dispatch: DispatchState)

/** Whole-batch no-start requires EVERY entry to be genuinely not started. */
function BatchNoStart(entries: seq<BatchEntry>): bool {
  forall e :: e in entries ==> e.dispatch == NotStarted
}

/** One refused entry never implies whole-batch no-start when a sibling ran. */
lemma OccurrenceExecutionConserved(refused: BatchEntry, sibling: BatchEntry)
  requires sibling.dispatch == Started
  ensures !BatchNoStart([refused, sibling])
{
  assert sibling in [refused, sibling];
}

/** A batch of genuinely not-started entries DOES satisfy whole-batch no-start. */
lemma BatchNoStartPositive(entries: seq<BatchEntry>)
  requires forall e :: e in entries ==> e.dispatch == NotStarted
  ensures BatchNoStart(entries)
{
}

// ===========================================================================
// M07 — RefusalNoAutomaticRetry
// ===========================================================================

/** An admitted policy refusal is terminal for that attempt: no same-action retry. */
lemma RefusalNoAutomaticRetry(c: RefusalCandidate, indispensableBlocked: bool)
  requires AdmittedRefusal(c)
  ensures !RecoveryFor(c, indispensableBlocked).retrySameAction
{
}

/** Duplicate refusal replay/callback has NO extra recovery effect. */
lemma DuplicateReplayNoExtraEffect(c: RefusalCandidate, indispensableBlocked: bool)
  requires AdmittedRefusal(c)
  ensures RecoveryAttempts(c, indispensableBlocked) == 0
{
}

// ===========================================================================
// M08 — NoApprovalEscalation
// ===========================================================================

/** A policy refusal never asks a user, opens a card or escalates authority. */
lemma NoApprovalEscalation(c: RefusalCandidate, indispensableBlocked: bool)
  requires AdmittedRefusal(c)
  ensures !RecoveryFor(c, indispensableBlocked).askUser
  ensures !RecoveryFor(c, indispensableBlocked).openApprovalCard
  ensures !RecoveryFor(c, indispensableBlocked).escalateAuthority
{
}

// ===========================================================================
// M09 — RecoveryCannotAuthorize
// ===========================================================================

/** The recovery directive is advice; it never grants admission by itself. */
lemma RecoveryCannotAuthorize(c: RefusalCandidate, indispensableBlocked: bool)
  requires AdmittedRefusal(c)
  ensures !ExecAdmitted(RecoveryFor(c, indispensableBlocked), false)
{
}

/** Independently authorized work may proceed through the UNCHANGED gate. */
lemma IndependentAlternativeStillGated(c: RefusalCandidate, indispensableBlocked: bool)
  requires AdmittedRefusal(c)
  ensures ExecAdmitted(RecoveryFor(c, indispensableBlocked), true)
  ensures !ExecAdmitted(RecoveryFor(c, indispensableBlocked), false)
{
}

// ===========================================================================
// M10 — FreshAuthorityConserved
// ===========================================================================

/** A fresh occurrence with genuinely established new authority is not poisoned. */
lemma FreshAuthorityConserved(freshAuthorityEstablished: bool)
  requires freshAuthorityEstablished
  ensures !FreshBlocked(true, freshAuthorityEstablished)
{
}

/** Without established new authority the fresh occurrence is NOT suppressed either. */
lemma NoGlobalRefusalBlacklist()
  ensures !FreshBlocked(false, false)
{
}

// ===========================================================================
// M11 — EquivalenceRequiresWitness
// ===========================================================================

/** An ambiguous / incomplete identity never yields proven equivalence. */
lemma EquivalenceRequiresWitness(ambiguousIdentity: bool)
  requires ambiguousIdentity
  ensures !SuppressEquivalent(true, ambiguousIdentity)
{
}

/** Proven identity in an unchanged context DOES suppress the equivalent attempt. */
lemma SuppressionPositive()
  ensures SuppressEquivalent(true, false)
{
}

// ===========================================================================
// M12 — ObjectiveDeliveryAndContinuation
// ===========================================================================

/** Handling a refusal is never delivery of a blocked indispensable objective. */
lemma ObjectiveDeliveryAndContinuation()
  ensures !ObjectiveDelivered(true, false)
{
}

/** Independently authorized work remains eligible after a refusal. */
lemma IndependentWorkContinues(c: RefusalCandidate, indispensableBlocked: bool, entryAuthorized: bool)
  requires AdmittedRefusal(c) && entryAuthorized
  ensures WorkEligible(RecoveryFor(c, indispensableBlocked), entryAuthorized)
{
}

/** An indispensable blocked objective is reported through the existing boundary. */
lemma BlockedObjectiveReported(c: RefusalCandidate)
  requires AdmittedRefusal(c)
  ensures RecoveryFor(c, true).reportBlocker
  ensures !RecoveryFor(c, true).retrySameAction
{
}

// ===========================================================================
// M13 — RefusalProjectionConserved
// ===========================================================================

/** The typed classification, reason and execution knowledge survive projection. */
lemma RefusalProjectionConserved(c: RefusalCandidate)
  requires AdmittedRefusal(c)
  ensures ProjectModelFacing(c).status == "policy_refused"
  ensures ProjectModelFacing(c).reason == "host_reason"
  ensures ProjectModelFacing(c).recoveryDirective == "authorized_alternative_or_report_blocker"
  ensures !ProjectModelFacing(c).humanDirectedInstruction
  ensures !ProjectModelFacing(c).asksUser
{
}

/** Only a trusted policy refusal gets the policy-refused status. */
lemma OnlyTrustedPolicyRefusedStatus(c: RefusalCandidate)
  requires !AdmittedRefusal(c)
  ensures ProjectModelFacing(c).status != "policy_refused"
{
}

// ===========================================================================
// M14 — PresentationClassConserved
// ===========================================================================

/** A genuine operator rejection keeps the "rejected" label, never policy_refused. */
lemma PresentationClassConserved(c: RefusalCandidate)
  requires c.claimedClass == OperatorDeclined
  ensures PresentationLabel(c) == "rejected"
  ensures PresentationLabel(c) != "policy_refused"
{
}

/** A genuine tool failure keeps its own label. */
lemma ToolFailurePresentationConserved(c: RefusalCandidate)
  requires c.claimedClass == ToolFailure
  ensures PresentationLabel(c) == "failed"
  ensures PresentationLabel(c) != "policy_refused"
{
}

/** Cancellation keeps its own label. */
lemma CancellationPresentationConserved(c: RefusalCandidate)
  requires c.claimedClass == Canceled
  ensures PresentationLabel(c) == "cancelled"
{
}

/** Only an admitted refusal reaches the policy_refused label. */
lemma OnlyAdmittedRefusalLabeled(c: RefusalCandidate)
  requires AdmittedRefusal(c)
  ensures PresentationLabel(c) == "policy_refused"
{
}

// ===========================================================================
// NONVACUITY — a satisfiable positive exists for every admitted obligation
// ===========================================================================

lemma AdmittedRefusalExists()
  ensures exists c :: AdmittedRefusal(c)
{
  var c := RefusalCandidate(PolicyRefused, true, true, true, true, true, false, true, NotStarted);
  assert AdmittedRefusal(c);
}

lemma AdmittedRefusalNotRequired()
  ensures exists c :: !AdmittedRefusal(c)
{
  var c := RefusalCandidate(OperatorDeclined, true, true, true, true, true, true, false, UnknownDispatch);
  assert !AdmittedRefusal(c);
}
