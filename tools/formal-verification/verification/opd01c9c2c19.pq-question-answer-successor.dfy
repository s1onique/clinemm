// ACT-CLINEMM-OPD-01-C9-C2-C19-PQ-IMPLEMENTATION-FIRST-AND-FORMAL-EXECUTABLE-CLOSURE-01
// BOUNDED Pq (PENDING QUESTION -> ORDINARY NONEMPTY TEXT ANSWER -> SAME-OWNER
// CONTINUATION -> AUTHENTIC TERMINAL ADMISSION -> ONE EFFECTIVE COMMITTED
// SETTLEMENT) QUALIFICATION-ONLY VERSIONED SUCCESSOR over the FROZEN C11 P+
// decision/terminal successor (`opd01c9c2c11.p-plus-decision-terminal-successor.dfy`,
// included BYTE-EXACT, never edited here).
//
// The frozen C11 successor -- and with it the frozen C9 model, C8, C5, C4, C10
// and their whole transitive closure -- is included BYTE-EXACT via the actual
// include graph and is NEVER edited here.
//
// WHAT C19 Pq ADDS (the ONE pending-question causal chain, and nothing else)
//   registered authentic start -> bound A -> the REAL compiled `ask_question`
//   tool invokes the REAL host executor (`SdkInteractionCoordinator.handleAskQuestion`)
//   which installs the pending resolver BEFORE the observable ask publication
//   commits `awaiting_followup` through `interaction-handle-ask-question` with
//   the ask-message anchor -> deterministic pre-answer wait (NOTHING advances,
//   and the interactive wait is NOT a terminal settlement) -> the canonical
//   turn-start prelude commits `streaming` through `controller-ask-response`
//   while the question is STILL pending -> `resolvePendingAskQuestion` clears
//   the slot ONCE, publishes the `user_feedback` for the nonempty text and
//   commits `streaming` through `interaction-resolve-ask-question` (the actual
//   `resolve(answer)` call follows the committed write) -> the genuine runtime
//   `tool-finished` for the `ask_question` tool carrying the correlated answer
//   -> the SAME answer consumed independently by the next model request after
//   the authentic same-run continuation -> authentic terminal admission for the
//   accepted owner occurrence -> ONE source-mapped effective committed settlement.
//
// SOURCE MAP (production source at the qualified subject):
//   `sdk/packages/core/src/extensions/tools/definitions.ts:1843-1870`
//        `createAskQuestionTool` -> `executor(question, options, context)` ->
//        `validateAskQuestionAnswer`.
//   `apps/vscode/src/sdk/SdkController.ts:3492` / `:3561`
//        the host executor binding `askQuestion: (question, options, context) =>
//        this.interactions.handleAskQuestion(question, options, context)`.
//   `apps/vscode/src/sdk/sdk-interaction-coordinator.ts:1338-1422`
//        `handleAskQuestion`: installs `pendingAskResolve` (:1359), commits
//        `awaiting_followup` through `interaction-handle-ask-question` with the
//        ask message ts as anchor (:1375), and publishes the ask (:1377).
//   `apps/vscode/src/sdk/SdkController.ts:7684-7893`
//        `askResponse` -> `performCanonicalTurnStart`: commits `streaming`
//        through `controller-ask-response` (:7876) BEFORE delegating.
//   `apps/vscode/src/sdk/sdk-followup-coordinator.ts:115-142`
//        `askResponse`: command-approval resolver first, bound-decision refusal
//        second, then `resolvePendingAskQuestion` whose consuming branch returns
//        before any queue/resume/new send (:140-142).
//   `apps/vscode/src/sdk/sdk-interaction-coordinator.ts:1529-1579`
//        `resolvePendingAskQuestion`: clears the slot (:1535), publishes the
//        `user_feedback` for nonempty text (:1550), commits `streaming` through
//        `interaction-resolve-ask-question` (:1557) and ONLY THEN resolves the
//        answer promise (:1559).
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE.

include "opd01c9c2c11.p-plus-decision-terminal-successor.dfy"

module Opd01C9C2C19PqQuestionAnswerSuccessor {

  import M11 = Opd01C9C2C11PPlusSuccessor
  import M9 = Opd01C9C2C9RegisteredBoundStartSuccessor
  import C5 = Opd01C9C2C5POwnership

  // The SAME two distinct trace-local namespaces, inherited (never re-invented).
  function RunOccA(): nat { M11.RunOccA() }
  function ApvOccA(): nat { M11.ApvOccA() }

  // THE C19 Pq SOURCE-MAPPED WRITER ALPHABET (production facts; see header).
  function WPublishQuestion(): string { "interaction-handle-ask-question" }
  function WResolveQuestion(): string { "interaction-resolve-ask-question" }
  function WPreludeWrite(): string { M11.WAskResponse() }
  function WTerminalYield(): string { M11.WTerminalYield() }
  function WLegacyAlias(): string { M9.WLegacyAlias() }
  function PhaseStreaming(): string { M9.PhaseStreaming() }
  function PhaseAwaitingFollowup(): string { M11.PhaseAwaitingFollowup() }

  // THE EFFECTIVE-TERMINAL BRANCH LABELS and their ABSENCE.
  function BranchNone(): string { "none" }
  function BranchOrdinary(): string { "ordinary-awaiting-followup" }

  // THE CONSUMER CORRELATION TAGS.
  function ConsumerNone(): string { "none" }
  function ConsumerCorrelated(): string { "correlated" }
  function ConsumerMismatch(): string { "mismatch" }

  // THE GENUINE ANSWERED VALUE, TAGGED. `NoAnswer` is "no resolution value was
  // delivered"; `ResolvedText` is the ACTUAL value the real resolver returned.
  // A missing or malformed value NEVER becomes a matching answer (fail-closed).
  datatype C19Answer = NoAnswer | ResolvedText(value: string)

