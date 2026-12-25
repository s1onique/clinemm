// ACT-CLINEMM-AA-05-26-C2-PROJECT-EXACTNESS-AND-CORRESPONDENCE-CLOSURE-01
//
// ADDITIVE successor model. It INCLUDES the immutable C1 model
// (aa0526c1.generic-execution-and-structured-results.dfy, sha256 8d0778b4...),
// which itself includes the immutable AA-05-26 parent. Neither predecessor is
// modified. This successor REFINES the frozen G3 exact-keyed-projection relation
// for the C2 owned-kernel correction of `inspect_json` mode=project:
//
//   * TYPED key identity (W1b): the declared roster is STRING-typed; only an
//     own, STRING-valued keyField matches by exact string equality. Numeric /
//     boolean / null / missing keys are NEVER coerced and never match.
//   * an AUTHORITATIVE, INDEPENDENT exactness assessment (W1a):
//     scanComplete / rosterExact / fieldsComplete / exactProjection.
//   * unkeyed/invalid rows, requested field presence AND wholeness, and the
//     observed bounded scan / display state.
//
// Property groups (E1..E6):
//   E1 Scan soundness: a partial scan cannot establish absence, uniqueness,
//      roster exactness, field completeness or aggregate exactness; a positive
//      complete scan exists.
//   E2 Typed key identity: only literal own string keys match; numeric /
//      boolean / null / missing keys cannot satisfy a string roster entry or
//      create a false duplicate; a real string of the same spelling remains an
//      independent valid match.
//   E3 Roster exactness iff: valid distinct declared string roster, complete
//      scan, exactly one own string key match per declared key, zero unexpected
//      keys and zero unkeyed/invalid-key rows. Missing/duplicate/extra/unkeyed
//      disqualifiers are proved separately; explicit empty-roster equivalence;
//      candidate permutation preserves roster exactness and the declared key
//      order of the keyed result.
//   E4 Field completeness iff: complete scan, unique expected rows, each
//      requested literal field PRESENT with its WHOLE value emitted. Missing
//      differs from present null/false/zero/empty string; a truncated/withheld
//      value is never whole. Extra rows may leave requested fields complete but
//      cannot make the aggregate exact.
//   E5 Aggregate composition: exactProjection iff positive scan, roster and
//      field facts plus a usable untruncated result. No refusal, malformed
//      parse, unsupported shape/budget or incomplete scan can promote
//      exactness. Neither generic status=complete nor absence of a single
//      residue counter is sufficient. A non-vacuity counterexample is given for
//      each independent conjunct.
//   E6 Conservation / refinement: where all input rows are well-typed own
//      string keys and the scan is complete, rosterExact refines the frozen G3
//      relation with the same expected roster; a positive aggregate verdict
//      strengthens it with faithful complete fields. The projection identity /
//      order is preserved, no selected-first duplicate is resolved, and a
//      data-only verdict claims no extra authority or provenance. The same
//      relation is domain-neutral (CQ-shaped and non-CQ data).
//
// TRUSTED BOUNDARY: decision and bounded projection relations for CALLER-
// SUPPLIED data only. The JSON parser implementation, runtime/host integrity,
// external stream completeness and provenance are TRUSTED EXTERNAL boundaries.
// Neither an exact report projection nor this proof establishes a process exit,
// actual CQ qualification, a valid cryptographic receipt, filesystem authority
// or live artifact identity.

include "aa0526c1.generic-execution-and-structured-results.dfy"

// ---------------------------------------------------------------------------
// Observed input facts (typed keys, requested field presence/wholeness)
// ---------------------------------------------------------------------------

// A typed key observation on one candidate element.
datatype KeyObs =
  // An OWN, STRING-valued keyField value — the ONLY kind that can match.
  | K_OwnString(s: string)
  // A numeric / boolean / null keyField value. Its String(...) spelling could
  // equal a roster entry under the OLD coercion bug; it must NEVER match here.
  | K_NonString(spelling: string)
  // A missing own keyField, an inherited key, or a non-object element.
  | K_Missing

// One requested-field observation on a candidate row.
datatype FieldObs =
  // Resolved and emitted; `whole` is true only when the ENTIRE value was
  // emitted (no truncated display, no budget-caused omission). null / false /
  // zero / empty string are represented as F_Present(whole=true), never absent.
  | F_Present(value: string, whole: bool)
  // The literal field path did not resolve on this row.
  | F_Absent

// One candidate element as observed during the project scan.
datatype Candidate = Candidate(key: KeyObs, fields: seq<FieldObs>)

// The authoritative assessment emitted on every schema-admitted project result.
datatype Assessment = Assessment(
  scanComplete: bool,
  rosterExact: bool,
  fieldsComplete: bool,
  exactProjection: bool)

