// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M05 (ACCEPT WRONG AUTHORITY).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM05 {
  import opened Opd02PauseAuthority

  // THE MUTATION: the authority is IGNORED for the stagnation reason.
  function DecideTripleM5(o: Origin, a: Authority, r: StopReason): PauseDiagnosis
  {
    if o == ORuntimeControlledStop && r == RStagnationRecoveryExhausted then
      Caused(StagnationRecoveryExhausted)
    else
      DecideTriple(o, a, r)
  }

  // REQUIRED property: must FAIL.
  lemma M5_WrongAuthorityRejected()
    ensures DecideTripleM5(ORuntimeControlledStop, AOtherAuthority, RStagnationRecoveryExhausted) ==
            DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }
}
