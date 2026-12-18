include "base.dfy"

method R01_Red_MatchingNoSettles() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var no := Response(o, false, 7, 1, true);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  var s2 := ConsumeResponse(s1, o, no);
  assert o !in s2.pending;
}

method R01_Green_ForeignNoInert() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var other := Occurrence(2, 99, 7, 1);
  var noForeign := Response(other, false, 7, 1, true);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  assert ConsumeResponse(s1, o, noForeign) == s1;
}
