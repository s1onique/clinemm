// ACT-CLINEMM-AA-05-26-C2-PROJECT-EXACTNESS-AND-CORRESPONDENCE-CLOSURE-01
//
// W2b — COMPILED ORACLE (expected rows) for the C2 exactness correspondence.
//
// Includes the additive successor model aa0526c2.project-exactness.dfy (which
// includes the immutable C1 model + AA-05-26 parent). Every assessment boolean
// emitted here is produced by the verified executable classifier `Classify`
// from INDEPENDENTLY DECLARED fixture inputs (typed candidate keys, requested
// roster, row/field observations and scan/display state) — never copied from
// an observed TypeScript run. Counts / per-key status / field presence+wholeness
// are likewise derived from the model functions (OwnStringMatches, UnkeyedRows,
// UnexpectedKeys, RowForKey). Failure-envelope rows use separate declared sets.
//
// DOCUMENTED DISPLAY ABSTRACTION: an `F_Present.value` carries the canonical
// compact JSON display text the production kernel would emit for that literal
// value ("ok" -> "\"ok\"", null -> "null", false -> "false", 0 -> "0", "" ->
// "\"\""). MATERIAL exactness and presence/wholeness fields are computed; the
// strict comparator validates these display strings against actual output.
//
// TRUSTED BOUNDARY: caller-supplied data only. No parser/runtime/provenance
// claim is made here.

include "aa0526c2.project-exactness.dfy"

// ---------------------------------------------------------------------------
// Oracle-side diagnostic helpers (NOT part of the E1..E6 proof obligations).

function NumText(i: nat): string {
  if i < 10 then (
    if i == 0 then "0" else if i == 1 then "1" else if i == 2 then "2"
    else if i == 3 then "3" else if i == 4 then "4" else if i == 5 then "5"
    else if i == 6 then "6" else if i == 7 then "7" else if i == 8 then "8"
    else "9")
  else NumText(i / 10) + NumText(i % 10)
}

function JoinComma(xs: seq<string>): string {
  if |xs| == 0 then ""
  else if |xs| == 1 then xs[0]
  else xs[0] + "," + JoinComma(xs[1..])
}

function HasAbsentIn(fs: seq<FieldObs>): bool {
  if |fs| == 0 then false
  else (if fs[0].F_Absent? then true else false) || HasAbsentIn(fs[1..])
}

function HasTruncIn(fs: seq<FieldObs>): bool {
  if |fs| == 0 then false
  else (if fs[0].F_Present? && !fs[0].whole then true else false) || HasTruncIn(fs[1..])
}

// Fields of the first own-string row for k (the UNIQUE row when status=present).
function RowForKey(rows: seq<Candidate>, k: string): seq<FieldObs> {
  if |rows| == 0 then []
  else if rows[0].key == K_OwnString(k) then rows[0].fields
  else RowForKey(rows[1..], k)
}

function KeyStatus(rows: seq<Candidate>, k: string): string {
  var n := OwnStringMatches(rows, k);
  if n == 0 then "absent" else if n == 1 then "present" else "duplicate"
}

function HasDuplicateExpected(rows: seq<Candidate>, expected: seq<string>): bool {
  exists i :: 0 <= i < |expected| && OwnStringMatches(rows, expected[i]) > 1
}
function HasMissingExpected(rows: seq<Candidate>, expected: seq<string>): bool {
  exists i :: 0 <= i < |expected| && OwnStringMatches(rows, expected[i]) == 0
}
function HasAbsentField(rows: seq<Candidate>, expected: seq<string>): bool {
  exists i :: 0 <= i < |expected| &&
    OwnStringMatches(rows, expected[i]) == 1 && HasAbsentIn(RowForKey(rows, expected[i]))
}
function HasTruncatedField(rows: seq<Candidate>, expected: seq<string>): bool {
  exists i :: 0 <= i < |expected| &&
    OwnStringMatches(rows, expected[i]) == 1 && HasTruncIn(RowForKey(rows, expected[i]))
}

// Incumbent project status precedence: duplicate -> missing row -> missing
// field -> truncated -> complete. Mirrors the diagnostic (NOT the exactness)
// vocabulary; exactness is governed by Classify.
function StatusText(rows: seq<Candidate>, expected: seq<string>): string {
  if HasDuplicateExpected(rows, expected) then "ambiguous"
  else if HasMissingExpected(rows, expected) then "missing"
  else if HasAbsentField(rows, expected) then "missing"
  else if HasTruncatedField(rows, expected) then "truncated"
  else "complete"
}
function ReasonText(rows: seq<Candidate>, expected: seq<string>): string {
  if HasDuplicateExpected(rows, expected) then "record_ambiguous"
  else if HasMissingExpected(rows, expected) then "record_not_found"
  else if HasAbsentField(rows, expected) then "field_not_found"
  else "none"
}

