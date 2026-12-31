// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M17 (PUBLISH REASON ASYNCHRONOUSLY).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM17 {
  import opened Opd02PauseAuthority

  // THE MUTATION: publish a PLACEHOLDER diagnosis first, patch later.
  function PublishM17(w: Writer, h: HoldToken, e: EvidenceState): PublishedPhase
  {
    Resumable(DiagnosisIntegrityFault(KernelExecutionFailure))
  }

  // REQUIRED property: the publication is ATOMIC with the classification.
  // Must FAIL.
  lemma M17_PublicationIsAtomic(w: Writer, h: HoldToken, e: EvidenceState)
    ensures PublishM17(w, h, e) == Resumable(Decide(w, h, e))
  { }
}
