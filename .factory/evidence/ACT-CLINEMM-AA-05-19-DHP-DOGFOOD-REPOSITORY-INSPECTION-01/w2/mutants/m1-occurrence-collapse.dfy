// ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01
//
// ADDITIVE successor model for cohort O (O01..O05) and the bounded repository
// inspection semantics it must conserve. No predecessor model is modified:
// aa0516c1 and every earlier chain stay byte-preserved and authoritative in
// their own domains.
//
// Property groups:
//   H1  occurrence conservation — 55 frozen + 5 new = 60 rows; an occurrence
//       ROW is never merged by cohort/attempt linkage
//   H2  material-result accounting — admission, publication, invocation and
//       material completeness are DISTINCT facts; a policy decision is not a
//       material result and a complete result requires count equality
//   H3  bounded inspection semantics — a bound-bounded listing is truthful:
//       complete <= bound, truncated iff total > bound
//   H4  truthful absent/error/truncated results — absence is not failure,
//       truncation is not completeness, malformed is not empty
//   H5  context/authority conservation — task-scoped ALL is NOT a resource
//       grant (opaque composition stays ASK); read-class authority is exactly
//       the readFiles consent and fails closed without it
//   H6  guidance / admission / completion distinction — guidance is never
//       admission; admission is never completion
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts:
// the rows the real production seams emit and the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about OS enforcement or correspondence.

// ---------------------------------------------------------------------------
// H1 — occurrence conservation
// ---------------------------------------------------------------------------
datatype Occurrence = Occurrence(key: string, cohort: string)

function Denominator(occs: seq<Occurrence>): nat {
  if |occs| > 1 then 1 else |occs|
}

function Collapse(occs: seq<Occurrence>, j: int): seq<Occurrence> {
  if 0 <= j < |occs| then occs[..j] + occs[j+1..] else occs
}

function FrozenRow(j: nat): Occurrence {
  Occurrence("FROZEN", "frozen")
}

function NewRow(j: nat): Occurrence {
  Occurrence("O", "O")
}

lemma H1_DenominatorIsRowCount(occs: seq<Occurrence>)
  ensures Denominator(occs) == |occs|
{
}

lemma H1_ExtensionTo60(frozen: seq<Occurrence>, added: seq<Occurrence>)
  requires |frozen| == 55 && |added| == 5
  ensures Denominator(frozen + added) == 60
{
}

lemma H1_CollapseLosesOneRow(occs: seq<Occurrence>, j: int)
  requires 0 <= j < |occs|
  ensures |Collapse(occs, j)| == |occs| - 1
  ensures Denominator(Collapse(occs, j)) < Denominator(occs)
{
}

// Non-vacuity: the concrete 55 + 5 extension is exactly 60 rows.
lemma W_H1_Denominator60()
  ensures Denominator(seq(55, FrozenRow) + seq(5, NewRow)) == 60
{
}

// ---------------------------------------------------------------------------
// H2 — material-result accounting
// ---------------------------------------------------------------------------
// Closed outcome taxonomy of a bounded inspection result.
datatype Status =
  | Complete(n: nat)
  | Truncated(bound: nat)
  | Absent
  | Malformed
  | Failed

// A bounded listing over independently known cardinalities.
function BoundedListing(total: nat, bound: nat): Status {
  if total == 0 then Absent
  else if total <= bound then Complete(total)
  else Truncated(bound)
}

// A parse outcome: an unparsable document is MALFORMED, never an empty result.
function ParseOutcome(parseOk: bool, total: nat, bound: nat): Status {
  if !parseOk then Malformed else BoundedListing(total, bound)
}

predicate Truthful(s: Status, total: nat, bound: nat) {
  s == BoundedListing(total, bound) &&
  (s.Absent? ==> total == 0) &&
  (s.Complete? ==> total > 0 && s.n <= bound) &&
  (s.Truncated? ==> total > bound) &&
  (s.Truncated? ==> s.bound == bound) &&
  !s.Failed?
}

// A row of the workload ledger, as reported to the comparator.
datatype Row = Row(
  key: string,
  shellDecision: Decision,
  shellAdmitted: bool,
  publications: int,
  typedAllowed: bool,
  status: Status,
  materialCount: nat,
  expectedCount: nat)

// Material equality: an inventory row is complete only when the observed
// material count EQUALS the independently declared expected count.
predicate MaterialEqual(r: Row) {
  r.status.Complete? && r.materialCount == r.expectedCount && r.status.n == r.materialCount
}

// The objective is complete only when the material result is equal AND the
// typed read surface was actually allowed. A shell admission is irrelevant to
// material completeness.
predicate ObjectiveComplete(r: Row) {
  MaterialEqual(r) && r.typedAllowed
}

lemma H2_CompleteRequiresBoth(r: Row)
  requires r.status.Complete? && r.materialCount == r.expectedCount
  requires r.status.n == r.materialCount
  requires r.typedAllowed
  ensures ObjectiveComplete(r)
{
}

