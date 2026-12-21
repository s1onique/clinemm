// ACT-CLINEMM-HAA-04-03-C7-C1 — EXACT SUBMISSION SCOPE EXECUTABLE PURE MODEL
// (contracts C1-S2a .. C1-S2d, plus conservation of C7-S1/S3/S4).
//
// PRODUCTION CORRESPONDENCE:
//   observeSubmittedRequestLineage
//     (sdk/packages/core/src/observability/context-economics-preparation-capture.ts)
//   notifySubmittedLineage / observeDispatchFromProviderSubmission
//     (apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts)
//
// This file INCLUDES the verified C7 model (and through it C6-C1 and the
// HAA-04-03 E3 kernel) and reuses `BindingFacts`, `BindsNewSubmission`,
// `StepSubmission`, `SubmissionStep`, `LineageScratch`, `RepresentationFact`
// and `AdmitPhysical` UNCHANGED. It adds ONLY the exact TASK-SCOPE facts:
//   C1-S2a  the TASK identity is an explicit, required part of the exact join;
//   C1-S2b  an absent/conflicting/unknown task is a TRUE NO-OP for lineage;
//   C1-S2c  a positively eligible task binds once; duplicates/retries conserve;
//   C1-S2d  a missing preparation-side epoch never asserts epoch agreement.
//
// EXPLICIT AUTHORITY ASSUMPTIONS (opaque producer facts):
//   - `TaskFact` and `EpochFact` are OPAQUE observations supplied by the actual
//     producers (the orchestrator's preparation context and the certified
//     logical invocation key). The model does NOT prove that two producer
//     strings denote the same real-world task, that the JS scheduler orders the
//     observations as modelled, or anything about the provider wire.
//   - `TaskEstablished(id)` means the producer POSITIVELY established an
//     identity; `TaskAbsent` means no identity was established. `==` on the id
//     is the declared namespace equality relation of the producers.
//   - Task namespace correspondence (the HAA preparation task and the certified
//     TDP task being the same authority) is established by the EXECUTED
//     real-route witness, not by this model.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

include "haa0403c7.submission-lineage-authority.dfy"

// ---------------------------------------------------------------------------
// C1-S2d/S2a — the explicit scope FACTS the two endpoints supply.
// ---------------------------------------------------------------------------

datatype TaskFact =
  | TaskAbsent
  | TaskEstablished(id: string)

datatype EpochFact =
  | EpochAbsent
  | EpochObserved(value: nat)

// The exact binding facts of ONE submission against ONE pending preparation.
// It REPLACES the abstract `scopeConflicts` boolean of `BindingFacts` with the
// observed task facts the conflict/unknown/eligible decision is DERIVED from.
datatype BindingFactsEx = BindingFactsEx(
  sessionEstablished: bool,
  preparationEstablished: bool,
  attemptEstablished: bool,
  pending: PendingState,
  submissionTask: TaskFact,
  pendingTask: TaskFact,
  submissionEpoch: EpochFact,
  pendingEpoch: EpochFact,
  duplicateAttempt: bool,
  attemptCapacityFull: bool,
  alreadySubmitted: bool,
  // The INCUMBENT conflict fact of the C7 model: a conflicting observation
  // fact (model/provider conflict). It is conserved as its own fact and
  // composed with the DERIVED task-scope fact.
  factConflict: bool
)

// C1-S2a/S2d — the TASK identity is positively established on BOTH sides and
// EQUAL. Neither a missing nor a different identity can ever be eligible.
function TaskEligible(f: BindingFactsEx): bool {
  match f.submissionTask
  case TaskAbsent => false
  case TaskEstablished(s) =>
    (match f.pendingTask
     case TaskAbsent => false
     case TaskEstablished(p) => s == p)
}

// A KNOWN conflict: both sides positively established a DIFFERENT task.
function TaskConflict(f: BindingFactsEx): bool {
  match f.submissionTask
  case TaskAbsent => false
  case TaskEstablished(s) =>
    (match f.pendingTask
     case TaskAbsent => false
     case TaskEstablished(p) => s != p)
}

// UNKNOWN: at least one side established no task identity at all.
function TaskUnknown(f: BindingFactsEx): bool {
  match f.submissionTask
  case TaskAbsent => true
  case TaskEstablished(_) => f.pendingTask.TaskAbsent?
}

// The incumbent `scopeConflicts` fact DERIVED from the observed facts: any
// task scope that is not positively eligible (missing OR mismatched), OR the
// incumbent conflicting-fact condition (model/provider conflict).
function ComposedScopeConflicts(f: BindingFactsEx): bool {
  !TaskEligible(f) || f.factConflict
}

