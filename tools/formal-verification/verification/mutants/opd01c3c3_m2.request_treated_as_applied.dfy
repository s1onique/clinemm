// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M2 (REQUEST TREATED AS APPLIED).
// Expected disposition: REJECTED (QF3). Ignores the terminal OUTCOME fact.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM2 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function ClassifyM2(t: Terminal): Cause {
    if t.status != AbortedStatus then Unavailable
    else if t.reason != StagnationReasonToken then Unavailable
    else StagnationExhausted
  }

  function ResolveM2(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoDetail, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoDetail, NoRun)
      case YesExpected(e) =>
        match UniqueForRun(snaps, e.session, e.run)
        case NoSnap => Resolution(Unavailable, NoDetail, NoRun)
        case YesSnap(sn) =>
          var c := ClassifyM2(sn.terminal);
          if c == Unavailable then Resolution(Unavailable, NoDetail, NoRun)
          else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else Resolution(Unavailable, NoDetail, NoRun)
  }

  lemma M2_RequestOnlyUnavailable(s: SessionId, run: RunId)
    ensures ResolveM2(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Requested, StagnationReasonToken, NoEval), [])]).cause == Unavailable
  { }
}
