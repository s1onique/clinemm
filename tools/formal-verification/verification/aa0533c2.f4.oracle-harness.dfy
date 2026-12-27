// ACT-CLINEMM-AA-05-33-C2 -- W3/R6 COMPILED CORRESPONDENCE ORACLE HARNESS, F4.
//
// ADDITIVE qualification-only harness. Emits one `AA0533C2_W4|<key>|...` line
// per MODEL-DERIVED row, computed by the frozen result relation of aa0526
// (re-exported by aa0526c1) from a DECLARED premise. No observed value is
// copied here.
// Panel keys: E01..E05. Modeled fields: processSucceeded, observationComplete.

include "aa0526c1.generic-execution-and-structured-results.dfy"

method EmitF4(key: string, o: OperationResult) {
  print "AA0533C2_W4|", key,
    "|processSucceeded=", ProcessSucceeded(o.terminal),
    "|observationComplete=", ObservationComplete(o), "\n";
}

method Main() {
  // E01: admitted targeted fixture, exit 0, complete output.
  EmitF4("E01", OperationResult("e01", TR_Ack, PT_Exited(0), OS_Complete, AV_Pass));
  // E02: fail-closed launch (no successful exit, absent output).
  EmitF4("E02", OperationResult("e02", TR_Ack, PT_Unknown, OS_Absent, AV_NotEvaluated));
  // E03: successful producer, output beyond the presentation bound (truncated).
  EmitF4("E03", OperationResult("e03", TR_Ack, PT_Exited(0), OS_Truncated, AV_Current));
  // E04: nonzero producer (exit 7), truncated output -- not a success.
  EmitF4("E04", OperationResult("e04", TR_Ack, PT_Exited(7), OS_Truncated, AV_Fail));
  // E05: repeated target under a different display bound (truncated).
  EmitF4("E05", OperationResult("e05", TR_Ack, PT_Exited(0), OS_Truncated, AV_Current));
}