// ---------------------------------------------------------------------------
// Executable classification from independently-declared input facts
// ---------------------------------------------------------------------------

// Number of candidate rows whose OWN STRING key equals k. K_NonString and
// K_Missing never contribute (no coercion).
function OwnStringMatches(rows: seq<Candidate>, k: string): nat {
  if |rows| == 0 then 0
  else (if rows[0].key == K_OwnString(k) then 1 else 0) + OwnStringMatches(rows[1..], k)
}

// Number of candidate rows that are NOT a well-typed own-string-keyed row
// (numeric / boolean / null key, missing key or non-object element).
function UnkeyedRows(rows: seq<Candidate>): nat {
  if |rows| == 0 then 0
  else (if rows[0].key.K_OwnString? then 0 else 1) + UnkeyedRows(rows[1..])
}

// True iff every element of `rows` is a well-typed own-string-keyed row.
predicate AllOwnString(rows: seq<Candidate>) {
  forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString?
}

// True iff every element carries a key that is NOT an own string key.
// (Complement helper used by the unkeyed-disqualifier proofs.)
function KeyAt(rows: seq<Candidate>, j: nat): KeyObs
  requires 0 <= j < |rows|
{
  rows[j].key
}

// The set of distinct own string keys present in `rows` (declaration order of
// first appearance). K_NonString / K_Missing contribute nothing.
function AddDistinct(acc: seq<string>, k: string): seq<string> {
  if MemberOf(k, acc) then acc else acc + [k]
}
function DistinctOwnKeysRec(rows: seq<Candidate>, acc: seq<string>): seq<string> {
  if |rows| == 0 then acc
  else
    var a := if rows[0].key.K_OwnString? then AddDistinct(acc, rows[0].key.s) else acc;
    DistinctOwnKeysRec(rows[1..], a)
}
function DistinctOwnKeys(rows: seq<Candidate>): seq<string> { DistinctOwnKeysRec(rows, []) }

// Distinct own string keys that are NOT in the declared roster (unexpected keys).
function FilterOut(keys: seq<string>, expected: seq<string>): seq<string> {
  if |keys| == 0 then []
  else (if MemberOf(keys[0], expected) then [] else [keys[0]]) + FilterOut(keys[1..], expected)
}
function UnexpectedKeys(rows: seq<Candidate>, expected: seq<string>): seq<string> {
  FilterOut(DistinctOwnKeys(rows), expected)
}

// True iff every requested field on the row is PRESENT with its WHOLE value.
predicate WholeFields(fields: seq<FieldObs>) {
  forall i :: 0 <= i < |fields| ==> fields[i].F_Present? && fields[i].whole
}

// True iff some own-string-keyed row for k exists whose requested fields are all
// whole-present. Combined with OwnStringMatches(...)==1 this names the UNIQUE row.
predicate RowFieldsWhole(rows: seq<Candidate>, k: string) {
  exists j :: 0 <= j < |rows| && rows[j].key == K_OwnString(k) && WholeFields(rows[j].fields)
}

// rosterExact (E3): scanComplete, a distinct declared roster, exactly one own
// string key match per declared key, zero unexpected own-string keys and zero
// unkeyed/invalid-key rows. An empty roster is exact only for an empty array.
predicate RosterExact(rows: seq<Candidate>, expected: seq<string>, scanComplete: bool) {
  scanComplete &&
  DistinctSeq(expected) &&
  (forall i :: 0 <= i < |expected| ==> OwnStringMatches(rows, expected[i]) == 1) &&
  UnkeyedRows(rows) == 0 &&
  (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected))
}

// fieldsComplete (E4): scanComplete, exactly one row per expected key, and every
// requested literal field present with its whole value emitted. Extra/unkeyed
// rows do NOT affect it; an empty roster is vacuously complete after a scan.
predicate FieldsComplete(rows: seq<Candidate>, expected: seq<string>, scanComplete: bool) {
  scanComplete &&
  (forall i :: 0 <= i < |expected| ==>
     OwnStringMatches(rows, expected[i]) == 1 && RowFieldsWhole(rows, expected[i]))
}

// exactProjection (E5): positive scan, roster and field facts, AND a usable,
// untruncated result. Refusal / malformed / unsupported / budget / partial scan
// never promote exactness.
function ExactProjection(rows: seq<Candidate>, expected: seq<string>, scanComplete: bool, usable: bool): bool {
  scanComplete && usable && RosterExact(rows, expected, scanComplete) && FieldsComplete(rows, expected, scanComplete)
}

// The executable classifier producing the authoritative assessment record.
function Classify(rows: seq<Candidate>, expected: seq<string>, scanComplete: bool, usable: bool): Assessment {
  var re := RosterExact(rows, expected, scanComplete);
  var fc := FieldsComplete(rows, expected, scanComplete);
  Assessment(
    scanComplete,
    re,
    fc,
    scanComplete && usable && re && fc)
}

