// ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — Q04/Q05
// EXECUTION HARNESS over the COMPOSED model (regenerated VTK-04 model +
// regenerated VTK-07 model + vtk07.composition-lemmas.dfy).
//
// NOT the verified algorithm: the gate copies the composed model to
// `kernel.dfy` and runs THIS file against THAT copy (`include "kernel.dfy"`).
// It only ENUMERATES the frozen Q04/Q05 rosters and PRINTS the results; it
// proves nothing. The executed definitions ARE the composed ones
// (`aggregateClassifications`, `evaluateEditAutoApproval`, `ComposedDecision`,
// `Join`, `Rank`), never a copy.
//
// Row format: `inputs|outputs`. The KEY is the input half and MUST NOT contain
// a `|`; the composite key separator is `;`.
//
// Sections and cardinalities (frozen; re-constructed INDEPENDENTLY in
// gate/caseKeys.ts):
//   #Q04_CONCAT_NONEMPTY      7 x 7                       = 49
//   #Q04_CONCAT_EMPTY         7 + 7 + 1                   = 15
//   #Q04_PERMUTATION          4 sequences of length >= 2  =  4
//   #Q04_INSERT_EXISTING      7                           =  7
//   #Q04_REPEAT               7                           =  7
//   #Q04_APPEND_NONEMPTY      7 x 3                       = 21
//   #Q04_REPLACE_GREATER      6                           =  6
//   #Q04_FALSE_LAWS           3 + 2                       =  5
//   #Q05_POLICY               4 settings x 8 populations  = 32
//   TOTAL                                                 = 146
include "kernel.dfy"

