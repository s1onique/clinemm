// ACT-CLINEMM-ALM-02-C2 (W4a) — additive versioned C2 contract.
//
// Scope (deliberately narrow): ONLY the PROVEN C2 discriminator — a `cd`
// transition that the HOST proves to be a NO-OP against the evidence cwd
// snapshot — plus the measured decision / receiving obligations it touches.
//
// It INCLUDES the frozen C1 model (never modified) and reuses its vocabulary
// (Facts / ShadowKind / RefusalShape / Selector), its admission predicate
// (AdmitC1) and its session lifecycle (DurableOn / BeginTask / Promote).
//
// Source-to-predicate map (production seam):
//   InventoryCompleteC2      <- collectStructuredLiteralOperandInventory's
//                               noOpCwdTargets allowance (structured-command-risk.ts)
//   IsNoOpCd                 <- the HOST proof in buildStructuredLiteralOperandEvidence
//                               (safeRealpathSync(target, evidence.cwd) == evidence.cwd)
//   InventoryCompleteBaseline<- the pre-C2 guard `countCwdTransitions(program) > 0`
//   BoundC2 / BoundBaseline  <- pathBearingOperandsBound on the evidence map
//   RefusalOf                <- refusalClasses projection (avoidable vs
//                               independently-established path-authority-unbound)
//   Cards / Starts           <- published `ask:command` card / fixture start
//
// Abstraction boundary: this model is a FINITE relation over the reduced
// composition. It claims NO universal shell safety and NO OS containment.
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION.

include "alm02c1.global-learn-activation.dfy"

module Alm02C2 {

  import opened Alm01C1
  import opened Alm02C1
  import Alm02

  // =============================================== the reduced composition
  // One parser-proven ABSOLUTE STATIC `cd` leaf carrying the canonical id of
  // the directory the HOST resolved its target to.
  datatype CompCd = CompCd(target: nat)

  // A composition reduced to what the C2 repair touches:
  //   transitions     the parser-proven absolute static cd leaves, in order
  //   pathBearingLeaf an R0 read-only path-bearing leaf follows the cd
  //                   (`ls f`); false for a `pwd`-only composition
  //   cleanBound      every required literal operand identity resolves AND is
  //                   contained WHEN the structured literal inventory is
  //                   available — the repair NEVER changes this bit
  datatype Comp = Comp(
    transitions: seq<CompCd>,
    pathBearingLeaf: bool,
    cleanBound: bool
  )

  function ApplyCds(ts: seq<CompCd>, cwd: nat): nat
    decreases |ts|
  {
    if |ts| == 0 then cwd else ApplyCds(ts[1..], ts[0].target)
  }

  function EffectiveCwdAfter(c: Comp, cwd: nat): nat {
    ApplyCds(c.transitions, cwd)
  }

  // The HOST-proven NO-OP condition: canonical target EQUALS the evidence cwd.
  predicate IsNoOpCd(t: nat, cwd: nat) { t == cwd }

  // BASELINE (pre-C2) inventory rule: ANY cwd transition refuses the
  // supplemental literal-operand inventory.
  predicate InventoryCompleteBaseline(c: Comp) { |c.transitions| == 0 }

  // REPAIRED (C2) inventory rule: the inventory may be produced when EVERY
  // parser-proven absolute static cd transition is a host-proven no-op
  // against the evidence cwd snapshot. No transition at all keeps the
  // incumbent rule (vacuous truth).
  predicate InventoryCompleteC2(c: Comp, cwd: nat) {
    forall i :: 0 <= i < |c.transitions| ==> IsNoOpCd(c.transitions[i].target, cwd)
  }

  function BoundBaseline(c: Comp): bool {
    c.cleanBound && InventoryCompleteBaseline(c)
  }

  function BoundC2(c: Comp, cwd: nat): bool {
    c.cleanBound && InventoryCompleteC2(c, cwd)
  }

  // =============================================== the ordinary shadow facts
  function ShadowOf(bound: bool, pathBearing: bool): ShadowKind {
    if bound && !pathBearing then Allow else Ask
  }

