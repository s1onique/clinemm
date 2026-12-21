// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M7 (REINTRODUCED CONSUMED-RUN
// REJECTION). Expected disposition: REJECTED (QF4a). Reintroduces the C3-C1
// consumed-set cache that production does NOT have; a repeated resolution of
// the SAME accepted application becomes unavailable. This is the exact P0
// discrepancy discriminator.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM7 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function ResolveM7(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, consumed: set<RunId>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoCounts, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoCounts, NoRun)
      case YesExpected(e) =>
        match UniqueForRun(snaps, e.session, e.run)
        case NoSnap => Resolution(Unavailable, NoCounts, NoRun)
        case YesSnap(sn) =>
          if sn.run in consumed then Resolution(Unavailable, NoCounts, NoRun)
          else
            var c := ClassifyTerminal(sn.terminal);
            if c == Unavailable then Resolution(Unavailable, NoCounts, NoRun)
            else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else Resolution(Unavailable, NoCounts, NoRun)
  }

  // REQUIRED property (QF4a): re-resolving the SAME accepted application with
  // unchanged retained evidence must yield the SAME cause. The consumed cache
  // makes the second resolve unavailable, so this MUST fail.
  lemma M7_RepeatedResolveSameCause(s: SessionId, run: RunId)
    ensures ResolveM7(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])],
              {run}).cause == StagnationExhausted
  { }
}