// A non-established assessment: failure/refusal/unavailable results never make a
// positive exactness claim (matches PROJECT_NOT_ESTABLISHED).
function NotEstablished(): Assessment { Assessment(false, false, false, false) }

// ---------------------------------------------------------------------------
// Canonical row emission

method EmitRow(key: string, fields: seq<string>) {
  var s := "AA0526C2_ROW|" + key;
  var i := 0;
  while i < |fields| {
    s := s + "|" + fields[i];
    i := i + 1;
  }
  print s, "\n";
}

// A project-success case: assessment from Classify + full diagnostic roster.
method EmitCase(key: string, rows: seq<Candidate>, expected: seq<string>,
                fieldNames: seq<string>, sc: bool, usable: bool) {
  var a := Classify(rows, expected, sc, usable);
  var fs: seq<string> := [
    "assessment.scanComplete=" + BoolStr(a.scanComplete),
    "assessment.rosterExact=" + BoolStr(a.rosterExact),
    "assessment.fieldsComplete=" + BoolStr(a.fieldsComplete),
    "assessment.exactProjection=" + BoolStr(a.exactProjection),
    "status=" + StatusText(rows, expected),
    "reason=" + ReasonText(rows, expected),
    "truncated=" + BoolStr(HasTruncatedField(rows, expected)),
    "keyOrder=" + JoinComma(expected)
  ];
  var i := 0;
  while i < |expected| {
    var k := expected[i];
    var st := KeyStatus(rows, k);
    fs := fs + [k + ".status=" + st];
    fs := fs + [k + ".matchCount=" + NumText(OwnStringMatches(rows, k))];
    if st == "present" {
      var rfs := RowForKey(rows, k);
      var j := 0;
      while j < |rfs| && j < |fieldNames| {
        var fn := fieldNames[j];
        var fo := rfs[j];
        if fo.F_Present? {
          fs := fs + [k + "." + fn + ".outcome=present"];
          fs := fs + [k + "." + fn + ".value=" + fo.value];
          if !fo.whole {
            fs := fs + [k + "." + fn + ".valueTruncated=true"];
          }
        } else {
          fs := fs + [k + "." + fn + ".outcome=absent"];
        }
        j := j + 1;
      }
    }
    i := i + 1;
  }
  fs := fs + [
    "unexpectedKeyCount=" + NumText(|UnexpectedKeys(rows, expected)|),
    "unkeyedRowCount=" + NumText(UnkeyedRows(rows))
  ];
  EmitRow(key, fs);
}

// A failure / refusal envelope: assessment present-or-honestly-absent + reason.
method EmitEnvelope(key: string, assessmentPresent: bool, a: Assessment,
                    status: string, reason: string, trunc: bool) {
  var fs: seq<string> := [];
  if assessmentPresent {
    fs := fs + [
      "assessment.scanComplete=" + BoolStr(a.scanComplete),
      "assessment.rosterExact=" + BoolStr(a.rosterExact),
      "assessment.fieldsComplete=" + BoolStr(a.fieldsComplete),
      "assessment.exactProjection=" + BoolStr(a.exactProjection)
    ];
  } else {
    fs := fs + ["assessment=absent"];
  }
  fs := fs + ["status=" + status, "reason=" + reason, "truncated=" + BoolStr(trunc)];
  EmitRow(key, fs);
}

// ---------------------------------------------------------------------------
// Fixture constructors (independent model inputs)

function RepeatStr(s: string, n: nat): string {
  if n == 0 then "" else s + RepeatStr(s, n - 1)
}

// The truncated compact display of the 200-char value "x"*200 under a 40-char
// per-field budget: a quote followed by 39 x's (1 + 39 = 40 chars).
function TruncDisplay(): string { "\"" + RepeatStr("x", 39) }

function Any(): FieldObs { F_Absent }
function P(v: string): FieldObs { F_Present(v, true) }
function PW(v: string, w: bool): FieldObs { F_Present(v, w) }
function R(k: string, f: FieldObs): Candidate { Candidate(K_OwnString(k), [f]) }
function R2(k: string, f1: FieldObs, f2: FieldObs): Candidate { Candidate(K_OwnString(k), [f1, f2]) }

// ---------------------------------------------------------------------------
// Frozen fixture roster (W1c material cases + negative controls)

