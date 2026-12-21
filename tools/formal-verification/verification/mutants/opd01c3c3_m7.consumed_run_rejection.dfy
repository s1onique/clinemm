// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M7 (REINTRODUCED CONSUMED-RUN
// REJECTION). Expected disposition: REJECTED (QF4a). Reintroduces the C3-C1
// consumed-set cache that production does NOT have.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM7 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function ResolveM7(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, consumed: set<RunId>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoDetail, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoDetail, NoRun)
      case YesExpected(e) =>
        match UniqueForRun(snaps, e.session, e.run)
        case NoSnap => Resolution(Unavailable, NoDetail, NoRun)
        case YesSnap(sn) =>
          if sn.run in consumed then Resolution(Unavailable, NoDetail, NoRun)
          else
            var c := ClassifyTerminal(sn.terminal);
            if c == Unavailable then Resolution(Unavailable, NoDetail, NoRun)
            else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else Resolution(Unavailable, NoDetail, NoRun)
  }

  lemma M7_RepeatedResolveSameCause(s: SessionId, run: RunId)
    ensures ResolveM7(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])],
              {run}).cause == StagnationExhausted
  { }
}
