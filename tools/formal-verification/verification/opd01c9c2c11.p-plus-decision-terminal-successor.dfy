// ACT-CLINEMM-OPD-01-C9-C2-C11-P-PLUS-DECISION-TO-TERMINAL-EXECUTABLE-CORRESPONDENCE-01
// BOUNDED P+ (AFFIRMATIVE DECISION -> EFFECTIVE TERMINAL SETTLEMENT)
// QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C9 model
// (`opd01c9c2c9.registered-bound-start-successor.dfy`, SHA-256
// 40966dbf8f0172fc0e3312d27d6e58c335010b0173ebf3cd166ae863fc97d1bb).
//
// The frozen C9 model -- and with it the frozen C8 model, C5, C4, C10, C7, C6,
// C3 and their whole transitive closure -- is included BYTE-EXACT via the
// actual include graph and is NEVER edited here. Every inherited invariant
// (C9 L0..L7 and the C8/C5/C4/C10 lemmas below them) remains in force.
//
// WHAT C11 P+ ADDS (the ONE causal chain, and nothing else)
//   bound A before mint -> genuine minted approval -> MATCHED YES consumed by
//   the production `resolvePendingToolApproval` -> the ACTUAL resolved approval
//   result returned to the runtime -> ONE genuine executor admission -> ordinary
//   same-run continuation -> authentic terminal emission / delivery /
//   terminal-owner admission -> effective committed settlement.
//
// The successor EXTENDS the frozen C9 transitions (`M9.ApplyC9`) rather than
// duplicating the lifecycle: the activation / bind / mint boundaries ARE the
// FROZEN C9 transitions. C11 adds ONLY the P+ operations and the P+ observables
// (`decisionApproved`, `resolutions`, `terminalAdmitted`, `terminalRejected`,
// `settlements`, `settledWlog`).
//
// SOURCE MAP (checked-out production source at the qualified subject):
//   `SdkController.askResponse` -> `SdkFollowupCoordinator.askResponse` ->
//        `SdkInteractionCoordinator.resolvePendingToolApproval`
//        -- consumes the MATCHED pending slot, resolves the pending approval
//        with `{approved: true}` and commits `streaming` through the writer
//        `interaction-resolve-tool-approval-yes-no` (the canonical turn-start
//        prelude commits `controller-ask-response` immediately before it).
//   `AgentRuntime` tool admission -- invokes the tool executor ONCE with the
//        production `AgentToolContext` (`runId`, `sessionId`, `iteration`).
//   `RuntimeEventAdapter` -- a SECOND `iteration_start` for the SAME `runId`
//        is the authentic same-run continuation boundary.
//   `SdkSessionEventCoordinator.handleSessionEvent` -- ONE terminal verdict
//        (`isTerminalOccurrenceAuthorized`) admits the terminal for the
//        accepted owner occurrence and rejects any other occurrence.
//   the committed terminal settlement -- the ordinary-yield branch
//        `setTurnPhase("awaiting_followup", undefined,
//        "session-event-turn-complete-resumable-straggler-preserve")`.
//
// NON-VACUITY: every lemma is proved for the CONCRETE distinct trace symbols
// (`RunOccA` = 11, `ApvOccA` = 1001) inherited from C9, and the harness
// `opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy` EXECUTES these
// functions. No `assume`, no `{:axiom}`, no `verify false`, no weakened
// inherited invariant.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c9.registered-bound-start-successor.dfy"
module Opd01C9C2C11PPlusSuccessor {

  import M9 = Opd01C9C2C9RegisteredBoundStartSuccessor
  import C5 = Opd01C9C2C5POwnership

  // The SAME two distinct trace-local namespaces, inherited (never re-invented).
  function RunOccA(): nat { M9.RunOccA() }
  function ApvOccA(): nat { M9.ApvOccA() }

  // THE C11 P+ SOURCE-MAPPED WRITER ALPHABET (production facts; see header).
  // (the C9 writers are inherited from `M9` and referenced, never re-declared)
  function WAskResponse(): string { "controller-ask-response" }
  function WApprovalResolve(): string { "interaction-resolve-tool-approval-yes-no" }
  function WTerminalYield(): string { "session-event-turn-complete-resumable-straggler-preserve" }