  function RefusalOf(bound: bool, hasTransition: bool): RefusalShape {
    if !bound then NonAvoidable
    else if hasTransition then OnlyAvoidable
    else NoClass
  }

  function FactsFor(bound: bool, c: Comp): Facts {
    Facts(ShadowOf(bound, c.pathBearingLeaf), DiscretionaryOpaque,
          RefusalOf(bound, |c.transitions| > 0),
          true, true, true, true, true, true, true, true, true)
  }

  function FactsBaseline(c: Comp): Facts { FactsFor(BoundBaseline(c), c) }
  function FactsC2(c: Comp, cwd: nat): Facts { FactsFor(BoundC2(c, cwd), c) }

  // =============================================== the receiving session
  // One acknowledged durable ON, one task begin, one applicable promotion
  // with the given envelope digest (generation 2).
  function PromotedSession(owner: nat, digest: nat): Sess {
    Promote(BeginTask(Hydrate(DurableOn()), OvNone, owner), true, digest)
  }

  // MEASURED observable contract (W3): a card is published unless the
  // ordinary path was already ALLOW or Learn admitted the occurrence; a
  // receiver start happens exactly on those two paths.
  function Cards(s: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat): nat {
    if Selector(f) == OrdinaryAllow then 0
    else if AdmitC1(s, f, owner, capDigest, tokenGen) then 0
    else 1
  }

  function Starts(s: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat): nat {
    if Selector(f) == OrdinaryAllow then 1
    else if AdmitC1(s, f, owner, capDigest, tokenGen) then 1
    else 0
  }

  // ================================================ C2-1 cwd conservation
  // A host-proven no-op transition leaves the effective cwd unchanged, so
  // every later relative operand still resolves against the evidence cwd —
  // which is exactly the incumbent inventory precondition.
  lemma NoOpApply(ts: seq<CompCd>, cwd: nat)
    requires forall i :: 0 <= i < |ts| ==> ts[i].target == cwd
    ensures ApplyCds(ts, cwd) == cwd
    decreases |ts|
  {
    if |ts| > 0 {
      NoOpApply(ts[1..], cwd);
    }
  }

  lemma C2_NoOpPreservesEffectiveCwd(c: Comp, cwd: nat)
    requires InventoryCompleteC2(c, cwd)
    ensures EffectiveCwdAfter(c, cwd) == cwd
  {
    NoOpApply(c.transitions, cwd);
  }

  // ================================================ the measured witnesses
  function CwdPwdComp(cwd: nat): Comp { Comp([CompCd(cwd)], false, true) }
  function CwdLsComp(cwd: nat): Comp { Comp([CompCd(cwd)], true, true) }
  function CwdOtherComp(cwd: nat, other: nat): Comp { Comp([CompCd(other)], false, true) }
  function CwdGlobComp(cwd: nat, other: nat): Comp { Comp([CompCd(other)], true, false) }
  function NoTransitionComp(pathBearing: bool): Comp { Comp([], pathBearing, true) }

