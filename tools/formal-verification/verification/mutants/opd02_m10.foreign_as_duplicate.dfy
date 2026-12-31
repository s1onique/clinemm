// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M10 (FOREIGN TREATED AS DUPLICATE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM10 {
  import opened Opd02PauseAuthority

  // THE MUTATION: ZERO matches is reported as AMBIGUOUS.
  function AcquireEvidenceM10(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): EvidenceState
  {
    if MatchCount(snaps, s, o) == 0 then EvidenceAmbiguous
    else AcquireEvidence(snaps, s, o)
  }

  // REQUIRED property (T4_ForeignNeverBinds): must FAIL.
  lemma M10_ForeignNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidenceM10(snaps, s, o) == EvidenceNone
  { }
}
