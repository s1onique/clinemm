include "base-c3.dfy"

// W0.2 CONTROL probes on the UNCHANGED C2 model.
// These MUST verify (GREEN) on C2 and MUST still verify after the correction:
// the correction must not weaken the hard-deny floor or the ordinary waivable
// path-evidence ASK when no independent veto applies.

// CONTROL 1: hard deny stays absorbing over ALL and over the independent
// requirement (deny dominates the blocking requirement).
method W0_Control_HardDenyDominates() {
  var base := Context(Manual, false, false, {1, 2}, 7, true, NoEvidence, true, true,
    false, false, true, true, true, 42);
  assert Decide(base) == Deny(RHardDeny);
  assert Decide(Compose(base, true, true)) == Deny(RHardDeny);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, Approve, 7, 1, 100);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(base, true, true), 100);
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o in s1.admitted;
  assert o !in s3.dispatched;
}

// CONTROL 2: ordinary waivable path-evidence ASK (NO independent requirement)
// still asks and still dispatches on a matching ordinary YES.
method W0_Control_OrdinaryWaivablePathAsk() {
  var c := Context(Manual, false, false, {1, 2}, 7, true, NoEvidence, true, true,
    false, false, false, false, true, 42);
  assert Decide(c).OrdinaryAsk?;
  var o := Occurrence(2, 43, 7, 1);
  var yes := Response(o, Approve, 7, 1, 101);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 101);
  assert o in s1.pending;
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o in s3.dispatched;
}
