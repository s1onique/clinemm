// ACT-CLINEMM-DHP-03-04-C1 — EXECUTABLE CORRESPONDENCE HARNESS (SUCCESSOR).
//
// This file PROVES NOTHING. It EXECUTES the verified C1 model over a FROZEN
// roster so each row is a PRODUCED value from the verified contract, compared
// by the correspondence test against the REAL production decision seam.
//
// Translation route (verification stays ENABLED):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0304c1.correspondence-harness.dfy \
//     -o <disposable-dir>/dhp0304c1oracle
//   bun <disposable-dir>/dhp0304c1oracle.js
//
// ROW = 12 EXACT SEMANTIC FIELDS:
//   tag | occ | admission | ownerSession | ownerTask | admissionIdentity |
//   admittedAtMs | reexecutionAllowed | receipt | settled | delivered | authority
//
// NORMALIZATION (explicit, exact, no identity disagreement normalized away):
//   * optional encoding: an ABSENT ownerTask / admissionIdentity is "none",
//     a PRESENT one is its exact value; `admittedAtMs` is the decimal rendering
//     of the persisted timestamp;
//   * `reexecutionAllowed` is "false" for an established admission fact and
//     "none" when no admission fact exists;
//   * `receipt` is OUTCOME:CONTAINMENT ("none" when absent);
//   * `authority` is the INCUMBENT live observation authority
//     (`coordinator.hasActiveNotify`), which the model's `authorityOutstanding`
//     represents.
include "dhp0304c1.admission-settlement.model.dfy"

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

function BoolName(b: bool): string { if b then "true" else "false" }

function ReceiptName(t: OptReceipt): string {
  match t
  case NoReceipt => "none"
  case SomeReceipt(r) => OutcomeName(r.rOutcome) + ":" + ContainmentName(r.rContainment)
}

function AdmOwnerSession(a: AdmissionFact): string {
  match a
  case NoAdmissionFact => "none"
  case PendingAdmission(i) => i.ownerSession
  case DurableAdmission(i) => i.ownerSession
}

function AdmOwnerTask(a: AdmissionFact): string {
  match a
  case NoAdmissionFact => "none"
  case PendingAdmission(i) => OptName(i.ownerTask)
  case DurableAdmission(i) => OptName(i.ownerTask)
}

function AdmIdentity(a: AdmissionFact): string {
  match a
  case NoAdmissionFact => "none"
  case PendingAdmission(i) => OptName(i.admissionIdentity)
  case DurableAdmission(i) => OptName(i.admissionIdentity)
}

function AdmAtMs(a: AdmissionFact): string {
  match a
  case NoAdmissionFact => "none"
  case PendingAdmission(i) => i.admittedAtMs
  case DurableAdmission(i) => i.admittedAtMs
}

function AdmReexec(a: AdmissionFact): string {
  match a
  case NoAdmissionFact => "none"
  case PendingAdmission(i) => BoolName(i.reexecutionAllowed)
  case DurableAdmission(i) => BoolName(i.reexecutionAllowed)
}

function RowOf(tag: string, o: string, x: OccState): string {
  tag + "|" + o + "|" + AdmissionName(x.admission) + "|" + AdmOwnerSession(x.admission)
    + "|" + AdmOwnerTask(x.admission) + "|" + AdmIdentity(x.admission) + "|" + AdmAtMs(x.admission)
    + "|" + AdmReexec(x.admission) + "|" + ReceiptName(x.terminal) + "|" + BoolName(x.settled)
    + "|" + BoolName(x.delivered) + "|" + BoolName(x.authorityOutstanding)
}

function Row(tag: string, o: string, s: State): string {
  if o !in s.occs then
    tag + "|" + o + "|NotAdmitted|none|none|none|none|none|none|false|false|false"
  else
    RowOf(tag, o, s.occs[o])
}

method EmitRow(tag: string, o: string, s: State) {
  print Row(tag, o, s), "\n";
}

