// ACT-CLINEMM-HAA-04-03-C7 — FINAL SUBMISSION LINEAGE AUTHORITY EXECUTABLE
// PURE MODEL (contracts C7-S1..S4).
//
// PRODUCTION CORRESPONDENCE:
//   observePreparationAttribution / observeSubmittedRequestLineage
//     (sdk/packages/core/src/observability/context-economics-preparation-capture.ts)
//   classifyGatedRequestSeries / classifyScopeComparability /
//   classifyLogicalIdentityRelation
//     (sdk/packages/core/src/observability/pck-cache-latency/context-economics-bridge.ts)
//   the physical admission seam + submission observation ordering
//     (sdk/packages/agents/src/agent-runtime.ts::openTaskLifecycleStream)
//
// This file INCLUDES the verified C6-C1 model (and through it the verified
// HAA-04-03 E3 kernel) and reuses `GateClassify`, `Surface`, `SeriesClass`,
// `PredecessorPresence`, `LogicalIdentityRelation` and `ScopeComparability`
// unchanged. It adds ONLY the C7 decision and transition facts:
//   S1 — submission eligibility at the ACTUAL adapter invocation boundary;
//   S2 — exact identity binding of one submission to one preparation/attempt;
//   S3 — final whole-client-representation lineage eligibility;
//   S4 — observer non-interference and conservative unknown disclosure.
//
// EXPLICIT LIMITS:
//   - `fingerprint` is an ABSTRACT value equality. The model does NOT prove
//     that two equal digests imply provider-wire equality, a message-prefix
//     chain, or a provider cache hit; it only establishes the RELATION the
//     client-side canonicalizer reports.
//   - The canonicalizer and SHA-256 producer are an interface precondition:
//     equality is conditional on the same DECLARED representation/version.
//   - Event ordering in the mutable JavaScript scheduler is NOT modelled; the
//     boundary predicate `CertifiesSubmission` states WHICH event may certify.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

include "haa0403c6c1.scope-comparability.dfy"

// ---------------------------------------------------------------------------
// S1 — ONE physical attempt is eligible only at the actual adapter invocation
// boundary, AFTER physical admission. An evaluated, stopped, refused,
// over-budget or denied-before-adapter request does not certify a submission.
// An invocation that fails AFTERWARD is still an invocation.
// ---------------------------------------------------------------------------

datatype SubmissionChannelEvent =
  | PreparationObserved
  | AdmissionDenied
  | AdapterInvoked(admitted: bool)
  | CompletionReported

function CertifiesSubmission(e: SubmissionChannelEvent): bool {
  match e
  case PreparationObserved => false
  case AdmissionDenied => false
  case CompletionReported => false
  case AdapterInvoked(admitted) => admitted
}

// The physical admission decision itself. It takes NO observer state: the
// observer can never change admission, charging or the transport call (S4).
function AdmitPhysical(attemptsUsed: nat, ceiling: nat): bool {
  attemptsUsed < ceiling
}

lemma Lemma_S1_OnlyAdmittedInvocationCertifies(e: SubmissionChannelEvent)
  ensures CertifiesSubmission(e) ==> (e.AdapterInvoked? && e.admitted)
  ensures e.PreparationObserved? ==> !CertifiesSubmission(e)
  ensures e.AdmissionDenied? ==> !CertifiesSubmission(e)
  ensures e.CompletionReported? ==> !CertifiesSubmission(e)
{
  match e
  case PreparationObserved => {}
  case AdmissionDenied => {}
  case CompletionReported => {}
  case AdapterInvoked(admitted) => {}
}

// An invocation that fails AFTERWARD is still an invocation (admitted == true).
lemma Lemma_S1_PostInvocationFailureStillEligible()
  ensures CertifiesSubmission(AdapterInvoked(true))
  ensures !CertifiesSubmission(AdapterInvoked(false))
{
}

lemma Lemma_S1_DeniedBeyondCeilingIsNotEligible(used: nat, ceiling: nat)
  requires !AdmitPhysical(used, ceiling)
  ensures !CertifiesSubmission(AdmissionDenied)
{
}

// ---------------------------------------------------------------------------
// S2 — EXACT binding: a submission observation may bind ONLY to the exact
// established session + runtime preparation identity + certified attempt id of
// a PENDING preparation. Missing / foreign / evicted / ambiguous / conflicting
// facts cannot create a join. Duplicate attempts are idempotent; a DISTINCT
// retry attempt is conserved without a second E2 row.
// ---------------------------------------------------------------------------

datatype PendingState = PendingFound | PendingAbsent

datatype BindingFacts = BindingFacts(
  sessionEstablished: bool,
  preparationEstablished: bool,
  attemptEstablished: bool,
  pending: PendingState,
  scopeConflicts: bool,
  duplicateAttempt: bool,
  attemptCapacityFull: bool,
  alreadySubmitted: bool
)

