include "base.dfy"

// R04-a context: presence bits cannot distinguish root identity substitution.
method R04a_Red_PresenceOnlyGrantsDespiteSubstitutedRoots() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var s0 := InitialState(7, 1);
  var o := Occurrence(1, 42, 7, 1);
  assert Decide(Compose(c, true)) == AutoGrant;
}

// R04-b task/epoch: no transition changes activeTask/activeEpoch, so stale
// ownership is never exercised by a reachable transition.
method R04b_Red_NoTransitionChangesActiveIdentity() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 9, 2);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true));
  var s2 := Dispatch(s1, o);
  assert s2.activeTask != 7 || s2.activeEpoch != 1;
}

// R04-c freshness: isFresh is an arbitrary caller-supplied boolean, so a
// response that carries a stale identity can be labelled fresh and grant.
method R04c_Red_FreshnessIsCallerSupplied() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var staleButFlagged := Response(o, true, 7, 1, true);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  var s2 := ConsumeResponse(s1, o, staleButFlagged);
  assert o in s2.manualGranted && !ValidResponse(s1, o, Response(o, true, 7, 1, false));
}

// R04-d dispatch cardinality: a set cannot express duplicate dispatch events;
// the set-based Dispatch is idempotent, so a repeated attempt is unobservable.
method R04d_Red_SetOnlyDispatchCannotShowCardinality() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true));
  var s2 := Dispatch(s1, o);
  var s3 := Dispatch(s2, o);
  assert s2 == s3;
}

// R04-e projection: Projected is a pure set query with no publication revision;
// a stale projection record has no representation at all.
method R04e_Red_ProjectionHasNoPublicationRevision() {
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  assert Projected(s1, 7, 1) == {o};
}
