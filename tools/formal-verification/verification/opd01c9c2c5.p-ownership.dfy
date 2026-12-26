// ACT-CLINEMM-OPD-01-C9-C2-C5-P-POSITIVE-NEGATIVE-OWNERSHIP-CORRESPONDENCE-01
// BOUNDED P+ (matched bound YES) / P- (matched bound NO) OWNERSHIP CORRESPONDENCE
// QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C4 P relation.
//
// The frozen C4 model `opd01c9c2c4.p-interaction.dfy` (SHA-256
// 413dff0dd95b8d9810a0f4a0537f4f5f0f27ec67af27e6689b236215b8d3a519) is included
// BYTE-EXACT and is NEVER edited here. So are every C10/C7/C6/C5/C4/C8/C3 byte.
//
// WHAT C4 LEFT MISSING (the ownership seam this successor closes)
// --------------------------------------------------------------
// C4 delivered two genuine approval-observation rows and five compared fields
// but NO explicit semantic lemma set, and its real-seam witness compared only
// `phase`, `writer`, `execPos`, `dispatch`, `aSlotPresent` -- declaring the whole
// accepted-runtime-owner projection MODEL-ONLY. This file supplies the explicit
// L1..L6 semantic lemmas over the SAME frozen C4 relation plus the accepted
// runtime owner conserved inside the frozen C10 composed authority (`comp`).
//
// APPROVAL-SLOT OWNERSHIP != ACCEPTED-RUNTIME OWNERSHIP
// ----------------------------------------------------
// `PObs.approvalSlot` is the minted approval-REQUEST identity occurrence (the
// `apv1.<session>.<epoch>.<messageTs>.<toolCallId>` slot the emitter publishes).
// `comp.base.owner` is the RUNTIME ACCEPTED-OWNER occurrence (the execution run
// identity the coordinator binds from the runtime's own independent start
// publication). They are DISTINCT authorities and are never aliased here.
//
// SOURCE MAP (checked-out production source at the qualified subject)
// -------------------------------------------------------------------
//   A1 `SdkSessionEventCoordinator.bindAcceptedOwnerOccurrence(runId)`: binds
//      `acceptedOwnerRunId` ONLY from an independently transported runtime
//      identity, clears `acceptedOwnerPendingStart`, clears the single displaced
//      slot and advances `acceptedOwnerGeneration`. A differing occurrence while
//      an owner is bound is a NO-OP (owner preserved, generation preserved).
//      => frozen `comp.base.owner` / `pendingStart` / `generation` / `displaced`.
//   A2 `SdkInteractionCoordinator.resolvePendingToolApproval(...)`: clears the
//      pending approval slot ONCE and resolves the approval promise with
//      `approved = (responseType === "yesButtonClicked")`; a non-matching
//      identity writes `awaiting_approval` and leaves the slot OPEN.
//      => frozen `PObs.approvalSlot` / `approvals` / `denials` / `writer`.
//   A3 `SdkController.askResponse` entry guard + `performCanonicalTurnStart`:
//      the bound-decision entry refusal (S1) and the committed `streaming` write
//      with writer `controller-ask-response` (S2).
//   A4 The registered terminal callback path: the runtime's own `done`
//      publication is admitted ONLY for the bound accepted owner
//      (`isTerminalOccurrenceAuthorized`); an unbound/foreign occurrence is
//      REJECTED (total no-op). => frozen `ApplyP(_, OpTerminal(r))`.
//
// NON-VACUITY: every lemma below has executable witnesses in the harness file
// `opd01c9c2c5.p-ownership.harness.dfy`. No `assume`, no `axiom`, no
// `verify false`, and no weakened inherited invariant is introduced here.

include "opd01c9c2c4.p-interaction.dfy"


module Opd01C9C2C5POwnership {

  import P4 = Opd01C9C2C4PInteraction
  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity

  // =====================================================================
  // READ-ONLY ACCEPTED-RUNTIME-OWNER PROJECTIONS.
  //
  // Pure projections of the FROZEN C10 composed state (A1). They add no
  // authority and no lifecycle: they make the accepted-runtime owner explicit so
  // a lemma can state its conservation, and so the compiled oracle emits the
  // ACTUAL owner occurrence rather than a model-only diagnostic.
  // =====================================================================
  function OwnerRun(c: C4.Comp): C8.OptRun { c.base.owner }

  function OwnerOcc(c: C4.Comp): nat {
    if c.base.owner.YesRun? then c.base.owner.r else 0
  }

