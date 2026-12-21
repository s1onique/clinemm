// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M9 (OWNER-TO-EXPECTED BINDING
// DEFEAT). Expected disposition: REJECTED (QF4b W2b). Reintroduces the C3-C2
// free `exp : OptExpected` parameter independent of the accepted applicant
// owner, so a current applicant B can publish a FOREIGN occurrence A's cause
// while stamping B. This is the exact W2b discriminator.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM9 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function DepositM9(st: State, applicant: Owner, writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, nextPhase: Phase): State {
    if applicant != st.owner then st
    else
      var r := Resolve(writer, exp, snaps);
      var cause := if nextPhase == Resumable then r.cause else Unavailable;
      var detail := if nextPhase == Resumable then r.detail else NoDetail;
      State(st.owner, nextPhase, st.stamp + 1,
        Publication(st.stamp + 1, nextPhase, st.owner, cause, detail), st.deferred)
  }

  // REQUIRED property (QF4b W2b): current owner B (own run runB) with retained
  // applied evidence only for FOREIGN runA must NOT publish A's cause. The
  // mutant takes exp = Expected(s, runA) freely, so this MUST fail.
  lemma M9_CurrentOwnerCannotDonateForeignOccurrence(st: State, s: TaskId, runA: RunId, runB: RunId)
    requires st.owner == Owner(s, 0, runB)
    requires runA != runB
    ensures DepositM9(st, st.owner, RuntimeInterruption, YesExpected(Expected(s, runA)),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(runA, 11, StagnationCounts)])], Resumable).publication.cause == Unavailable
  { }
}
