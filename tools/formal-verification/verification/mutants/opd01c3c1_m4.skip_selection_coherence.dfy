// ACT-CLINEMM-OPD-01-C3-C1 — ADVERSE CONTROL M4 (SKIP SELECTION COHERENCE).
//
// Expected disposition: REJECTED. The mutation projects the reason cause
// across an INCOMPATIBLE publication (it ignores the seq that selected the
// phase), so a mismatched secondary state lends its cause. If this control
// VERIFIES, the model does NOT require selected-publication coherence and QF7
// qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c3c1.terminal-application-authority.dfy"

module Opd01C3C1MutantM4 {
  import opened Opd01C3C1TerminalApplicationAuthority

  // THE MUTATION: ignore the selected-publication seq mismatch.
  function PresentM4(selectedSeq: Seq, reasonSeq: Seq, cause: Cause): Cause {
    cause
  }

  // REQUIRED property (QF7): a mismatched publication seq must degrade the
  // reason to unavailable. The mutant keeps the cause, so this MUST fail.
  lemma M4_MismatchedSeqDegrades(s1: Seq, s2: Seq, cause: Cause)
    requires s1 != s2
    ensures PresentM4(s1, s2, cause) == Unavailable
  { }
}
