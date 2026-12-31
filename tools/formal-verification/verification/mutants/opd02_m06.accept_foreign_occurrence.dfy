// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M06 (ACCEPT FOREIGN OCCURRENCE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM06 {
  import opened Opd02PauseAuthority

  // THE MUTATION: binds on SESSION only, ignoring the expected occurrence.
  function AcquireEvidenceM6(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): EvidenceState
    decreases |snaps|
  {
    if |snaps| == 0 then EvidenceNone
    else if snaps[0].session == s then EvidenceUnique(snaps[0].evidence)
    else AcquireEvidenceM6(snaps[1..], s, o)
  }

  // REQUIRED property (T4_ForeignNeverBinds): must FAIL.
  lemma M6_ForeignOccurrenceNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidenceM6(snaps, s, o) == EvidenceNone
  { }
}
