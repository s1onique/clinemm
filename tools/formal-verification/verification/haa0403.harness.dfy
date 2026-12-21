// ACT-CLINEMM-HAA-04-03 — EXECUTABLE CROSS-CHECK HARNESS (context economics
// attribution). Proves nothing. Executes the VERIFIED E1-E5 decisions over a
// fixed deterministic grid and prints canonical rows so the TS cross-check can
// compare the REAL production functions (deriveTokenAccounting,
// computeStageConservation, classifyRequestSeries, reconciliation).
//
// Translate:
//   dafny translate js --include-runtime haa0403.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0403.context-economics-attribution.dfy"

method PrintMaybe(m: MaybeNat) {
  match m {
    case Absent => print "-";
    case Present(n) => print n;
  }
}

method PrintSem(s: Semantics) {
  match s {
    case SUnavailable => print "unavailable";
    case SIncludes => print "includes";
    case SExcludes => print "excludes";
  }
}

method PrintSurface(s: Surface) {
  match s {
    case SEqual => print "equal";
    case SAppend => print "append";
    case SReplaced => print "replaced";
    case SUnknown => print "unknown";
  }
}

method PrintSeriesClass(c: SeriesClass) {
  match c {
    case FirstObservation => print "first-observation";
    case RetrySameSurface => print "retry-same-surface";
    case FreshIdenticalSurface => print "fresh-identical-surface";
    case FreshAppend => print "fresh-append";
    case SurfaceReplaced => print "surface-replaced";
    case ScopeChanged => print "scope-changed";
    case Conflict => print "conflict";
    case UnknownClass => print "unknown";
  }
}

method PrintEdge(e: StageEdge) {
  match e.status {
    case EExact => { print "exact:"; print e.delta; }
    case EUnknown => { print "unknown"; }
    case EIncompatible => { print "incompatible"; }
  }
}

method PrintRollup(r: RollupOutcome) {
  match r {
    case Exact(t) => { print "exact:"; print t; }
    case Partial(_) => { print "partial"; }
    case ConflictOutcome => { print "conflict"; }
  }
}

method E4Case(sem: Semantics, input: MaybeNat, read: MaybeNat, write: MaybeNat) {
  print "E4|";
  PrintSem(sem);
  print "|";
  PrintMaybe(input);
  print "|";
  PrintMaybe(read);
  print "|";
  PrintMaybe(write);
  print "|T|";
  PrintMaybe(DeriveTotal(sem, input, read, write));
  print "|U|";
  PrintMaybe(DeriveUncached(sem, input, read, write));
  print "|R|";
  if RatioDerivable(sem, input, read, write) { print "1"; } else { print "0"; }
  print "\n";
}

method E4Grid() {
  // includes-cache: total = reported; uncached needs both cache components.
  E4Case(SIncludes, Present(1000), Present(800), Present(100));
  E4Case(SIncludes, Present(1000), Present(800), Absent);
  E4Case(SIncludes, Present(1000), Absent, Present(100));
  E4Case(SIncludes, Present(1000), Present(1200), Present(100)); // contradictory read>total
  E4Case(SIncludes, Present(100), Present(500), Absent); // contradictory read>total
  E4Case(SIncludes, Present(0), Present(0), Present(0));
  // excludes-cache (disjoint): total requires BOTH cache components.
  E4Case(SExcludes, Present(100), Present(50), Present(20));
  E4Case(SExcludes, Present(100), Present(50), Absent);
  E4Case(SExcludes, Present(100), Absent, Present(20));
  E4Case(SExcludes, Present(100), Absent, Absent);
  E4Case(SExcludes, Present(0), Present(0), Present(0));
  // unavailable semantics: no derived values, raw survives.
  E4Case(SUnavailable, Present(100), Present(50), Present(20));
  // input absent: no derived values.
  E4Case(SIncludes, Absent, Present(50), Present(20));
}

method E2Case(id: string, vals: seq<int>) {
  print "E2|", id, "|NET|";
  if |vals| >= 1 {
    print vals[0] - vals[|vals| - 1];
  } else {
    print "-";
  }
  print "|EDGES|";
  var i := 0;
  while i + 1 < |vals|
    invariant 0 <= i <= |vals|
    decreases |vals| - i
  {
    if i > 0 { print ","; }
    print vals[i] - vals[i + 1];
    i := i + 1;
  }
  print "\n";
}

method E2EdgeCase(id: string, a: MaybeNat, b: MaybeNat, compatible: bool) {
  print "E2E|", id, "|";
  PrintEdge(SignedDelta(a, b, compatible));
  print "\n";
}

method E2Grid() {
  E2Case("shrink_1000_900_700_650", [1000, 900, 700, 650]);
  E2Case("growth_100_140_40", [100, 140, 40]);
  E2Case("single_5", [5]);
  E2Case("zero_zero", [0, 0]);
  E2EdgeCase("grow_10_30", Present(10), Present(30), true);
  E2EdgeCase("shrink_30_10", Present(30), Present(10), true);
  E2EdgeCase("absent_left", Absent, Present(30), true);
  E2EdgeCase("absent_right", Present(30), Absent, true);
  E2EdgeCase("incompatible", Present(10), Present(8), false);
}

method E3Case(hasPrev: bool, scopeChanged: bool, sameLogical: bool, surface: Surface) {
  print "E3|";
  if hasPrev { print "1"; } else { print "0"; }
  print "|";
  if scopeChanged { print "1"; } else { print "0"; }
  print "|";
  if sameLogical { print "1"; } else { print "0"; }
  print "|";
  PrintSurface(surface);
  print "|";
  PrintSeriesClass(ClassifySeries(hasPrev, scopeChanged, sameLogical, surface));
  print "\n";
}

method E3Grid() {
  E3Case(false, false, false, SEqual);
  E3Case(true, false, true, SEqual);
  E3Case(true, false, false, SEqual);
  E3Case(true, false, false, SAppend);
  E3Case(true, false, false, SReplaced);
  E3Case(true, false, true, SAppend);
  E3Case(true, false, true, SReplaced);
  E3Case(true, true, true, SEqual);
  E3Case(true, false, false, SUnknown);
  E3Case(true, false, true, SUnknown);
}

method E5Case(id: string, recs: seq<AttemptRec>, complete: bool) {
  print "E5|", id, "|";
  PrintRollup(Rollup(recs, complete));
  print "\n";
}

method E5Grid() {
  E5Case("distinct_complete", [AttemptRec(1, 1, 100), AttemptRec(2, 2, 50)], true);
  E5Case("distinct_incomplete", [AttemptRec(1, 1, 100)], false);
  E5Case("conflict_duplicate", [AttemptRec(1, 1, 100), AttemptRec(2, 1, 200)], true);
  E5Case("identical_duplicate", [AttemptRec(1, 1, 100), AttemptRec(2, 1, 100)], true);
  E5Case("empty_complete", [], true);
  E5Case("equal_usage_distinct_receipt", [AttemptRec(1, 1, 100), AttemptRec(2, 2, 100)], true);
}

method Main() {
  E4Grid();
  E2Grid();
  E3Grid();
  E5Grid();
}