  function PhaseAwaitingFollowup(): string { "awaiting_followup" }

  // THE C11 APPROVAL-WRITER PREDICATE over the ACTUAL bounded writer alphabet
  // of this trace. The C9 predicate covered only the mint; the P+ decision
  // publication adds the resolve writer (matching the production /approval/i
  // classification the witness reads from the committed write log).
  function IsC11ApprovalWriter(w: string): bool {
    w == M9.WApprovalHandle() || w == WApprovalResolve()
  }

  function C11ApprovalWriters(s: seq<string>): nat {
    if |s| == 0 then 0
    else (if IsC11ApprovalWriter(s[0]) then 1 else 0) + C11ApprovalWriters(s[1..])
  }

  // THE BOUNDED C11 P+ OBSERVATION: the FROZEN C9 observation embedded
  // verbatim (no duplicated lifecycle state) plus ONLY the P+ observables.
  datatype C11Obs = C11Obs(
    c9: M9.C9Obs,
    decisionApproved: bool,
    resolutions: nat,
    terminalAdmitted: nat,
    terminalRejected: nat,
    settlements: nat,
    settledWlog: seq<string>
  )

  function C11Init(): C11Obs { C11Obs(M9.C9Init(), false, 0, 0, 0, 0, []) }

  // Carry an observation through a FROZEN C9 transition: the P+ observables are
  // UNTOUCHED by the inherited activation / bind / mint boundaries.
  function StepC9(o: C11Obs, op: M9.C9Op): C11Obs {
    C11Obs(M9.ApplyC9(o.c9, op), o.decisionApproved, o.resolutions,
           o.terminalAdmitted, o.terminalRejected, o.settlements, o.settledWlog)
  }

  // The declared P+ operation alphabet.
  datatype C11Op =
    | OpDecisionYes()
    | OpExecutorAdmit()
    | OpContinuation()
    | OpTerminal(occ: nat)
    | OpSettle()


  // =====================================================================
  // THE P+ OBSERVATION TRANSITION. Every aggregate is an INDEPENDENT delta
  // computed from the EXECUTED composed operation -- never a phase-derived
  // count and never an expected table.
  // =====================================================================
  function ApplyC11(o: C11Obs, op: C11Op): C11Obs {
    match op
    case OpDecisionYes() =>
      // The MATCHED affirmative decision. It settles ONLY a LIVE pending
      // approval: with no live slot the transition is a strict no-op (the
      // production stale/unbound refusal). The consume clears the slot,
      // commits the canonical turn-start `streaming` write and the resolve
      // write, and returns ONE resolved affirmative result. It touches NO
      // accepted-owner authority and admits NO executor.
      if o.c9.approvalSlot == 0 then o
      else C11Obs(
        o.c9.(approvalSlot := 0,
              writer := WApprovalResolve(),
              normWrites := o.c9.normWrites + 2,
              phase := M9.PhaseStreaming(),
              wlog := o.c9.wlog + [WAskResponse(), WApprovalResolve()]),
        true, o.resolutions + 1, o.terminalAdmitted, o.terminalRejected,
        o.settlements, o.settledWlog)
    case OpExecutorAdmit() =>
      // ONE genuine executor admission, admitted ONLY by an actually resolved
      // affirmative decision; a second admission at the same boundary admits
      // nothing (the executor counter saturates at ONE for this bounded trace).
      if o.decisionApproved && o.c9.executor == 0 then
        C11Obs(o.c9.(executor := 1), o.decisionApproved, o.resolutions,
               o.terminalAdmitted, o.terminalRejected, o.settlements, o.settledWlog)
      else o
    case OpContinuation() =>
      // The ordinary SAME-RUN continuation: the authentic second
      // `iteration_start` of the SAME run identity. It advances the transport
      // counters exactly like any authentic emission and touches NOTHING else:
      // the accepted owner, the generation and the committed boundary are
      // conserved (no new activation, no new owner).
      C11Obs(
        o.c9.(emitted := o.c9.emitted + 1,
              fanoutInvocations := o.c9.fanoutInvocations + o.c9.listenersTotal,
              authorityDeliveries := o.c9.authorityDeliveries
                + (if o.c9.registered then M9.ProdAuthorityCallback() else 0)),
        o.decisionApproved, o.resolutions, o.terminalAdmitted, o.terminalRejected,
        o.settlements, o.settledWlog)
    case OpTerminal(occ) =>
      // The authentic terminal emission / registered delivery. The ONE
      // accepted-owner admission verdict admits ONLY the accepted owner
      // occurrence; any other occurrence is rejected and changes NOTHING.
      if occ == C5.OwnerOcc(o.c9.comp) && occ != 0 then
        C11Obs(o.c9, o.decisionApproved, o.resolutions, occ,
               o.terminalRejected, o.settlements, o.settledWlog)
      else
        C11Obs(o.c9, o.decisionApproved, o.resolutions, o.terminalAdmitted,
               if occ == 0 then o.terminalRejected else occ, o.settlements,
               o.settledWlog)
    case OpSettle() =>
      // THE EFFECTIVE COMMITTED SETTLEMENT: the ordinary-yield branch commits
      // `awaiting_followup` through the yield writer. It is admissible ONLY
      // for an ADMITTED terminal occurrence and commits AT MOST ONCE: a second
      // settlement attempt is a strict no-op (a settlement is not re-minted).
      if o.terminalAdmitted == 0 || o.settlements != 0 then o
      else C11Obs(
        o.c9.(writer := WTerminalYield(),
              normWrites := o.c9.normWrites + 1,
              phase := PhaseAwaitingFollowup(),
              wlog := o.c9.wlog + [WTerminalYield()]),
        o.decisionApproved, o.resolutions, o.terminalAdmitted,
        o.terminalRejected, 1, o.settledWlog + [WTerminalYield()])
  }

