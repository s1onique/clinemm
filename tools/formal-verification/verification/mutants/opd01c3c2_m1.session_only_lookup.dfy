// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M1 (SESSION-ONLY / LATEST LOOKUP).
// Expected disposition: REJECTED (QF1/QF2). Ignores the independently EXPECTED
// occurrence and resolves by the latest snapshot for the session.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM1 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function LatestForSession(snaps: seq<Snapshot>, s: SessionId): OptSnapshot
    decreases |snaps|
  {
    if |snaps| == 0 then NoSnap
    else
      var last := snaps[|snaps| - 1];
      if last.session == s then YesSnap(last)
      else LatestForSession(snaps[..|snaps| - 1], s)
  }

  function ResolveM1(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoCounts, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoCounts, NoRun)
      case YesExpected(e) =>
        match LatestForSession(snaps, e.session)
        case NoSnap => Resolution(Unavailable, NoCounts, NoRun)
        case YesSnap(sn) =>
          var c := ClassifyTerminal(sn.terminal);
          if c == Unavailable then Resolution(Unavailable, NoCounts, NoRun)
          else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else Resolution(Unavailable, NoCounts, NoRun)
  }

  // REQUIRED property (QF2): a DIFFERENT run in the same session must NOT
  // justify a known cause. The mutant accepts it, so this lemma MUST fail.
  lemma M1_ForeignRunNotJustified(s: SessionId, runA: RunId, runB: RunId)
    requires runA != runB
    ensures ResolveM1(RuntimeInterruption, YesExpected(Expected(s, runB)),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])]).cause == Unavailable
  { }
}
