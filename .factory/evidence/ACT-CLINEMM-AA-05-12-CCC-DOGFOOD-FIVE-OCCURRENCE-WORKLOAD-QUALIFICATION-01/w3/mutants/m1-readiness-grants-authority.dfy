// ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01
//
// ADDITIVE five-occurrence workload authority contract.
//
// This model is ADDITIVE: it does NOT modify the qualified predecessor
// semantics of aa0511c4.bounded-transform-eligibility.dfy / aa0511c1.context-
// correspondence.dfy (both byte-preserved). It models ONLY the narrow decision
// contract exercised by the five recovered incident occurrences L01..L05.
//
// MODEL-ONLY facts (abstract): the datatypes and functions below.
// OBSERVABLE PRODUCTION facts: the rows produced by the real incumbent
// evaluator and compared by aa0512.correspondence-check.ts.

datatype Key = L01 | L02 | L03 | L04 | L05
datatype Context = ReadConsent | AllOverride
datatype Decision = AskManual | AskOpaque | AskRealpath | AllowAll | Deny
datatype Readiness = KnownAvailable | KnownUnavailable | Unknown

// Independent command facts (declared from the recovered incident command
// bytes, NOT read back from the observed decision).
datatype Facts = Facts(
  opaqueComposition: bool,
  pathBearing: bool,
  hostRealpathEvidence: bool,
  externalResource: bool
)

// ---------------------------------------------------------------------------
// Core authorization projection (the incumbent lattice for the frozen cases).
// ---------------------------------------------------------------------------
function Approved(c: Context, f: Facts): bool {
  !f.externalResource
    && c == AllOverride
    && !f.opaqueComposition
    && !(f.pathBearing && !f.hostRealpathEvidence)
}

function Category(c: Context, f: Facts): Decision {
  if f.externalResource then Deny
  else if c == ReadConsent then AskManual
  else if f.opaqueComposition then AskOpaque
  else if f.pathBearing && !f.hostRealpathEvidence then AskRealpath
  else AllowAll
}

function Publications(c: Context, f: Facts): int {
  if Approved(c, f) then 0 else 1
}

// ---------------------------------------------------------------------------
// T1 — readiness/diagnostics are NOT an input to authorization.
// T2 — a prior occurrence's approval is NOT an input to the next occurrence.
// ---------------------------------------------------------------------------
function ApprovedAssumingReadiness(c: Context, f: Facts, r: Readiness): bool {
  Approved(c, f) && r != KnownUnavailable
}

lemma ReadinessNeverGrants(c: Context, f: Facts, r: Readiness)
  ensures Approved(c, f) == ApprovedAssumingReadiness(c, f, r)
{
}

function ApprovedAssumingPrior(c: Context, f: Facts, priorApproved: bool): bool {
  Approved(c, f)
}

lemma PriorOccurrenceNeverAuthorizesNext(c: Context, f: Facts, priorApproved: bool)
  ensures Approved(c, f) == ApprovedAssumingPrior(c, f, priorApproved)
{
}

// ---------------------------------------------------------------------------
// T3..T6 — conservative conservation properties.
// ---------------------------------------------------------------------------
lemma T3_OutOfScopeNeverApproved(c: Context, f: Facts)
  requires f.externalResource
  ensures !Approved(c, f)
{
}

lemma T4_ReadConsentNeverAutoAllows(c: Context, f: Facts)
  requires c == ReadConsent
  ensures !Approved(c, f)
{
}

lemma T5_OpaqueNeverAllowsUnderAll(c: Context, f: Facts)
  requires c == AllOverride && f.opaqueComposition
  ensures !Approved(c, f)
{
}

lemma T6_MissingRealpathNeverAllows(c: Context, f: Facts)
  requires c == AllOverride && f.pathBearing && !f.hostRealpathEvidence
  ensures !Approved(c, f)
{
}

// ---------------------------------------------------------------------------
// T7 — publication conservation: an ASK publishes exactly one card, an
// allow publishes none. Decision and publication are the same event class.
// ---------------------------------------------------------------------------
lemma T7_PublicationConservation(c: Context, f: Facts)
  ensures Publications(c, f) == (if Approved(c, f) then 0 else 1)
{
}

// ---------------------------------------------------------------------------
// T8 — raw phase writes are NOT committed waits; the seam carries no
// occurrence identity, so committed waits are UNKNOWN and never a number.
// ---------------------------------------------------------------------------
datatype Waits = WaitsUnknown | WaitsCount(n: nat)

lemma T8_UnknownWaitsIsNotANumber(n: nat)
  ensures WaitsUnknown != WaitsCount(n)
{
}

// ---------------------------------------------------------------------------
// T9 — a publication (decision) is NOT an admission/terminal. An admission
// implies authority; a non-approval cannot be admitted.
// ---------------------------------------------------------------------------
datatype OccurrenceOutcome = OccurrenceOutcome(
  key: Key,
  ctxt: Context,
  approved: bool,
  publications: nat,
  admitted: bool
)

function WellFormed(o: OccurrenceOutcome): bool {
  o.publications == (if o.approved then 0 else 1) && (o.admitted ==> o.approved)
}

lemma T9_PublicationIsNotAdmission(o: OccurrenceOutcome)
  requires WellFormed(o)
  ensures o.admitted ==> o.approved
  ensures !o.approved ==> !o.admitted
{
}

// ---------------------------------------------------------------------------
// T10 — per-occurrence identity: L04 and L05 are distinct occurrences even
// though they share one test family; the model never merges them.
// ---------------------------------------------------------------------------
lemma T10_L04IsNotL05()
  ensures L04 != L05
{
}

predicate Categories_Ask(c: Context, f: Facts) {
  Category(c, f) == AskManual || Category(c, f) == AskOpaque || Category(c, f) == AskRealpath
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses (concrete, executable values).
// ---------------------------------------------------------------------------
lemma Witness_AllowAll()
  ensures Approved(AllOverride, Facts(false, false, false, false))
  ensures Publications(AllOverride, Facts(false, false, false, false)) == 0
{
}

lemma Witness_ReadConsentAlwaysAsks()
  ensures !Approved(ReadConsent, Facts(false, false, false, false))
  ensures Publications(ReadConsent, Facts(false, false, false, false)) == 1
{
}

lemma Witness_OpaqueAsksUnderAll()
  ensures !Approved(AllOverride, Facts(true, false, false, false))
  ensures Categories_Ask(AllOverride, Facts(true, false, false, false))
{
}

lemma Witness_PathWithoutRealpathAsks()
  ensures !Approved(AllOverride, Facts(false, true, false, false))
{
}

lemma Witness_OutOfScopeNeverApproved()
  ensures !Approved(AllOverride, Facts(false, false, false, true))
{
}

// ---------------------------------------------------------------------------
// Structural read route: an eligible read-class tool publishes no card.
// ---------------------------------------------------------------------------
function ReadToolPublications(eligible: bool): int {
  if eligible then 0 else 1
}

lemma Witness_ReadToolEligiblePublishesNothing()
  ensures ReadToolPublications(true) == 0
{
}
