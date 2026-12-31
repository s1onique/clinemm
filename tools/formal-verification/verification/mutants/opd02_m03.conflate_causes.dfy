// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M03 (MAP TWO MEANINGFUL CAUSES TOGETHER).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM03 {
  import opened Opd02PauseAuthority

  // THE MUTATION: reconnaissance exhaustion is CONFLATED into recovery exhaustion.
  function DecideTerminalAuthorityM3(r: StopReason): PauseDiagnosis
  {
    if r == RStagnationRecoveryExhausted || r == RStagnationReconnaissanceExhausted then
      Caused(StagnationRecoveryExhausted)
    else
      DecideTerminalAuthority(r)
  }

  // REQUIRED property: must FAIL.
  lemma M3_ReconnaissanceNotConflated()
    ensures DecideTerminalAuthorityM3(RStagnationReconnaissanceExhausted) ==
            Caused(StagnationReconnaissanceExhausted)
  { }
}
