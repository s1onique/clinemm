// ACT-CLINEMM-OPD-01-C1 — ADVERSE CONTROL M3 (ALWAYS-UNAVAILABLE).
//
// Expected disposition: REJECTED. The mutation collapses classification to a
// constant Unavailable. If this control VERIFIES, the model does NOT preserve
// positive known causes and qualification fails (F6 non-vacuity missing).
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c1.pause-occurrence-authority.dfy"

module Opd01C1MutantM3 {
  import opened Opd01C1PauseOccurrenceAuthority

  // THE MUTATION: classification is trivially always Unavailable.
  function ClassifyM3(e: Evidence): Cause {
    Unavailable
  }

  // REQUIRED property (F6): an unambiguous applied stagnation stop MUST project
  // StagnationExhausted, not the trivial always-unavailable. The mutant returns
  // Unavailable, so this lemma MUST fail to verify.
  lemma M3_StagnationPositive(run: RunId)
    ensures ClassifyM3(Applied(run, RuntimeControlledStop, TerminalAuthority, StagnationReason))
            == StagnationExhausted
  { }
}
