// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M15 (ALLOW GENERIC FALLBACK / RENAME WHOLESALE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM15 {
  import opened Opd02PauseAuthority

  // THE MUTATION: reintroduce a GENERIC "unavailable" outcome.
  datatype LooseDiagnosis =
    | LooseCaused(cause: PauseCause)
    | LooseRestored
    | LooseFault(fault: PauseIntegrityFault)
    | LooseGenericUnavailable

  function DecideM15(w: Writer, h: HoldToken, e: EvidenceState): LooseDiagnosis
  {
    if w == WOtherToken then
      LooseGenericUnavailable
    else
      match Decide(w, h, e)
      case Caused(c) => LooseCaused(c)
      case RestoredLegacyInterruptedTask => LooseRestored
      case DiagnosisIntegrityFault(f) => LooseFault(f)
  }

  // REQUIRED property: the unrecognized writer token yields the SPECIFIC
  // unrecognized-producer fault, never a generic. Must FAIL.
  lemma M15_NoGenericFallback(h: HoldToken, e: EvidenceState)
    ensures DecideM15(WOtherToken, h, e) == LooseFault(UnrecognizedProducerToken)
  { }
}
