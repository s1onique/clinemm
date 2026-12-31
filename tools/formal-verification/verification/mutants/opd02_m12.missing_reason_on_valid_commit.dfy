// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M12 (ALLOW MISSING REASON ON VALID NEW COMMIT).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM12 {
  import opened Opd02PauseAuthority

  // THE MUTATION: a valid new `resumable` commit is ALLOWED to carry NO diagnosis.
  datatype PublishedPhaseM12 =
    | ActiveOrTerminalM12
    | ResumableM12(diagnosis: PauseDiagnosis)
    | ResumableNoDiagnosisM12

  function CarriesDiagnosisM12(p: PublishedPhaseM12): bool
  {
    match p
    case ActiveOrTerminalM12 => false
    case ResumableM12(_) => true
    case ResumableNoDiagnosisM12 => false
  }

  // REQUIRED property: every resumable publication carries a diagnosis.
  // (T6 analog.) Must FAIL.
  lemma M12_NoResumableWithoutDiagnosis(p: PublishedPhaseM12)
    requires p != ActiveOrTerminalM12
    ensures CarriesDiagnosisM12(p)
  { }
}
