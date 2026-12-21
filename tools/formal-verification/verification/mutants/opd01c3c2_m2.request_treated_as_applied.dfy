// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M2 (REQUEST TREATED AS APPLIED).
// Expected disposition: REJECTED (QF3). Ignores the terminal OUTCOME fact so a
// request-only terminal (Requested / NotApplied) is classified as applied.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM2 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function ClassifyM2(t: Terminal): Cause {
    if t.status != AbortedStatus then Unavailable
    else if t.reason != StagnationReasonToken then Unavailable
    else StagnationExhausted
  }

  function ResolveM2(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then Resolution(OperatorInterruption, NoCounts, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoCounts, NoRun)
      case YesExpected(e) =>
        match UniqueForRun(snaps, e.session, e.run)
        case NoSnap => Resolution(Unavailable, NoCounts, NoRun)
        case YesSnap(sn) =>
          var c := ClassifyM2(sn.terminal);
          if c == Unavailable then Resolution(Unavailable, NoCounts, NoRun)
          else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else Resolution(Unavailable, NoCounts, NoRun)
  }

  // REQUIRED property (QF3): a request-only terminal (outcome Requested) must
  // be unavailable. The mutant returns a known cause, so this MUST fail.
  lemma M2_RequestOnlyUnavailable(s: SessionId, run: RunId)
    ensures ResolveM2(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Requested, StagnationReasonToken, NoEval), [])]).cause == Unavailable
  { }
}
