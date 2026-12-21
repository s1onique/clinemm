// ACT-CLINEMM-OPD-01-C3-C3 — CORRECTED SUCCESSOR terminal-application authority
// model. A SMALL, TRACEABLE DELTA over the verified C3-C2 model
// (opd01c3c2.terminal-application-authority.dfy, sha256 6419fe33...).
//
// WHAT CHANGED vs C3-C2 (exactly the two targeted corrections):
//
//  W2a — INDEPENDENTLY OPTIONAL ACCOUNTING FIELDS. Production validates each
//        count scalar INDIVIDUALLY (integral, finite, >= 0, else ABSENT); a
//        malformed field is OMITTED while its valid siblings SURVIVE. C3-C2's
//        `CountsValid` required ALL SIX valid and `LinkedDetail` returned the
//        whole record or nothing. The corrected `Detail` is the FIELDWISE
//        projection (`ToOpt`/`Project`) of the uniquely linked request, so one
//        malformed scalar no longer discards valid siblings. Link prerequisite
//        (unique same-run same-evaluation request) and omission when the link
//        is absent/ambiguous are UNCHANGED.
//
//  W2b — EXPECTED OCCURRENCE BOUND TO THE ACCEPTED OWNER. C3-C2's
//        Deposit/Advance/ReleaseDeferred took `exp : OptExpected` as a FREE
//        PARAMETER independent of the applicant Owner, so a current applicant B
//        could publish A's cause while stamping B. Production binds the expected
//        occurrence to the SAME accepted writer identity that stamps the owner
//        (turn-state-writer-provenance `interruptionOccurrence`, source-backed in
//        SdkController.writerIdentity: taskId = sessionId). The corrected model
//        DERIVES the expected occurrence from the accepted owner
//        (`ExpectedOf`) for Deposit/Advance and from the CURRENT deferred marker
//        (`markerRun`) for ReleaseDeferred. No free expected parameter remains.
//
// PRESERVED (unchanged from C3-C2): pure STATELESS Resolve (no consumed set);
// exact (session, run) identity lookup; application fact separate from request;
// idempotent duplicate deposit; operator-cancel authority; selection coherence;
// diagnostic non-interference.
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Adversarial mutants live in
// verification/mutants/opd01c3c3_m*.dfy and are EXPECTED to fail.

module Opd01C3C3TerminalApplicationAuthority {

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

  // A raw scalar count field is MALFORMED (absent, non-integral, negative,
  // non-finite) or a valid natural.
  datatype Scalar = Malformed | Valid(v: nat)

  // W2a: the OPERATOR DETAIL projects each scalar INDIVIDUALLY — a malformed
  // field is ABSENT (omitted), every valid sibling is PRESENT.
  datatype OptScalar = Absent | Present(v: nat)
  datatype Detail = Detail(
    finalUnproductiveRounds: OptScalar,
    unproductiveRoundThreshold: OptScalar,
    episodeCharged: OptScalar,
    episodeLimit: OptScalar,
    runCharged: OptScalar,
    runLimit: OptScalar
  )
  datatype OptDetail = NoDetail | YesDetail(d: Detail)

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
  datatype Snapshot = Snapshot(
    session: SessionId,
    run: RunId,
    terminal: Terminal,
    requests: seq<Request>
  )
  datatype OptSnapshot = NoSnap | YesSnap(s: Snapshot)

  datatype Expected = Expected(session: SessionId, run: RunId)
  datatype OptExpected = NoExpected | YesExpected(e: Expected)

  datatype Resolution = Resolution(
    cause: Cause,
    detail: OptDetail,
    sourceOccurrence: OptRun
  )

  // ---- W2a projection: fieldwise, malformed -> Absent, valid -> Present ----
  function ToOpt(s: Scalar): OptScalar {
    match s
    case Malformed => Absent
    case Valid(v) => Present(v)
  }

  function Project(c: Counts): Detail {
    Detail(
      ToOpt(c.finalUnproductiveRounds),
      ToOpt(c.unproductiveRoundThreshold),
      ToOpt(c.episodeCharged),
      ToOpt(c.episodeLimit),
      ToOpt(c.runCharged),
      ToOpt(c.runLimit)
    )
  }

