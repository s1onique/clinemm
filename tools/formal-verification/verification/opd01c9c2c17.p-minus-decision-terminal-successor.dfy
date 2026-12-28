// ACT-CLINEMM-OPD-01-C9-C2-C17-P-MINUS-DENIED-OUTCOME-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
// BOUNDED P- (MATCHED USER *NO* DECISION -> DENIED TOOL-FINISHED OUTCOME ->
// SAME-RUN CONTINUATION -> AUTHENTIC TERMINAL ADMISSION -> EFFECTIVE COMMITTED
// SETTLEMENT) QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C12 P+
// successor (`opd01c9c2c12.p-plus-executor-admission-successor.dfy`, SHA-256
// f6f9f9d466b1ddf19511d03ae9b4a1dc60832ab52120f5bd52888bc1a4ccbcb6).
//
// The frozen C12 successor -- and with it the frozen C11 P+ model, the frozen
// C9 model, C8, C5, C4, C10, C7, C6, C3 and their whole transitive closure --
// is included BYTE-EXACT via the actual include graph and is NEVER edited here.
// Every inherited invariant (C12 L0/L2/L5, C11 L0..L6, C9 L0..L7 and the
// C8/C5/C4/C10 lemmas below them) remains in force unchanged.
//
// WHAT C17 P- ADDS (the ONE denial causal chain, and nothing else)
//   genuine bound activation -> bound A before mint -> genuine minted approval
//   -> MATCHED LIVE *NO* consumed by the production resolver (EXPLICIT typed
//      boolean false, exactly one resolution) -> the runtime's genuine
//      `tool-finished` DENIED OUTCOME for the matching tool/run/iteration (the
//      PRODUCER observation) -> the SAME denied result carried into the NEXT
//      model request's `message.content` (an INDEPENDENT CONSUMER observation,
//      which does NOT create or reorder the producer row) -> ordinary same-run
//      continuation (authentic second `iteration_start`, no new activation, no
//      executor) -> authentic terminal admission for the accepted owner
//      occurrence -> ONE source-mapped effective committed settlement.
//
// SOURCE MAP (production source at the qualified subject):
//   `SdkInteractionCoordinator.resolvePendingToolApproval` -- consumes the
//        matched pending slot and resolves the pending approval. For the C17
//        P- trace the resolved typed value is the boolean FALSE.
//   `sdk/packages/agents/src/agent-runtime.ts:13808-13822` -- `!approval.approved`
//        sets `approvalOutcome = "rejected"`, `skipReason = approval.reason`
//        and APPENDS the production `TOOL_REJECTION_SUFFIX`;
//        `:14399-14427` builds `createMessage("tool", [{type:"tool-result",
//        toolCallId, toolName, output, isError}])` and emits `tool-finished`.
//        `:13796-13800` is the policy-DISABLED skip (approvalOutcome "skipped")
//        which is a DIFFERENT control class and never reaches the denial path.
//   `sdk/packages/shared/src/agent.ts:215-218` -- `AgentMessage.content` is the
//        production field that the NEXT request carries.
//   `RuntimeEventAdapter` -- a SECOND `iteration_start` for the SAME `runId` is
//        the authentic same-run continuation boundary.
//   `SdkSessionEventCoordinator.handleSessionEvent` -- ONE terminal verdict
//        (`isTerminalOccurrenceAuthorized`) admits the terminal only for the
//        accepted owner occurrence.
//   `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:8286-8290` -- the
//        ordinary-completion branch commits `awaiting_followup` through
//        `session-event-turn-complete-resumable-straggler-preserve`.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE.

include "opd01c9c2c12.p-plus-executor-admission-successor.dfy"

module Opd01C9C2C17PMinusSuccessor {

  import M12 = Opd01C9C2C12PPlusExecutorAdmissionSuccessor
  import M11 = Opd01C9C2C11PPlusSuccessor
  import M9 = Opd01C9C2C9RegisteredBoundStartSuccessor
  import C5 = Opd01C9C2C5POwnership

  // The SAME two distinct trace-local namespaces, inherited (never re-invented).
  function RunOccA(): nat { M11.RunOccA() }
  function ApvOccA(): nat { M11.ApvOccA() }

