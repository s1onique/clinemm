// ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Decide` over a frozen abstract roster, so each row's model outcome is a
// PRODUCED value from the verified contract — not a value restated in
// TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa03.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa03witness
//   bun <clean-disposable-dir>/aa03witness.js
//
// `Main` asserts NOTHING. The correspondence runner compares the emitted rows
// against the production pure seam (`decideTaskEvidenceViewAccess`) on the same
// abstract facts, and includes a deliberate-disagreement comparator control.
include "aa03.task-evidence-view.dfy"

function GrantName(g: GrantState): string {
  match g
  case Absent => "absent"
  case Active => "active"
  case Revoked => "revoked"
  case Expired => "expired"
  case TaskMismatch => "task_mismatch"
}

function ViewName(v: View): string {
  match v
  case LedgerState => "ledger_state"
  case ObligationSummaries => "obligation_summaries"
  case QualificationStatus => "qualification_status"
}

function SelName(s: ViewSel): string {
  match s
  case NoView => "none"
  case SomeView(v) => ViewName(v)
}

function RefusalName(r: Refusal): string {
  match r
  case CapabilityDisabled => "capability_disabled"
  case TaskIdentityInvalid => "task_identity_invalid"
  case GrantAbsent => "grant_absent"
  case GrantRevoked => "grant_revoked"
  case GrantExpired => "grant_expired"
  case GrantTaskMismatch => "grant_task_mismatch"
  case ViewNotAdmitted => "view_not_admitted"
  case ViewNotGranted => "view_not_granted"
}

function DecisionName(d: AccessDecision): string {
  match d
  case Admitted => "admitted"
  case Refused(r) => "refused:" + RefusalName(r)
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}

/** Emit one model row: the abstract input facts AND the verified Decide value. */
method EmitRow(
  id: string,
  capability: bool,
  identity: bool,
  grant: GrantState,
  granted: ViewSel,
  requested: ViewSel
) {
  var f := AuthorityFacts(capability, identity, grant, granted, requested);
  print "AA03_ROW|", id,
    "|capability=", BoolName(capability),
    "|identity=", BoolName(identity),
    "|grant=", GrantName(grant),
    "|grantedView=", SelName(granted),
    "|requestedView=", SelName(requested),
    "|decision=", DecisionName(Decide(f)),
    "\n";
}

/** Build n inert obligations (all state "pending") for the projection bound row. */
method MakeItems(n: nat) returns (items: seq<Obligation>)
  ensures |items| == n
{
  items := [];
  var i := 0;
  while i < n
    invariant |items| == i
    invariant i <= n
    decreases n - i
  {
    items := items + [Obligation("a", "", false, "pending", "s", "t", "n", "c", "v", 0, 0)];
    i := i + 1;
  }
}

/** Emit one projection-bound row from the VERIFIED Project function. */
method EmitProjRow(id: string, n: nat) {
  var items := MakeItems(n);
  var p := Project(items);
  var firstState := if |p| == 0 then "none" else p[0].state;
  print "AA03_PROJ|", id,
    "|itemCount=", n,
    "|emitted=", |p|,
    "|truncated=", BoolName(n > MaxItems),
    "|firstState=", firstState,
    "\n";
}

method Main() {
  // ---- F1: authorization necessity (each prerequisite missing -> refused) ----
  EmitRow("F1_CAPABILITY_DISABLED", false, true, Active, SomeView(LedgerState), SomeView(LedgerState));
  EmitRow("F1_IDENTITY_INVALID", true, false, Active, SomeView(LedgerState), SomeView(LedgerState));
  EmitRow("F1_GRANT_ABSENT", true, true, Absent, NoView, SomeView(LedgerState));
  EmitRow("F1_ADMITTED_LEDGER", true, true, Active, SomeView(LedgerState), SomeView(LedgerState));
  // ---- F2: scope conservation (one view never authorizes another) ----
  EmitRow("F2_CROSS_VIEW_OBLIGATION", true, true, Active, SomeView(LedgerState), SomeView(ObligationSummaries));
  EmitRow("F2_CROSS_VIEW_QUALIFICATION", true, true, Active, SomeView(LedgerState), SomeView(QualificationStatus));
  EmitRow("F2_ADMITTED_OBLIGATION", true, true, Active, SomeView(ObligationSummaries), SomeView(ObligationSummaries));
  EmitRow("F2_ADMITTED_QUALIFICATION", true, true, Active, SomeView(QualificationStatus), SomeView(QualificationStatus));
  // ---- F3: lifecycle conservation (non-Active grant can never admit) ----
  EmitRow("F3_REVOKED", true, true, Revoked, SomeView(LedgerState), SomeView(LedgerState));
  EmitRow("F3_EXPIRED", true, true, Expired, SomeView(LedgerState), SomeView(LedgerState));
  EmitRow("F3_TASK_MISMATCH", true, true, TaskMismatch, SomeView(LedgerState), SomeView(LedgerState));
  // ---- view admission / grant-scope precedence ----
  EmitRow("F1_NO_REQUESTED_VIEW", true, true, Active, SomeView(LedgerState), NoView);
  EmitRow("F1_NO_GRANTED_VIEW", true, true, Active, NoView, SomeView(LedgerState));
  EmitRow("F1_PRECEDENCE_CAP_BEFORE_GRANT", false, true, Revoked, NoView, NoView);
  EmitRow("F1_PRECEDENCE_IDENTITY_BEFORE_GRANT", true, false, Expired, SomeView(LedgerState), SomeView(LedgerState));
  // ---- F5 / F6: projection cardinality bound + state-token fidelity ----
  EmitProjRow("P0", 0);
  EmitProjRow("P1", 1);
  EmitProjRow("P5", 5);
  EmitProjRow("P24", 24);
  EmitProjRow("P30", 30);
}
