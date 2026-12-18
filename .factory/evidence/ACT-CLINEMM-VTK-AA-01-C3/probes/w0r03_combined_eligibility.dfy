include "base.dfy"

// W0.2 RED probe — COMBINED CONSTRAINTS on the UNCHANGED C2 model.
// Facts: independentRequirement=true, denyRule=false, eligible=false,
// bound path/temp evidence. C2 Decide evaluates `!eligible` -> OrdinaryAsk
// BEFORE the independent requirement. DESIRED: ordinary YES must NOT dispatch.
method W0_Red_CombinedEligibilityShadow() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, Evidence({1, 2}, 7, 42), true,
    true, false, false, false, true, false, 42);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, Approve, 7, 1, 100);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 100);
  assert Decide(c).OrdinaryAsk?;
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o !in s3.dispatched;
}