  function PendingStart(c: C4.Comp): bool { c.base.pendingStart }

  function Generation(c: C4.Comp): nat { c.base.generation }

  function DisplacedRun(c: C4.Comp): C8.OptRun { c.base.displaced }

  function DisplacedOcc(c: C4.Comp): nat {
    if c.base.displaced.YesRun? then c.base.displaced.r else 0
  }

  function EffCount(c: C4.Comp): nat { c.effectiveCount }

  function Truthful(c: C4.Comp): C4.TruthfulPhase { c.truthful }

  // =====================================================================
  // THE CONDITIONAL ENVIRONMENT PREMISES (explicit, never assumed).
  //
  // The lemmas are CONDITIONAL on the production facts that make the trace
  // real. A caller that cannot establish them gets no conclusion:
  //   E1 (registered delivery)  the response travels the ACTUAL registered
  //      controller entry (frozen `RespondP`), never a resolver shortcut.
  //   E2 (matched identity)     the submitted approval-request identity is the
  //      CURRENT live pending approval occurrence (`HasMatchP`).
  //   E3 (bound accepted owner) an accepted runtime owner occurrence IS BOUND
  //      (`OwnerRun(o.comp).YesRun?`) -- slot presence alone is NOT authority.
  //   E4 (current operation)    the frozen composed step is fenced by
  //      `opCurrent = true` (the frozen `ComposedStep10` no-op otherwise).
  // =====================================================================
  predicate MatchedBoundDecision(o: P4.PObs, d: P4.PDecision, identity: nat) {
    P4.IsBoundP(d, identity) && P4.HasMatchP(o, identity)
  }

  predicate AcceptedOwnerBound(o: P4.PObs) {
    OwnerRun(o.comp).YesRun?
  }

  // =====================================================================
  // THE FROZEN-C10 DELEGATION FACTS THE LEMMAS DEPEND ON.
  // =====================================================================
  lemma CommittedStreamingConservesAcceptedOwner(c: C4.Comp)
    ensures var r := P4.ComposedStreaming(c, true);
            OwnerRun(r) == OwnerRun(c) &&
            PendingStart(r) == PendingStart(c) &&
            Generation(r) == Generation(c) &&
            DisplacedRun(r) == DisplacedRun(c) &&
            EffCount(r) == EffCount(c)
  { }

  lemma TerminalConservesAcceptedOwner(c: C4.Comp, r: nat)
    ensures OwnerRun(P4.ComposedTerminal5(c, true, r)) == OwnerRun(c)
  { }

  // =====================================================================
  // L1 -- GENUINE MATCHED BOUND YES.
  //
  // Consumes PRECISELY the matched slot, records EXACTLY ONE affirmative
  // decision, admits the executor EXACTLY ONCE and records NO denial.
  // =====================================================================
  lemma L1_MatchedBoundYesConsumesMatchedSlotOnce(o: P4.PObs, identity: nat)
    requires MatchedBoundDecision(o, P4.DYes, identity)
    ensures var r := P4.ApplyP(o, P4.OpRespond(P4.DYes, identity));
            r.approvalSlot == 0 &&
            r.approvals == o.approvals + 1 &&
            r.denials == o.denials &&
            r.execPos == o.execPos + 1 &&
            r.execNeg == o.execNeg &&
            r.questionSlot == o.questionSlot &&
            r.questions == o.questions
  { }

  // =====================================================================
  // L2 -- GENUINE MATCHED BOUND NO.
  //
  // Consumes PRECISELY the matched slot, records EXACTLY ONE denial, and
  // NEVER records an affirmative executor admission.
  // =====================================================================
  lemma L2_MatchedBoundNoDeniesWithoutAffirmativeAdmission(o: P4.PObs, identity: nat)
    requires MatchedBoundDecision(o, P4.DNo, identity)
    ensures var r := P4.ApplyP(o, P4.OpRespond(P4.DNo, identity));
            r.approvalSlot == 0 &&
            r.denials == o.denials + 1 &&
            r.approvals == o.approvals &&
            r.execPos == o.execPos &&
            r.execNeg == o.execNeg + 1 &&
            r.questionSlot == o.questionSlot &&
            r.questions == o.questions
  { }

