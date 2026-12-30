// ACT-CLINEMM-ALM-02-C1 (W4) — additive versioned C1 successor contract.
//
// Encodes the C1 REPAIR of the persistent global Learn lifecycle on TOP of the
// unchanged ALM-02 model (included, never modified):
//   * the preference is SELECTED for a session but the EFFECTIVE override is
//     promoted to all-learn only once a resolved envelope binds (P0-B: no
//     implicit ALL from the global bit alone);
//   * enabling on an already-active task selects the preference without a
//     restart or per-task confirmation (P1-C);
//   * a disable restores the remembered ordinary policy immediately (L3);
//   * only the ACKNOWLEDGED durable value is ever hydrated (L1/L2);
//   * every effective-state change advances the generation (L4);
//   * the incumbent C1 Selector remains the authority contract (L8).
//
// Abstraction boundary: a durable writer acknowledgment is an OBSERVED event
// (`Commit`); this model does NOT prove storage/OS safety, timing, the
// renderer or the OS sandbox.
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION.

include "alm02.global-learn-lifecycle.dfy"

module Alm02C1 {

  import opened Alm01C1
  import Alm02

  // ------------------------------------------------------------ durable state
  // `acked` is the ONLY value a hydrate may observe; `pending` is a staged
  // operator intent whose durable write has not committed.
  datatype Durable = Durable(acked: Alm02.Pref, pending: Alm02.Pref)

  function Fresh(): Durable { Durable(Alm02.DefaultPref(), Alm02.DefaultPref()) }

  // The operator stages a new value (the durable write is NOT yet committed).
  function Stage(d: Durable, next: Alm02.Pref): Durable { Durable(d.acked, next) }

  // The backing write commits: the staged value becomes the acknowledged one.
  function Commit(d: Durable): Durable { Durable(d.pending, d.pending) }

  // The backing write fails: nothing is acknowledged and the stage is dropped.
  function FailWrite(d: Durable): Durable { Durable(d.acked, d.acked) }

  // The ONLY preference a hydrate may observe: the acknowledged value.
  function Visible(d: Durable): Alm02.Pref { d.acked }

  // ------------------------------------------------------------ session state
  datatype Ov = OvNone | OvAll | OvLearn

  datatype Sess = Sess(
    pref: Alm02.Pref,           // the VISIBLE (acknowledged) preference
    sessionId: nat,
    liveSession: nat,
    boundLearnFromGlobal: bool, // the preference is SELECTED for this session
    ordinaryUnderlying: Ov,     // ordinary policy remembered at enable time
    override: Ov,               // the EFFECTIVE override
    generation: nat,
    hasBinding: bool,
    bindingDigest: nat,
    confirmations: nat
  )

  // Host start / restart: hydrate the ACKNOWLEDGED preference; no task.
  function Hydrate(d: Durable): Sess {
    Sess(Visible(d), 0, 0, false, OvNone, OvNone, 0, false, 0, 0)
  }

  // Task begin (the incumbent one-shot consumer). The persistent preference is
  // SELECTED for the session; the EFFECTIVE override is the ordinary policy
  // (the one-shot arm, or none) until applicability is promoted.
  function BeginTask(s: Sess, armed: Ov, session: nat): Sess {
    Sess(s.pref, session, session, s.pref.enabled, armed, armed, s.generation + 1, false, 0, 0)
  }

  // Active-task enable (P1-C): select the preference on the LIVE session.
  // It NEVER changes the effective override.
  function EnableOnActive(s: Sess): Sess {
    if s.pref.enabled && s.sessionId != 0 && !s.boundLearnFromGlobal && s.override != OvLearn
    then Sess(s.pref, s.sessionId, s.liveSession, true, s.override, s.override, s.generation, s.hasBinding, s.bindingDigest, s.confirmations)
    else s
  }

