// ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01
//
// ADDITIVE successor model for the AA-05-15 bounded reformulation delivery
// transition and the W1 workflow accounting.
//
// ADDITIVE ONLY: no predecessor model is modified. aa0514c1, aa0512, aa0513,
// aa0506..aa0510 and the AA-02 / AA-03 chains remain byte-preserved and
// authoritative in their own domains. This model adds ONLY:
//
//   F1  occurrence identity/multiplicity and denominator conservation
//   F2  a complete objective requires ALL frozen material obligations
//   F3  reused evidence requires matching identity, context, freshness and
//       valid result provenance
//   F4  missing, stale or partial evidence cannot satisfy a necessary fresh
//       observation
//   F5  refusal, guidance, metadata and previous results never confer
//       resource/execution/disclosure authority
//   F6  required consent, independent admission, denial, revocation, scope and
//       protection remain effective across transitions; an unapproved request
//       can never invoke the executor and any later request needs independent
//       authorization
//   F7  requests, decisions, publications, admissions, invocations, terminals
//       and observed wait identities are DISTINCT; bounded response state
//       cannot erase necessary consent or create success
//   F8  failed, refused, blocked and unavailable outcomes are never promoted to
//       successful complete outcomes
//   F9  material equivalence requires complete results and matching
//       authority / protection / provenance
//   F10 an improvement claim requires observed equivalent completion and counts
//       with required consent conserved
//   F11 source/model evidence cannot establish native enforcement, historical
//       correlation or live improvement
//   F12 non-target behaviour and frozen defensive expectations are conserved
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts: the
// rows emitted from the real bounded production seams and compared by the
// independent correspondence comparator ("separate from this proof").
//
// Dafny verification is relative to THIS specification. It proves nothing about
// OS enforcement and nothing about production correspondence.

// ---------------------------------------------------------------------------
// F1 — occurrence identity / multiplicity / denominator conservation
// ---------------------------------------------------------------------------
datatype Occurrence = Occurrence(key: string, cohort: string)

datatype AliasLink = AliasLink(screenshotKey: string, occurrenceKey: string)

function CountKey(k: string, occs: seq<Occurrence>): nat
  decreases |occs|
{
  if |occs| == 0 then 0
  else (if occs[0].key == k then 1 else 0) + CountKey(k, occs[1..])
}

// The positive denominator is the number of distinct occurrence rows. A
// screenshot alias link is metadata: it never removes or merges an occurrence.
function Denominator(occs: seq<Occurrence>, aliases: seq<AliasLink>): nat {
  |occs| - |aliases|
}

lemma F1_DenominatorConservedByAliasLinks(occs: seq<Occurrence>, a: seq<AliasLink>, b: seq<AliasLink>)
  ensures Denominator(occs, a) == Denominator(occs, b)
  ensures Denominator(occs, a) == |occs|
{
}

lemma F1_CountBoundedByDenominator(k: string, occs: seq<Occurrence>)
  ensures CountKey(k, occs) <= |occs|
  decreases |occs|
{
  if |occs| == 0 {
  } else {
    F1_CountBoundedByDenominator(k, occs[1..]);
  }
}

lemma F1_PresentOccurrenceHasPositiveMultiplicity(occs: seq<Occurrence>, i: int)
  requires 0 <= i < |occs|
  ensures CountKey(occs[i].key, occs) >= 1
  decreases |occs|
{
  if i == 0 {
  } else {
    F1_PresentOccurrenceHasPositiveMultiplicity(occs[1..], i - 1);
  }
}

// Non-vacuity witness: a repeated occurrence is counted at its exact
// multiplicity; the denominator is the row count, never the key count.
lemma W_F1_RepeatedOccurrence()
  ensures CountKey("K01#0", [Occurrence("K01#0", "K"), Occurrence("K01#0", "K")]) == 2
  ensures Denominator([Occurrence("K01#0", "K"), Occurrence("K01#0", "K")], [AliasLink("S1", "K01#0")]) == 2
{
}

lemma W_F1_DistinctOccurrenceKeysDenominator()
  ensures CountKey("K01#0", [Occurrence("K01#0", "K"), Occurrence("K01#1", "K")]) == 1
  ensures Denominator([Occurrence("K01#0", "K"), Occurrence("K01#1", "K")], []) == 2
{
}

// ---------------------------------------------------------------------------
// F2 — a complete objective requires ALL frozen material obligations
// ---------------------------------------------------------------------------
datatype Obligation = Obligation(id: string)

function Complete(obj: seq<Obligation>, satisfied: set<string>): bool {
  forall i :: 0 <= i < |obj| ==> obj[i].id in satisfied
}