  // The qualification stimulus the real route is driven with (the harness
  // executes the SAME constant; the model never reads an observed answer).
  function StimulusText(): string { "blue: the cobalt one" }

  // THE TYPED ANSWER CLASS, derived from the EXECUTED state (never a table).
  function AnswerClassTag(a: C19Answer): string {
    if a == NoAnswer then "none"
    else if a == ResolvedText(StimulusText()) then "matches-actual-resolved"
    else "mismatch"
  }

  // THE BOUNDED C19 Pq OBSERVATION: the FROZEN C11 observation embedded
  // verbatim (no duplicated lifecycle state) plus ONLY the Pq observables.
  datatype C19Obs = C19Obs(
    p: M11.C11Obs,
    askSlot: nat,              // live question resolver occupancy (0 | 1)
    askPublished: nat,         // genuine ask/followup question publications
    feedbackPublished: nat,    // genuine `user_feedback` publications
    askResolutions: nat,       // actual question answer resolutions observed
    resolvedAnswer: C19Answer, // the ACTUAL resolved value (tagged)
    consumerMatch: string,     // none | correlated | mismatch
    approvalRequests: nat,     // runtime requestToolApproval invocations
    approvalResolutions: nat,  // live command approval resolutions
    askToolCalls: nat,         // ask_question tool executor invocations
    askToolOutcomes: nat,      // genuine ask_question tool-finished outcomes
    anchorPresent: bool,       // committed ask anchor present on the phase write
    phaseOnlyTerminalWrites: nat,
    settledBranch: string,
    dispatchStart: nat,
    dispatchSend: nat
  )

  function C19Init(): C19Obs {
    C19Obs(M11.C11Init(), 0, 0, 0, 0, NoAnswer, ConsumerNone(), 0, 0, 0, 0,
           false, 0, BranchNone(), 0, 0)
  }

  // Carry an observation through a FROZEN C9 transition: every Pq observable is
  // UNTOUCHED by the inherited activation / bind boundary.
  function StepC9Only(o: C19Obs, op: M9.C9Op): C19Obs {
    C19Obs(M11.StepC9(o.p, op), o.askSlot, o.askPublished, o.feedbackPublished,
           o.askResolutions, o.resolvedAnswer, o.consumerMatch,
           o.approvalRequests, o.approvalResolutions, o.askToolCalls,
           o.askToolOutcomes, o.anchorPresent, o.phaseOnlyTerminalWrites,
           o.settledBranch, o.dispatchStart, o.dispatchSend)
  }

  // Replace ONLY the FROZEN C11 observation, conserving every Pq observable.
  function WithPq(o: C19Obs, p: M11.C11Obs): C19Obs {
    C19Obs(p, o.askSlot, o.askPublished, o.feedbackPublished, o.askResolutions,
           o.resolvedAnswer, o.consumerMatch, o.approvalRequests,
           o.approvalResolutions, o.askToolCalls, o.askToolOutcomes,
           o.anchorPresent, o.phaseOnlyTerminalWrites, o.settledBranch,
           o.dispatchStart, o.dispatchSend)
  }

  // ONE committed phase write through a named writer (the production shape:
  // writer identity, one more normalized write, the phase, and the ordered log).
  function SetWrite(p: M11.C11Obs, w: string, ph: string): M11.C11Obs {
    p.(c9 := p.c9.(writer := w,
                  normWrites := p.c9.normWrites + 1,
                  phase := ph,
                  wlog := p.c9.wlog + [w]))
  }

  // The declared C19 Pq operation alphabet.
  datatype C19Op =
    | OpAskToolCall()
    | OpPublishAsk()
    | OpHold()
    | OpPreludeWrite()
    | OpConsumeQuestionCommit(answerText: string)
    | OpResolveDelivery(answerText: string)
    | OpToolFinished()
    | OpContinuation()
    | OpConsumerReceive(consumedText: string)
    | OpTerminal(occ: nat)
    | OpSettle()
    | OpExecutorAdmit()
    | OpApprovalRequest()
    | OpApprovalResolve()
    | OpPhaseOnlyTerminalWrite()

