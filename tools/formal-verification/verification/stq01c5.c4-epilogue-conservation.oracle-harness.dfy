// ACT-CLINEMM-STQ-01-C5 — W3.2 EXECUTABLE ORACLE HARNESS for the bounded model
// stq01c5.c4-epilogue-conservation.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE.
// Enumerates the complete closed domain (4 authorities x 3 terminalities = 12
// rows) and prints ONE keyed line per row, every line computed by the VERIFIED
// model function `Step`. No expected result is hardcoded.
//
// Compile: dafny translate js --include-runtime stq01c5.c4-epilogue-conservation.oracle-harness.dfy
// Run:     bun <artifact>.js
include "stq01c5.c4-epilogue-conservation.dfy"

function AuthTag(a: Authority): string {
  match a
  case Current => "current"
  case Foreign => "foreign"
  case Stale => "stale"
  case Duplicate => "duplicate"
}

function TermTag(t: Terminality): string {
  match t
  case AcceptedSuccess => "accepted_success"
  case AcceptedNonSuccess => "accepted_non_success"
  case Interruption => "interruption"
}

function BTag(b: bool): string { if b then "true" else "false" }

function RowKey(a: Authority, t: Terminality): string {
  "auth=" + AuthTag(a) + ";t=" + TermTag(t)
}

function EffectLine(e: Effects): string {
  "report=" + BTag(e.reportRetained) +
  "|payload=" + BTag(e.payloadRetained) +
  "|resumable=" + BTag(e.resumablePublished) +
  "|ledger=" + BTag(e.ledgerRecorded) +
  "|completed=" + BTag(e.completedCommitted) +
  "|commits=" + (if e.logicalTerminalCommits == 0 then "0" else "1")
}

method Main() {
  var auths: seq<Authority> := [Current, Foreign, Stale, Duplicate];
  var ts: seq<Terminality> := [AcceptedSuccess, AcceptedNonSuccess, Interruption];
  print "STQ01C5_C4_ROWS_BEGIN\n";
  var n: nat := 0;
  for i := 0 to |auths| {
    for j := 0 to |ts| {
      var a := auths[i];
      var t := ts[j];
      print "STQ01C5_C4|", RowKey(a, t), "|", EffectLine(Step(a, t)), "\n";
      n := n + 1;
    }
  }
  print "STQ01C5_C4_TOTAL=", n, "\n";
  print "STQ01C5_C4_ROWS_END\n";
}
