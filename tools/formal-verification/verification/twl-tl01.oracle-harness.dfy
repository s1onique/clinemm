// ACT-CLINEMM-TWL-TL01 — EXECUTABLE ORACLE HARNESS for the bounded model
// twl-tl01.terminal-liveness-and-qualification-admission.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// It ENUMERATES the complete closed domain (2 x 2 x 2 x 2 x 9 x 2 = 288 rows)
// and prints ONE keyed line per row. Every line is computed by the VERIFIED
// model function Decide/ProducerAvailable/...; NO expected result is hardcoded
// here. Row labels and the 288-row denominator are derived from actual
// execution, and the independent comparator re-derives them from the output.
//
// Compile: dafny build --target:js twl-tl01.oracle-harness.dfy
// Run:     node twl-tl01.oracle-harness.js
include "twl-tl01.terminal-liveness-and-qualification-admission.dfy"

function BoolTag(b: bool): string { if b then "true" else "false" }
function ReqTag(r: Requirement): string {
  match r
  case Required => "required"
  case NotRequired => "not_required"
}
function ObservTag(o: Observ): string {
  match o
  case OPass => "pass"
  case OFail => "fail"
  case OPending => "pending"
  case OUnavailable => "unavailable"
  case ONoObservation => "none"
  case OAttested => "attested"
  case OStale => "stale"
  case OWrongSubject => "wrong_subject"
  case OUntrusted => "untrusted"
}
function DecisionTag(d: Decision): string {
  match d
  case Incumbent => "incumbent"
  case Continue(_) => "continue"
  case Terminate(_) => "terminate"
}
function DecisionReason(d: Decision): string {
  match d
  case Incumbent => ""
  case Continue(r) => r
  case Terminate(r) => r
}
function RowKey(w: World): string {
  "hold=" + BoolTag(w.holdMarker) +
  ";req=" + ReqTag(w.requirement) +
  ";exec=" + BoolTag(w.executorRegistered) +
  ";route=" + BoolTag(w.route) +
  ";obs=" + ObservTag(w.observ) +
  ";unk=" + BoolTag(w.recoveryUnknown)
}

method Main() {
  var bools: seq<bool> := [false, true];
  var reqs: seq<Requirement> := [Required, NotRequired];
  var obss: seq<Observ> := [
    OPass, OFail, OPending, OUnavailable, ONoObservation,
    OAttested, OStale, OWrongSubject, OUntrusted
  ];
  var count := 0;
  print "TL01_ROWS_BEGIN\n";
  for i := 0 to |bools| {
    for j := 0 to |reqs| {
      for k := 0 to |bools| {
        for l := 0 to |bools| {
          for m := 0 to |obss| {
            for n := 0 to |bools| {
              var w := World(bools[i], reqs[j], bools[k], bools[l], obss[m], bools[n]);
              var d := Decide(w);
              print "TL01|", RowKey(w),
                "|decision=", DecisionTag(d),
                "|reason=", DecisionReason(d),
                "|producer=", BoolTag(ProducerAvailable(w)),
                "|pending=", BoolTag(PendingObserved(w)),
                "|repair=", BoolTag(RepairAvailable(w)),
                "|wellformed=", BoolTag(WellFormed(w)),
                "|deadend=", BoolTag(IsKnownDeadEnd(w)), "\n";
              count := count + 1;
            }
          }
        }
      }
    }
  }
  print "TL01_TOTAL=", count, "\n";
  print "TL01_ROWS_END\n";
}
