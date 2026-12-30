// ACT-CLINEMM-RCT-01-C2-C1-C5 — COMPILED D3 DECISION-LEVEL ORACLE HARNESS.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. Does NOT alter the R05-A
// contract, the RCT model or the incumbent D1/D2 runner.
//
// The harness reports EXACTLY what the VERIFIED decision procedure selects:
// it calls `Rct01C2C1AffectedReferences.RebudgetNext` (which delegates to the
// verified R05-A `Tdp02C1EvolutionTimelineContract.RebudgetSelection`). No
// type-script port, no expected result hardcoded here, no byte model
// duplicated: the CANDIDATE ADMISSIBILITY RELATION is supplied as FINITE
// EXTERNAL DATA by the independent runner.
//
// This is CONDITIONAL executable correspondence over independently supplied
// finite byte-admissibility facts. No byte-level theorem about the deployed
// TypeScript is claimed here.
//
// Input (after the `--` separator, following the `D3BATCH` sentinel):
//   <rowCount> then, per row, four tokens:
//     <rowKey> <priorityCsv> <prevCsv> <admissibleTable>
//
//   priorityCsv  : ordinals in PRIORITY-WALK order, ',' separated; '-' empty.
//   prevCsv      : the previous emitted domain, ',' separated; '-' empty.
//   admissibleTable:
//       'NONE'  no candidate is admissible (minimum envelope exceeds the cap)
//       '-'     only the EMPTY candidate set is admissible
//       else    ';'-separated candidate ordinal sets, each '-' (empty set) or
//               ','-separated ordinals.
//
// Compile/run: NODE_PATH=<repo>/tools/formal-verification/node_modules \
//              dafny run --target:js rct01c2c1.d3-decision-harness.dfy -- \
//              D3BATCH 1 D3-FIRST 1,2,3 1,2,3 -;2;3
include "rct01c2c1.affected-references.dfy"

module Rct01C2C1D3DecisionHarness {
  import opened Rct01C2C1AffectedReferences

  // ------------------------------------------------------------ text helpers
  function IsDigit(c: char): bool { '0' <= c <= '9' }

  function DigitVal(c: char): nat {
    if c == '0' then 0 else if c == '1' then 1 else if c == '2' then 2
    else if c == '3' then 3 else if c == '4' then 4 else if c == '5' then 5
    else if c == '6' then 6 else if c == '7' then 7 else if c == '8' then 8
    else 9
  }

  function CharOf(n: nat): char {
    if n == 0 then '0' else if n == 1 then '1' else if n == 2 then '2'
    else if n == 3 then '3' else if n == 4 then '4' else if n == 5 then '5'
    else if n == 6 then '6' else if n == 7 then '7' else if n == 8 then '8'
    else '9'
  }

  function NatStr(n: nat): string
    decreases n
  {
    if n < 10 then [CharOf(n)] else NatStr(n / 10) + [CharOf(n % 10)]
  }

  function BoolStr(b: bool): string { if b then "true" else "false" }

  function ParseNatAcc(s: string, i: nat, v: nat): nat
    requires i <= |s|
    decreases |s| - i
  {
    if i == |s| then v
    else if IsDigit(s[i]) then ParseNatAcc(s, i + 1, v * 10 + DigitVal(s[i]))
    else ParseNatAcc(s, i + 1, v)
  }

  function ParseNat(s: string): nat { ParseNatAcc(s, 0, 0) }

  // Split on a single ASCII separator, preserving empty fields.
  function SplitAcc(s: string, sep: char, i: nat, cur: string, acc: seq<string>): seq<string>
    requires i <= |s|
    decreases |s| - i
  {
    if i == |s| then acc + [cur]
    else if s[i] == sep then SplitAcc(s, sep, i + 1, "", acc + [cur])
    else SplitAcc(s, sep, i + 1, cur + [s[i]], acc)
  }

  function SplitOn(s: string, sep: char): seq<string> { SplitAcc(s, sep, 0, "", []) }

  function MapNat(xs: seq<string>): seq<nat>
    decreases |xs|
  {
    if |xs| == 0 then [] else [ParseNat(xs[0])] + MapNat(xs[1..])
  }