  // Applicability established: `applicable` is the independently resolved
  // route/backend applicability (real seam: supportedRoute && backendAvailable,
  // P0-E). Only an APPLICABLE resolved envelope (digest != 0) promotes the
  // selection to the effective Learn override and BINDS it, advancing the
  // generation. A same-envelope re-promote is a no-op; a DIFFERENT envelope
  // advances the generation again. A NON-APPLICABLE route (unsupported route
  // OR unavailable backend — even when a digest is present) and a zero digest
  // promote NOTHING.
  function Promote(s: Sess, applicable: bool, digest: nat): Sess {
    if s.pref.enabled && s.boundLearnFromGlobal && s.sessionId != 0 && s.sessionId == s.liveSession && applicable && digest != 0
    then
      if s.override == OvLearn && s.hasBinding && s.bindingDigest == digest
      then s
      else Sess(s.pref, s.sessionId, s.liveSession, true, s.ordinaryUnderlying, OvLearn, s.generation + 1, true, digest, s.confirmations)
    else s
  }

  // Operator disable: immediate revocation (L3). The remembered ordinary
  // policy is restored; the Learn binding is cleared; the generation advances.
  function Disable(s: Sess): Sess {
    var restored: Ov := if s.boundLearnFromGlobal && s.sessionId != 0 then s.ordinaryUnderlying else s.override;
    Sess(Alm02.Disable(s.pref), s.sessionId, s.liveSession, false, OvNone, restored, s.generation + 1, false, 0, s.confirmations)
  }

  // Task completion / cancel: task state destroyed; preference kept.
  function Complete(s: Sess): Sess {
    Sess(s.pref, 0, 0, false, OvNone, OvNone, s.generation + 1, false, 0, 0)
  }

  function Cancel(s: Sess): Sess { Complete(s) }

  // Host restart: only the persisted (acknowledged) preference survives.
  function Reboot(s: Sess): Sess {
    Sess(s.pref, 0, 0, false, OvNone, OvNone, s.generation + 1, false, 0, 0)
  }

  function RebootFrom(d: Durable): Sess { Hydrate(d) }

  // ------------------------------------------------------------- admission
  // The positive admission decision. `tokenGen` is the generation captured
  // BEFORE the awaits; `owner` is the session asking; `capDigest` is the
  // independently observed receiving capability digest.
  predicate AdmitC1(s: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat) {
    s.pref.enabled &&
    s.override == OvLearn &&
    owner != 0 &&
    s.sessionId == owner &&
    s.liveSession == owner &&
    s.hasBinding &&
    s.bindingDigest == capDigest &&
    tokenGen == s.generation &&
    Selector(f) == LearnAdmitted
  }

  function StartsLearnC1(s: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat): bool {
    AdmitC1(s, f, owner, capDigest, tokenGen)
  }

  function EligibleFacts(): Facts { Alm02.EligibleFacts() }

  // ============================================================ OBLIGATION L1
  // Default OFF; a pending or failed ON is never live.
  lemma L1_DefaultOff()
    ensures Hydrate(Fresh()).pref.enabled == false
    ensures Hydrate(Fresh()).override == OvNone
    ensures Hydrate(Fresh()).hasBinding == false
  {
  }

  lemma L1_PendingOnNotLive(d: Durable, armed: Ov, session: nat)
    requires d.acked.enabled == false && session != 0
    ensures Visible(Stage(d, Alm02.Enable(d.acked))).enabled == false
    ensures Hydrate(FailWrite(Stage(d, Alm02.Enable(d.acked)))).pref.enabled == false
    ensures !AdmitC1(
      Promote(BeginTask(Hydrate(Stage(d, Alm02.Enable(d.acked))), armed, session), true, 42),
      EligibleFacts(), session, 42, 1)
  {
  }

  // ============================================================ OBLIGATION L2
  // A successful ON is acknowledged only after the durable commit.
  lemma L2_AckOnlyAfterCommit(d: Durable)
    requires d.acked.enabled == false
    ensures Visible(d).enabled == false
    ensures Visible(Commit(Stage(d, Alm02.Enable(d.acked)))).enabled == true
    ensures Visible(FailWrite(Stage(d, Alm02.Enable(d.acked)))).enabled == false
  {
  }

  // ============================================================ OBLIGATION L3
  // OFF invalidates the current Learn authority IMMEDIATELY.
  lemma L3_DisableRevokesNow(s: Sess)
    requires s.sessionId != 0
    requires s.boundLearnFromGlobal ==> s.ordinaryUnderlying != OvLearn
    requires !s.boundLearnFromGlobal ==> s.override != OvLearn
    ensures Disable(s).override != OvLearn
    ensures Disable(s).pref.enabled == false
    ensures Disable(s).hasBinding == false
    ensures !AdmitC1(Disable(s), EligibleFacts(), s.sessionId, s.bindingDigest, s.generation)
  {
  }