  // THE C17 P- SOURCE-MAPPED WRITER ALPHABET (production facts; see header).
  function WAskResponse(): string { M11.WAskResponse() }
  function WApprovalResolve(): string { M11.WApprovalResolve() }
  function WTerminalYield(): string { M11.WTerminalYield() }
  function WLegacyAlias(): string { M9.WLegacyAlias() }
  function PhaseStreaming(): string { M9.PhaseStreaming() }
  function PhaseAwaitingFollowup(): string { M11.PhaseAwaitingFollowup() }

  // THE C17 EFFECTIVE-TERMINAL BRANCH LABEL and its ABSENCE.
  function BranchNone(): string { "none" }
  function BranchOrdinary(): string { "ordinary-awaiting-followup" }

  // THE EXPLICIT TYPED RESOLUTION STATUS. `ResNone` is "no resolution was
  // returned at all"; `ResYes` / `ResNo` are the ACTUAL typed boolean the
  // production resolver returned. A missing or malformed result is NOT a NO:
  // it simply never becomes `ResNo` (fail-closed).
  datatype C17Resolution = ResNone | ResYes | ResNo

  // THE BOUNDED C17 P- OBSERVATION: the FROZEN C11/C12 observation embedded
  // verbatim (no duplicated lifecycle state) plus ONLY the P- observables.
  //   deniedProducer    -- additive count of genuine `tool-finished` denial
  //                        observations (the PRODUCER boundary)
  //   deniedConsumer    -- additive count of next-request `message.content`
  //                        observations (the CONSUMER boundary, independent)
  //   deniedIteration   -- the iteration the producer observation carried
  //   dispatchStart/Send -- the host dispatch counters (unchanged by a NO)
  //   phaseOnlyTerminalWrites -- committed writes whose PHASE is terminal but
  //                        whose writer carries no terminal AUTHORITY
  //   settledBranch     -- the source-mapped branch of the effective commit
  datatype C17Obs = C17Obs(
    p: M11.C11Obs,
    resolution: C17Resolution,
    deniedProducer: nat,
    deniedConsumer: nat,
    deniedIteration: nat,
    dispatchStart: nat,
    dispatchSend: nat,
    phaseOnlyTerminalWrites: nat,
    settledBranch: string
  )

  function C17Init(): C17Obs {
    C17Obs(M11.C11Init(), ResNone, 0, 0, 0, 0, 0, 0, BranchNone())
  }

  // Carry an observation through a FROZEN C9 transition: every P- observable is
  // UNTOUCHED by the inherited activation / bind / mint boundaries.
  function StepC9Only(o: C17Obs, op: M9.C9Op): C17Obs {
    C17Obs(o.p.(c9 := M9.ApplyC9(o.p.c9, op)), o.resolution, o.deniedProducer,
           o.deniedConsumer, o.deniedIteration, o.dispatchStart, o.dispatchSend,
           o.phaseOnlyTerminalWrites, o.settledBranch)
  }

  // THE MATCHED LIVE *NO* CONSUME. Emits NO authority: it clears the live
  // approval slot, commits the canonical turn-start `controller-ask-response`
  // prelude and the resolve writer, returns ONE resolution, and -- crucially --
  // NEVER sets the affirmative `decisionApproved` flag and NEVER admits an
  // executor.
  function ConsumeNo(p: M11.C11Obs): M11.C11Obs {
    p.(c9 := p.c9.(approvalSlot := 0,
                   writer := WApprovalResolve(),
                   normWrites := p.c9.normWrites + 2,
                   phase := PhaseStreaming(),
                   wlog := p.c9.wlog + [WAskResponse(), WApprovalResolve()]),
       resolutions := p.resolutions + 1)
  }

  // The declared C17 P- operation alphabet.
  datatype C17Op =
    | OpDecisionNo()
    | OpDeniedOutcome(iter: nat)
    | OpConsumerReceive()
    | OpContinuation()
    | OpExecutorAdmit()
    | OpTerminal(occ: nat)
    | OpSettle()
    | OpPhaseOnlyTerminalWrite()