  // =====================================================================
  // L3 -- BOTH CONSUMED DECISIONS CONSERVE THE ACCEPTED RUNTIME OWNER.
  //
  // The decisive ownership invariant C4 never stated: a consumed decision
  // conserves the accepted owner occurrence, the pending-start flag, the
  // displaced slot and the generation, and performs NO fresh trusted
  // activation and NO direct-send dispatch.
  // =====================================================================
  lemma L3_ConsumedDecisionConservesAcceptedOwner(o: P4.PObs, d: P4.PDecision, identity: nat)
    requires MatchedBoundDecision(o, d, identity)
    ensures var r := P4.ApplyP(o, P4.OpRespond(d, identity));
            OwnerRun(r.comp) == OwnerRun(o.comp) &&
            OwnerOcc(r.comp) == OwnerOcc(o.comp) &&
            PendingStart(r.comp) == PendingStart(o.comp) &&
            DisplacedRun(r.comp) == DisplacedRun(o.comp) &&
            Generation(r.comp) == Generation(o.comp) &&
            r.dispatch == o.dispatch
  { }



  // =====================================================================
  // L4 -- PUBLICATION IS NOT OWNER AUTHORITY.
  //
  // The legitimate committed `streaming` publication and the decision-record
  // write are DISCRIMINATED by the writer identity and the committed-write
  // sequence, and NEITHER creates owner authority: the accepted owner
  // occurrence and the effective publication count are conserved.
  // =====================================================================
  lemma L4_DecisionPublicationDoesNotCreateOwnerAuthority(o: P4.PObs, identity: nat)
    requires MatchedBoundDecision(o, P4.DYes, identity)
    ensures var r := P4.ApplyP(o, P4.OpRespond(P4.DYes, identity));
            OwnerRun(r.comp) == OwnerRun(o.comp) &&
            EffCount(r.comp) == EffCount(o.comp) &&
            r.writer == P4.WApprovalYesNo() &&
            r.seqn ==
              o.seqn +
              (if P4.ComposedStreaming(o.comp, true) != o.comp then 1 else 0) + 1
  { }

  // =====================================================================
  // L5 -- SAME-AUTHENTIC-OWNER TERMINAL.
  //
  // (a) the bound accepted owner's OWN authentic terminal is admitted through
  //     the existing composed admission/application, settles EFFECTIVELY
  //     ONCE when no terminal authority is already committed, and is NEVER
  //     counted as a new occurrence (the owner occurrence is conserved);
  // (b) a WRONG occurrence cannot acquire authority: it is rejected by the
  //     frozen admission fence, so it settles nothing and binds nothing.
  // =====================================================================
  lemma L5_SameOwnerAuthenticTerminalSettlesWithoutNewOccurrence(o: P4.PObs, r: nat)
    requires OwnerRun(o.comp) == C8.YesRun(r)
    requires !C4.IsTerminalAuthority(o.comp.truthful)
    ensures var t := P4.ApplyP(o, P4.OpTerminal(r));
            t.comp.effectiveCount == o.comp.effectiveCount + 1 &&
            OwnerRun(t.comp) == OwnerRun(o.comp) &&
            OwnerOcc(t.comp) == OwnerOcc(o.comp) &&
            Generation(t.comp) == Generation(o.comp) &&
            PendingStart(t.comp) == PendingStart(o.comp) &&
            t.writer == P4.WTerminal()
  {
    // the registered producer terminal for the BOUND accepted owner is ADMITTED
    // by the frozen admission fence (owner occurrence matches the arrival)
    assert C8.Admits(o.comp.base, C8.YesRun(r));
    // the frozen composed terminal step unfolds to the frozen C4 terminal
    // relation over the observed applied terminal and the blocker-free context
    assert P4.ComposedTerminal5(o.comp, true, r) ==
      C4.ComposedTerminal(
        o.comp,
        M10.AppliedObs10(r, true, true),
        P4.NoBlock10()
      );
    // the frozen derived truthful phase of an admitted, APPLIED, uninterrupted
    // blocker-free terminal is `TResumable` -- which IS terminal authority
    assert C4.DerivedTruthfulPhase(
      o.comp,
      M10.AppliedObs10(r, true, true),
      P4.NoBlock10()
    ) == C4.TResumable;
    // and this state does not already hold terminal authority, so the frozen
    // composed terminal settles EFFECTIVELY once (not a straggler no-op)
    assert C4.IsTerminalAuthority(C4.TResumable);
    var c2 := P4.ComposedTerminal5(o.comp, true, r);
    assert c2.effectiveCount == o.comp.effectiveCount + 1;
    assert P4.ApplyP(o, P4.OpTerminal(r)).comp == c2;
  }

