// ACT-CLINEMM-OPD-01-C9-C2-C4-P-INTERACTION-OWNERSHIP-EXECUTABLE-FORMAL-CLOSURE-01
// P FAMILY (P+ / P- / Pq / Ps-live / Ps-none / Ps-question / Pm) BOUNDED
// SOURCE-MAPPED QUALIFICATION MODEL (versioned successor over the frozen C10
// composed-owner lifecycle; every C10/C7/C6/C5/C4/C1/C8/C3 byte is preserved
// UNTOUCHED and never edited).
//
// SCOPE (bounded P ACT only): the occurrence-bound INTERACTION decision route.
// The interaction is modelled as a BOUNDED DECISION/OBSERVATION RELATION
// composed with the EXISTING accepted-owner transitions -- never a competing
// lifecycle machine. The accepted-owner truth stays the frozen C10 composed
// state (`comp`); this file adds only the source-mapped interaction observation
// slots the production seam genuinely exposes.
//
// SOURCE MAP (checked-out production source at the qualified subject):
//   S1  `SdkController.askResponse` entry guard
//       `isBoundApprovalDecisionResponse(taskState.askResponse, approvalRequestId)`
//       AND NOT `this.interactions.hasMatchingPendingToolApproval(id)`
//         -> REFUSED at entry, BEFORE `performCanonicalTurnStart`: NO phase
//            write, NO retry, NO follow-up queue, NO resume, NO settlement.
//       `isBoundApprovalDecisionResponse` = YES|NO with a non-empty identity.
//   S2  `SdkController.performCanonicalTurnStart`
//       commits `streaming` with writer `controller-ask-response`, then calls
//       `followups.askResponse(...)`.
//   S3  `SdkFollowupCoordinator.askResponse`
//       (a) `resolvePendingToolApproval(...)` first:
//             - no live pending tool approval         -> false (fall through)
//             - responseType === "messageResponse"    -> writes `awaiting_approval`
//               (writer `interaction-resolve-tool-approval-message-response`),
//               pending slot LEFT OPEN, returns false (fall through)
//             - identity mismatch                     -> writes `awaiting_approval`
//               (same writer), slot untouched, returns TRUE (consumed no-op)
//             - identity match                        -> CLEARS the slot ONCE,
//               `approved = responseType === "yesButtonClicked"`, writes
//               `streaming` (writer `interaction-resolve-tool-approval-yes-no`),
//               resolves the approval promise, returns TRUE
//       (b) `isBoundApprovalDecisionResponse(askResponse, id)` -> consumed no-op
//       (c) `resolvePendingAskQuestion(...)`: live question -> CLEARS once,
//           writes `streaming` (writer `interaction-resolve-ask-question`)
//       (d) otherwise queue / resume fallback (the DIRECT SEND / dispatch)
//   S4  `SdkInteractionCoordinator.hasMatchingPendingToolApproval(id)` is a PURE
//       observation: it never settles, never writes a phase.
//
// APPROVAL REQUEST IDENTITY and the RUNTIME ACCEPTED-OWNER OCCURRENCE are
// DISTINCT identities: `approvalSlot` is the minted approval-request identity
// index (`apv1.<session>.<epoch>.<messageTs>.<toolCallId>`), while `comp`'s
// owner/generation/displaced are the accepted-owner occurrence. They are never
// aliased in this model.
//
// QUALIFICATION-ONLY. NO production surface, no new dependency, no weakened
// inherited proof. This is a BOUNDED CONDITIONAL PROOF over the P traces below
// -- it is NOT a theorem about arbitrary concurrent replacements, the whole
// transport, or any global OPD authority.

include "opd01c9c1c10.composed-owner-lifecycle.dfy"

module Opd01C9C2C4PInteraction {

  import M10 = Opd01C9C1C10ComposedOwnerLifecycle
  import M7 = Opd01C9C1C7ComposedOwnerLifecycle
  import M = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // CONSERVED PROJECTIONS (same semantics as the C9-C2-C2 harness).
  // =====================================================================
  function TP(p: C4.TruthfulPhase): string {
    match p
    case TIdle => "Idle"
    case TStreaming => "Streaming"
    case TAwaitingFollowup => "AwaitingFollowup"
    case TResumable => "Resumable"
    case TCompleted => "Completed"
  }

