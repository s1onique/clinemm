// ACT-CLINEMM-DHP-03-07-SESSION-FORK-POINT-AND-HISTORY-CONSERVATION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Fork`, `TrimBefore` and `TrimTo` over a frozen roster, so each row is a
// PRODUCED value from the verified contract — not a value restated in
// TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0307.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/dhp0307witness
//   bun <clean-disposable-dir>/dhp0307witness.js
//
// The production adapter (sdk/packages/core/src/session/
// dhp0307.formal-correspondence.test.ts) builds the MATCHING concrete message
// array for each row and drives the REAL production seam
// `trimMessagesBeforeUserRun` / `trimMessagesToCheckpoint` /
// `getUserRunSpan` (sdk/packages/core/src/session/checkpoint-restore.ts),
// comparing field-by-field.
include "dhp0307.session-fork-cut.model.dfy"

function DecisionName(r: ForkOutcome): string {
  if r.ForkAccepted? then "accepted" else "refused"
}

function TrimDecisionName(r: TrimResult): string {
  if r.Trimmed? then "accepted" else "refused"
}

function TrimReason(r: TrimResult): string {
  if r.Trimmed? then "none" else
    match r
    case Refused(x) => x
    case Trimmed(_, _, _) => "none"
}

function RenderIds(ms: seq<Message>): string
  decreases |ms|
{
  if |ms| == 0 then "-"
  else if |ms| == 1 then ms[0].id
  else ms[0].id + "," + RenderIds(ms[1..])
}

method EmitForkRow(tag: string, source: SourceHistory, point: ForkPoint) {
  var r := Fork(source, point, "t");
  var prefix := if r.ForkAccepted? then RenderIds(ForkPrefix(r)) else "-";
  var lineage := if r.ForkAccepted? then ForkLineageOf(r).forkedFromSessionId else "-";
  var reason := if r.ForkAccepted? then "none" else ForkReason(r);
  print "DHP0307_ROW|", tag,
    "|decision=", DecisionName(r),
    "|reason=", reason,
    "|prefix=", prefix,
    "|lineage=", lineage, "\n";
}

method EmitTrimToRow(tag: string, source: SourceHistory, runCount: int) {
  var r := TrimTo(source.messages, runCount);
  var prefix := if r.Trimmed? then RenderIds(TrimPrefix(r)) else "-";
  print "DHP0307_ROW|", tag,
    "|decision=", TrimDecisionName(r),
    "|reason=", TrimReason(r),
    "|prefix=", prefix,
    "|lineage=-", "\n";
}

method Main() {
  var src := SourceHistory("src", SampleHistory());
  var other := SourceHistory("other", SampleHistory());
  var compact := SourceHistory("src", [Message("c1", "user", 3, "compacted", "")]);

  // ---- fork-cut rows (F1/F2/F3/F4) --------------------------------------
  EmitForkRow("ACCEPT_BEFORE_RUN1", src, BeforeRun(1));
  EmitForkRow("ACCEPT_BEFORE_RUN2", src, BeforeRun(2));
  EmitForkRow("ACCEPT_BEFORE_RUN3", src, BeforeRun(3));
  EmitForkRow("ACCEPT_FULL_HISTORY", src, NoPoint);
  EmitForkRow("ACCEPT_OTHER_SOURCE_BEFORE_RUN2", other, BeforeRun(2));
  EmitForkRow("REFUSE_OUT_OF_RANGE", src, BeforeRun(99));
  EmitForkRow("REFUSE_NONPOSITIVE", src, BeforeRun(0));
  EmitForkRow("REFUSE_FOLDED_COMPACTION", compact, BeforeRun(3));

  // ---- inclusive-cut rows (TrimTo boundary/full controls) ---------------
  EmitTrimToRow("TRIMTO_RUN1", src, 1);
  EmitTrimToRow("TRIMTO_RUN2", src, 2);
  EmitTrimToRow("TRIMTO_FOLDED_END", compact, 3);
  EmitTrimToRow("TRIMTO_FOLDED_MID", compact, 2);
}