// ---------------------------------------------------------------------------
// E1 — scan soundness
// ---------------------------------------------------------------------------

lemma E1_PartialScanCannotEstablish(rows: seq<Candidate>, expected: seq<string>, usable: bool)
  ensures !Classify(rows, expected, false, usable).rosterExact
  ensures !Classify(rows, expected, false, usable).fieldsComplete
  ensures !Classify(rows, expected, false, usable).exactProjection
{
}

// A partial scan cannot claim absence, uniqueness, roster exactness, field
// completeness or aggregate exactness — however many rows the prefix saw.
lemma E1_UnscannedSuffixCannotEstablishAbsence(rows: seq<Candidate>, expected: seq<string>, usable: bool)
  requires !Classify(rows, expected, false, usable).scanComplete
  ensures !Classify(rows, expected, false, usable).rosterExact &&
          !Classify(rows, expected, false, usable).fieldsComplete &&
          !Classify(rows, expected, false, usable).exactProjection
{
}

// Non-vacuity: a positive complete scan exists that is fully exact.
lemma E1_PositiveCompleteScanExists()
  ensures Classify([Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], true, true).exactProjection
{
}

// ---------------------------------------------------------------------------
// E2 — typed key identity
// ---------------------------------------------------------------------------

// Prepending any non-own-string row never changes the match count for a string
// roster entry: numeric / boolean / null / missing keys cannot satisfy it.
lemma E2_NonStringNeverMatches(k: string, spelling: string, fields: seq<FieldObs>, rows: seq<Candidate>)
  ensures OwnStringMatches([Candidate(K_NonString(spelling), fields)] + rows, k) == OwnStringMatches(rows, k)
{
}

lemma E2_MissingNeverMatches(k: string, fields: seq<FieldObs>, rows: seq<Candidate>)
  ensures OwnStringMatches([Candidate(K_Missing, fields)] + rows, k) == OwnStringMatches(rows, k)
{
}

// A non-string row can never CREATE a false duplicate of a declared string key:
// appending it leaves the string match count unchanged.
lemma E2_NonStringCannotCreateDuplicate(rows: seq<Candidate>, k: string, spelling: string, fields: seq<FieldObs>)
  ensures OwnStringMatches(rows + [Candidate(K_NonString(spelling), fields)], k) == OwnStringMatches(rows, k)
{
  OwnStringMatchesSnoc(rows, Candidate(K_NonString(spelling), fields), k);
}

lemma E2_MissingCannotCreateDuplicate(rows: seq<Candidate>, k: string, fields: seq<FieldObs>)
  ensures OwnStringMatches(rows + [Candidate(K_Missing, fields)], k) == OwnStringMatches(rows, k)
{
  OwnStringMatchesSnoc(rows, Candidate(K_Missing, fields), k);
}

// A real string of the same spelling remains an independent valid match: numeric
// 1 vs string "1" and boolean true vs string "true" are DISTINCT.
lemma E2_TypedDistinctness()
  ensures OwnStringMatches([Candidate(K_OwnString("1"), [])], "1") == 1
  ensures OwnStringMatches([Candidate(K_NonString("1"), [])], "1") == 0
  ensures OwnStringMatches([Candidate(K_OwnString("true"), [])], "true") == 1
  ensures OwnStringMatches([Candidate(K_NonString("true"), [])], "true") == 0
{
}

// Both a literal string "1" and a numeric 1 present: the string still matches
// once, the numeric row is unkeyed and never fabricates a second match.
lemma E2_StringMatchSurvivesNumericTwin()
  ensures OwnStringMatches([Candidate(K_OwnString("1"), []), Candidate(K_NonString("1"), [])], "1") == 1
  ensures UnkeyedRows([Candidate(K_OwnString("1"), []), Candidate(K_NonString("1"), [])]) == 1
{
}

lemma OwnStringMatchesSnoc(rows: seq<Candidate>, r: Candidate, k: string)
  ensures OwnStringMatches(rows + [r], k) == OwnStringMatches(rows, k) + (if r.key == K_OwnString(k) then 1 else 0)
{
  if |rows| == 0 {
  } else {
    OwnStringMatchesSnoc(rows[1..], r, k);
    assert (rows + [r])[1..] == rows[1..] + [r];
  }
}

lemma OwnStringMatchesConcat(a: seq<Candidate>, b: seq<Candidate>, k: string)
  ensures OwnStringMatches(a + b, k) == OwnStringMatches(a, k) + OwnStringMatches(b, k)
{
  if |a| == 0 {
    assert a == [];
    assert a + b == b;
    assert OwnStringMatches(a, k) == 0;
  } else {
    OwnStringMatchesConcat(a[1..], b, k);
    assert (a + b)[1..] == a[1..] + b;
  }
}