  // =====================================================================
  // THE C17 P- OBSERVATION TRANSITION. Every aggregate is an INDEPENDENT delta
  // computed from the EXECUTED composed operation -- never a phase-derived
  // count and never an expected table. The P+ ops are DELEGATED to the frozen
  // C12 successor, so the inherited lifecycle is never duplicated.
  // =====================================================================
  function ApplyC17(o: C17Obs, op: C17Op): C17Obs {
    match op
    case OpDecisionNo() =>
      // L1: a MATCHED LIVE NO settles ONLY a live pending approval. With no
      // live slot the transition is the inherited strict no-op refusal (the
      // same convention the frozen C11_L1 establishes). It resolves an
      // EXPLICIT typed NO, increments the resolution count, touches NO
      // accepted-owner authority and admits NO executor.
      if o.p.c9.approvalSlot == 0 then o
      else C17Obs(ConsumeNo(o.p), ResNo, o.deniedProducer, o.deniedConsumer,
                  o.deniedIteration, o.dispatchStart, o.dispatchSend,
                  o.phaseOnlyTerminalWrites, o.settledBranch)
    case OpDeniedOutcome(iter) =>
      // L3 PRODUCER: the runtime's genuine `tool-finished` denial result. It is
      // recorded ONLY for a resolved NO, ONLY for the matching run/iteration
      // (iter == 1 is the real iteration of the denied call), and ONLY ONCE.
      if o.resolution == ResNo && o.deniedProducer == 0 && iter == 1 then
        C17Obs(o.p, o.resolution, 1, o.deniedConsumer, iter, o.dispatchStart,
               o.dispatchSend, o.phaseOnlyTerminalWrites, o.settledBranch)
      else o
    case OpConsumerReceive() =>
      // L3 CONSUMER: the SAME denied result as carried into the NEXT model
      // request's `message.content`. It is recorded ONLY AFTER the producer
      // result exists and ONLY ONCE, and it changes NOTHING else -- in
      // particular it never creates, replaces or reorders the producer row.
      if o.deniedProducer == 1 && o.deniedConsumer == 0 then
        C17Obs(o.p, o.resolution, o.deniedProducer, 1, o.deniedIteration,
               o.dispatchStart, o.dispatchSend, o.phaseOnlyTerminalWrites,
               o.settledBranch)
      else o
    case OpContinuation() =>
      // L4: the ordinary SAME-RUN continuation. Delegated verbatim to the
      // frozen C12 successor: it advances ONLY the transport counters and
      // conserves the accepted owner, generation, pending-start, displaced
      // occurrence and dispatch counters (no new activation, no new owner).
      C17Obs(M12.ApplyC12(o.p, M11.OpContinuation()), o.resolution,
             o.deniedProducer, o.deniedConsumer, o.deniedIteration,
             o.dispatchStart, o.dispatchSend, o.phaseOnlyTerminalWrites,
             o.settledBranch)
    case OpExecutorAdmit() =>
      // L2: delegated to the frozen C12 successor, whose ADDITIVE counter is
      // guarded by the real one-admission guard `decisionApproved && executor
      // == 0`. After a resolved NO the affirmative flag is never set, so an
      // attempted entry admits NOTHING and the count stays 0.
      C17Obs(M12.ApplyC12(o.p, M11.OpExecutorAdmit()), o.resolution,
             o.deniedProducer, o.deniedConsumer, o.deniedIteration,
             o.dispatchStart, o.dispatchSend, o.phaseOnlyTerminalWrites,
             o.settledBranch)
    case OpTerminal(occ) =>
      // L5: delegated to the frozen C12 successor, whose ONE accepted-owner
      // admission verdict admits ONLY the accepted owner occurrence and
      // rejects every foreign / absent occurrence (changing NOTHING).
      C17Obs(M12.ApplyC12(o.p, M11.OpTerminal(occ)), o.resolution,
             o.deniedProducer, o.deniedConsumer, o.deniedIteration,
             o.dispatchStart, o.dispatchSend, o.phaseOnlyTerminalWrites,
             o.settledBranch)
    case OpSettle() =>
      // L6: THE ONE EFFECTIVE COMMITTED SETTLEMENT. Admissible ONLY for an
      // ADMITTED terminal occurrence and AT MOST ONCE: a duplicate settlement
      // attempt is a strict no-op. The source-mapped branch label and the
      // phase-only counter move together ONLY here.
      if o.p.terminalAdmitted == 0 || o.p.settlements != 0 then o
      else C17Obs(M12.ApplyC12(o.p, M11.OpSettle()), o.resolution,
                  o.deniedProducer, o.deniedConsumer, o.deniedIteration,
                  o.dispatchStart, o.dispatchSend,
                  o.phaseOnlyTerminalWrites + 1, BranchOrdinary())
    case OpPhaseOnlyTerminalWrite() =>
      // L6 DISCRIMINATOR: a committed write whose PHASE is terminal but whose
      // writer is the legacy alias -- NO terminal AUTHORITY. It moves the
      // phase-only counter and NEVER the effective settlement count.
      C17Obs(o.p.(c9 := o.p.c9.(writer := WLegacyAlias(),
                                 normWrites := o.p.c9.normWrites + 1,
                                 phase := PhaseAwaitingFollowup(),
                                 wlog := o.p.c9.wlog + [WLegacyAlias()])),
             o.resolution, o.deniedProducer, o.deniedConsumer,
             o.deniedIteration, o.dispatchStart, o.dispatchSend,
             o.phaseOnlyTerminalWrites + 1, o.settledBranch)
  }

