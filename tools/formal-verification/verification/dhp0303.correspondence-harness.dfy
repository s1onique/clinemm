// ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Project` over a frozen roster of normalized cases, so each row's decision is
// a PRODUCED value from the verified contract.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0303.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/dhp0303witness
//   bun <clean-disposable-dir>/dhp0303witness.js
include "dhp0303.predictive-pressure.model.dfy"

function QName(q: Q): string {
  match q
  case Known(value) => "KNOWN:" + IntStr(value as int)
  case Unknown => "UNKNOWN"
  case Invalid => "INVALID"
}

function TCName(t: ThresholdClass): string {
  match t
  case AboveOrEqual => "ABOVE_OR_EQUAL_THRESHOLD"
  case Below => "BELOW_THRESHOLD"
  case ClassUnknown => "UNKNOWN"
}

function IntStr(v: int): string
  decreases if v >= 0 then v else -v
{
  if v < 0 then "-" + NatStr((-v) as nat) else NatStr(v as nat)
}

function NatStr(n: nat): string
  decreases n
{
  if n < 10 then DigitStr(n) else NatStr(n / 10) + DigitStr(n % 10)
}

function DigitStr(d: nat): string
  requires d < 10
{
  if d == 0 then "0" else
  if d == 1 then "1" else
  if d == 2 then "2" else
  if d == 3 then "3" else
  if d == 4 then "4" else
  if d == 5 then "5" else
  if d == 6 then "6" else
  if d == 7 then "7" else
  if d == 8 then "8" else
  "9"
}

function RawName(r: Raw): string {
  match r
  case Absent => "absent"
  case InvalidRaw => "invalid"
  case Present(v) => "n:" + IntStr(v)
}

/** Emit one model row: the normalized inputs AND the produced decision. */
method EmitRow(
  id: string,
  scope: Scope,
  obs: Raw,
  proj: Raw,
  cap: Raw,
  thr: Raw,
  head: Raw
) {
  var p := Project(scope, obs, proj, cap, thr, head);
  print "DHP0303_ROW|", id,
    "|scope=", scope.prepId, "/", scope.provider, "/", scope.model,
    "|in_obs=", RawName(obs),
    "|in_proj=", RawName(proj),
    "|in_cap=", RawName(cap),
    "|in_thr=", RawName(thr),
    "|in_head=", RawName(head),
    "|observed=", QName(p.observed),
    "|projected=", QName(p.projected),
    "|capacity=", QName(p.capacity),
    "|threshold=", QName(p.threshold),
    "|budget=", QName(p.budget),
    "|ratio=", QName(p.ratioPermille),
    "|tclass=", TCName(p.tclass),
    "|observational=", if p.observational then "true" else "false",
    "\n";
}

method Main() {
  var s := Scope("prep-A", "anthropic", "claude-test");

  // ---- valid known case: observed prior distinct from projected next ----
  EmitRow("VALID_KNOWN", s, Present(12000), Present(1500), Present(200000), Present(180000), Absent);
  // ---- known zero observed is PRESERVED as a known zero ----
  EmitRow("KNOWN_ZERO_OBSERVED", s, Present(0), Present(1500), Present(200000), Present(180000), Absent);
  // ---- unknown observed (no prior receipt) ----
  EmitRow("UNKNOWN_OBSERVED", s, Absent, Present(1500), Present(200000), Present(180000), Absent);
  // ---- unknown projected (no estimate) ----
  EmitRow("UNKNOWN_PROJECTED", s, Present(12000), Absent, Present(200000), Present(180000), Absent);
  // ---- invalid observed (malformed) ----
  EmitRow("INVALID_OBSERVED", s, InvalidRaw, Present(1500), Present(200000), Present(180000), Absent);
  // ---- invalid projected (unsafe integer) ----
  EmitRow("INVALID_PROJECTED", s, Present(12000), Present(9007199254740992), Present(200000), Present(180000), Absent);
  // ---- unknown capacity (no authoritative model limit) ----
  EmitRow("UNKNOWN_CAPACITY", s, Present(12000), Present(1500), Absent, Present(180000), Absent);
  // ---- exact threshold EQUALITY boundary (P == T) ----
  EmitRow("THRESHOLD_EQUAL", s, Present(12000), Present(180000), Present(200000), Present(180000), Absent);
  // ---- one below the threshold ----
  EmitRow("THRESHOLD_BELOW", s, Present(12000), Present(179999), Present(200000), Present(180000), Absent);
  // ---- one above the threshold ----
  EmitRow("THRESHOLD_ABOVE", s, Present(12000), Present(180001), Present(200000), Present(180000), Absent);
  // ---- distinct configured headroom H reduces the available budget ----
  EmitRow("HEADROOM_DISTINCT", s, Present(12000), Present(1500), Present(200000), Present(180000), Present(20000));
  // ---- headroom exceeding capacity clamps to zero (no underflow) ----
  EmitRow("HEADROOM_OVER_CAPACITY", s, Present(12000), Present(1500), Present(1000), Present(900), Present(5000));
  // ---- zero capacity -> zero budget -> ratio unavailable ----
  EmitRow("ZERO_CAPACITY", s, Present(12000), Present(1500), Present(0), Present(0), Absent);
  // ---- route/model changed (different scope, same operands) ----
  EmitRow("ROUTE_CHANGED", Scope("prep-A", "openai", "gpt-test"), Present(12000), Present(1500), Present(200000), Present(180000), Absent);
  // ---- superseded preparation (different preparation identity) ----
  EmitRow("SUPERSEDED_PREP", Scope("prep-B", "anthropic", "claude-test"), Present(12000), Present(1500), Present(200000), Present(180000), Absent);
  // ---- missing anchor: direct estimate still independently available ----
  EmitRow("MISSING_ANCHOR_DIRECT", s, Absent, Present(1500), Present(200000), Present(180000), Absent);
  // ---- projected exceeds capacity (ratio > 1000 permille, above threshold) ----
  EmitRow("OVER_CAPACITY", s, Present(12000), Present(250000), Present(200000), Present(180000), Absent);
}