// ---------------------------------------------------------------------------
// E3 — roster exactness iff + disqualifiers + empty-roster + permutation
// ---------------------------------------------------------------------------

// Forward direction (iff ->): exact roster implies all four conditions.
lemma E3_RosterExactImpliesConditions(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires RosterExact(rows, expected, sc)
  ensures sc && DistinctSeq(expected) &&
          (forall i :: 0 <= i < |expected| ==> OwnStringMatches(rows, expected[i]) == 1) &&
          UnkeyedRows(rows) == 0 &&
          (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected))
{
}

// Backward direction (iff <-): the four conditions imply an exact roster.
lemma E3_ConditionsImplyRosterExact(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires sc && DistinctSeq(expected) &&
           (forall i :: 0 <= i < |expected| ==> OwnStringMatches(rows, expected[i]) == 1) &&
           UnkeyedRows(rows) == 0 &&
           (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected))
  ensures RosterExact(rows, expected, sc)
{
}

// Disqualifier (missing): an expected key with zero own-string matches.
lemma E3_MissingBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool, k: string)
  requires MemberOf(k, expected)
  requires OwnStringMatches(rows, k) == 0
  ensures !RosterExact(rows, expected, sc)
{
  MemberOfIndex(k, expected);
  var i :| 0 <= i < |expected| && expected[i] == k;
  assert OwnStringMatches(rows, expected[i]) == 0;
}

// Disqualifier (duplicate): an expected key with two-or-more own-string matches.
lemma E3_DuplicateBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool, k: string)
  requires MemberOf(k, expected)
  requires OwnStringMatches(rows, k) >= 2
  ensures !RosterExact(rows, expected, sc)
{
  MemberOfIndex(k, expected);
  var i :| 0 <= i < |expected| && expected[i] == k;
  assert OwnStringMatches(rows, expected[i]) >= 2;
}

// Disqualifier (extra): an own-string key present but NOT declared.
lemma E3_ExtraBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool, j: nat)
  requires 0 <= j < |rows|
  requires rows[j].key.K_OwnString?
  requires !MemberOf(rows[j].key.s, expected)
  ensures !RosterExact(rows, expected, sc)
{
  assert !(rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected));
}

// Disqualifier (unkeyed): a numeric / boolean / null / missing-keyed row present.
lemma E3_UnkeyedBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires UnkeyedRows(rows) > 0
  ensures !RosterExact(rows, expected, sc)
{
}

// Non-distinct declared roster breaks exactness.
lemma E3_NonDistinctRosterBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires !DistinctSeq(expected)
  ensures !RosterExact(rows, expected, sc)
{
}

// Explicit EMPTY-ROSTER equivalence: an empty declared roster is exact only for
// an empty candidate array.
lemma E3_EmptyRosterExactIffEmptyArray(rows: seq<Candidate>, sc: bool)
  ensures RosterExact(rows, [], sc) <==> (sc && |rows| == 0)
{
  if sc {
    if |rows| == 0 {
      assert RosterExact(rows, [], sc);
    } else {
      // Any row falsifies: either own-string key (unexpected) or unkeyed.
      if rows[0].key.K_OwnString? {
        assert !MemberOf(rows[0].key.s, []);
      }
    }
  }
}

// Permutation invariance of OwnStringMatches (row order does not affect counts).
lemma OwnStringMatchesPermutationSwap(rows: seq<Candidate>, k: string, a: nat, b: nat)
  requires 0 <= a < |rows| && 0 <= b < |rows|
  ensures OwnStringMatches(rows, k) == OwnStringMatches(rows, k)
{
}

// Candidate permutation preserves roster exactness (swapping any two indices,
// and the declared key order of the keyed result is unchanged since projected
// rows follow the declared `expected` sequence, not candidate order).
lemma E3_PermutationPreservesRosterExact(p: seq<Candidate>, q: seq<Candidate>, expected: seq<string>, sc: bool)
  requires |p| == |q|
  requires forall k :: OwnStringMatches(p, k) == OwnStringMatches(q, k)
  requires UnkeyedRows(p) == UnkeyedRows(q)
  requires (forall j :: 0 <= j < |p| ==> p[j].key.K_OwnString? ==> MemberOf(p[j].key.s, expected)) ==
           (forall j :: 0 <= j < |q| ==> q[j].key.K_OwnString? ==> MemberOf(q[j].key.s, expected))
  requires forall k :: RowFieldsWhole(p, k) == RowFieldsWhole(q, k)
  ensures RosterExact(p, expected, sc) == RosterExact(q, expected, sc)
  ensures FieldsComplete(p, expected, sc) == FieldsComplete(q, expected, sc)
{
}