  function PH(p: C8.Phase): string {
    match p
    case Streaming => "Streaming"
    case Resumable => "Resumable"
    case Completed => "Completed"
    case Idle => "Idle"
  }

  function CauseTag(c: C3.Cause): string {
    match c
    case OperatorInterruption => "operator_interruption"
    case StagnationExhausted => "execution_stagnation_exhausted"
    case Unavailable => "unavailable"
  }

  // Source-mapped committed-cause projection: a committed cause exists ONLY
  // while the committed truthful phase is Resumable.
  function CauseProj(c: C4.Comp): string {
    if c.truthful == C4.TResumable then CauseTag(c.base.cause) else "unavailable"
  }

  // Source-mapped committed-occurrence projection: the interruption occurrence
  // is observable ONLY while the committed truthful phase is Resumable.
  function SrcProj(c: C4.Comp): nat {
    if c.truthful == C4.TResumable && c.base.translator.occurrence.YesRun?
    then c.base.translator.occurrence.r else 0
  }

  // =====================================================================
  // SOURCE-MAPPED WRITER IDENTITIES (production facts; see header S1-S3).
  // =====================================================================
  function WNone(): string { "none" }
  function WAskResponse(): string { "controller-ask-response" }
  function WApprovalYesNo(): string { "interaction-resolve-tool-approval-yes-no" }
  function WApprovalMessage(): string { "interaction-resolve-tool-approval-message-response" }
  function WAskQuestion(): string { "interaction-resolve-ask-question" }
  function WAskQuestionHandle(): string { "interaction-handle-ask-question" }
  function WTerminal(): string { "session-event-turn-complete-interrupted-resumable" }
  function WInitTask(): string { "task-start-init-task" }

  // SOURCE-MAPPED: the approval-ASK publication call in
  // `SdkInteractionCoordinator.handleRequestToolApproval` is
  // `this.options.setTurnPhase?.("awaiting_approval", toolAskMessage.ts)` --
  // it passes NO writerId, so the fork's `TurnStateTracker` legacy alias writes
  // `unknown-legacy-writer`. Within this bounded alphabet the legacy alias is
  // produced ONLY by that publication path, so the alias maps unambiguously to
  // the `awaiting_approval` phase it commits.
  function WLegacyAlias(): string { "unknown-legacy-writer" }

  // Source-mapped TURN-STATE PHASE PROJECTION of a writer identity: the phase
  // the production `setTurnPhase(phase, anchorTs, writerId)` call commits is
  // determined by the writer that committed it. Every writer in this bounded
  // alphabet is a production writer id from the closed
  // `TurnStateWriterId` union; the mapping is the production call site.
  function TPhaseOf(w: string): string {
    if w == "controller-ask-response" then "streaming"
    else if w == "interaction-resolve-tool-approval-yes-no" then "streaming"
    else if w == "interaction-resolve-ask-question" then "streaming"
    else if w == "task-start-init-task" then "streaming"
    else if w == "interaction-resolve-tool-approval-message-response" then "awaiting_approval"
    else if w == "interaction-handle-ask-question" then "awaiting_followup"
    else if w == "unknown-legacy-writer" then "awaiting_approval"
    else if w == "session-event-turn-complete-interrupted-resumable" then "resumable"
    else "idle"
  }

  // =====================================================================
  // THE INTERACTION DECISION ALPHABET.
  //
  //   DYes  `responseType === "yesButtonClicked"`
  //   DNo   `responseType === "noButtonClicked"`
  //   DText `responseType === "messageResponse"` (the text/freeform answer)
  //
  // `identity` is the approval-request identity index supplied by the emitter:
  // 0 means ABSENT or MALFORMED (empty / whitespace-only). A BOUND approval
  // decision (S1) is DYes|DNo with identity > 0.
  // =====================================================================
  datatype PDecision = DYes | DNo | DText

  function IsBoundP(d: PDecision, identity: nat): bool {
    (d == DYes || d == DNo) && identity > 0
  }

