// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M09 (DUPLICATE TREATED AS NEW/UNAMBIGUOUS).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM09 {
  import opened Opd02PauseAuthority

  // THE MUTATION: any positive count binds the FIRST match (ambiguity collapsed).
  function AcquireEvidenceM9(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): EvidenceState
  {
    if MatchCount(snaps, s, o) == 0 then EvidenceNone
    else EvidenceUnique(FirstMatch(snaps, s, o).evidence)
  }

  // REQUIRED property (T4_TwoMatchesAmbiguous): must FAIL.
  lemma M9_TwoMatchesStillAmbiguous(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId,
                                    i: int, j: int)
    requires 0 <= i < |snaps| && 0 <= j < |snaps| && i != j
    requires snaps[i].session == s && snaps[i].occurrence == o
    requires snaps[j].session == s && snaps[j].occurrence == o
    ensures AcquireEvidenceM9(snaps, s, o) == EvidenceAmbiguous
  { }
}
