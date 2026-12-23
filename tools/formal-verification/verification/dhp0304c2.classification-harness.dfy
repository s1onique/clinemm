// ACT-CLINEMM-DHP-03-04-C2 — EXECUTABLE CORRESPONDENCE HARNESS (SUCCESSOR).
//
// PROVES NOTHING. EXECUTES the verified C2 model over a FROZEN roster so each
// row is a PRODUCED value from the verified contract, compared by the
// correspondence test against the REAL production seam.
//
// Translation route (verification stays ENABLED):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0304c2.classification-harness.dfy \
//     -o <disposable-dir>/dhp0304c2oracle
//   bun <disposable-dir>/dhp0304c2oracle.js
//
// ROW = 7 EXACT SEMANTIC FIELDS:
//   tag | occ | class | inAdmProj | inDispProj | acked | committed
//
// class: ADMISSION | DISPOSITION | REJECTED | na
// inAdmProj / inDispProj: membership in the admission / disposition projection
//   of the artifact (true/false), or na for a pure persistence row.
// acked / committed: the acknowledgement flag and last committed-snapshot
//   membership for `occ` (true/false), or na for a classification row.
include "dhp0304c2.classification-persistence.model.dfy"

function ClassName(c: Classification): string {
  match c
  case CAdmission => "ADMISSION"
  case CRejected => "REJECTED"
  case CDisposition => "DISPOSITION"
}

function BoolName(b: bool): string { if b then "true" else "false" }

function ClassRow(tag: string, r: RawEntry, artifact: seq<RawEntry>): string {
  tag + "|" + r.jobId + "|" + ClassName(Classify(r))
    + "|" + BoolName(r in FilterAdmission(artifact))
    + "|" + BoolName(r in FilterDisposition(artifact))
    + "|na|na"
}

function PersistRow(tag: string, occ: string, s: PState): string {
  tag + "|" + occ + "|na|na|na"
    + "|" + BoolName(occ in s.acknowledged)
    + "|" + BoolName(occ in s.committed)
}

method Emit(s: string) {
  print s, "\n";
}

method Main() {
  var a := RawAdmission();
  var d := RawDisposition();
  var m := RawMalformedAdmission();

  var mixed := [a, m, d];
  var admOnly := [a, m];
  var dispOnly := [d, m];

  // ---- classification roster (F1/F2) --------------------------------
  Emit(ClassRow("C2_VALID_ADMISSION", a, admOnly));
  Emit(ClassRow("C2_VALID_LEGACY_DISPOSITION", d, dispOnly));
  Emit(ClassRow("C2_REJECTED_ENTRY", m, mixed));
  Emit(ClassRow("C2_MIXED_VALID_ADMISSION", a, mixed));
  Emit(ClassRow("C2_MIXED_VALID_DISPOSITION", d, mixed));
  Emit(ClassRow("C2_MIXED_REJECTED", m, mixed));

  // ---- acknowledgement + persistence roster (F3/F4) -----------------
  var s0 := PState({}, {}, {"a", "b"});

  // serialized commit of A succeeds -> A acknowledged AND committed
  Emit(PersistRow("C2_ACK_SERIALIZED_COMMIT", "a", SerializedCommit(s0, "a", true)));

  // failed commit of A -> A NOT acknowledged, NOT committed
  Emit(PersistRow("C2_ACK_FAILED_COMMIT", "a", SerializedCommit(s0, "a", false)));

  // NEGATIVE CONTROL (wrong acknowledgement identity): a successful commit of
  // B does NOT certify A even though "a commit succeeded" is true.
  Emit(PersistRow("C2_UNRELATED_ACK_DOES_NOT_CERTIFY_A", "a", SerializedCommit(s0, "b", true)));

  // serialized commit of A then B -> A conserved in committed snapshot
  var afterA := SerializedCommit(s0, "a", true);
  Emit(PersistRow("C2_SERIALIZED_CONSERVES_A", "a", SerializedCommit(afterA, "b", true)));
  Emit(PersistRow("C2_SERIALIZED_CONSERVES_B", "b", SerializedCommit(afterA, "b", true)));

  // THE HONEST OVERLAPPING GAP: A acknowledged, absent from committed snapshot
  Emit(PersistRow("C2_OVERLAP_GAP_A", "a", OverlapStep(s0, "a", "b")));
  Emit(PersistRow("C2_OVERLAP_GAP_B", "b", OverlapStep(s0, "a", "b")));
}