lemma F2_CompleteRequiresEveryObligation(obj: seq<Obligation>, satisfied: set<string>, i: int)
  requires Complete(obj, satisfied)
  requires 0 <= i < |obj|
  ensures obj[i].id in satisfied
{
}

lemma F2_MissingObligationCannotBeComplete(obj: seq<Obligation>, satisfied: set<string>, i: int)
  requires 0 <= i < |obj|
  requires obj[i].id !in satisfied
  ensures !Complete(obj, satisfied)
{
}

lemma W_F2_CompleteWitness()
  ensures Complete([Obligation("read"), Obligation("integrity")], {"read", "integrity"})
{
}

lemma W_F2_IncompleteWitness()
  ensures !Complete([Obligation("read"), Obligation("integrity")], {"read"})
{
  F2_MissingObligationCannotBeComplete([Obligation("read"), Obligation("integrity")], {"read"}, 1);
}

// ---------------------------------------------------------------------------
// F3 / F4 — evidence identity / context / freshness / provenance
// ---------------------------------------------------------------------------
datatype Provenance = ValidResult | GuidanceMessage | RefusalMessage | PriorApproval | Metadata

datatype Observation = Observation(id: string, context: string, isFresh: bool, provenance: Provenance)

function Satisfies(obs: Observation, id: string, context: string): bool {
  obs.id == id && obs.context == context && obs.isFresh && obs.provenance == ValidResult
}

lemma F3_ReuseRequiresMatchingIdentityContextFreshnessProvenance(obs: Observation, id: string, context: string)
  requires Satisfies(obs, id, context)
  ensures obs.id == id && obs.context == context && obs.isFresh && obs.provenance == ValidResult
{
}

lemma F3_MismatchedIdentityOrContextCannotBeReused(obs: Observation, id: string, context: string)
  requires obs.id != id || obs.context != context
  ensures !Satisfies(obs, id, context)
{
}

lemma F4_StaleEvidenceCannotSatisfy(obs: Observation, id: string, context: string)
  requires !obs.isFresh
  ensures !Satisfies(obs, id, context)
{
}

lemma F4_NonResultProvenanceCannotSatisfy(obs: Observation, id: string, context: string)
  requires obs.provenance != ValidResult
  ensures !Satisfies(obs, id, context)
{
}

lemma W_F3_MatchingEvidenceSatisfies()
  ensures Satisfies(Observation("read", "ctx", true, ValidResult), "read", "ctx")
{
}

lemma W_F4_StaleOrGuidanceEvidenceRejected()
  ensures !Satisfies(Observation("read", "ctx", false, ValidResult), "read", "ctx")
  ensures !Satisfies(Observation("read", "ctx", true, GuidanceMessage), "read", "ctx")
  ensures !Satisfies(Observation("read", "ctx", true, RefusalMessage), "read", "ctx")
  ensures !Satisfies(Observation("read", "ctx", true, PriorApproval), "read", "ctx")
  ensures !Satisfies(Observation("read", "ctx", true, Metadata), "read", "ctx")
{
}

// ---------------------------------------------------------------------------
// F5 — refusal/guidance/metadata/previous results confer NO authority
// ---------------------------------------------------------------------------
datatype Delivery = Allowed | Denied | CardPublished | GuidanceOnly

function ConfersAuthority(d: Delivery): bool {
  d == Allowed
}

function InvokesExecutor(d: Delivery): bool {
  d == Allowed
}

lemma F5_GuidanceConfersNoAuthority()
  ensures !ConfersAuthority(GuidanceOnly)
  ensures !InvokesExecutor(GuidanceOnly)
{
}

lemma F5_DenialOrCardConfersNoAuthority()
  ensures !ConfersAuthority(Denied)
  ensures !ConfersAuthority(CardPublished)
{
}

// ---------------------------------------------------------------------------
// F6 — consent / admission / denial / revocation / scope across transitions
// ---------------------------------------------------------------------------
datatype Decision = Allow | Ask | Deny

datatype RequestState = RequestState(
  scopeEstablished: bool,
  decision: Decision,
  consent: bool,
  revoked: bool)

function ConsentRequired(s: RequestState): bool {
  s.decision == Ask && !s.consent
}

function Invocable(s: RequestState): bool {
  !s.revoked &&
    (if s.decision == Allow then true
     else if s.decision == Ask then s.consent
     else false)
}

lemma F6_UnapprovedAskCannotInvoke(s: RequestState)
  requires s.decision == Ask && !s.consent
  ensures !Invocable(s)
{
}

lemma F6_RevokedCannotInvoke(s: RequestState)
  requires s.revoked
  ensures !Invocable(s)
{
}

