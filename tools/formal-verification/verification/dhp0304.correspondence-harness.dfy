// ACT-CLINEMM-DHP-03-04 — EXECUTABLE CORRESPONDENCE HARNESS.
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model over a
// frozen roster of cases so each row is a PRODUCED value from the verified
// contract, compared by the correspondence test against the REAL production
// decision seam (`DurableJobLifecycleStore` + `BackgroundNotifyCoordinator`).
//
// Translation route (verification stays ENABLED):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0304.correspondence-harness.dfy \
//     -o <disposable-dir>/dhp0304oracle
//   bun <disposable-dir>/dhp0304oracle.js
include "dhp0304.admission-settlement.model.dfy"

function AdmissionName(a: Admission): string {
  match a
  case NotAdmitted => "NotAdmitted"
  case AdmittedPending => "AdmittedPending"
  case AdmittedDurable => "AdmittedDurable"
  case Denied => "Denied"
}

function OutcomeName(o: Outcome): string {
  match o
  case ORunning => "RUNNING"
  case OExited => "EXITED"
  case ODeadlineExceeded => "DEADLINE_EXCEEDED"
  case OCancelled => "CANCELLED"
  case OSpawnFailed => "SPAWN_FAILED"
  case OContainmentFailed => "CONTAINMENT_FAILED"
}

function ContainmentName(c: Containment): string {
  match c
  case CGone => "GONE"
  case CAlive => "ALIVE"
  case CEperm => "EPERM"
  case CUnknown => "UNKNOWN"
  case CPgidUnset => "PGID_UNSET"
}

function ReceiptName(r: OptReceipt): string {
  match r
  case NoReceipt => "none"
  case SomeReceipt(x) => OutcomeName(x.outcome) + ":" + ContainmentName(x.containment)
}

function BoolName(b: bool): string { if b then "true" else "false" }

function RowOf(tag: string, o: string, x: OccState): string {
  tag + "|" + o + "|" + AdmissionName(x.admission) + "|" + x.ownerSession + "|" + x.ownerTask
    + "|" + ReceiptName(x.receipt) + "|" + BoolName(x.settled) + "|" + BoolName(x.delivered)
    + "|" + BoolName(x.authorityOutstanding)
}

function Row(tag: string, o: string, s: State): string {
  if o !in s.occs then
    tag + "|" + o + "|NotAdmitted|none|none|none|false|false|false"
  else
    RowOf(tag, o, s.occs[o])
}

method EmitRow(tag: string, o: string, s: State) {
  print Row(tag, o, s), "\n";
}