  // =====================================================================
  // THE BOUNDED P+ TRACE. The first three boundaries are the FROZEN C9
  // transitions; the remaining six are the C11 P+ chain.
  // =====================================================================
  function Pos00_PreActivation(): C11Obs { C11Init() }
  function Pos01_Activated(): C11Obs { StepC9(Pos00_PreActivation(), M9.OpActivateInitTask(true)) }
  function Pos02_Bound(): C11Obs { StepC9(Pos01_Activated(), M9.OpBindStart(RunOccA())) }
  function Pos03_Minted(): C11Obs { StepC9(Pos02_Bound(), M9.OpMintApproval(ApvOccA())) }
  function Pos04_Decided(): C11Obs { ApplyC11(Pos03_Minted(), OpDecisionYes()) }
  function Pos05_Admitted(): C11Obs { ApplyC11(Pos04_Decided(), OpExecutorAdmit()) }
  function Pos06_Continued(): C11Obs { ApplyC11(Pos05_Admitted(), OpContinuation()) }
  function Pos07_Terminal(): C11Obs { ApplyC11(Pos06_Continued(), OpTerminal(RunOccA())) }
  function Pos08_Settled(): C11Obs { ApplyC11(Pos07_Terminal(), OpSettle()) }

  // A duplicate / second settlement attempt on the SETTLED observation (the
  // idle-re-settlement discriminator used by the settlement-multiplicity lemma).
  function Pos_DuplicateSettlement(): C11Obs { ApplyC11(Pos08_Settled(), OpSettle()) }
  // A duplicate executor admission attempt at the SAME admission boundary.
  function Pos_DuplicateExecutor(): C11Obs { ApplyC11(Pos05_Admitted(), OpExecutorAdmit()) }
  // A FOREIGN terminal occurrence (a superseded run) reaching the admission.
  function Pos_ForeignTerminal(): C11Obs { ApplyC11(Pos06_Continued(), OpTerminal(ApvOccA())) }
  // The approval-free refusal control: a decision with NO live approval slot.
  function Pos_DecisionWithoutLiveApproval(): C11Obs { ApplyC11(Pos02_Bound(), OpDecisionYes()) }


  // =====================================================================
  // C11 P+ SUCCESSOR LEMMAS -- the explicit P+ mapping obligations. No
  // `assume`, no `{:axiom}`, no `verify false`. The frozen C9 L0..L7 (and the
  // C8/C5/C4/C10 lemmas below them) remain in force in the included modules.
  // =====================================================================