  // =====================================================================
  // THE BOUNDED C17 P- TRACE. The first four boundaries are the FROZEN
  // activation / bind / mint transitions; the remaining are the C17 P- chain.
  // The row IDs are the ACTUAL witness row IDs.
  // =====================================================================
  function Pos00_PreActivation(): C17Obs { C17Init() }

  function Pos01_Activated(): C17Obs {
    C17Obs(StepC9Only(Pos00_PreActivation(), M9.OpActivateInitTask(true)).p,
           ResNone, 0, 0, 0, 1, 1, 0, BranchNone())
  }

  function Pos02_Bound(): C17Obs {
    C17Obs(StepC9Only(Pos01_Activated(), M9.OpBindStart(RunOccA())).p,
           ResNone, 0, 0, 0, 1, 1, 0, BranchNone())
  }

  function Pos03_Minted(): C17Obs {
    C17Obs(StepC9Only(Pos02_Bound(), M9.OpMintApproval(ApvOccA())).p,
           ResNone, 0, 0, 0, 1, 1, 0, BranchNone())
  }

  function Pos04_NoResolved(): C17Obs { ApplyC17(Pos03_Minted(), OpDecisionNo()) }
  function Pos05_DeniedOutcome(): C17Obs { ApplyC17(Pos04_NoResolved(), OpDeniedOutcome(1)) }
  function Pos06_Continued(): C17Obs { ApplyC17(Pos05_DeniedOutcome(), OpContinuation()) }
  // The INDEPENDENT consumer observation: it happens AFTER the row-06
  // continuation boundary and BEFORE the row-07 terminal admission.
  function Pos06b_Consumed(): C17Obs { ApplyC17(Pos06_Continued(), OpConsumerReceive()) }
  function Pos07_Terminal(): C17Obs { ApplyC17(Pos06b_Consumed(), OpTerminal(RunOccA())) }
  function Pos08_Settled(): C17Obs { ApplyC17(Pos07_Terminal(), OpSettle()) }

  // ---- ADVERSE / DISCRIMINATOR REACHABILITY WITNESSES -------------------
  // A duplicate settlement attempt on the settled observation.
  function Pos_DuplicateSettlement(): C17Obs { ApplyC17(Pos08_Settled(), OpSettle()) }
  // An attempted executor entry AFTER the resolved denial.
  function Pos_ExecutorAttemptAfterDenial(): C17Obs { ApplyC17(Pos04_NoResolved(), OpExecutorAdmit()) }
  // A duplicate executor attempt at the same post-denial boundary.
  function Pos_DuplicateExecutorAttemptAfterDenial(): C17Obs {
    ApplyC17(Pos_ExecutorAttemptAfterDenial(), OpExecutorAdmit())
  }
  // A NO decision with NO live approval slot (the unbound / stale refusal).
  function Pos_DecisionWithoutLiveApproval(): C17Obs { ApplyC17(Pos02_Bound(), OpDecisionNo()) }
  // A second NO against the ALREADY consumed slot.
  function Pos_DuplicateNo(): C17Obs { ApplyC17(Pos04_NoResolved(), OpDecisionNo()) }
  // A producer observation BEFORE any resolution has been returned.
  function Pos_ProducerBeforeResolution(): C17Obs { ApplyC17(Pos03_Minted(), OpDeniedOutcome(1)) }
  // A producer observation at a FOREIGN iteration (a different tool round).
  function Pos_ProducerAtForeignIteration(): C17Obs { ApplyC17(Pos04_NoResolved(), OpDeniedOutcome(2)) }
  // A consumer observation with NO produced denial result.
  function Pos_ConsumerWithoutProducer(): C17Obs { ApplyC17(Pos04_NoResolved(), OpConsumerReceive()) }
  // A FOREIGN terminal occurrence (a superseded run / the approval identity).
  function Pos_ForeignTerminal(): C17Obs { ApplyC17(Pos06b_Consumed(), OpTerminal(ApvOccA())) }
  // An ABSENT terminal occurrence (no owner identity at all).
  function Pos_AbsentTerminal(): C17Obs { ApplyC17(Pos06b_Consumed(), OpTerminal(0)) }
  // A phase-only terminal write (terminal PHASE, no terminal AUTHORITY).
  function Pos_PhaseOnlyTerminalWrite(): C17Obs {
    ApplyC17(Pos07_Terminal(), OpPhaseOnlyTerminalWrite())
  }

