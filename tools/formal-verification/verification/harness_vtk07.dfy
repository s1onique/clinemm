// ACT-CLINEMM-VTK-07 — EXECUTION HARNESS over the GENERATED multi-target
// aggregation authority (`aggregateClassifications`).
//
// NOT the verified algorithm: it includes kernel.dfy (the model mechanically
// translated from the ACTUAL production TypeScript `aggregateClassifications`)
// and only ENUMERATES the frozen correspondence rosters and PRINTS the results.
// It proves nothing.
//
// Sections and cardinalities (frozen in W2 and checked independently by
// gate/caseKeys.ts):
//
//   #PAIRS_TRIPLES   all sequences of length 2 and 3        =    9 + 27 = 36
//   #EXHAUSTIVE      all sequences of length 0 through 8    = 9,841
//   #LONG            deterministic long roster, 6 lengths x 9 patterns = 54
//
// Every row is `inputs|outputs`, so the case KEY is unambiguous and the two
// execution streams can be compared key-by-key.
include "kernel.dfy"

function ClassName(c: EditTargetClassification): string {
  match c
  case inside => "inside"
  case outside => "outside"
  case unavailable => "unavailable"
}

function ClassOfDigit(d: nat): EditTargetClassification {
  if d == 0 then inside else if d == 1 then outside else unavailable
}

function Pow3(n: nat): nat {
  if n == 0 then 1 else 3 * Pow3(n - 1)
}

function SeqOfIdx(n: nat, idx: nat): seq<EditTargetClassification>
  decreases n
{
  if n == 0 then []
  else SeqOfIdx(n - 1, idx / 3) + [ClassOfDigit(idx % 3)]
}

function RestKey(cs: seq<EditTargetClassification>): string
  decreases |cs|
{
  if |cs| == 0 then ""
  else "," + ClassName(cs[0]) + RestKey(cs[1..])
}

function SeqKey(cs: seq<EditTargetClassification>): string
  decreases |cs|
{
  if |cs| == 0 then "EMPTY"
  else ClassName(cs[0]) + RestKey(cs[1..])
}

// The deterministic long-roster pattern. Nine patterns per length:
//   0 homogeneous inside, 1 homogeneous outside, 2 homogeneous unavailable,
//   3 mixed inside/outside alternation, 4 unavailable at first,
//   5 unavailable at middle, 6 unavailable at last,
//   7 repeated [inside, outside, unavailable] block,
//   8 fixed-seed permutation of the repeated block (index map i*5+1 mod L;
//     5 is coprime with every frozen length, so it is a permutation).
function Base3(i: nat): EditTargetClassification {
  if i % 3 == 0 then inside else if i % 3 == 1 then outside else unavailable
}

function RosterClass(kind: nat, i: nat, L: nat): EditTargetClassification {
  if kind == 0 then inside
  else if kind == 1 then outside
  else if kind == 2 then unavailable
  else if kind == 3 then if i % 2 == 0 then inside else outside
  else if kind == 4 then if i == 0 then unavailable else inside
  else if kind == 5 then if L > 0 && i == L / 2 then unavailable else inside
  else if kind == 6 then if L > 0 && i == L - 1 then unavailable else inside
  else if kind == 7 then Base3(i)
  else if L > 0 then Base3((i * 5 + 1) % L) else inside
}

function LenName(L: nat): string {
  if L == 9 then "9"
  else if L == 16 then "16"
  else if L == 64 then "64"
  else if L == 256 then "256"
  else if L == 1024 then "1024"
  else if L == 4096 then "4096"
  else "0"
}

function KindDigit(k: nat): string {
  if k == 0 then "0"
  else if k == 1 then "1"
  else if k == 2 then "2"
  else if k == 3 then "3"
  else if k == 4 then "4"
  else if k == 5 then "5"
  else if k == 6 then "6"
  else if k == 7 then "7"
  else "8"
}

method Main() {
  print "#PAIRS_TRIPLES\n";
  for n := 2 to 4 {
    for idx := 0 to Pow3(n) {
      var s := SeqOfIdx(n, idx);
      print SeqKey(s), "|", ClassName(aggregateClassifications(s)), "\n";
    }
  }
  print "#EXHAUSTIVE\n";
  for n := 0 to 9 {
    for idx := 0 to Pow3(n) {
      var s := SeqOfIdx(n, idx);
      print SeqKey(s), "|", ClassName(aggregateClassifications(s)), "\n";
    }
  }
  print "#LONG\n";
  var lens: seq<nat> := [9, 16, 64, 256, 1024, 4096];
  for li := 0 to |lens| {
    var L := lens[li];
    for ki := 0 to 9 {
      var s := seq(L, (i: nat) => RosterClass(ki, i, L));
      print "L", LenName(L), "-K", KindDigit(ki), "|", ClassName(aggregateClassifications(s)), "\n";
    }
  }
}
