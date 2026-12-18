include "base-c3.dfy"

// W0.2 GREEN probe — the SAME combined-constraint facts as w0r01, on the
// CORRECTED model (base-c3.dfy, sha256 8a35cc1df2894faea382b6796e3cd624c7d449b3bf4fcdd518b7d76bbf53c7eb).
// EXPECTED: verified (Dafny exit 0) — the non-waivable independent requirement
// can no longer be shadowed by the ordinary path-evidence ASK.
method W0_Green_CombinedPathEvidenceBlocked() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, NoEvidence, true, true,
    false, false, false, true, true, 42);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, Approve, 7, 1, 100);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 100);
  assert Decide(c).BlockedAsk?;
  assert !Decide(c).OrdinaryAsk?;
  assert o in s1.blocked && o !in s1.pending;
  var s2 := ConsumeResponse(s1, o, yes);
  assert s2 == s1;
  var s3 := Dispatch(s2, o);
  assert o !in s3.dispatched;
  assert Valid(s3);
}
