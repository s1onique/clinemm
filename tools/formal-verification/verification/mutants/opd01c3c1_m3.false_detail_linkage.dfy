// ACT-CLINEMM-OPD-01-C3-C1 — ADVERSE CONTROL M3 (FALSE DETAIL LINKAGE).
//
// Expected disposition: REJECTED. The mutation links the accounting detail by
// the evaluation key ALONE — it neither requires the request to belong to the
// SAME execution run nor requires the link to be UNIQUE. A request from a
// wrong run (or an ambiguous pair) then donates its counts to an unrelated
// application. If this control VERIFIES, the model does NOT require exact
// run + evaluation provenance and QF3 detail qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c3c1.terminal-application-authority.dfy"

module Opd01C3C1MutantM3 {
  import opened Opd01C3C1TerminalApplicationAuthority

  function FindLinkedAnyRun(requests: seq<Request>, e: EvalSeq): OptCounts
    decreases |requests|
  {
    if |requests| == 0 then NoCounts
    else
      var last := requests[|requests| - 1];
      if last.evalSeq == e then YesCounts(last.counts)
      else FindLinkedAnyRun(requests[..|requests| - 1], e)
  }

  // THE MUTATION: match by evaluation only (no run check, no uniqueness).
  function LinkedDetailM3(sn: Snapshot): OptCounts {
    match sn.terminal.evalSeq
    case NoEval => NoCounts
    case YesEval(e) =>
      if sn.terminal.outcome != Applied then NoCounts
      else FindLinkedAnyRun(sn.requests, e)
  }

  // REQUIRED property (QF3): a request of a DIFFERENT run must not donate its
  // accounting. The mutant donates it, so this lemma MUST fail.
  lemma M3_WrongRunLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.evalSeq == e && r1.run != sn.run
    ensures LinkedDetailM3(sn) == NoCounts
  { }

  // REQUIRED property (QF3): an ambiguous pair (two requests for the same
  // evaluation) must omit the detail. The mutant donates one, so this MUST fail.
  lemma M3_AmbiguousLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request, r2: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1, r2]
    requires r1.run == sn.run && r1.evalSeq == e
    requires r2.run == sn.run && r2.evalSeq == e
    ensures LinkedDetailM3(sn) == NoCounts
  { }
}
