// ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified commitment contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Decide` over a frozen abstract roster, so each row's model outcome is a
// PRODUCED value from the verified contract — not a value restated in
// TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa03c1.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa03c1witness
//   bun <clean-disposable-dir>/aa03c1witness.js
//
// `Main` asserts NOTHING. The correspondence runner compares the emitted rows
// against the production pure seam (`decideTaskEvidenceGrantCommit`) on the same
// abstract facts, and includes a deliberate-disagreement comparator control.
include "aa03c1.grant-commit.dfy"

function RefusalName(r: CommitRefusal): string {
  match r
  case OperatorDeclined => "operator_declined"
  case TaskUnboundBeforeCommit => "task_unbound_before_commit"
  case BindingSuperseded => "binding_superseded"
  case TaskIdentityChanged => "task_identity_changed"
  case ExistingGrantConflict => "existing_grant_conflict"
}

function CommitDecisionName(d: CommitDecision): string {
  match d
  case Commit => "commit"
  case Refused(r) => "refused:" + RefusalName(r)
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}

/** Emit one model row: the abstract input facts AND the verified Decide value. */
method EmitRow(
  id: string,
  confirmed: bool,
  present: bool,
  occurrence: bool,
  identity: bool,
  conflict: bool
) {
  var f := CommitFacts(confirmed, present, occurrence, identity, conflict);
  print "AA03C1_ROW|", id,
    "|confirmed=", BoolName(confirmed),
    "|bindingPresent=", BoolName(present),
    "|occurrenceCurrent=", BoolName(occurrence),
    "|identityUnchanged=", BoolName(identity),
    "|conflict=", BoolName(conflict),
    "|decision=", CommitDecisionName(Decide(f)),
    "\n";
}

method Main() {
  // ---- L5 / L1: a confirmed, still-current, unchanged subject COMMITS -------
  EmitRow("L5_VALID_COMMIT", true, true, true, true, false);
  // ---- L4: decline conservation (no other fact can rescue an unconfirmed ask) -
  EmitRow("L4_DECLINED_ALL_CURRENT", false, true, true, true, false);
  EmitRow("L4_DECLINED_WITH_CONFLICT", false, true, true, true, true);
  // ---- L2 / L5b: binding released while the confirmation was open ------------
  EmitRow("L2_BINDING_RELEASED", true, false, false, true, false);
  // ---- L2 / L3: binding OCCURRENCE replaced (same id string, new occurrence) -
  EmitRow("L3_BINDING_SUPERSEDED", true, true, false, true, false);
  // ---- L2 / L3: committed task identity changed while confirming ------------
  EmitRow("L3_TASK_IDENTITY_CHANGED", true, true, true, false, false);
  // ---- L2: a standing grant for a different view/task blocks the commit -----
  EmitRow("L2_CONFLICTING_GRANT", true, true, true, true, true);
  // ---- precedence: the EARLIEST failing condition names the refusal ---------
  EmitRow("PRECEDENCE_DECLINE_BEFORE_UNBOUND", false, false, false, false, true);
  EmitRow("PRECEDENCE_UNBOUND_BEFORE_SUPERSEDED", true, false, false, false, true);
  EmitRow("PRECEDENCE_SUPERSEDED_BEFORE_IDENTITY", true, true, false, false, true);
  EmitRow("PRECEDENCE_IDENTITY_BEFORE_CONFLICT", true, true, true, false, true);
  // ---- every single-condition failure of a confirmed current ask -------------
  EmitRow("L1_CONFIRMED_ONLY_UNBOUND", true, false, true, true, false);
  EmitRow("L1_CONFIRMED_ONLY_SUPERSEDED", true, true, false, true, false);
  EmitRow("L1_CONFIRMED_ONLY_IDENTITY", true, true, true, false, false);
  EmitRow("L1_CONFIRMED_ONLY_CONFLICT", true, true, true, true, true);
}