  // =====================================================================
  // C17 P- SUCCESSOR LEMMAS L0..L6. No `assume`, no `{:axiom}`, no
  // `verify false`. The frozen C12/C11/C9/C8/C5/C4/C10 invariants remain in
  // force in the included modules.
  // =====================================================================

  // L0 -- FROZEN ACTIVATION / BIND / MINT COMPOSITION. The first four rows are
  // the FROZEN C12 boundaries byte-identically, the run / approval namespaces
  // are DISTINCT, the dispatch counters move ONLY on the activation, and no
  // resolution / denial / executor exists before the mint.
  lemma C17_L0_FrozenActivationBindMintComposition()
    ensures
      RunOccA() != ApvOccA() &&
      Pos00_PreActivation().p == M12.Pos00_PreActivation() &&
      Pos01_Activated().p == M12.Pos01_Activated() &&
      Pos02_Bound().p == M12.Pos02_Bound() &&
      Pos03_Minted().p == M12.Pos03_Minted() &&
      Pos00_PreActivation().dispatchStart == 0 && Pos00_PreActivation().dispatchSend == 0 &&
      Pos01_Activated().dispatchStart == 1 && Pos01_Activated().dispatchSend == 1 &&
      Pos02_Bound().dispatchStart == 1 && Pos02_Bound().dispatchSend == 1 &&
      Pos03_Minted().p.c9.approvalSlot == ApvOccA() &&
      C5.OwnerOcc(Pos03_Minted().p.c9.comp) == RunOccA() &&
      Pos03_Minted().resolution == ResNone &&
      Pos03_Minted().p.resolutions == 0 &&
      Pos03_Minted().deniedProducer == 0 &&
      Pos03_Minted().deniedConsumer == 0 &&
      Pos03_Minted().p.c9.executor == 0 &&
      Pos03_Minted().settledBranch == BranchNone() &&
      Pos03_Minted().phaseOnlyTerminalWrites == 0
  { }

  // L1 -- A VALID LIVE MATCHED *NO* CONSUMES EXACTLY ONCE AND RESOLVES AN
  // EXPLICIT TYPED FALSE. No slot / duplicate NO / foreign NO consume nothing
  // and never create fresh run authority (owner, generation, pending-start and
  // displaced occurrence are CONSERVED). `OpDecisionNo` never sets the
  // affirmative `decisionApproved` flag.
  lemma C17_L1_MatchedLiveNoConsumesExactlyOnce()
    ensures
      var m := Pos03_Minted();
      var n := Pos04_NoResolved();
      var dup := Pos_DuplicateNo();
      var unbound := Pos_DecisionWithoutLiveApproval();
      m.p.c9.approvalSlot == ApvOccA() &&
      n.p.c9.approvalSlot == 0 &&
      n.resolution == ResNo &&
      !n.p.decisionApproved &&
      n.p.resolutions == 1 &&
      n.p.c9.phase == PhaseStreaming() &&
      n.p.c9.writer == WApprovalResolve() &&
      n.p.c9.normWrites == m.p.c9.normWrites + 2 &&
      n.p.c9.wlog == m.p.c9.wlog + [WAskResponse(), WApprovalResolve()] &&
      dup == n &&
      dup.p.resolutions == 1 &&
      C5.OwnerOcc(n.p.c9.comp) == C5.OwnerOcc(m.p.c9.comp) &&
      C5.Generation(n.p.c9.comp) == C5.Generation(m.p.c9.comp) &&
      C5.PendingStart(n.p.c9.comp) == C5.PendingStart(m.p.c9.comp) &&
      C5.DisplacedOcc(n.p.c9.comp) == C5.DisplacedOcc(m.p.c9.comp) &&
      C5.OwnerOcc(n.p.c9.comp) == RunOccA() &&
      n.dispatchStart == m.dispatchStart && n.dispatchSend == m.dispatchSend &&
      unbound == Pos02_Bound() &&
      unbound.resolution == ResNone &&
      unbound.p.resolutions == 0
  { }

