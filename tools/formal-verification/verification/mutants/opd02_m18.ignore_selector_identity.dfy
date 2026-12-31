// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M18 (IGNORE SELECTOR SEQUENCE / IDENTITY).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM18 {
  import opened Opd02PauseAuthority

  // THE MUTATION: the consumer selection IGNORES the publication seq, so a
  // foreign/stale diagnosis is displayed for the selected publication.
  function SelectDiagnosisM18(selectedSeq: SeqNo, carrierSeq: SeqNo, d: PauseDiagnosis): PauseDiagnosis
  {
    d
  }

  // REQUIRED property (T5_MismatchIsSpecificFault): must FAIL.
  lemma M18_MismatchIsSpecificFault(sel: SeqNo, car: SeqNo, d: PauseDiagnosis)
    requires sel != car
    ensures SelectDiagnosisM18(sel, car, d) == DiagnosisIntegrityFault(PublicationIdentityMismatch)
  { }
}