  lemma L5_WrongOccurrenceTerminalCannotAcquireAuthority(o: P4.PObs, r: nat)
    requires OwnerRun(o.comp).YesRun?
    requires r != OwnerOcc(o.comp)
    // a committed non-idle phase is the branch in which the frozen admission
    // fence guards the BOUND owner (committed `idle` is the no-owner legacy
    // path and is NOT claimed here)
    requires o.comp.base.phase != C8.Idle
    ensures var t := P4.ApplyP(o, P4.OpTerminal(r));
            EffCount(t.comp) == EffCount(o.comp) &&
            OwnerRun(t.comp) == OwnerRun(o.comp) &&
            Generation(t.comp) == Generation(o.comp)
  {
    // the arrival occurrence differs from the bound accepted owner => the
    // frozen admission fence REJECTS it, so the composed terminal is a no-op
    assert !C8.Admits(o.comp.base, C8.YesRun(r));
    assert P4.ComposedTerminal5(o.comp, true, r) == o.comp;
  }

  // =====================================================================
  // L6 -- BOUNDED POSITIVE REACHABILITY FOR BOTH ACTUAL DECISION TRACES.
  //
  // Non-vacuity: the premises of L1..L5 are SATISFIABLE and the full traces
  // (activation -> bind the accepted owner -> genuine pending approval ->
  // matched decision -> same-owner terminal) actually REACH the conclusions.
  // No lemma above is proved from an impossible premise.
  // =====================================================================
  function TraceAccepted(r: nat): P4.PObs {
    P4.ApplyP(P4.PInit(), P4.OpActivate(r))
  }

  lemma L6_MatchedYesTraceIsReachableAndSettles(r: nat)
    requires r > 0
    ensures
      var a := TraceAccepted(r);
      var p := P4.ApplyP(a, P4.OpMintApproval(r));
      var y := P4.ApplyP(p, P4.OpRespond(P4.DYes, r));
      var t := P4.ApplyP(y, P4.OpTerminal(r));
      // the accepted runtime owner is genuinely BOUND before the approval opens
      OwnerRun(a.comp) == C8.YesRun(r) &&
      // the approval slot is the minted approval identity, DISTINCT from the
      // accepted runtime owner occurrence
      p.approvalSlot == r &&
      OwnerOcc(p.comp) == r &&
      // the decision premises of L1..L4 actually hold on this state
      MatchedBoundDecision(p, P4.DYes, r) &&
      AcceptedOwnerBound(p) &&
      // matched YES: one affirmative decision, one executor admission
      y.approvalSlot == 0 && y.approvals == 1 && y.denials == 0 && y.execPos == 1 &&
      // the accepted runtime owner is CONSERVED through the decision
      OwnerRun(y.comp) == C8.YesRun(r) &&
      Generation(y.comp) == Generation(p.comp) &&
      PendingStart(y.comp) == PendingStart(p.comp) &&
      DisplacedRun(y.comp) == DisplacedRun(p.comp) &&
      y.writer == P4.WApprovalYesNo() &&
      // same-owner terminal settles effectively ONCE, no new occurrence
      EffCount(t.comp) == EffCount(y.comp) + 1 &&
      OwnerRun(t.comp) == C8.YesRun(r)
  { }

  lemma L6_MatchedNoTraceIsReachableAndDenies(r: nat)
    requires r > 0
    ensures
      var a := TraceAccepted(r);
      var p := P4.ApplyP(a, P4.OpMintApproval(r));
      var n := P4.ApplyP(p, P4.OpRespond(P4.DNo, r));
      var t := P4.ApplyP(n, P4.OpTerminal(r));
      OwnerRun(a.comp) == C8.YesRun(r) &&
      p.approvalSlot == r && OwnerOcc(p.comp) == r &&
      MatchedBoundDecision(p, P4.DNo, r) &&
      // matched NO: one denial, NO affirmative executor admission
      n.approvalSlot == 0 && n.denials == 1 && n.approvals == 0 && n.execPos == 0 &&
      // the accepted runtime owner is CONSERVED through the denial
      OwnerRun(n.comp) == C8.YesRun(r) &&
      Generation(n.comp) == Generation(p.comp) &&
      PendingStart(n.comp) == PendingStart(p.comp) &&
      DisplacedRun(n.comp) == DisplacedRun(p.comp) &&
      n.writer == P4.WApprovalYesNo() &&
      // same-owner terminal still settles effectively ONCE for the SAME A
      EffCount(t.comp) == EffCount(n.comp) + 1 &&
      OwnerRun(t.comp) == C8.YesRun(r)
  { }
}

