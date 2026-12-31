// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M04 (ACCEPT REQUEST-ONLY).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM04 {
  import opened Opd02PauseAuthority

  // THE MUTATION: the terminal APPLICATION outcome is IGNORED.
  function DecideAppliedM4(ev: AppliedEvidence): PauseDiagnosis
  {
    if ev.status != SfAborted then
      DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    else
      DecideTriple(ev.origin, ev.authority, ev.reason)
  }

  // REQUIRED property (T3_RequestOnlyNoCause): must FAIL.
  lemma M4_RequestOnlyStillNoCause(o: Origin, a: Authority, r: StopReason)
    ensures DecideAppliedM4(AppliedEvidence(SfAborted, OfOtherOutcome, o, a, r)) ==
            DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
  { }
}
