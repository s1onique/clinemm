// ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
//
// EXECUTABLE correspondence harness for the successor/delta model
// (`sdt06c2.storage-identity.dfy`).
//
// Every emitted row is COMPUTED by the verified model functions from the
// frozen semantic inputs of the case; the harness hardcodes NO expected result.
// Run with:  dafny run --target:py sdt06c2.correspondence-harness.dfy
//
// Row format (frozen):
//   <FAMILY>|<case-id>|status=<s>|reason=<r>|rows=<n>|head=<yes|no>|complete=<yes|no>|dispatch=<yes|no>
//
// The independent production observation for the same case id is produced by
// `apps/vscode/src/sdk/sdt06c2.correspondence.test.ts` from the REAL receiving
// kernel / registered tool, and compared field-by-field.
include "sdt06c2.storage-identity.dfy"

function YesNo(b: bool): string {
  if b then "yes" else "no"
}

method EmitReceiving(fam: string, id: string, r: Receiving, headCaptured: bool) {
  var status := ReceivingStatus(r);
  var reason := ReceivingReason(r);
  var rows := AdmittedRows(r);
  var head := YesNo(HeadReported(r, headCaptured));
  var complete := YesNo(ScopeComplete(r));
  var dispatch := YesNo(DispatchHappened(r));
  print fam, "|", id, "|status=", status, "|reason=", reason, "|rows=", rows,
        "|head=", head, "|complete=", complete, "|dispatch=", dispatch, "\n";
}

method EmitPublished(fam: string, id: string, r: Receiving, a: PubAuth) {
  var p := PublishC2(r, a);
  var complete := YesNo(PublishedComplete(r, a));
  var dispatch := YesNo(PublishedDispatch(r, a));
  print fam, "|", id, "|status=", p.status, "|reason=", p.reason, "|rows=", p.rows,
        "|head=", YesNo(p.headExposed), "|complete=", complete,
        "|dispatch=", dispatch, "\n";
}

method EmitEnvelope(id: string, b: nat, cap: nat, minEnv: nat, baseRows: nat) {
  var e := EnvelopeResult(b, cap, minEnv, baseRows);
  print "SDT06C2_F6|", id, "|status=", e.status, "|reason=", e.reason, "|rows=", e.rows,
        "|head=", YesNo(e.head), "|complete=", YesNo(e.complete),
        "|dispatch=", YesNo(e.dispatch), "\n";
}

method Main() {
  // ---- SDT06C2_F1 — closed receiving request / command -------------------
  EmitReceiving("SDT06C2_F1", "f1-valid-commit",
    Receiving(true, true, 3, 1, true, true, false, false), true);
  EmitReceiving("SDT06C2_F1", "f1-abbreviated-oid",
    Receiving(false, true, 0, 0, true, false, false, false), false);
  EmitReceiving("SDT06C2_F1", "f1-nonliteral-directory",
    Receiving(false, true, 0, 0, true, false, false, false), false);
  // F2-A delta: nested object storage outside the authorized root.
  EmitReceiving("SDT06C2_F1", "f1-unadmitted-nested-pack-store",
    Receiving(true, false, 3, 1, true, true, false, false), false);
  EmitReceiving("SDT06C2_F1", "f1-unadmitted-external-metadata",
    Receiving(true, false, 3, 1, true, true, false, false), false);
  EmitReceiving("SDT06C2_F1", "f1-unadmitted-commondir-redirect",
    Receiving(true, false, 3, 1, true, true, false, false), false);

  // ---- SDT06C2_F2 — immutable pin and truth ------------------------------
  EmitReceiving("SDT06C2_F2", "f2-linear-history",
    Receiving(true, true, 4, 3, true, true, false, false), true);
  EmitReceiving("SDT06C2_F2", "f2-ancestry-true",
    Receiving(true, true, 4, 0, true, true, false, false), true);
  EmitReceiving("SDT06C2_F2", "f2-shallow-history-incomplete-graph",
    Receiving(true, true, 4, 1, true, false, false, false), true);
  EmitReceiving("SDT06C2_F2", "f2-positive-membership-changes",
    Receiving(true, true, 7, 1, true, true, false, false), true);

  // ---- SDT06C2_F3 — resource / stop conservation -------------------------
  EmitReceiving("SDT06C2_F3", "f3-cancel-before-dispatch",
    Receiving(true, true, 0, 0, true, false, true, false), false);
  EmitReceiving("SDT06C2_F3", "f3-cancel-after-first-dispatch",
    Receiving(true, true, 1, 0, true, false, true, false), false);
  EmitReceiving("SDT06C2_F3", "f3-history-limit-cut",
    Receiving(true, true, 4, 1, true, false, false, false), true);

  // ---- SDT06C2_F4 — raw transport / framing / completeness ---------------
  EmitReceiving("SDT06C2_F4", "f4-invalid-utf8-pathname",
    Receiving(true, true, 2, 0, false, true, false, false), true);
  EmitReceiving("SDT06C2_F4", "f4-missing-terminal-nul",
    Receiving(true, true, 2, 0, false, true, false, false), true);
  EmitReceiving("SDT06C2_F4", "f4-valid-utf8-changes-complete",
    Receiving(true, true, 7, 3, true, true, false, false), true);

  // ---- SDT06C2_F5 — same authority and identity through publication ------
  EmitReceiving("SDT06C2_F5", "f5-same-identity-positive",
    Receiving(true, true, 3, 1, true, true, false, false), true);
  EmitReceiving("SDT06C2_F5", "f5-equal-path-substituted-storage",
    Receiving(true, true, 1, 0, true, false, false, true), true);
  EmitReceiving("SDT06C2_F5", "f5-loss-latched-despite-recovery",
    Receiving(true, true, 1, 0, true, false, false, true), true);
  EmitPublished("SDT06C2_F5", "f5-publication-binding-revoked",
    Receiving(true, true, 3, 1, true, true, false, false), PubAuth(false, true, true));
  EmitPublished("SDT06C2_F5", "f5-publication-storage-swap",
    Receiving(true, true, 3, 1, true, true, false, false), PubAuth(true, true, false));

  // ---- SDT06C2_F6 — final UTF-8 envelope --------------------------------
  EmitEnvelope("f6-exact-fit", 4096, 4096, 512, 1);
  EmitEnvelope("f6-one-over-trim", 4097, 4096, 512, 1);
  EmitEnvelope("f6-infeasible-cap", 4096, 256, 512, 2);
}