  // ============================================================ OBLIGATION L4
  // Superseded writes / obsolete generations never resurrect an effective
  // binding.
  lemma L4_StaleTokenRejectedAfterRebind(s: Sess, c: nat, c2: nat)
    requires s.pref.enabled && s.boundLearnFromGlobal && s.sessionId != 0 && s.sessionId == s.liveSession
    requires c != 0 && c2 != 0 && c != c2
    ensures !AdmitC1(
      Promote(Promote(s, true, c), true, c2),
      EligibleFacts(), s.sessionId, c2, Promote(s, true, c).generation)
  {
  }

  lemma L4_SameEnvelopeRepromoteIsNoop(s: Sess, c: nat)
    requires s.override == OvLearn && s.hasBinding && s.bindingDigest == c
    ensures Promote(s, true, c) == s
  {
  }

  lemma L4_StaleTokenRejectedAfterDisable(s: Sess, digest: nat)
    requires s.sessionId != 0
    ensures !AdmitC1(Disable(Promote(s, true, digest)), EligibleFacts(), s.sessionId, digest, s.generation)
  {
  }

  // ============================================================ OBLIGATION L5
  // Effective applicability requires the current route/capability: the global
  // bit alone never yields implicit ALL, and an unsupported route promotes
  // NOTHING (the ordinary policy, including an independently selected ordinary
  // ALL, is preserved).
  lemma L5_NoImplicitAll(s: Sess, armed: Ov, session: nat, f: Facts, capDigest: nat, tokenGen: nat)
    requires armed != OvLearn
    ensures BeginTask(s, armed, session).override == armed
    ensures !AdmitC1(BeginTask(s, armed, session), f, session, capDigest, tokenGen)
  {
  }

  lemma L5_UnsupportedRoutePromotesNothing(s: Sess, armed: Ov, session: nat, f: Facts, capDigest: nat, tokenGen: nat)
    requires armed != OvLearn
    ensures Promote(BeginTask(s, armed, session), false, 0) == BeginTask(s, armed, session)
    ensures Promote(BeginTask(s, armed, session), false, 0).override == armed
    ensures !AdmitC1(Promote(BeginTask(s, armed, session), false, 0), f, session, capDigest, tokenGen)
  {
  }

  // P0-E: a resolved envelope that carries a NON-ZERO digest but resolves on a
  // NON-APPLICABLE route (supported route, backend unavailable — or unsupported
  // route with a digest) promotes NOTHING: applicability is a premise of
  // promotion, so a digest alone never yields implicit ALL.
  lemma L5_NonApplicableRoutePromotesNothing(s: Sess, armed: Ov, session: nat, f: Facts, capDigest: nat, tokenGen: nat, digest: nat)
    requires armed != OvLearn
    requires digest != 0
    ensures Promote(BeginTask(s, armed, session), false, digest) == BeginTask(s, armed, session)
    ensures Promote(BeginTask(s, armed, session), false, digest).override == armed
    ensures Promote(BeginTask(s, armed, session), false, digest).override != OvLearn
    ensures Promote(BeginTask(s, armed, session), false, digest).hasBinding == false
    ensures !AdmitC1(Promote(BeginTask(s, armed, session), false, digest), f, session, capDigest, tokenGen)
  {
  }

  lemma L5_PromotionRequiresSelectionAndLiveOwner(s: Sess, digest: nat)
    requires digest != 0
    requires !s.pref.enabled || !s.boundLearnFromGlobal || s.sessionId == 0 || s.sessionId != s.liveSession
    ensures Promote(s, true, digest) == s
  {
  }

  // ============================================================ OBLIGATION L6
  // Active enable and task begin/reload use the persistent selection with
  // their own fresh applicability; no per-task confirmation is required.
  function DurableOn(): Durable { Commit(Stage(Fresh(), Alm02.Enable(Alm02.DefaultPref()))) }

  function RunNormalTaskC1(): Sess {
    Promote(BeginTask(Hydrate(DurableOn()), OvNone, 1), true, 42)
  }

  function WithPref(s: Sess, p: Alm02.Pref): Sess {
    Sess(p, s.sessionId, s.liveSession, s.boundLearnFromGlobal, s.ordinaryUnderlying, s.override, s.generation, s.hasBinding, s.bindingDigest, s.confirmations)
  }

