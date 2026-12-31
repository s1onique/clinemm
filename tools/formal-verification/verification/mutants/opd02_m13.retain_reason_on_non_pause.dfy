// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M13 (RETAIN REASON ON NON-PAUSE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM13 {
  import opened Opd02PauseAuthority

  // THE MUTATION: a NON-resumable publication carries a diagnosis.
  function CarriesDiagnosisM13(p: PublishedPhase): bool
  {
    match p
    case ActiveOrTerminal => true
    case Resumable(_) => true
  }

  // REQUIRED property (T6): must FAIL.
  lemma M13_NonResumableHasNoDiagnosis()
    ensures !CarriesDiagnosisM13(ActiveOrTerminal)
  { }
}
