// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M02 (DROP REACHABLE SDK CAUSE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM02 {
  import opened Opd02PauseAuthority

  // THE MUTATION: a reachable runtime-hook cause is DROPPED.
  function DecideRuntimeHookM2(r: StopReason): PauseDiagnosis
  {
    if r == RTwlWorkPlaneAdmissionDenied || r == RTwlWorkPlaneAdmissionDeniedDetail then
      DiagnosisIntegrityFault(UnrecognizedProducerToken)
    else
      DecideRuntimeHook(r)
  }

  // REQUIRED property: must FAIL.
  lemma M2_WorkPlaneCausePreserved()
    ensures DecideRuntimeHookM2(RTwlWorkPlaneAdmissionDenied) == Caused(TwlWorkPlaneAdmissionDenied)
  { }
}
