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

function ProvStatusName(s: ProvenanceStatus): string {
  match s
  case CertifiedPriorReceipt => "CERTIFIED_PRIOR_RECEIPT"
  case UnjoinedPriorObservation => "UNJOINED_PRIOR_OBSERVATION"
  case ProvenanceUnknown => "UNKNOWN"
}

function OptStrName(o: OptStr): string {
  match o
  case OAbsent => "none"
  case OValue(v) => "v:" + v
}

function OptBoolName(o: OptBool): string {
  match o
  case OBUnknown => "none"
  case OBValue(v) => if v then "true" else "false"
}

function ReceiptName(r: ReceiptOptional): string {
  match r
  case NoReceipt => "none"
  case Receipt(rid, prov, mdl) => rid + "/" + prov + "/" + mdl
}

/** Emit one model row: the normalized inputs AND the produced decision. */
method EmitRow(
  id: string,
  scope: Scope,
  obs: Raw,
  proj: Raw,
  cap: Raw,
  thr: Raw,
  head: Raw,
  receipt: ReceiptOptional
) {
  var p := Project(scope, obs, proj, cap, thr, head, receipt);
  print "DHP0303_ROW|", id,
    "|scope=", scope.prepId, "/", scope.provider, "/", scope.model,
    "|in_obs=", RawName(obs),
    "|in_proj=", RawName(proj),
    "|in_cap=", RawName(cap),
    "|in_thr=", RawName(thr),
    "|in_head=", RawName(head),
    "|in_receipt=", ReceiptName(receipt),
    "|observed=", QName(p.observed),
    "|projected=", QName(p.projected),
    "|capacity=", QName(p.capacity),
    "|threshold=", QName(p.threshold),
    "|budget=", QName(p.budget),
    "|ratio=", QName(p.ratioPermille),
    "|tclass=", TCName(p.tclass),
    "|observational=", if p.observational then "true" else "false",
    "|prov=", ProvStatusName(p.observedProvenance.status),
    "|prov_receipt=", OptStrName(p.observedProvenance.receiptId),
    "|prov_provider=", OptStrName(p.observedProvenance.provider),
    "|prov_model=", OptStrName(p.observedProvenance.model),
    "|prov_same_scope=", OptBoolName(p.observedProvenance.sameScopeAsCurrent),
    "\n";
}

method Main() {
  var s := Scope("prep-A", "anthropic", "claude-test");

  // ---- valid known case: observed prior distinct from projected next ----
  EmitRow("VALID_KNOWN", s, Present(12000), Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- known zero observed is PRESERVED as a known zero ----
  EmitRow("KNOWN_ZERO_OBSERVED", s, Present(0), Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- unknown observed (no prior receipt) ----
  EmitRow("UNKNOWN_OBSERVED", s, Absent, Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- unknown projected (no estimate) ----
  EmitRow("UNKNOWN_PROJECTED", s, Present(12000), Absent, Present(200000), Present(180000), Absent, NoReceipt);
  // ---- invalid observed (malformed) ----
  EmitRow("INVALID_OBSERVED", s, InvalidRaw, Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- invalid projected (unsafe integer) ----
  EmitRow("INVALID_PROJECTED", s, Present(12000), Present(9007199254740992), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- unknown capacity (no authoritative model limit) ----
  EmitRow("UNKNOWN_CAPACITY", s, Present(12000), Present(1500), Absent, Present(180000), Absent, NoReceipt);
  // ---- exact threshold EQUALITY boundary (P == T) ----
  EmitRow("THRESHOLD_EQUAL", s, Present(12000), Present(180000), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- one below the threshold ----
  EmitRow("THRESHOLD_BELOW", s, Present(12000), Present(179999), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- one above the threshold ----
  EmitRow("THRESHOLD_ABOVE", s, Present(12000), Present(180001), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- distinct configured headroom H reduces the available budget ----
  EmitRow("HEADROOM_DISTINCT", s, Present(12000), Present(1500), Present(200000), Present(180000), Present(20000), NoReceipt);
  // ---- headroom exceeding capacity clamps to zero (no underflow) ----
  EmitRow("HEADROOM_OVER_CAPACITY", s, Present(12000), Present(1500), Present(1000), Present(900), Present(5000), NoReceipt);
  // ---- zero capacity -> zero budget -> ratio unavailable ----
  EmitRow("ZERO_CAPACITY", s, Present(12000), Present(1500), Present(0), Present(0), Absent, NoReceipt);
  // ---- route/model changed (different scope, same operands) ----
  EmitRow("ROUTE_CHANGED", Scope("prep-A", "openai", "gpt-test"), Present(12000), Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- superseded preparation (different preparation identity) ----
  EmitRow("SUPERSEDED_PREP", Scope("prep-B", "anthropic", "claude-test"), Present(12000), Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- missing anchor: direct estimate still independently available ----
  EmitRow("MISSING_ANCHOR_DIRECT", s, Absent, Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- projected exceeds capacity (ratio > 1000 permille, above threshold) ----
  EmitRow("OVER_CAPACITY", s, Present(12000), Present(250000), Present(200000), Present(180000), Absent, NoReceipt);

  // ==== ACT-CLINEMM-DHP-03-03-C1 bounded provenance / admission rows ====
  // ---- certified prior receipt with the SAME scope as the current prep ----
  EmitRow("PROV_CERTIFIED_SAME_SCOPE", s, Present(12000), Present(1500), Present(200000), Present(180000), Absent,
    Receipt("req-prior-1", "anthropic", "claude-test"));
  // ---- certified prior receipt whose scope DIFFERS from the current prep ----
  EmitRow("PROV_CERTIFIED_DIFF_SCOPE", s, Present(12000), Present(1500), Present(200000), Present(180000), Absent,
    Receipt("req-prior-2", "openai", "gpt-test"));
  // ---- an EMPTY receipt identity cannot certify: stays UNJOINED ----
  EmitRow("PROV_EMPTY_RECEIPT_UNJOINED", s, Present(12000), Present(1500), Present(200000), Present(180000), Absent,
    Receipt("", "anthropic", "claude-test"));
  // ---- superseded prep with a certified receipt from the PRIOR prep ----
  EmitRow("PROV_SUPERSEDED_CERTIFIED", Scope("prep-SUP", "anthropic", "claude-test"), Present(12000), Present(1500), Present(200000), Present(180000), Absent,
    Receipt("req-prior-3", "anthropic", "claude-test"));
  // ---- unjoined historical scalar (no receipt) — negative control: same value is UNJOINED ----
  EmitRow("PROV_UNJOINED_NO_RECEIPT", s, Present(12000), Present(1500), Present(200000), Present(180000), Absent, NoReceipt);
  // ---- known zero with a certified receipt is CONSERVED and CERTIFIED ----
  EmitRow("PROV_CERTIFIED_KNOWN_ZERO", s, Present(0), Present(1500), Present(200000), Present(180000), Absent,
    Receipt("req-prior-zero", "anthropic", "claude-test"));
}


