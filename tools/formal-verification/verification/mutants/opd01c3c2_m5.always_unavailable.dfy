// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M5 (ALWAYS UNAVAILABLE).
// Expected disposition: REJECTED (QF6). Makes a runtime interruption always
// resolve to unavailable. If this control VERIFIES, QF6 non-vacuity fails.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM5 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function ResolveM5(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoCounts, NoRun)
    else Resolution(Unavailable, NoCounts, NoRun)
  }

  // REQUIRED property (QF6): a real applicable positive stagnation stop must
  // project a KNOWN cause. The mutant returns unavailable, so this MUST fail.
  lemma M5_StagnationPositive(s: SessionId, run: RunId)
    ensures ResolveM5(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])]).cause == StagnationExhausted
  { }
}