  // C11_L0 -- THE MATCHED AFFIRMATIVE DECISION CONSUMES EXACTLY ONE LIVE
  // REQUEST. The live minted slot is cleared, exactly ONE resolution is
  // returned, the decision is affirmative, and the accepted owner / generation
  // / displaced occurrence / pending-start are CONSERVED (no new activation).
  lemma C11_L0_MatchedDecisionConsumesOneLiveRequest()
    ensures
      var m := Pos03_Minted();
      var d := Pos04_Decided();
      m.c9.approvalSlot == ApvOccA() &&
      d.c9.approvalSlot == 0 &&
      d.decisionApproved &&
      d.resolutions == 1 &&
      d.c9.phase == M9.PhaseStreaming() &&
      d.c9.writer == WApprovalResolve() &&
      d.c9.normWrites == m.c9.normWrites + 2 &&
      d.c9.wlog == m.c9.wlog + [WAskResponse(), WApprovalResolve()] &&
      C5.OwnerOcc(d.c9.comp) == C5.OwnerOcc(m.c9.comp) &&
      C5.Generation(d.c9.comp) == C5.Generation(m.c9.comp) &&
      C5.DisplacedOcc(d.c9.comp) == C5.DisplacedOcc(m.c9.comp) &&
      C5.PendingStart(d.c9.comp) == C5.PendingStart(m.c9.comp) &&
      C5.OwnerOcc(d.c9.comp) == RunOccA() &&
      d.c9.executor == 0
  { }

  // C11_L1 -- A DECISION WITHOUT A LIVE REQUEST IS A STRICT NO-OP. With no
  // minted pending approval the affirmative transition settles NOTHING and
  // changes NOTHING (the production stale/unbound refusal).
  lemma C11_L1_DecisionWithoutLiveApprovalIsNoOp()
    ensures
      var b := Pos02_Bound();
      var x := Pos_DecisionWithoutLiveApproval();
      b.c9.approvalSlot == 0 &&
      x == b &&
      !x.decisionApproved &&
      x.resolutions == 0 &&
      x.c9 == b.c9
  { }

  // C11_L2 -- EXACTLY ONE MATCHING EXECUTOR ADMISSION. An admitted executor
  // exists ONLY after the resolved affirmative decision, admits exactly ONCE,
  // and a duplicate admission at the same boundary admits nothing.
  lemma C11_L2_ExactlyOneMatchingExecutorAdmission()
    ensures
      var d := Pos04_Decided();
      var a := Pos05_Admitted();
      var dup := Pos_DuplicateExecutor();
      d.c9.executor == 0 &&
      a.c9.executor == 1 &&
      dup.c9.executor == 1 &&
      dup.c9 == a.c9 &&
      a.c9.approvalSlot == 0 &&
      C5.OwnerOcc(a.c9.comp) == RunOccA()
  { }

  // C11_L3 -- THE SAME-RUN CONTINUATION ADMITS NO NEW ACTIVATION. The
  // authentic second iteration advances ONLY the transport counters and
  // conserves the accepted owner, generation, pending-start, the committed
  // boundary and the settlement state (no new activation, no new owner).
  lemma C11_L3_SameRunContinuationWithoutFreshActivation()
    ensures
      var a := Pos05_Admitted();
      var c := Pos06_Continued();
      c.c9.emitted == a.c9.emitted + 1 &&
      c.c9.fanoutInvocations == a.c9.fanoutInvocations + a.c9.listenersTotal &&
      c.c9.authorityDeliveries == a.c9.authorityDeliveries + M9.ProdAuthorityCallback() &&
      C5.OwnerOcc(c.c9.comp) == C5.OwnerOcc(a.c9.comp) &&
      C5.Generation(c.c9.comp) == C5.Generation(a.c9.comp) &&
      C5.PendingStart(c.c9.comp) == C5.PendingStart(a.c9.comp) &&
      C5.DisplacedOcc(c.c9.comp) == C5.DisplacedOcc(a.c9.comp) &&
      c.c9.phase == a.c9.phase &&
      c.c9.writer == a.c9.writer &&
      c.c9.normWrites == a.c9.normWrites &&
      c.c9.wlog == a.c9.wlog &&
      c.settlements == a.settlements &&
      c.settlements == 0 &&
      c.c9.executor == a.c9.executor &&
      c.c9.executor == 1
  { }