method Main() {
  var s0 := State(map[]);

  // frozen identity fixtures (the incumbent admission tuple)
  var idA := Identity("occ-a", "s1", Present("t1"), Present("permit-1"), "1000", false);
  var idB := Identity("occ-b", "s1", Present("t1"), Present("permit-2"), "1000", false);
  var idC := Identity("occ-c", "s1", Absent, Absent, "1000", false);
  var idP := Identity("occ-p", "s1", Present("t1"), Present("permit-9"), "1000", false);
  var idForeign := Identity("occ-a", "s-foreign", Present("t-foreign"), Present("permit-x"), "1000", false);
  var idDeny := Identity("occ-deny", "s1", Present("t1"), Present("permit-d"), "1000", false);

  var r1 := Receipt("occ-a", OExited, CGone, 1);
  var rU := Receipt("occ-a", OContainmentFailed, CUnknown, 1);
  var rL := Receipt("occ-leg", OExited, CGone, 1);

  // ---- parent roster (preserved) ------------------------------------
  EmitRow("CANDIDATE_NOT_ADMITTED", "occ-cand", s0);
  EmitRow("LEGACY_NO_RECORD", "occ-legacy", s0);
  EmitRow("DENIED_NOT_ADMITTED", "occ-deny", Accept(s0, "occ-deny", idDeny, false));

  var accepted := Accept(s0, "occ-a", idA, true);
  EmitRow("ACCEPTED_PENDING", "occ-a", accepted);
  var persistFailed := Acknowledge(accepted, "occ-a", false);
  EmitRow("PERSIST_UNAVAILABLE", "occ-a", persistFailed);

  var durable := Acknowledge(accepted, "occ-a", true);
  EmitRow("ACCEPTED_DURABLE", "occ-a", durable);
  EmitRow("FOREIGN_ACCEPT_REFUSED", "occ-a", Accept(durable, "occ-a", idForeign, true));

  var two := Accept(durable, "occ-b", idB, true);
  EmitRow("DISTINCT_OCCURRENCE_A", "occ-a", two);
  EmitRow("DISTINCT_OCCURRENCE_B", "occ-b", two);

  EmitRow("ADMITTED_NOT_SETTLED", "occ-a", Settle(durable, "occ-a", true));

  var withReceipt := RecordTerminal(durable, "occ-a", r1);
  var settled := Settle(withReceipt, "occ-a", true);
  EmitRow("TERMINAL_SETTLED", "occ-a", settled);
  EmitRow("DUPLICATE_SETTLE_IDEMPOTENT", "occ-a", Settle(settled, "occ-a", true));

  var unknownRecorded := RecordTerminal(durable, "occ-a", rU);
  EmitRow("SETTLE_REFUSED_UNPROVEN_CONTAINMENT", "occ-a", Settle(unknownRecorded, "occ-a", true));

  EmitRow("UNRELATED_RECEIPT_REFUSED", "occ-a", RecordTerminal(durable, "occ-a", Receipt("occ-b", OExited, CGone, 1)));
  EmitRow("UNKNOWN_CONTAINMENT_PRESERVED", "occ-a", unknownRecorded);

  EmitRow("DELIVERY_UNAUTHORIZED_REFUSED", "occ-a", Deliver(settled, "occ-a", false));
  EmitRow("DELIVERY_BY_INCUMBENT_DECISION", "occ-a", Deliver(withReceipt, "occ-a", true));
  EmitRow("DELIVERY_AUTHORIZED_AFTER_SETTLE", "occ-a", Deliver(settled, "occ-a", true));

  var reconstructed := Reconstruct(settled);
  EmitRow("RECONSTRUCT_DURABLE_SETTLED", "occ-a", reconstructed);
  EmitRow("RECONSTRUCT_PENDING_NOT_PROMOTED", "occ-a", Reconstruct(persistFailed));
  EmitRow("RECONSTRUCT_REPEATED_IDEMPOTENT", "occ-a", Reconstruct(Reconstruct(settled)));
  EmitRow("RECONSTRUCT_NO_DELIVERY", "occ-a", Reconstruct(settled));

  // ---- C1 additions (R1-R8 classes) ---------------------------------
  // R1 — independent durable facts
  var loudOnly := RecordTerminal(s0, "occ-t", Receipt("occ-t", OExited, CGone, 1));
  EmitRow("R1_TERMINAL_ONLY_NO_ADMISSION", "occ-t", loudOnly);

  var pendP := Accept(s0, "occ-p", idP, true);
  var pendWithTerminal := Reconstruct(RecordTerminal(pendP, "occ-p", Receipt("occ-p", OExited, CGone, 1)));
  EmitRow("R1_PENDING_WITH_DURABLE_TERMINAL", "occ-p", pendWithTerminal);

  EmitRow("R1_BOTH_FACTS_INDEPENDENT", "occ-a", Reconstruct(withReceipt));

  // R2 — complete identity (optional fields absent vs present)
  EmitRow("R2_IDENTITY_COMPLETE", "occ-a", durable);
  var acceptedC := Accept(s0, "occ-c", idC, true);
  EmitRow("R2_IDENTITY_OPTIONAL_ABSENT", "occ-c", Acknowledge(acceptedC, "occ-c", true));
  EmitRow("R2_CONFLICTING_IDENTITY_CONSERVED", "occ-a", Accept(durable, "occ-a", idForeign, true));

  // R3 — independent readback of committed bytes (reconstruct from artifact)
  EmitRow("R3_RECONSTRUCT_FROM_COMMITTED", "occ-a", Reconstruct(settled));

  // R4 — acknowledgement scope
  EmitRow("R4_ACK_REJECTED_NOT_DURABLE", "occ-a", Acknowledge(accepted, "occ-a", false));

  // R5 — concurrent snapshot conservation
  EmitRow("R5_CONCURRENT_PAIR_A", "occ-a", two);
  EmitRow("R5_CONCURRENT_PAIR_B", "occ-b", two);

  // R6 — recording/reconstruction cause no delivery
  EmitRow("R6_RECORD_NO_DELIVERY", "occ-a", durable);

  // R7 — retention / removal (ADMISSION fact expiry, terminal facts retained)
  var onlyA := Acknowledge(Accept(s0, "occ-a", idA, true), "occ-a", true);
  EmitRow("R7_RETENTION_EVICTED", "occ-a", Evict(Reconstruct(onlyA), "occ-a"));
  var pairAB := Acknowledge(Accept(onlyA, "occ-b", idB, true), "occ-b", true);
  EmitRow("R7_RETENTION_UNRELATED_RETAINED", "occ-b", Evict(Reconstruct(pairAB), "occ-a"));
  // expiry of the admission fact leaves the terminal/settlement fact INTACT
  EmitRow("R7_RETENTION_PRESERVES_TERMINAL", "occ-a", Evict(reconstructed, "occ-a"));

  // legacy disposition: terminal + settled + delivered, no admission fact
  var legacy := Deliver(Settle(RecordTerminal(s0, "occ-leg", rL), "occ-leg", true), "occ-leg", true);
  EmitRow("LEGACY_DISPOSITION_RETAINED", "occ-leg", Reconstruct(legacy));
}
