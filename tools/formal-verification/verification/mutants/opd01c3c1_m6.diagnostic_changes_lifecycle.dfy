// ACT-CLINEMM-OPD-01-C3-C1 — ADVERSE CONTROL M6 (DIAGNOSTIC ALTERS LIFECYCLE).
//
// Expected disposition: REJECTED. The mutation lets the diagnostic evidence
// change the incumbent lifecycle phase (a known stagnation cause forces the
// phase to Streaming), so availability of diagnostics changes the accepted
// lifecycle/resume decision. If this control VERIFIES, the model is NOT
// diagnostic non-interferent and QF9 qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c3c1.terminal-application-authority.dfy"

module Opd01C3C1MutantM6 {
  import opened Opd01C3C1TerminalApplicationAuthority

  // THE MUTATION: next phase depends on the diagnostic cause.
  function StepM6(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>, phase: Phase, resumeRequested: bool): ExecOutcome {
    var r := Resolve(writer, exp, snaps, consumed);
    ExecOutcome(
      if r.cause == StagnationExhausted then Streaming else LifecycleNext(phase, resumeRequested),
      ResumeEligibleOf(phase),
      ResumeDispatch(phase, resumeRequested),
      r.cause,
      r.detail
    )
  }

  // REQUIRED property (QF9): lifecycle outcome must be invariant under
  // differing diagnostic evidence with equal legitimate lifecycle inputs.
  // The mutant breaks it, so this MUST fail.
  lemma M6_NonInterference(writer: Writer, exp: Expected, snaps1: seq<Snapshot>, snaps2: seq<Snapshot>, consumed: set<RunId>, phase: Phase, resumeRequested: bool)
    ensures StepM6(writer, exp, snaps1, consumed, phase, resumeRequested).nextPhase ==
            StepM6(writer, exp, snaps2, consumed, phase, resumeRequested).nextPhase
  { }
}