  // L2 -- A RESOLVED DENIAL PREVENTS AFFIRMATIVE ADDITIVE EXECUTOR ADMISSION
  // EVEN ON ATTEMPTED ENTRY. The frozen C12 additive counter stays 0 under an
  // attempted entry and under a duplicate attempted entry; the authorised YES
  // remains REACHABLE in the frozen C12 model as the positive discriminator.
  lemma C17_L2_ResolvedDenialAdmitsNoExecutor()
    ensures
      var n := Pos04_NoResolved();
      var e := Pos_ExecutorAttemptAfterDenial();
      var e2 := Pos_DuplicateExecutorAttemptAfterDenial();
      n.p.decisionApproved == false &&
      n.p.c9.executor == 0 &&
      e.p.c9.executor == 0 &&
      e == n &&
      e2.p.c9.executor == 0 &&
      e2 == e &&
      // the authorised YES remains reachable in the FROZEN C12 model
      M12.Pos04_Decided().c9.executor == 0 &&
      M12.Pos05_Admitted().c9.executor == 1 &&
      M12.Pos05_Admitted().decisionApproved
  { }

  // L3 -- SOURCE-IDENTIFIED DENIAL AND PRODUCER/CONSUMER CORRESPONDENCE. Exactly
  // ONE genuine producer outcome for the matching run/iteration, recorded ONLY
  // after the resolved NO; the consumer observation happens ONLY after the
  // produced result exists, exactly once, and never creates or reorders the
  // producer row. Unmatched / missing / unrelated-producer cases are rejected.
  lemma C17_L3_ProducerConsumerDenialCorrespondence()
    ensures
      var n := Pos04_NoResolved();
      var d := Pos05_DeniedOutcome();
      var c := Pos06b_Consumed();
      n.deniedProducer == 0 &&
      n.deniedConsumer == 0 &&
      d.deniedProducer == 1 &&
      d.deniedIteration == 1 &&
      d.deniedConsumer == 0 &&
      d.resolution == ResNo &&
      ApplyC17(d, OpDeniedOutcome(1)).deniedProducer == 1 &&
      ApplyC17(d, OpDeniedOutcome(1)) == d &&
      Pos_ProducerBeforeResolution().deniedProducer == 0 &&
      Pos_ProducerAtForeignIteration().deniedProducer == 0 &&
      Pos_ConsumerWithoutProducer().deniedConsumer == 0 &&
      c.deniedConsumer == 1 &&
      c.deniedProducer == 1 &&
      ApplyC17(c, OpConsumerReceive()) == c &&
      d.p.c9.executor == 0 &&
      c.p.c9.executor == 0
  { }

  // L4 -- THE SAME-RUN CONTINUATION CONSERVES AUTHORITY AND DISPATCH. The
  // authentic second iteration advances ONLY the transport counters, conserves
  // the accepted owner / generation / pending-start / displaced occurrence and
  // the host dispatch counters, keeps the denied outcome available, admits NO
  // new activation and admits NO executor.
  lemma C17_L4_SameRunContinuationConservesAuthority()
    ensures
      var d := Pos05_DeniedOutcome();
      var c := Pos06_Continued();
      c.p.c9.emitted == d.p.c9.emitted + 1 &&
      c.p.c9.fanoutInvocations == d.p.c9.fanoutInvocations + d.p.c9.listenersTotal &&
      c.p.c9.authorityDeliveries == d.p.c9.authorityDeliveries + M9.ProdAuthorityCallback() &&
      C5.OwnerOcc(c.p.c9.comp) == C5.OwnerOcc(d.p.c9.comp) &&
      C5.Generation(c.p.c9.comp) == C5.Generation(d.p.c9.comp) &&
      C5.PendingStart(c.p.c9.comp) == C5.PendingStart(d.p.c9.comp) &&
      C5.DisplacedOcc(c.p.c9.comp) == C5.DisplacedOcc(d.p.c9.comp) &&
      C5.OwnerOcc(c.p.c9.comp) == RunOccA() &&
      c.dispatchStart == d.dispatchStart && c.dispatchSend == d.dispatchSend &&
      c.p.c9.phase == d.p.c9.phase &&
      c.p.c9.writer == d.p.c9.writer &&
      c.p.c9.normWrites == d.p.c9.normWrites &&
      c.p.c9.wlog == d.p.c9.wlog &&
      c.p.c9.approvalSlot == 0 &&
      c.deniedProducer == 1 && c.deniedConsumer == 0 &&
      c.p.settlements == 0 &&
      c.p.c9.executor == 0 &&
      c.resolution == ResNo && c.p.resolutions == 1
  { }