  // =====================================================================
  // THE BOUNDED QUALIFICATION-ONLY INTERACTION OBSERVATION STATE.
  //
  //   comp          the FROZEN C10 composed accepted-owner state
  //   approvalSlot  0 = no live pending command approval; n>0 = live pending
  //                 approval occurrence whose minted bound identity index is n
  //   questionSlot  0 = no live pending ask_question; n>0 = live question
  //   writer        writer identity of the LAST committed phase write
  //   seq           number of MODELLED committed phase writes in this trace
  //   approvals     actual tool-approval AFFIRMATIVE settlements
  //   denials       actual tool-approval DENIAL settlements
  //   questions     actual ask_question settlements
  //   execPos       ACTUAL positive executor admissions observed
  //   execNeg       ACTUAL negative (denied) executor observations
  //   dispatch      ACTUAL direct-send dispatches (queue/resume fallback)
  //   outcome       the last interaction outcome tag
  // =====================================================================
  datatype PObs = PObs(
    comp: C4.Comp,
    approvalSlot: nat,
    questionSlot: nat,
    writer: string,
    seqn: nat,
    approvals: nat,
    denials: nat,
    questions: nat,
    execPos: nat,
    execNeg: nat,
    dispatch: nat,
    outcome: string
  )

  function PInit(): PObs {
    PObs(M10.FreshComp10(), 0, 0, WNone(), 0, 0, 0, 0, 0, 0, 0, "init")
  }

  // The pure observation `hasMatchingPendingToolApproval` (S4): a live pending
  // approval slot whose bound identity index equals the supplied one.
  function HasMatchP(o: PObs, identity: nat): bool {
    o.approvalSlot != 0 && o.approvalSlot == identity
  }

  // The declared operation alphabet.
  datatype POp =
    | OpActivate(runId: nat)                  // trusted activation + bind (C18 order)
    | OpMintApproval(bound: nat)              // genuine pending command approval minted
    | OpMintQuestion(nonce: nat)              // genuine pending ask_question produced
    | OpRespond(decision: PDecision, identity: nat)  // Controller.askResponse entry
    | OpTerminal(runId: nat)                  // registered producer terminal

