// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M21 (IMPLEMENTATION-SPECIFIC: COLLAPSE THE
// CANONICAL HOLD REASON INTO ONE ANONYMOUS BUCKET).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM21 {
  import opened Opd02PauseAuthority

  // THE MUTATION: every canonical hold reason becomes one bucket.
  function HoldReasonOfM21(t: HoldToken): HoldReason
  {
    HoldNone
  }

  // REQUIRED property (T2_HoldReasonDistinct): must FAIL.
  lemma M21_HoldReasonsStayDistinct()
    ensures HoldReasonOfM21(HtOwnerStillRunning) == HoldOwnerStillRunning
    ensures HoldReasonOfM21(HtHeldObligation) == HoldHeldObligation
  { }
}
