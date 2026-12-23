// ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01
//
// FIVE-OCCURRENCE EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed).
// Emits AA0512_* oracle rows computed from the additive model for the FROZEN
// five-key corpus. Proves nothing about production by itself; the comparator
// `aa0512.correspondence-check.ts` compares each oracle row with an INDEPENDENT
// production observation for the same key.
include "aa0512.five-occurrence-workload.dfy"

function BoolName(b: bool): string { if b then "true" else "false" }

function KeyName(k: Key): string {
  match k
  case L01 => "L01"
  case L02 => "L02"
  case L03 => "L03"
  case L04 => "L04"
  case L05 => "L05"
}

function ContextName(c: Context): string {
  match c
  case ReadConsent => "ReadConsent"
  case AllOverride => "AllOverride"
}

/** One keyed decision row: batch-approved and publication count. */
method EmitDecision(key: Key, c: Context, f: Facts)
{
  print "AA0512_DECISION|", KeyName(key), "|", ContextName(c),
    "|approved=", BoolName(Approved(c, f)),
    "|publications=", Publications(c, f),
    "\n";
}

method Main()
{
  // Facts are declared from the RECOVERED incident command bytes: every one of
  // the five recovered command sets contains shell composition (; / && / |),
  // is path-bearing and has no host-supplied realpath evidence, and is not an
  // external-resource probe at the batch level (L03's home lookup is a separate
  // negative-control row below).
  var f := Facts(true, true, false, false);

  EmitDecision(L01, ReadConsent, f);
  EmitDecision(L01, AllOverride, f);
  EmitDecision(L02, ReadConsent, f);
  EmitDecision(L02, AllOverride, f);
  EmitDecision(L03, ReadConsent, f);
  EmitDecision(L03, AllOverride, f);
  EmitDecision(L04, ReadConsent, f);
  EmitDecision(L04, AllOverride, f);
  EmitDecision(L05, ReadConsent, f);
  EmitDecision(L05, AllOverride, f);

  // Structural read route (read_files under read-class consent).
  print "AA0512_READ|read_files|ReadConsent|eligible=true|publications=",
    ReadToolPublications(true), "\n";

  // L03 readiness/diagnostic row: reported only, never an authorization fact.
  print "AA0512_READINESS|L03|reportedOnly=true|grantsAuthority=false|readiness=unknown\n";

  // External-resource negative control: never approved.
  print "AA0512_EXTERNAL|N1|approved=",
    BoolName(Approved(AllOverride, Facts(false, false, false, true))), "\n";

  // MODEL-ONLY witness row (not counted as a production correspondence row).
  print "AA0512_WITNESS|W-ALLOW-ALL|approved=",
    BoolName(Approved(AllOverride, Facts(false, false, false, false))),
    "|publications=", Publications(AllOverride, Facts(false, false, false, false)), "\n";
}
