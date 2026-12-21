// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M10 (ONE INVALID SCALAR DISCARDS
// VALID LINKED SIBLINGS). Expected disposition: REJECTED (QF3/QF5 W2a). Reverts
// the fieldwise projection to C3-C2's all-or-nothing CountsComplete gate.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM10 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function FindLinkedM10(requests: seq<Request>, run: RunId, e: EvalSeq): OptDetail
    decreases |requests|
  {
    if |requests| == 0 then NoDetail
    else
      var last := requests[|requests| - 1];
      if last.run == run && last.evalSeq == e then
        (if CountsComplete(last.counts) then YesDetail(Project(last.counts)) else NoDetail)
      else FindLinkedM10(requests[..|requests| - 1], run, e)
  }

  function LinkedDetailM10(sn: Snapshot): OptDetail {
    match sn.terminal.evalSeq
    case NoEval => NoDetail
    case YesEval(e) =>
      if sn.terminal.outcome != Applied then NoDetail
      else if CountLinked(sn.requests, sn.run, e) == 1 then FindLinkedM10(sn.requests, sn.run, e)
      else NoDetail
  }

  // REQUIRED property (QF3/QF5 W2a): a malformed scalar omits ONLY that field;
  // valid siblings survive. The mutant discards the WHOLE detail, so this MUST fail.
  lemma M10_MalformedFieldValidSiblingsSurvive(s: SessionId, run: RunId, e: EvalSeq)
    ensures var c := Counts(Malformed, Valid(5), Valid(2), Valid(2), Valid(3), Valid(4));
            LinkedDetailM10(Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(e)),
              [Request(run, e, c)])) == YesDetail(Project(c))
  { }
}
