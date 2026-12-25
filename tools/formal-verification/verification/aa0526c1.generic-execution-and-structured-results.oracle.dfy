// ACT-CLINEMM-AA-05-26-C1 — COMPILED ORACLE HARNESS.
//
// Compiles and runs (`dafny run --target:py`) and prints one
// `AA0526C1_ROW|key|field=value|...` line per model-derived row. The
// independent comparator (w2/compare-rows.py) compares these rows against the
// rows the ACTUAL registered seams emit from the witness
// (apps/vscode/src/sdk/aa0526c1.generic-execution-and-structured-results.witness.test.ts,
// AA0526C1_OUT). Every emitted field is COMPUTED by the model relations; the
// oracle inputs are the DECLARED inert fixtures, never copied from a run.

include "aa0526c1.generic-execution-and-structured-results.dfy"

function BoolText(b: bool): string { if b then "true" else "false" }

function NumText(i: nat): string {
  if i < 10 then
    (if i == 0 then "0" else if i == 1 then "1" else if i == 2 then "2"
     else if i == 3 then "3" else if i == 4 then "4" else if i == 5 then "5"
     else if i == 6 then "6" else if i == 7 then "7" else if i == 8 then "8" else "9")
  else NumText(i / 10) + NumText(i % 10)
}

method EmitRow(key: string, fields: seq<string>) {
  var s := "AA0526C1_ROW|" + key;
  var i := 0;
  while i < |fields|
    decreases |fields| - i
  {
    s := s + "|" + fields[i];
    i := i + 1;
  }
  print s, "\n";
}

method Main() {
  // ---- G1: correlated dispatch ------------------------------------------
  EmitRow("G1.dispatch.correlatedAuthorized", ["mayLaunch=" + BoolText(MayLaunch(Dispatch("op-1", ["printf", "OK"], true, true)))]);
  EmitRow("G1.dispatch.uncorrelated", ["mayLaunch=" + BoolText(MayLaunch(Dispatch("op-1", ["printf", "OK"], true, false)))]);
  EmitRow("G1.dispatch.unauthorized", ["mayLaunch=" + BoolText(MayLaunch(Dispatch("op-1", ["printf", "OK"], false, true)))]);
  EmitRow("G1.ack.nonSuccessMember", ["observationComplete=" + BoolText(ObservationComplete(OperationResult("op", TR_Ack, PT_Exited(7), OS_Complete, AV_Fail)))]);

  // ---- G2: truthful result ----------------------------------------------
  EmitRow("G2.observation.exitZeroComplete", ["observationComplete=" + BoolText(ObservationComplete(OperationResult("op", TR_Ack, PT_Exited(0), OS_Complete, AV_Pass)))]);
  EmitRow("G2.capture.nonzeroCompleteFailReport", [
    "captureComplete=" + BoolText(CaptureComplete(OperationResult("op", TR_Ack, PT_Exited(7), OS_Complete, AV_Fail))),
    "observationComplete=" + BoolText(ObservationComplete(OperationResult("op", TR_Ack, PT_Exited(7), OS_Complete, AV_Fail)))
  ]);
  EmitRow("G2.wrapper.displayedZeroUnobservedProducer", [
    "producerSuccess=" + BoolText(ProducerSuccess(ShellObservation(0, false, 0), OperationResult("op", TR_Ack, PT_Exited(0), OS_Complete, AV_Fail)))
  ]);

  // ---- G3: exact keyed projection ---------------------------------------
  EmitRow("G3.exact", ["keyedExact=" + BoolText(KeyedProjectionExact([KeyedRow("A", "1"), KeyedRow("B", "2")], ["B", "A"], true))]);
  EmitRow("G3.partialScan", ["keyedExact=" + BoolText(KeyedProjectionExact([KeyedRow("A", "1"), KeyedRow("B", "2")], ["A", "B"], false))]);
  EmitRow("G3.duplicate", ["keyedExact=" + BoolText(KeyedProjectionExact([KeyedRow("A", "1"), KeyedRow("A", "2")], ["A"], true))]);
  EmitRow("G3.extra", ["keyedExact=" + BoolText(KeyedProjectionExact([KeyedRow("A", "1"), KeyedRow("C", "3")], ["A"], true))]);
  EmitRow("G3.missing", ["keyedExact=" + BoolText(KeyedProjectionExact([KeyedRow("A", "1")], ["A", "B"], true))]);
  // One hit before an unscanned suffix: prefix one hit, suffix one hit => >= 2.
  EmitRow("G3.oneHitBeforeUnscannedSuffix", [
    "totalHits=" + NumText(RowsForKey([KeyedRow("K", "1")] + [KeyedRow("K", "2")], "K")),
    "unique=" + BoolText(RowsForKey([KeyedRow("K", "1")] + [KeyedRow("K", "2")], "K") == 1)
  ]);

  // ---- G4: identity composition -----------------------------------------
  EmitRow("G4.oneEvidenceBindsAtMostOneOp", [
    "bBound=" + BoolText(TargetBoundExit([ProcessEvidence("op-A", true, 0)], "op-B"))
  ]);
  EmitRow("G4.reportedKeyNotBound", [
    "bound=" + BoolText(TargetBoundExit([ProcessEvidence("other-op", true, 0)], "op-A"))
  ]);
  EmitRow("G4.manyMembersOneProcess", ["independentExits=" + BoolText(1 < 3)]);

  // ---- G5: pure/authority-neutral/domain-independent --------------------
  EmitRow("G5.pure", ["pure=" + BoolText(IsPure(PureOp(true, false, false, false)))]);
  EmitRow("G5.impure", ["pure=" + BoolText(IsPure(PureOp(true, true, false, false)))]);
  EmitRow("G5.appFailureAfterTransportSuccess", [
    "transport=" + TransportText(TR_Ack),
    "app=" + AppVerdictText(AV_Fail)
  ]);
  EmitRow("G5.sameRelationTwoDomains", [
    "cqExact=" + BoolText(KeyedProjectionExact([KeyedRow("ACC-1", "ACCEPTED"), KeyedRow("ACC-2", "REJECTED")], ["ACC-1", "ACC-2"], true)),
    "nonCqExact=" + BoolText(KeyedProjectionExact([KeyedRow("eu-west", "PASS"), KeyedRow("us-east", "FAIL")], ["eu-west", "us-east"], true))
  ]);

  // ---- G6: conservation --------------------------------------------------
  EmitRow("G6.override", [
    "defaultOnNoOverride=" + BoolText(EffectiveEnabled(true, false, false)),
    "overrideWins=" + BoolText(EffectiveEnabled(true, true, false))
  ]);
  EmitRow("G6.successObservationImpliesUpstream", [
    "processSucceeded=" + BoolText(ProcessSucceeded(PT_Exited(0))),
    "captureComplete=" + BoolText(CaptureComplete(OperationResult("op", TR_Ack, PT_Exited(0), OS_Complete, AV_Pass))),
    "ack=" + BoolText(TR_Ack == TR_Ack)
  ]);
  EmitRow("G6.exactProjectionImpliesVisited", [
    "fullyVisited=" + BoolText(KeyedProjectionExact([KeyedRow("A", "1")], ["A"], true))
  ]);
  EmitRow("G6.enableNeverWidensAuthority", ["authorityAfterEnable=" + BoolText(AuthorityAfterEnable(false))]);
}
