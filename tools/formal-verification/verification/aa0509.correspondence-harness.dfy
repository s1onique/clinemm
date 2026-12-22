// ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified successor model).
// PROVES NOTHING. Emits AA0509_ROW oracle rows computed by the verified model
// (Propose / Decide / Settle / ProjectReview) for a frozen roster of INERT
// abstract fixture identities; the executed comparator
//   tools/formal-verification/verification/aa0509.correspondence-check.ts
// compares each emitted row with the REAL observed projection produced by the
// production review store
//   (apps/vscode/src/sdk/task-resource-scope-review.ts)
// for the same case key. No fixture is executed as a shell payload and no
// repository is read.
//
// Compared production-observable fields: consentState, enforceability,
// admitsExecution, admitsResourceAccess. Model-only rows (existing qualified
// read authority) are emitted as AA0509_MODEL_ONLY_ROW and never counted as
// production matches.
include "aa0509.operator-task-resource-review.dfy"

/** Emit ONE oracle row for a modeled review projection. */
method EmitRow0509(key: string, r: Review) {
  var p := ProjectReview(r);
  print "AA0509_ROW|", key,
    "|consentState=", p.consentLabel,
    "|enforceability=", p.enforceabilityLabel,
    "|admitsExecution=", if p.admitsExecution then "true" else "false",
    "|admitsResourceAccess=", if p.admitsAccess then "true" else "false",
    "\n";
}

/** Emit ONE MODEL-ONLY row (no production producer exists for this state). */
method EmitModelOnlyRow0509(key: string, admission: nat) {
  print "AA0509_MODEL_ONLY_ROW|", key, "|incumbentAdmission=", admission, "\n";
}

method Main() {
  var act := Identity(10, 20);

  // --- P1: explicit operator accept of a read-only sibling proposal ---
  var p1 := Propose(1, act, OpRead, act, 5);
  var r1 := Decide(p1, act, OperatorDecision(1, 10, 20, DkAccept, 5, true));
  EmitRow0509("P1", r1);

  // --- P2: a second distinct sibling proposal, independently accepted ---
  var p2 := Propose(2, act, OpRead, act, 5);
  var r2 := Decide(p2, act, OperatorDecision(2, 10, 20, DkAccept, 5, true));
  EmitRow0509("P2", r2);

  // --- P3: operator decline ---
  var p3 := Propose(3, act, OpRead, act, 5);
  var r3 := Decide(p3, act, OperatorDecision(3, 10, 20, DkDecline, 5, true));
  EmitRow0509("P3", r3);

  // --- P4: accept then explicit withdraw ---
  var p4 := Propose(4, act, OpRead, act, 5);
  var a4 := Decide(p4, act, OperatorDecision(4, 10, 20, DkAccept, 5, true));
  var r4 := Decide(a4, act, OperatorDecision(4, 10, 20, DkWithdraw, 6, true));
  EmitRow0509("P4", r4);

  // --- N1: non-operator (model/diagnostic) acceptance-like text cannot consent ---
  var p5 := Propose(5, act, OpRead, act, 5);
  var r5 := Decide(p5, act, OperatorDecision(5, 10, 20, DkAccept, 5, false));
  EmitRow0509("N1", r5);

  // --- N2: mismatched owner decision cannot consent ---
  var p6 := Propose(6, act, OpRead, act, 5);
  var r6 := Decide(p6, act, OperatorDecision(6, 10, 99, DkAccept, 5, true));
  EmitRow0509("N2", r6);

  // --- N3: duplicate accept adds no second consent occurrence ---
  var p7 := Propose(7, act, OpRead, act, 5);
  var a7 := Decide(p7, act, OperatorDecision(7, 10, 20, DkAccept, 5, true));
  var r7 := Decide(a7, act, OperatorDecision(7, 10, 20, DkAccept, 5, true));
  EmitRow0509("N3", r7);

  // --- N4: a non-read (write) operation is recorded OUT_OF_SCOPE ---
  var p8 := Propose(8, act, OpEdit, act, 5);
  EmitRow0509("N4", p8);

  // --- N5: accepted but unenforceable stays accepted-unenforceable ---
  var p9 := Propose(9, act, OpRead, act, 5);
  var r9 := Decide(p9, act, OperatorDecision(9, 10, 20, DkAccept, 5, true));
  EmitRow0509("N5", r9);

  // --- MODEL-ONLY: incumbent scoped-read admission (existing qualified positive) ---
  EmitModelOnlyRow0509(
    "M-QUALIFIED-POSITIVE",
    AdmissionWithReview(
      TaskResourceGrant("inert-sibling-a", OpRead, "10", "20", 5, true, false),
      ScopedRead("inert-sibling-a", OpRead, "10", "20", 5, true),
      ReadyUnknown,
      false,
      r9));
  EmitModelOnlyRow0509(
    "M-UNENFORCEABLE-REFUSED",
    AdmissionWithReview(
      TaskResourceGrant("inert-sibling-a", OpRead, "10", "20", 5, true, false),
      ScopedRead("inert-sibling-a", OpRead, "10", "20", 5, false),
      ReadyUnknown,
      false,
      r9));
}
