// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M11 (COPY PREVIOUS PAUSE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM11 {
  import opened Opd02PauseAuthority

  // THE MUTATION: a missing expected occurrence COPIES a prior seen cause.
  function DecideRuntimeM11(ev: EvidenceState): PauseDiagnosis
  {
    match ev
    case EvidenceIdentityMissing => Caused(OperatorInterruption)
    case EvidenceNone => DiagnosisIntegrityFault(NoMatchingAppliedTerminal)
    case EvidenceAmbiguous => DiagnosisIntegrityFault(AmbiguousAppliedTerminal)
    case EvidenceUnique(inner) => DecideApplied(inner)
  }

  // REQUIRED property: must FAIL.
  lemma M11_MissingOccurrenceIsSpecificFault()
    ensures DecideRuntimeM11(EvidenceIdentityMissing) ==
            DiagnosisIntegrityFault(MissingExpectedOccurrence)
  { }
}
