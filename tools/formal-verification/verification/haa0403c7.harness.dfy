// ACT-CLINEMM-HAA-04-03-C7 — EXECUTABLE CROSS-CHECK HARNESS.
// Proves nothing. It EXECUTES the VERIFIED C7 model over a bounded
// deterministic corpus and prints canonical rows so the TS correspondence
// runner can compare the REAL production seam
// (`observePreparationAttribution` / `observeSubmittedRequestLineage` in
// sdk/packages/core/src/observability/context-economics-preparation-capture.ts)
// against the model decisions.
//
// Translate:
//   dafny translate js --include-runtime haa0403c7.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0403c7.submission-lineage-authority.dfy"

function RelName(r: FinalRelation): string {
  match r
  case REqual => "equal"
  case RDiffers => "differs"
  case RUnknown => "unknown"
}

function SurfaceName(s: Surface): string {
  match s
  case SEqual => "equal"
  case SAppend => "append"
  case SReplaced => "replaced"
  case SUnknown => "unknown"
}

function SeriesName(c: SeriesClass): string {
  match c
  case FirstObservation => "first-observation"
  case RetrySameSurface => "retry-same-surface"
  case FreshIdenticalSurface => "fresh-identical-surface"
  case FreshAppend => "fresh-append"
  case SurfaceReplaced => "surface-replaced"
  case ScopeChanged => "scope-changed"
  case Conflict => "conflict"
  case UnknownClass => "unknown"
}

function PredName(p: PredecessorPresence): string {
  match p
  case PredecessorObserved => "observed"
  case PredecessorNone => "none"
  case PredecessorUnknown => "unknown"
}

function IdName(i: LogicalIdentityRelation): string {
  match i
  case IdentitySame => "same"
  case IdentityDistinct => "distinct"
  case IdentityUnknown => "unknown"
}

function ScopeName(s: ScopeComparability): string {
  match s
  case Compatible => "compatible"
  case Changed => "changed"
  case ScopeUnknown => "unknown"
}

// A canonical string code for one abstract representation fact. The TS runner
// builds the SAME code from the real production input it supplies.
//   A                          absent evidence
//   p:<fingerprint>            partial (fingerprint only, no kind/version)
//   c:<fp>:<kind>:<version>    complete comparable evidence
function RepCode(r: RepresentationFact): string {
  match r
  case RepAbsent => "A"
  case RepPartial(fp) => "p:" + fp
  case RepComplete(fp, repr, v) =>
    if v == 1 then "c:" + fp + ":" + repr + ":1"
    else if v == 2 then "c:" + fp + ":" + repr + ":2"
    else "c:" + fp + ":" + repr + ":9"
}

function AllReps(): seq<RepresentationFact> {
  [
    RepAbsent,
    RepPartial("x"),
    RepComplete("x", "final", 1),
    RepComplete("y", "final", 1),
    RepComplete("x", "final", 2),
    RepComplete("x", "other", 1)
  ]
}

function PrevReps(): seq<RepresentationFact> {
  [
    RepComplete("x", "final", 1),
    RepComplete("y", "final", 1),
    RepComplete("x", "final", 2),
    RepPartial("x")
  ]
}

function CurReps(): seq<RepresentationFact> {
  [
    RepComplete("x", "final", 1),
    RepComplete("y", "final", 1),
    RepComplete("x", "final", 2),
    RepPartial("x"),
    RepAbsent
  ]
}

// REL family — the whole FINAL representation equality relation over every
// pair of the six abstract representation facts (36 rows).
method EnumRel() {
  var reps := AllReps();
  var i: nat := 0;
  while i < |reps| {
    var j: nat := 0;
    while j < |reps| {
      var rel := CompareFinalRepresentation(reps[i], reps[j]);
      print "REL|", RepCode(reps[i]), "|", RepCode(reps[j]), "|", RelName(rel), "\n";
      j := j + 1;
    }
    i := i + 1;
  }
}

