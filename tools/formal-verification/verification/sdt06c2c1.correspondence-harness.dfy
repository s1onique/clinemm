// ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01
//
// CORRECTED executable correspondence harness (R2). Every emitted row is
// COMPUTED by the verified model functions from the frozen semantic inputs of
// the case; the harness hardcodes NO expected result.
//
// Run with:  dafny run --target:py sdt06c2c1.correspondence-harness.dfy
//
// Successor row format (separates ACTUAL dispatch from the REPORTED counter):
//   <FAMILY>|<case-id>|status=<s>|reason=<r>|rows=<n>|head=<yes|no>|complete=<yes|no>|actual=<n>|reported=<n>
//
// C2 superseded schema mapping: the C2 `dispatch=yes` field was `reported>0`.
// The successor keeps that meaning in `reported=` and ADDS `actual=`, the
// number of runner invocations ACTUALLY performed, which is NOT suppressed by
// an authority loss.
include "sdt06c2c1.dispatch-and-storage.dfy"

function YesNo(b: bool): string {
  if b then "yes" else "no"
}

method EmitReceiving2(fam: string, id: string, r: Receiving, headCaptured: bool) {
  print fam, "|", id,
        "|status=", ReceivingStatus(r),
        "|reason=", ReceivingReason(r),
        "|rows=", AdmittedRows(r),
        "|head=", YesNo(HeadReported(r, headCaptured)),
        "|complete=", YesNo(ScopeComplete(r)),
        "|actual=", ActualDispatched(r),
        "|reported=", ReportedCounter(r), "\n";
}

method EmitPublished2(fam: string, id: string, r: Receiving, a: PubAuth) {
  var p := PublishC2(r, a);
  print fam, "|", id,
        "|status=", p.status,
        "|reason=", p.reason,
        "|rows=", p.rows,
        "|head=", YesNo(p.headExposed),
        "|complete=", YesNo(PublishedComplete(r, a)),
        "|actual=", PublishedActual(r, a),
        "|reported=", PublishedCounter(r, a), "\n";
}

method EmitEnvelope2(id: string, b: nat, cap: nat, minEnv: nat, baseRows: nat, kernelActual: nat) {
  var e := EnvelopeResult2(b, cap, minEnv, baseRows, kernelActual);
  print "SDT06C2C1_F6|", id,
        "|status=", e.status,
        "|reason=", e.reason,
        "|rows=", e.rows,
        "|head=", YesNo(e.head),
        "|complete=", YesNo(e.complete),
        "|actual=", e.actual,
        "|reported=", e.reported, "\n";
}

// A storage-bound receiving row: admission of the bounded, complete storage
// observation decides whether the receiving path is admitted at all.
method EmitStorage(
  id: string,
  o: StorageObservation,
  operandAdmitted: bool,
  requestedInvocations: nat,
  requestedRows: nat,
  streamAdmitted: bool,
  scopeExhausted: bool,
  cancelled: bool,
  lost: bool,
  headCaptured: bool
) {
  var r := StorageBoundReceiving(o, operandAdmitted, requestedInvocations, requestedRows,
    streamAdmitted, scopeExhausted, cancelled, lost);
  EmitReceiving2("SDT06C2C1_F7", id, r, headCaptured);
}