// COMPOSE with the INCUMBENT C7 binding facts. Every other fact is the
// incumbent one, untouched: session / preparation / attempt establishment, the
// pending state, duplicate/retry, capacity and already-submitted.
function ComposeBinding(f: BindingFactsEx): BindingFacts {
  BindingFacts(
    f.sessionEstablished,
    f.preparationEstablished,
    f.attemptEstablished,
    f.pending,
    ComposedScopeConflicts(f),
    f.duplicateAttempt,
    f.attemptCapacityFull,
    f.alreadySubmitted
  )
}

// The EXACT binding decision: the incumbent decision over the composed facts.
function BindsExact(f: BindingFactsEx): bool {
  BindsNewSubmission(ComposeBinding(f))
}

// The COMPOSED submitted-lineage transition: the incumbent C7 transition over
// the composed facts. An ineligible task scope reaches NO transition.
function StepExact(
  f: BindingFactsEx,
  history: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  currentRepresentation: RepresentationFact,
  preparationIdentity: string
): SubmissionStep {
  StepSubmission(
    ComposeBinding(f), history, identity, scope, currentRepresentation, preparationIdentity
  )
}

// ---------------------------------------------------------------------------
// C1-S2a — positively established and EQUAL session + task identities, the
// exact pending preparation and a certified attempt are REQUIRED.
// ---------------------------------------------------------------------------

lemma Lemma_C1S2a_ExactTaskScopeRequired(f: BindingFactsEx)
  ensures BindsExact(f) ==> TaskEligible(f)
  ensures BindsExact(f) ==> !TaskConflict(f) && !TaskUnknown(f)
  ensures BindsExact(f) ==> ComposedScopeConflicts(f) == false
{
}

// An ABSENT task (on either side) cannot become a match even when the session,
// the preparation identity, the attempt and every incumbent fact agree.
lemma Lemma_C1S2a_AbsentTaskNeverMatches(f: BindingFactsEx)
  requires TaskUnknown(f)
  ensures !BindsExact(f)
  ensures StepExact(f, NoHistory, IdentityUnknown, ScopeUnknown,
    RepComplete("x", "final", 1), "p1") == NoChange
{
  assert ComposedScopeConflicts(f);
}

// The session/preparation/attempt facts alone can never bind without the task
// identity: the task fact is a genuine conjunct of the exact join.
lemma Lemma_C1S2a_TaskFactIsLoadBearing()
  ensures !BindsExact(BindingFactsEx(
    true, true, true, PendingFound, TaskAbsent, TaskEstablished("task-A"),
    EpochObserved(1), EpochAbsent, false, false, false, false))
  ensures BindsExact(BindingFactsEx(
    true, true, true, PendingFound, TaskEstablished("task-A"), TaskEstablished("task-A"),
    EpochObserved(1), EpochAbsent, false, false, false, false))
{
}

// ---------------------------------------------------------------------------
// C1-S2b — a KNOWN cross-task mismatch dominates EVERY otherwise matching
// fact, and an ineligible binding is a TRUE NO-OP on the lineage.
// ---------------------------------------------------------------------------

lemma Lemma_C1S2b_KnownTaskMismatchDominates(f: BindingFactsEx)
  requires TaskConflict(f)
  ensures !BindsExact(f)
  ensures StepExact(f, NoHistory, IdentityUnknown, ScopeUnknown,
    RepComplete("x", "final", 1), "p1") == NoChange
{
  assert ComposedScopeConflicts(f);
}

// The mismatch dominates even the FULLY matching incumbent facts: equal
// session/preparation/attempt, found pending preparation, identical model
// facts, identical final fingerprint.
lemma Lemma_C1S2b_MismatchDominatesMatchingFacts()
  ensures !BindsExact(BindingFactsEx(
    true, true, true, PendingFound, TaskEstablished("task-B"), TaskEstablished("task-A"),
    EpochObserved(1), EpochAbsent, false, false, false, false))
  ensures StepExact(
    BindingFactsEx(true, true, true, PendingFound, TaskEstablished("task-B"),
      TaskEstablished("task-A"), EpochObserved(1), EpochAbsent, false, false, false, false),
    NoHistory, IdentityUnknown, ScopeUnknown, RepComplete("x", "final", 1), "p1") == NoChange
  ensures !BindsExact(BindingFactsEx(
    true, true, true, PendingFound, TaskEstablished("task-B"), TaskEstablished("task-A"),
    EpochObserved(1), EpochObserved(1), true, true, true, false))
{
}