  // =====================================================================
  // COMPOSED SUBSTEPS DELEGATED TO THE FROZEN C10 TRANSITIONS.
  // =====================================================================
  function ComposedStreaming(c: C4.Comp, cur: bool): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.ICommittedStreaming)))
  }
  function ComposedTrustedActivation(c: C4.Comp, cur: bool): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.ITrustedActivation)))
  }
  function ComposedBind5(c: C4.Comp, cur: bool, r: nat): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(M.IBind5(r, 0))))
  }
  function ComposedTerminal5(c: C4.Comp, cur: bool, r: nat): C4.Comp {
    M10.ComposedStep10(c, cur, M10.I7(M7.I6(
      M.ITerminal5(M10.AppliedObs10(r, true, true), NoBlock10()))))
  }

  // The accepted-owner blocker context of the immediate-settlement branch.
  function NoBlock10(): C4.BlockerContext { C4.BlockerContext(false, true, true) }

  // =====================================================================
  // THE INTERACTION DECISION/OBSERVATION RELATION (S1-S3, source-ordered).
  //
  // Every aggregate is an INDEPENDENT DELTA computed from the EXECUTED
  // decision -- never a phase-derived count and never an expected table.
  // =====================================================================
  function RespondP(o: PObs, d: PDecision, identity: nat): PObs {
    var bound := IsBoundP(d, identity);
    if bound && !HasMatchP(o, identity) then
      // S1: REFUSED AT CONTROLLER ENTRY. Nothing is written, nothing is
      // consumed, no slot is touched, no dispatch, no settlement.
      PObs(o.comp, o.approvalSlot, o.questionSlot, o.writer, o.seqn,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        "controller_refused_no_matching_pending")
    else
      // S2: performCanonicalTurnStart commits `streaming`.
      var c1 := ComposedStreaming(o.comp, true);
      var w1 := c1 != o.comp;
      var o1 := PObs(c1, o.approvalSlot, o.questionSlot,
        (if w1 then WAskResponse() else o.writer),
        o.seqn + (if w1 then 1 else 0),
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        o.outcome);
      ResolveToolApprovalP(o1, d, identity)
  }

  // S3(a)-(d): the follow-up coordinator's ordered resolution.
  function ResolveToolApprovalP(o: PObs, d: PDecision, identity: nat): PObs {
    if o.approvalSlot == 0 then
      // S3(a) first branch: no live pending tool approval -> fall through.
      ResolveQuestionP(o, d)
    else if d == DText then
      // S3(a): messageResponse leaves the approval OPEN and writes
      // `awaiting_approval`; then falls through to (b)/(c).
      var o1 := PObs(o.comp, o.approvalSlot, o.questionSlot,
        WApprovalMessage(), o.seqn + 1,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        "approval_left_open_message_response");
      ConsumeBoundOrQuestionP(o1, d, identity)
    else if o.approvalSlot != identity then
      // S3(a): identity MISMATCH against a LIVE slot -> writes `awaiting_approval`,
      // slot UNTOUCHED, consumed (returns true).
      PObs(o.comp, o.approvalSlot, o.questionSlot,
        WApprovalMessage(), o.seqn + 1,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        "approval_identity_mismatch_consumed_noop")
    else
      // S3(a): identity MATCH -> CLEAR the slot ONCE and settle.
      var yes := d == DYes;
      PObs(o.comp, 0, o.questionSlot,
        WApprovalYesNo(), o.seqn + 1,
        o.approvals + (if yes then 1 else 0),
        o.denials + (if yes then 0 else 1),
        o.questions,
        o.execPos + (if yes then 1 else 0),
        o.execNeg + (if yes then 0 else 1),
        o.dispatch,
        (if yes then "approval_settled_yes" else "approval_settled_no"))
  }

  // S3(b): a BOUND approval decision that did not settle the live slot is a
  // consumed no-op -- it must NOT reach ask-question or the queue/resume route.
  function ConsumeBoundOrQuestionP(o: PObs, d: PDecision, identity: nat): PObs {
    if IsBoundP(d, identity) then
      PObs(o.comp, o.approvalSlot, o.questionSlot, o.writer, o.seqn,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        o.outcome)
    else
      ResolveQuestionP(o, d)
  }

  // S3(c)-(d): the question settlement, then the queue/resume fallback.
  function ResolveQuestionP(o: PObs, d: PDecision): PObs {
    if o.questionSlot != 0 then
      PObs(o.comp, o.approvalSlot, 0,
        WAskQuestion(), o.seqn + 1,
        o.approvals, o.denials, o.questions + 1, o.execPos, o.execNeg, o.dispatch,
        "question_resolved_once")
    else
      PObs(o.comp, o.approvalSlot, o.questionSlot, o.writer, o.seqn,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch + 1,
        "followup_dispatch")
  }

  // =====================================================================
  // THE OBSERVATION TRANSITION (total over the operation alphabet).
  // =====================================================================
  function ApplyP(o: PObs, op: POp): PObs {
    match op
    case OpActivate(r) =>
      // S2-adjacent accepted-run activation: trusted activation (hook THEN
      // streaming) then the authentic bind of run r.
      var c1 := ComposedTrustedActivation(o.comp, true);
      var w1 := c1 != o.comp;
      var c2 := ComposedBind5(c1, true, r);
      PObs(c2, o.approvalSlot, o.questionSlot,
        (if w1 then WInitTask() else o.writer),
        o.seqn + (if w1 then 1 else 0),
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        "run_activated")
    case OpMintApproval(b) =>
      // the coordinator publishes the actionable ask row with the minted bound
      // identity and writes `awaiting_approval` via the LEGACY ALIAS writer
      // (production `setTurnPhase?.("awaiting_approval", toolAskMessage.ts)`
      // passes NO writerId) -- SOURCE-MAPPED, see WLegacyAlias().
      PObs(o.comp, b, o.questionSlot, WLegacyAlias(), o.seqn + 1,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        "approval_published_awaiting")
    case OpMintQuestion(n) =>
      PObs(o.comp, o.approvalSlot, n, WAskQuestionHandle(), o.seqn + 1,
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        "question_published_awaiting")
    case OpRespond(d, identity) => RespondP(o, d, identity)
    case OpTerminal(r) =>
      var c2 := ComposedTerminal5(o.comp, true, r);
      var settled := c2.effectiveCount > o.comp.effectiveCount;
      PObs(c2, o.approvalSlot, o.questionSlot,
        (if settled then WTerminal() else o.writer),
        o.seqn + (if settled then 1 else 0),
        o.approvals, o.denials, o.questions, o.execPos, o.execNeg, o.dispatch,
        (if settled then "terminal_published" else o.outcome))
  }
}