method Main() {
  var empty: map<string, OccState> := map[];
  var s0 := State(empty);

  // ---- candidate only: observed, NOT admitted ----
  EmitRow("CANDIDATE_NOT_ADMITTED", "occ-cand", s0);

  // ---- no record / legacy artifact: unestablished ----
  EmitRow("LEGACY_NO_RECORD", "occ-legacy", s0);

  // ---- actual DENY: the incumbent refused the acceptance ----
  var denied := Accept(s0, "occ-deny", "s1", "t1", false);
  EmitRow("DENIED_NOT_ADMITTED", "occ-deny", denied);

  // ---- accepted, commit NOT acknowledged (pending / unavailable persistence) ----
  var accepted := Accept(s0, "occ-a", "s1", "t1", true);
  EmitRow("ACCEPTED_PENDING", "occ-a", accepted);
  var persistFailed := PersistAdmission(accepted, "occ-a", false);
  EmitRow("PERSIST_UNAVAILABLE", "occ-a", persistFailed);

  // ---- accepted AND acknowledged: durable admission ----
  var durable := PersistAdmission(accepted, "occ-a", true);
  EmitRow("ACCEPTED_DURABLE", "occ-a", durable);

  // ---- a FOREIGN acceptance attempt cannot steal the occurrence ----
  var foreign := Accept(durable, "occ-a", "s-foreign", "t-foreign", true);
  EmitRow("FOREIGN_ACCEPT_REFUSED", "occ-a", foreign);

  // ---- a DISTINCT occurrence stays distinct ----
  var two := Accept(durable, "occ-b", "s1", "t1", true);
  EmitRow("DISTINCT_OCCURRENCE_A", "occ-a", two);
  EmitRow("DISTINCT_OCCURRENCE_B", "occ-b", two);

  // ---- admitted but NOT settled: settlement needs a receipt AND authority ----
  var settleNoReceipt := Settle(durable, "occ-a", true);
  EmitRow("ADMITTED_NOT_SETTLED", "occ-a", settleNoReceipt);

  // ---- the authorized terminal receipt + settlement, delivery still separate ----
  var r1 := Receipt("occ-a", "rcpt-1", OExited, CGone);
  var withReceipt := RecordReceipt(durable, "occ-a", r1);
  var settled := Settle(withReceipt, "occ-a", true);
  EmitRow("TERMINAL_SETTLED", "occ-a", settled);

  // ---- duplicate settlement is idempotent ----
  var settledTwice := Settle(settled, "occ-a", true);
  EmitRow("DUPLICATE_SETTLE_IDEMPOTENT", "occ-a", settledTwice);

  // ---- settlement REFUSED when the containment verdict is unproven ----
  var rUnknownEarly := Receipt("occ-a", "rcpt-u", OContainmentFailed, CUnknown);
  var unknownRecorded := RecordReceipt(durable, "occ-a", rUnknownEarly);
  var refusedSettle := Settle(unknownRecorded, "occ-a", true);
  EmitRow("SETTLE_REFUSED_UNPROVEN_CONTAINMENT", "occ-a", refusedSettle);

  // ---- an UNRELATED receipt cannot settle this occurrence ----
  var rUnrelated := Receipt("occ-b", "rcpt-x", OExited, CGone);
  var unrelated := RecordReceipt(durable, "occ-a", rUnrelated);
  EmitRow("UNRELATED_RECEIPT_REFUSED", "occ-a", unrelated);

  // ---- an UNKNOWN containment / interrupted outcome is preserved as-is ----
  var rUnknown := Receipt("occ-a", "rcpt-2", OContainmentFailed, CUnknown);
  var unknownState := RecordReceipt(durable, "occ-a", rUnknown);
  EmitRow("UNKNOWN_CONTAINMENT_PRESERVED", "occ-a", unknownState);

  // ---- recording never delivers; unauthorized delivery is refused ----
  var deliverUnauthorized := Deliver(settled, "occ-a", false);
  EmitRow("DELIVERY_UNAUTHORIZED_REFUSED", "occ-a", deliverUnauthorized);

  // ---- an unsettled, undelivered fact CAN be delivered only by the
  //      explicit incumbent delivery decision: the model adds no rule of
  //      its own beyond that input ----
  var deliverUnsettled := Deliver(withReceipt, "occ-a", true);
  EmitRow("DELIVERY_BY_INCUMBENT_DECISION", "occ-a", deliverUnsettled);

  // ---- authorized delivery AFTER settlement ----
  var delivered := Deliver(settled, "occ-a", true);
  EmitRow("DELIVERY_AUTHORIZED_AFTER_SETTLE", "occ-a", delivered);

  // ---- reconstruction: durable admission + receipt/settlement conserved,
  //      NO live authority re-instated, no new delivery ----
  var reconstructed := Reconstruct(settled);
  EmitRow("RECONSTRUCT_DURABLE_SETTLED", "occ-a", reconstructed);

  // ---- reconstruction of an UNACKNOWLEDGED admission: NOT promoted ----
  var reconstructedPending := Reconstruct(persistFailed);
  EmitRow("RECONSTRUCT_PENDING_NOT_PROMOTED", "occ-a", reconstructedPending);

  // ---- repeated reconstruction is idempotent ----
  var reconstructedTwice := Reconstruct(Reconstruct(settled));
  EmitRow("RECONSTRUCT_REPEATED_IDEMPOTENT", "occ-a", reconstructedTwice);

  // ---- reconstruction never delivers an undelivered settled fact ----
  var reconstructedUndelivered := Reconstruct(settled);
  EmitRow("RECONSTRUCT_NO_DELIVERY", "occ-a", reconstructedUndelivered);
}

