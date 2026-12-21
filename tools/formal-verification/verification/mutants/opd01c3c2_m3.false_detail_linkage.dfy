// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M3 (WRONG-EVALUATION / NONUNIQUE
// DETAIL ACCEPTED). Expected disposition: REJECTED (QF3). Links detail by RUN
// only, ignoring the applied evaluation identity and uniqueness.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM3 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function FindLinkedM3(requests: seq<Request>, run: RunId): OptCounts
    decreases |requests|
  {
    if |requests| == 0 then NoCounts
    else
      var last := requests[|requests| - 1];
      if last.run == run then
        (if CountsValid(last.counts) then YesCounts(last.counts) else NoCounts)
      else FindLinkedM3(requests[..|requests| - 1], run)
  }

  function LinkedDetailM3(sn: Snapshot): OptCounts {
    if sn.terminal.outcome != Applied then NoCounts
    else FindLinkedM3(sn.requests, sn.run)
  }

  // REQUIRED property (QF3): a request carrying a DIFFERENT evaluation must not
  // donate detail. The mutant donates it, so this MUST fail.
  lemma M3_WrongEvalLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.run == sn.run && r1.evalSeq != e
    ensures LinkedDetailM3(sn) == NoCounts
  { }
}