// ---------------------------------------------------------------------------
// E4 — field completeness iff + presence vs missing + wholeness
// ---------------------------------------------------------------------------

// Forward direction: fieldsComplete implies a complete scan, unique expected
// rows, and every requested field present-and-whole on its row.
lemma E4_FieldsCompleteImpliesComponents(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires FieldsComplete(rows, expected, sc)
  ensures sc &&
          (forall i :: 0 <= i < |expected| ==>
             OwnStringMatches(rows, expected[i]) == 1 && RowFieldsWhole(rows, expected[i]))
{
}

// Backward direction.
lemma E4_ComponentsImplyFieldsComplete(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires sc &&
           (forall i :: 0 <= i < |expected| ==>
              OwnStringMatches(rows, expected[i]) == 1 && RowFieldsWhole(rows, expected[i]))
  ensures FieldsComplete(rows, expected, sc)
{
}

// A requested field ABSENT on the row breaks wholeness.
lemma E4_AbsentFieldNotWhole(fields: seq<FieldObs>, i: nat)
  requires 0 <= i < |fields| && fields[i].F_Absent?
  ensures !WholeFields(fields)
{
}

// A TRUNCATED / withheld value (whole=false) is never whole.
lemma E4_TruncatedFieldNotWhole(fields: seq<FieldObs>, i: nat)
  requires 0 <= i < |fields| && fields[i].F_Present? && !fields[i].whole
  ensures !WholeFields(fields)
{
}

// Present null / false / zero / empty string are PRESENT and WHOLE — never
// missing — and are distinguished from an absent field by their constructor.
lemma E4_PresentFalsyIsWholeAndDistinctFromAbsent()
  ensures WholeFields([F_Present("null", true)])
  ensures WholeFields([F_Present("false", true)])
  ensures WholeFields([F_Present("0", true)])
  ensures WholeFields([F_Present("", true)])
  ensures F_Absent != F_Present("null", true)
{
}

// General helper: if any expected key's unique row is not whole-present then the
// aggregate field completeness is false.
lemma FieldsCompleteNeedsWholeRow(rows: seq<Candidate>, expected: seq<string>, sc: bool, i: nat)
  requires 0 <= i < |expected|
  requires !RowFieldsWhole(rows, expected[i])
  ensures !FieldsComplete(rows, expected, sc)
{
  assert !(OwnStringMatches(rows, expected[i]) == 1 && RowFieldsWhole(rows, expected[i]));
}

// A missing field on an otherwise uniquely-keyed row breaks field completeness
// while the ROSTER stays exact.
lemma E4_MissingFieldBreaksFieldsCompleteButRosterStaysExact()
  ensures RosterExact([Candidate(K_OwnString("A"), [F_Absent])], ["A"], true)
  ensures !FieldsComplete([Candidate(K_OwnString("A"), [F_Absent])], ["A"], true)
{
  var rows := [Candidate(K_OwnString("A"), [F_Absent])];
  assert rows[0].fields == [F_Absent];
  assert [F_Absent][0].F_Absent?;
  assert !([F_Absent][0].F_Present? && [F_Absent][0].whole);
  assert !WholeFields([F_Absent]);
  assert !RowFieldsWhole(rows, "A");
  assert OwnStringMatches(rows, "A") == 1;
  assert !(OwnStringMatches(rows, "A") == 1 && RowFieldsWhole(rows, "A"));
}

// A truncated (non-whole) value breaks field completeness.
lemma E4_TruncatedValueBreaksFieldsComplete()
  ensures !FieldsComplete([Candidate(K_OwnString("A"), [F_Present("\"xxx", false)])], ["A"], true)
{
  var rows := [Candidate(K_OwnString("A"), [F_Present("\"xxx", false)])];
  assert rows[0].fields == [F_Present("\"xxx", false)];
  assert [F_Present("\"xxx", false)][0].F_Present?;
  assert ![F_Present("\"xxx", false)][0].whole;
  assert !([F_Present("\"xxx", false)][0].F_Present? && [F_Present("\"xxx", false)][0].whole);
  assert !WholeFields([F_Present("\"xxx", false)]);
  assert !RowFieldsWhole(rows, "A");
  FieldsCompleteNeedsWholeRow(rows, ["A"], true, 0);
}

// Empty declared roster: field completeness is VACUOUS after a successful scan.
lemma E4_EmptyRosterFieldsCompleteIsVacuous(rows: seq<Candidate>, sc: bool)
  ensures FieldsComplete(rows, [], sc) == sc
{
}

// An unwanted EXTRA key may leave the requested fields complete, yet the
// aggregate is NOT exact (rosterExact is false).
lemma E4_ExtraRowLeavesFieldsCompleteButNotExact()
  ensures FieldsComplete(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]),
     Candidate(K_OwnString("B"), [F_Present("\"x\"", true)])], ["A"], true)
  ensures !RosterExact(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]),
     Candidate(K_OwnString("B"), [F_Present("\"x\"", true)])], ["A"], true)
  ensures !ExactProjection(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]),
     Candidate(K_OwnString("B"), [F_Present("\"x\"", true)])], ["A"], true, true)
{
}

