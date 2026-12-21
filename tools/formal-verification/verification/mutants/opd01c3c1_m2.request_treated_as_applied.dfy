// ACT-CLINEMM-OPD-01-C3-C1 — ADVERSE CONTROL M2 (REQUEST TREATED AS APPLIED).
//
// Expected disposition: REJECTED. The mutation drops the winning APPLICATION
// correspondence (terminal `outcome == Applied`); a request-only or
// not-applied terminal record can then manufacture a known cause. If this
// control VERIFIES, the model does NOT require the terminal application fact
// and QF3 qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c3c1.terminal-application-authority.dfy"

module Opd01C3C1MutantM2 {
  import opened Opd01C3C1TerminalApplicationAuthority

  // THE MUTATION: drop the `outcome == Applied` application requirement.
  function ClassifyTerminalM2(t: Terminal): Cause {
    if t.status != AbortedStatus then Unavailable
    else if t.reason != StagnationReasonToken then Unavailable
    else StagnationExhausted
  }

  // REQUIRED property (QF3): a not-applied terminal outcome cannot establish a
  // known cause. The mutant accepts it, so this lemma MUST fail.
  lemma M2_RequestOnlyNoCause(sn: Snapshot)
    requires sn.terminal.outcome != Applied
    ensures ClassifyTerminalM2(sn.terminal) == Unavailable
  { }
}
