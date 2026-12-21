// ACT-CLINEMM-OPD-01-C3-C2 — CORRECTED SUCCESSOR terminal-application authority
// model. Replaces the C3-C1 model (opd01c3c1...) whose QF4 used a consumed-set
// that production does NOT have (P0 qualification-integrity mismatch, W1a RED).
//
// WHAT CHANGED vs C3-C1:
//   - Resolve has NO consumed set and NO claimedRuns/seenRuns. Production
//     (resolvePauseCauseForWriter) is a STATELESS exact-identity lookup over
//     the independently EXPECTED occurrence. Re-resolution of the same accepted
//     application with unchanged retained evidence is IDEMPOTENT (QF4a).
//   - The EXPECTED identity is an OptExpected so a MISSING identity is
//     representable (not simulated solely by an empty snapshot list).
//   - Application status and stop reason are SEPARATE fields; a request record
//     is never confused with the terminal application.
//   - Detail joins exact request run AND evaluation/application identity and
//     requires unique, coherent, VALID scalar fields; malformed/ambiguous
//     inputs omit the detail while preserving the independently known headline.
//   - The accepted-owner/transition/publication layer is modeled SEPARATELY
//     (Owner/Publication/Present), with sequential non-supersession of a
//     stale/foreign owner (QF4b) and publication clearance on phase change
//     (QF4c) — not folded into the pure resolver.
//   - Selection coherence is over phase + publication identity + stamp +
//     epoch/taskId, with absence/mismatch fallback (QF7).
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Adversarial mutants live in
// verification/mutants/opd01c3c2_m*.dfy and are EXPECTED to fail.

module Opd01C3C2TerminalApplicationAuthority {

  type SessionId = nat
  type RunId = nat
  type Seq = nat
  type EvalSeq = nat
  type TaskId = nat
  type Epoch = nat

  const AbortedStatus: nat := 1
  const StagnationReasonToken: nat := 4

  datatype Cause = OperatorInterruption | StagnationExhausted | Unavailable
  datatype Writer = OperatorCancel | RuntimeInterruption | OtherWriter
  datatype TerminalOutcome = Requested | Applied | NotApplied
  datatype OptEval = NoEval | YesEval(e: EvalSeq)
  datatype OptRun = NoRun | YesRun(r: RunId)
  datatype Phase = Streaming | Resumable | Completed

  // A scalar count field is either MALFORMED (absent, non-integral, negative,
  // non-finite) or a valid natural. Malformed fields never donate a value.
  datatype Scalar = Malformed | Valid(v: nat)

  datatype Counts = Counts(
    finalUnproductiveRounds: Scalar,
    unproductiveRoundThreshold: Scalar,
    episodeCharged: Scalar,
    episodeLimit: Scalar,
    runCharged: Scalar,
    runLimit: Scalar
  )

  const StagnationCounts: Counts := Counts(Valid(5), Valid(5), Valid(2), Valid(2), Valid(3), Valid(4))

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

  // The expected occurrence is supplied INDEPENDENTLY by the accepted
  // transition; it may be ABSENT (NoExpected) — that case is representable and
  // must fail closed, not be emulated by an empty snapshot list.
  datatype Expected = Expected(session: SessionId, run: RunId)
  datatype OptExpected = NoExpected | YesExpected(e: Expected)

  // Pure, stateless resolution: NO consumed set, NO cache.
  datatype Resolution = Resolution(
    cause: Cause,
    detail: OptCounts,
    sourceOccurrence: OptRun
  )

  // ---------------------------------------------------------------------
  // 1. Occurrence selection — the EXPECTED (session, run) is supplied
  //    independently. Admission requires exactly ONE retained snapshot
  //    carrying that session AND that run as its OWN identity. Zero and
  //    ambiguous matches both fail closed.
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
  //    and the canonical stagnation reason are ALL required and SEPARATE.
  // ---------------------------------------------------------------------
  function ClassifyTerminal(t: Terminal): Cause {
    if t.status != AbortedStatus then Unavailable
    else if t.outcome != Applied then Unavailable
    else if t.reason != StagnationReasonToken then Unavailable
    else StagnationExhausted
  }