function ClassName(c: EditTargetClassification): string {
  match c
  case inside => "inside"
  case outside => "outside"
  case unavailable => "unavailable"
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function DecisionName(d: EditApprovalDecision): string {
  match d
  case allow => "allow"
  case ask(reason) => "ask:" + reason
}

function RestKey(cs: seq<EditTargetClassification>): string
  decreases |cs|
{
  if |cs| == 0 then "" else "," + ClassName(cs[0]) + RestKey(cs[1..])
}

function SeqKey(cs: seq<EditTargetClassification>): string
  decreases |cs|
{
  if |cs| == 0 then "EMPTY" else ClassName(cs[0]) + RestKey(cs[1..])
}

// The 7 frozen representative Q04 sequences.
function SeqOf(idx: nat): seq<EditTargetClassification> {
  if idx == 0 then [inside]
  else if idx == 1 then [outside]
  else if idx == 2 then [unavailable]
  else if idx == 3 then [inside, outside]
  else if idx == 4 then [inside, unavailable]
  else if idx == 5 then [outside, unavailable]
  else [inside, outside, unavailable]
}

// The 8 frozen Q05 populations (EMPTY + 3 single + 3 mixed + the triple).
function PopOf(idx: nat): seq<EditTargetClassification> {
  if idx == 0 then []
  else if idx == 1 then [inside]
  else if idx == 2 then [outside]
  else if idx == 3 then [unavailable]
  else if idx == 4 then [inside, outside]
  else if idx == 5 then [inside, unavailable]
  else if idx == 6 then [outside, unavailable]
  else [inside, outside, unavailable]
}

function Reverse(s: seq<EditTargetClassification>): seq<EditTargetClassification>
  decreases |s|
{
  if |s| <= 1 then s else Reverse(s[1..]) + [s[0]]
}

// The 6 frozen REPLACE_GREATER cases: (base, index, replacement class where
// Rank(replacement) > Rank(base[index])).
function ReplaceBase(idx: nat): seq<EditTargetClassification> {
  if idx == 0 then [inside]
  else if idx == 1 then [inside]
  else if idx == 2 then [outside]
  else if idx == 3 then [inside, outside]
  else if idx == 4 then [inside, outside]
  else [inside, outside, unavailable]
}

function ReplaceIndex(idx: nat): nat {
  if idx == 5 then 1 else 0
}

function ReplaceClass(idx: nat): EditTargetClassification {
  if idx == 0 then outside
  else if idx == 1 then unavailable
  else if idx == 2 then unavailable
  else if idx == 3 then outside
  else unavailable
}

function IndexName(i: nat): string {
  if i == 0 then "0" else if i == 1 then "1" else "2"
}

// The 3 sequences for which the UNRESTRICTED empty-chunk identity claim
// `agg([] ++ b) == Join(agg([]), agg(b))` is FALSE (for b = [unavailable] it
// happens to hold, so that case is NOT a falsity witness and is excluded).
function FalseIdentitySeqOf(idx: nat): seq<EditTargetClassification> {
  if idx == 0 then [inside]
  else if idx == 1 then [outside]
  else [inside, outside]
}

method Main() {
  // ---------------------------------------------------------- Q04 concat
  print "#Q04_CONCAT_NONEMPTY\n";
  for ia := 0 to 7 {
    for ib := 0 to 7 {
      var a := SeqOf(ia);
      var b := SeqOf(ib);
      print "CONCAT_NONEMPTY:", SeqKey(a), ";", SeqKey(b), "|",
            ClassName(aggregateClassifications(a + b)), "\n";
    }
  }

  print "#Q04_CONCAT_EMPTY\n";
  for ib := 0 to 7 {
    var b := SeqOf(ib);
    print "CONCAT_EMPTY_LEFT:", SeqKey(b), "|",
          ClassName(aggregateClassifications([] + b)), "\n";
  }
  for ia := 0 to 7 {
    var a := SeqOf(ia);
    print "CONCAT_EMPTY_RIGHT:", SeqKey(a), "|",
          ClassName(aggregateClassifications(a + [])), "\n";
  }
  print "CONCAT_EMPTY_BOTH|", ClassName(aggregateClassifications([] + [])), "\n";

  print "#Q04_PERMUTATION\n";
  for i := 3 to 7 {
    var s := SeqOf(i);
    print "PERMUTATION:", SeqKey(s), "|",
          ClassName(aggregateClassifications(Reverse(s))), "\n";
  }

  print "#Q04_INSERT_EXISTING\n";
  for i := 0 to 7 {
    var s := SeqOf(i);
    var c := s[0];
    print "INSERT_EXISTING:", SeqKey(s), ";", ClassName(c), "|",
          ClassName(aggregateClassifications([c] + s)), "\n";
  }

  print "#Q04_REPEAT\n";
  for i := 0 to 7 {
    var s := SeqOf(i);
    print "REPEAT:", SeqKey(s), "|",
          ClassName(aggregateClassifications(s + s)), "\n";
  }

  print "#Q04_APPEND_NONEMPTY\n";
  var classes: seq<EditTargetClassification> := [inside, outside, unavailable];
  for i := 0 to 7 {
    var s := SeqOf(i);
    for k := 0 to 3 {
      var c := classes[k];
      print "APPEND_NONEMPTY:", SeqKey(s), ";", ClassName(c), "|",
            ClassName(aggregateClassifications(s + [c])), "\n";
    }
  }

  print "#Q04_REPLACE_GREATER\n";
  for i := 0 to 6 {
    var base := ReplaceBase(i);
    var idx := ReplaceIndex(i);
    var c := ReplaceClass(i);
    print "REPLACE_GREATER:", SeqKey(base), "@", IndexName(idx), "->", ClassName(c), "|",
          ClassName(aggregateClassifications(base[idx := c])), "\n";
  }

  // ------------------------------------------- Q04 FALSE mathematical laws
  // These witness that two UNRESTRICTED claims are FALSE; the values below are
  // the OBSERVED equality truth values (expected "false").
  print "#Q04_FALSE_LAWS\n";
  for i := 0 to 3 {
    var s := FalseIdentitySeqOf(i);
    var holds := aggregateClassifications([] + s) == Join(aggregateClassifications([]), aggregateClassifications(s));
    print "FALSE_EMPTY_IDENTITY:", SeqKey(s), "|", BoolName(holds), "\n";
  }
  var monoClasses: seq<EditTargetClassification> := [inside, outside];
  for k := 0 to 2 {
    var c := monoClasses[k];
    var holds := Rank(aggregateClassifications([] + [c])) >= Rank(aggregateClassifications([]));
    print "FALSE_EMPTY_MONOTONICITY:", ClassName(c), "|", BoolName(holds), "\n";
  }

  // ------------------------------------------------------------- Q05 policy
  print "#Q05_POLICY\n";
  var bools: seq<bool> := [false, true];
  for ef := 0 to 2 {
    for ex := 0 to 2 {
      for p := 0 to 8 {
        var cs := PopOf(p);
        print BoolName(bools[ef]), ",", BoolName(bools[ex]), ",", SeqKey(cs), "|",
              DecisionName(ComposedDecision(bools[ef], bools[ex], cs)), "\n";
      }
    }
  }
}