  // ================================================ C2-2 repaired admission
  // `cd <cwd>; pwd` — bound evidence, no path-bearing leaf ⇒ ordinary ALLOW,
  // zero cards, the receiver starts (objective completed).
  lemma C2_RepairedPwdZeroCards(cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures BoundC2(CwdPwdComp(cwd), cwd)
    ensures Selector(FactsC2(CwdPwdComp(cwd), cwd)) == OrdinaryAllow
    ensures Cards(PromotedSession(owner, digest), FactsC2(CwdPwdComp(cwd), cwd), owner, digest, 2) == 0
    ensures Starts(PromotedSession(owner, digest), FactsC2(CwdPwdComp(cwd), cwd), owner, digest, 2) == 1
  {
  }

  // `cd <cwd>; ls f` — bound evidence, path-bearing leaf ⇒ shadow ASK with
  // ONLY the avoidable class (cwd-composition-ineligible) ⇒ LearnAdmitted,
  // zero cards, the receiver starts; the shadow verdict is preserved.
  lemma C2_RepairedLsLearnedZeroCards(cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures BoundC2(CwdLsComp(cwd), cwd)
    ensures Selector(FactsC2(CwdLsComp(cwd), cwd)) == LearnAdmitted
    ensures Cards(PromotedSession(owner, digest), FactsC2(CwdLsComp(cwd), cwd), owner, digest, 2) == 0
    ensures Starts(PromotedSession(owner, digest), FactsC2(CwdLsComp(cwd), cwd), owner, digest, 2) == 1
  {
  }

  // ================================================ C2-3 baseline vs repaired
  // BASELINE: the same composition is refused by the pre-C2 guard ⇒
  // independently-established path-authority-unbound ⇒ Protected ⇒ one card,
  // no start.
  lemma C2_BaselinePwdPublishesCard(cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures !BoundBaseline(CwdPwdComp(cwd))
    ensures Selector(FactsBaseline(CwdPwdComp(cwd))) == Protected
    ensures Cards(PromotedSession(owner, digest), FactsBaseline(CwdPwdComp(cwd)), owner, digest, 2) == 1
    ensures Starts(PromotedSession(owner, digest), FactsBaseline(CwdPwdComp(cwd)), owner, digest, 2) == 0
  {
  }

  // The strict-reduction pair: cards strictly reduced, the objective still
  // reached in the repaired arm.
  lemma C2_StrictReductionPair(cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures Cards(PromotedSession(owner, digest), FactsBaseline(CwdPwdComp(cwd)), owner, digest, 2)
          > Cards(PromotedSession(owner, digest), FactsC2(CwdPwdComp(cwd), cwd), owner, digest, 2)
    ensures Starts(PromotedSession(owner, digest), FactsC2(CwdPwdComp(cwd), cwd), owner, digest, 2) == 1
  {
    C2_BaselinePwdPublishesCard(cwd, owner, digest);
    C2_RepairedPwdZeroCards(cwd, owner, digest);
  }

  // ================================================ C2-4 protection conserved
  // A transition that is NOT a host-proven no-op keeps the incumbent refusal:
  // independently-established path-authority-unbound ⇒ Protected ⇒ one card,
  // no start, never admitted.
  lemma C2_NonNoOpNeverAdmitted(c: Comp, cwd: nat, owner: nat, digest: nat)
    requires exists i :: 0 <= i < |c.transitions| && c.transitions[i].target != cwd
    requires owner != 0 && digest != 0
    ensures !InventoryCompleteC2(c, cwd)
    ensures !BoundC2(c, cwd)
    ensures Selector(FactsC2(c, cwd)) == Protected
    ensures !AdmitC1(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2)
    ensures Cards(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2) == 1
    ensures Starts(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2) == 0
  {
  }

  // An unresolved / uncontained operand never becomes bound: the repair does
  // NOT touch resolution or containment.
  lemma C2_UnboundOperandNeverAdmitted(c: Comp, cwd: nat, owner: nat, digest: nat)
    requires !c.cleanBound
    requires owner != 0 && digest != 0
    ensures !BoundC2(c, cwd)
    ensures Selector(FactsC2(c, cwd)) == Protected
    ensures !AdmitC1(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2)
    ensures Cards(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2) == 1
    ensures Starts(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2) == 0
  {
  }

  // Zero cards and a receiver start BOTH require the bound evidence: the
  // repair suppresses nothing and starts nothing on unbound authority.
  lemma C2_ZeroCardsRequiresBound(c: Comp, cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures Cards(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2) == 0 ==> BoundC2(c, cwd)
    ensures Starts(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, 2) == 1 ==> BoundC2(c, cwd)
  {
  }

  // The repair can only ADD bound evidence (no-op transitions), never remove
  // it: the baseline bound set is contained in the repaired one.
  lemma C2_BoundMonotone(c: Comp, cwd: nat)
    ensures BoundBaseline(c) ==> BoundC2(c, cwd)
  {
  }

  // ================================================ C2-5 record-before-suppress
  function FactsC2Unreserved(c: Comp, cwd: nat): Facts {
    Facts(ShadowOf(BoundC2(c, cwd), c.pathBearingLeaf), DiscretionaryOpaque,
          RefusalOf(BoundC2(c, cwd), |c.transitions| > 0),
          true, true, true, true, true, true, true, true, false)
  }

  lemma C2_SuppressionRequiresReservation(c: Comp, cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    // The suppression path is the ELIGIBLE ASK case: an ordinary ALLOW
    // composition (`cd <cwd>; pwd`) never consults Learn and is out of scope.
    requires Selector(FactsC2(c, cwd)) == LearnAdmitted
    ensures Selector(FactsC2Unreserved(c, cwd)) != LearnAdmitted
    ensures !AdmitC1(PromotedSession(owner, digest), FactsC2Unreserved(c, cwd), owner, digest, 2)
    ensures Cards(PromotedSession(owner, digest), FactsC2Unreserved(c, cwd), owner, digest, 2) == 1
    ensures Starts(PromotedSession(owner, digest), FactsC2Unreserved(c, cwd), owner, digest, 2) == 0
  {
  }

  // ================================================ C2-6 ownership and epoch
  lemma C2_ForeignOwnerNeverAdmits(c: Comp, cwd: nat, owner: nat, other: nat, digest: nat)
    requires owner != 0 && other != owner
    ensures !AdmitC1(PromotedSession(owner, digest), FactsC2(c, cwd), other, digest, 2)
  {
  }

  lemma C2_StaleGenerationNeverAdmits(c: Comp, cwd: nat, owner: nat, digest: nat, gen: nat)
    requires owner != 0 && digest != 0 && gen != 2
    ensures !AdmitC1(PromotedSession(owner, digest), FactsC2(c, cwd), owner, digest, gen)
  {
  }

  lemma C2_CapabilityDriftNeverAdmits(c: Comp, cwd: nat, owner: nat, digest: nat, other: nat)
    requires owner != 0 && digest != 0 && other != digest
    ensures !AdmitC1(PromotedSession(owner, digest), FactsC2(c, cwd), owner, other, 2)
  {
  }

  lemma C2_OffNeverAdmits(c: Comp, cwd: nat, owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures !AdmitC1(Disable(PromotedSession(owner, digest)), FactsC2(c, cwd), owner, digest, 2)
  {
    L3_DisableRevokesNow(PromotedSession(owner, digest));
  }

  // ================================================ C2-7 protections incl.
  // Hard floor and DENY are conserved verbatim (the incumbent C1 Selector).
  lemma C2_HardFloorConserved(owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures Selector(Facts(Ask, HardFloorRisk, OnlyAvoidable, true, true, true, true, true, true, true, true, true)) == Protected
    ensures !AdmitC1(PromotedSession(owner, digest), Facts(Ask, HardFloorRisk, OnlyAvoidable, true, true, true, true, true, true, true, true, true), owner, digest, 2)
  {
  }

  lemma C2_DenyConserved(owner: nat, digest: nat)
    requires owner != 0 && digest != 0
    ensures Selector(Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true)) == Protected
    ensures !AdmitC1(PromotedSession(owner, digest), Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true), owner, digest, 2)
  {
  }

  // ================================================ C2-8 neutral control
  // A composition with NO cwd transition is IDENTICAL in both arms — the
  // repair changes only the transition case.
  lemma C2_NeutralNoTransitionControl(cwd: nat, owner: nat, digest: nat, pathBearing: bool)
    requires owner != 0 && digest != 0
    ensures FactsBaseline(NoTransitionComp(pathBearing)) == FactsC2(NoTransitionComp(pathBearing), cwd)
    ensures Cards(PromotedSession(owner, digest), FactsBaseline(NoTransitionComp(pathBearing)), owner, digest, 2)
          == Cards(PromotedSession(owner, digest), FactsC2(NoTransitionComp(pathBearing), cwd), owner, digest, 2)
  {
  }
}


