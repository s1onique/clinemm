// ACT-CLINEMM-OPD-03-C4 — COMPILED-ORACLE HARNESS for the OPD-03 lifecycle
// authority model.
//
// WHAT IS AND IS NOT ALLOWED HERE (same discipline as
// opd02c1.compiled-oracle.harness.dfy):
//   ALLOWED   : model constructors for the typed INPUTS, and serialization of
//               the model's own OUTPUT constructors into closed tokens.
//   FORBIDDEN : copied classification logic, expected constants, canned JSON,
//               any restatement of `Decide`.
// Every row below is literally `Decide(d, h)` evaluated by the COMPILED
// verified model. There is no `if` on a diagnosis or a host fact that selects
// an expected outcome.
//
// Build : dafny build --target:js opd03c4.compiled-oracle.harness.dfy -o <out>
// Run   : node <out>.js

include "opd03c4.lifecycle-authority.dfy"

module Opd03C4OracleHarness {
  import opened OPD03C4LifecycleAuthority

  // ── serialization of the model's INPUT constructors (roster binding) ──
  function DiagnosisTag(d: Diagnosis): string {
    match d
    case Applied(o) => if o == 0 then "applied:accepted" else "applied:other"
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

  // ── the six host-fact profiles of the frozen roster ──
  function Profile(k: nat): HostFacts {
    if k == 0 then
      // nothing held, allowance spent, no operator authority
      HostFacts(0, false, false, false, false, false)
    else if k == 1 then
      // the allowance is still available -> the bounded reconciliation
      HostFacts(0, false, false, true, false, false)
    else if k == 2 then
      // an INDEPENDENT operator pause authority is present
      HostFacts(0, false, false, false, true, false)
    else if k == 3 then
      // a retained consumable owner result + delivery evidence
      HostFacts(0, true, true, false, false, true)
    else if k == 4 then
      // a FOREIGN accepted occurrence
      HostFacts(1, false, false, false, false, false)
    else
      // accepted occurrence with supported delivery evidence, nothing held
      HostFacts(0, false, false, false, false, true)
  }

  function DiagnosisAt(i: nat): Diagnosis {
    if i == 0 then Applied(0)
    else if i == 1 then Applied(1)
    else if i == 2 then MissingExpectedOccurrence
    else if i == 3 then NoMatchingAppliedTerminal
    else if i == 4 then AmbiguousAppliedTerminal
    else if i == 5 then UnrecognizedProducerToken
    else if i == 6 then PublicationIdentityMismatch
    else KernelExecutionFailure
  }

  // ── the PRODUCTION-SHAPED inputs: provenance -> derived diagnosis ──
  function ProvenanceTag(p: Provenance): string {
    match p
    case PRequestedOnly => "requested_only"
    case PAppliedCommitted(o) => if o == 0 then "applied_committed:occurrence0" else "applied_committed:occurrence1"
    case PMissing => "missing"
    case PAmbiguous => "ambiguous"
  }

  function ProvenanceAt(i: nat): Provenance {
    if i == 0 then PRequestedOnly
    else if i == 1 then PAppliedCommitted(0)
    else if i == 2 then PAppliedCommitted(1)
    else if i == 3 then PMissing
    else PAmbiguous
  }

  // BLOCK A — 8 diagnoses x 6 host-fact profiles = 48 frozen rows.
  // BLOCK B — 5 provenances x 6 host-fact profiles = 30 frozen rows, where the
  // kernel request's accepted occurrence is the host fact's accepted
  // occurrence and the diagnosis is DERIVED by the model, not assumed.
  // Total 78 rows. Every expected value is the verified model's own output.
  method Main() {
    var i := 0;
    while i < 8 {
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
    while j < 5 {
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
