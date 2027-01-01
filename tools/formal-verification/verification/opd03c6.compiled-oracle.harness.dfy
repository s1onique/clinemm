// ACT-CLINEMM-OPD-03-C6 — SUCCESSOR COMPILED-ORACLE HARNESS for the OPD-03
// lifecycle authority model.
//
// SUCCESSOR OF opd03c4.compiled-oracle.harness.dfy (preserved byte-exact as
// C4 history). The ONLY change is the APPLIED CAUSE AXIS: the C4 harness could
// not express the cause of an applied dead end, so the exhausted-latch arm
// (production: publish_terminal:internal_execution_error) could not be
// represented. This harness enumerates the cause and lets the VERIFIED
// SUCCESSOR MODEL compute every expected value.
//
// WHAT IS AND IS NOT ALLOWED HERE (same discipline as the C4 harness):
//   ALLOWED   : model constructors for the typed INPUTS, and serialization of
//               the model's own OUTPUT constructors into closed tokens.
//   FORBIDDEN : copied classification logic, expected constants, canned JSON,
//               any restatement of `Decide`.
// Every row below is literally `Decide(d, h)` evaluated by the COMPILED
// verified model.
//
// Build : dafny build --target:py opd03c6.compiled-oracle.harness.dfy -o <out>
// Run   : python3 <out>.py   (JS target unusable in this environment:
//         bignumber.js is absent and installing is prohibited)

include "opd03c6.lifecycle-authority.dfy"

module Opd03C6OracleHarness {
  import opened OPD03C6LifecycleAuthority

  // ── serialization of the model's INPUT constructors (roster binding) ──
  function CauseTag(c: AppliedCause): string {
    match c
    case CompletionHoldDeadEnd => "hold"
    case BoundedRecoveryExhausted => "exhausted"
  }

  function DiagnosisTag(d: Diagnosis): string {
    match d
    case Applied(o, c) =>
      "applied:" + (if o == 0 then "accepted" else "other") + ":" + CauseTag(c)
    case MissingExpectedOccurrence => "missing_expected_occurrence"
    case NoMatchingAppliedTerminal => "no_matching_applied_terminal"
    case AmbiguousAppliedTerminal => "ambiguous_applied_terminal"
    case UnrecognizedProducerToken => "unrecognized_producer_token"
    case PublicationIdentityMismatch => "publication_identity_mismatch"
    case KernelExecutionFailure => "kernel_execution_failure"
  }

  function FactsTag(h: HostFacts): string {
    (if h.acceptedOccurrence == 0 then "occ=accepted" else "occ=foreign") + "|" +
    (if h.ownerStillActive then "owner=active" else "owner=idle") + "|" +
    (if h.heldOwnerResultConsumable then "held=yes" else "held=no") + "|" +
    (if h.reconciliationAvailable then "recon=available" else "recon=spent") + "|" +
    (if h.independentlyActionableOperatorPause then "operatorPause=yes" else "operatorPause=no") + "|" +
    (if h.deliveryEstablished then "delivery=yes" else "delivery=no")
  }

  // ── serialization of the model's OWN outputs ──
  function OutcomeTag(o: TerminalOutcome): string {
    match o
    case Succeeded(sa) => if sa then "succeeded:authority" else "succeeded:no_authority"
    case PartiallyDelivered(_) => "partially_delivered"
    case Blocked(_) => "blocked"
    case Failed(_) => "failed"
    case Cancelled(_) => "cancelled"
  }

  function EffectTag(e: Effect): string {
    match e
    case FailClosed => "fail_closed"
    case NoOp => "no_op"
    case AdmitReconciliation => "admit_reconciliation"
    case HoldFinalization => "hold_finalization"
    case AdmitActionablePause(_) => "admit_actionable_pause"
    case PublishTerminal(o) => "publish_terminal:" + OutcomeTag(o)
  }

  // ── the six host-fact profiles of the frozen roster (UNCHANGED from C4) ──
  function Profile(k: nat): HostFacts {
    if k == 0 then
      HostFacts(0, false, false, false, false, false)
    else if k == 1 then
      HostFacts(0, false, false, true, false, false)
    else if k == 2 then
      HostFacts(0, false, false, false, true, false)
    else if k == 3 then
      HostFacts(0, true, true, false, false, true)
    else if k == 4 then
      HostFacts(1, false, false, false, false, false)
    else
      HostFacts(0, false, false, false, false, true)
  }

  // ── the ten diagnoses: the four APPLIED (occurrence x cause) + six faults ──
  function DiagnosisAt(i: nat): Diagnosis {
    if i == 0 then Applied(0, CompletionHoldDeadEnd)
    else if i == 1 then Applied(0, BoundedRecoveryExhausted)
    else if i == 2 then Applied(1, CompletionHoldDeadEnd)
    else if i == 3 then Applied(1, BoundedRecoveryExhausted)
    else if i == 4 then MissingExpectedOccurrence
    else if i == 5 then NoMatchingAppliedTerminal
    else if i == 6 then AmbiguousAppliedTerminal
    else if i == 7 then UnrecognizedProducerToken
    else if i == 8 then PublicationIdentityMismatch
    else KernelExecutionFailure
  }

  // ── the PRODUCTION-SHAPED inputs: provenance -> derived diagnosis ──
  function ProvenanceTag(p: Provenance): string {
    match p
    case PRequestedOnly => "requested_only"
    case PAppliedCommitted(o, c) =>
      "applied_committed:" + (if o == 0 then "occurrence0" else "occurrence1") + ":" + CauseTag(c)
    case PMissing => "missing"
    case PAmbiguous => "ambiguous"
  }

  function ProvenanceAt(i: nat): Provenance {
    if i == 0 then PRequestedOnly
    else if i == 1 then PAppliedCommitted(0, CompletionHoldDeadEnd)
    else if i == 2 then PAppliedCommitted(0, BoundedRecoveryExhausted)
    else if i == 3 then PAppliedCommitted(1, CompletionHoldDeadEnd)
    else if i == 4 then PAppliedCommitted(1, BoundedRecoveryExhausted)
    else if i == 5 then PMissing
    else PAmbiguous
  }

  // BLOCK A — 10 diagnoses x 6 host-fact profiles = 60 frozen rows.
  // BLOCK B — 7 provenances x 6 host-fact profiles = 42 frozen rows, where the
  // kernel request's accepted occurrence is the host fact's accepted
  // occurrence and the diagnosis is DERIVED by the model, not assumed.
  // Total 102 rows. Every expected value is the verified model's own output.
  method Main() {
    var i := 0;
    while i < 10 {
      var k := 0;
      while k < 6 {
        var d := DiagnosisAt(i);
        var h := Profile(k);
        print "diagnosis:", DiagnosisTag(d), " || ", FactsTag(h), " => ", EffectTag(Decide(d, h)), "\n";
        k := k + 1;
      }
      i := i + 1;
    }
    var j := 0;
    while j < 7 {
      var m := 0;
      while m < 6 {
        var hf := Profile(m);
        var req := KernelRequest(hf.acceptedOccurrence, ProvenanceAt(j));
        print "provenance:", ProvenanceTag(req.provenance), " || ", FactsTag(hf), " => ",
          EffectTag(Decide(DeriveDiagnosis(req), hf)), "\n";
        m := m + 1;
      }
      j := j + 1;
    }
  }
}