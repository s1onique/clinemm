include "base.dfy"

method R03_Red_StaleTaskAdmitted() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var stale := Occurrence(1, 42, 999, 5);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, stale, Compose(c, true));
  assert stale !in s1.admitted;
}

method R03_Red_ReAdmitAfterDeny() {
  var cDeny := Context(Manual, false, false, true, true, Present, true, true, false, true, true, false, true);
  var cAuto := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(cDeny, true));
  var s2 := AdmitAndDecide(s1, o, Compose(cAuto, true));
  assert o !in s2.autoGranted;
}

method R03_Red_ReAdmitAfterRevoke() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true));
  var s2 := Revoke(s1, o);
  var s3 := AdmitAndDecide(s2, o, Compose(c, true));
  assert o !in s3.autoGranted;
}

method R03_Red_SameKeyFingerprintSubstitution() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o1 := Occurrence(1, 42, 7, 1);
  var o2 := Occurrence(1, 43, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o1, Compose(c, true));
  var s2 := AdmitAndDecide(s1, o2, Compose(c, true));
  assert o1 == o2;
}
