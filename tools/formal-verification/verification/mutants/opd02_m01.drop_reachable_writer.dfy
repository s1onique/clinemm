// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M01 (DROP REACHABLE WRITER).
// Expected disposition: REJECTED (must NOT verify). If it verifies, the model
// does not preserve the mode-switch writer's cause and qualification fails.
include "../opd02.pause-authority.dfy"

module Opd02MutantM01 {
  import opened Opd02PauseAuthority

  // THE MUTATION: the reachable mode-switch writer is DROPPED to a fault.
  function DecideM1(w: Writer, h: HoldToken, e: EvidenceState): PauseDiagnosis
  {
    if w == WModeCoordinatorModeSwitchResumable then
      DiagnosisIntegrityFault(UnrecognizedProducerToken)
    else
      Decide(w, h, e)
  }

  // REQUIRED property (T1_ModeSwitch): must FAIL.
  lemma M1_ModeSwitchStillCaused(h: HoldToken, e: EvidenceState)
    ensures DecideM1(WModeCoordinatorModeSwitchResumable, h, e) == Caused(ModeSwitch)
  { }
}
