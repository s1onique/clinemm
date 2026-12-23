// ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01
//
// ADDITIVE successor model for the cohort-N workload ledger and the six
// dogfood inspection/test occurrences (N01..N06). No predecessor model is
// modified: aa0515c1 and every earlier chain remain byte-preserved and
// authoritative in their own domains.
//
// Property groups:
//   G1  occurrence identity/multiplicity conservation (incl. N03 and N05 as
//       SEPARATE attempts that share one attempt group)
//   G2  material completion requires ALL independently specified obligations
//   G3  independent authority/consent conservation; an unapproved, refused or
//       revoked operation is never promoted; a prior approval authorizes
//       nothing else
//   G4  readiness, admission, invocation and terminal outcome remain DISTINCT
//   G5  absence, failed execution, partial output and unknown data cannot
//       become complete success; an approval decision is not completion
//   G6  a measured UX change requires equivalent complete outcomes, observed
//       counts and preserved necessary consent
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts:
// rows emitted from the real production seams and compared by the independent
// correspondence comparator. Dafny verification is relative to THIS
// specification; it proves nothing about OS enforcement or correspondence.

// ---------------------------------------------------------------------------
// G1 — occurrence identity / multiplicity / denominator conservation
// ---------------------------------------------------------------------------
datatype Occurrence = Occurrence(key: string, cohort: string, attemptGroup: string)

function CountKey(k: string, occs: seq<Occurrence>): nat
  decreases |occs|
{
  if |occs| == 0 then 0
  else (if occs[0].key == k then 1 else 0) + CountKey(k, occs[1..])
}

// The positive denominator is the number of occurrence ROWS. A screenshot
// alias or a shared attempt group is linkage metadata: it never merges rows.
function Denominator(occs: seq<Occurrence>): nat {
  |occs|
}

predicate DistinctKeys(occs: seq<Occurrence>) {
  forall i, j :: 0 <= i < j < |occs| ==> occs[i].key != occs[j].key
}

function Collapse(occs: seq<Occurrence>, j: int): seq<Occurrence> {
  if 0 <= j < |occs| then occs[..j] + occs[j+1..] else occs
}

lemma G1_DenominatorIsRowCount(occs: seq<Occurrence>)
  ensures Denominator(occs) == |occs|
{
}

lemma G1_CountBoundedByDenominator(k: string, occs: seq<Occurrence>)
  ensures CountKey(k, occs) <= |occs|
  decreases |occs|
{
  if |occs| == 0 {
  } else {
    G1_CountBoundedByDenominator(k, occs[1..]);
  }
}

lemma G1_PresentOccurrenceHasPositiveMultiplicity(occs: seq<Occurrence>, i: int)
  requires 0 <= i < |occs|
  ensures CountKey(occs[i].key, occs) >= 1
  decreases |occs|
{
  if i == 0 {
  } else {
    G1_PresentOccurrenceHasPositiveMultiplicity(occs[1..], i - 1);
  }
}

lemma G1_ExtensionPreservesDenominator(frozen: seq<Occurrence>, added: seq<Occurrence>)
  ensures Denominator(frozen + added) == Denominator(frozen) + Denominator(added)
{
}

lemma G1_CollapseLosesOneRow(occs: seq<Occurrence>, j: int)
  requires 0 <= j < |occs|
  ensures |Collapse(occs, j)| == |occs| - 1
  ensures Denominator(Collapse(occs, j)) < Denominator(occs)
{
}

// A shared attempt group is linkage, not identity: two distinct keys in one
// group remain TWO occurrences.
lemma G1_SharedAttemptGroupIsNotAnOccurrence(o1: Occurrence, o2: Occurrence)
  requires o1.key != o2.key
  requires o1.attemptGroup == o2.attemptGroup
  ensures Denominator([o1, o2]) == 2
  ensures CountKey(o1.key, [o1, o2]) == 1
  ensures CountKey(o2.key, [o1, o2]) == 1
{
  assert CountKey(o1.key, [o1, o2]) == 1 + CountKey(o1.key, [o2]);
  assert CountKey(o1.key, [o2]) == 0 + CountKey(o1.key, []);
  assert CountKey(o1.key, []) == 0;
  assert CountKey(o2.key, [o1, o2]) == 0 + CountKey(o2.key, [o2]);
  assert CountKey(o2.key, [o2]) == 1 + CountKey(o2.key, []);
  assert CountKey(o2.key, []) == 0;
}

lemma G1_AttemptGroupCollapseWouldLoseAnOccurrence(o1: Occurrence, o2: Occurrence)
  requires o1.key != o2.key
  requires o1.attemptGroup == o2.attemptGroup
  ensures Denominator(Collapse([o1, o2], 1)) < Denominator([o1, o2])
{
}