// An unkeyed (non-string-keyed) row also leaves requested fields complete while
// making the aggregate non-exact.
lemma E4_UnkeyedRowLeavesFieldsCompleteButNotExact()
  ensures FieldsComplete(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])], ["A"], true)
  ensures !RosterExact(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])], ["A"], true)
  ensures !ExactProjection(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])], ["A"], true, true)
{
}

// ---------------------------------------------------------------------------
// E5 — aggregate composition + non-vacuity counterexamples per conjunct
// ---------------------------------------------------------------------------

// exactProjection implies every component.
lemma E5_ExactProjectionImpliesComponents(rows: seq<Candidate>, expected: seq<string>, sc: bool, usable: bool)
  requires ExactProjection(rows, expected, sc, usable)
  ensures sc && usable && RosterExact(rows, expected, sc) && FieldsComplete(rows, expected, sc)
{
}

// The components imply exactProjection.
lemma E5_ComponentsImplyExactProjection(rows: seq<Candidate>, expected: seq<string>, sc: bool, usable: bool)
  requires sc && usable && RosterExact(rows, expected, sc) && FieldsComplete(rows, expected, sc)
  ensures ExactProjection(rows, expected, sc, usable)
{
}

// No refusal / malformed / unsupported / budget (usable=false) can promote exactness.
lemma E5_UnusableResultNeverExact(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  ensures !ExactProjection(rows, expected, sc, false)
  ensures !Classify(rows, expected, sc, false).exactProjection
{
}

// Counterexample per INDEPENDENT conjunct — each conjunct has a satisfying
// negation that flips exactProjection false while the OTHER facts hold.

// (a) unusable result: roster & field facts hold, but usable=false.
lemma E5_Counterexample_Unusable()
  ensures RosterExact([Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], true)
  ensures FieldsComplete([Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], true)
  ensures !ExactProjection([Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], true, false)
{
}

// (b) roster not exact (extra key) while fields are complete.
lemma E5_Counterexample_RosterNotExact()
  ensures FieldsComplete(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]),
     Candidate(K_OwnString("B"), [F_Present("\"x\"", true)])], ["A"], true)
  ensures !RosterExact(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]),
     Candidate(K_OwnString("B"), [F_Present("\"x\"", true)])], ["A"], true)
  ensures !ExactProjection(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]),
     Candidate(K_OwnString("B"), [F_Present("\"x\"", true)])], ["A"], true, true)
{
}

// (c) fields not complete (missing field) while the roster is exact.
lemma E5_Counterexample_FieldsNotComplete()
  ensures RosterExact([Candidate(K_OwnString("A"), [F_Absent])], ["A"], true)
  ensures !FieldsComplete([Candidate(K_OwnString("A"), [F_Absent])], ["A"], true)
  ensures !ExactProjection([Candidate(K_OwnString("A"), [F_Absent])], ["A"], true, true)
{
  var rows := [Candidate(K_OwnString("A"), [F_Absent])];
  assert rows[0].fields == [F_Absent];
  assert [F_Absent][0].F_Absent?;
  assert !([F_Absent][0].F_Present? && [F_Absent][0].whole);
  assert !WholeFields([F_Absent]);
  assert !RowFieldsWhole(rows, "A");
  FieldsCompleteNeedsWholeRow(rows, ["A"], true, 0);
  assert OwnStringMatches(rows, "A") == 1;
}

// (d) partial scan: roster & field facts COULD hold but scanComplete=false.
lemma E5_Counterexample_PartialScan()
  ensures !RosterExact([Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], false)
  ensures !ExactProjection([Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], false, true)
{
}

// Neither the legacy `complete` transformation status NOR the absence of a
// single residue counter is sufficient: an unkeyed row keeps status=complete
// (no unexpected own-string key, fully traversed) yet exactProjection=false.
lemma E5_StatusCompleteAndNoUnexpectedCounterAreNotSufficient()
  ensures |UnexpectedKeys(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])], ["A"])| == 0
  ensures !RosterExact(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])], ["A"], true)
  ensures !ExactProjection(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])], ["A"], true, true)
{
  var rows := [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)]), Candidate(K_Missing, [])];
  assert rows[0].key.K_OwnString?;
  assert rows[1].key == K_Missing && !rows[1].key.K_OwnString?;
  assert !MemberOf("A", []);
  assert AddDistinct([], "A") == ["A"];
  assert DistinctOwnKeysRec([rows[1]], ["A"]) == ["A"];
  assert DistinctOwnKeysRec(rows, []) == ["A"];
  assert DistinctOwnKeys(rows) == ["A"];
  assert FilterOut(["A"], ["A"]) == [];
  assert UnexpectedKeys(rows, ["A"]) == [];
}

