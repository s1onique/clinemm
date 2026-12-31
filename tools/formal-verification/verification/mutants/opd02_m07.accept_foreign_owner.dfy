// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M07 (ACCEPT FOREIGN OWNER / STALE SESSION).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM07 {
  import opened Opd02PauseAuthority

  // THE MUTATION: binds on OCCURRENCE only, ignoring the owning session.
  function AcquireEvidenceM7(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): EvidenceState
    decreases |snaps|
  {
    if |snaps| == 0 then EvidenceNone
    else if snaps[0].occurrence == o then EvidenceUnique(snaps[0].evidence)
    else AcquireEvidenceM7(snaps[1..], s, o)
  }

  // REQUIRED property (T4_ForeignNeverBinds): must FAIL.
  lemma M7_ForeignOwnerNeverBinds(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidenceM7(snaps, s, o) == EvidenceNone
  { }
}
