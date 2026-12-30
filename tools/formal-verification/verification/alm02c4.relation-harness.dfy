// ACT-CLINEMM-ALM-02-C4 (W2) — COMPILED relation harness for the observed trace relation.
//
// This harness NEVER supplies trace inputs itself: the caller includes it and supplies
// `seq<(string, TraceOccurrence)>` computed from the ADMITTED observed rows. It computes
// declared/evaluated keys from those typed inputs via the verified model functions.
//
// Run: dafny run --target:py <generated trace file including this harness>
//
// Row grammar (one physical line per occurrence):
//   ALM02C4_REL|<key>|<observedStarts>|<permittedStarts>|<ordinary>|<human>|<learn>|<chronology>|<withinBound>
// Trace line:
//   ALM02C4_REL_TRACE|<rows>|<inBound>|<sumObserved>|<sumPermitted>

include "alm02c4.observed-relation.dfy"

function DigitStr(d: nat): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else if d == 3 then "3" else
  if d == 4 then "4" else if d == 5 then "5" else if d == 6 then "6" else if d == 7 then "7" else
  if d == 8 then "8" else "9"
}

function NatStr(n: nat): string
  decreases n
{
  if n < 10 then DigitStr(n) else NatStr(n / 10) + DigitStr(n % 10)
}

function BoolStr(b: bool): string {
  if b then "true" else "false"
}

function RelRow(key: string, o: TraceOccurrence): string {
  "ALM02C4_REL|" + key + "|" + NatStr(o.observedStarts) + "|" + NatStr(PermittedStarts(o)) + "|" +
    BoolStr(OrdinaryAllowAdmits(o)) + "|" + BoolStr(HumanConfirmedAdmits(o)) + "|" +
    BoolStr(LearnAdmittedAdmits(o)) + "|" + BoolStr(ChronologyHolds(o)) + "|" +
    BoolStr(StartsWithinBound(o))
}

function TraceLine(rows: seq<(string, TraceOccurrence)>): string {
  "ALM02C4_REL_TRACE|" + NatStr(|rows|) + "|" + BoolStr(TraceInBound(Occurrences(rows))) + "|" +
    NatStr(SumObserved(Occurrences(rows))) + "|" + NatStr(SumPermitted(Occurrences(rows)))
}

function Occurrences(rows: seq<(string, TraceOccurrence)>): seq<TraceOccurrence> {
  if |rows| == 0 then [] else [rows[0].1] + Occurrences(rows[1..])
}

method PrintTrace(rows: seq<(string, TraceOccurrence)>) {
  var i := 0;
  while i < |rows| {
    print RelRow(rows[i].0, rows[i].1), "\n";
    i := i + 1;
  }
  print TraceLine(rows), "\n";
}
