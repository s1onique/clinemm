// ACT-CLINEMM-OPD-01-C3-C1 — ADVERSE CONTROL M5 (ALWAYS-UNAVAILABLE).
//
// Expected disposition: REJECTED. The mutation makes a runtime interruption
// ALWAYS resolve to `unavailable`, ignoring the exact applied terminal
// outcome of the expected occurrence. An always-unavailable projection is not
// an acceptable repair. If this control VERIFIES, QF6 non-vacuity fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c3c1.terminal-application-authority.dfy"

module Opd01C3C1MutantM5 {
  import opened Opd01C3C1TerminalApplicationAuthority

  // THE MUTATION: runtime interruption is always unavailable.
  function ResolveM5(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoCounts, NoRun, consumed)
    else
      Resolution(Unavailable, NoCounts, NoRun, consumed)
  }

  // REQUIRED property (QF6): a real applicable positive stagnation stop must
  // project a KNOWN cause. The mutant returns unavailable, so this MUST fail.
  lemma M5_StagnationPositive(s: SessionId, run: RunId, cond: set<RunId>)
    requires run !in cond
    ensures ResolveM5(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])],
              cond).cause == StagnationExhausted
  { }
}
