// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M8 (ACCEPT STALE/SUPERSEDED OWNER
// OR RELEASE OBSOLETE MARKER). Expected disposition: REJECTED (QF4b). The
// mutation drops the current-owner admission check on a deposit.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM8 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function DepositM8(st: State, applicant: Owner, writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, nextPhase: Phase): State {
    // THE MUTATION: no owner check — ANY applicant may deposit.
    var r := Resolve(writer, exp, snaps);
    var cause := if nextPhase == Resumable then r.cause else Unavailable;
    var detail := if nextPhase == Resumable then r.detail else NoCounts;
    State(applicant, nextPhase, st.stamp + 1,
      Publication(st.stamp + 1, nextPhase, applicant, cause, detail), st.deferred)
  }

  // REQUIRED property (QF4b): a stale/foreign applicant must be rejected
  // (state unchanged). The mutant accepts it, so this MUST fail.
  lemma M8_StaleOwnerRejected(st: State, applicant: Owner, w: Writer, exp: OptExpected, snaps: seq<Snapshot>, phase: Phase)
    requires applicant != st.owner
    ensures DepositM8(st, applicant, w, exp, snaps, phase) == st
  { }
}
