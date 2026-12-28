// ACT-CLINEMM-STQ-01-C5 — W3.3 EXECUTABLE ORACLE HARNESS for the bounded model
// stq01c5.e31-entitlement-conservation.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE.
// Enumerates the closed domain (2 source x 2 entitlement x 2 marker-present x
// 2 marker-id-match x 2 owner-match x 2 held-equal x 2 non-empty x 2 dedupe x
// 2 capability = 512 rows). Every row is computed by the VERIFIED model
// function `Decide`; no expected result is hardcoded.
//
// Compile: dafny translate js --include-runtime <this file>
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

  print "STQ01C5_E31_ROWS_BEGIN\n";
  for si := 0 to 2 {
    for ei := 0 to 2 {
      for mi := 0 to 2 {
        for ii := 0 to 2 {
          for oi := 0 to 2 {
            for hi := 0 to 2 {
              for ni := 0 to 2 {
                for di := 0 to 2 {
                  for ci := 0 to 2 {
                    var cap := Snapshot(srcs[si], ents[ei], bools[mi], 7, 1, {1, 2}, bools[di], bools[ci]);
                    var now := Snapshot(srcs[si], ents[ei], bools[mi], (if bools[ii] then 7 else 8), (if bools[oi] then 1 else 2), (if bools[hi] then {1, 2} else {1, 2, 3}), bools[di], bools[ci]);
                    if bools[ni] {
                      now := now.(held := (if bools[hi] then {1, 2} else {1, 2, 3}));
                    } else {
                      now := now.(held := {});
                    }
                    var o := Decide(cap, now);
                    var tag := OutcomeTag(o);
                    if o == Admit { admits := admits + 1; }
                    else if o == DenyStale { denyStale := denyStale + 1; }
                    else if o == DenyEntitlement { denyEnt := denyEnt + 1; }
                    else if o == DenyEmptyHeld { denyEmpty := denyEmpty + 1; }
                    else { denyGuard := denyGuard + 1; }
                    print "STQ01C5_E31|", RowKey(srcs[si], ents[ei], bools[mi], bools[ii], bools[oi], bools[hi], bools[ni], bools[di], bools[ci]), "|outcome=", tag, "\n";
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
  print "STQ01C5_E31_TOTAL=", n, "\n";
  print "STQ01C5_E31_ADMIT=", admits, "\n";
  print "STQ01C5_E31_DENY_STALE=", denyStale, "\n";
  print "STQ01C5_E31_DENY_ENTITLEMENT=", denyEnt, "\n";
  print "STQ01C5_E31_DENY_EMPTY_HELD=", denyEmpty, "\n";
  print "STQ01C5_E31_DENY_GUARD=", denyGuard, "\n";
  print "STQ01C5_E31_ROWS_END\n";
}