  // '-' is the EMPTY ordinal set; anything else is a ',' separated ordinal list.
  function ParseOrdCsv(s: string): seq<nat> {
    if s == "-" then [] else MapNat(SplitOn(s, ','))
  }

  function MapSets(xs: seq<string>): seq<seq<nat>>
    decreases |xs|
  {
    if |xs| == 0 then [] else [ParseOrdCsv(xs[0])] + MapSets(xs[1..])
  }

  // 'NONE' -> no admissible candidate; '-' -> only the empty candidate.
  function ParseTable(t: string): seq<seq<nat>> {
    if t == "NONE" then [] else MapSets(SplitOn(t, ';'))
  }

  function Csv(xs: seq<nat>): string
    decreases |xs|
  {
    if |xs| == 0 then "-"
    else if |xs| == 1 then NatStr(xs[0])
    else NatStr(xs[0]) + "," + Csv(xs[1..])
  }

  // ------------------------------------------------------- decision helpers
  function SetOf(xs: seq<nat>): set<nat> { set x | x in xs :: x }

  function TableSets(t: seq<seq<nat>>): set<set<nat>> { set s | s in t :: SetOf(s) }

  function InsSorted(x: nat, ys: seq<nat>): seq<nat>
    decreases |ys|
  {
    if |ys| == 0 then [x]
    else if x < ys[0] then [x] + ys
    else if x == ys[0] then ys
    else [ys[0]] + InsSorted(x, ys[1..])
  }

  // EXPLICIT canonicalization of the MODEL decision: ascending unique ordinals.
  // The RAW model output is reported separately and never silently repaired.
  function SortUnique(xs: seq<nat>): seq<nat>
    decreases |xs|
  {
    if |xs| == 0 then [] else InsSorted(xs[0], SortUnique(xs[1..]))
  }

  function RawDistinct(xs: seq<nat>): bool { |SetOf(xs)| == |xs| }

  function RawAscending(xs: seq<nat>): bool {
    forall i, j :: 0 <= i < j < |xs| ==> xs[i] < xs[j]
  }

  function AllIn(xs: seq<nat>, allowed: seq<nat>): bool {
    forall x :: x in xs ==> x in allowed
  }

  method Main(args: seq<string>) {
    // The compiled target prefixes the argument vector with the launcher; the
    // batch is taken from the D3BATCH sentinel onwards.
    var at := -1;
    for i := 0 to |args| {
      if args[i] == "D3BATCH" { at := i; }
    }
    var rest: seq<string> := [];
    if 0 <= at && at + 1 <= |args| {
      rest := args[at + 1..];
    }
    if |rest| == 0 {
      print "RCT01C2C1D3_ERROR=missing-batch\n";
      return;
    }
    var declared := ParseNat(rest[0]);
    var p := 1;
    print "RCT01C2C1D3_ROWS_BEGIN\n";
    var produced := 0;
    while p + 4 <= |rest|
      decreases |rest| - p
    {
      var rowKey := rest[p];
      var pri := ParseOrdCsv(rest[p + 1]);
      var prev := ParseOrdCsv(rest[p + 2]);
      var tbl := ParseTable(rest[p + 3]);
      p := p + 4;
      var adm := (c: seq<nat>) => SetOf(c) in TableSets(tbl);
      var raw := RebudgetNext(adm, pri, prev);
      var can := SortUnique(raw);
      print "RCT01C2C1D3;row=", rowKey,
        ";raw=", Csv(raw),
        ";canonical=", Csv(can),
        ";rawDistinct=", BoolStr(RawDistinct(raw)),
        ";rawAscending=", BoolStr(RawAscending(raw)),
        ";subsetOfPrev=", BoolStr(AllIn(can, prev)), "\n";
      produced := produced + 1;
    }
    print "RCT01C2C1D3_DECLARED=", declared, "\n";
    print "RCT01C2C1D3_TOTAL=", produced, "\n";
    print "RCT01C2C1D3_ROWS_END\n";
  }
}
