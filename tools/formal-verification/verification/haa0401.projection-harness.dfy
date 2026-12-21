// ACT-CLINEMM-HAA-04-01 — EXECUTABLE CROSS-CHECK HARNESS.
//
// Proves nothing. Executes the verified reference projection over a fixed
// deterministic case grid and prints canonical code-unit sequences so the TS
// cross-check can compare the REAL production MessageBuilder output.
//
// Build (verification enabled):
//   dafny translate js tools/formal-verification/verification/haa0401.projection-harness.dfy \
//     -o <dir>/haa0401harness
//   bun <dir>/haa0401harness.js
include "haa0401.shape-invariant-tool-result-projection.dfy"

function RepeatBlock(unit: nat, blockLen: nat, blocks: nat): seq<seq<nat>>
  decreases blocks
{
  if blocks == 0 then []
  else [Repeat(unit, blockLen)] + RepeatBlock(unit, blockLen, blocks - 1)
}

function EmojiPairs(pairs: nat): seq<nat>
  decreases pairs
{
  if pairs == 0 then []
  else [0xD83D, 0xDE00] + EmojiPairs(pairs - 1)
}

function ConcatAll(parts: seq<seq<nat>>): seq<nat>
  decreases |parts|
{
  if |parts| == 0 then []
  else parts[0] + ConcatAll(parts[1..])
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

method PrintOutcome(id: string, content: EligibleContent, cap: nat) {
  var p := ApplyContent(content, cap);
  print "CASE|", id, "|CAP|", cap;
  match p {
    case ContentUnchanged(_, logical) =>
      print "|CLASS|UNCHANGED|OMITTED|-1|TEXT|";
      PrintUnits(logical);
    case ContentTruncated(t, omitted) =>
      print "|CLASS|TRUNCATED|OMITTED|", omitted, "|TEXT|";
      PrintUnits(t);
    case ContentRefused(_) =>
      print "|CLASS|REFUSED|OMITTED|-1|TEXT|";
      PrintUnits(LogicalText(content));
  }
  // C1 composed admission decision on the modeled selected path. Appended after
  // TEXT so the parent CASE row layout (id/cap/class/omitted/text indices) is
  // unchanged; the cross-check reads these trailing fields.
  if MayDispatch(content, cap) {
    print "|ADMIT|true|DISPATCH|DISPATCHED";
  } else {
    print "|ADMIT|false|DISPATCH|NOT_DISPATCHED";
  }
  print "\n";
}

method Main() {
  PrintOutcome("empty_string", StringContent([]), 0);
  PrintOutcome("under_string", StringContent(Repeat(65, 4)), 5);
  PrintOutcome("exact_string", StringContent(Repeat(65, 5)), 5);
  PrintOutcome("over_single_small", StringContent(Repeat(66, 70)), 60);
  PrintOutcome("over_single_split_two",
    StringContent(Repeat(65, 35) + Repeat(90, 35)), 60);
  PrintOutcome("over_blocks_two",
    BlockContent([Repeat(65, 35), Repeat(90, 35)]), 60);
  PrintOutcome("many_small_blocks",
    BlockContent(RepeatBlock(65, 200, 50)), 500);
  PrintOutcome("marker_digit_boundary",
    StringContent(Repeat(67, 1000)), 200);
  PrintOutcome("marker_digit_boundary_large",
    StringContent(Repeat(68, 1500)), 200);
  PrintOutcome("utf16_emoji_boundary",
    StringContent(EmojiPairs(30)), 49);
  PrintOutcome("utf16_non_ascii",
    StringContent(Repeat(0x00E9, 160)), 100);
  PrintOutcome("tiny_cap_refusal", StringContent(Repeat(65, 100)), 10);
  PrintOutcome("default_split_large",
    BlockContent([Repeat(65, 7000), Repeat(90, 7000)]), 8000);
  PrintOutcome("default_single_large",
    StringContent(Repeat(65, 7000) + Repeat(90, 7000)), 8000);
  PrintOutcome("configured_smaller_cap",
    StringContent(Repeat(69, 100)), 45);
  PrintOutcome("many_blocks_mixed_sizes",
    BlockContent([Repeat(65, 1000), Repeat(66, 1), Repeat(67, 2000), Repeat(68, 1)]),
    120);
  PrintOutcome("split_equivalence_string",
    StringContent(ConcatAll([Repeat(65, 35), Repeat(90, 35)])), 60);
}
