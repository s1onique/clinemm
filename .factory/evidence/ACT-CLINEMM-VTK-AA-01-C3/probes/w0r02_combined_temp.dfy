include "base.dfy"

// W0.2 RED probe — COMBINED CONSTRAINTS on the UNCHANGED C2 model.
// Facts: independentRequirement=true, denyRule=false, eligible=true, bound
// path evidence, requiresTempEvidence=true, tempEvidenceValid=false.
// C2 Decide evaluates the temp-evidence ASK BEFORE the independent requirement.
// DESIRED: an ordinary YES must NOT dispatch -> named assertion expected FAIL.
method W0_Red_CombinedTempEvidenceShadow() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, Evidence({1, 2}, 7, 42), true,
    false, true, false, false, true, true, 42);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, Approve, 7, 1, 100);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 100);
  assert Decide(c).OrdinaryAsk?;
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o !in s3.dispatched;
}
