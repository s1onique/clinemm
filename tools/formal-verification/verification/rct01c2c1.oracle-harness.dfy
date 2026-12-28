// ACT-CLINEMM-RCT-01-C2-C1-C3 — COMPILED EXECUTABLE ORACLE HARNESS for the
// corrected bounded model rct01c2c1.affected-references.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// Prints ONE keyed line per roster row, computed by the VERIFIED model
// functions. No expected result is hardcoded here. The independent comparator
// (rct01c2c1.formal-verify.ts) constructs the matching production input facts,
// computes the production answer, and rejects missing/extra/duplicate keys or
// any field mismatch.
//
// Compile/run: NODE_PATH=<repo>/tools/formal-verification/node_modules \
//              dafny run --target:js rct01c2c1.oracle-harness.dfy
include "rct01c2c1.affected-references.dfy"

module Rct01C2C1Oracle {
  import opened Rct01C2C1AffectedReferences

  function Digit(n: nat): string {
    if n == 0 then "0" else if n == 1 then "1" else if n == 2 then "2"
    else if n == 3 then "3" else if n == 4 then "4" else if n == 5 then "5"
    else if n == 6 then "6" else if n == 7 then "7" else if n == 8 then "8"
    else "9"
  }

  function NatStr(n: nat): string {
    if n < 10 then Digit(n) else NatStr(n / 10) + Digit(n % 10)
  }

  function Repeat(s: string, n: nat): string {
    if n == 0 then "" else s + Repeat(s, n - 1)
  }

  function BoolStr(b: bool): string { if b then "true" else "false" }

  function JoinIds(xs: seq<Id>): string {
    if |xs| == 0 then "-"
    else if |xs| == 1 then xs[0]
    else xs[0] + "," + JoinIds(xs[1..])
  }

  predicate SubsetOf(prev: seq<nat>, next: seq<nat>) {
    forall x :: x in next ==> x in prev
  }

  predicate PriorOmittedNotRestored(universe: seq<nat>, prev: seq<nat>, next: seq<nat>) {
    forall x :: x in universe && !(x in prev) ==> !(x in next)
  }

  function OmittedOf(universe: seq<nat>, emitted: seq<nat>): nat {
    |OrdSet(universe) - OrdSet(emitted)|
  }

  function VerdictTag(o: RetainOutcome): string {
    match o
    case AcceptedFresh(_) => "fresh"
    case RetainedDuplicate(_) => "duplicate"
    case RetainedConflict(_) => "conflict"
  }

  method D1Row(rowKey: string, raw: seq<Id>) {
    var p := ComposedPartition(raw);
    var r := AdmitIds(Normalize(raw), MaxEventRefs);
    print "RCT01C2C1|D1;row=", rowKey,
      "|distinctKnown=", p.distinctKnown,
      "|admitted=", p.admitted,
      "|omitted=", p.omitted,
      "|unjoinablePositive=", BoolStr(p.unjoinable > 0),
      "|admittedKeyCount=", |r.0|, "\n";
  }

  method D2Row(
    rowKey: string,
    beforeA: int, afterA: int, classA: string, familyA: string, rawA: seq<Id>,
    beforeB: int, afterB: int, classB: string, familyB: string, rawB: seq<Id>
  ) {
    var sA := SummaryOfPopulation(beforeA, afterA, classA, familyA, rawA);
    var sB := SummaryOfPopulation(beforeB, afterB, classB, familyB, rawB);
    var o := Retain(Some(sA), sB);
    print "RCT01C2C1|D2;row=", rowKey,
      "|verdict=", VerdictTag(o),
      "|summaryEqual=", BoolStr(sA == sB),
      "|admittedKeyCount=", |sA.admittedKeys|,
      "|omitted=", sA.omitted, "\n";
  }

