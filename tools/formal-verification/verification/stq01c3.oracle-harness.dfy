// ACT-CLINEMM-STQ-01-C3 — EXECUTABLE ORACLE HARNESS for the bounded changed
// contract model stq01c3.completion-commit-eligibility.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE for this file.
//
// It ENUMERATES the complete closed domain and prints ONE keyed line per row.
// Every line is computed by the VERIFIED model functions `Decide` and `Release`;
// NO expected result is hardcoded here and the denominator is derived from
// actual execution.
//
// Compile (runtime-included, byte-identical rebuild):
//   dafny translate js --include-runtime --output <out> stq01c3.oracle-harness.dfy
// Run:
//   NODE_PATH=<tools/formal-verification/node_modules> bun <out>.js
include "stq01c3.completion-commit-eligibility.dfy"

function OTag(o: Outcome): string {
  match o
  case AcceptedSuccess => "accepted_success"
  case AcceptedNonSuccess => "accepted_non_success"
  case Unestablished => "unestablished"
}
function OccTag(x: Occurrence): string {
  match x
  case CurrentOccurrence => "current"
  case ForeignOccurrence => "foreign"
}
function ITag(i: Incumbent): string {
  match i
  case IncumbentEligible => "eligible"
  case IncumbentHeld => "held"
  case IncumbentDenied => "denied"
}
function STag(s: Site): string {
  match s
  case DirectSite => "direct"
  case DeferredSite => "deferred"
}
function DTag(d: Decision): string {
  match d
  case CommitSuccess => "commit_success"
  case WithholdResumable => "withhold_resumable"
  case HoldDeferred => "hold_deferred"
  case DenyUnqualified => "deny_unqualified"
}
function MTag(m: Marker): string {
  match m
  case MarkerAbsent => "absent"
  case MarkerForThisOccurrence => "this_occurrence"
  case MarkerForAnotherOccurrence => "another_occurrence"
}
function RTag(r: ReleaseDecision): string {
  match r
  case ReleaseNoMarker => "no_marker"
  case ReleaseWithhold => "withhold"
  case ReleaseCommit => "commit"
}

method Main() {
  var os: seq<Outcome> := [AcceptedSuccess, AcceptedNonSuccess, Unestablished];
  var occs: seq<Occurrence> := [CurrentOccurrence, ForeignOccurrence];
  var incs: seq<Incumbent> := [IncumbentEligible, IncumbentHeld, IncumbentDenied];
  var sites: seq<Site> := [DirectSite, DeferredSite];
  var marks: seq<Marker> := [MarkerAbsent, MarkerForThisOccurrence, MarkerForAnotherOccurrence];
  var decisionCount := 0;
  var releaseCount := 0;
  print "STQ01C3_ROWS_BEGIN\n";
  for a := 0 to |os| {
    for b := 0 to |occs| {
      for c := 0 to |incs| {
        for d := 0 to |sites| {
          var dec := Decide(os[a], occs[b], incs[c], sites[d]);
          print "STQ01C3|kind=decision;o=", OTag(os[a]), ";occ=", OccTag(occs[b]),
            ";i=", ITag(incs[c]), ";s=", STag(sites[d]), "|decision=", DTag(dec), "\n";
          decisionCount := decisionCount + 1;
        }
      }
    }
  }
  for a := 0 to |marks| {
    for b := 0 to |os| {
      for c := 0 to |occs| {
        var rel := Release(marks[a], os[b], occs[c]);
        print "STQ01C3|kind=release;m=", MTag(marks[a]), ";o=", OTag(os[b]),
          ";occ=", OccTag(occs[c]), "|release=", RTag(rel), "\n";
        releaseCount := releaseCount + 1;
      }
    }
  }
  print "STQ01C3_DECISIONS=", decisionCount, "\n";
  print "STQ01C3_RELEASES=", releaseCount, "\n";
  print "STQ01C3_TOTAL=", decisionCount + releaseCount, "\n";
  print "STQ01C3_ROWS_END\n";
}
