// ACT-CLINEMM-ALM-02-C1 (W4) — witness-trace harness for the C1 successor.
//
// Derives positive and negative traces from the C1 model transition functions
// and proves non-vacuity (an actual first eligible command IS admitted on the
// normal supported path) plus a discriminating refusal per guard (L1-L8).
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION.

include "alm02c1.global-learn-activation.dfy"

module Alm02C1Harness {

  import opened Alm01C1
  import Alm02
  import opened Alm02C1

  // U01 (L6) — one acknowledged ON, then the first task's first eligible
  // command is admitted under effective Learn with zero confirmations.
  lemma U01_AckedEnableThenFirstCommandAdmitted()
    ensures AdmitC1(RunNormalTaskC1(), EligibleFacts(), 1, 42, 2)
    ensures RunNormalTaskC1().confirmations == 0
  {
    L6_PositiveWitness();
  }

  // U02 (L6) — the second task is admitted under the SAME single enable.
  lemma U02_SecondTaskWithoutReEnable()
    ensures AdmitC1(RunTwoTasksC1(), EligibleFacts(), 2, 44, 5)
  {
    L6_SecondTaskAdmittedWithoutReEnable();
  }

  // U03 (L6) — active enable admits on the live owner with no restart and no
  // per-task confirmation.
  lemma U03_ActiveEnableAdmitsWithoutRestart()
    ensures AdmitC1(RunActiveEnableC1(), EligibleFacts(), 7, 43, 2)
    ensures RunActiveEnableC1().confirmations == 0
  {
    L6_ActiveEnableAdmitsWithoutRestart();
  }

  // U04 (L6) — a restart hydrates the acknowledged preference and admits a
  // fresh task.
  lemma U04_RestartHydratesAckedPreference()
    ensures RebootFrom(DurableOn()).pref.enabled == true
    ensures AdmitC1(Promote(BeginTask(RebootFrom(DurableOn()), OvNone, 3), true, 45), EligibleFacts(), 3, 45, 2)
  {
    L6_RestartAdmitsFreshTask();
  }

  // U05 (L3) — disable restores the ordinary policy and blocks the next command.
  lemma U05_DisableRestoresOrdinaryAndBlocks()
    ensures Disable(RunActiveEnableC1()).override == OvAll
    ensures !AdmitC1(Disable(RunActiveEnableC1()), EligibleFacts(), 7, 43, RunActiveEnableC1().generation)
  {
    L6_DisableRestoresOrdinary();
    L3_DisableRevokesNow(RunActiveEnableC1());
  }

  // N01 (L1) — the default preference is OFF and admits nothing.
  lemma N01_DefaultOff()
    ensures Hydrate(Fresh()).pref.enabled == false
    ensures !AdmitC1(Hydrate(Fresh()), EligibleFacts(), 0, 0, 0)
  {
    L1_DefaultOff();
  }

  // N02 (L1) — a pending (not yet committed) enable is never live.
  lemma N02_PendingEnableNotLive(d: Durable, armed: Ov, session: nat)
    requires d.acked.enabled == false && session != 0
    ensures Hydrate(Stage(d, Alm02.Enable(d.acked))).pref.enabled == false
    ensures !AdmitC1(Promote(BeginTask(Hydrate(Stage(d, Alm02.Enable(d.acked))), armed, session), true, 42), EligibleFacts(), session, 42, 1)
  {
    L1_PendingOnNotLive(d, armed, session);
  }

  // N03 (L2) — a failed durable write never enables.
  lemma N03_FailedWriteNeverEnables(d: Durable)
    requires d.acked.enabled == false
    ensures Hydrate(FailWrite(Stage(d, Alm02.Enable(d.acked)))).pref.enabled == false
    ensures Visible(FailWrite(Stage(d, Alm02.Enable(d.acked)))).enabled == false
  {
    L2_AckOnlyAfterCommit(d);
  }

  // N04 (L7) — a foreign owner/session is rejected.
  lemma N04_ForeignOwnerRejected(s: Sess, f: Facts, o: nat, c: nat, g: nat)
    requires o != s.liveSession
    ensures !AdmitC1(s, f, o, c, g)
  {
    L7_ForeignOwnerRejected(s, f, o, c, g);
  }