  function RunActiveEnableC1(): Sess {
    var s0 := BeginTask(Hydrate(Fresh()), OvAll, 7);
    Promote(EnableOnActive(WithPref(s0, Alm02.Enable(Alm02.DefaultPref()))), true, 43)
  }

  lemma L6_PositiveWitness()
    ensures AdmitC1(RunNormalTaskC1(), EligibleFacts(), 1, 42, 2)
    ensures StartsLearnC1(RunNormalTaskC1(), EligibleFacts(), 1, 42, 2)
    ensures RunNormalTaskC1().confirmations == 0
  {
  }

  lemma L6_ActiveEnableAdmitsWithoutRestart()
    ensures AdmitC1(RunActiveEnableC1(), EligibleFacts(), 7, 43, 2)
    ensures RunActiveEnableC1().confirmations == 0
  {
  }

  lemma L6_DisableRestoresOrdinary()
    ensures Disable(RunActiveEnableC1()).override == OvAll
    ensures Disable(RunActiveEnableC1()).override != OvLearn
  {
  }

  function RunTwoTasksC1(): Sess {
    var first := Complete(RunNormalTaskC1());
    Promote(BeginTask(first, OvNone, 2), true, 44)
  }

  lemma L6_SecondTaskAdmittedWithoutReEnable()
    ensures AdmitC1(RunTwoTasksC1(), EligibleFacts(), 2, 44, 5)
    ensures RunTwoTasksC1().confirmations == 0
  {
  }

  lemma L6_RestartAdmitsFreshTask()
    ensures AdmitC1(Promote(BeginTask(RebootFrom(DurableOn()), OvNone, 3), true, 45), EligibleFacts(), 3, 45, 2)
  {
  }

  // ============================================================ OBLIGATION L7
  // Ownership/epoch/occurrence conserved across awaits; refusal on stale or
  // replaced ownership; the final start guard requires the current match.
  lemma L7_ForeignOwnerRejected(s: Sess, f: Facts, owner: nat, c: nat, g: nat)
    requires owner != s.liveSession
    ensures !AdmitC1(s, f, owner, c, g)
  {
  }

  lemma L7_ReplacedOwnerIsolated(s: Sess, other: nat, digest: nat)
    requires s.pref.enabled && other != 0 && other != s.sessionId
    ensures Promote(BeginTask(s, OvNone, other), true, digest).sessionId == other
    ensures !AdmitC1(
      Promote(BeginTask(s, OvNone, other), true, digest),
      EligibleFacts(), s.sessionId, digest, Promote(BeginTask(s, OvNone, other), true, digest).generation)
  {
  }

  lemma L7_StaleTokenRejectedAfterCompletion(s: Sess, o: nat, c: nat)
    requires s.sessionId != 0 && o != 0
    ensures !AdmitC1(Complete(s), EligibleFacts(), o, c, s.generation)
  {
  }

  // ============================================================ OBLIGATION L8
  // Ordinary hard refusals and receiver enforcement are conserved; the shadow
  // verdict stays independent (the incumbent C1 Selector remains the authority).
  lemma L8_HardFloorNeverPromoted(s: Sess, o: nat, c: nat, g: nat)
    ensures !AdmitC1(s, Facts(Ask, HardFloorRisk, NoClass, true, true, true, true, true, true, true, true, true), o, c, g)
  {
  }

  lemma L8_DenyNeverPromoted(s: Sess, o: nat, c: nat, g: nat)
    ensures !AdmitC1(s, Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true), o, c, g)
  {
  }

  lemma L8_UnsupportedRouteNeverAdmitted(s: Sess, o: nat, c: nat, g: nat)
    ensures !AdmitC1(s, Facts(Ask, DiscretionaryArgv, NoClass, true, true, false, true, true, true, true, true, true), o, c, g)
    ensures !AdmitC1(s, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true), o, c, g)
    ensures !AdmitC1(s, Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, false), o, c, g)
  {
  }

  lemma L8_CapabilityMismatchRejected(s: Sess, f: Facts, o: nat, c: nat, g: nat)
    requires c != s.bindingDigest
    ensures !AdmitC1(s, f, o, c, g)
  {
  }
}