// The general no-op: ANY ineligible task scope (missing or conflicting)
// mutates NOTHING — no record update, no eligible predecessor scratch, no
// second E2 row and no unrelated scope.
lemma Lemma_C1S2b_IneligibleScopeNeverAdvances(
  f: BindingFactsEx,
  h: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact,
  pid: string
)
  requires !TaskEligible(f)
  ensures StepExact(f, h, identity, scope, cur, pid) == NoChange
{
  assert ComposedScopeConflicts(f);
  assert !BindsNewSubmission(ComposeBinding(f));
}

// The incumbent session/preparation/attempt guards are CONSERVED: the task
// conjunction only NARROWS the eligible set, it never widens it.
lemma Lemma_C1S2b_IncumbentGuardsConserved(f: BindingFactsEx)
  ensures BindsExact(f) ==> f.sessionEstablished
  ensures BindsExact(f) ==> f.preparationEstablished
  ensures BindsExact(f) ==> f.attemptEstablished
  ensures BindsExact(f) ==> f.pending == PendingFound
  ensures BindsExact(f) ==> !f.duplicateAttempt
  ensures BindsExact(f) ==> !f.attemptCapacityFull
  ensures BindsExact(f) ==> !f.alreadySubmitted
{
  assert BindsExact(f) ==> BindsNewSubmission(ComposeBinding(f));
}

// ---------------------------------------------------------------------------
// C1-S2c — exact-scope positive binding NON-VACUITY, duplicate idempotence and
// distinct-retry conservation (one E2 row).
// ---------------------------------------------------------------------------

function EligibleFacts(): BindingFactsEx {
  BindingFactsEx(
    true, true, true, PendingFound, TaskEstablished("task-A"), TaskEstablished("task-A"),
    EpochObserved(1), EpochAbsent, false, false, false, false)
}

lemma Lemma_C1S2c_ExactPositiveBindingNonvacuous()
  ensures TaskEligible(EligibleFacts())
  ensures BindsExact(EligibleFacts())
  ensures StepExact(EligibleFacts(), NoHistory, IdentityUnknown, ScopeUnknown,
    RepComplete("x", "final", 1), "p1") ==
    Bound(true, FirstObservation, RUnknown, SUnknown,
      HistoryObserved("p1", RepComplete("x", "final", 1)))
{
}

// A DUPLICATE observation of the SAME certified attempt never binds twice.
lemma Lemma_C1S2c_DuplicateAttemptIsIdempotent(f: BindingFactsEx)
  requires f.duplicateAttempt
  ensures !BindsExact(f)
{
  assert BindsExact(f) ==> BindsNewSubmission(ComposeBinding(f));
}

// A DISTINCT certified retry attempt of an ALREADY SUBMITTED preparation is
// conserved (it is an actual certified attempt) and adds NO second E2 row.
lemma Lemma_C1S2c_DistinctRetryConservesOneRow(f: BindingFactsEx)
  requires f.alreadySubmitted
  ensures !BindsExact(f)
  ensures StepExact(f, HistoryObserved("p0", RepComplete("x", "final", 1)),
    IdentityDistinct, ScopeUnknown, RepComplete("x", "final", 1), "p1") == NoChange
{
  assert !BindsNewSubmission(ComposeBinding(f));
}

// The bounded attempt capacity is conserved: a full population admits no
// further attempt into the lineage record.
lemma Lemma_C1S2c_AttemptCapacityConserved(f: BindingFactsEx)
  requires f.attemptCapacityFull
  ensures !BindsExact(f)
{
  assert BindsExact(f) ==> BindsNewSubmission(ComposeBinding(f));
}

// ---------------------------------------------------------------------------
// C1-S2d — EPOCH: a missing preparation-side epoch never asserts agreement.
// ---------------------------------------------------------------------------

function EpochComparable(sub: EpochFact, pend: EpochFact): bool {
  match sub
  case EpochAbsent => false
  case EpochObserved(_) =>
    (match pend
     case EpochAbsent => false
     case EpochObserved(_) => true)
}

function EpochEstablishedEqual(sub: EpochFact, pend: EpochFact): bool {
  match sub
  case EpochAbsent => false
  case EpochObserved(x) =>
    (match pend
     case EpochAbsent => false
     case EpochObserved(y) => x == y)
}

// NO claim of epoch comparability or continuity from an ABSENT fact.
lemma Lemma_C1S2d_AbsentEpochNeverAssertsAgreement(sub: EpochFact, pend: EpochFact)
  requires !EpochComparable(sub, pend)
  ensures !EpochEstablishedEqual(sub, pend)
{
  match sub
  case EpochAbsent => {}
  case EpochObserved(_) => match pend
    case EpochAbsent => {}
    case EpochObserved(_) => {}
}