method Main() {
  // ---- SDT06C2C1_F1 — closed receiving request / command -----------------
  EmitReceiving2("SDT06C2C1_F1", "f1-valid-commit",
    Receiving(true, true, 3, 1, true, true, false, false), true);
  EmitReceiving2("SDT06C2C1_F1", "f1-abbreviated-oid",
    Receiving(false, true, 0, 0, true, false, false, false), false);
  EmitReceiving2("SDT06C2C1_F1", "f1-nonliteral-directory",
    Receiving(false, true, 0, 0, true, false, false, false), false);
  EmitReceiving2("SDT06C2C1_F1", "f1-unadmitted-nested-pack-store",
    Receiving(true, false, 3, 1, true, true, false, false), false);
  EmitReceiving2("SDT06C2C1_F1", "f1-unadmitted-external-metadata",
    Receiving(true, false, 3, 1, true, true, false, false), false);
  EmitReceiving2("SDT06C2C1_F1", "f1-unadmitted-commondir-redirect",
    Receiving(true, false, 3, 1, true, true, false, false), false);

  // ---- SDT06C2C1_F2 — immutable pin and truth ---------------------------
  EmitReceiving2("SDT06C2C1_F2", "f2-linear-history",
    Receiving(true, true, 4, 3, true, true, false, false), true);
  EmitReceiving2("SDT06C2C1_F2", "f2-ancestry-true",
    Receiving(true, true, 7, 0, true, true, false, false), true);
  EmitReceiving2("SDT06C2C1_F2", "f2-shallow-history-incomplete-graph",
    Receiving(true, true, 4, 1, true, false, false, false), true);
  EmitReceiving2("SDT06C2C1_F2", "f2-positive-membership-changes",
    Receiving(true, true, 7, 1, true, true, false, false), true);

  // ---- SDT06C2C1_F3 — resource / stop conservation ----------------------
  EmitReceiving2("SDT06C2C1_F3", "f3-cancel-before-dispatch",
    Receiving(true, true, 0, 0, true, false, true, false), false);
  EmitReceiving2("SDT06C2C1_F3", "f3-cancel-after-first-dispatch",
    Receiving(true, true, 1, 0, true, false, true, false), false);
  EmitReceiving2("SDT06C2C1_F3", "f3-history-limit-cut",
    Receiving(true, true, 4, 1, true, false, false, false), true);

  // ---- SDT06C2C1_F4 — raw transport / framing / completeness ------------
  EmitReceiving2("SDT06C2C1_F4", "f4-invalid-utf8-pathname",
    Receiving(true, true, 7, 0, false, true, false, false), true);
  EmitReceiving2("SDT06C2C1_F4", "f4-missing-terminal-nul",
    Receiving(true, true, 7, 0, false, true, false, false), true);
  EmitReceiving2("SDT06C2C1_F4", "f4-valid-utf8-changes-complete",
    Receiving(true, true, 7, 3, true, true, false, false), true);

  // ---- SDT06C2C1_F5 — authority and identity through publication --------
  EmitReceiving2("SDT06C2C1_F5", "f5-same-identity-positive",
    Receiving(true, true, 3, 1, true, true, false, false), true);
  EmitReceiving2("SDT06C2C1_F5", "f5-equal-path-substituted-storage",
    Receiving(true, true, 1, 0, true, false, false, true), true);
  EmitReceiving2("SDT06C2C1_F5", "f5-loss-latched-despite-recovery",
    Receiving(true, true, 1, 0, true, false, false, true), true);
  EmitPublished2("SDT06C2C1_F5", "f5-publication-binding-revoked",
    Receiving(true, true, 3, 1, true, true, false, false), PubAuth(false, true, true));
  EmitPublished2("SDT06C2C1_F5", "f5-publication-storage-swap",
    Receiving(true, true, 3, 1, true, true, false, false), PubAuth(true, true, false));

  // ---- SDT06C2C1_F6 — final UTF-8 envelope ------------------------------
  EmitEnvelope2("f6-exact-fit", 4096, 4096, 512, 1, 4);
  EmitEnvelope2("f6-one-over-trim", 4097, 4096, 512, 1, 4);
  EmitEnvelope2("f6-infeasible-cap", 4096, 256, 512, 2, 4);

  // ---- SDT06C2C1_F7 — R1/R4 bounded, complete storage admission ---------
  // Complete observation of every required component, within the cap/budget.
  EmitStorage("f7-loose-object-components-complete",
    StorageObservation(9, 9, 1024, 3, 9, 20000, true),
    true, 3, 1, true, true, false, false, true);
  // A required loose-object component was a symlink: unsupported kind.
  EmitStorage("f7-loose-object-symlink-refused",
    StorageObservation(9, 8, 1024, 3, 9, 20000, false),
    true, 3, 1, true, true, false, false, true);
  // EXACT FIT: the largest directory holds exactly the 1,024-entry cap.
  EmitStorage("f7-bounded-exact-fit",
    StorageObservation(9, 9, 1024, 1024, 1030, 20000, true),
    true, 3, 1, true, true, false, false, true);
  // ONE OVER: 1,025 entries examined in one directory — bounded refusal.
  EmitStorage("f7-bounded-one-over",
    StorageObservation(9, 9, 1024, 1025, 1031, 20000, true),
    true, 3, 1, true, true, false, false, true);
}
