// ACT-CLINEMM-HAA-04-02-C1 — EXECUTABLE CROSS-CHECK HARNESS (structured).
//
// Proves nothing. Executes the verified structured projection over a fixed
// deterministic case grid and prints canonical rows so the TS cross-check can
// compare the REAL production MessageBuilder output.
//
// Translate:
//   dafny translate js --include-runtime haa0402c1.structured-harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0402c1.composed-structured-projection.dfy"

function EmojiPairs(pairs: nat): seq<nat>
  decreases pairs
{
  if pairs == 0 then []
  else [0xD83D, 0xDE00] + EmojiPairs(pairs - 1)
}

method PrintUnits(cs: seq<nat>) {
  print "[";
  var i := 0;
  while i < |cs|
    invariant 0 <= i <= |cs|
    decreases |cs| - i
  {
    if i > 0 { print ","; }
    print cs[i];
    i := i + 1;
  }
  print "]";
}

method PrintRec(r: SRecord) {
  print "|Q|"; PrintUnits(r.query);
  print "|R|"; PrintUnits(r.resultText);
  print "|E|"; PrintUnits(r.errorText);
  print "|S|"; if r.success { print "1"; } else { print "0"; }
  print "|F|"; PrintUnits(r.factText);
  print "|V|";
  match r.revision {
    case NoRevision => { print "NONE"; }
    case Revision(t) => { PrintUnits(t); }
  }
}

method PrintRecords(p: seq<SRecord>) {
  print "|N|", |p|;
  var i := 0;
  while i < |p|
    invariant 0 <= i <= |p|
    decreases |p| - i
  {
    PrintRec(p[i]);
    i := i + 1;
  }
}

method PrintCase(id: string, rs: seq<SRecord>, cap: nat) {
  print "CASE|", id, "|CAP|", cap;
  match ProjectStructured(rs, cap) {
    case SUnchanged(p) => {
      print "|CLASS|UNCHANGED|COUNT|", CountedOriginal(p);
      PrintRecords(p);
    }
    case SProjected(p) => {
      print "|CLASS|PROJECTED|COUNT|", CountedOriginal(p);
      PrintRecords(p);
    }
    case SRefused => {
      print "|CLASS|REFUSED|COUNT|-1|N|0";
    }
  }
  print "\n";
}

method Main() {
  PrintCase("under_cap", [
    SRecord(Repeat(65, 3), Repeat(66, 20), [], true, [], NoRevision),
    SRecord(Repeat(65, 3), Repeat(66, 20), Repeat(67, 4), false, [], NoRevision)
  ], 500);
  PrintCase("exact_cap", [
    SRecord(Repeat(65, 1), Repeat(66, 5), [], true, [], NoRevision)
  ], 6);
  PrintCase("feasible_empty_slots", [
    SRecord(Repeat(65, 3), Repeat(66, 1000), [], true, [], NoRevision),
    SRecord(Repeat(65, 3), [], [], true, [], NoRevision),
    SRecord(Repeat(65, 5), [], [], true, [], NoRevision),
    SRecord(Repeat(65, 4), [], [], true, [], NoRevision)
  ], 100);
  PrintCase("infeasible_protected", [
    SRecord(Repeat(65, 600), Repeat(66, 1), [], true, [], NoRevision)
  ], 500);
  PrintCase("infeasible_marker", [
    SRecord(Repeat(65, 1), Repeat(66, 60), [], true, [], NoRevision),
    SRecord(Repeat(65, 1), Repeat(66, 60), [], true, [], NoRevision),
    SRecord(Repeat(65, 1), Repeat(66, 60), [], true, [], NoRevision),
    SRecord(Repeat(65, 1), Repeat(66, 60), [], true, [], NoRevision)
  ], 100);
  PrintCase("mixed_success_failure", [
    SRecord(Repeat(65, 4), Repeat(66, 900), [], true, [], NoRevision),
    SRecord(Repeat(65, 5), [], Repeat(67, 900), false, [], NoRevision)
  ], 500);
  PrintCase("revision_unchanged", [
    SRecord(Repeat(65, 2), Repeat(66, 5), [], true, Repeat(68, 5), Revision(Repeat(82, 3)))
  ], 500);
  PrintCase("revision_shaped", [
    SRecord(Repeat(65, 2), Repeat(66, 200), [], true, Repeat(68, 5), Revision(Repeat(82, 3)))
  ], 60);
  PrintCase("utf16_emoji", [
    SRecord(Repeat(65, 1), EmojiPairs(30), [], true, [], NoRevision)
  ], 49);
  PrintCase("marker_digit_boundary", [
    SRecord(Repeat(65, 1), Repeat(67, 1000), [], true, [], NoRevision)
  ], 200);
  PrintCase("duplicate_query", [
    SRecord(Repeat(65, 4), Repeat(66, 100), [], true, [], NoRevision),
    SRecord(Repeat(65, 4), Repeat(66, 100), [], true, [], NoRevision)
  ], 100);
  PrintCase("fact_heavy", [
    SRecord(Repeat(65, 1), Repeat(66, 100), [], true, Repeat(68, 4), NoRevision)
  ], 40);
  PrintCase("many_supported", [
    SRecord(Repeat(65, 1), Repeat(66, 40), [], true, [], NoRevision),
    SRecord(Repeat(65, 1), Repeat(66, 40), [], true, [], NoRevision),
    SRecord(Repeat(65, 1), Repeat(66, 40), [], true, [], NoRevision)
  ], 100);
}
