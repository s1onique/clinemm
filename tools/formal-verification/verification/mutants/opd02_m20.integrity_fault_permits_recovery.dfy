// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M20 (PERMIT RECOVERY ACTION FROM INTEGRITY FAULT).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM20 {
  import opened Opd02PauseAuthority

  // THE MUTATION: an integrity fault is treated as RECOVERY AUTHORIZING.
  function RecoveryAuthorizedM20(phase: LifecyclePhase, d: PauseDiagnosis): bool
  {
    ResumeEligible(phase) || d.DiagnosisIntegrityFault?
  }

  // REQUIRED property (T7): a non-resumable phase never authorizes recovery.
  // Must FAIL.
  lemma M20_NonResumablePhaseNeverAuthorizes(phase: LifecyclePhase, d: PauseDiagnosis)
    requires phase != PhaseResumable
    ensures !RecoveryAuthorizedM20(phase, d)
  { }
}
