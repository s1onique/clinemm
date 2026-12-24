// ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01
//
// Executable correspondence harness for the C1 successor model.
//
// It instantiates the VERIFIED row projection `ModelRow` over the 16 frozen
// vectors and prints one `SDT05C1_ROW` line per vector. The production
// correspondence test runs the SAME 16 vectors through the REAL registered
// `search_workspace_text` operation and compares the full row field-by-field.
//
// Row schema:
//   SDT05C1_ROW|<id>|status=<s>|truncatedBy=<c>|disclosed=<n>|readBytes=<n>|
//     requested=<n>|column=<n>|previewUnits=<n>
//
// Run: dafny run --target:py tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy
include "sdt05c1.authority-read-budget-exact-content.dfy"

// --- authority constructors (same bound identity; only liveness differs) ----
function Bind0(): Binding { Binding(1, 1, 1, 1, 1) }
function AuthOk(): Authority { Authority(Bind0(), Bind0(), true, true, true) }
function AuthDenied(): Authority { Authority(Bind0(), Bind0(), false, true, true) }

function IsTrue(b: bool): bool { b }

method Emit(id: string, s: Scenario) {
  var r := ModelRow(s);
  print "SDT05C1_ROW|", id,
    "|status=", r.status,
    "|truncatedBy=", r.cause,
    "|disclosed=", r.disclosed,
    "|readBytes=", r.readBytes,
    "|requested=", r.requested,
    "|column=", r.column,
    "|previewUnits=", r.previewUnits, "\n";
}

// `target` as UTF-16 code units; the individual vectors add markers/newlines.
const TGT: seq<int> := [116, 97, 114, 103, 101, 116]

method Main() {
  // 1 — F1 valid control: a live bound authority publishes the single row.
  Emit("f1-valid-control", Scenario(
    [116, 97, 114, 103, 101, 116, 10], TGT, 7, 1048576, 33554432, 0,
    AuthOk(), AuthOk(), false, 0, false, true));

  // 2 — F1 revocation during the awaited read: no row is disclosed.
  Emit("f1-revoked-during-read", Scenario(
    [116, 97, 114, 103, 101, 116, 10], TGT, 7, 1048576, 33554432, 0,
    AuthOk(), AuthDenied(), false, 0, false, true));

  // 3 — F1 queued directory denied: the earlier file read is suppressed.
  Emit("f1-queued-dir-denied", Scenario(
    [110, 111, 116, 104, 105, 110, 103, 32, 104, 101, 114, 101, 10], TGT,
    13, 1048576, 33554432, 0, AuthOk(), AuthDenied(), false, 0, false, true));

  // 4 — F1 earlier accepted row withheld when a later read loses authority.
  Emit("f1-earlier-row-withheld", Scenario(
    [116, 97, 114, 103, 101, 116, 32, 105, 110, 32, 98, 10], TGT,
    12, 1048576, 33554432, 12, AuthOk(), AuthDenied(), false, 0, false, true));

  // 5 — F2 aggregate remaining < per-file cap binds the native request.
  Emit("f2-aggregate-binds", Scenario(
    [116, 97, 114, 103, 101, 116, 10], TGT, 7, 1048576, 1, 0,
    AuthOk(), AuthOk(), false, 0, false, true));

  // 6 — F2 a cap exactly sufficient for the whole file completes.
  Emit("f2-exact-fit", Scenario(
    [116, 97, 114, 103, 101, 116, 10], TGT, 7, 1048576, 7, 0,
    AuthOk(), AuthOk(), false, 0, false, true));

  // 7 — F2 zero remaining allowance never reads a nonempty file.
  // A prior 5-byte non-matching file consumed the whole aggregate cap, so this
  // read is admitted with an EXACT-ZERO allowance.
  Emit("f2-zero-remaining", Scenario(
    [120], TGT, 1, 1048576, 5, 5, AuthOk(), AuthOk(), false, 0, false, true));

  // 8 — F2 a partial physical read from a failed chunk is charged.
  Emit("f2-partial-error-charge", Scenario(
    [], TGT, 0, 1048576, 33554432, 0, AuthOk(), AuthOk(), true, 3, false, true));

  // 9 — F2 the per-file cap binds when it is the smaller ceiling.
  Emit("f2-per-file-binds", Scenario(
    [116, 97, 114, 103, 101, 116, 10], TGT, 1048577, 1048576, 33554432, 0,
    AuthOk(), AuthOk(), false, 0, false, true));

  // 10 — F5 double BOM: exactly ONE marker removed, second stays content.
  Emit("f3-double-bom", Scenario(
    [0xFEFF, 0xFEFF, 116, 97, 114, 103, 101, 116, 10], TGT,
    13, 1048576, 33554432, 0, AuthOk(), AuthOk(), false, 0, false, true));

  // 11 — F5 single BOM: the encoding marker is stripped (column 1).
  Emit("f3-single-bom", Scenario(
    [0xFEFF, 116, 97, 114, 103, 101, 116, 10], TGT,
    10, 1048576, 33554432, 0, AuthOk(), AuthOk(), false, 0, false, true));

  // 12 — F5 lone CR at EOF is retained text and preview content.
  Emit("f3-lone-cr-eof", Scenario(
    [116, 97, 114, 103, 101, 116, 13], TGT, 7, 1048576, 33554432, 0,
    AuthOk(), AuthOk(), false, 0, false, true));

  // 13 — F5 CRLF terminator stripped, interior lone CR retained.
  Emit("f3-crlf-interior-cr", Scenario(
    [97, 13, 116, 97, 114, 103, 101, 116, 13, 10, 116, 97, 114, 103, 101, 116, 13], TGT,
    17, 1048576, 33554432, 0, AuthOk(), AuthOk(), false, 0, false, true));

  // 14 — F5 UTF-16 column with a supplementary code point (surrogate pair).
  Emit("f3-utf16-supplementary", Scenario(
    [0xD83D, 0xDE00, 116, 97, 114, 103, 101, 116, 10], TGT,
    11, 1048576, 33554432, 0, AuthOk(), AuthOk(), false, 0, false, true));

  // 15 — F4 truthful no_matches with an observed exhausted frontier.
  Emit("f4-no-matches-exhausted", Scenario(
    [110, 111, 116, 104, 105, 110, 103, 32, 104, 101, 114, 101, 10], TGT,
    13, 1048576, 33554432, 0, AuthOk(), AuthOk(), false, 0, false, true));

  // 16 — F4 cancellation observed at the read boundary.
  Emit("f4-cancel-mid-read", Scenario(
    [116, 97, 114, 103, 101, 116, 10], TGT, 7, 1048576, 33554432, 0,
    AuthOk(), AuthOk(), false, 0, true, true));
}