  // =====================================================================
  // THE C19 Pq OBSERVATION TRANSITION. Every aggregate is an INDEPENDENT delta
  // computed from the EXECUTED composed operation -- never a phase-derived
  // count and never an expected table. The inherited terminal/continuation/
  // settlement/executor operations are DELEGATED to the frozen C11 successor,
  // so the inherited lifecycle is never duplicated.
  // =====================================================================
  function ApplyC19(o: C19Obs, op: C19Op): C19Obs {
    match op
    case OpAskToolCall() =>
      // The REAL compiled `ask_question` tool invokes the REAL host executor.
      // `handleAskQuestion` INSTALLS the pending resolver before anything is
      // published. Admissible ONLY on a genuinely bound accepted owner and AT
      // MOST ONCE (one tool call in this bounded trace). It creates NO owner,
      // NO generation and NO settlement.
      if C5.OwnerOcc(o.p.c9.comp) == 0 || o.askToolCalls != 0 then o
      else C19Obs(o.p, 1, o.askPublished, o.feedbackPublished, o.askResolutions,
                  o.resolvedAnswer, o.consumerMatch, o.approvalRequests,
                  o.approvalResolutions, 1, o.askToolOutcomes, o.anchorPresent,
                  o.phaseOnlyTerminalWrites, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpPublishAsk() =>
      // THE OBSERVABLE ASK PUBLICATION. Admissible ONLY while the resolver is
      // ALREADY INSTALLED (`askSlot == 1`) and AT MOST ONCE. It commits
      // `awaiting_followup` through `interaction-handle-ask-question` with the
      // ask-message anchor, then publishes the ask. The committed write is a
      // terminal-PHASE write with NO terminal AUTHORITY (phase-only counter),
      // and it creates NO accepted owner, NO generation and NO settlement.
      if o.askSlot != 1 || o.askPublished != 0 then o
      else C19Obs(SetWrite(o.p, WPublishQuestion(), PhaseAwaitingFollowup()),
                  1, 1, o.feedbackPublished, o.askResolutions, o.resolvedAnswer,
                  o.consumerMatch, o.approvalRequests, o.approvalResolutions,
                  o.askToolCalls, o.askToolOutcomes, true,
                  o.phaseOnlyTerminalWrites + 1, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpHold() =>
      // THE DETERMINISTIC PRE-ANSWER WAIT: the live question stays pending and
      // NOTHING advances (a conservation predicate, not a transition).
      o
    case OpPreludeWrite() =>
      // `performCanonicalTurnStart`: the canonical `streaming` prelude through
      // `controller-ask-response`, committed BEFORE the follow-up coordinator is
      // reached. The question is STILL pending and unresolved at this commit.
      if o.askSlot != 1 || o.askResolutions != 0 then o
      else C19Obs(SetWrite(o.p, WPreludeWrite(), PhaseStreaming()),
                  1, o.askPublished, o.feedbackPublished, 0, o.resolvedAnswer,
                  o.consumerMatch, o.approvalRequests, o.approvalResolutions,
                  o.askToolCalls, o.askToolOutcomes, false,
                  o.phaseOnlyTerminalWrites, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpConsumeQuestionCommit(answerText) =>
      // `resolvePendingAskQuestion`: a NONEMPTY ordinary text answer at a LIVE
      // question clears the slot ONCE, publishes the `user_feedback`, and
      // commits `streaming` through `interaction-resolve-ask-question`. It
      // NEVER settles a command approval, NEVER sets `decisionApproved`, NEVER
      // admits an executor and NEVER advances the accepted owner, generation,
      // pending-start, displaced occurrence or the host dispatch counters. The
      // resolved VALUE is delivered only AFTER this commit (source :1557 before
      // :1559), which is why the resolution count stays 0 at this boundary.
      if o.askSlot != 1 || o.askResolutions != 0 || answerText == "" then o
      else C19Obs(SetWrite(o.p, WResolveQuestion(), PhaseStreaming()),
                  0, o.askPublished, o.feedbackPublished + 1, 0,
                  o.resolvedAnswer, o.consumerMatch, o.approvalRequests,
                  o.approvalResolutions, o.askToolCalls, o.askToolOutcomes,
                  false, o.phaseOnlyTerminalWrites, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpResolveDelivery(answerText) =>
      // THE ACTUAL RESOLVED ANSWER VALUE returned by the real resolver
      // promise. Admissible ONLY for the ALREADY-CONSUMED slot (a live slot has
      // nothing resolved yet, and a consumed slot resolves AT MOST ONCE), and
      // only for a genuine nonempty answering text.
      if o.askSlot != 0 || o.feedbackPublished != 1 || o.askResolutions != 0
         || answerText == "" then o
      else C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished, 1,
                  ResolvedText(answerText), o.consumerMatch, o.approvalRequests,
                  o.approvalResolutions, o.askToolCalls, o.askToolOutcomes,
                  o.anchorPresent, o.phaseOnlyTerminalWrites, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpToolFinished() =>
      // THE GENUINE RUNTIME `tool-finished` for the `ask_question` tool.
      // Admissible ONLY AFTER a matching resolution was actually delivered
      // (`askResolutions == 1`), and AT MOST ONCE. Same run / tool identity and
      // the same correlated answer payload.
      if o.askResolutions != 1 || o.askToolOutcomes != 0 then o
      else C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished,
                  o.askResolutions, o.resolvedAnswer, o.consumerMatch,
                  o.approvalRequests, o.approvalResolutions, o.askToolCalls, 1,
                  o.anchorPresent, o.phaseOnlyTerminalWrites, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpContinuation() =>
      // THE ORDINARY SAME-RUN CONTINUATION, delegated verbatim to the frozen
      // C11 successor: it advances ONLY the transport counters and conserves the
      // accepted owner, generation, pending-start, displaced occurrence and the
      // host dispatch counters (no new activation, no new owner).
      WithPq(o, M11.ApplyC11(o.p, M11.OpContinuation()))
    case OpConsumerReceive(consumedText) =>
      // THE INDEPENDENT NEXT-REQUEST CONSUMPTION of the correlated tool result.
      // Admissible ONLY AFTER the genuine produced outcome exists, and AT MOST
      // ONCE. The correlation is decided against the ACTUAL resolved answer,
      // never against the stimulus.
      if o.askToolOutcomes != 1 || o.consumerMatch != ConsumerNone() then o
      else C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished,
                  o.askResolutions, o.resolvedAnswer,
                  (if o.resolvedAnswer == ResolvedText(consumedText)
                      && consumedText != "" then ConsumerCorrelated()
                   else ConsumerMismatch()),
                  o.approvalRequests, o.approvalResolutions, o.askToolCalls,
                  o.askToolOutcomes, o.anchorPresent,
                  o.phaseOnlyTerminalWrites, o.settledBranch,
                  o.dispatchStart, o.dispatchSend)
    case OpTerminal(occ) =>
      // THE AUTHENTIC TERMINAL ADMISSION, delegated verbatim to the frozen C11
      // successor: the ONE accepted-owner admission verdict admits ONLY the
      // accepted owner occurrence and rejects every foreign / absent occurrence.
      WithPq(o, M11.ApplyC11(o.p, M11.OpTerminal(occ)))
    case OpSettle() =>
      // THE ONE EFFECTIVE COMMITTED SETTLEMENT, delegated verbatim to the frozen
      // C11 successor (admissible ONLY for an ADMITTED terminal, AT MOST ONCE).
      // The settlement write is itself a terminal-PHASE write, so the phase-only
      // counter advances with it; the source-mapped branch label is recorded.
      if o.p.terminalAdmitted == 0 || o.p.settlements != 0 then o
      else C19Obs(M11.ApplyC11(o.p, M11.OpSettle()),
                  o.askSlot, o.askPublished, o.feedbackPublished,
                  o.askResolutions, o.resolvedAnswer, o.consumerMatch,
                  o.approvalRequests, o.approvalResolutions, o.askToolCalls,
                  o.askToolOutcomes, o.anchorPresent,
                  o.phaseOnlyTerminalWrites + 1, BranchOrdinary(),
                  o.dispatchStart, o.dispatchSend)
    case OpExecutorAdmit() =>
      // Command-executor admission, delegated to the frozen C11 successor whose
      // additive counter is guarded by the REAL `decisionApproved && executor == 0`
      // guard. A pending question NEVER sets `decisionApproved`, so an attempted
      // entry admits NOTHING.
      WithPq(o, M11.ApplyC11(o.p, M11.OpExecutorAdmit()))
    case OpApprovalRequest() =>
      // DISCRIMINATOR: the runtime reaching its command-approval gate. A
      // pending question must NEVER reach it; recorded so the discriminator is
      // non-vacuous and reachable.
      C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished,
             o.askResolutions, o.resolvedAnswer, o.consumerMatch,
             o.approvalRequests + 1, o.approvalResolutions, o.askToolCalls,
             o.askToolOutcomes, o.anchorPresent, o.phaseOnlyTerminalWrites,
             o.settledBranch, o.dispatchStart, o.dispatchSend)
    case OpApprovalResolve() =>
      // DISCRIMINATOR: an ordinary text answer MISREAD as a matched command
      // approval resolution. Reachable, and never taken by the Pq route.
      C19Obs(o.p, o.askSlot, o.askPublished, o.feedbackPublished,
             o.askResolutions, o.resolvedAnswer, o.consumerMatch,
             o.approvalRequests, o.approvalResolutions + 1, o.askToolCalls,
             o.askToolOutcomes, o.anchorPresent, o.phaseOnlyTerminalWrites,
             o.settledBranch, o.dispatchStart, o.dispatchSend)
    case OpPhaseOnlyTerminalWrite() =>
      // DISCRIMINATOR: a committed write whose PHASE is terminal but whose
      // writer carries NO terminal AUTHORITY. It advances the phase-only counter
      // and NEVER the effective settlement count.
      C19Obs(o.p.(c9 := o.p.c9.(writer := WLegacyAlias(),
                                 normWrites := o.p.c9.normWrites + 1,
                                 phase := PhaseAwaitingFollowup(),
                                 wlog := o.p.c9.wlog + [WLegacyAlias()])),
             o.askSlot, o.askPublished, o.feedbackPublished, o.askResolutions,
             o.resolvedAnswer, o.consumerMatch, o.approvalRequests,
             o.approvalResolutions, o.askToolCalls, o.askToolOutcomes,
             o.anchorPresent, o.phaseOnlyTerminalWrites + 1, o.settledBranch,
             o.dispatchStart, o.dispatchSend)
  }

  // =====================================================================
  // THE BOUNDED C19 Pq TRACE. The first three boundaries are the FROZEN
  // activation / bind transitions; the remaining are the C19 Pq chain. The
  // function names are the ACTUAL witness row IDs.
  // =====================================================================
  function Pos00_Initial(): C19Obs { C19Init() }

  function Pos01_Activated(): C19Obs {
    var o := StepC9Only(Pos00_Initial(), M9.OpActivateInitTask(true));
    o.(dispatchStart := 1, dispatchSend := 1)
  }

  function Pos02_Bound(): C19Obs {
    StepC9Only(Pos01_Activated(), M9.OpBindStart(RunOccA()))
  }

  function Pos03_QuestionPending(): C19Obs {
    ApplyC19(ApplyC19(Pos02_Bound(), OpAskToolCall()), OpPublishAsk())
  }

  function Pos04_Wait(): C19Obs { ApplyC19(Pos03_QuestionPending(), OpHold()) }

  function Pos05_ResponsePrelude(): C19Obs {
    ApplyC19(Pos04_Wait(), OpPreludeWrite())
  }

  function Pos06_QuestionConsumed(): C19Obs {
    ApplyC19(Pos05_ResponsePrelude(),
             OpConsumeQuestionCommit(StimulusText()))
  }

  function Pos07_AnswerProduced(): C19Obs {
    ApplyC19(ApplyC19(Pos06_QuestionConsumed(),
                      OpResolveDelivery(StimulusText())), OpToolFinished())
  }

  function Pos08a_Continued(): C19Obs {
    ApplyC19(Pos07_AnswerProduced(), OpContinuation())
  }

  function Pos08_AnswerConsumed(): C19Obs {
    ApplyC19(Pos08a_Continued(), OpConsumerReceive(StimulusText()))
  }

  function Pos09_TerminalAdmitted(): C19Obs {
    ApplyC19(Pos08_AnswerConsumed(), OpTerminal(RunOccA()))
  }

  function Pos10_Settled(): C19Obs { ApplyC19(Pos09_TerminalAdmitted(), OpSettle()) }

  // ---- ADVERSE / DISCRIMINATOR REACHABILITY WITNESSES -------------------
  // A publication attempt BEFORE the resolver is installed.
  function Neg_PublishBeforeInstall(): C19Obs {
    ApplyC19(Pos02_Bound(), OpPublishAsk())
  }
  // A SECOND consumption attempt against the ALREADY-CONSUMED slot.
  function Neg_ConsumeTwice(): C19Obs {
    ApplyC19(Pos06_QuestionConsumed(), OpConsumeQuestionCommit(StimulusText()))
  }
  // A duplicate resolution delivery AFTER the value was already delivered.
  function Neg_DuplicateResolve(): C19Obs {
    ApplyC19(Pos07_AnswerProduced(), OpResolveDelivery(StimulusText()))
  }
  // A consumption attempt with NO live question installed.
  function Neg_ConsumeWithoutLiveQuestion(): C19Obs {
    ApplyC19(Pos02_Bound(), OpConsumeQuestionCommit(StimulusText()))
  }
  // An EMPTY answer attempt against the live question.
  function Neg_EmptyAnswer(): C19Obs {
    ApplyC19(Pos04_Wait(), OpConsumeQuestionCommit(""))
  }
  // A resolution delivery with NO live/consumed question.
  function Neg_ResolveWithoutLiveQuestion(): C19Obs {
    ApplyC19(Pos02_Bound(), OpResolveDelivery(StimulusText()))
  }
  // A tool outcome BEFORE any matching resolution.
  function Neg_ToolOutcomeBeforeResolution(): C19Obs {
    ApplyC19(Pos05_ResponsePrelude(), OpToolFinished())
  }
  // A consumer observation BEFORE the produced outcome exists.
  function Neg_ConsumerBeforeProduced(): C19Obs {
    ApplyC19(Pos05_ResponsePrelude(), OpConsumerReceive(StimulusText()))
  }
  // A WRONG consumed payload (identity mismatch against the actual answer).
  function Neg_WrongConsumedAnswer(): C19Obs {
    ApplyC19(Pos08a_Continued(), OpConsumerReceive("red"))
  }
  // An attempted command-executor admission on the answered trace.
  function Neg_ExecutorAttempt(): C19Obs {
    ApplyC19(Pos08_AnswerConsumed(), OpExecutorAdmit())
  }
  // The runtime reaching its command-approval gate while a question is pending.
  function Neg_ApprovalRequest(): C19Obs {
    ApplyC19(Pos04_Wait(), OpApprovalRequest())
  }
  // An ordinary text answer MISREAD as a matched command approval resolution.
  function Neg_AnswerAsApproval(): C19Obs {
    ApplyC19(Pos05_ResponsePrelude(), OpApprovalResolve())
  }
  // A FOREIGN terminal occurrence (the approval identity namespace).
  function Neg_ForeignTerminal(): C19Obs {
    ApplyC19(Pos08_AnswerConsumed(), OpTerminal(ApvOccA()))
  }
  // An ABSENT terminal occurrence (no owner identity at all).
  function Neg_AbsentTerminal(): C19Obs {
    ApplyC19(Pos08_AnswerConsumed(), OpTerminal(0))
  }
  // A duplicate settlement attempt on the settled observation.
  function Neg_DuplicateSettlement(): C19Obs {
    ApplyC19(Pos10_Settled(), OpSettle())
  }
  // A terminal-PHASE write with NO terminal AUTHORITY.
  function Neg_PhaseOnlyTerminalWrite(): C19Obs {
    ApplyC19(Pos09_TerminalAdmitted(), OpPhaseOnlyTerminalWrite())
  }
  // A settlement attempt with NO admitted terminal.
  function Neg_SettleWithoutAdmission(): C19Obs {
    ApplyC19(Pos08_AnswerConsumed(), OpSettle())
  }

  // =====================================================================
  // C19 Pq SUCCESSOR LEMMAS PQ-L1..PQ-L7. No `assume`, no `{:axiom}`, no
  // `verify false`. The frozen C11/C9/C8/C5/C4/C10 invariants remain in force
  // in the included modules.
  // =====================================================================

  // PQ-L1 -- A REGISTERED AUTHENTIC START BINDS A; THE QUESTION PRODUCTION AND
  // ITS `awaiting_followup` PUBLICATION DO NOT ACTIVATE OR SETTLE A; THE
  // RESOLVER IS INSTALLED BEFORE THE ASK IS OBSERVABLY PUBLISHED.
  lemma PQ_L1_RegisteredStartBindsAndQuestionPublicationDoesNotSettle()
    ensures
      var b := Pos02_Bound();
      var q := Pos03_QuestionPending();
      C5.OwnerOcc(b.p.c9.comp) == RunOccA() &&
      b.p.c9.registered &&
      b.askSlot == 0 && b.askPublished == 0 && b.askToolCalls == 0 &&
      b.p.c9.normWrites == 2 &&
      q.askToolCalls == 1 &&
      q.askSlot == 1 &&
      q.askPublished == 1 &&
      q.p.c9.phase == PhaseAwaitingFollowup() &&
      q.p.c9.writer == WPublishQuestion() &&
      q.p.c9.normWrites == 3 &&
      q.anchorPresent &&
      C5.OwnerOcc(q.p.c9.comp) == C5.OwnerOcc(b.p.c9.comp) &&
      C5.Generation(q.p.c9.comp) == C5.Generation(b.p.c9.comp) &&
      C5.PendingStart(q.p.c9.comp) == C5.PendingStart(b.p.c9.comp) &&
      C5.DisplacedOcc(q.p.c9.comp) == C5.DisplacedOcc(b.p.c9.comp) &&
      q.p.terminalAdmitted == 0 && q.p.terminalRejected == 0 &&
      q.p.settlements == 0 && q.settledBranch == BranchNone() &&
      q.phaseOnlyTerminalWrites == 1 &&
      q.p.decisionApproved == false &&
      q.p.c9.executor == 0 &&
      q.approvalRequests == 0 && q.approvalResolutions == 0 &&
      q.p.c9.approvalSlot == 0 &&
      // publication BEFORE installation is refused (the ordering guard)
      Neg_PublishBeforeInstall().askPublished == 0 &&
      Neg_PublishBeforeInstall().askSlot == 0 &&
      Neg_PublishBeforeInstall().p.c9.normWrites == b.p.c9.normWrites
  { }

  // PQ-L2 -- UNBOUND ORDINARY TEXT AT A LIVE QUESTION RESOLVES PRECISELY THAT
  // QUESTION ONCE AND CONSUMES THE SLOT; THE REPLY RETAINS THE ACTUAL NONEMPTY
  // ANSWER; AN ALREADY-CONSUMED SLOT CANNOT YIELD A SECOND RESOLUTION.
  lemma PQ_L2_OrdinaryTextResolvesExactlyOneLiveQuestion()
    ensures
      var w := Pos04_Wait();
      var c := Pos06_QuestionConsumed();
      var r := Pos07_AnswerProduced();
      w.askSlot == 1 &&
      c.askSlot == 0 &&
      c.feedbackPublished == 1 &&
      c.askResolutions == 0 &&
      c.resolvedAnswer == NoAnswer &&
      c.p.c9.writer == WResolveQuestion() &&
      c.p.c9.phase == PhaseStreaming() &&
      c.p.c9.normWrites == w.p.c9.normWrites + 2 &&
      c.askPublished == 1 &&
      c.p.c9.approvalSlot == 0 &&
      c.p.decisionApproved == false &&
      c.p.resolutions == 0 &&
      c.p.c9.executor == 0 &&
      r.askResolutions == 1 &&
      r.resolvedAnswer == ResolvedText(StimulusText()) &&
      AnswerClassTag(r.resolvedAnswer) == "matches-actual-resolved" &&
      AnswerClassTag(c.resolvedAnswer) == "none" &&
      // an already-consumed slot cannot yield a SECOND consumption, and an
      // already-delivered resolution cannot yield a SECOND resolution
      Neg_ConsumeTwice().askSlot == 0 &&
      Neg_ConsumeTwice().feedbackPublished == 1 &&
      Neg_ConsumeTwice().p.c9.normWrites == c.p.c9.normWrites &&
      Neg_DuplicateResolve().askResolutions == 1 &&
      Neg_DuplicateResolve().p.c9.normWrites == r.p.c9.normWrites &&
      Neg_DuplicateResolve().resolvedAnswer == r.resolvedAnswer &&
      // text at no live question, and an empty text at a live question
      Neg_ConsumeWithoutLiveQuestion().askSlot == 0 &&
      Neg_ConsumeWithoutLiveQuestion().askPublished == 0 &&
      Neg_ConsumeWithoutLiveQuestion().p.c9.normWrites == Pos02_Bound().p.c9.normWrites &&
      Neg_EmptyAnswer().askSlot == 1 &&
      Neg_EmptyAnswer().feedbackPublished == 0 &&
      Neg_EmptyAnswer().p.c9.normWrites == w.p.c9.normWrites &&
      Neg_ResolveWithoutLiveQuestion().askResolutions == 0 &&
      C5.OwnerOcc(c.p.c9.comp) == RunOccA() &&
      C5.Generation(c.p.c9.comp) == C5.Generation(w.p.c9.comp) &&
      C5.PendingStart(c.p.c9.comp) == C5.PendingStart(w.p.c9.comp) &&
      C5.DisplacedOcc(c.p.c9.comp) == C5.DisplacedOcc(w.p.c9.comp)
  { }

  // PQ-L3 -- THE PRELUDE AND RESOLVER COMMITTED WRITES ARE DISTINCT, ORDERED
  // AND SOURCE-MAPPED; NEITHER CREATES A FRESH ACCEPTED-OWNER GENERATION NOR
  // TERMINAL AUTHORITY; THE INTERACTIVE QUESTION WAIT IS NOT A TERMINAL EVENT.
  lemma PQ_L3_PreludeAndResolverWritesAreDistinctOrderedAndNonTerminal()
    ensures
      var w := Pos04_Wait();
      var pre := Pos05_ResponsePrelude();
      var c := Pos06_QuestionConsumed();
      WPreludeWrite() != WResolveQuestion() &&
      WPreludeWrite() == "controller-ask-response" &&
      WResolveQuestion() == "interaction-resolve-ask-question" &&
      pre.p.c9.writer == WPreludeWrite() &&
      c.p.c9.writer == WResolveQuestion() &&
      pre.p.c9.normWrites == w.p.c9.normWrites + 1 &&
      c.p.c9.normWrites == pre.p.c9.normWrites + 1 &&
      pre.p.c9.phase == PhaseStreaming() &&
      c.p.c9.phase == PhaseStreaming() &&
      // the prelude leaves the question pending and unresolved
      pre.askSlot == 1 && pre.askResolutions == 0 && pre.feedbackPublished == 0 &&
      // neither write settles anything or admits an executor
      pre.p.settlements == 0 && c.p.settlements == 0 &&
      pre.p.terminalAdmitted == 0 && c.p.terminalAdmitted == 0 &&
      pre.p.terminalRejected == 0 && c.p.terminalRejected == 0 &&
      pre.p.decisionApproved == false && c.p.decisionApproved == false &&
      pre.p.c9.executor == 0 && c.p.c9.executor == 0 &&
      // no fresh accepted-owner generation
      C5.OwnerOcc(pre.p.c9.comp) == C5.OwnerOcc(w.p.c9.comp) &&
      C5.Generation(pre.p.c9.comp) == C5.Generation(w.p.c9.comp) &&
      C5.OwnerOcc(c.p.c9.comp) == C5.OwnerOcc(w.p.c9.comp) &&
      C5.Generation(c.p.c9.comp) == C5.Generation(w.p.c9.comp) &&
      C5.PendingStart(pre.p.c9.comp) == C5.PendingStart(w.p.c9.comp) &&
      C5.DisplacedOcc(pre.p.c9.comp) == C5.DisplacedOcc(w.p.c9.comp) &&
      // THE INTERACTIVE WAIT IS NOT A TERMINAL SETTLEMENT
      w == Pos03_QuestionPending() &&
      w.p.c9.normWrites == 3 &&
      w.p.settlements == 0 &&
      w.settledBranch == BranchNone() &&
      w.p.c9.phase == PhaseAwaitingFollowup() &&
      w.p.c9.writer == WPublishQuestion() &&
      w.phaseOnlyTerminalWrites == 1 &&
      w.askPublished == 1
  { }

  // PQ-L4 -- NO COMMAND APPROVAL SETTLEMENT AND NO COMMAND EXECUTOR ADMISSION;
  // THE CONSUMED QUESTION BRANCH ADDS NO START/SEND, NO TRUSTED ACTIVATION AND
  // NO GENERATION CHANGE; THE LEGITIMATE QUESTION-TOOL INVOCATION IS DISTINCT
  // FROM ANY APPROVAL-GATED COMMAND EXECUTOR.
  lemma PQ_L4_NoApprovalSettlementNoExecutorAndNoExtraDispatch()
    ensures
      var q := Pos03_QuestionPending();
      var c := Pos06_QuestionConsumed();
      var s := Pos10_Settled();
      q.p.c9.approvalSlot == 0 && c.p.c9.approvalSlot == 0 && s.p.c9.approvalSlot == 0 &&
      q.approvalRequests == 0 && c.approvalRequests == 0 && s.approvalRequests == 0 &&
      q.approvalResolutions == 0 && c.approvalResolutions == 0 && s.approvalResolutions == 0 &&
      q.p.resolutions == 0 && c.p.resolutions == 0 && s.p.resolutions == 0 &&
      q.p.decisionApproved == false && c.p.decisionApproved == false &&
      s.p.decisionApproved == false &&
      q.p.c9.executor == 0 && c.p.c9.executor == 0 && s.p.c9.executor == 0 &&
      // reachable discriminators, never taken by the positive trace
      Neg_ExecutorAttempt().p.c9.executor == 0 &&
      Neg_ExecutorAttempt().askSlot == 0 &&
      Neg_ApprovalRequest().approvalRequests == 1 &&
      Neg_AnswerAsApproval().approvalResolutions == 1 &&
      // one legitimate ask_question tool call, NO command executor admission
      q.askToolCalls == 1 && c.askToolCalls == 1 &&
      // NO extra host dispatch on the consumed branch
      c.dispatchStart == 1 && c.dispatchSend == 1 &&
      s.dispatchStart == 1 && s.dispatchSend == 1 &&
      // NO trusted activation / generation change
      C5.Generation(c.p.c9.comp) == C5.Generation(q.p.c9.comp) &&
      C5.PendingStart(c.p.c9.comp) == C5.PendingStart(q.p.c9.comp) &&
      C5.DisplacedOcc(c.p.c9.comp) == C5.DisplacedOcc(q.p.c9.comp) &&
      C5.OwnerOcc(c.p.c9.comp) == RunOccA()
  { }

  // PQ-L5 -- THE GENUINE TOOL OUTCOME FOLLOWS A MATCHING RESOLUTION AND CARRIES
  // THE SAME RUN/TOOL IDENTITY AND ANSWER; THE LATER INDEPENDENT CONSUMPTION
  // PRESERVES THAT IDENTITY AND PAYLOAD (NOT A COPIED STIMULUS).
  lemma PQ_L5_ToolOutcomeFollowsMatchingResolutionAndConsumerPreservesIt()
    ensures
      var r := Pos07_AnswerProduced();
      var cont := Pos08a_Continued();
      var c8 := Pos08_AnswerConsumed();
      Neg_ToolOutcomeBeforeResolution().askToolOutcomes == 0 &&
      Neg_ToolOutcomeBeforeResolution().askResolutions == 0 &&
      Neg_ConsumerBeforeProduced().consumerMatch == ConsumerNone() &&
      r.askToolCalls == 1 &&
      r.askResolutions == 1 &&
      r.askToolOutcomes == 1 &&
      r.resolvedAnswer == ResolvedText(StimulusText()) &&
      r.consumerMatch == ConsumerNone() &&
      cont.consumerMatch == ConsumerNone() &&
      c8.consumerMatch == ConsumerCorrelated() &&
      c8.resolvedAnswer == r.resolvedAnswer &&
      c8.askToolOutcomes == 1 &&
      c8.askResolutions == 1 &&
      Neg_WrongConsumedAnswer().consumerMatch == ConsumerMismatch() &&
      Neg_WrongConsumedAnswer().resolvedAnswer == ResolvedText(StimulusText()) &&
      // the continuation advances ONLY the transport counters
      cont.p.c9.emitted == r.p.c9.emitted + 1 &&
      cont.p.c9.fanoutInvocations == r.p.c9.fanoutInvocations + r.p.c9.listenersTotal &&
      cont.p.c9.authorityDeliveries ==
        r.p.c9.authorityDeliveries + (if r.p.c9.registered then M9.ProdAuthorityCallback() else 0) &&
      cont.p.c9.normWrites == r.p.c9.normWrites &&
      cont.p.c9.writer == r.p.c9.writer &&
      cont.p.c9.phase == r.p.c9.phase &&
      C5.OwnerOcc(c8.p.c9.comp) == C5.OwnerOcc(r.p.c9.comp) &&
      C5.Generation(c8.p.c9.comp) == C5.Generation(r.p.c9.comp) &&
      C5.PendingStart(c8.p.c9.comp) == C5.PendingStart(r.p.c9.comp) &&
      C5.DisplacedOcc(c8.p.c9.comp) == C5.DisplacedOcc(r.p.c9.comp) &&
      c8.dispatchStart == r.dispatchStart && c8.dispatchSend == r.dispatchSend
  { }

  // PQ-L6 -- THE AUTHENTIC A TERMINAL IS ADMITTED ONLY WITH THE ACCEPTED
  // OCCURRENCE; THERE IS ONE EFFECTIVE AUTHORITATIVE SETTLEMENT; NOTHING
  // SETTLES ON THE INTERACTIVE WAIT; GENERATION AND OWNER ARE CONSERVED AND THE
  // TERMINAL PHASE IS TRUTHFUL.
  lemma PQ_L6_AuthenticTerminalAdmissionAndOneEffectiveSettlement()
    ensures
      var c8 := Pos08_AnswerConsumed();
      var t := Pos09_TerminalAdmitted();
      var s := Pos10_Settled();
      var f := Neg_ForeignTerminal();
      var a := Neg_AbsentTerminal();
      var dup := Neg_DuplicateSettlement();
      var ph := Neg_PhaseOnlyTerminalWrite();
      var ns := Neg_SettleWithoutAdmission();
      t.p.terminalAdmitted == RunOccA() &&
      t.p.terminalRejected == 0 &&
      t.p.settlements == 0 &&
      t.settledBranch == BranchNone() &&
      f.p.terminalAdmitted == 0 &&
      f.p.terminalRejected == ApvOccA() &&
      f.p.settlements == 0 &&
      f.askSlot == c8.askSlot &&
      f.p.c9.normWrites == c8.p.c9.normWrites &&
      f.p.c9.writer == c8.p.c9.writer &&
      ApplyC19(f, OpSettle()).p.settlements == 0 &&
      a.p.terminalAdmitted == 0 &&
      a.p.terminalRejected == 0 &&
      a.p.settlements == 0 &&
      ApplyC19(a, OpSettle()).p.settlements == 0 &&
      ns.p.settlements == 0 &&
      ns.p.c9.normWrites == c8.p.c9.normWrites &&
      s.p.settlements == 1 &&
      s.settledBranch == BranchOrdinary() &&
      s.p.c9.phase == PhaseAwaitingFollowup() &&
      s.p.c9.writer == WTerminalYield() &&
      s.p.c9.normWrites == t.p.c9.normWrites + 1 &&
      s.phaseOnlyTerminalWrites == t.phaseOnlyTerminalWrites + 1 &&
      dup.p.settlements == 1 &&
      dup.p.c9.normWrites == s.p.c9.normWrites &&
      C5.OwnerOcc(s.p.c9.comp) == RunOccA() &&
      C5.Generation(s.p.c9.comp) == C5.Generation(t.p.c9.comp) &&
      s.p.c9.executor == 0 &&
      s.p.decisionApproved == false &&
      s.dispatchStart == t.dispatchStart && s.dispatchSend == t.dispatchSend &&
      // the interactive question wait is NOT a settlement
      Pos04_Wait().p.settlements == 0 &&
      Pos04_Wait().settledBranch == BranchNone() &&
      Pos04_Wait().p.c9.normWrites == 3 &&
      // a terminal PHASE written by a non-authority writer is NOT a settlement
      ph.p.settlements == 0 &&
      ph.phaseOnlyTerminalWrites == t.phaseOnlyTerminalWrites + 1 &&
      ph.settledBranch == BranchNone() &&
      ph.p.c9.phase == PhaseAwaitingFollowup() &&
      ph.p.c9.writer == WLegacyAlias()
  { }

  // PQ-L7 -- THE REACHABLE, ORDERED, COMPLETE POSITIVE TRACE IS NON-VACUOUS;
  // THE PENDING HOLD AND THE NEGATIVE DISCRIMINATORS ARE REACHABLE AND
  // NON-TRIVIAL (NO BLANKET REFUSAL AND NO CONSTANT RESULT SATISFIES THE PROOFS).
  lemma PQ_L7_CompleteOrderedReachableTraceIsNonVacuous()
    ensures
      Pos00_Initial().p.c9.normWrites == 0 &&
      Pos00_Initial().askSlot == 0 &&
      Pos00_Initial().askPublished == 0 &&
      Pos00_Initial().p.settlements == 0 &&
      Pos01_Activated().p.c9.registered &&
      Pos01_Activated().dispatchStart == 1 &&
      Pos01_Activated().p.c9.normWrites == 2 &&
      Pos02_Bound().p.c9.emitted == 1 &&
      Pos02_Bound().askSlot == 0 &&
      Pos02_Bound().p.c9.normWrites == 2 &&
      Pos03_QuestionPending().askSlot == 1 &&
      Pos03_QuestionPending().askPublished == 1 &&
      Pos03_QuestionPending().p.c9.normWrites == 3 &&
      Pos04_Wait() == Pos03_QuestionPending() &&
      Pos05_ResponsePrelude().askSlot == 1 &&
      Pos05_ResponsePrelude().p.c9.normWrites == 4 &&
      Pos06_QuestionConsumed().askSlot == 0 &&
      Pos06_QuestionConsumed().p.c9.normWrites == 5 &&
      Pos07_AnswerProduced().askResolutions == 1 &&
      Pos07_AnswerProduced().askToolOutcomes == 1 &&
      Pos08_AnswerConsumed().consumerMatch == ConsumerCorrelated() &&
      Pos09_TerminalAdmitted().p.terminalAdmitted == RunOccA() &&
      Pos10_Settled().p.settlements == 1 &&
      Pos10_Settled().p.c9.normWrites == 6 &&
      Pos10_Settled().settledBranch == BranchOrdinary() &&
      // NOT a blanket refusal: the question really IS consumed and answered
      Pos07_AnswerProduced().resolvedAnswer == ResolvedText(StimulusText()) &&
      Pos10_Settled().p.c9.normWrites != Pos00_Initial().p.c9.normWrites &&
      Pos06_QuestionConsumed().askSlot != Pos05_ResponsePrelude().askSlot &&
      // the negative discriminators are reachable and really refuse
      Neg_ConsumeWithoutLiveQuestion().askSlot == 0 &&
      Neg_ConsumeWithoutLiveQuestion().askPublished == 0 &&
      Neg_EmptyAnswer().askSlot == 1 &&
      Neg_EmptyAnswer().feedbackPublished == 0 &&
      Neg_PublishBeforeInstall().askPublished == 0 &&
      Neg_WrongConsumedAnswer().consumerMatch == ConsumerMismatch() &&
      Neg_ExecutorAttempt().p.c9.executor == 0 &&
      Neg_ForeignTerminal().p.terminalAdmitted == 0 &&
      Neg_AbsentTerminal().p.terminalAdmitted == 0 &&
      Neg_DuplicateSettlement().p.settlements == 1 &&
      Neg_PhaseOnlyTerminalWrite().p.settlements == 0
  { }
}