lemma H2_AdmittedShellIsNotMaterialResult(r: Row)
  requires !r.status.Complete?
  ensures !ObjectiveComplete(r)
{
}

lemma H2_MaterialCountMismatchIsNotComplete(r: Row)
  requires r.materialCount != r.expectedCount
  ensures !MaterialEqual(r)
{
}

lemma H2_PublicationIsNotCompletion(r: Row)
  requires r.publications >= 0
  requires !r.status.Complete?
  ensures !ObjectiveComplete(r)
{
}

// Non-vacuity: a real-shaped inventory row completes; a shell-ASK-only row
// does not.
lemma W_H2_CompleteRow()
  ensures ObjectiveComplete(Row("o03-directory-inventory", Ask, false, 1, true, Complete(3), 3, 3))
{
}

lemma W_H2_AskOnlyRowIsNotComplete()
  ensures !ObjectiveComplete(Row("o03-directory-inventory", Ask, false, 1, false, Absent, 0, 3))
{
}

// ---------------------------------------------------------------------------
// H3/H4 — bounded inspection semantics; truthful absent/error/truncated
// ---------------------------------------------------------------------------
lemma H3_BoundedListingIsTruthful(total: nat, bound: nat)
  requires total > 0
  ensures Truthful(BoundedListing(total, bound), total, bound)
{
}

lemma H3_CompleteIsWithinBound(total: nat, bound: nat)
  requires total > 0 && total <= bound
  ensures BoundedListing(total, bound) == Complete(total)
  ensures BoundedListing(total, bound).Complete?
{
}

lemma H3_TruncatedIffOverBound(total: nat, bound: nat)
  requires total > bound
  ensures BoundedListing(total, bound) == Truncated(bound)
  ensures !BoundedListing(total, bound).Complete?
{
}

lemma H4_AbsentIsNotFailure()
  ensures BoundedListing(0, 40) == Absent
  ensures BoundedListing(0, 40) != Failed
  ensures BoundedListing(0, 40) != Malformed
{
}

lemma H4_TruncatedIsNotComplete()
  ensures BoundedListing(50, 40) == Truncated(40)
  ensures !BoundedListing(50, 40).Complete?
{
}

lemma H4_MalformedIsNotEmptyDocument()
  ensures ParseOutcome(false, 0, 40) == Malformed
  ensures ParseOutcome(false, 0, 40) != Absent
{
}

// ---------------------------------------------------------------------------
// H5 — context and authority conservation
// ---------------------------------------------------------------------------
datatype Decision = Allow | Ask | Deny | GuidanceOnly

datatype Mode = Manual | SafeOnly | All

// The model of the production command lattice for the shape class this ACT's
// requests belong to: an opaque composition under mode ALL stays ASK.
function ShellDecision(mode: Mode, isOpaque: bool): Decision {
  if mode == Manual then Ask
  else if mode == SafeOnly then Ask
  else if isOpaque then Ask
  else Allow
}

// Read-class authority IS the readFiles consent toggle: the class label
// confers nothing of its own.
function ReadAllowed(readFilesConsent: bool): bool {
  readFilesConsent
}

lemma H5_TaskAllIsNotAResourceGrant()
  ensures ShellDecision(All, true) == Ask
  ensures ShellDecision(All, true) != Allow
{
}

lemma H5_TaskAllReachesDeterminateCommand()
  ensures ShellDecision(All, false) == Allow
{
}

lemma H5_ManualIsAlwaysAsk()
  ensures ShellDecision(Manual, false) == Ask
  ensures ShellDecision(Manual, true) == Ask
{
}

lemma H5_ReadClassFailClosed()
  ensures !ReadAllowed(false)
{
}

lemma H5_ReadClassAllowedWithConsent()
  ensures ReadAllowed(true)
{
}

// ---------------------------------------------------------------------------
// H6 — guidance / admission / completion distinction
// ---------------------------------------------------------------------------
datatype Auth = Auth(decision: Decision, consentRequired: bool, consentGranted: bool, revoked: bool)

predicate Admitted(a: Auth) {
  !a.revoked && (a.decision == Allow || (a.decision == Ask && a.consentGranted))
}

function Publications(a: Auth): int {
  if a.decision == Ask && a.consentRequired then 1 else 0
}

lemma H6_GuidanceIsNeverAdmission()
  ensures !Admitted(Auth(GuidanceOnly, false, true, false))
  ensures Publications(Auth(GuidanceOnly, false, true, false)) == 0
{
}

lemma H6_UnapprovedAskIsNotAdmitted()
  ensures !Admitted(Auth(Ask, true, false, false))
  ensures Publications(Auth(Ask, true, false, false)) == 1
{
}

lemma H6_RevokedLosesAuthority()
  ensures !Admitted(Auth(Allow, false, true, true))
{
}

lemma H6_AdmissionIsNotCompletion()
  ensures Admitted(Auth(Allow, false, true, false))
  ensures !ObjectiveComplete(Row("o02-glob-discovery", Allow, true, 0, true, Absent, 0, 3))
{
}