  function CountsComplete(c: Counts): bool {
    c.finalUnproductiveRounds.Valid? && c.unproductiveRoundThreshold.Valid? &&
    c.episodeCharged.Valid? && c.episodeLimit.Valid? &&
    c.runCharged.Valid? && c.runLimit.Valid?
  }

  // ---------------------------------------------------------------------
  // 1. Occurrence selection — exact (session, run) identity, unique.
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
  // 2. Cause from the terminal APPLICATION record only.
  // ---------------------------------------------------------------------
  function ClassifyTerminal(t: Terminal): Cause {
    if t.status != AbortedStatus then Unavailable
    else if t.outcome != Applied then Unavailable
    else if t.reason != StagnationReasonToken then Unavailable
    else StagnationExhausted
  }

  // ---------------------------------------------------------------------
  // 3. Detail linkage — UNIQUE same-run same-evaluation request, then the
  //    FIELDWISE projection (W2a). Absent/ambiguous link omits the detail.
  // ---------------------------------------------------------------------
  function CountLinked(requests: seq<Request>, run: RunId, e: EvalSeq): nat
    decreases |requests|
  {
    if |requests| == 0 then 0
    else
      var last := requests[|requests| - 1];
      (if last.run == run && last.evalSeq == e then 1 else 0) + CountLinked(requests[..|requests| - 1], run, e)
  }

  function FindLinked(requests: seq<Request>, run: RunId, e: EvalSeq): OptDetail
    decreases |requests|
  {
    if |requests| == 0 then NoDetail
    else
      var last := requests[|requests| - 1];
      if last.run == run && last.evalSeq == e then YesDetail(Project(last.counts))
      else FindLinked(requests[..|requests| - 1], run, e)
  }

  function LinkedDetail(sn: Snapshot): OptDetail {
    match sn.terminal.evalSeq
    case NoEval => NoDetail
    case YesEval(e) =>
      if sn.terminal.outcome != Applied then NoDetail
      else if CountLinked(sn.requests, sn.run, e) == 1 then FindLinked(sn.requests, sn.run, e)
      else NoDetail
  }

