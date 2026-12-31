// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M08 (USE LATEST, NOT EXPECTED IDENTITY).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM08 {
  import opened Opd02PauseAuthority

  // THE MUTATION: binds the LATEST retained record regardless of identity.
  function AcquireEvidenceM8(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId): EvidenceState
  {
    if |snaps| == 0 then EvidenceNone
    else EvidenceUnique(snaps[|snaps| - 1].evidence)
  }

  // REQUIRED property (T4_ForeignNeverBinds): must FAIL.
  lemma M8_LatestIsNotIdentity(snaps: seq<RetainedSnapshot>, s: SessionId, o: OccurrenceId)
    requires forall i :: 0 <= i < |snaps| ==> snaps[i].session != s || snaps[i].occurrence != o
    ensures AcquireEvidenceM8(snaps, s, o) == EvidenceNone
  { }
}
