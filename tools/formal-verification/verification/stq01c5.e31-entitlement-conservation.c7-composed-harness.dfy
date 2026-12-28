// ACT-CLINEMM-STQ-01-C7 — W1.2 BRANCH-COMPOSED REALIZATION HARNESS for the
// UNCHANGED bounded model stq01c5.e31-entitlement-conservation.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE. The MODEL IS NOT MODIFIED.
//
// WHY A SECOND REALIZATION EXISTS (measured, not assumed)
// The W1.3 comparator drove all 512 corrected keys through the REAL production
// coordinator and found EXACTLY FOUR admission divergences, all on the
// marker_bound branch and all inside the 256-key class the C6 filter had
// excluded. Source cause: the pure Elm kernel is consulted with ONE facts
// snapshot; on the marker_bound branch `consultE31BarrierForFacts` revalidates
// ONLY the marker identity and the owner occurrence (`markerBoundDrifted`) and
// NEVER re-reads the held set. The held-set / entitlement re-read
// (`idsUnchanged`) runs ONLY for `independent_result_drain`.
//
// So the model's single `now` snapshot is an abstraction that composes two
// different real stages per branch:
//   marker_bound : `now.held`, `now.ent`          <- the KERNEL facts snapshot
//                  `now.markerPresent`, `now.markerId`, `now.owner`
//                                                  <- the HOST commit revalidation
//   drain        : `now.held`, `now.ent`          <- the HOST commit re-read
//                  `now.markerPresent`, `now.owner` <- the HOST commit revalidation
//
// This harness realizes THAT composition over the same 512 abstract keys. It
// changes no model predicate and adds no axis: it only instantiates the
// already-defined `now` fields from the stage that really observes them.
include "stq01c5.e31-entitlement-conservation.dfy"

function STag(s: Source): string { if s == MarkerBound then "marker_bound" else "drain" }
function ETag(e: Entitlement): string { if e == EPos then "positive" else "absent" }
function BTag(b: bool): string { if b then "true" else "false" }

function OutcomeTag(o: Outcome): string {
  match o
  case Admit => "admit"
  case DenyStale => "deny_stale"
  case DenyEntitlement => "deny_entitlement"
  case DenyEmptyHeld => "deny_empty_held"
  case DenyGuard => "deny_guard"
}

function RowKey(src: Source, ent: Entitlement, mp: bool, mid: bool, own: bool, heq: bool, ne: bool, dup: bool, cap: bool): string {
  "src=" + STag(src) +
  ";entCap=" + ETag(ent) +
  ";markerPresent=" + BTag(mp) +
  ";markerIdMatch=" + BTag(mid) +
  ";ownerMatch=" + BTag(own) +
  ";heldEqual=" + BTag(heq) +
  ";heldNonEmpty=" + BTag(ne) +
  ";dup=" + BTag(dup) +
  ";capOk=" + BTag(cap)
}

method Main() {
  var srcs: seq<Source> := [MarkerBound, Drain];
  var ents: seq<Entitlement> := [EPos, EAbsent];
  var bools: seq<bool> := [false, true];
  var n: nat := 0;
  var admits: nat := 0;
  var denyStale: nat := 0;
  var denyEnt: nat := 0;
  var denyEmpty: nat := 0;
  var denyGuard: nat := 0;

  print "STQ01C7_E31_COMPOSED_BEGIN\n";
  for si := 0 to 2 {
    for ei := 0 to 2 {
      for mi := 0 to 2 {
        for ii := 0 to 2 {
          for oi := 0 to 2 {
            for hi := 0 to 2 {
              for ni := 0 to 2 {
                for di := 0 to 2 {
                  for ci := 0 to 2 {
                    var src := srcs[si];
                    var entCap := ents[ei];
                    var ne := bools[ni];
                    var capHeld: set<nat> := if entCap == EPos then {1, 2} else {};
                    var cap := Snapshot(src, entCap, src == MarkerBound, 7, 1, capHeld, bools[di], bools[ci]);
                    // The stage that really observes the held set / entitlement:
                    // the pure kernel on marker_bound, the host re-read on drain.
                    var commitHeld: set<nat> := if ne then (if bools[hi] then {1, 2} else {1, 2, 3}) else {};
                    var commitEnt: Entitlement := if ne then EPos else EAbsent;
                    var nowHeld: set<nat> := if src == MarkerBound then cap.held else commitHeld;
                    var nowEnt: Entitlement := if src == MarkerBound then cap.ent else commitEnt;
                    var now := Snapshot(src, nowEnt, bools[mi], (if bools[ii] then 7 else 8), (if bools[oi] then 1 else 2), nowHeld, bools[di], bools[ci]);
                    var o := Decide(cap, now);
                    var tag := OutcomeTag(o);
                    if o == Admit { admits := admits + 1; }
                    else if o == DenyStale { denyStale := denyStale + 1; }
                    else if o == DenyEntitlement { denyEnt := denyEnt + 1; }
                    else if o == DenyEmptyHeld { denyEmpty := denyEmpty + 1; }
                    else { denyGuard := denyGuard + 1; }
                    print "STQ01C7_E31_COMPOSED|", RowKey(src, entCap, bools[mi], bools[ii], bools[oi], bools[hi], bools[ni], bools[di], bools[ci]),
                      "|nowHeldNonEmpty=", BTag(|now.held| > 0),
                      "|nowEnt=", ETag(now.ent),
                      "|outcome=", tag, "\n";
                    n := n + 1;
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  print "STQ01C7_E31_COMPOSED_TOTAL=", n, "\n";
  print "STQ01C7_E31_COMPOSED_ADMIT=", admits, "\n";
  print "STQ01C7_E31_COMPOSED_DENY_STALE=", denyStale, "\n";
  print "STQ01C7_E31_COMPOSED_DENY_ENTITLEMENT=", denyEnt, "\n";
  print "STQ01C7_E31_COMPOSED_DENY_EMPTY_HELD=", denyEmpty, "\n";
  print "STQ01C7_E31_COMPOSED_DENY_GUARD=", denyGuard, "\n";
  print "STQ01C7_E31_COMPOSED_END\n";
}
