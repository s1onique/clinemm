// ACT-CLINEMM-OPD-01-C1 — ADVERSE CONTROL M1 (SESSION-ONLY LOOKUP).
//
// Expected disposition: REJECTED. The mutation drops the occurrence-consumption
// check and resolves by the session-only latest snapshot — exactly the
// incumbent defect. If this control VERIFIES, the model does NOT isolate
// occurrences and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../opd01c1.pause-occurrence-authority.dfy"

module Opd01C1MutantM1 {
  import opened Opd01C1PauseOccurrenceAuthority

  // THE MUTATION: the `consumed` set is ignored (session-only latest lookup).
  function ResolveM1(
    writer: Writer, s: SessionId, snaps: seq<Snapshot>, consumed: set<RunId>
  ): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoRun, consumed)
    else if writer == RuntimeInterruption then
      match LatestForSession(snaps, s)
      case NoSnap => Resolution(Unavailable, NoRun, consumed)
      case YesSnap(sn) =>
        var c := Classify(sn.evidence);
        if c == Unavailable then
          Resolution(Unavailable, NoRun, consumed)
        else
          Resolution(c, YesRun(sn.run), consumed + {sn.run})
    else
      Resolution(Unavailable, NoRun, consumed)
  }

  // REQUIRED property (F4): a consumed occurrence must NOT be re-used.
  // The mutant re-uses it, so this lemma MUST fail to verify.
  lemma M1_ConsumptionPreventsReuse(s: SessionId, run: RunId, consumed: set<RunId>)
    ensures ResolveM1(
              RuntimeInterruption, s,
              [Snapshot(s, run, Applied(run, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              consumed + {run}
            ).cause == Unavailable
  { }
}
