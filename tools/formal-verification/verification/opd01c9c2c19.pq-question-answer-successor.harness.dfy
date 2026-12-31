// ACT-CLINEMM-OPD-01-C9-C2-C19 — EXECUTABLE HARNESS for the verified C19 Pq
// successor model. It EXECUTES the verified transitions
// (`Opd01C9C2C19PqQuestionAnswerSuccessor`) and emits FRESH expected rows. It
// reads NO table and hardcodes NO row: every field is read out of the state the
// verified transition actually produced.
//
// Compiles with `dafny build --target:js opd01c9c2c19.pq-question-answer-successor.harness.dfy`
// and runs under Node with the repo's existing `bignumber.js`.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.

include "opd01c9c2c19.pq-question-answer-successor.dfy"

module Opd01C9C2C19PqQuestionAnswerSuccessorHarness {

  import M = Opd01C9C2C19PqQuestionAnswerSuccessor
  import C5 = Opd01C9C2C5POwnership

  // A committed-writer log as one comparable comma-joined string.
  function Join(s: seq<string>): string {
    if |s| == 0 then ""
    else if |s| == 1 then s[0]
    else s[0] + "," + Join(s[1..])
  }

  function BoolTag(b: bool): string { if b then "true" else "false" }

  // Decimal rendering of a natural (Dafny has no built-in nat->string).
  function NatStr(n: nat): string {
    if n < 10 then Digits(n)
    else NatStr(n / 10) + Digits(n % 10)
  }

  function Digits(d: nat): string {
    if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
    else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
    else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
    else "9"
  }

  // THE TERMINAL ADMISSION VERDICT discriminator, derived from the state.
  function AdmitTag(o: M.C19Obs): string {
    if o.p.terminalAdmitted != 0 then "admitted"
    else if o.p.terminalRejected != 0 then "rejected"
    else "none"
  }

  // THE VERSIONED C19 Pq ROW SCHEMA. The field ORDER is frozen and identical to
  // the C19 witness snapshot projection.
  function Row(id: string, o: M.C19Obs): string {
    "opd01c9c2c19:" + id +
    "|status=SNAPSHOT" +
    "|ownerBound=" + BoolTag(C5.OwnerOcc(o.p.c9.comp) != 0) +
    "|ownerOcc=" + NatStr(C5.OwnerOcc(o.p.c9.comp)) +
    "|pending=" + BoolTag(C5.PendingStart(o.p.c9.comp)) +
    "|gen=" + NatStr(C5.Generation(o.p.c9.comp)) +
    "|dispOcc=" + NatStr(C5.DisplacedOcc(o.p.c9.comp)) +
    "|phase=" + o.p.c9.phase +
    "|writer=" + o.p.c9.writer +
    "|normWrites=" + NatStr(o.p.c9.normWrites) +
    "|wlog=" + Join(o.p.c9.wlog) +
    "|anchorTsPresent=" + BoolTag(o.anchorPresent) +
    "|askSlot=" + NatStr(o.askSlot) +
    "|askPublished=" + NatStr(o.askPublished) +
    "|feedbackPublished=" + NatStr(o.feedbackPublished) +
    "|askResolutions=" + NatStr(o.askResolutions) +
    "|approvalSlot=" + NatStr(o.p.c9.approvalSlot) +
    "|approvalRequests=" + NatStr(o.approvalRequests) +
    "|approvalResolutions=" + NatStr(o.approvalResolutions) +
    "|executor=" + NatStr(o.p.c9.executor) +
    "|askToolCalls=" + NatStr(o.askToolCalls) +
    "|askToolOutcomes=" + NatStr(o.askToolOutcomes) +
    "|answerClass=" + M.AnswerClassTag(o.resolvedAnswer) +
    "|consumerMatch=" + o.consumerMatch +
    "|registered=" + BoolTag(o.p.c9.registered) +
    "|listenersTotal=" + NatStr(o.p.c9.listenersTotal) +
    "|authorityListeners=" + NatStr(o.p.c9.authorityListeners) +
    "|emitted=" + NatStr(o.p.c9.emitted) +
    "|fanoutInvocations=" + NatStr(o.p.c9.fanoutInvocations) +
    "|authorityDeliveries=" + NatStr(o.p.c9.authorityDeliveries) +
    "|admit=" + AdmitTag(o) +
    "|settlements=" + NatStr(o.p.settlements) +
    "|settledWriters=" + Join(o.p.settledWlog) +
    "|settledBranch=" + o.settledBranch +
    "|phaseOnlyTerminalWrites=" + NatStr(o.phaseOnlyTerminalWrites) +
    "|iterationsStarted=" + NatStr(o.p.c9.emitted) +
    "|dispatchStart=" + NatStr(o.dispatchStart) +
    "|dispatchSend=" + NatStr(o.dispatchSend)
  }

  method Main() {
    print "OPD01C9C2C19_EXPECTED_ROWS_BEGIN\n";
    print Row("PQ_00_INITIAL", M.Pos00_Initial()), "\n";
    print Row("PQ_01_ACTIVATED", M.Pos01_Activated()), "\n";
    print Row("PQ_02_BOUND", M.Pos02_Bound()), "\n";
    print Row("PQ_03_QUESTION_PENDING", M.Pos03_QuestionPending()), "\n";
    print Row("PQ_04_WAIT", M.Pos04_Wait()), "\n";
    print Row("PQ_05_RESPONSE_PRELUDE", M.Pos05_ResponsePrelude()), "\n";
    print Row("PQ_06_QUESTION_CONSUMED", M.Pos06_QuestionConsumed()), "\n";
    print Row("PQ_07_ANSWER_PRODUCED", M.Pos07_AnswerProduced()), "\n";
    print Row("PQ_08_ANSWER_CONSUMED", M.Pos08_AnswerConsumed()), "\n";
    print Row("PQ_09_TERMINAL_ADMITTED", M.Pos09_TerminalAdmitted()), "\n";
    print Row("PQ_10_SETTLED", M.Pos10_Settled()), "\n";
    print "OPD01C9C2C19_EXPECTED_ROWS_END\n";
  }
}
