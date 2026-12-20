// ACT-CLINEMM-OPD-01-C1 — ADVERSE CONTROL M2 (WEAKENED APPLIED-OUTCOME).
//
// Expected disposition: REJECTED. The mutation weakens the applied-outcome
// requirement: a bare event field (RequestOnly) OR a single matched field is
// accepted as the stagnation cause. If this control VERIFIES, the model does
// NOT require a coherent APPLIED outcome and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c1.pause-occurrence-authority.dfy"

module Opd01C1MutantM2 {
  import opened Opd01C1PauseOccurrenceAuthority

  // THE MUTATION: request-only establishes a cause, and a single field suffices.
  function ClassifyM2(e: Evidence): Cause {
    match e
    case NoEvidence => Unavailable
    case RequestOnly(_) => StagnationExhausted
    case Applied(_, origin, authority, reason) =>
      if origin == ExplicitAbort then OperatorInterruption
      else if origin == RuntimeControlledStop || reason == StagnationReason then
        StagnationExhausted
      else
        Unavailable
  }

  // REQUIRED property (F3): a request-only record must NOT establish a cause.
  // The mutant accepts it, so this lemma MUST fail to verify.
  lemma M2_RequestOnlyNoCause(run: RunId)
    ensures ClassifyM2(RequestOnly(run)) == Unavailable
  { }

  // REQUIRED property (F3): a single matched field must NOT establish stagnation.
  lemma M2_SingleFieldNotEnough(run: RunId)
    ensures ClassifyM2(Applied(run, RuntimeControlledStop, 0, 0)) != StagnationExhausted
  { }
}