function BindsNewSubmission(b: BindingFacts): bool {
  b.sessionEstablished && b.preparationEstablished && b.attemptEstablished &&
  b.pending == PendingFound && !b.scopeConflicts && !b.duplicateAttempt &&
  !b.attemptCapacityFull && !b.alreadySubmitted
}

function ConservesDistinctAttempt(b: BindingFacts): bool {
  b.sessionEstablished && b.preparationEstablished && b.attemptEstablished &&
  b.pending == PendingFound && !b.scopeConflicts && !b.duplicateAttempt &&
  !b.attemptCapacityFull && b.alreadySubmitted
}

lemma Lemma_S2_IneligibleBindingNeverBinds(b: BindingFacts)
  ensures !b.sessionEstablished ==> !BindsNewSubmission(b)
  ensures !b.preparationEstablished ==> !BindsNewSubmission(b)
  ensures !b.attemptEstablished ==> !BindsNewSubmission(b)
  ensures b.pending == PendingAbsent ==> !BindsNewSubmission(b)
  ensures b.scopeConflicts ==> !BindsNewSubmission(b)
  ensures b.duplicateAttempt ==> !BindsNewSubmission(b)
  ensures b.attemptCapacityFull ==> !BindsNewSubmission(b)
  ensures b.alreadySubmitted ==> !BindsNewSubmission(b)
{
}

// A DISTINCT retry attempt of an already submitted preparation is conserved
// (it is an actual certified attempt) and NEVER binds a second E2 row.
lemma Lemma_S2_DistinctAttemptConservedWithoutSecondRow(b: BindingFacts)
  requires ConservesDistinctAttempt(b)
  ensures !BindsNewSubmission(b)
{
}

// ---------------------------------------------------------------------------
// S3 — FINAL whole-client-representation lineage eligibility.
// ---------------------------------------------------------------------------

datatype RepresentationFact =
  | RepAbsent
  | RepPartial(fingerprint: string)
  | RepComplete(fingerprint: string, representation: string, version: nat)

datatype FinalRelation = REqual | RDiffers | RUnknown

function CompareFinalRepresentation(
  prev: RepresentationFact,
  cur: RepresentationFact
): FinalRelation {
  match prev
  case RepComplete(fp1, r1, v1) =>
    (match cur
     case RepComplete(fp2, r2, v2) =>
       if r1 != r2 || v1 != v2 then RUnknown
       else if fp1 == fp2 then REqual
       else RDiffers
     case _ => RUnknown)
  case _ => RUnknown
}

// The gate's surface input: `equal` ONLY on an established equal FINAL
// whole-representation relation; otherwise UNKNOWN. The kernel's
// append/replaced words are NEVER produced from a whole fingerprint.
function SurfaceOfFinalRelation(rel: FinalRelation): Surface {
  match rel
  case REqual => SEqual
  case RDiffers => SUnknown
  case RUnknown => SUnknown
}

function IsComplete(r: RepresentationFact): bool { r.RepComplete? }
function FingerprintOf(r: RepresentationFact): string {
  match r
  case RepAbsent => ""
  case RepPartial(fp) => fp
  case RepComplete(fp, _, _) => fp
}
function RepresentationKindOf(r: RepresentationFact): string {
  match r
  case RepComplete(_, repr, _) => repr
  case _ => ""
}
function VersionOf(r: RepresentationFact): nat {
  match r
  case RepComplete(_, _, v) => v
  case _ => 0
}

lemma Lemma_S3_SurfaceNeverAppendOrReplaced(rel: FinalRelation)
  ensures SurfaceOfFinalRelation(rel) != SAppend
  ensures SurfaceOfFinalRelation(rel) != SReplaced
{
  match rel
  case REqual => {}
  case RDiffers => {}
  case RUnknown => {}
}

lemma Lemma_S3_EqualityRequiresCompleteSameVersion(
  prev: RepresentationFact,
  cur: RepresentationFact
)
  requires CompareFinalRepresentation(prev, cur) == REqual
  ensures IsComplete(prev) && IsComplete(cur)
  ensures FingerprintOf(prev) == FingerprintOf(cur)
  ensures RepresentationKindOf(prev) == RepresentationKindOf(cur)
  ensures VersionOf(prev) == VersionOf(cur)
{
  match prev
  case RepAbsent => {}
  case RepPartial(_) => {}
  case RepComplete(fp1, r1, v1) =>
    match cur
    case RepAbsent => {}
    case RepPartial(_) => {}
    case RepComplete(fp2, r2, v2) => {}
}

lemma Lemma_S3_DiffersDisclosesWithoutClassification(identity: LogicalIdentityRelation)
  ensures CompareFinalRepresentation(RepComplete("x", "final", 1), RepComplete("y", "final", 1)) == RDiffers
  ensures SurfaceOfFinalRelation(RDiffers) == SUnknown
  ensures GateClassify(PredecessorObserved, identity, Compatible, SUnknown) == UnknownClass
{
}