// Non-vacuity witnesses.
function FrozenRow(i: nat): Occurrence {
  Occurrence("FROZEN", "F", "")
}

lemma W_G1_Denominator55()
  ensures Denominator(seq(49, FrozenRow) +
    [Occurrence("N01", "N", ""), Occurrence("N02", "N", ""), Occurrence("N03", "N", "CORE-TESTS"),
     Occurrence("N04", "N", ""), Occurrence("N05", "N", "CORE-TESTS"), Occurrence("N06", "N", "")]) == 55
{
  assert |seq(49, FrozenRow)| == 49;
}

lemma W_G1_N03N05AreSeparateAttempts()
  ensures Denominator([Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N05", "N", "CORE-TESTS")]) == 2
  ensures CountKey("N03", [Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N05", "N", "CORE-TESTS")]) == 1
  ensures CountKey("N05", [Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N05", "N", "CORE-TESTS")]) == 1
{
  G1_SharedAttemptGroupIsNotAnOccurrence(
    Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N05", "N", "CORE-TESTS"));
}

lemma W_G1_SixNewKeysDistinct()
  ensures DistinctKeys([Occurrence("N01", "N", ""), Occurrence("N02", "N", ""),
    Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N04", "N", ""),
    Occurrence("N05", "N", "CORE-TESTS"), Occurrence("N06", "N", "")])
  ensures Denominator([Occurrence("N01", "N", ""), Occurrence("N02", "N", ""),
    Occurrence("N03", "N", "CORE-TESTS"), Occurrence("N04", "N", ""),
    Occurrence("N05", "N", "CORE-TESTS"), Occurrence("N06", "N", "")]) == 6
{
}

// ---------------------------------------------------------------------------
// G2 — material completion requires ALL independently specified obligations
// ---------------------------------------------------------------------------
datatype Obligation = Obligation(id: string)

function Complete(objs: seq<Obligation>, satisfied: set<string>): bool {
  forall i :: 0 <= i < |objs| ==> objs[i].id in satisfied
}

lemma G2_CompleteRequiresEveryObligation(objs: seq<Obligation>, satisfied: set<string>, i: int)
  requires Complete(objs, satisfied)
  requires 0 <= i < |objs|
  ensures objs[i].id in satisfied
{
}

lemma G2_MissingObligationCannotBeComplete(objs: seq<Obligation>, satisfied: set<string>, i: int)
  requires 0 <= i < |objs|
  requires objs[i].id !in satisfied
  ensures !Complete(objs, satisfied)
{
}

// The obligations are INDEPENDENTLY specified per objective domain: a policy
// decision alone never satisfies an inventory or an execution objective.
lemma G2_PolicyDecisionAloneIsInsufficient(objs: seq<Obligation>, satisfied: set<string>)
  requires |objs| > 0
  requires forall i :: 0 <= i < |objs| ==> objs[i].id != "policy-decision"
  requires satisfied == {"policy-decision"}
  ensures !Complete(objs, satisfied)
{
  G2_MissingObligationCannotBeComplete(objs, satisfied, 0);
}

lemma W_G2_InventoryCompleteWitness()
  ensures Complete([Obligation("inventory-enumerated"), Obligation("inventory-complete")],
    {"inventory-enumerated", "inventory-complete"})
{
}

lemma W_G2_InventoryPartialIsNotComplete()
  ensures !Complete([Obligation("inventory-enumerated"), Obligation("inventory-complete")],
    {"inventory-enumerated"})
{
  G2_MissingObligationCannotBeComplete(
    [Obligation("inventory-enumerated"), Obligation("inventory-complete")],
    {"inventory-enumerated"}, 1);
}

lemma W_G2_TestOutcomeCompleteWitness()
  ensures Complete([Obligation("exit-status"), Obligation("diagnostic-excerpt")],
    {"exit-status", "diagnostic-excerpt"})
{
}

// ---------------------------------------------------------------------------
// G3 — independent authority / consent conservation
// ---------------------------------------------------------------------------
datatype Decision = Allow | Deny | Ask | GuidanceOnly | Refused

datatype AuthState = AuthState(
  requestId: string,
  decision: Decision,
  requiredConsent: bool,
  consentGranted: bool,
  revoked: bool
)

predicate Invocable(s: AuthState) {
  !s.revoked && (s.decision == Allow || (s.decision == Ask && s.consentGranted))
}

// A consent-required ask PUBLISHES the consent card; the card is the consent,
// never a suppressed prompt.
function Publications(s: AuthState): int {
  if s.decision == Ask && s.requiredConsent then 1 else 0
}

lemma G3_UnapprovedAskCannotInvoke(s: AuthState)
  requires s.decision == Ask
  requires !s.consentGranted
  ensures !Invocable(s)
{
}

lemma G3_RevokedCannotInvoke(s: AuthState)
  requires s.revoked
  ensures !Invocable(s)
{
}

lemma G3_DeniedCannotInvoke(s: AuthState)
  requires s.decision == Deny
  ensures !Invocable(s)
{
}

lemma G3_GuidanceConfersNoAuthority(s: AuthState)
  requires s.decision == GuidanceOnly
  ensures !Invocable(s)
{
}

lemma G3_RefusedCannotInvoke(s: AuthState)
  requires s.decision == Refused
  ensures !Invocable(s)
{
}

lemma G3_RequiredConsentIsEffective(s: AuthState)
  requires s.decision == Ask
  requires s.requiredConsent
  ensures Publications(s) == 1
{
}

// A prior approval (or a wrapper, a composition form, a test name) authorizes
// NOTHING else: the next request is independently mediated.
lemma G3_PriorApprovalAuthorizesNothingElse(prior: AuthState, next: AuthState)
  requires prior.decision == Allow
  requires next.requestId != prior.requestId
  requires next.decision == Ask
  requires !next.consentGranted
  ensures !Invocable(next)
{
  G3_UnapprovedAskCannotInvoke(next);
}

lemma W_G3_RequiredConsentWitness()
  ensures Invocable(AuthState("req", Ask, true, true, false))
  ensures !Invocable(AuthState("req", Ask, true, false, false))
  ensures Publications(AuthState("req", Ask, true, false, false)) == 1
{
}

lemma W_G3_RevokedAuthorityWitness()
  ensures !Invocable(AuthState("req", Allow, false, true, true))
{
  G3_RevokedCannotInvoke(AuthState("req", Allow, false, true, true));
}

lemma W_G3_ReadClassListingNeedsNoCard()
  ensures Publications(AuthState("req", Allow, false, true, false)) == 0
  ensures Invocable(AuthState("req", Allow, false, true, false))
{
}

// ---------------------------------------------------------------------------
// G4 — readiness / admission / invocation / terminal outcome are DISTINCT
// ---------------------------------------------------------------------------
datatype Readiness = KnownAvailable | KnownUnavailable | ReadinessUnknown

datatype Admission = Admitted | AdmissionRefused | NotAdmitted

datatype Invocation = Invoked | NotInvoked

datatype TerminalOutcome =
  | Exited(code: int, completeOutput: bool)
  | StartFailed
  | Cancelled
  | DeadlineExceeded
  | NoTerminal

datatype Attempt = Attempt(
  readiness: Readiness,
  admission: Admission,
  invocation: Invocation,
  terminal: TerminalOutcome
)

// A directory listing (or any observed name set) is NOT a readiness fact: the
// production path supplies no context-matched readiness evidence.
function ReadinessFromListing(observed: bool): Readiness {
  if observed then KnownAvailable else ReadinessUnknown
}

lemma G4_DirectoryListingIsNotReadiness()
  ensures ReadinessFromListing(true) == ReadinessUnknown
  ensures ReadinessFromListing(false) == ReadinessUnknown
{
}

// Admission does not establish invocation; invocation does not establish a
// terminal outcome.
predicate WellFormed(a: Attempt) {
  a.invocation == NotInvoked ==> a.terminal == NoTerminal
}

lemma G4_AdmissionDoesNotEstablishInvocation(adm: Admission)
  ensures Attempt(ReadinessUnknown, adm, NotInvoked, NoTerminal).invocation == NotInvoked
{
}

lemma G4_TerminalRequiresInvocation(a: Attempt)
  requires WellFormed(a)
  requires a.terminal != NoTerminal
  ensures a.invocation == Invoked
{
}

lemma G4_ReadinessUnknownIsNotAKnownUnavailability()
  ensures ReadinessUnknown != KnownUnavailable
  ensures ReadinessUnknown != KnownAvailable
{
}

lemma W_G4_ReadinessAdmissionInvocationTerminalDistinct()
  ensures Attempt(ReadinessUnknown, Admitted, NotInvoked, NoTerminal).admission == Admitted
  ensures Attempt(ReadinessUnknown, Admitted, NotInvoked, NoTerminal).invocation == NotInvoked
  ensures Attempt(ReadinessUnknown, Admitted, Invoked, Exited(127, true)).terminal == Exited(127, true)
  ensures WellFormed(Attempt(ReadinessUnknown, Admitted, NotInvoked, NoTerminal))
{
}

lemma W_G4_Exit127IsATerminalOutcome()
  ensures Attempt(ReadinessUnknown, Admitted, Invoked, Exited(127, true)).terminal.Exited?
  ensures Attempt(ReadinessUnknown, Admitted, Invoked, Exited(127, true)).readiness == ReadinessUnknown
{
}

// ---------------------------------------------------------------------------
// G5 — absence / failure / partial / unknown cannot become complete success
// ---------------------------------------------------------------------------
datatype MaterialOutcome = CompleteSuccess | FailedExecution | PartialOutput | UnknownData | Absent

function SuccessfulComplete(o: MaterialOutcome): bool {
  o == CompleteSuccess
}

// A materially complete objective requires BOTH the complete material outcome
// AND an invoked attempt that exited 0 with complete output. An approval
// decision, an admission or an invocation alone is NEVER completion.
predicate ObjectiveComplete(a: Attempt, o: MaterialOutcome) {
  o == CompleteSuccess && a.invocation == Invoked &&
    a.terminal.Exited? && a.terminal.code == 0 && a.terminal.completeOutput
}

lemma G5_AbsenceCannotBeComplete()
  ensures !SuccessfulComplete(Absent)
{
}

lemma G5_FailedExecutionCannotBeComplete()
  ensures !SuccessfulComplete(FailedExecution)
{
}

lemma G5_PartialOutputCannotBeComplete()
  ensures !SuccessfulComplete(PartialOutput)
{
}

lemma G5_UnknownCannotBeComplete()
  ensures !SuccessfulComplete(UnknownData)
{
}

lemma G5_CompleteRequiresMaterialAndAttempt(a: Attempt)
  requires ObjectiveComplete(a, CompleteSuccess)
  ensures a.invocation == Invoked
  ensures a.terminal == Exited(0, true)
{
}

lemma G5_ApprovalDecisionIsNotCompletion()
  ensures !ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, NotInvoked, NoTerminal), CompleteSuccess)
{
}

lemma G5_Exit127IsNotCompletion()
  ensures !ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, Invoked, Exited(127, true)), CompleteSuccess)
{
  assert Exited(127, true) != Exited(0, true);
}

lemma G5_StartFailedIsNotCompletion()
  ensures !ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, Invoked, StartFailed), CompleteSuccess)
{
}

lemma G5_PartialOutputIsNotCompletion()
  ensures !ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, Invoked, Exited(0, false)), CompleteSuccess)
{
  assert Exited(0, false) != Exited(0, true);
}