  // ---------------------------------------------------------------------
  // 4. PURE RESOLVER — STATELESS exact lookup. No consumed set, no cache.
  // ---------------------------------------------------------------------
  function Resolve(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoDetail, NoRun)
    else if writer == RuntimeInterruption then
      match exp
      case NoExpected => Resolution(Unavailable, NoDetail, NoRun)
      case YesExpected(e) =>
        match UniqueForRun(snaps, e.session, e.run)
        case NoSnap => Resolution(Unavailable, NoDetail, NoRun)
        case YesSnap(sn) =>
          var c := ClassifyTerminal(sn.terminal);
          if c == Unavailable then Resolution(Unavailable, NoDetail, NoRun)
          else Resolution(c, LinkedDetail(sn), YesRun(sn.run))
    else
      Resolution(Unavailable, NoDetail, NoRun)
  }

  // ---------------------------------------------------------------------
  // 5. ACCEPTED-OWNER / TRANSITION / PUBLICATION LAYER — SEPARATE from the
  //    pure resolver. W2b: the EXPECTED occurrence is DERIVED from the
  //    accepted owner identity (no free expected parameter).
  // ---------------------------------------------------------------------
  datatype Owner = Owner(taskId: TaskId, epoch: Epoch, runId: RunId)

  // W2b: the accepted owner identity ITSELF carries the expected occurrence:
  // session = the owner's taskId (production taskId == sessionId), run = the
  // owner's own runId. A current B therefore cannot resolve A's cause: its
  // expected run is B's run.
  function ExpectedOf(o: Owner): OptExpected {
    YesExpected(Expected(o.taskId, o.runId))
  }

  datatype Publication = Publication(
    stamp: Seq,
    phase: Phase,
    owner: Owner,
    cause: Cause,
    detail: OptDetail
  )

  datatype State = State(
    owner: Owner,
    phase: Phase,
    stamp: Seq,
    publication: Publication,
    deferred: OptRun
  )

  // A deposit by the CURRENT owner. The expected occurrence is the APPLICANT
  // owner's own identity (W2b). A non-owner deposit is a no-op.
  function Deposit(st: State, applicant: Owner, writer: Writer, snaps: seq<Snapshot>, nextPhase: Phase): State {
    if applicant != st.owner then st
    else
      var r := Resolve(writer, ExpectedOf(applicant), snaps);
      var cause := if nextPhase == Resumable then r.cause else Unavailable;
      var detail := if nextPhase == Resumable then r.detail else NoDetail;
      State(st.owner, nextPhase, st.stamp + 1,
        Publication(st.stamp + 1, nextPhase, st.owner, cause, detail), st.deferred)
  }

  // A lifecycle advance supersedes the owner. The expected occurrence is the
  // NEW owner's own identity (W2b).
  function Advance(st: State, nextOwner: Owner, writer: Writer, snaps: seq<Snapshot>, nextPhase: Phase, nextDeferred: OptRun): State {
    var r := Resolve(writer, ExpectedOf(nextOwner), snaps);
    var cause := if nextPhase == Resumable then r.cause else Unavailable;
    var detail := if nextPhase == Resumable then r.detail else NoDetail;
    State(nextOwner, nextPhase, st.stamp + 1,
      Publication(st.stamp + 1, nextPhase, nextOwner, cause, detail), nextDeferred)
  }

  // Release a deferred marker — accepted ONLY for the current owner AND the
  // CURRENT marker. W2b: the expected occurrence is the CURRENT MARKER's run
  // with the owner's session (the marker bound its occurrence at deposit).
  function ReleaseDeferred(st: State, applicant: Owner, markerRun: RunId, writer: Writer, snaps: seq<Snapshot>): State {
    if applicant != st.owner then st
    else if st.deferred != YesRun(markerRun) then st
    else
      var r := Resolve(writer, YesExpected(Expected(applicant.taskId, markerRun)), snaps);
      State(st.owner, Resumable, st.stamp + 1,
        Publication(st.stamp + 1, Resumable, st.owner, r.cause, r.detail), NoRun)
  }

  // ---------------------------------------------------------------------
  // 6. SELECTION / PRESENTATION COHERENCE (QF7).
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
  // 7. LIFECYCLE (QF9).
  // ---------------------------------------------------------------------
  datatype ExecOutcome = ExecOutcome(
    nextPhase: Phase,
    resumeEligible: bool,
    resumeDispatched: bool,
    cause: Cause,
    detail: OptDetail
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

  // QF1 — Known-cause soundness.
  lemma QF1_KnownCauseSoundness(writer: Writer, exp: OptExpected, snaps: seq<Snapshot>)
    ensures Resolve(writer, exp, snaps).cause != Unavailable ==>
      (writer == OperatorCancel ||
        (exp.YesExpected? && Resolve(writer, exp, snaps).sourceOccurrence.YesRun? &&
         UniqueForRun(snaps, exp.e.session, exp.e.run).YesSnap? &&
         UniqueForRun(snaps, exp.e.session, exp.e.run).s.run == Resolve(writer, exp, snaps).sourceOccurrence.r &&
         UniqueForRun(snaps, exp.e.session, exp.e.run).s.terminal.outcome == Applied &&
         ClassifyTerminal(UniqueForRun(snaps, exp.e.session, exp.e.run).s.terminal) == Resolve(writer, exp, snaps).cause))
  { }

  // QF2 — Occurrence isolation.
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
    ensures LinkedDetail(sn) == NoDetail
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
    ensures LinkedDetail(sn) == NoDetail
  {
    assert CountLinked([r1], sn.run, e) == 0;
  }

  lemma QF3_WrongEvalLinkOmitsDetail(sn: Snapshot, e: EvalSeq, r1: Request)
    requires sn.terminal.outcome == Applied
    requires sn.terminal.evalSeq == YesEval(e)
    requires sn.requests == [r1]
    requires r1.run == sn.run && r1.evalSeq != e
    ensures LinkedDetail(sn) == NoDetail
  {
    assert CountLinked([r1], sn.run, e) == 0;
  }

  // QF3 (W2a) — ONE malformed field no longer discards valid siblings: the
  // fieldwise projection omits ONLY the malformed field.
  lemma QF3_MalformedFieldOmittedValidSiblingSurvives(s: SessionId, run: RunId, e: EvalSeq)
    ensures var c := Counts(Malformed, Valid(5), Valid(2), Valid(2), Valid(3), Valid(4));
            var sn := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(e)), [Request(run, e, c)]);
            LinkedDetail(sn) == YesDetail(Project(c)) &&
            Project(c).finalUnproductiveRounds == Absent &&
            Project(c).unproductiveRoundThreshold == Present(5) &&
            Project(c).episodeCharged == Present(2) &&
            Project(c).episodeLimit == Present(2) &&
            Project(c).runCharged == Present(3) &&
            Project(c).runLimit == Present(4)
  {
    var c := Counts(Malformed, Valid(5), Valid(2), Valid(2), Valid(3), Valid(4));
    var sn := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(e)), [Request(run, e, c)]);
    assert CountLinked([Request(run, e, c)], run, e) == 1;
    assert FindLinked([Request(run, e, c)], run, e) == YesDetail(Project(c));
    assert Project(c) == Detail(Absent, Present(5), Present(2), Present(2), Present(3), Present(4));
  }

  // QF3 (W2a) — ALL valid fields project all-present.
  lemma QF3_AllValidFieldsAllPresent(c: Counts)
    requires CountsComplete(c)
    ensures Project(c).finalUnproductiveRounds.Present? &&
            Project(c).unproductiveRoundThreshold.Present? &&
            Project(c).episodeCharged.Present? &&
            Project(c).episodeLimit.Present? &&
            Project(c).runCharged.Present? &&
            Project(c).runLimit.Present?
  { }

  // QF3 (W2a) — ALL malformed projects all-absent (still a YesDetail: the link
  // existed; the values are simply all omitted).
  lemma QF3_AllMalformedFieldsAllAbsent(s: SessionId, run: RunId, e: EvalSeq)
    ensures var sn := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(e)),
              [Request(run, e, Counts(Malformed, Malformed, Malformed, Malformed, Malformed, Malformed))]);
            LinkedDetail(sn) == YesDetail(Detail(Absent, Absent, Absent, Absent, Absent, Absent))
  {
    assert CountLinked([Request(run, e, Counts(Malformed, Malformed, Malformed, Malformed, Malformed, Malformed))], run, e) == 1;
    assert FindLinked([Request(run, e, Counts(Malformed, Malformed, Malformed, Malformed, Malformed, Malformed))], run, e) ==
           YesDetail(Detail(Absent, Absent, Absent, Absent, Absent, Absent));
  }

  // QF4a — Idempotence of the same accepted application (no consumed cache).
  lemma QF4a_DuplicateDepositSameCause(st: State, w: Writer, snaps: seq<Snapshot>)
    ensures Deposit(st, st.owner, w, snaps, Resumable).publication.cause ==
            Resolve(w, ExpectedOf(st.owner), snaps).cause
    ensures Deposit(st, st.owner, w, snaps, Resumable).publication.detail ==
            Resolve(w, ExpectedOf(st.owner), snaps).detail
    ensures Deposit(Deposit(st, st.owner, w, snaps, Resumable), st.owner, w, snaps, Resumable).publication.cause ==
            Deposit(st, st.owner, w, snaps, Resumable).publication.cause
  { }

  lemma QF4a_DuplicateDepositStaysKnown(st: State, s: TaskId, run: RunId)
    requires st.owner == Owner(s, 0, run)
    ensures Deposit(st, st.owner, RuntimeInterruption,
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], Resumable).publication.cause == StagnationExhausted
  {
    assert ExpectedOf(st.owner) == YesExpected(Expected(s, run));
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], s, run) == 1;
    assert CountLinked([Request(run, 11, StagnationCounts)], run, 11) == 1;
    assert CountsComplete(StagnationCounts);
  }

  // QF4b (W2b) — the expected occurrence is BOUND to the accepted owner. A
  // current owner B whose OWN run is runB cannot publish a FOREIGN runA's cause
  // even when runA's applied evidence is retained and valid in the same session.
  lemma QF4b_CurrentOwnerCannotDonateForeignOccurrence(st: State, s: TaskId, runA: RunId, runB: RunId)
    requires st.owner == Owner(s, 0, runB)
    requires runA != runB
    ensures Deposit(st, st.owner, RuntimeInterruption,
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(runA, 11, StagnationCounts)])], Resumable).publication.cause == Unavailable
    ensures Deposit(st, st.owner, RuntimeInterruption,
              [Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(runA, 11, StagnationCounts)])], Resumable).publication.detail == NoDetail
  {
    assert ExpectedOf(st.owner) == YesExpected(Expected(s, runB));
    assert CountForRun([Snapshot(s, runA, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(runA, 11, StagnationCounts)])], s, runB) == 0;
  }

  // QF4b (W2b) — a POSITIVE B-own-evidence path remains known (non-vacuity).
  lemma QF4b_CurrentOwnerOwnEvidenceKnown(st: State, s: TaskId, runB: RunId)
    requires st.owner == Owner(s, 0, runB)
    ensures Deposit(st, st.owner, RuntimeInterruption,
              [Snapshot(s, runB, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(22)), [Request(runB, 22, StagnationCounts)])], Resumable).publication.cause == StagnationExhausted
    ensures Deposit(st, st.owner, RuntimeInterruption,
              [Snapshot(s, runB, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(22)), [Request(runB, 22, StagnationCounts)])], Resumable).publication.owner == st.owner
  {
    assert ExpectedOf(st.owner) == YesExpected(Expected(s, runB));
    assert CountForRun([Snapshot(s, runB, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(22)), [Request(runB, 22, StagnationCounts)])], s, runB) == 1;
    assert CountLinked([Request(runB, 22, StagnationCounts)], runB, 22) == 1;
    assert CountsComplete(StagnationCounts);
  }

  // QF4b — stale/foreign owner rejection.
  lemma QF4b_StaleOwnerRejected(st: State, applicant: Owner, w: Writer, snaps: seq<Snapshot>, phase: Phase)
    requires applicant != st.owner
    ensures Deposit(st, applicant, w, snaps, phase) == st
  { }

  lemma QF4b_SupersessionAndStaleRejection(st: State, ownerB: Owner, w: Writer, snaps: seq<Snapshot>, phase: Phase, nextDeferred: OptRun)
    requires ownerB != st.owner
    ensures var stB := Advance(st, ownerB, w, snaps, phase, nextDeferred);
            stB.owner == ownerB &&
            Deposit(stB, st.owner, RuntimeInterruption, snaps, Resumable) == stB
  { }

  lemma QF4b_NewOwnerPublication(st: State, ownerB: Owner, w: Writer, snaps: seq<Snapshot>)
    ensures Advance(st, ownerB, w, snaps, Resumable, NoRun).publication.cause == Resolve(w, ExpectedOf(ownerB), snaps).cause
    ensures Advance(st, ownerB, w, snaps, Resumable, NoRun).publication.owner == ownerB
  { }

  lemma QF4b_ObsoleteDeferredRejected(st: State, markerRun: RunId, w: Writer, snaps: seq<Snapshot>)
    requires st.deferred != YesRun(markerRun)
    ensures ReleaseDeferred(st, st.owner, markerRun, w, snaps) == st
  { }

  lemma QF4b_ReplacedDeferredMarkerRejected(st: State, ownerB: Owner, oldMarker: RunId, newMarker: RunId, w: Writer, snaps: seq<Snapshot>)
    requires oldMarker != newMarker
    ensures var stB := Advance(st, ownerB, w, snaps, Streaming, YesRun(newMarker));
            ReleaseDeferred(stB, ownerB, oldMarker, w, snaps) == stB
  { }

  // QF4b (W2b) — a deferred release resolves the CURRENT MARKER's occurrence, so
  // an owner whose own run differs from the marker cannot donate a foreign cause.
  lemma QF4b_DeferredReleaseUsesMarkerOccurrence(st: State, ownerB: Owner, s: TaskId, markerRun: RunId, foreignRun: RunId, w: Writer)
    requires st.owner == ownerB
    requires st.deferred == YesRun(markerRun)
    requires ownerB.taskId == s
    requires foreignRun != markerRun
    requires w == RuntimeInterruption
    ensures ReleaseDeferred(st, ownerB, markerRun, w,
              [Snapshot(s, foreignRun, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(foreignRun, 11, StagnationCounts)])]).publication.cause == Unavailable
  {
    assert CountForRun([Snapshot(s, foreignRun, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(foreignRun, 11, StagnationCounts)])], s, markerRun) == 0;
  }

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

  // QF4c — Phase change / new interruption invalidates old cause.
  lemma QF4c_ResumeClearsPublication(st: State, w: Writer, snaps: seq<Snapshot>)
    ensures Deposit(st, st.owner, w, snaps, Streaming).publication.phase == Streaming
    ensures Deposit(st, st.owner, w, snaps, Streaming).publication.cause == Unavailable
    ensures Deposit(st, st.owner, w, snaps, Streaming).publication.detail == NoDetail
  { }

  lemma QF4c_NewInterruptionNotPreviousCause(st: State, snaps: seq<Snapshot>)
    ensures Deposit(st, st.owner, OperatorCancel, snaps, Resumable).publication.cause == OperatorInterruption
    ensures Deposit(st, st.owner, RuntimeInterruption, snaps, Resumable).publication.cause ==
            Resolve(RuntimeInterruption, ExpectedOf(st.owner), snaps).cause
  { }

  // QF5 — Fail-closed unknown with independent headline.
  lemma QF5_MissingExpectedUnavailable(snaps: seq<Snapshot>)
    ensures Resolve(RuntimeInterruption, NoExpected, snaps).cause == Unavailable
    ensures Resolve(RuntimeInterruption, NoExpected, snaps).detail == NoDetail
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
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])]).detail == NoDetail
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [])], s, run) == 1;
    assert CountLinked([], run, 11) == 0;
  }

  // QF5 (W2a) — a malformed field omits ONLY that field; the headline stays known.
  lemma QF5_MixedValidityHeadlinePreserved(s: SessionId, run: RunId)
    ensures var c := Counts(Valid(5), Malformed, Valid(2), Valid(2), Valid(3), Valid(4));
            var sn := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, c)]);
            Resolve(RuntimeInterruption, YesExpected(Expected(s, run)), [sn]).cause == StagnationExhausted &&
            Resolve(RuntimeInterruption, YesExpected(Expected(s, run)), [sn]).detail == YesDetail(Project(c)) &&
            Project(c).unproductiveRoundThreshold == Absent &&
            Project(c).finalUnproductiveRounds == Present(5)
  {
    var c := Counts(Valid(5), Malformed, Valid(2), Valid(2), Valid(3), Valid(4));
    var sn := Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, c)]);
    assert CountForRun([sn], s, run) == 1;
    assert CountLinked([Request(run, 11, c)], run, 11) == 1;
    assert FindLinked([Request(run, 11, c)], run, 11) == YesDetail(Project(c));
    assert Project(c) == Detail(Present(5), Absent, Present(2), Present(2), Present(3), Present(4));
  }

  // QF6 — Positive preservation (non-vacuity).
  lemma QF6_StagnationPositive(s: SessionId, run: RunId)
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])]).cause == StagnationExhausted
    ensures Resolve(RuntimeInterruption, YesExpected(Expected(s, run)),
              [Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)),
                 [Request(run, 11, StagnationCounts)])]).detail == YesDetail(Project(StagnationCounts))
  {
    assert CountForRun([Snapshot(s, run, Terminal(AbortedStatus, Applied, StagnationReasonToken, YesEval(11)), [Request(run, 11, StagnationCounts)])], s, run) == 1;
    assert CountLinked([Request(run, 11, StagnationCounts)], run, 11) == 1;
    assert CountsComplete(StagnationCounts);
  }

  lemma QF6_OperatorPositive(s: SessionId, snaps: seq<Snapshot>)
    ensures Resolve(OperatorCancel, YesExpected(Expected(s, 0)), snaps).cause == OperatorInterruption
    ensures Resolve(OperatorCancel, NoExpected, snaps).cause == OperatorInterruption
  { }

  // QF7 — Selected-publication coherence and surface agreement.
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

  // QF9 — Diagnostic non-interference (RELATIONAL).
  lemma QF9_NonInterference(writer: Writer, exp: OptExpected, snaps1: seq<Snapshot>, snaps2: seq<Snapshot>, phase: Phase, resumeRequested: bool)
    ensures Step(writer, exp, snaps1, phase, resumeRequested).nextPhase ==
            Step(writer, exp, snaps2, phase, resumeRequested).nextPhase
    ensures Step(writer, exp, snaps1, phase, resumeRequested).resumeEligible ==
            Step(writer, exp, snaps2, phase, resumeRequested).resumeEligible
    ensures Step(writer, exp, snaps1, phase, resumeRequested).resumeDispatched ==
            Step(writer, exp, snaps2, phase, resumeRequested).resumeDispatched
  { }
}
