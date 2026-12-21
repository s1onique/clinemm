// ACT-CLINEMM-OPD-01-C3-C2 — ADVERSE CONTROL M4 (BYPASS SELECTION COHERENCE).
// Expected disposition: REJECTED (QF7). Ignores the stamped identity match
// (seq/taskId/epoch) when projecting the selected publication's cause.
include "../opd01c3c2.terminal-application-authority.dfy"

module Opd01C3C2MutantM4 {
  import opened Opd01C3C2TerminalApplicationAuthority

  function SelectedCauseM4(phase: Phase, stateSeq: Seq, stateTaskId: TaskId, stateEpoch: Epoch, reason: OptReasonProj): Cause {
    if phase != Resumable then Unavailable
    else match reason
      case NoReason => Unavailable
      case YesReason(r) => r.cause
  }

  // REQUIRED property (QF7): a mismatched seq must degrade to unavailable.
  // The mutant projects the cause regardless, so this MUST fail.
  lemma M4_MismatchedSeqDegrades(sq1: Seq, sq2: Seq, t: TaskId, ep: Epoch, cause: Cause)
    requires sq1 != sq2
    ensures SelectedCauseM4(Resumable, sq1, t, ep, YesReason(ReasonProj(cause, sq2, t, ep))) == Unavailable
  { }
}
