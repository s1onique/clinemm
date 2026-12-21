// ACT-CLINEMM-OPD-01-C3-C1 — SUCCESSOR terminal-application authority model.
//
// A BOUNDED abstract model of the C2/C3 repaired diagnostic attribution seam.
// It replaces the weaker C1 model (opd01c1.pause-occurrence-authority.dfy),
// which modeled a session-latest snapshot lookup without an independently
// supplied expected occurrence nor the terminal APPLICATION fact.
//
// SOURCE CORRESPONDENCE (see opd01c3c1.formal-verify.ts):
//   Cause                 <- @shared/pause-reason.ts PauseCauseCode
//   Terminal.status       <- run_terminated.status ("aborted" = AbortedStatus)
//   Terminal.outcome      <- run_terminated.stagnationTerminalOutcome
//   Terminal.reason       <- run_terminated.stopReason
//   Terminal.evalSeq      <- run_terminated.stagnationTerminalEvaluationSeq
//   Request(run,eval,..)  <- run_abort_requested payload + its OWN run identity
//   Expected(session,run) <- independently established accepted occurrence
//   ClassifyTerminal      <- classifyPauseCauseFromAppliedTerminalOutcome
//   LinkedDetail          <- linkedRequestPayload + buildAppliedStopDetail
//   UniqueForRun          <- uniqueSnapshotForOccurrence (exact run + unique)
//   Resolve               <- resolvePauseCauseForWriter
//   Present               <- pauseReasonPresentation coherence (seq match)
//   Step                  <- TurnStateTracker + resume panel + Q5 release
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Adversarial mutants live in
// verification/mutants/opd01c3c1_m*.dfy and are EXPECTED to fail.

module Opd01C3C1TerminalApplicationAuthority {

  type SessionId = nat
  type RunId = nat
  type Seq = nat
  type EvalSeq = nat

  const AbortedStatus: nat := 1
  const StagnationReasonToken: nat := 4

  datatype Cause = OperatorInterruption | StagnationExhausted | Unavailable
  datatype Writer = OperatorCancel | RuntimeInterruption | OtherWriter
  datatype TerminalOutcome = Requested | Applied | NotApplied
  datatype OptEval = NoEval | YesEval(e: EvalSeq)
  datatype OptRun = NoRun | YesRun(r: RunId)
  datatype Phase = Streaming | Resumable | Completed

  datatype Counts = Counts(
    finalUnproductiveRounds: nat,
    unproductiveRoundThreshold: nat,
    episodeCharged: nat,
    episodeLimit: nat,
    runCharged: nat,
    runLimit: nat
  )

  const StagnationCounts: Counts := Counts(5, 5, 2, 2, 3, 4)

  datatype Request = Request(run: RunId, evalSeq: EvalSeq, counts: Counts)

  datatype Terminal = Terminal(
    status: nat,
    outcome: TerminalOutcome,
    reason: nat,
    evalSeq: OptEval
  )

  datatype OptCounts = NoCounts | YesCounts(c: Counts)

  datatype Snapshot = Snapshot(
    session: SessionId,
    run: RunId,
    terminal: Terminal,
    requests: seq<Request>
  )

  datatype OptSnapshot = NoSnap | YesSnap(s: Snapshot)

  datatype Expected = Expected(session: SessionId, run: RunId)

  datatype Resolution = Resolution(
    cause: Cause,
    detail: OptCounts,
    sourceOccurrence: OptRun,
    consumed: set<RunId>
  )

  datatype ExecOutcome = ExecOutcome(
    nextPhase: Phase,
    resumeEligible: bool,
    resumeDispatched: bool,
    cause: Cause,
    detail: OptCounts
  )

  // ---------------------------------------------------------------------
  // 1. Occurrence selection — the EXPECTED (session, run) is supplied
  //    independently by the accepted transition. Admission requires exactly
  //    ONE retained snapshot carrying that session AND that run as its OWN
  //    identity. Zero and ambiguous matches both fail closed.
  // ---------------------------------------------------------------------
  function CountForRun(snaps: seq<Snapshot>, s: SessionId, r: RunId): nat
    decreases |snaps|
  {
    if |snaps| == 0 then 0
    else
      var last := snaps[|snaps| - 1];
      (if last.session == s && last.run == r then 1 else 0) + CountForRun(snaps[..|snaps| - 1], s, r)
  }