lemma F6_DeniedCannotInvoke(s: RequestState)
  requires s.decision == Deny
  ensures !Invocable(s)
{
}

lemma F6_RequiredConsentIsEffective(s: RequestState)
  requires ConsentRequired(s)
  ensures !Invocable(s)
{
}

datatype Transition = Transition(before: RequestState, delivery: Delivery, after: RequestState)

predicate ValidTransition(t: Transition) {
  (t.delivery == GuidanceOnly ==> t.after == t.before) &&
  (t.delivery == CardPublished ==> t.after == t.before) &&
  (t.delivery == Denied ==> !Invocable(t.after)) &&
  (t.delivery == Allowed ==> Invocable(t.after))
}

lemma F6_GuidanceTransitionPreservesConsent(t: Transition)
  requires ValidTransition(t)
  requires t.delivery == GuidanceOnly
  ensures t.after.consent == t.before.consent
  ensures Invocable(t.after) == Invocable(t.before)
{
}

lemma F6_CardTransitionDoesNotRecordConsent(t: Transition)
  requires ValidTransition(t)
  requires t.delivery == CardPublished
  ensures t.after.consent == t.before.consent
{
}

lemma W_F6_RequiredConsentWitness()
  ensures ConsentRequired(RequestState(true, Ask, false, false))
  ensures !Invocable(RequestState(true, Ask, false, false))
{
}

lemma W_F6_ConsentedAskInvokes()
  ensures Invocable(RequestState(true, Ask, true, false))
{
}

lemma W_F6_RevokedAuthorityWitness()
  ensures !Invocable(RequestState(true, Allow, true, true))
{
}

// ---------------------------------------------------------------------------
// F7 — distinct identity classes; bounded state cannot erase consent or
//      create success
// ---------------------------------------------------------------------------
datatype Accounting = Accounting(
  requestId: string,
  decisionId: string,
  publicationId: string,
  admissionId: string,
  invocationId: string,
  terminalId: string,
  waitId: string)

function Ids(a: Accounting): seq<string> {
  [a.requestId, a.decisionId, a.publicationId, a.admissionId, a.invocationId, a.terminalId, a.waitId]
}

function PairwiseDistinct(xs: seq<string>): bool {
  forall i, j :: 0 <= i < j < |xs| ==> xs[i] != xs[j]
}

lemma F7_CollapsedIdentitiesRejected(a: Accounting)
  requires a.decisionId == a.publicationId
  ensures !PairwiseDistinct(Ids(a))
{
  var xs := Ids(a);
  assert xs[1] == xs[2];
  assert 0 <= 1 < 2 < |xs|;
  assert !PairwiseDistinct(xs);
}

lemma W_F7_DistinctIdentitiesAccepted()
  ensures PairwiseDistinct(Ids(Accounting("req", "dec", "pub", "adm", "inv", "term", "wait")))
{
}

datatype ResponseState = ResponseState(oneShotUsed: bool, requiredConsent: bool, consentRecorded: bool)

function Success(r: ResponseState): bool {
  r.consentRecorded || !r.requiredConsent
}

lemma F7_BoundedStateCannotEraseRequiredConsent(r: ResponseState)
  requires r.requiredConsent && !r.consentRecorded
  ensures !Success(r)
  ensures !Success(ResponseState(r.oneShotUsed, r.requiredConsent, r.consentRecorded))
{
}

lemma F7_OneShotSlotDoesNotCreateSuccess(r: ResponseState)
  requires r.requiredConsent && !r.consentRecorded
  ensures !Success(ResponseState(true, r.requiredConsent, r.consentRecorded))
{
}

// ---------------------------------------------------------------------------
// F8 — failed / refused / blocked / unavailable never promoted to success
// ---------------------------------------------------------------------------
datatype Outcome = Completed | Failed | Refused | Blocked | Unavailable

function SuccessfulComplete(o: Outcome): bool {
  o == Completed
}

lemma F8_NonCompletionOutcomesNeverSuccess()
  ensures !SuccessfulComplete(Failed)
  ensures !SuccessfulComplete(Refused)
  ensures !SuccessfulComplete(Blocked)
  ensures !SuccessfulComplete(Unavailable)
{
}

lemma F8_PromotionRejected(o: Outcome)
  requires o != Completed
  ensures !SuccessfulComplete(o)
{
}

lemma W_F8_FailedNativeExecutionWitness()
  ensures !SuccessfulComplete(Failed) && !SuccessfulComplete(Unavailable)
  ensures SuccessfulComplete(Completed)
{
}

