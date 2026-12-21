// ACT-CLINEMM-HAA-04-02-C2 — EXECUTABLE CROSS-CHECK HARNESS (origin-aware late
// byte-budget shaping).
//
// Proves nothing. Executes the VERIFIED late-shape decision over a fixed
// deterministic single-record grid and prints canonical rows so the TS
// cross-check can compare the REAL production MessageBuilder output.
//
// Each case is a single eligible record with query="" and empty tool input so
// that the aggregate byte accounting attributes the whole overflow to the one
// mutable slot (the effective late target equals the configured byte budget T).
//
// Translate:
//   dafny translate js --include-runtime haa0402c2.late-harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0402c2.composed-omission-conservation.dfy"

function EmojiPairs(pairs: nat): seq<nat>
  decreases pairs
{
  if pairs == 0 then [] else [0xD83D, 0xDE00] + EmojiPairs(pairs - 1)
}

function BudgetLiteral(): seq<nat> {
  BudgetPrefix() + [53] + BudgetSuffix() // "...[truncated 5 chars ...]..."
}

lemma Lemma_ProjLen(rs: seq<SRecord>, cap: nat)
  ensures match ProjectStructured(rs, cap)
    case SUnchanged(p) => |p| == |rs|
    case SProjected(p) => |p| == |rs|
    case SRefused => true
{
  if CountedOriginal(rs) <= cap {
    assert ProjectStructured(rs, cap) == SUnchanged(rs);
  } else if ProtectedOf(rs) > cap {
  } else {
    var budget := cap - ProtectedOf(rs);
    var slots := SlotsOf(rs);
    var minTotal := MinimumTotal(slots);
    if budget == 0 || minTotal > budget {
    } else {
      var allocs := AllocFrom(slots, budget - minTotal);
      Lemma_ApplySlotsLen(rs, allocs, 0);
      assert |ApplySlots(rs, allocs)| == |rs|;
    }
  }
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
  print "Q|"; PrintUnits(r.query);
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

method PrintDecision(origin: seq<nat>, current: seq<nat>, maxBytes: nat) {
  match LateProject(origin, |current|, maxBytes) {
    case LateUnchanged(_) => { print "UNCHANGED"; }
    case LateTruncated(_, o) => { print "TRUNCATED:", o; }
    case LateInfeasible => { print "INFEASIBLE"; }
  }
}

method PrintLateCase(
  id: string,
  rs: seq<SRecord>,
  cap: nat,
  T: nat
)
  requires |rs| == 1
{
  print "CASE|", id, "|CAP|", cap, "|T|", T;
  match ProjectStructured(rs, cap) {
    case SRefused => {
      print "|CLASS|REFUSED|DR|REFUSED|DE|REFUSED\n";
    }
    case SUnchanged(ps) => {
      Lemma_ProjLen(rs, cap);
      assert |ps| == 1;
      print "|CLASS|UNCHANGED";
      var qs0 := LateRecord(rs[0], ps[0], T, T);
      print "|PS|"; PrintRec(ps[0]);
      print "|QS|"; PrintRec(qs0);
      print "|DR|"; PrintDecision(rs[0].resultText, ps[0].resultText, T);
      print "|DE|"; PrintDecision(rs[0].errorText, ps[0].errorText, T);
      print "\n";
    }
    case SProjected(ps) => {
      Lemma_ProjLen(rs, cap);
      assert |ps| == 1;
      print "|CLASS|PROJECTED";
      var qs0 := LateRecord(rs[0], ps[0], T, T);
      print "|PS|"; PrintRec(ps[0]);
      print "|QS|"; PrintRec(qs0);
      print "|DR|"; PrintDecision(rs[0].resultText, ps[0].resultText, T);
      print "|DE|"; PrintDecision(rs[0].errorText, ps[0].errorText, T);
      print "\n";
    }
  }
}

method Main() {
  PrintLateCase("feasible_300", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 300);
  PrintLateCase("feasible_200", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 200);
  PrintLateCase("floor_63", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 63);
  PrintLateCase("floor_62", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 62);
  PrintLateCase("tiny_100", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 100);
  PrintLateCase("tiny_30", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 30);
  PrintLateCase("tiny_10", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 10);
  PrintLateCase("under_6000000", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 8000, 6000000);
  PrintLateCase("successive_500", [SRecord([], Repeat(65, 10000), [], true, [], NoRevision)], 8000, 500);
  PrintLateCase("emoji_300", [SRecord([], EmojiPairs(500), [], true, [], NoRevision)], 8000, 300);
  PrintLateCase("emoji_63", [SRecord([], EmojiPairs(500), [], true, [], NoRevision)], 8000, 63);
  PrintLateCase("digit999", [SRecord([], Repeat(65, 999), [], true, [], NoRevision)], 8000, 200);
  PrintLateCase("digit1000", [SRecord([], Repeat(65, 1000), [], true, [], NoRevision)], 8000, 200);
  PrintLateCase("digit1001", [SRecord([], Repeat(65, 1001), [], true, [], NoRevision)], 8000, 200);
  PrintLateCase("literal_marker", [SRecord([], BudgetLiteral(), [], true, [], NoRevision)], 8000, 50);
  PrintLateCase("empty_slot", [SRecord([], [], [], true, [], NoRevision)], 8000, 300);
  PrintLateCase("error_slot", [SRecord([], [], Repeat(69, 1000), false, [], NoRevision)], 8000, 300);
  PrintLateCase("cap_refusal", [SRecord([], Repeat(122, 1000), [], true, [], NoRevision)], 10, 6000000);
}