  // N05 (L5) — an unsupported route / missing backend never admits.
  lemma N05_UnsupportedRouteNeverAdmits(s: Sess, o: nat, c: nat, g: nat)
    ensures !AdmitC1(s, Facts(Ask, DiscretionaryArgv, NoClass, true, true, false, true, true, true, true, true, true), o, c, g)
    ensures !AdmitC1(s, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true), o, c, g)
  {
    L8_UnsupportedRouteNeverAdmitted(s, o, c, g);
  }

  // N05b (L5, P0-E) — a resolved envelope WITH a non-zero digest on a
  // NON-APPLICABLE route (supported route, backend unavailable) promotes
  // nothing and admits nothing: no implicit ALL from a digest alone.
  lemma N05b_BackendUnavailableNeverPromotes(s: Sess, session: nat, digest: nat)
    requires session != 0
    requires digest != 0
    ensures Promote(BeginTask(s, OvNone, session), false, digest).override == OvNone
    ensures Promote(BeginTask(s, OvNone, session), false, digest).hasBinding == false
    ensures !AdmitC1(
      Promote(BeginTask(s, OvNone, session), false, digest),
      Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true),
      session, digest, 1)
  {
    L5_NonApplicableRoutePromotesNothing(
      s, OvNone, session,
      Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true),
      digest, 1, digest);
  }

  // N06 (L8) — a hard DENY / hard-floor fact is never promoted.
  lemma N06_ProtectedNeverAdmits(s: Sess, o: nat, c: nat, g: nat)
    ensures !AdmitC1(s, Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true), o, c, g)
    ensures !AdmitC1(s, Facts(Ask, HardFloorRisk, NoClass, true, true, true, true, true, true, true, true, true), o, c, g)
  {
    L8_DenyNeverPromoted(s, o, c, g);
    L8_HardFloorNeverPromoted(s, o, c, g);
  }

  // N07 (L8) — an unavailable evidence reservation never suppresses.
  lemma N07_NoReservationNoSuppression(s: Sess, o: nat, c: nat, g: nat)
    ensures !AdmitC1(s, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, false), o, c, g)
  {
    L8_UnsupportedRouteNeverAdmitted(s, o, c, g);
  }

  // N09 (L4) — ABA: a stale generation captured before a disable is rejected.
  lemma N09_StaleTokenAfterDisableRejected(s: Sess, digest: nat)
    requires s.sessionId != 0
    ensures !AdmitC1(Disable(Promote(s, true, digest)), EligibleFacts(), s.sessionId, digest, s.generation)
  {
    L4_StaleTokenRejectedAfterDisable(s, digest);
  }

  // N10 (L4, versioned mapping: applicability supersession, NOT capability
  // drift) — a superseded envelope generation never resurrects a binding.
  lemma N10_SupersededEnvelopeStaleTokenRejected(s: Sess, c: nat, c2: nat)
    requires s.pref.enabled && s.boundLearnFromGlobal && s.sessionId != 0 && s.sessionId == s.liveSession
    requires c != 0 && c2 != 0 && c != c2
    ensures !AdmitC1(Promote(Promote(s, true, c), true, c2), EligibleFacts(), s.sessionId, c2, Promote(s, true, c).generation)
  {
    L4_StaleTokenRejectedAfterRebind(s, c, c2);
  }

  // N11 (L7) — a replaced owner cannot adopt the new task binding.
  lemma N11_ReplacedOwnerCannotAdoptNewBinding(s: Sess, other: nat, digest: nat)
    requires s.pref.enabled && other != 0 && other != s.sessionId
    ensures !AdmitC1(Promote(BeginTask(s, OvNone, other), true, digest), EligibleFacts(), s.sessionId, digest, Promote(BeginTask(s, OvNone, other), true, digest).generation)
  {
    L7_ReplacedOwnerIsolated(s, other, digest);
  }

  // N12 (L5) — the global bit alone never yields implicit ALL on an unsupported
  // route: task begin uses the ordinary policy and promotes nothing.
  lemma N12_GlobalOnUnsupportedRouteStaysOrdinary(s: Sess, session: nat)
    requires session != 0
    ensures Promote(BeginTask(s, OvNone, session), false, 0).override == OvNone
    ensures Promote(BeginTask(s, OvNone, session), false, 0).override != OvLearn
    ensures !AdmitC1(Promote(BeginTask(s, OvNone, session), false, 0), EligibleFacts(), session, 42, 1)
  {
    L5_UnsupportedRoutePromotesNothing(s, OvNone, session, EligibleFacts(), 42, 1);
  }

  // N13 (L8) — capability drift (receiver digest != binding digest) is rejected.
  lemma N13_CapabilityDriftRejected(s: Sess, f: Facts, o: nat, c: nat, g: nat)
    requires c != s.bindingDigest
    ensures !AdmitC1(s, f, o, c, g)
  {
    L8_CapabilityMismatchRejected(s, f, o, c, g);
  }

  // N14 (L5/L6) — active enable alone changes NO effective override until a
  // resolved envelope promotes it.
  lemma N14_ActiveEnableAloneDoesNotPromote(s: Sess)
    requires s.pref.enabled && s.sessionId != 0 && !s.boundLearnFromGlobal && s.override != OvLearn
    ensures EnableOnActive(s).override == s.override
    ensures EnableOnActive(s).boundLearnFromGlobal == true
    ensures EnableOnActive(s).override != OvLearn
  {
  }
}