function BindingOk(): BindingFacts {
  BindingFacts(true, true, true, PendingFound, false, false, false, false)
}

// LINEAGE family — the SUBMITTED-lineage transition over the reachable
// production states:
//   N  no submitted history (predecessor none)
//   L  history LOST (evicted scratch: predecessor unknown)
//   H  observed submitted history with scope UNKNOWN (the real partial producer)
//   HX observed submitted history with scope CHANGED (known model boundary)
method PrintLineage(
  stateTag: string,
  history: LineageScratch,
  identity: LogicalIdentityRelation,
  scope: ScopeComparability,
  cur: RepresentationFact
) {
  var step := StepSubmission(BindingOk(), history, identity, scope, cur, "p1");
  print "LINEAGE|", stateTag, "|", RepCode(PreviousRepresentationOf(history)), "|",
    RepCode(cur), "|", ScopeName(scope), "|", IdName(identity), "|",
    PredName(PredecessorOf(history)), "|", SeriesName(step.classification), "|",
    SurfaceName(step.surface), "|", RelName(step.relation), "\n";
}

method EnumLineage() {
  var curs := CurReps();
  var i: nat := 0;
  // N — no submitted history.
  while i < |curs| {
    PrintLineage("N", NoHistory, IdentityUnknown, ScopeUnknown, curs[i]);
    i := i + 1;
  }
  // L — the predecessor scratch was evicted: history is LOST.
  i := 0;
  while i < |curs| {
    PrintLineage("L", HistoryLost, IdentityUnknown, ScopeUnknown, curs[i]);
    i := i + 1;
  }
  // H / HX — observed submitted history, DISTINCT preparation identity.
  var prevs := PrevReps();
  i := 0;
  while i < |prevs| {
    var j: nat := 0;
    while j < |curs| {
      PrintLineage("H", HistoryObserved("p0", prevs[i]), IdentityDistinct, ScopeUnknown, curs[j]);
      PrintLineage("HX", HistoryObserved("p0", prevs[i]), IdentityDistinct, Changed, curs[j]);
      j := j + 1;
    }
    i := i + 1;
  }
}

function BindMask(b: BindingFacts): string {
  var a := if b.sessionEstablished then "T" else "F";
  var c := if b.preparationEstablished then "T" else "F";
  var d := if b.attemptEstablished then "T" else "F";
  var e := if b.pending == PendingFound then "Found" else "Absent";
  var f := if b.scopeConflicts then "T" else "F";
  var g := if b.duplicateAttempt then "T" else "F";
  var h := if b.attemptCapacityFull then "T" else "F";
  var k := if b.alreadySubmitted then "T" else "F";
  a + "," + c + "," + d + "," + e + "," + f + "," + g + "," + h + "," + k
}

method PrintBind(tag: string, b: BindingFacts) {
  print "BIND|", tag, "|", BindMask(b), "|", BindsNewSubmission(b), "\n";
}

// BIND family — the reachable exact-identity binding cases (8 rows).
method EnumBind() {
  PrintBind("b1", BindingFacts(true, true, true, PendingFound, false, false, false, false));
  PrintBind("b2", BindingFacts(true, true, false, PendingFound, false, false, false, false));
  PrintBind("b3", BindingFacts(true, false, true, PendingFound, false, false, false, false));
  PrintBind("b4", BindingFacts(false, true, true, PendingFound, false, false, false, false));
  PrintBind("b5", BindingFacts(true, true, true, PendingAbsent, false, false, false, false));
  PrintBind("b6", BindingFacts(true, true, true, PendingFound, true, false, false, false));
  PrintBind("b7", BindingFacts(true, true, true, PendingFound, false, true, false, true));
  PrintBind("b8", BindingFacts(true, true, true, PendingFound, false, false, false, true));
}

method Main() {
  EnumRel();
  EnumLineage();
  EnumBind();
}
