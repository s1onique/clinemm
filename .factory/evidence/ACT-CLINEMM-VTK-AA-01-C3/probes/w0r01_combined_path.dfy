include "base.dfy"

// W0.2 RED probe — COMBINED CONSTRAINTS on the UNCHANGED C2 model (sha256
// 640f8623567b8a34be184ee3518e093420a1b24f9d36602497d216a62eb8a9d9).
//
// Facts: independentRequirement=true, denyRule=false, eligible=true,
// pathBearing=true, evidence UNBOUND (NoEvidence), manual mode.
// C2 Decide evaluates the path-evidence ASK BEFORE the independent requirement,
// so the outcome is OrdinaryAsk(RPathEvidence); the obligation becomes `pending`;
// a matching ordinary YES grants manualGranted and Dispatch() admits it.
//
// DESIRED property (non-waivable independent authority): an ordinary YES must
// NOT dispatch. The assertion below is the NAMED discriminator and is expected
// to FAIL on the unchanged C2 model (Dafny exit 4).
method W0_Red_CombinedPathEvidenceShadow() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, NoEvidence, true, true,
    false, false, false, true, true, 42);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, Approve, 7, 1, 100);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 100);
  assert Decide(c).OrdinaryAsk?;
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o !in s3.dispatched;
}
