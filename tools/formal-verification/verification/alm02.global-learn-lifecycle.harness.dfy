// ACT-CLINEMM-ALM-02 (W3a) — witness-trace harness for the ALM-02 contract.
//
// Derives positive and negative traces from the model transition functions and
// proves non-vacuity (an actual first eligible command IS admitted in the
// normal supported scenario) plus the refusal traces required by the ACT.
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION.

include "alm02.global-learn-lifecycle.dfy"

module Alm02Harness {

  import opened Alm01C1
  import opened Alm02

  // P01 — enable BEFORE any task exists, then the first eligible command of
  // the first task is admitted with zero operator confirmations.
  lemma T01_EnableBeforeTaskThenFirstCommandAdmitted()
    ensures Admit(RunNormalTask(), EligibleFacts(), 1, 42, 1)
    ensures RunNormalTask().confirmations == 0
  {
    PositiveWitness();
  }

  // P02 — the second task is admitted under the SAME single enable.
  lemma T02_SecondTaskWithoutReEnable()
    ensures Admit(RunTwoTasks(), EligibleFacts(), 2, 43, 3)
  {
    SecondTaskAdmittedWithoutReEnable();
  }

  // P03 — a restart keeps the preference and admits a fresh task.
  lemma T03_RestartKeepsPreference()
    ensures Reboot(RunNormalTask()).pref.enabled == true
    ensures Admit(Bind(BeginTask(Reboot(RunNormalTask()), 3), 44), EligibleFacts(), 3, 44, 3)
  {
    CompletionDoesNotConsume(RunNormalTask());
    RestartThenFreshTaskAdmitted();
  }

  // P05 — a disable revokes the binding and blocks the next command.
  lemma T05_DisableBlocks()
    ensures !Admit(Bind(BeginTask(TurnOff(RunNormalTask()), 2), 42), EligibleFacts(), 2, 42, 2)
  {
    DisableRevokesAndBlocks();
  }

  // N01 — the default preference is OFF.
  lemma N01_DefaultOff()
    ensures Hydrate(DefaultPref()).pref.enabled == false
  {
    DefaultOff();
  }

  // N02 — a model-shaped write never enables.
  lemma N02_UntrustedWriteIgnored(p: Pref)
    ensures Hydrate(UntrustedWrite(p)).pref == p
  {
    OnlyTrustedOperatorWrites(p);
  }

  // N09 — a failed durable write never enables.
  lemma N09_FailedWriteIgnored(p: Pref)
    ensures Hydrate(FailedWrite(p)).pref == p
  {
    OnlyTrustedOperatorWrites(p);
  }

  // N03 — global OFF during resolution: nothing bound, nothing admitted.
  lemma N03_OffDuringResolutionBlocks(t: Task, s: nat)
    requires !t.pref.enabled
    ensures Bind(BeginTask(t, s), 7).hasBinding == false
    ensures !Admit(Bind(BeginTask(t, s), 7), EligibleFacts(), s, 7, 1)
  {
    NoBindingUnderGlobalOff(t, s);
  }

  // N05 — unsupported route / missing backend never admits.
  lemma N05_UnsupportedRouteNeverAdmits(t: Task, o: nat, c: nat, g: nat)
    ensures !Admit(t, Facts(Ask, DiscretionaryArgv, NoClass, true, true, false, true, true, true, true, true, true), o, c, g)
    ensures !Admit(t, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true), o, c, g)
  {
    UnsupportedRouteRejected(t, Facts(Ask, DiscretionaryArgv, NoClass, true, true, false, true, true, true, true, true, true), o, c, g);
    UnavailableBackendRejected(t, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true), o, c, g);
  }

  // N06 — a hard-DENY / protected fact is never promoted.
  lemma N06_ProtectedNeverAdmits(t: Task, o: nat, c: nat, g: nat)
    ensures !Admit(t, Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true), o, c, g)
    ensures !Admit(t, Facts(Ask, HardFloorRisk, NoClass, true, true, true, true, true, true, true, true, true), o, c, g)
  {
    HardFloorNeverPromoted(t, o, c, g);
  }

  // N07 — an unavailable evidence reservation never suppresses.
  lemma N07_NoReservationNoSuppression(t: Task, o: nat, c: nat, g: nat)
    ensures !Admit(t, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, false), o, c, g)
  {
    NoSuppressionWithoutReservation(t, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, false), o, c, g);
  }

  // N04 — a foreign owner/session is rejected.
  lemma N04_ForeignOwnerRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires o != t.liveSession
    ensures !Admit(t, f, o, c, g)
  {
    ForeignOwnerRejected(t, f, o, c, g);
  }

  // N03b — a stale generation captured before a disable/re-enable is rejected.
  lemma N03b_AbaStaleTokenRejected(t: Task, f: Facts, c: nat)
    requires t.sessionId != 0
    ensures !Admit(Aba(t, t.sessionId), f, t.sessionId, c, t.generation)
  {
    StaleTokenRejectedAfterAba(t, f, t.sessionId, c);
  }

  // N10 — the capability the receiver observes must equal the binding digest.
  lemma N10_CapabilityDriftRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires c != t.bindingDigest
    ensures !Admit(t, f, o, c, g)
  {
    CapabilityMismatchRejected(t, f, o, c, g);
  }
}