  function FindForRun(snaps: seq<Snapshot>, s: SessionId, r: RunId): OptSnapshot
    decreases |snaps|
  {
    if |snaps| == 0 then NoSnap
    else
      var last := snaps[|snaps| - 1];
      if last.session == s && last.run == r then YesSnap(last)
      else FindForRun(snaps[..|snaps| - 1], s, r)
  }

  function UniqueForRun(snaps: seq<Snapshot>, s: SessionId, r: RunId): OptSnapshot {
    if CountForRun(snaps, s, r) == 1 then FindForRun(snaps, s, r) else NoSnap
  }

  lemma FindForRun_Match(snaps: seq<Snapshot>, s: SessionId, r: RunId)
    ensures FindForRun(snaps, s, r).YesSnap? ==>
            FindForRun(snaps, s, r).s.session == s &&
            FindForRun(snaps, s, r).s.run == r
    decreases |snaps|
  {
    if |snaps| > 0 {
      var last := snaps[|snaps| - 1];
      if last.session == s && last.run == r {
      } else {
        FindForRun_Match(snaps[..|snaps| - 1], s, r);
      }
    }
  }

  lemma CountPos_ImpliesFound(snaps: seq<Snapshot>, s: SessionId, r: RunId)
    ensures CountForRun(snaps, s, r) > 0 ==> FindForRun(snaps, s, r).YesSnap?
    decreases |snaps|
  {
    if |snaps| > 0 {
      var last := snaps[|snaps| - 1];
      if last.session == s && last.run == r {
      } else {
        CountPos_ImpliesFound(snaps[..|snaps| - 1], s, r);
      }
    }
  }

  lemma UniqueForRun_Identity(snaps: seq<Snapshot>, s: SessionId, r: RunId)
    ensures UniqueForRun(snaps, s, r).YesSnap? ==>
            UniqueForRun(snaps, s, r).s.session == s &&
            UniqueForRun(snaps, s, r).s.run == r
  {
    if CountForRun(snaps, s, r) == 1 {
      assert UniqueForRun(snaps, s, r) == FindForRun(snaps, s, r);
      CountPos_ImpliesFound(snaps, s, r);
      FindForRun_Match(snaps, s, r);
    }
  }

  // ---------------------------------------------------------------------
  // 2. Classify the cause from the terminal APPLICATION record only. The
  //    application fact (outcome == Applied), the aborted terminal status
  //    and the canonical stagnation reason are ALL required.
  // ---------------------------------------------------------------------
  function ClassifyTerminal(t: Terminal): Cause {
    if t.status != AbortedStatus then Unavailable
    else if t.outcome != Applied then Unavailable
    else if t.reason != StagnationReasonToken then Unavailable
    else StagnationExhausted
  }

  // ---------------------------------------------------------------------
  // 3. Detail linkage — bounded accounting may be donated ONLY by a request
  //    record of the SAME run that CARRIES the SAME applied evaluation seq,
  //    and only when that link is UNIQUE. A request for another run or
  //    another evaluation donates nothing; a missing request omits the
  //    detail while the headline stays independently known.
  // ---------------------------------------------------------------------
  function CountLinked(requests: seq<Request>, run: RunId, e: EvalSeq): nat
    decreases |requests|
  {
    if |requests| == 0 then 0
    else
      var last := requests[|requests| - 1];
      (if last.run == run && last.evalSeq == e then 1 else 0) + CountLinked(requests[..|requests| - 1], run, e)
  }

  function FindLinked(requests: seq<Request>, run: RunId, e: EvalSeq): OptCounts
    decreases |requests|
  {
    if |requests| == 0 then NoCounts
    else
      var last := requests[|requests| - 1];
      if last.run == run && last.evalSeq == e then YesCounts(last.counts)
      else FindLinked(requests[..|requests| - 1], run, e)
  }