  method D3Row(rowKey: string, universe: seq<nat>, prev: seq<nat>, next: seq<nat>) {
    var subset := SubsetOf(prev, next);
    var notRestored := PriorOmittedNotRestored(universe, prev, next);
    var nonIncreasing := |OrdSet(next)| <= |OrdSet(prev)|;
    var omittedMono := OmittedOf(universe, prev) <= OmittedOf(universe, next);
    var conserved := |OrdSet(next)| + OmittedOf(universe, next) == |OrdSet(universe)|;
    print "RCT01C2C1|D3;row=", rowKey,
      "|subset=", BoolStr(subset),
      "|priorOmittedNotRestored=", BoolStr(notRestored),
      "|countNonIncreasing=", BoolStr(nonIncreasing),
      "|omittedNonDecreasing=", BoolStr(omittedMono),
      "|conservation=", BoolStr(conserved), "\n";
  }

  method Main() {
    var count := 0;
    print "RCT01C2C1_ROWS_BEGIN\n";

    // ---- D1: raw supplied population -> composed normalized partition ----
    D1Row("duplicate", ["a", "a"]); count := count + 1;
    D1Row("reordered-duplicate", ["b", "a", "b", "c"]); count := count + 1;
    D1Row("blank", ["", "a"]); count := count + 1;
    D1Row("overlong", [Repeat("x", 129), "a"]); count := count + 1;
    D1Row("astral", ["😀", "a"]); count := count + 1;
    D1Row("astral-duplicate", ["😀", "😀", "a"]); count := count + 1;
    D1Row("nine-distinct",
      ["a", "b", "c", "d", "e", "f", "g", "h", "i"]); count := count + 1;
    D1Row("empty", []); count := count + 1;
    D1Row("reordered", ["e", "d", "c", "b", "a"]); count := count + 1;

    // ---- D2: bounded retained summary equality / conflict ----
    var a8z1: seq<Id> := ["a", "b", "c", "d", "e", "f", "g", "h", "z1"];
    var a8z2: seq<Id> := ["a", "b", "c", "d", "e", "f", "g", "h", "z2"];
    var n8: seq<Id> := ["a", "b", "c", "d", "e", "f", "g", "h"];
    var n9: seq<Id> := ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

    D2Row("hidden-identity", 0, 1, "committed_acknowledged", "decompose_item", a8z1,
      0, 1, "committed_acknowledged", "decompose_item", a8z2); count := count + 1;
    D2Row("same-summary", 0, 1, "committed_acknowledged", "decompose_item", a8z1,
      0, 1, "committed_acknowledged", "decompose_item", a8z1); count := count + 1;
    D2Row("changed-key", 0, 1, "committed_acknowledged", "decompose_item", ["a", "b"],
      0, 1, "committed_acknowledged", "decompose_item", ["a", "c"]); count := count + 1;
    D2Row("changed-count", 0, 1, "committed_acknowledged", "decompose_item", n8,
      0, 1, "committed_acknowledged", "decompose_item", n9); count := count + 1;
    D2Row("changed-endpoint", 0, 1, "committed_acknowledged", "decompose_item", a8z1,
      1, 2, "committed_acknowledged", "decompose_item", a8z1); count := count + 1;
    D2Row("changed-family", 0, 1, "committed_acknowledged", "decompose_item", a8z1,
      0, 1, "committed_acknowledged", "select_item", a8z1); count := count + 1;
    D2Row("changed-class", 0, 1, "committed_acknowledged", "decompose_item", a8z1,
      0, 1, "committed_reconciled", "decompose_item", a8z1); count := count + 1;

    // ---- D3: two-step rebudget relation over the ACTUAL observed ordinals ----
    // Universe = the three retained base events (ordinals 1,2,3). `prev` is the
    // first-pass emitted set; `next` is the second-pass emitted set observed
    // from the real byte-budget boundary.
    D3Row("two-pass-tighter", [1, 2, 3], [1, 2], []); count := count + 1;
    D3Row("two-pass-survive", [1, 2, 3], [1, 2], [1]); count := count + 1;
    D3Row("first-pass-subset", [1, 2, 3], [], [1, 2]); count := count + 1;

    print "RCT01C2C1_TOTAL=", count, "\n";
    print "RCT01C2C1_ROWS_END\n";
  }
}
