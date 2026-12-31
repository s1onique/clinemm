// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M19 (PROMOTE REJECTION TO APPLIED STOP).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM19 {
  import opened Opd02PauseAuthority

  // THE MUTATION: ANY abnormal terminal status (including a REJECTION) is
  // treated as an APPLIED stop; the `aborted` status gate is dropped.
  function DecideAppliedM19(ev: AppliedEvidence): PauseDiagnosis
  {
    if ev.outcome != OfApplied then
      DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    else
      DecideTriple(ev.origin, ev.authority, ev.reason)
  }

  // REQUIRED property (T3_NotAbortedNoCause): must FAIL.
  lemma M19_NotAbortedIsNoCause(ev: AppliedEvidence)
    requires ev.status != SfAborted
    ensures DecideAppliedM19(ev) == DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  { }
}