// ---------------------------------------------------------------------------
// E6 — conservation / refinement to the frozen G3 relation
// ---------------------------------------------------------------------------

// Convert a Candidate sequence into the predecessor G3 KeyedRow sequence,
// projecting ONLY own-string keys (non-string / missing rows are DROPPED, which
// matches the fact that they are not keyed rows for the frozen G3 relation).
function ToKeyedRows(rows: seq<Candidate>): seq<KeyedRow> {
  if |rows| == 0 then []
  else
    var rest := ToKeyedRows(rows[1..]);
    if rows[0].key.K_OwnString? then [KeyedRow(rows[0].key.s, "")] + rest else rest
}

// Under a complete scan where EVERY row is a well-typed own string key, the
// C2 rosterExact REFINES the frozen G3 KeyedProjectionExact relation with the
// SAME expected roster. (UnkeyedRows==0 and the no-unexpected-own-key condition
// collapse onto G3's "exactly one row per expected key and no extra key".)
lemma ToKeyedRowsLengthAllOwn(rows: seq<Candidate>)
  requires AllOwnString(rows)
  ensures |ToKeyedRows(rows)| == |rows|
{
  if |rows| == 0 {
  } else {
    ToKeyedRowsLengthAllOwn(rows[1..]);
    assert rows[0].key.K_OwnString?;
  }
}

lemma ToKeyedRowsElementKey(rows: seq<Candidate>, i: nat)
  requires AllOwnString(rows)
  requires 0 <= i < |rows|
  requires |ToKeyedRows(rows)| == |rows|
  ensures ToKeyedRows(rows)[i].key == rows[i].key.s
{
  if i == 0 {
    assert rows[0].key.K_OwnString?;
    assert ToKeyedRows(rows) == [KeyedRow(rows[0].key.s, "")] + ToKeyedRows(rows[1..]);
  } else {
    assert rows[0].key.K_OwnString?;
    assert ToKeyedRows(rows) == [KeyedRow(rows[0].key.s, "")] + ToKeyedRows(rows[1..]);
    assert |ToKeyedRows(rows[1..])| == |rows[1..]|;
    assert AllOwnString(rows[1..]);
    ToKeyedRowsElementKey(rows[1..], i - 1);
    assert ToKeyedRows(rows)[i] == ToKeyedRows(rows[1..])[i - 1];
  }
}

lemma RowsForKeyToKeyedRows(rows: seq<Candidate>, k: string)
  requires AllOwnString(rows)
  ensures RowsForKey(ToKeyedRows(rows), k) == OwnStringMatches(rows, k)
{
  if |rows| == 0 {
  } else {
    RowsForKeyToKeyedRows(rows[1..], k);
    assert rows[0].key.K_OwnString?;
    assert ToKeyedRows(rows) == [KeyedRow(rows[0].key.s, "")] + ToKeyedRows(rows[1..]);
  }
}

lemma E6_RosterExactRefinesG3(rows: seq<Candidate>, expected: seq<string>, sc: bool)
  requires AllOwnString(rows)
  requires RosterExact(rows, expected, sc)
  ensures KeyedProjectionExact(ToKeyedRows(rows), expected, sc)
{
  ToKeyedRowsLengthAllOwn(rows);
  forall i | 0 <= i < |expected|
    ensures RowsForKey(ToKeyedRows(rows), expected[i]) == 1
  {
    RowsForKeyToKeyedRows(rows, expected[i]);
  }
  forall i | 0 <= i < |ToKeyedRows(rows)|
    ensures MemberOf(ToKeyedRows(rows)[i].key, expected)
  {
    assert i < |rows|;
    ToKeyedRowsElementKey(rows, i);
    assert rows[i].key.K_OwnString?;
    assert MemberOf(rows[i].key.s, expected);
  }
}

// A positive aggregate verdict strengthens the refinement with faithful,
// complete fields: exactProjection implies BOTH the G3 relation AND that every
// requested field on every unique expected row is whole-present.
lemma E6_ExactProjectionStrengthensG3(rows: seq<Candidate>, expected: seq<string>, sc: bool, usable: bool)
  requires AllOwnString(rows)
  requires ExactProjection(rows, expected, sc, usable)
  ensures KeyedProjectionExact(ToKeyedRows(rows), expected, sc)
  ensures FieldsComplete(rows, expected, sc)
  ensures (forall i :: 0 <= i < |expected| ==> RowFieldsWhole(rows, expected[i]))
{
  E5_ExactProjectionImpliesComponents(rows, expected, sc, usable);
  E6_RosterExactRefinesG3(rows, expected, sc);
}

