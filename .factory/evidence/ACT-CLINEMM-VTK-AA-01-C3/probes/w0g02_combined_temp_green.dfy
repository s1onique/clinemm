include "base-c3.dfy"

// W0.2 GREEN probe (same facts as w0r02) on the corrected model.
method W0_Green_CombinedTempEvidenceBlocked() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, Evidence({1, 2}, 7, 42), true,
    false, true, false, false, true, true, 42);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, Approve, 7, 1, 100);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 100);
  assert Decide(c).BlockedAsk?;
  var s2 := ConsumeResponse(s1, o, yes);
  assert s2 == s1;
  var s3 := Dispatch(s2, o);
  assert o !in s3.dispatched;
  assert Valid(s3);
}
