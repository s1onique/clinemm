// ACT-CLINEMM-OPD-01-C3-C3 — ADVERSE CONTROL M6 (CAUSE CHANGES LIFECYCLE).
// Expected disposition: REJECTED (QF9). Makes resume eligibility depend on the
// diagnostic cause, breaking diagnostic non-interference.
include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C3MutantM6 {
  import opened Opd01C3C3TerminalApplicationAuthority

  function StepM6(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, phase: Phase, resumeRequested: bool): ExecOutcome {
    var r := Resolve(writer, exp, snaps);
    var eligible := phase == Resumable && r.cause != Unavailable;
    ExecOutcome(
      LifecycleNext(phase, resumeRequested),
      eligible,
      resumeRequested && eligible,
      r.cause,
      r.detail
    )
  }

  lemma M6_NonInterference(writer: Writer, exp: OptExpected, snaps1: seq<Snapshot>, snaps2: seq<Snapshot>, phase: Phase, resumeRequested: bool)
    ensures StepM6(writer, exp, snaps1, phase, resumeRequested).resumeEligible ==
            StepM6(writer, exp, snaps2, phase, resumeRequested).resumeEligible
  { }
}
