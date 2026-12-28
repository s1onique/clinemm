// ACT-CLINEMM-STQ-01-C7 — W1.1 CORRECTED TWO-SNAPSHOT REALIZATION HARNESS for the
// unchanged bounded model stq01c5.e31-entitlement-conservation.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE. The MODEL IS NOT MODIFIED: this
// file only changes how the SAME 512 abstract keys are REALIZED as concrete
// (capture, commit) snapshot pairs, using ONLY fields the model already defines.
//
// THE DEFECT THIS REPAIRS (C5/C6 oracle-harness projection):
// the original `stq01c5.e31-entitlement-conservation.oracle-harness.dfy` builds
//   cap := Snapshot(src, ent, markerPresent, 7, 1, {1,2}, dup, capOk)
// so (i) `cap.held` is ALWAYS `{1,2}` (never empty) and (ii) `cap.ent` and
// `now.ent` are assigned from the SAME `ents[ei]` slot, so the model's own
// capture->commit entitlement transition is never realized. The production
// comparator then treated `heldNonEmpty` (a COMMIT-time fact) as the CAPTURE-time
// entitlement and dropped 256 keys as "structurally impossible".
//
// THE CORRECTED REALIZATION (both assignments are PRODUCTION INVARIANTS, not
// choices): in `sdk-session-event-coordinator.ts` the captured entitlement is
//   entitlementEvidence = (unconsumedOwnedTerminalResultsForC10 > 0 && heldJobIds.length > 0)
//     ? "positive" : "absent_or_unknown"
// so at CAPTURE `entitlement positive <=> captured held set non-empty`; and at
// COMMIT the same two owner-scoped facts are re-read, so commit entitlement
// positive <=> commit held set non-empty. Therefore:
//   cap.held          = {1,2} if entCap == EPos else {}
//   now.held          = non-empty set if heldNonEmpty else {}
//   now.ent           = EPos if heldNonEmpty else EAbsent
//   cap.markerPresent = (src == MarkerBound)   // the capture-time closure
// No new axis is introduced: every key label keeps its original meaning.
//
// Compile: dafny translate js --include-runtime --output <artifact> <this file>
// Run:     bun <artifact>.js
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

  print "STQ01C7_E31_REALIZED_BEGIN\n";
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
                    // CAPTURE snapshot: production invariant — entitlement positive
                    // iff the captured held set is non-empty.
                    var capHeld: set<nat> := if entCap == EPos then {1, 2} else {};
                    var cap := Snapshot(src, entCap, src == MarkerBound, 7, 1, capHeld, bools[di], bools[ci]);
                    // COMMIT snapshot: production invariant — the same owner-scoped
                    // facts are re-read, so commit entitlement positive iff the
                    // commit held set is non-empty.
                    var nowEnt: Entitlement := if ne then EPos else EAbsent;
                    var nowHeld: set<nat> := if ne then (if bools[hi] then {1, 2} else {1, 2, 3}) else {};
                    var now := Snapshot(src, nowEnt, bools[mi], (if bools[ii] then 7 else 8), (if bools[oi] then 1 else 2), nowHeld, bools[di], bools[ci]);
                    var o := Decide(cap, now);
                    var tag := OutcomeTag(o);
                    if o == Admit { admits := admits + 1; }
                    else if o == DenyStale { denyStale := denyStale + 1; }
                    else if o == DenyEntitlement { denyEnt := denyEnt + 1; }
                    else if o == DenyEmptyHeld { denyEmpty := denyEmpty + 1; }
                    else { denyGuard := denyGuard + 1; }
                    // Independently DERIVED snapshot facts of this realization.
                    var capHeldNonEmpty := |cap.held| > 0;
                    var nowHeldNonEmpty := |now.held| > 0;
                    var heldEqualActual := now.held == cap.held;
                    print "STQ01C7_E31_REALIZED|", RowKey(src, entCap, bools[mi], bools[ii], bools[oi], bools[hi], bools[ni], bools[di], bools[ci]),
                      "|capEnt=", ETag(cap.ent),
                      "|nowEnt=", ETag(now.ent),
                      "|capHeldNonEmpty=", BTag(capHeldNonEmpty),
                      "|nowHeldNonEmpty=", BTag(nowHeldNonEmpty),
                      "|heldEqualActual=", BTag(heldEqualActual),
                      "|capMarkerPresent=", BTag(cap.markerPresent),
                      "|nowMarkerPresent=", BTag(now.markerPresent),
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
  print "STQ01C7_E31_REALIZED_TOTAL=", n, "\n";
  print "STQ01C7_E31_REALIZED_ADMIT=", admits, "\n";
  print "STQ01C7_E31_REALIZED_DENY_STALE=", denyStale, "\n";
  print "STQ01C7_E31_REALIZED_DENY_ENTITLEMENT=", denyEnt, "\n";
  print "STQ01C7_E31_REALIZED_DENY_EMPTY_HELD=", denyEmpty, "\n";
  print "STQ01C7_E31_REALIZED_DENY_GUARD=", denyGuard, "\n";
  print "STQ01C7_E31_REALIZED_END\n";
}