  // L5 -- THE TERMINAL IS ADMITTED ONLY FOR THE ACTUAL CURRENT-OWNER
  // OCCURRENCE. The accepted owner occurrence is admitted; the approval
  // identity (a FOREIGN occurrence) and an ABSENT occurrence are both rejected
  // and change NOTHING, and an unauthorised terminal can NEVER settle.
  lemma C17_L5_TerminalAdmitsOnlyTheAcceptedOwnerOccurrence()
    ensures
      var c := Pos06b_Consumed();
      var t := Pos07_Terminal();
      var f := Pos_ForeignTerminal();
      var a := Pos_AbsentTerminal();
      t.p.terminalAdmitted == RunOccA() &&
      t.p.terminalRejected == 0 &&
      t.p.settlements == 0 &&
      f.p.terminalAdmitted == 0 &&
      f.p.terminalRejected == ApvOccA() &&
      f.p.c9 == c.p.c9 &&
      f.p.settlements == 0 &&
      ApplyC17(f, OpSettle()) == f &&
      a.p.terminalAdmitted == 0 &&
      a.p.terminalRejected == 0 &&
      a.p.c9 == c.p.c9 &&
      a.p.settlements == 0 &&
      ApplyC17(a, OpSettle()) == a &&
      t.p.c9.executor == 0
  { }

  // L6 -- ONE ADMITTED GENUINE ORDINARY TERMINAL LEADS TO A TRUTHFUL EFFECTIVE
  // COMMIT. Exactly one source-mapped effective settlement, in the ordinary
  // `awaiting_followup` phase through the yield writer; a duplicate settlement
  // contributes NOTHING extra; a terminal PHASE written by a non-authority
  // writer is NOT an effective settlement; the denial executor stays ZERO.
  lemma C17_L6_OneEffectiveSettlementAndPhaseOnlyDiscriminator()
    ensures
      var t := Pos07_Terminal();
      var s := Pos08_Settled();
      var dup := Pos_DuplicateSettlement();
      var ph := Pos_PhaseOnlyTerminalWrite();
      t.p.settlements == 0 &&
      t.phaseOnlyTerminalWrites == 0 &&
      t.settledBranch == BranchNone() &&
      s.p.settlements == 1 &&
      s.phaseOnlyTerminalWrites == 1 &&
      s.settledBranch == BranchOrdinary() &&
      s.p.c9.phase == PhaseAwaitingFollowup() &&
      s.p.c9.writer == WTerminalYield() &&
      s.p.c9.normWrites == t.p.c9.normWrites + 1 &&
      s.p.c9.wlog == t.p.c9.wlog + [WTerminalYield()] &&
      s.p.settledWlog == [WTerminalYield()] &&
      dup == s &&
      dup.p.settlements == 1 &&
      C5.OwnerOcc(s.p.c9.comp) == RunOccA() &&
      C5.Generation(s.p.c9.comp) == C5.Generation(t.p.c9.comp) &&
      s.p.c9.executor == 0 &&
      s.resolution == ResNo && s.p.resolutions == 1 &&
      s.dispatchStart == t.dispatchStart && s.dispatchSend == t.dispatchSend &&
      // a PHASE-only terminal write is NOT an effective settlement
      ph.p.settlements == 0 &&
      ph.phaseOnlyTerminalWrites == 1 &&
      ph.settledBranch == BranchNone() &&
      ph.p.settledWlog == [] &&
      ph.p.c9.phase == PhaseAwaitingFollowup() &&
      ph.p.c9.writer == WLegacyAlias()
  { }
}
