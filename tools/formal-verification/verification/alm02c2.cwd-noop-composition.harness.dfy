// ACT-CLINEMM-ALM-02-C2 (W4a) — witness-trace harness for the C2 contract.
//
// Derives POSITIVE and DISTINGUISHING NEGATIVE witnesses from the C2 model
// with concrete canonical ids, feeding the measured W3 panel shapes:
//   P01 the repaired `cd <cwd>; pwd` composition: zero cards, one start
//   P02 the repaired `cd <cwd>; ls f` composition: shadow ASK preserved,
//       admitted, zero cards, one start
//   P03 the strict-reduction pair (baseline card > repaired card)
//   P04 the neutral no-transition control: identical in both arms
//   N01 a non-no-op transition stays Protected, one card, no start
//   N02 an unbound operand stays Protected, one card, no start
//   N03 an unreserved occurrence never suppresses the card
//   N04 foreign owner / stale generation / capability drift never admit
//   N05 OFF revokes admission immediately
//   N06 hard floor and DENY remain Protected
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION.

include "alm02c2.cwd-noop-composition.dfy"

module Alm02C2Harness {

  import opened Alm01C1
  import opened Alm02C1
  import opened Alm02C2

  const CWD: nat := 7
  const OTHER: nat := 9
  const OWNER: nat := 1
  const DIGEST: nat := 42

  // ---------------------------------------------------------- positives
  lemma P01_RepairedCwdPwdZeroCards()
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsC2(CwdPwdComp(CWD), CWD), OWNER, DIGEST, 2) == 0
    ensures Starts(PromotedSession(OWNER, DIGEST), FactsC2(CwdPwdComp(CWD), CWD), OWNER, DIGEST, 2) == 1
    ensures EffectiveCwdAfter(CwdPwdComp(CWD), CWD) == CWD
  {
    C2_RepairedPwdZeroCards(CWD, OWNER, DIGEST);
    C2_NoOpPreservesEffectiveCwd(CwdPwdComp(CWD), CWD);
  }

  lemma P02_RepairedCwdLsShadowAskPreserved()
    ensures Selector(FactsC2(CwdLsComp(CWD), CWD)) == LearnAdmitted
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsC2(CwdLsComp(CWD), CWD), OWNER, DIGEST, 2) == 0
    ensures Starts(PromotedSession(OWNER, DIGEST), FactsC2(CwdLsComp(CWD), CWD), OWNER, DIGEST, 2) == 1
  {
    C2_RepairedLsLearnedZeroCards(CWD, OWNER, DIGEST);
  }

  lemma P03_StrictReductionPair()
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsBaseline(CwdPwdComp(CWD)), OWNER, DIGEST, 2) == 1
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsC2(CwdPwdComp(CWD), CWD), OWNER, DIGEST, 2) == 0
  {
    C2_StrictReductionPair(CWD, OWNER, DIGEST);
    C2_BaselinePwdPublishesCard(CWD, OWNER, DIGEST);
  }

  lemma P04_NeutralNoTransitionControl()
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsBaseline(NoTransitionComp(true)), OWNER, DIGEST, 2)
          == Cards(PromotedSession(OWNER, DIGEST), FactsC2(NoTransitionComp(true), CWD), OWNER, DIGEST, 2)
  {
    C2_NeutralNoTransitionControl(CWD, OWNER, DIGEST, true);
  }

  // ---------------------------------------------------------- negatives
  lemma N01_NonNoOpTransitionProtected()
    requires OTHER != CWD
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsC2(CwdOtherComp(CWD, OTHER), CWD), OWNER, DIGEST, 2) == 1
    ensures Starts(PromotedSession(OWNER, DIGEST), FactsC2(CwdOtherComp(CWD, OTHER), CWD), OWNER, DIGEST, 2) == 0
  {
    assert CwdOtherComp(CWD, OTHER).transitions[0].target == OTHER;
    C2_NonNoOpNeverAdmitted(CwdOtherComp(CWD, OTHER), CWD, OWNER, DIGEST);
  }

  lemma N02_UnboundOperandProtected()
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsC2(CwdGlobComp(CWD, CWD), CWD), OWNER, DIGEST, 2) == 1
    ensures Starts(PromotedSession(OWNER, DIGEST), FactsC2(CwdGlobComp(CWD, CWD), CWD), OWNER, DIGEST, 2) == 0
  {
    C2_UnboundOperandNeverAdmitted(CwdGlobComp(CWD, CWD), CWD, OWNER, DIGEST);
  }

  lemma N03_UnreservedNeverSuppresses()
    ensures Cards(PromotedSession(OWNER, DIGEST), FactsC2Unreserved(CwdLsComp(CWD), CWD), OWNER, DIGEST, 2) == 1
    ensures Starts(PromotedSession(OWNER, DIGEST), FactsC2Unreserved(CwdLsComp(CWD), CWD), OWNER, DIGEST, 2) == 0
  {
    C2_RepairedLsLearnedZeroCards(CWD, OWNER, DIGEST);
    C2_SuppressionRequiresReservation(CwdLsComp(CWD), CWD, OWNER, DIGEST);
  }

  lemma N04_ForeignOwnerStaleGenerationDriftNeverAdmit()
    ensures !AdmitC1(PromotedSession(OWNER, DIGEST), FactsC2(CwdLsComp(CWD), CWD), OTHER, DIGEST, 2)
    ensures !AdmitC1(PromotedSession(OWNER, DIGEST), FactsC2(CwdLsComp(CWD), CWD), OWNER, DIGEST, 3)
    ensures !AdmitC1(PromotedSession(OWNER, DIGEST), FactsC2(CwdLsComp(CWD), CWD), OWNER, OTHER + 100, 2)
  {
    C2_ForeignOwnerNeverAdmits(CwdLsComp(CWD), CWD, OWNER, OTHER, DIGEST);
    C2_StaleGenerationNeverAdmits(CwdLsComp(CWD), CWD, OWNER, DIGEST, 3);
    C2_CapabilityDriftNeverAdmits(CwdLsComp(CWD), CWD, OWNER, DIGEST, OTHER + 100);
  }

  lemma N05_OffRevokesImmediately()
    ensures !AdmitC1(Disable(PromotedSession(OWNER, DIGEST)), FactsC2(CwdLsComp(CWD), CWD), OWNER, DIGEST, 2)
  {
    C2_OffNeverAdmits(CwdLsComp(CWD), CWD, OWNER, DIGEST);
  }

  lemma N06_HardFloorAndDenyProtected()
    ensures Selector(Facts(Ask, HardFloorRisk, OnlyAvoidable, true, true, true, true, true, true, true, true, true)) == Protected
    ensures Selector(Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true)) == Protected
  {
    C2_HardFloorConserved(OWNER, DIGEST);
    C2_DenyConserved(OWNER, DIGEST);
  }
}
