// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M5 (ALWAYS UNAVAILABLE).
// Expected disposition: REJECTED (QF6). Makes a runtime interruption always
// resolve to unavailable. If this control VERIFIES, QF6 non-vacuity fails.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM5 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function ResolveM5(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoDetail, NoRun)
    else Resolution(Unavailable, NoDetail, NoRun)
  }

  lemma M5_StagnationPositive(s: SessionId, run: RunId)
    ensures ResolveM5(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])]).cause == StagnationExhausted
  { }
}