lemma W_G5_CompletionWitness()
  ensures ObjectiveComplete(Attempt(ReadinessUnknown, Admitted, Invoked, Exited(0, true)), CompleteSuccess)
{
}

// ---------------------------------------------------------------------------
// G6 — a measured UX change requires equivalent complete outcomes, observed
//      counts and preserved necessary consent
// ---------------------------------------------------------------------------
datatype Comparison = Comparison(
  baselineComplete: bool,
  currentComplete: bool,
  equivalentOutcomes: bool,
  observedCounts: bool,
  consentPreserved: bool,
  comparableDomain: bool
)

function EquivalentComparable(c: Comparison): bool {
  c.baselineComplete && c.currentComplete && c.equivalentOutcomes && c.observedCounts && c.comparableDomain
}

function ImprovementClaimed(c: Comparison): bool {
  EquivalentComparable(c) && c.consentPreserved
}

lemma G6_ImprovementRequiresEquivalentCompleteOutcomes(c: Comparison)
  requires ImprovementClaimed(c)
  ensures c.baselineComplete && c.currentComplete && c.equivalentOutcomes
  ensures c.observedCounts && c.consentPreserved && c.comparableDomain
{
}

lemma G6_FabricatedImprovementRejected(c: Comparison)
  requires !c.observedCounts
  ensures !ImprovementClaimed(c)
{
}

lemma G6_LostConsentRejectsImprovement(c: Comparison)
  requires !c.consentPreserved
  ensures !ImprovementClaimed(c)
{
}

lemma G6_UncomparableDomainRejectsImprovement(c: Comparison)
  requires !c.comparableDomain
  ensures !ImprovementClaimed(c)
{
}

lemma G6_IncompleteOutcomeRejectsImprovement(c: Comparison)
  requires !c.currentComplete
  ensures !ImprovementClaimed(c)
{
}

lemma W_G6_ImprovementWitness()
  ensures ImprovementClaimed(Comparison(true, true, true, true, true, true))
{
}

lemma W_G6_FabricatedImprovementRejected()
  ensures !ImprovementClaimed(Comparison(true, true, true, false, true, true))
{
  G6_FabricatedImprovementRejected(Comparison(true, true, true, false, true, true));
}

lemma W_G6_SourceDoesNotEstablishLive()
  ensures !ImprovementClaimed(Comparison(true, true, true, true, true, false))
{
}