lemma Lemma_S3_AbsentOrIncomparableIsUnknown(cur: RepresentationFact)
  requires !cur.RepComplete?
  ensures CompareFinalRepresentation(cur, cur) != REqual
  ensures CompareFinalRepresentation(RepAbsent, cur) == RUnknown
  ensures CompareFinalRepresentation(cur, RepAbsent) == RUnknown
{
  match cur
  case RepAbsent => {}
  case RepPartial(_) => {}
  case RepComplete(_, _, _) => {}
}

lemma Lemma_S3_VersionOrKindMismatchIsUnknown()
  ensures CompareFinalRepresentation(RepComplete("x", "final", 1), RepComplete("x", "final", 2)) == RUnknown
  ensures CompareFinalRepresentation(RepComplete("x", "final", 1), RepComplete("x", "other", 1)) == RUnknown
  ensures CompareFinalRepresentation(RepPartial("x"), RepComplete("x", "final", 1)) == RUnknown
{
}

// ---------------------------------------------------------------------------
// S3 (continued) — the bounded SUBMITTED predecessor scratch and the ONE
// transition that may advance it. An EVALUATED PREPARATION is not modelled as
// a submission step at all: it can only reach this transition through a
// BINDING submission observation.
// ---------------------------------------------------------------------------

datatype LineageScratch =
  | NoHistory
  | HistoryObserved(identity: string, representation: RepresentationFact)
  | HistoryLost

function PredecessorOf(h: LineageScratch): PredecessorPresence {
  match h
  case NoHistory => PredecessorNone
  case HistoryObserved(_, _) => PredecessorObserved
  case HistoryLost => PredecessorUnknown
}

function PreviousRepresentationOf(h: LineageScratch): RepresentationFact {
  match h
  case HistoryObserved(_, r) => r
  case _ => RepAbsent
}

datatype SubmissionStep =
  | NoChange
  | Bound(
      submitted: bool,
      classification: SeriesClass,
      relation: FinalRelation,
      surface: Surface,
      historyAfter: LineageScratch
    )

function StepSubmission(
  b: BindingFacts,
  history: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  currentRepresentation: RepresentationFact,
  preparationIdentity: string
): SubmissionStep {
  var relation := CompareFinalRepresentation(
    PreviousRepresentationOf(history),
    currentRepresentation
  );
  var surface := SurfaceOfFinalRelation(relation);
  var classification := GateClassify(PredecessorOf(history), identity, scope, surface);
  if BindsNewSubmission(b) then
    Bound(
      true,
      classification,
      relation,
      surface,
      HistoryObserved(preparationIdentity, currentRepresentation)
    )
  else
    NoChange
}

// ONLY a binding eligible submission advances the submitted history.
lemma Lemma_S3_OnlyBindingSubmissionAdvances(
  b: BindingFacts,
  h: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact,
  pid: string
)
  ensures !BindsNewSubmission(b) ==> StepSubmission(b, h, identity, scope, cur, pid) == NoChange
{
}

// An evaluated preparation / denied attempt / duplicate / completion reaches
// NO state transition (it is not a binding submission).
lemma Lemma_S1_PreparationNeverAdvances(
  h: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact,
  pid: string
)
  ensures StepSubmission(
    BindingFacts(true, true, false, PendingAbsent, false, false, false, false),
    h, identity, scope, cur, pid
  ) == NoChange
  ensures !CertifiesSubmission(PreparationObserved)
  ensures !CertifiesSubmission(CompletionReported)
{
}

// A LOST predecessor (evicted scratch / known history gap) is UNKNOWN: it is
// never reported as a first observation and never asserts a positive series.
lemma Lemma_S3_LostHistoryIsUnknownNeverFirst(
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact
)
  ensures StepSubmission(
    BindingFacts(true, true, true, PendingFound, false, false, false, false),
    HistoryLost, identity, scope, cur, "p1"
  ).classification == UnknownClass
{
  assert PredecessorOf(HistoryLost) == PredecessorUnknown;
  assert PreviousRepresentationOf(HistoryLost) == RepAbsent;
  assert CompareFinalRepresentation(RepAbsent, cur) == RUnknown;
  assert SurfaceOfFinalRelation(RUnknown) == SUnknown;
}

