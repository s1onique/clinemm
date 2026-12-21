// ACT-CLINEMM-OPD-01-C3-C1 — ADVERSE CONTROL M1 (SESSION-ONLY / LATEST LOOKUP).
//
// Expected disposition: REJECTED. The mutation ignores the independently
// EXPECTED occurrence and resolves by the latest snapshot for the session —
// the incumbent C1 defect. If this control VERIFIES, the model does NOT
// isolate occurrences and QF2 qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c3c1.terminal-application-authority.dfy"

module Opd01C3C1MutantM1 {
  import opened Opd01C3C1TerminalApplicationAuthority

  function LatestForSession(snaps: seq<Snapshot>, s: SessionId): OptSnapshot
    decreases |snaps|
  {
    if |snaps| == 0 then NoSnap
    else
      var last := snaps[|snaps| - 1];
      if last.session == s then YesSnap(last)
      else LatestForSession(snaps[..|snaps| - 1], s)
  }

  // THE MUTATION: ignore exp.run; accept the latest snapshot in the session.
  function ResolveM1(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoCounts, NoRun, consumed)
    else if writer == RuntimeInterruption then
      match LatestForSession(snaps, exp.session)
      case NoSnap => Resolution(Unavailable, NoCounts, NoRun, consumed)
      case YesSnap(sn) =>
        var c := ClassifyTerminal(sn.terminal);
        if c == Unavailable then
          Resolution(Unavailable, NoCounts, NoRun, consumed)
        else
          Resolution(c, LinkedDetail(sn), YesRun(sn.run), consumed + {sn.run})
    else
      Resolution(Unavailable, NoCounts, NoRun, consumed)
  }

  // REQUIRED property (QF2): a DIFFERENT run in the same session must NOT
  // justify a known cause. The mutant accepts it, so this lemma MUST fail.
  lemma M1_ForeignRunNotJustified(s: SessionId, runA: RunId, runB: RunId, consumed: set<RunId>)
    requires runA != runB
    ensures ResolveM1(RuntimeInterruption, Expected(s, runB),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])],
              consumed).cause == Unavailable
  { }
}
