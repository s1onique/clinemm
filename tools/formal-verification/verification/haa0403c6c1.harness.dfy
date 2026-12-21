// ACT-CLINEMM-HAA-04-03-C6-C1 — EXECUTABLE CROSS-CHECK HARNESS (scope
// comparability + narrow E3 gate composition). Proves nothing. Executes the
// VERIFIED C6-C1 model over a bounded deterministic corpus and prints canonical
// rows so the TS correspondence runner can compare the REAL production
// functions (`classifyScopeComparability`, `classifyGatedRequestSeries`) and
// the incumbent E3 kernel against them.
//
// Translate:
//   dafny translate js --include-runtime haa0403c6c1.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0403c6c1.scope-comparability.dfy"

function ScopeName(c: ScopeComparability): string {
  if c == Compatible then "compatible"
  else if c == Changed then "changed"
  else "unknown"
}

function PredName(p: PredecessorPresence): string {
  if p == PredecessorObserved then "observed"
  else if p == PredecessorNone then "none"
  else "unknown"
}

function IdName(i: LogicalIdentityRelation): string {
  if i == IdentitySame then "same"
  else if i == IdentityDistinct then "distinct"
  else "unknown"
}

function SurfaceName(s: Surface): string {
  if s == SEqual then "equal"
  else if s == SAppend then "append"
  else if s == SReplaced then "replaced"
  else "unknown"
}

function SeriesName(c: SeriesClass): string {
  if c == FirstObservation then "first-observation"
  else if c == RetrySameSurface then "retry-same-surface"
  else if c == FreshIdenticalSurface then "fresh-identical-surface"
  else if c == FreshAppend then "fresh-append"
  else if c == SurfaceReplaced then "surface-replaced"
  else if c == ScopeChanged then "scope-changed"
  else if c == Conflict then "conflict"
  else "unknown"
}

// One-character frontier token for a dimension fact:
//   '-' absent   'a' "a"   'b' "b"   'c' "c"   'e' ""   'u' Omega   'p' PLACEHOLDER
function TokenFact(c: char): FactValue {
  if c == '-' then FactAbsent
  else if c == 'a' then FactKnown("a")
  else if c == 'b' then FactKnown("b")
  else if c == 'c' then FactKnown("c")
  else if c == 'e' then FactKnown("")
  else if c == 'u' then FactKnown("Ω")
  else if c == 'p' then FactKnown("PLACEHOLDER")
  else FactAbsent
}

// A nine-character code denotes a PRESENT fact object with one token per roster
// dimension, in canonical roster order. Any other code denotes an ABSENT whole
// fact object (`NoFacts`).
function CodeFacts(code: string): ObservedFacts {
  if |code| == 9 then
    Facts(map[
      TaskId := TokenFact(code[0]),
      ModelId := TokenFact(code[1]),
      RequestedProviderId := TokenFact(code[2]),
      ServingProviderId := TokenFact(code[3]),
      ContextEpoch := TokenFact(code[4]),
      ProviderRoute := TokenFact(code[5]),
      RequestFormat := TokenFact(code[6]),
      InstructionsDigest := TokenFact(code[7]),
      ToolSchemaDigest := TokenFact(code[8])
    ])
  else
    NoFacts
}

function ReplaceAt(code: string, i: nat, c: char): string
  requires i < |code|
  ensures |ReplaceAt(code, i, c)| == |code|
{
  code[..i] + [c] + code[i+1..]
}

method PrintScope(leftCode: string, rightCode: string) {
  var cls := Classify(CodeFacts(leftCode), CodeFacts(rightCode));
  print "SCOPE|", leftCode, "|", rightCode, "|", ScopeName(cls), "\n";
}

// Family A — whole objects / empty objects / fully equal / fully differing.
method EnumScopeA() {
  PrintScope("X", "X");
  PrintScope("X", "aaaaaaaaa");
  PrintScope("aaaaaaaaa", "X");
  PrintScope("---------", "---------");
  PrintScope("aaaaaaaaa", "aaaaaaaaa");
  PrintScope("aaaaaaaaa", "bbbbbbbbb");
}
// Family B — each of the nine dimensions independently: left missing, right
// missing, both missing, different equal values, known disagreement.
method EnumScopeB() {
  var base := "aaaaaaaaa";
  var i: nat := 0;
  while i < 9 {
    var leftMissing := ReplaceAt(base, i, '-');
    PrintScope(leftMissing, base);
    PrintScope(base, leftMissing);
    PrintScope(leftMissing, leftMissing);
    var alt := ReplaceAt(base, i, 'c');
    PrintScope(alt, alt);
    var disagreeRight := ReplaceAt(base, i, 'b');
    PrintScope(base, disagreeRight);
    i := i + 1;
  }
}

// Family C — pairwise across dimensions: missing (one-sided and both) vs a known
// disagreement, in BOTH orders (ordered pairs i != j).
method EnumScopeC() {
  var base := "aaaaaaaaa";
  var i: nat := 0;
  while i < 9 {
    var j: nat := 0;
    while j < 9 {
      if i != j {
        var leftMissing := ReplaceAt(base, i, '-');
        var rightChanged := ReplaceAt(base, j, 'b');
        PrintScope(leftMissing, rightChanged);
        var rightBothMissing := ReplaceAt(rightChanged, i, '-');
        PrintScope(leftMissing, rightBothMissing);
      }
      j := j + 1;
    }
    i := i + 1;
  }
}