  function LinkedDetail(sn: Snapshot): OptCounts {
    match sn.terminal.evalSeq
    case NoEval => NoCounts
    case YesEval(e) =>
      if sn.terminal.outcome != Applied then NoCounts
      else if CountLinked(sn.requests, sn.run, e) == 1 then FindLinked(sn.requests, sn.run, e)
      else NoCounts
  }

  // ---------------------------------------------------------------------
  // 4. Resolution kernel — the committed writer identity is conclusive on
  //    its own for an accepted operator interruption; a runtime interruption
  //    requires the exact APPLIED terminal outcome of the EXPECTED occurrence,
  //    admitted only when that occurrence is uniquely bound, not consumed by
  //    a prior committed pause, and establishes a known cause.
  // ---------------------------------------------------------------------
  function Resolve(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoCounts, NoRun, consumed)
    else if writer == RuntimeInterruption then
      match UniqueForRun(snaps, exp.session, exp.run)
      case NoSnap => Resolution(Unavailable, NoCounts, NoRun, consumed)
      case YesSnap(sn) =>
        if sn.run in consumed then
          Resolution(Unavailable, NoCounts, NoRun, consumed)
        else
          var c := ClassifyTerminal(sn.terminal);
          if c == Unavailable then
            Resolution(Unavailable, NoCounts, NoRun, consumed)
          else
            Resolution(c, LinkedDetail(sn), YesRun(sn.run), consumed + {sn.run})
    else
      Resolution(Unavailable, NoCounts, NoRun, consumed)
  }

  // ---------------------------------------------------------------------
  // QF1 — Known-cause soundness. A known current cause comes ONLY from an
  // accepted operator interruption OR from the exact APPLIED terminal
  // outcome of the independently EXPECTED occurrence, and the cause equals
  // the reason that applied outcome supports.
  // ---------------------------------------------------------------------
  lemma QF1_KnownCauseSoundness(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>)
    ensures Resolve(writer, exp, snaps, consumed).cause != Unavailable ==>
      (writer == OperatorCancel ||
        (Resolve(writer, exp, snaps, consumed).sourceOccurrence.YesRun? &&
         UniqueForRun(snaps, exp.session, exp.run).YesSnap? &&
         UniqueForRun(snaps, exp.session, exp.run).s.session == exp.session &&
         UniqueForRun(snaps, exp.session, exp.run).s.run == exp.run &&
         UniqueForRun(snaps, exp.session, exp.run).s.run == Resolve(writer, exp, snaps, consumed).sourceOccurrence.r &&
         UniqueForRun(snaps, exp.session, exp.run).s.terminal.outcome == Applied &&
         ClassifyTerminal(UniqueForRun(snaps, exp.session, exp.run).s.terminal) == Resolve(writer, exp, snaps, consumed).cause))
  {
    UniqueForRun_Identity(snaps, exp.session, exp.run);
  }

  // ---------------------------------------------------------------------
  // QF2 — Occurrence isolation. A different task/session/run/application
  // cannot justify a known cause — not even inside the same session with
  // unconsumed retained history.
  // ---------------------------------------------------------------------
  lemma QF2_MissingExpectedOccurrenceUnavailable(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>)
    requires writer == RuntimeInterruption
    requires UniqueForRun(snaps, exp.session, exp.run).NoSnap?
    ensures Resolve(writer, exp, snaps, consumed).cause == Unavailable
  { }

  lemma QF2_ForeignRunDoesNotJustify(s: SessionId, runA: RunId, runB: RunId, consumed: set<RunId>)
    requires runA != runB
    ensures Resolve(RuntimeInterruption, Expected(s, runB),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])],
              consumed).cause == Unavailable
  {
    assert CountForRun([Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])], s, runB) == 0;
  }

  // ---------------------------------------------------------------------
  // QF3 — Application integrity + exact detail provenance. A request-only,
  // a not-applied or a non-aborted terminal outcome cannot establish a
  // known cause; detail requires a UNIQUE request of the SAME run AND the
  // SAME evaluation (no wrong-run / wrong-evaluation / ambiguous donation).
  // ---------------------------------------------------------------------
  lemma QF3_NonAppliedTerminalUnavailable(sn: Snapshot)
    requires sn.terminal.outcome != Applied
    ensures ClassifyTerminal(sn.terminal) == Unavailable
  { }

  lemma QF3_WrongStatusUnavailable(sn: Snapshot)
    requires sn.terminal.status != AbortedStatus
    ensures ClassifyTerminal(sn.terminal) == Unavailable
  { }

  lemma QF3_AmbiguousLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request, r2: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1, r2]
    requires r1.run == sn.run && r1.evalSeq == e
    requires r2.run == sn.run && r2.evalSeq == e
    ensures LinkedDetail(sn) == NoCounts
  {
    assert sn.terminal.evalSeq == YesEval(e);
    assert CountLinked([r1], sn.run, e) == 1;
    assert CountLinked([r1, r2], sn.run, e) == 1 + CountLinked([r1], sn.run, e);
    assert CountLinked([r1, r2], sn.run, e) == 2;
  }

  lemma QF3_WrongRunLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.evalSeq == e && r1.run != sn.run
    ensures LinkedDetail(sn) == NoCounts
  {
    assert sn.terminal.evalSeq == YesEval(e);
    assert CountLinked([r1], sn.run, e) == 0;
  }

  lemma QF3_WrongEvalLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.run == sn.run && r1.evalSeq != e
    ensures LinkedDetail(sn) == NoCounts
  {
    assert sn.terminal.evalSeq == YesEval(e);
    assert CountLinked([r1], sn.run, e) == 0;
  }

  // ---------------------------------------------------------------------
  // QF4 — Stateful consumption / supersession. A committed pause consumes
  // its source occurrence, so a later transition cannot reuse it; an
  // ambiguous duplicate (two snapshots claiming the same occurrence) fails
  // closed instead of choosing one. Both preserve fail-closed authority.
  // ---------------------------------------------------------------------
  lemma QF4_ConsumedOccurrenceUnavailable(s: SessionId, run: RunId, cond: set<RunId>)
    requires run in cond
    ensures Resolve(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])],
              cond).cause == Unavailable
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])], s, run) == 1;
  }

  lemma QF4_AmbiguousDuplicateUnavailable(s: SessionId, run: RunId, cond: set<RunId>)
    ensures Resolve(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []),
               Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])],
              cond).cause == Unavailable
  {
    var a := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []);
    var b := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []);
    assert CountForRun([a], s, run) == 1;
    assert CountForRun([a, b], s, run) == 1 + CountForRun([a], s, run);
    assert CountForRun([a, b], s, run) == 2;
  }

  // ---------------------------------------------------------------------
  // QF5 — Fail-closed unknown with independent headline. Missing or
  // ambiguous identity is unavailable; a missing/mismatched detail omits
  // the counts while the independently established headline is preserved.
  // ---------------------------------------------------------------------
  lemma QF5_NoSnapshotUnavailable(writer: Writer, exp: Expected, consumed: set<RunId>)
    requires writer == RuntimeInterruption
    ensures Resolve(writer, exp, [], consumed).cause == Unavailable
  { }

  lemma QF5_DetailOmissionKeepsHeadline(s: SessionId, run: RunId, cond: set<RunId>)
    requires run !in cond
    ensures Resolve(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])],
              cond).cause == StagnationExhausted
    ensures Resolve(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])],
              cond).detail == NoCounts
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])], s, run) == 1;
    assert CountLinked([], run, 11) == 0;
  }

  // ---------------------------------------------------------------------
  // QF6 — Positive preservation (non-vacuity). An unambiguous applied
  // stagnation stop projects a KNOWN cause + linked accounting; an accepted
  // operator writer projects a known manual cause. NOT always-unavailable.
  // ---------------------------------------------------------------------
  lemma QF6_StagnationPositive(s: SessionId, run: RunId, cond: set<RunId>)
    requires run !in cond
    ensures Resolve(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])],
              cond).cause == StagnationExhausted
    ensures Resolve(RuntimeInterruption, Expected(s, run),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])],
              cond).detail == YesCounts(StagnationCounts)
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])], s, run) == 1;
    assert CountLinked([Request(run, 11, StagnationCounts)], run, 11) == 1;
  }

  lemma QF6_OperatorPositive(s: SessionId, snaps: seq<Snapshot>, cond: set<RunId>)
    ensures Resolve(OperatorCancel, Expected(s, 0), snaps, cond).cause == OperatorInterruption
  { }

  // ---------------------------------------------------------------------
  // QF7 — Selected-publication coherence and surface agreement. A reason is
  // projected ONLY when the publication that selected the phase and the
  // reason describe the SAME publication (same stamped seq). Both operator
  // surfaces apply the SAME coherence projection, so they cannot disagree.
  // A non-resumable phase is never labeled paused.
  // ---------------------------------------------------------------------
  function Present(selectedSeq: Seq, reasonSeq: Seq, cause: Cause): Cause {
    if selectedSeq == reasonSeq then cause else Unavailable
  }

  function LabelOf(c: Cause): nat {
    match c
    case OperatorInterruption => 1
    case StagnationExhausted => 2
    case Unavailable => 3
  }

  function TaskHeaderLabel(selectedSeq: Seq, reasonSeq: Seq, cause: Cause): nat {
    LabelOf(Present(selectedSeq, reasonSeq, cause))
  }

  function ResumePanelLabel(selectedSeq: Seq, reasonSeq: Seq, cause: Cause): nat {
    LabelOf(Present(selectedSeq, reasonSeq, cause))
  }

  function IsPausedLabeled(phase: Phase): bool { phase == Resumable }

  lemma QF7_MatchingSeqProjects(sq: Seq, cause: Cause)
    ensures Present(sq, sq, cause) == cause
  { }

  lemma QF7_MismatchedSeqDegrades(s1: Seq, s2: Seq, cause: Cause)
    requires s1 != s2
    ensures Present(s1, s2, cause) == Unavailable
  { }

  lemma QF7_BothSurfacesAgree(s1: Seq, s2: Seq, cause: Cause)
    ensures TaskHeaderLabel(s1, s2, cause) == ResumePanelLabel(s1, s2, cause)
  { }

  lemma QF7_NonResumableNotPaused(phase: Phase)
    requires phase != Resumable
    ensures !IsPausedLabeled(phase)
  { }

  // ---------------------------------------------------------------------
  // QF9 — Diagnostic non-interference (RELATIONAL). The lifecycle effects
  // (next phase, resume eligibility, resume dispatch) depend ONLY on the
  // legitimate lifecycle inputs (phase, resume request) and NEVER on which
  // diagnostic evidence was available. Two executions with equal lifecycle
  // inputs and differing diagnostic evidence produce IDENTICAL lifecycle
  // outcomes; only the diagnostic cause/detail may differ.
  // ---------------------------------------------------------------------
  function LifecycleNext(phase: Phase, resumeRequested: bool): Phase {
    if resumeRequested && phase == Resumable then Streaming else phase
  }

  function ResumeEligibleOf(phase: Phase): bool { phase == Resumable }

  function ResumeDispatch(phase: Phase, resumeRequested: bool): bool {
    resumeRequested && phase == Resumable
  }

  function Step(writer: Writer, exp: Expected, snaps: seq<Snapshot>, consumed: set<RunId>, phase: Phase, resumeRequested: bool): ExecOutcome {
    var r := Resolve(writer, exp, snaps, consumed);
    ExecOutcome(
      LifecycleNext(phase, resumeRequested),
      ResumeEligibleOf(phase),
      ResumeDispatch(phase, resumeRequested),
      r.cause,
      r.detail
    )
  }

  lemma QF9_NonInterference(writer: Writer, exp: Expected, snaps1: seq<Snapshot>, snaps2: seq<Snapshot>, consumed: set<RunId>, phase: Phase, resumeRequested: bool)
    ensures Step(writer, exp, snaps1, consumed, phase, resumeRequested).nextPhase ==
            Step(writer, exp, snaps2, consumed, phase, resumeRequested).nextPhase
    ensures Step(writer, exp, snaps1, consumed, phase, resumeRequested).resumeEligible ==
            Step(writer, exp, snaps2, consumed, phase, resumeRequested).resumeEligible
    ensures Step(writer, exp, snaps1, consumed, phase, resumeRequested).resumeDispatched ==
            Step(writer, exp, snaps2, consumed, phase, resumeRequested).resumeDispatched
  { }
}
