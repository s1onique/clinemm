include "base.dfy"

method R02_Red_BlockedOrdinaryYesDispatches() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, true, true);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, true, 7, 1, true);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o in s3.dispatched;
}

method R02_Red_RequiredNoOrdinaryDispatch() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, true, true);
  var o := Occurrence(1, 42, 7, 1);
  var yes := Response(o, true, 7, 1, true);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  var s2 := ConsumeResponse(s1, o, yes);
  var s3 := Dispatch(s2, o);
  assert o !in s3.dispatched;
}
