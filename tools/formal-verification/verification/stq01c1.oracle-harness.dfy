// ACT-CLINEMM-STQ-01-C1 — EXECUTABLE ORACLE HARNESS for the bounded model
// stq01c1.stale-terminal-qualification.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// It ENUMERATES the complete closed domain (2 x 3 x 3 x 3 = 54 rows) and prints
// ONE keyed line per row. Every line is computed by the VERIFIED model function
// `Decide`; NO expected result is hardcoded here. Row labels and the 54-row
// denominator are derived from actual execution, and the independent comparator
// (`stq01c1.correspondence-check.ts`) re-derives them from the printed output.
//
// Compile: dafny build --target:js stq01c1.oracle-harness.dfy
// Run:     node stq01c1.oracle-harness.js
include "stq01c1.stale-terminal-qualification.dfy"

// --- canonical serialisation of the domain values -----------------------
function SvTag(b: bool): string { if b then "true" else "false" }
function TTag(t: Terminality): string {
  match t
  case TC => "terminal_completed"
  case NT => "not_terminal_completed"
  case TU => "unknown"
}
function RTag(r: Recovery): string {
  match r
  case RA => "available"
  case RU => "unavailable"
  case RUk => "unknown"
}
function DTag(d: Drain): string {
  match d
  case DN => "none"
  case DP => "pending"
  case DUk => "unknown"
}

// --- canonical serialisation of the decision -----------------------------
function DecisionTag(dc: Decision): string {
  match dc
  case Incumbent => "incumbent"
  case IncumbentHold => "incumbent_hold"
  case DeferToDrain => "defer_to_drain"
  case Terminate(_) => "terminate"
}
function DecisionReason(dc: Decision): string {
  match dc
  case Terminate(r) => r
  case _ => ""
}

function RowKey(sv: bool, t: Terminality, r: Recovery, d: Drain): string {
  "sv=" + SvTag(sv) +
  ";t=" + TTag(t) +
  ";r=" + RTag(r) +
  ";d=" + DTag(d)
}

method Main() {
  var svs: seq<bool> := [false, true];
  var ts: seq<Terminality> := [TC, NT, TU];
  var rs: seq<Recovery> := [RA, RU, RUk];
  var ds: seq<Drain> := [DN, DP, DUk];
  var count := 0;
  print "STQ01C1_ROWS_BEGIN\n";
  for i := 0 to |svs| {
    for j := 0 to |ts| {
      for k := 0 to |rs| {
        for l := 0 to |ds| {
          var sv := svs[i];
          var t := ts[j];
          var r := rs[k];
          var d := ds[l];
          var dc := Decide(sv, t, r, d);
          print "STQ01C1|", RowKey(sv, t, r, d),
            "|decision=", DecisionTag(dc),
            "|reason=", DecisionReason(dc), "\n";
          count := count + 1;
        }
      }
    }
  }
  print "STQ01C1_TOTAL=", count, "\n";
  print "STQ01C1_ROWS_END\n";
}