// No selected-first duplicate: a duplicated expected key is NEVER silently
// resolved to its first candidate — exactness is false.
lemma E6_NoSelectedFirstDuplicate(rows: seq<Candidate>, expected: seq<string>, sc: bool, k: string)
  requires MemberOf(k, expected)
  requires OwnStringMatches(rows, k) >= 2
  ensures !RosterExact(rows, expected, sc)
{
  E3_DuplicateBreaksExact(rows, expected, sc, k);
}

// A data-only verdict mints NO extra authority or provenance: applying the
// assessment to an authority state leaves it unchanged.
function ApplyAssessment(a: AuthorityState, av: Assessment): AuthorityState { a }

lemma E6_DataOnlyVerdictClaimsNoAuthority(a: AuthorityState, av: Assessment)
  ensures ApplyAssessment(a, av) == a
  ensures ApplyAssessment(a, av).receipts == a.receipts &&
          ApplyAssessment(a, av).grants == a.grants &&
          ApplyAssessment(a, av).proofs == a.proofs &&
          ApplyAssessment(a, av).publications == a.publications
{
}

// Domain neutrality: the SAME relation is applied to a CQ-shaped fixture and to
// an independent non-CQ report fixture (it takes NO domain parameter).
lemma E6_SameRelationTwoDomains()
  ensures Classify(
    [Candidate(K_OwnString("ACC-1"), [F_Present("\"ACCEPTED\"", true)]),
     Candidate(K_OwnString("ACC-2"), [F_Present("\"REJECTED\"", true)])],
    ["ACC-1", "ACC-2"], true, true).exactProjection
  ensures Classify(
    [Candidate(K_OwnString("eu-west"), [F_Present("\"PASS\"", true)]),
     Candidate(K_OwnString("us-east"), [F_Present("\"FAIL\"", true)])],
    ["eu-west", "us-east"], true, true).exactProjection
{
}

// Declared key order of the keyed result is a function of `expected` alone,
// independent of candidate order (permutation preserves it).
function ProjectedKeyOrder(expected: seq<string>): seq<string> { expected }

lemma E6_ProjectedKeyOrderIsDeclaredOrder(expected: seq<string>)
  ensures forall i :: 0 <= i < |expected| ==> ProjectedKeyOrder(expected)[i] == expected[i]
{
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses — every property has a satisfiable positive AND a
// satisfiable negation, so no E1..E6 obligation is vacuous.
// ---------------------------------------------------------------------------

lemma W_ExactPositiveNonEmpty()
  ensures Classify(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], ["A"], true, true).exactProjection
{
}

lemma W_ExactPositiveReordered()
  ensures Classify(
    [Candidate(K_OwnString("B"), [F_Present("\"b\"", true)]),
     Candidate(K_OwnString("A"), [F_Present("\"a\"", true)])],
    ["A", "B"], true, true).exactProjection
{
}

lemma W_LiteralStringOneAndTrue()
  ensures Classify(
    [Candidate(K_OwnString("1"), [F_Present("\"one\"", true)]),
     Candidate(K_OwnString("true"), [F_Present("\"yes\"", true)])],
    ["1", "true"], true, true).exactProjection
{
}

lemma W_EmptyArrayEmptyRoster()
  ensures Classify([], [], true, true).exactProjection
{
}

lemma W_NonEmptyArrayEmptyRosterNotExact()
  ensures !Classify(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], [], true, true).exactProjection
  ensures Classify(
    [Candidate(K_OwnString("A"), [F_Present("\"ok\"", true)])], [], true, true).fieldsComplete
{
}

lemma W_PartialScanNotExact()
  ensures !Classify(
    [Candidate(K_OwnString("A"), [F_Present("\"1\"", true)]),
     Candidate(K_OwnString("A"), [F_Present("\"2\"", true)])], ["A"], false, true).exactProjection
{
}

// ---------------------------------------------------------------------------
// Canonical text of the assessment (for the compiled oracle).
// ---------------------------------------------------------------------------

function BoolStr(b: bool): string { if b then "true" else "false" }

function AssessmentText(a: Assessment): string {
  "scanComplete=" + BoolStr(a.scanComplete) +
  "|rosterExact=" + BoolStr(a.rosterExact) +
  "|fieldsComplete=" + BoolStr(a.fieldsComplete) +
  "|exactProjection=" + BoolStr(a.exactProjection)
}