  // ---------------------------------------------------------------------
  // 3. Detail linkage — bounded accounting may be donated ONLY by a UNIQUE
  //    request record of the SAME run that CARRIES the SAME applied
  //    evaluation seq AND whose six scalar fields are ALL Valid. A malformed
  //    field, another run, another evaluation or an ambiguous link omits the
  //    detail while the headline stays independently known.
  // ---------------------------------------------------------------------
  function CountsValid(c: Counts): bool {
    c.finalUnproductiveRounds.Valid? && c.unproductiveRoundThreshold.Valid? &&
    c.episodeCharged.Valid? && c.episodeLimit.Valid? &&
    c.runCharged.Valid? && c.runLimit.Valid?
  }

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
      if last.run == run && last.evalSeq == e then
        (if CountsValid(last.counts) then YesCounts(last.counts) else NoCounts)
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
  // 4. PURE RESOLVER — STATELESS exact lookup. No consumed set, no cache.
  //    An accepted operator interruption is conclusive on its own; a runtime
  //    interruption requires the exact APPLIED terminal outcome of the
  //    independently EXPECTED occurrence. A missing expected identity fails
  //    closed. Re-resolving the same accepted application is idempotent.
  // ---------------------------------------------------------------------
  function Resolve(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoCounts, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoCounts, NoRun)
      case YesExpected(e) =>
        match UniqueForRun(snaps, e.session, e.run)
        case NoSnap => Resolution(Unavailable, NoCounts, NoRun)
        case YesSnap(sn) =>
          var c := ClassifyTerminal(sn.terminal);
          if c == Unavailable then Resolution(Unavailable, NoCounts, NoRun)
          else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else
      Resolution(Unavailable, NoCounts, NoRun)
  }

  // ---------------------------------------------------------------------
  // 5. ACCEPTED-OWNER / TRANSITION / PUBLICATION LAYER — SEPARATE from the
  //    pure resolver. The authoritative OWNER identity is (taskId, epoch,
  //    runId) supplied at the transition boundary. Only the current owner may
  //    deposit a transition; a stale/foreign applicant is REJECTED and cannot
  //    change the publication. A lifecycle advance supersedes the owner. A
  //    deferred marker can be released only while it is the CURRENT marker.
  // ---------------------------------------------------------------------
  datatype Owner = Owner(taskId: TaskId, epoch: Epoch, runId: RunId)

  datatype Publication = Publication(
    stamp: Seq,
    phase: Phase,
    owner: Owner,
    cause: Cause,
    detail: OptCounts
  )

  // `deferred` is the runId of a deferred marker awaiting release, if any.
  datatype State = State(
    owner: Owner,
    phase: Phase,
    stamp: Seq,
    publication: Publication,
    deferred: OptRun
  )

  // A deposit by the CURRENT owner. A non-owner deposit is a no-op.
  function Deposit(st: State, applicant: Owner, writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, nextPhase: Phase): State {
    if applicant != st.owner then st
    else
      var r := Resolve(writer, exp, snaps);
      var cause := if nextPhase == Resumable then r.cause else Unavailable;
      var detail := if nextPhase == Resumable then r.detail else NoCounts;
      State(st.owner, nextPhase, st.stamp + 1,
        Publication(st.stamp + 1, nextPhase, st.owner, cause, detail), st.deferred)
  }

  // An accepted lifecycle advance — the owner is SUPERSEDED to `nextOwner`
  // (a new execution episode / epoch). The previous owner can no longer
  // deposit afterwards.
  function Advance(st: State, nextOwner: Owner, writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, nextPhase: Phase, nextDeferred: OptRun): State {
    var r := Resolve(writer, exp, snaps);
    var cause := if nextPhase == Resumable then r.cause else Unavailable;
    var detail := if nextPhase == Resumable then r.detail else NoCounts;
    State(nextOwner, nextPhase, st.stamp + 1,
      Publication(st.stamp + 1, nextPhase, nextOwner, cause, detail), nextDeferred)
  }

  // Release a deferred marker. Accepted ONLY when the applicant is the
  // current owner AND the marker is still the CURRENT deferred marker.
  // An obsolete (replaced) marker is rejected and changes nothing.
  function ReleaseDeferred(st: State, applicant: Owner, markerRun: RunId, writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): State {
    if applicant != st.owner then st
    else if st.deferred != YesRun(markerRun) then st
    else
      var r := Resolve(writer, exp, snaps);
      State(st.owner, Resumable, st.stamp + 1,
        Publication(st.stamp + 1, Resumable, st.owner, r.cause, r.detail), NoRun)
  }

  // ---------------------------------------------------------------------
  // 6. SELECTION / PRESENTATION COHERENCE (QF7). A published reason is
  //    projected ONLY when the selected state is RESUMABLE and the reason's
  //    OWN stamped identity (seq, taskId, epoch) matches the selected state's
  //    identity. Absence (NoReason) and any mismatch fall back to Unavailable.
  //    The two operator surfaces are distinct CONSUMERS of this projection.
  // ---------------------------------------------------------------------
  datatype ReasonProj = ReasonProj(cause: Cause, stamp: Seq, taskId: TaskId, epoch: Epoch)
  datatype OptReasonProj = NoReason | YesReason(r: ReasonProj)

  function SelectedCause(phase: Phase, stateSeq: Seq, stateTaskId: TaskId, stateEpoch: Epoch, reason: OptReasonProj): Cause {
    if phase != Resumable then Unavailable
    else match reason
      case NoReason => Unavailable
      case YesReason(r) =>
        if r.stamp == stateSeq && r.taskId == stateTaskId && r.epoch == stateEpoch then r.cause else Unavailable
  }

  function LabelOf(c: Cause): nat {
    match c
    case OperatorInterruption => 1
    case StagnationExhausted => 2
    case Unavailable => 3
  }

  function TaskHeaderLabel(phase: Phase, stateSeq: Seq, stateTaskId: TaskId, stateEpoch: Epoch, reason: OptReasonProj): nat {
    LabelOf(SelectedCause(phase, stateSeq, stateTaskId, stateEpoch, reason))
  }

  function ResumePanelLabel(phase: Phase, stateSeq: Seq, stateTaskId: TaskId, stateEpoch: Epoch, reason: OptReasonProj): nat {
    LabelOf(SelectedCause(phase, stateSeq, stateTaskId, stateEpoch, reason))
  }

  function IsPausedLabeled(phase: Phase): bool { phase == Resumable }

  // ---------------------------------------------------------------------
  // 7. LIFECYCLE (QF9). The lifecycle effects depend ONLY on legitimate
  //    lifecycle inputs (phase, resume request); they NEVER consult the
  //    diagnostic evidence.
  // ---------------------------------------------------------------------
  datatype ExecOutcome = ExecOutcome(
    nextPhase: Phase,
    resumeEligible: bool,
    resumeDispatched: bool,
    cause: Cause,
    detail: OptCounts
  )

  function LifecycleNext(phase: Phase, resumeRequested: bool): Phase {
    if resumeRequested && phase == Resumable then Streaming else phase
  }

  function ResumeEligibleOf(phase: Phase): bool { phase == Resumable }

  function ResumeDispatch(phase: Phase, resumeRequested: bool): bool { resumeRequested && phase == Resumable }

  function Step(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>, phase: Phase, resumeRequested: bool): ExecOutcome {
    var r := Resolve(writer, exp, snaps);
    ExecOutcome(
      LifecycleNext(phase, resumeRequested),
      ResumeEligibleOf(phase),
      ResumeDispatch(phase, resumeRequested),
      r.cause,
      r.detail
    )
  }

  // =====================================================================
  // PROOF OBLIGATIONS (QF1..QF9)
  // =====================================================================

  // QF1 — Known-cause soundness. A known current cause comes ONLY from an
  // accepted operator interruption OR from the exact APPLIED terminal outcome
  // of the independently EXPECTED occurrence.
  lemma QF1_KnownCauseSoundness(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    ensures Resolve(writer, exp, snaps).cause != Unavailable ==>
      (writer == OperatorCancel ||
        (exp.YesExpected? && Resolve(writer, exp, snaps).sourceOccurrence.YesRun? &&
         UniqueForRun(snaps, exp.e.session, exp.e.run).YesSnap? &&
         UniqueForRun(snaps, exp.e.session, exp.e.run).s.run == Resolve(writer, exp, snaps).sourceOccurrence.r &&
         UniqueForRun(snaps, exp.e.session, exp.e.run).s.terminal.outcome == Applied &&
         ClassifyTerminal(UniqueForRun(snaps, exp.e.session, exp.e.run).s.terminal) == Resolve(writer, exp, snaps).cause))
  {
  }

  // QF2 — Occurrence isolation. Missing expected identity is unavailable; a
  // different run in the SAME session (even with retained A) does not justify.
  lemma QF2_MissingExpectedUnavailable(writer: Writer, snaps: seq<Snapshot>)
    requires writer == RuntimeInterruption
    ensures Resolve(writer, NoExpected, snaps).cause == Unavailable
  { }

  lemma QF2_ForeignRunDoesNotJustify(s: SessionId, runA: RunId, runB: RunId)
    requires runA != runB
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, runB)),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])]).cause == Unavailable
  {
    assert CountForRun([Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])], s, runB) == 0;
  }

  // QF3 — Application integrity + exact detail provenance.
  lemma QF3_NonAppliedUnavailable(sn: Snapshot)
    requires sn.terminal.outcome != Applied
    ensures ClassifyTerminal(sn.terminal) == Unavailable
  { }

  lemma QF3_WrongStatusUnavailable(sn: Snapshot)
    requires sn.terminal.status != AbortedStatus
    ensures ClassifyTerminal(sn.terminal) == Unavailable
  { }

  lemma QF3_WrongReasonUnavailable(sn: Snapshot)
    requires sn.terminal.reason != StagnationReasonToken
    ensures ClassifyTerminal(sn.terminal) == Unavailable
  { }

  lemma QF3_RequestOnlyUnavailable(s: SessionId, run: RunId)
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Requested, StagnationReasonToken, NoEval), [])]).cause == Unavailable
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Requested, StagnationReasonToken, NoEval), [])], s, run) == 1;
  }

  lemma QF3_AmbiguousLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request, r2: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1, r2]
    requires r1.run == sn.run && r1.evalSeq == e
    requires r2.run == sn.run && r2.evalSeq == e
    ensures LinkedDetail(sn) == NoCounts
  {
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
    assert CountLinked([r1], sn.run, e) == 0;
  }

  lemma QF3_WrongEvalLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.run == sn.run && r1.evalSeq != e
    ensures LinkedDetail(sn) == NoCounts
  {
    assert CountLinked([r1], sn.run, e) == 0;
  }

  lemma QF3_MalformedCountsOmitDetail(s: SessionId, run: RunId, e: EvalSeq, c: Counts)
    requires !CountsValid(c)
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(e)), [Request(run, e, c)])]).detail == NoCounts
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(e)), [Request(run, e, c)])], s, run) == 1;
    assert CountLinked([Request(run, e, c)], run, e) == 1;
  }

  // QF4a — Idempotence of the same accepted application. Re-resolving the
  // same accepted application with UNCHANGED retained evidence yields the
  // SAME cause/detail (no consumed-cache behavior). A duplicate deposit of
  // the SAME application does NOT flip to unavailable just because it repeats.
  lemma QF4a_DuplicateDepositSameCause(st: State, w: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    ensures Deposit(st, st.owner, w, exp, snaps, Resumable).publication.cause == Resolve(w, exp, snaps).cause
    ensures Deposit(st, st.owner, w, exp, snaps, Resumable).publication.detail == Resolve(w, exp, snaps).detail
    ensures Deposit(Deposit(st, st.owner, w, exp, snaps, Resumable), st.owner, w, exp, snaps, Resumable).publication.cause ==
            Deposit(st, st.owner, w, exp, snaps, Resumable).publication.cause
  { }

  lemma QF4a_DuplicateDepositStaysKnown(st: State, s: SessionId, run: RunId)
    ensures Deposit(st, st.owner, RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], Resumable).publication.cause == StagnationExhausted
    ensures Deposit(Deposit(st, st.owner, RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], Resumable),
              st.owner, RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], Resumable).publication.cause == StagnationExhausted
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], s, run) == 1;
    assert CountLinked([Request(run, 11, StagnationCounts)], run, 11) == 1;
    assert CountsValid(StagnationCounts);
  }

  // QF4b — Supersession / stale-owner rejection. A deposit by a NON-current
  // owner is a no-op; a lifecycle advance supersedes the owner, after which
  // the previous owner's deposit cannot become the new publication. An
  // obsolete (replaced) deferred marker cannot be released.
  lemma QF4b_StaleOwnerRejected(st: State, applicant: Owner, w: Writer, exp: OptExpected, snaps: seq<Snapshot>, phase: Phase)
    requires applicant != st.owner
    ensures Deposit(st, applicant, w, exp, snaps, phase) == st
  { }

  lemma QF4b_SupersessionAndStaleRejection(st: State, ownerB: Owner, w: Writer, exp: OptExpected, snaps: seq<Snapshot>, phase: Phase, nextDeferred: OptRun)
    requires ownerB != st.owner
    ensures var stB := Advance(st, ownerB, w, exp, snaps, phase, nextDeferred);
            stB.owner == ownerB &&
            Deposit(stB, st.owner, RuntimeInterruption, exp, snaps, Resumable) == stB
  { }

  lemma QF4b_NewOwnerPublication(st: State, ownerB: Owner, w: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    ensures Advance(st, ownerB, w, exp, snaps, Resumable, NoRun).publication.cause == Resolve(w, exp, snaps).cause
    ensures Advance(st, ownerB, w, exp, snaps, Resumable, NoRun).publication.owner == ownerB
  { }

  lemma QF4b_ObsoleteDeferredRejected(st: State, markerRun: RunId, w: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    requires st.deferred != YesRun(markerRun)
    ensures ReleaseDeferred(st, st.owner, markerRun, w, exp, snaps) == st
  { }

  lemma QF4b_ReplacedDeferredMarkerRejected(st: State, ownerB: Owner, oldMarker: RunId, newMarker: RunId, w: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    requires oldMarker != newMarker
    ensures var stB := Advance(st, ownerB, w, exp, snaps, Streaming, YesRun(newMarker));
            ReleaseDeferred(stB, ownerB, oldMarker, w, exp, snaps) == stB
  { }

  lemma QF4b_NewOccurrenceSelection(s: SessionId, runA: RunId, runB: RunId)
    requires runA != runB
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, runB)),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []),
               Snapshot(s, runB, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(2)), [])]).cause == StagnationExhausted
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, runB)),
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []),
               Snapshot(s, runB, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(2)), [])]).sourceOccurrence == YesRun(runB)
  {
    var sa := Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []);
    var sb := Snapshot(s, runB, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(2)), []);
    assert CountForRun([sa, sb], s, runB) ==
           (if sb.session == s && sb.run == runB then 1 else 0) + CountForRun([sa], s, runB);
    assert sb.session == s && sb.run == runB;
    assert CountForRun([sa], s, runB) ==
           (if sa.session == s && sa.run == runB then 1 else 0) + CountForRun([], s, runB);
    assert sa.run != runB;
    assert CountForRun([], s, runB) == 0;
    assert CountForRun([sa, sb], s, runB) == 1;
  }

  // QF4c — Phase change / new interruption invalidates old cause. A deposit to
  // a non-resumable phase clears the cause/detail; a new interruption computes
  // its cause from ITS OWN evidence, never the previous publication's cause.
  lemma QF4c_ResumeClearsPublication(st: State, w: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    ensures Deposit(st, st.owner, w, exp, snaps, Streaming).publication.phase == Streaming
    ensures Deposit(st, st.owner, w, exp, snaps, Streaming).publication.cause == Unavailable
    ensures Deposit(st, st.owner, w, exp, snaps, Streaming).publication.detail == NoCounts
  { }

  lemma QF4c_NewInterruptionNotPreviousCause(st: State, exp: OptExpected, snaps: seq<Snapshot>)
    ensures Deposit(st, st.owner, OperatorCancel, exp, snaps, Resumable).publication.cause == OperatorInterruption
    ensures Deposit(st, st.owner, RuntimeInterruption, exp, snaps, Resumable).publication.cause == Resolve(RuntimeInterruption, exp, snaps).cause
  { }

  // QF5 — Fail-closed unknown with independent headline. Missing or ambiguous
  // identity is unavailable; a missing/mismatched detail omits the counts while
  // the independently established headline is preserved.
  lemma QF5_MissingExpectedUnavailable(snaps: seq<Snapshot>)
    ensures Resolve(RuntimeInterruption, NoExpected, snaps).cause == Unavailable
    ensures Resolve(RuntimeInterruption, NoExpected, snaps).detail == NoCounts
    ensures Resolve(RuntimeInterruption, NoExpected, snaps).sourceOccurrence == NoRun
  { }

  lemma QF5_AmbiguousIdentityUnavailable(s: SessionId, run: RunId)
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []),
               Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), [])]).cause == Unavailable
  {
    var a := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []);
    var b := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(1)), []);
    assert CountForRun([a], s, run) == 1;
    assert CountForRun([a, b], s, run) == 1 + CountForRun([a], s, run);
    assert CountForRun([a, b], s, run) == 2;
  }

  lemma QF5_DetailOmissionKeepsHeadline(s: SessionId, run: RunId)
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])]).cause == StagnationExhausted
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])]).detail == NoCounts
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])], s, run) == 1;
    assert CountLinked([], run, 11) == 0;
  }

  // QF6 — Positive preservation (non-vacuity).
  lemma QF6_StagnationPositive(s: SessionId, run: RunId)
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])]).cause == StagnationExhausted
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])]).detail == YesCounts(StagnationCounts)
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], s, run) == 1;
    assert CountLinked([Request(run, 11, StagnationCounts)], run, 11) == 1;
    assert CountsValid(StagnationCounts);
  }

  lemma QF6_OperatorPositive(s: SessionId, snaps: seq<Snapshot>)
    ensures Resolve(OperatorCancel, YesExpected(Expected(s, 0)), snaps).cause == OperatorInterruption
    ensures Resolve(OperatorCancel, NoExpected, snaps).cause == OperatorInterruption
  { }

  // QF7 — Selected-publication coherence and surface agreement. A reason is
  // projected ONLY when the selected state is RESUMABLE and the reason's OWN
  // stamped identity matches (seq, taskId, epoch). Absence/mismatch/phase
  // degrade to Unavailable. Both real surfaces are consumers of the projection.
  lemma QF7_MatchingStampProjects(sq: Seq, t: TaskId, ep: Epoch, cause: Cause)
    ensures SelectedCause(Resumable, sq, t, ep, YesReason(ReasonProj(cause, sq, t, ep))) == cause
  { }

  lemma QF7_MismatchedSeqDegrades(sq1: Seq, sq2: Seq, t: TaskId, ep: Epoch, cause: Cause)
    requires sq1 != sq2
    ensures SelectedCause(Resumable, sq1, t, ep, YesReason(ReasonProj(cause, sq2, t, ep))) == Unavailable
  { }

  lemma QF7_MismatchedEpochDegrades(sq: Seq, t: TaskId, ep1: Epoch, ep2: Epoch, cause: Cause)
    requires ep1 != ep2
    ensures SelectedCause(Resumable, sq, t, ep1, YesReason(ReasonProj(cause, sq, t, ep2))) == Unavailable
  { }

  lemma QF7_MismatchedTaskDegrades(sq: Seq, t1: TaskId, t2: TaskId, ep: Epoch, cause: Cause)
    requires t1 != t2
    ensures SelectedCause(Resumable, sq, t1, ep, YesReason(ReasonProj(cause, sq, t2, ep))) == Unavailable
  { }

  lemma QF7_NoReasonDegrades(sq: Seq, t: TaskId, ep: Epoch)
    ensures SelectedCause(Resumable, sq, t, ep, NoReason) == Unavailable
  { }

  lemma QF7_NonResumableDegrades(phase: Phase, sq: Seq, t: TaskId, ep: Epoch, reason: OptReasonProj)
    requires phase != Resumable
    ensures SelectedCause(phase, sq, t, ep, reason) == Unavailable
  { }

  lemma QF7_BothSurfacesAgree(phase: Phase, sq: Seq, t: TaskId, ep: Epoch, reason: OptReasonProj)
    ensures TaskHeaderLabel(phase, sq, t, ep, reason) == ResumePanelLabel(phase, sq, t, ep, reason)
  { }

  lemma QF7_NonResumableNotPaused(phase: Phase)
    requires phase != Resumable
    ensures !IsPausedLabeled(phase)
  { }

  // QF9 — Diagnostic non-interference (RELATIONAL). The lifecycle effects
  // (next phase, resume eligibility, resume dispatch) depend ONLY on legitimate
  // lifecycle inputs and NEVER on diagnostic evidence. Two executions with
  // equal lifecycle inputs and differing diagnostic evidence produce IDENTICAL
  // lifecycle outcomes; only the diagnostic cause/detail may differ.
  lemma QF9_NonInterference(writer: Writer, exp: OptExpected, snaps1: seq<Snapshot>, snaps2: seq<Snapshot>, phase: Phase, resumeRequested: bool)
    ensures Step(writer, exp, snaps1, phase, resumeRequested).nextPhase ==
            Step(writer, exp, snaps2, phase, resumeRequested).nextPhase
    ensures Step(writer, exp, snaps1, phase, resumeRequested).resumeEligible ==
            Step(writer, exp, snaps2, phase, resumeRequested).resumeEligible
    ensures Step(writer, exp, snaps1, phase, resumeRequested).resumeDispatched ==
            Step(writer, exp, snaps2, phase, resumeRequested).resumeDispatched
  { }
}