method Main() {
  // ---- C1: exact positive, nonempty declared roster ----
  EmitCase("C.pos.nonempty",
    [R("A", P("\"ok\""))], ["A"], ["value"], true, true);

  // ---- C2: exact positive, same data reordered ----
  EmitCase("C.pos.reordered",
    [R("B", P("\"b\"")), R("A", P("\"a\""))], ["A", "B"], ["value"], true, true);

  // ---- C3: unexpected key, requested row/fields intact ----
  EmitCase("C.extra.key",
    [R("A", P("\"ok\"")), R("B", P("\"unexpected\""))], ["A"], ["value"], true, true);

  // ---- C4: unkeyed/non-object row, requested row/fields intact ----
  EmitCase("C.unkeyed.row",
    [R("A", P("\"ok\"")), Candidate(K_Missing, [])], ["A"], ["value"], true, true);

  // ---- C5: expected row missing ----
  EmitCase("C.expected.missing",
    [R("A", P("\"ok\""))], ["A", "MISSING"], ["value"], true, true);

  // ---- C6: duplicate expected row ----
  EmitCase("C.duplicate.expected",
    [R("A", P("\"1\"")), R("A", P("\"2\""))], ["A"], ["value"], true, true);

  // ---- C7: numeric 1 only vs expected "1" (no coercion) ----
  EmitCase("C.numeric.only",
    [Candidate(K_NonString("1"), [P("\"ok\"")])], ["1"], ["value"], true, true);

  // ---- C8: boolean true only vs expected "true" (no coercion) ----
  EmitCase("C.boolean.only",
    [Candidate(K_NonString("true"), [P("\"ok\"")])], ["true"], ["value"], true, true);

  // ---- C9: both literal "1" and numeric 1, string row intact ----
  EmitCase("C.one.and.numeric",
    [R("1", P("\"ok\"")), Candidate(K_NonString("1"), [P("\"coerced\"")])],
    ["1"], ["value"], true, true);

  // ---- C10: both literal "true" and boolean true, string row intact ----
  EmitCase("C.true.and.boolean",
    [R("true", P("\"ok\"")), Candidate(K_NonString("true"), [P("\"coerced\"")])],
    ["true"], ["value"], true, true);

  // ---- C11: literal strings "1", "true" (no other rows) ----
  EmitCase("C.literal.one.true",
    [R("1", P("\"one\"")), R("true", P("\"yes\""))],
    ["1", "true"], ["value"], true, true);

  // ---- C12: missing field on uniquely keyed row ----
  EmitCase("C.missing.field",
    [Candidate(K_OwnString("A"), [F_Absent])], ["A"], ["value"], true, true);

  // ---- C13: present null/false/0/empty string fields ----
  EmitCase("C.present.falsy",
    [R("N", P("null")), R("F", P("false")), R("Z", P("0")), R("E", P("\"\""))],
    ["N", "F", "Z", "E"], ["v"], true, true);

  // ---- C14: fully visited exact roster, value display truncated ----
  EmitCase("C.display.truncated",
    [R("A", PW(TruncDisplay(), false))], ["A"], ["value"], true, true);

  // ---- C15: empty array, explicitly empty roster ----
  EmitCase("C.empty.array.empty.roster",
    [], [], ["value"], true, true);

  // ---- C16: nonempty array, explicitly empty roster ----
  EmitCase("C.nonempty.array.empty.roster",
    [R("A", P("\"ok\""))], [], ["value"], true, true);

  // ---- C18: independent non-CQ report family, complete ----
  EmitCase("C.noncq.complete",
    [R2("eu-west", P("\"PASS\""), P("3")), R2("us-east", P("\"FAIL\""), P("0"))],
    ["eu-west", "us-east"], ["outcome", "replicas"], true, true);

  // ---- HerC7: partial scan, duplicate beyond bound => all false ----
  EmitEnvelope("C.partial.scan", true,
    Classify([R("A", P("\"1\""))], ["A"], false, false),
    "unsupported", "output_budget_exceeded", false);

  // ---- N19: malformed JSON ----
  EmitEnvelope("N.malformed.json", true,
    Classify([], ["A"], false, false),
    "malformed", "malformed_json", false);

  // ---- N20: wrong array shape/location ----
  EmitEnvelope("N.wrong.shape", true,
    Classify([], ["A"], false, false),
    "unsupported", "mode_unsupported_for_kind", false);

  // ---- N21: duplicate requested key => refused request_invalid ----
  EmitEnvelope("N.duplicate.requested.key", true,
    Classify([], ["A", "A"], false, false),
    "refused", "request_invalid", false);

  // ---- N22: non-string requested key => generic schema refusal (no assessment) ----
  EmitEnvelope("N.nonstring.requested.key", false, NotEstablished(),
    "refused", "request_invalid", false);

  // ---- N23: resource-shaped input => generic schema refusal (no assessment) ----
  EmitEnvelope("N.resource.shaped", false, NotEstablished(),
    "refused", "request_invalid", false);

  // ---- N24: output-budget rejection AFTER a completed scan ----
  EmitEnvelope("N.budget.after.scan", true,
    Classify(
      [Candidate(K_OwnString("A"), [F_Present("", false)]),
       Candidate(K_OwnString("B"), [F_Present("", false)])],
      ["A", "B"], true, false),
    "unsupported", "output_budget_exceeded", false);
}
