// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M14 (BYPASS STRICT DECODER).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM14 {
  import opened Opd02PauseAuthority

  // THE MUTATION: an unknown outbound wire shape is GUESSED into a cause.
  function DecodeWireM14(w: WireShape): PauseDiagnosis
  {
    match w
    case WireCaused(c) => Caused(c)
    case WireRestored => RestoredLegacyInterruptedTask
    case WireFault(f) => DiagnosisIntegrityFault(f)
    case WireUnknownShape => Caused(OperatorCancellation)
    case WireEmptyCauseToken => DiagnosisIntegrityFault(KernelExecutionFailure)
  }

  // REQUIRED property (T8): must FAIL.
  lemma M14_UnknownShapeFailsClosed()
    ensures DecodeWireM14(WireUnknownShape) == DiagnosisIntegrityFault(KernelExecutionFailure)
  { }
}
