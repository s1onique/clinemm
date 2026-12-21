// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M8 (ACCEPT STALE/SUPERSEDED OWNER).
// Expected disposition: REJECTED (QF4b). Drops the current-owner admission check.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM8 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function DepositM8(st: State, applicant: Owner, writer: Writer, snaps: seq<Snapshot>, nextPhase: Phase): State {
    // THE MUTATION: no owner check — ANY applicant may deposit.
    var r := Resolve(writer, ExpectedOf(applicant), snaps);
    var cause := if nextPhase == Resumable then r.cause else Unavailable;
    var detail := if nextPhase == Resumable then r.detail else NoDetail;
    State(applicant, nextPhase, st.stamp + 1,
      Publication(st.stamp + 1, nextPhase, applicant, cause, detail), st.deferred)
  }

  // REQUIRED property (QF4b): a stale/foreign applicant must be rejected.
  // The mutant accepts it, so this MUST fail.
  lemma M8_StaleOwnerRejected(st: State, applicant: Owner, w: Writer, snaps: seq<Snapshot>, phase: Phase)
    requires applicant != st.owner
    ensures DepositM8(st, applicant, w, snaps, phase) == st
  { }
}
