// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M3 (WRONG-EVALUATION DETAIL).
// Expected disposition: REJECTED (QF3). Links detail by RUN only, ignoring the
// applied evaluation identity and uniqueness.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM3 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function FindLinkedM3(requests: seq<Request>, run: RunId): OptDetail
    decreases |requests|
  {
    if |requests| == 0 then NoDetail
    else
      var last := requests[|requests| - 1];
      if last.run == run then YesDetail(Project(last.counts))
      else FindLinkedM3(requests[..|requests| - 1], run)
  }

  function LinkedDetailM3(sn: Snapshot): OptDetail {
    if sn.terminal.outcome != Applied then NoDetail
    else FindLinkedM3(sn.requests, sn.run)
  }

  lemma M3_WrongEvalLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.run == sn.run && r1.evalSeq != e
    ensures LinkedDetailM3(sn) == NoDetail
  { }
}