// Every binding fact set with an absent epoch on EITHER side is NOT epoch
// comparable: the model never manufactures epoch continuity.
lemma Lemma_C1S2d_NoEpochContinuityFromMissingFacts(f: BindingFactsEx)
  requires f.pendingEpoch.EpochAbsent? || f.submissionEpoch.EpochAbsent?
  ensures !EpochComparable(f.submissionEpoch, f.pendingEpoch)
  ensures !EpochEstablishedEqual(f.submissionEpoch, f.pendingEpoch)
{
  match f.submissionEpoch
  case EpochAbsent => {}
  case EpochObserved(_) => match f.pendingEpoch
    case EpochAbsent => {}
    case EpochObserved(_) => {}
}

// A SUPPORTED known epoch mismatch is disclosed as a mismatch (not agreement).
lemma Lemma_C1S2d_KnownEpochMismatchIsNotAgreement()
  ensures EpochComparable(EpochObserved(1), EpochObserved(2))
  ensures !EpochEstablishedEqual(EpochObserved(1), EpochObserved(2))
  ensures !EpochEstablishedEqual(EpochObserved(0), EpochObserved(1))
{
}

// The task-scope decision itself does NOT depend on any epoch fact: the
// production binder has no preparation-side epoch, so no epoch is invented to
// widen or narrow the join.
lemma Lemma_C1S2d_TaskScopeDecisionIndependentOfEpoch(f: BindingFactsEx)
  ensures TaskEligible(f) ==
    TaskEligible(BindingFactsEx(
      f.sessionEstablished, f.preparationEstablished, f.attemptEstablished, f.pending,
      f.submissionTask, f.pendingTask, EpochAbsent, EpochAbsent,
      f.duplicateAttempt, f.attemptCapacityFull, f.alreadySubmitted, f.factConflict))
  ensures BindsExact(f) ==
    BindsExact(BindingFactsEx(
      f.sessionEstablished, f.preparationEstablished, f.attemptEstablished, f.pending,
      f.submissionTask, f.pendingTask, EpochAbsent, EpochAbsent,
      f.duplicateAttempt, f.attemptCapacityFull, f.alreadySubmitted, f.factConflict))
{
}

// ---------------------------------------------------------------------------
// CONSERVATION of the incumbent C7 domains within the composed model.
// ---------------------------------------------------------------------------

lemma Lemma_C1_Conserve_S1_SubmissionEligibility()
  ensures CertifiesSubmission(AdapterInvoked(true))
  ensures !CertifiesSubmission(PreparationObserved)
  ensures !CertifiesSubmission(AdmissionDenied)
  ensures !CertifiesSubmission(CompletionReported)
{
}

lemma Lemma_C1_Conserve_S3_FinalRepresentationPolicy(
  f: BindingFactsEx,
  h: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact,
  pid: string
)
  requires TaskEligible(f) && !f.factConflict
  ensures match StepExact(f, h, identity, scope, cur, pid)
    case NoChange => true
    case Bound(_, _, _, surface, _) => surface != SAppend && surface != SReplaced
  ensures BindsExact(f) == BindsNewSubmission(BindingFacts(
    f.sessionEstablished, f.preparationEstablished, f.attemptEstablished, f.pending,
    false, f.duplicateAttempt, f.attemptCapacityFull, f.alreadySubmitted))
{
  assert ComposedScopeConflicts(f) == false;
  var b := ComposeBinding(f);
  var step := StepSubmission(b, h, identity, scope, cur, pid);
  if BindsNewSubmission(b) {
    assert step.Bound?;
    assert step.surface == SurfaceOfFinalRelation(
      CompareFinalRepresentation(PreviousRepresentationOf(h), cur));
    assert SurfaceOfFinalRelation(
      CompareFinalRepresentation(PreviousRepresentationOf(h), cur)) != SAppend;
    assert SurfaceOfFinalRelation(
      CompareFinalRepresentation(PreviousRepresentationOf(h), cur)) != SReplaced;
  } else {
    assert step == NoChange;
  }
}

lemma Lemma_C1_Conserve_S4_AdmissionIndependentOfObserver(used: nat, ceiling: nat)
  ensures AdmitPhysical(used, ceiling) == (used < ceiling)
{
}

/// Both branches are inhabited for the SAME session/preparation/attempt facts:
/// the task fact alone decides the branch.
lemma Lemma_C1_Nonvacuity_TaskFactDecidesBranch()
  ensures BindsExact(EligibleFacts())
  ensures !BindsExact(BindingFactsEx(
    true, true, true, PendingFound, TaskEstablished("task-B"), TaskEstablished("task-A"),
    EpochObserved(1), EpochAbsent, false, false, false, false))
  ensures !BindsExact(BindingFactsEx(
    true, true, true, PendingFound, TaskAbsent, TaskEstablished("task-A"),
    EpochObserved(1), EpochAbsent, false, false, false, false))
{
}