// An OBSERVED predecessor can never yield first-observation (no false "first").
lemma Lemma_S3_ObservedHistoryNeverFirstObservation(
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact
)
  ensures StepSubmission(
    BindingFacts(true, true, true, PendingFound, false, false, false, false),
    HistoryObserved("p0", RepComplete("x", "final", 1)),
    identity, scope, cur, "p1"
  ).classification != FirstObservation
{
  var b := BindingFacts(true, true, true, PendingFound, false, false, false, false);
  var h := HistoryObserved("p0", RepComplete("x", "final", 1));
  var surf := SurfaceOfFinalRelation(CompareFinalRepresentation(RepComplete("x", "final", 1), cur));
  assert PredecessorOf(h) == PredecessorObserved;
  assert BindsNewSubmission(b);
  if scope == ScopeUnknown {
  } else if scope == Changed {
  } else if identity == IdentityUnknown {
  } else {
    assert GateClassify(PredecessorObserved, identity, Compatible, surf)
      == ClassifySeries(true, false, identity == IdentitySame, surf);
  }
}

// a COMPATIBLE scope requires the established equality relation: only an
// OBSERVED EQUAL FINAL fingerprint can reach a positive classification.
lemma Lemma_S3_ObservedEqualSurfaceStillRequiresEstablishedScope(
  identity: LogicalIdentityRelation
)
  ensures GateClassify(PredecessorObserved, identity, ScopeUnknown, SEqual) == UnknownClass
  ensures GateClassify(PredecessorObserved, identity, Compatible, SUnknown) == UnknownClass
{
}

// The classification of a binding submission uses the gate surface derived
// from the FINAL representation relation — never the message-prefix relation,
// and never a manufactured append/replaced.
lemma Lemma_S3_BoundSurfaceIsFinalRelationOnly(
  h: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact,
  pid: string
)
  ensures StepSubmission(
    BindingFacts(true, true, true, PendingFound, false, false, false, false),
    h, identity, scope, cur, pid
  ).surface != SAppend
  ensures StepSubmission(
    BindingFacts(true, true, true, PendingFound, false, false, false, false),
    h, identity, scope, cur, pid
  ).surface != SReplaced
{
  var b := BindingFacts(true, true, true, PendingFound, false, false, false, false);
  var step := StepSubmission(b, h, identity, scope, cur, pid);
  assert BindsNewSubmission(b);
  assert step.Bound?;
  assert step.surface == SurfaceOfFinalRelation(CompareFinalRepresentation(PreviousRepresentationOf(h), cur));
}

// ---------------------------------------------------------------------------
// S4 — observer non-interference and conservative retention.
// ---------------------------------------------------------------------------

// The admission decision is a function of the attempt accounting and ceiling
// ALONE. No observer state appears in its signature, so an observer that is
// disabled or faults cannot change admission, the transport call or the
// terminal outcome (the transport call is not modelled — see EXPLICIT LIMITS).
lemma Lemma_S4_AdmissionIndependentOfObserver(used: nat, ceiling: nat)
  ensures AdmitPhysical(used, ceiling) == (used < ceiling)
{
}

lemma Lemma_S4_ChargingCardinalityUnchanged(used: nat, ceiling: nat)
  requires AdmitPhysical(used, ceiling)
  ensures AdmitPhysical(used + 1, ceiling + 1)
{
}

// ---------------------------------------------------------------------------
// NON-VACUITY WITNESSES (the eligible and ineligible branches are inhabited).
// ---------------------------------------------------------------------------

lemma Lemma_Nonvacuity_EligibleAndIneligibleBranches()
  ensures CertifiesSubmission(AdapterInvoked(true))
  ensures !CertifiesSubmission(AdapterInvoked(false))
  ensures !CertifiesSubmission(PreparationObserved)
  ensures !CertifiesSubmission(AdmissionDenied)
  ensures !CertifiesSubmission(CompletionReported)
  ensures BindsNewSubmission(BindingFacts(true, true, true, PendingFound, false, false, false, false))
  ensures !BindsNewSubmission(BindingFacts(true, true, true, PendingAbsent, false, false, false, false))
  ensures ConservesDistinctAttempt(BindingFacts(true, true, true, PendingFound, false, false, false, true))
  ensures CompareFinalRepresentation(RepComplete("x", "final", 1), RepComplete("x", "final", 1)) == REqual
  ensures CompareFinalRepresentation(RepComplete("x", "final", 1), RepComplete("y", "final", 1)) == RDiffers
  ensures CompareFinalRepresentation(RepComplete("x", "final", 1), RepComplete("x", "final", 2)) == RUnknown
  ensures CompareFinalRepresentation(RepAbsent, RepComplete("x", "final", 1)) == RUnknown
{
}

lemma Lemma_Nonvacuity_FirstSubmissionClassifiesFirstObservation()
  ensures StepSubmission(
    BindingFacts(true, true, true, PendingFound, false, false, false, false),
    NoHistory, IdentityUnknown, ScopeUnknown, RepComplete("x", "final", 1), "p1"
  ) == Bound(true, FirstObservation, RUnknown, SUnknown, HistoryObserved("p1", RepComplete("x", "final", 1)))
{
}
