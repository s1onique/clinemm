// ACT-CLINEMM-EAC-TOCA-C5-C3-C3-MODEL-REFINEMENT-AND-CANONICAL-QUALIFICATION-01
// BASELINE F01/F02 EXECUTABLE DISCRIMINATORS against the UNMODIFIED C2 model
// (sha256 6b390851b24a7e6a6d9090da3e0989c327039881674b40e8d3fd3320710ae983).
//
// These lemmas are VERIFIED against the frozen C2 model and demonstrate the
// undesirable reachable results the review registered as F01 and F02:
//
//   F01  Owner includes run; OwnerChangeStep clears pending but leaves owed
//        under the predecessor owner; exact owner equality rejects legitimate
//        successor settlement (J is stranded).
//   F02  PublishStep blocks on GLOBAL |s.owed| > 0, so a foreign obligation K
//        blocks local completion even after the local obligation J is settled.
//
// This is baseline evidence only; it is NOT the successor target model.

include "vtk_toca.committed-handoff-settlement.dfy"

// ---------------------------------------------------------------------------
// F01 — successor cannot settle a predecessor-owned obligation after handover.
// ---------------------------------------------------------------------------
lemma BaselineF01_SuccessorStranded()
  ensures exists o0: Owner, o1: Owner, c: HookConfig ::
    o0 == Owner(1, 2, 0, 0) && o1 == Owner(1, 2, 0, 1) &&
    c == HookConfig(Present(99), true, true) &&
    DeliveredHook(c).Present? &&
    (var s0 := InitPendingJ(o0, c);
     var s1 := OwnerChangeStep(s0, o1);
     7 in s1.owed &&                 // J remains owed
     s1.owed[7].owner == o0 &&       // still under the PREDECESSOR owner
     s1.owner == o1 &&               // the successor is the current owner
     s1.owed[7].owner != s1.owner && // exact owner equality now FAILS
     RegisterStep(s1, 20, Deferred(o1, 7, 3)) == s1) // successor re-registration rejected
{
  var o0 := Owner(1, 2, 0, 0);
  var o1 := Owner(1, 2, 0, 1);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o0, c);
  var s1 := OwnerChangeStep(s0, o1);
  assert DeliveredHook(c).Present?;
  assert 7 in s1.owed;
  assert s1.owed[7].owner == o0;
  assert s1.owner == o1;
  // RegisterStep rejects: owed[7].owner (o0) != s1.owner (o1).
  assert RegisterStep(s1, 20, Deferred(o1, 7, 3)) == s1;
}

// Even if a successor invocation WERE present in pending, the handoff still
// cannot authenticate J because owed[7].owner != s.owner.
lemma BaselineF01_SuccessorHandoffCannotDischarge()
  ensures exists o0: Owner, o1: Owner, c: HookConfig ::
    o0 == Owner(1, 2, 0, 0) && o1 == Owner(1, 2, 0, 1) &&
    c == HookConfig(Present(99), true, true) &&
    (var s0 := InitPendingJ(o0, c);
     var s1 := OwnerChangeStep(s0, o1);
     var s2 := s1.(pending := map[20 := {Deferred(o1, 7, 3)}]);
     var h := Handoff(20, 3, false, true, o1);
     7 in s2.owed &&
     DischargedIn(s2, h) == {} &&
     7 in CommitStep(s2, h).owed &&
     7 !in CommitStep(s2, h).settled)
{
  var o0 := Owner(1, 2, 0, 0);
  var o1 := Owner(1, 2, 0, 1);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o0, c);
  var s1 := OwnerChangeStep(s0, o1);
  var s2 := s1.(pending := map[20 := {Deferred(o1, 7, 3)}]);
  var h := Handoff(20, 3, false, true, o1);
  assert DischargedIn(s2, h) == {};
  assert 7 in CommitStep(s2, h).owed;
  assert 7 !in CommitStep(s2, h).settled;
}

// ---------------------------------------------------------------------------
// F02 — a foreign obligation K blocks local completion under global |owed|.
// ---------------------------------------------------------------------------
lemma BaselineF02_ForeignBlocksLocalCompletion()
  ensures exists o: Owner, f: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) && f == Owner(9, 9, 0, 0) && f != o &&
    c == HookConfig(Present(99), true, true) &&
    DeliveredHook(c).Present? &&
    (var s0 := State(c, o,
                     map[10 := {Deferred(o, 7, 3)}],
                     map[7 := Obligation(o, 3), 8 := Obligation(f, 4)],
                     {}, {}, 1, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
     var s1 := CommitStep(s0, Handoff(10, 3, false, true, o));
     var s2 := PublishStep(s1, 5);
     7 in s1.settled && 7 !in s1.owed &&   // local J settled
     8 in s1.owed &&                        // foreign K still owed
     s2.publications == 0 &&                // global |owed|>0 blocks publication
     s2.phase == PhaseRunning)
{
  var o := Owner(1, 2, 0, 0);
  var f := Owner(9, 9, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := State(c, o,
                  map[10 := {Deferred(o, 7, 3)}],
                  map[7 := Obligation(o, 3), 8 := Obligation(f, 4)],
                  {}, {}, 1, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
  var s1 := CommitStep(s0, Handoff(10, 3, false, true, o));
  assert 7 in s1.settled && 7 !in s1.owed;
  assert 8 in s1.owed;
  var s2 := PublishStep(s1, 5);
  assert s2.publications == 0;
  assert s2.phase == PhaseRunning;
}