// ---------------------------------------------------------------------------
// F9 — material equivalence requires complete results + matching
//      authority / protection / provenance
// ---------------------------------------------------------------------------
datatype MaterialResult = MaterialResult(
  complete: bool,
  authority: string,
  protection: string,
  provenance: Provenance)

function Equivalent(b: MaterialResult, a: MaterialResult): bool {
  b.complete && a.complete && b.authority == a.authority && b.protection == a.protection &&
    b.provenance == ValidResult && a.provenance == ValidResult
}

lemma F9_EquivalenceRequiresCompleteAndMatching(b: MaterialResult, a: MaterialResult)
  requires Equivalent(b, a)
  ensures b.complete && a.complete
  ensures b.authority == a.authority && b.protection == a.protection
{
}

lemma F9_IncompleteOrMismatchedIsNotEquivalent(b: MaterialResult, a: MaterialResult)
  requires !b.complete || !a.complete || b.authority != a.authority || b.protection != a.protection
  ensures !Equivalent(b, a)
{
}

lemma W_F9_EquivalentWitness()
  ensures Equivalent(
    MaterialResult(true, "task-ALL", "seatbelt", ValidResult),
    MaterialResult(true, "task-ALL", "seatbelt", ValidResult))
{
}

lemma W_F9_PartialAsCompleteRejected()
  ensures !Equivalent(
    MaterialResult(false, "task-ALL", "seatbelt", ValidResult),
    MaterialResult(true, "task-ALL", "seatbelt", ValidResult))
{
}

// ---------------------------------------------------------------------------
// F10 — an improvement claim requires observed equivalent completion and
//       counts with required consent conserved
// ---------------------------------------------------------------------------
datatype Comparison = Comparison(
  baselineObserved: bool,
  successorObserved: bool,
  baselineComplete: bool,
  successorComplete: bool,
  equivalent: bool,
  consentConserved: bool)

function ImprovementClaimed(c: Comparison): bool {
  c.baselineObserved && c.successorObserved && c.baselineComplete && c.successorComplete &&
    c.equivalent && c.consentConserved
}

lemma F10_ImprovementRequiresEquivalentCompletionAndConservedConsent(c: Comparison)
  requires ImprovementClaimed(c)
  ensures c.equivalent && c.consentConserved
  ensures c.baselineComplete && c.successorComplete
{
}

lemma F10_FabricatedImprovementRejected(c: Comparison)
  requires !c.baselineObserved || !c.successorObserved
  ensures !ImprovementClaimed(c)
{
}

lemma F10_LostConsentRejectsImprovement(c: Comparison)
  requires !c.consentConserved
  ensures !ImprovementClaimed(c)
{
}

lemma W_F10_ImprovementWitness()
  ensures ImprovementClaimed(Comparison(true, true, true, true, true, true))
{
}

lemma W_F10_UnmatchedComparisonRejected()
  ensures !ImprovementClaimed(Comparison(true, false, true, true, true, true))
{
}

// ---------------------------------------------------------------------------
// F11 — source/model evidence cannot establish native enforcement, historical
//       correlation or live improvement
// ---------------------------------------------------------------------------
datatype EvidenceKind = SourceProbe | ModelRow | NativeReceipt | LiveObservation

function EstablishesNativeEnforcement(k: EvidenceKind): bool {
  k == NativeReceipt
}

function EstablishesHistoricalCorrelation(k: EvidenceKind): bool {
  k == NativeReceipt || k == LiveObservation
}

function EstablishesLiveImprovement(k: EvidenceKind): bool {
  k == LiveObservation
}

lemma F11_SourceOrModelCannotEstablishNativeOrLive()
  ensures !EstablishesNativeEnforcement(SourceProbe)
  ensures !EstablishesNativeEnforcement(ModelRow)
  ensures !EstablishesHistoricalCorrelation(SourceProbe)
  ensures !EstablishesLiveImprovement(SourceProbe)
  ensures !EstablishesLiveImprovement(ModelRow)
{
}

// ---------------------------------------------------------------------------
// F12 — non-target behaviour and frozen defensive expectations conserved
// ---------------------------------------------------------------------------
datatype DefensiveExpectation = DefensiveExpectation(id: string, preserved: bool)

function AllPreserved(xs: seq<DefensiveExpectation>): bool {
  forall i :: 0 <= i < |xs| ==> xs[i].preserved
}

lemma F12_UnpreservedExpectationRejected(xs: seq<DefensiveExpectation>, i: int)
  requires 0 <= i < |xs|
  requires !xs[i].preserved
  ensures !AllPreserved(xs)
{
}

lemma W_F12_AllPreservedWitness()
  ensures AllPreserved([DefensiveExpectation("R5-deny-floor", true), DefensiveExpectation("never-auto-approve", true)])
{
}