  // C11_L4 -- THE TERMINAL IS ADMITTED ONLY FOR THE ADMITTED OCCURRENCE. The
  // accepted owner occurrence is admitted; a FOREIGN occurrence is rejected and
  // changes NOTHING (no admission, no settlement).
  lemma C11_L4_TerminalAdmittedOnlyForTheAdmittedOccurrence()
    ensures
      var c := Pos06_Continued();
      var t := Pos07_Terminal();
      var f := Pos_ForeignTerminal();
      t.terminalAdmitted == RunOccA() &&
      t.terminalRejected == 0 &&
      f.terminalAdmitted == 0 &&
      f.terminalRejected == ApvOccA() &&
      f.c9 == c.c9 &&
      f.settlements == 0 &&
      ApplyC11(f, OpSettle()) == f
  { }

  // C11_L5 -- EXACTLY ONE EFFECTIVE COMMITTED SETTLEMENT, DERIVED FROM THE
  // ACTUAL ORDINARY-YIELD BRANCH. The settlement commits the ordinary-yield
  // phase through the yield writer, and a duplicate settlement is a no-op: a
  // settlement is never re-minted (delivery is not settlement).
  lemma C11_L5_ExactlyOneEffectiveCommittedSettlement()
    ensures
      var t := Pos07_Terminal();
      var s := Pos08_Settled();
      var dup := Pos_DuplicateSettlement();
      t.settlements == 0 &&
      s.settlements == 1 &&
      dup == s &&
      dup.settlements == 1 &&
      s.settledWlog == [WTerminalYield()] &&
      s.c9.phase == PhaseAwaitingFollowup() &&
      s.c9.writer == WTerminalYield() &&
      s.c9.normWrites == t.c9.normWrites + 1 &&
      s.c9.wlog == t.c9.wlog + [WTerminalYield()] &&
      C5.OwnerOcc(s.c9.comp) == RunOccA() &&
      C5.Generation(s.c9.comp) == C5.Generation(t.c9.comp) &&
      s.c9.executor == 1 &&
      s.decisionApproved && s.resolutions == 1 &&
      C11ApprovalWriters(s.c9.wlog) == 2 &&
      !IsC11ApprovalWriter(WTerminalYield())
  {
    assert Pos07_Terminal().c9.wlog ==
      [M9.WReseed(), M9.WInitTask(), M9.WApprovalHandle(), M9.WLegacyAlias(),
       WAskResponse(), WApprovalResolve()];
    assert Pos08_Settled().c9.wlog ==
      [M9.WReseed(), M9.WInitTask(), M9.WApprovalHandle(), M9.WLegacyAlias(),
       WAskResponse(), WApprovalResolve(), WTerminalYield()];
    assert IsC11ApprovalWriter(M9.WApprovalHandle());
    assert IsC11ApprovalWriter(WApprovalResolve());
    assert !IsC11ApprovalWriter(M9.WReseed());
    assert !IsC11ApprovalWriter(M9.WInitTask());
    assert !IsC11ApprovalWriter(M9.WLegacyAlias());
    assert !IsC11ApprovalWriter(WAskResponse());
    assert !IsC11ApprovalWriter(WTerminalYield());
    assert C11ApprovalWriters(Pos07_Terminal().c9.wlog) == 2;
    assert C11ApprovalWriters(Pos08_Settled().c9.wlog) == 2;
  }

  // C11_L6 -- NON-VACUOUS REACHABILITY OF THE WHOLE P+ CHAIN. Every boundary
  // above is reached on the concrete distinct symbols.
  lemma C11_L6_NonVacuousReachabilityOfThePPlusChain()
    ensures
      RunOccA() != ApvOccA() &&
      Pos02_Bound().c9.approvalSlot == 0 &&
      Pos03_Minted().c9.approvalSlot == ApvOccA() &&
      Pos04_Decided().resolutions == 1 &&
      Pos05_Admitted().c9.executor == 1 &&
      Pos06_Continued().c9.emitted == 2 &&
      Pos07_Terminal().terminalAdmitted == RunOccA() &&
      Pos08_Settled().settlements == 1
  { }
}