// Family D — multiple missing dimensions and several changed dimensions.
method EnumScopeD() {
  var base := "aaaaaaaaa";
  var m2 := ReplaceAt(ReplaceAt(base, 1, '-'), 2, '-');
  PrintScope(m2, m2);
  var m5 := ReplaceAt(ReplaceAt(ReplaceAt(ReplaceAt(ReplaceAt(base, 1, '-'), 2, '-'), 3, '-'), 4, '-'), 5, '-');
  PrintScope(m5, m5);
  PrintScope("a--------", "a--------");
  var twoChanged := ReplaceAt(ReplaceAt(base, 1, 'b'), 2, 'b');
  PrintScope(base, twoChanged);
  var threeChanged := ReplaceAt(ReplaceAt(ReplaceAt(base, 3, 'b'), 4, 'b'), 5, 'b');
  PrintScope(base, threeChanged);
}

// Family E — the current partial producer scope (`taskId`, `modelId`,
// `requestedProviderId`) vs a complete fixture scope.
method EnumScopeE() {
  PrintScope("aaa------", "aaa------");
  PrintScope("aaa------", "aab------");
  PrintScope("aab------", "aaa------");
  PrintScope("aaa------", "aaaaaaaaa");
  PrintScope("aaaaaaaaa", "aaa------");
}

// Family F — boundary string values (empty, Unicode, placeholder), empty-vs-
// absent, and the taskId invariant with presence absence.
method EnumScopeF() {
  var base := "aaaaaaaaa";
  PrintScope("eeeeeeeee", "eeeeeeeee");
  PrintScope("uuuuuuuuu", "uuuuuuuuu");
  PrintScope("ppppppppp", "ppppppppp");
  var eAtModel := ReplaceAt(base, 1, 'e');
  PrintScope(eAtModel, "a-aaaaaaa");
  PrintScope(eAtModel, eAtModel);
  PrintScope(eAtModel, base);
  var uAtReq := ReplaceAt(base, 2, 'u');
  PrintScope(uAtReq, base);
  PrintScope(ReplaceAt(base, 0, 'e'), "-aaaaaaaa");
  PrintScope(ReplaceAt(base, 0, 'p'), "-aaaaaaaa");
}
method PrintGate(
  pred: PredecessorPresence,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  surface: Surface
) {
  var cls := GateClassify(pred, identity, scope, surface);
  print "GATE|", PredName(pred), "|", IdName(identity), "|", ScopeName(scope),
    "|", SurfaceName(surface), "|", SeriesName(cls), "\n";
}

// Full pure-gate grid: 3 predecessor states x 3 identity relations x
// 3 scope classes x 4 surface relations = 108 rows.
method EnumGate() {
  var preds: seq<PredecessorPresence> := [PredecessorObserved, PredecessorNone, PredecessorUnknown];
  var ids: seq<LogicalIdentityRelation> := [IdentitySame, IdentityDistinct, IdentityUnknown];
  var scopes: seq<ScopeComparability> := [Compatible, Changed, ScopeUnknown];
  var surfaces: seq<Surface> := [SEqual, SAppend, SReplaced, SUnknown];
  var a: nat := 0;
  while a < |preds| {
    var b: nat := 0;
    while b < |ids| {
      var c: nat := 0;
      while c < |scopes| {
        var d: nat := 0;
        while d < |surfaces| {
          PrintGate(preds[a], ids[b], scopes[c], surfaces[d]);
          d := d + 1;
        }
        c := c + 1;
      }
      b := b + 1;
    }
    a := a + 1;
  }
}

method PrintCompose(
  leftCode: string,
  rightCode: string,
  pred: PredecessorPresence,
  identity: LogicalIdentityRelation,
  surface: Surface
) {
  var scope := Classify(CodeFacts(leftCode), CodeFacts(rightCode));
  var cls := GateClassify(pred, identity, scope, surface);
  print "COMPOSE|", leftCode, "|", rightCode, "|", PredName(pred), "|", IdName(identity),
    "|", SurfaceName(surface), "|", SeriesName(cls), "\n";
}

// Composed grid: 3 representative fact pairs (compatible, changed, unknown)
// x 3 predecessor states x 3 identity relations x 4 surface relations = 108 rows.
method EnumCompose() {
  var pairs: seq<(string, string)> := [
    ("aaaaaaaaa", "aaaaaaaaa"),
    ("baaaaaaaa", "aaaaaaaaa"),
    ("aaa------", "aaa------")
  ];
  var preds: seq<PredecessorPresence> := [PredecessorObserved, PredecessorNone, PredecessorUnknown];
  var ids: seq<LogicalIdentityRelation> := [IdentitySame, IdentityDistinct, IdentityUnknown];
  var surfaces: seq<Surface> := [SEqual, SAppend, SReplaced, SUnknown];
  var k: nat := 0;
  while k < |pairs| {
    var a: nat := 0;
    while a < |preds| {
      var b: nat := 0;
      while b < |ids| {
        var c: nat := 0;
        while c < |surfaces| {
          PrintCompose(pairs[k].0, pairs[k].1, preds[a], ids[b], surfaces[c]);
          c := c + 1;
        }
        b := b + 1;
      }
      a := a + 1;
    }
    k := k + 1;
  }
}

method Main() {
  EnumScopeA();
  EnumScopeB();
  EnumScopeC();
  EnumScopeD();
  EnumScopeE();
  EnumScopeF();
  EnumGate();
  EnumCompose();
}


