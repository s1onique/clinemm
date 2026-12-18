include "base-c3.dfy"

// W0.2 GREEN probe (same facts as w0r03) on the corrected model.
method W0_Green_CombinedEligibilityBlocked() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, Evidence({1, 2}, 7, 42), true,
    true, false, false, false, true, false, 42);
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

// W0.2 GREEN probe: combined constraints under a VALID ALL override and a
// STALE/invalid override. Compose conserves the independent requirement, so
// the decision stays BlockedAsk in both cases.
method W0_Green_CombinedValidAndStaleAll() {
  var base := Context(Manual, false, false, {1, 2}, 7, true, NoEvidence, true, true,
    false, false, false, true, true, 42);
  assert Decide(Compose(base, true, true)).BlockedAsk?;
  assert Decide(Compose(base, false, true)).BlockedAsk?;
  var validAll := Compose(base, true, true);
  var staleAll := Compose(base, false, true);
  var o := Occurrence(3, 44, 7, 1);
  var yes := Response(o, Approve, 7, 1, 102);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, validAll, 102);
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o in s1.blocked && o !in s3.dispatched && Valid(s3);
  var o2 := Occurrence(4, 45, 7, 1);
  var s4 := AdmitAndDecide(s0, o2, staleAll, 103);
  var rYes2 := Response(o2, Approve, 7, 1, 103);
  var s5 := ConsumeResponse(s4, o2, rYes2);
  var s6 := Dispatch(s5, o2);
  assert o2 in s4.blocked && o2 !in s6.dispatched && Valid(s6);
}

// W0.2 GREEN probe: every combined ordinary fact (hint / temp / path / elig)
// is dominated by the independent requirement — no combination shadows it.
method W0_Green_CombinedAllFactsBlocked() {
  var c1 := Context(All, true, true, {1, 2}, 7, true, NoEvidence, false, false,
    true, false, false, true, false, 42);
  assert Decide(c1).BlockedAsk?;
  var c2 := Context(Manual, true, true, {1, 2}, 7, false, NoEvidence, true, true,
    false, false, false, true, true, 42);
  assert Decide(c2).BlockedAsk?;
  var c3 := Context(SafeOnly, false, true, {1, 2}, 7, true, Evidence({1, 2}, 7, 42), true,
    true, false, true, false, true, true, 42);
  assert Decide(c3).BlockedAsk?;
}
