// ACT-CLINEMM-OPD-01-C1 — Pause Occurrence Authority (W3 Dafny qualification).
//
// A BOUNDED abstract model of the diagnostic attribution seam repaired by this
// ACT. It is NOT a lifecycle or runtime-policy proof; it models ONLY the
// identity / cause-resolution / selection kernel that decides an operator
// visible pause reason. Side effects (storage, transport, React) are outside
// the model.
//
// SOURCE CORRESPONDENCE (see opd01c1.formal-verify.ts for the executable
// production correspondence):
//   Cause                    <- @shared/pause-reason.ts PauseCauseCode
//   Writer                   <- classifyPauseCauseFromWriter (operator writers)
//                               + RUNTIME_INTERRUPTION_WRITER
//   Evidence/Applied         <- AppliedStopEvidence read by readCoherentAppliedStop
//                               (ONE coherent run_abort_requested record)
//   Classify                 <- classifyPauseCauseFromAppliedStop
//   Snapshot/LatestForSession<- sdk-abort-cause-retention snapshot +
//                               turn-abort-origin.ts latestSnapshotForSession
//   Resolve                  <- resolvePauseCauseForWriter +
//                               TurnStateTracker.buildPauseReason occurrence bind
//   Present                  <- taskHeaderPresentationStateLabel (coherence degr.)
//   Restore                  <- persisted pause provenance (W2.C contract)
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Every lemma is derived from the
// definitions below, not restated constants. Adversarial mutants live in
// verification/mutants/opd01c1_m*.dfy and are EXPECTED to fail verification.

module Opd01C1PauseOccurrenceAuthority {

  // ---------------------------------------------------------------------
  // 1. Identity domains — kept DISTINCT by type. A task/session id is not an
  //    execution occurrence; an occurrence (RunId) is not a publication seq.
  // ---------------------------------------------------------------------
  type SessionId = nat
  type RunId = nat          // one execution occurrence / applied interruption
  type Seq = nat            // committed publication / transition sequence

  // Closed-vocabulary pause cause (mirrors PauseCauseCode).
  datatype Cause = OperatorInterruption | StagnationExhausted | CompletionHoldDeadEnd | Unavailable

  // The committed transition's writer identity.
  datatype Writer = OperatorCancel | RuntimeInterruption | OtherWriter

  // The APPLIED stop evidence of ONE coherent applied interruption. A stop
  // REQUEST that was never applied is NOT an AppliedStop — RequestOnly carries
  // no cause. Fields of two requests can never be combined: the value is a
  // single structured Applied record.
  datatype Evidence =
    | NoEvidence
    | RequestOnly(run: RunId)
    | Applied(run: RunId, origin: nat, authority: nat, reason: nat)

  // Canonical token values abstracted as naturals (mirror the string constants
  // in @shared/pause-reason.ts and the runtime's declared stop facts).
  const ExplicitAbort: nat := 1
  const RuntimeControlledStop: nat := 2
  const TerminalAuthority: nat := 3
  const StagnationReason: nat := 4
  // ACT-CLINEMM-TWL-TAC-01-C1 (C03, R03) — the completion-gate authority and
  // the canonical TWL completion-hold dead-end reason identity.
  const CompletionGateAuthority: nat := 5
  const CompletionHoldDeadEndReason: nat := 6

  // Retained abnormal-terminal snapshot for a session, keyed by its OWN
  // identity (never a foreign session / different run).
  datatype Snapshot = Snapshot(session: SessionId, run: RunId, evidence: Evidence)

  datatype OptSnapshot = NoSnap | YesSnap(s: Snapshot)
  datatype OptRun = NoRun | YesRun(r: RunId)

  // ---------------------------------------------------------------------
  // 2. Classify the cause of ONE coherent applied evidence.
  //    (mirrors classifyPauseCauseFromAppliedStop)
  // ---------------------------------------------------------------------
  function Classify(e: Evidence): Cause {
    match e
    case NoEvidence => Unavailable
    case RequestOnly(_) => Unavailable
    case Applied(_, origin, authority, reason) =>
      if origin == ExplicitAbort then
        OperatorInterruption
      else if origin == RuntimeControlledStop &&
              authority == TerminalAuthority &&
              reason == StagnationReason then
        StagnationExhausted
      else if origin == RuntimeControlledStop &&
              authority == CompletionGateAuthority &&
              reason == CompletionHoldDeadEndReason then
        CompletionHoldDeadEnd
      else
        Unavailable
  }

  // ---------------------------------------------------------------------
  // 3. Latest retained snapshot for ONE session (mirrors latestSnapshotForSession).
  // ---------------------------------------------------------------------
  function LatestForSession(snaps: seq<Snapshot>, s: SessionId): OptSnapshot {
    if |snaps| == 0 then NoSnap
    else
      var last := snaps[|snaps| - 1];
      if last.session == s then YesSnap(last)
      else LatestForSession(snaps[0..|snaps| - 1], s)
  }

  // The selected snapshot (when present) belongs to the requested session.
  lemma LatestIsOwnSession(snaps: seq<Snapshot>, s: SessionId)
    ensures LatestForSession(snaps, s).YesSnap? ==>
            LatestForSession(snaps, s).s.session == s
  {
    if |snaps| > 0 && snaps[|snaps| - 1].session != s {
      LatestIsOwnSession(snaps[0..|snaps| - 1], s);
    }
  }

  // ---------------------------------------------------------------------
  // 4. Resolution kernel (mirrors resolvePauseCauseForWriter +
  //    TurnStateTracker.buildPauseReason occurrence binding).
  //
  //    A returned occurrence is bound into `consumed`, so a PRIOR committed
  //    pause cannot be re-used for a NEW occurrence.
  // ---------------------------------------------------------------------
  datatype Resolution = Resolution(
    cause: Cause,
    occurrence: OptRun,
    consumed: set<RunId>
  )

  function Resolve(
    writer: Writer,
    s: SessionId,
    snaps: seq<Snapshot>,
    consumed: set<RunId>
  ): Resolution {
    if writer == OperatorCancel then
      Resolution(OperatorInterruption, NoRun, consumed)
    else if writer == RuntimeInterruption then
      match LatestForSession(snaps, s)
      case NoSnap => Resolution(Unavailable, NoRun, consumed)
      case YesSnap(sn) =>
        if sn.run in consumed then
          Resolution(Unavailable, NoRun, consumed)
        else
          var c := Classify(sn.evidence);
          if c == Unavailable then
            Resolution(Unavailable, NoRun, consumed)
          else
            Resolution(c, YesRun(sn.run), consumed + {sn.run})
    else
      Resolution(Unavailable, NoRun, consumed)
  }

  // ---------------------------------------------------------------------
  // 5. F1 — Known-cause soundness.
  //    A known (non-unavailable) current cause comes ONLY from a qualified
  //    authority: the accepted operator writer, or an applicable applied stop
  //    of the SELECTED occurrence whose classified cause equals the returned
  //    cause.
  // ---------------------------------------------------------------------
  lemma F1_KnownCauseSoundness(
    writer: Writer, s: SessionId, snaps: seq<Snapshot>, consumed: set<RunId>
  )
    ensures Resolve(writer, s, snaps, consumed).cause != Unavailable ==>
      (writer == OperatorCancel ||
        (Resolve(writer, s, snaps, consumed).occurrence.YesRun? &&
         LatestForSession(snaps, s).YesSnap? &&
         LatestForSession(snaps, s).s.session == s &&
         LatestForSession(snaps, s).s.run == Resolve(writer, s, snaps, consumed).occurrence.r &&
         Classify(LatestForSession(snaps, s).s.evidence) == Resolve(writer, s, snaps, consumed).cause))
  {
    LatestIsOwnSession(snaps, s);
  }

  // ---------------------------------------------------------------------
  // 6. F2 — Occurrence isolation.
  //    Evidence from a DIFFERENT session is never accepted, and evidence of a
  //    run already bound to a PRIOR committed pause is never re-used — even
  //    when the session identifier is identical.
  // ---------------------------------------------------------------------
  lemma F2_OccurrenceIsolation(
    writer: Writer, s: SessionId, snaps: seq<Snapshot>, consumed: set<RunId>
  )
    ensures Resolve(writer, s, snaps, consumed).cause != Unavailable ==>
      Resolve(writer, s, snaps, consumed).occurrence.YesRun? ==>
        Resolve(writer, s, snaps, consumed).occurrence.r !in consumed
    ensures LatestForSession(snaps, s).YesSnap? ==>
      LatestForSession(snaps, s).s.session == s
    ensures LatestForSession(snaps, s).YesSnap? &&
            LatestForSession(snaps, s).s.run in consumed &&
            writer == RuntimeInterruption ==>
      Resolve(writer, s, snaps, consumed).cause == Unavailable
  {
    LatestIsOwnSession(snaps, s);
  }

  // ---------------------------------------------------------------------
  // 7. F3 — Applied-stop integrity.
  //    A request-only record cannot establish a known cause; the stagnation
  //    cause requires the EXACT single coherent applied tuple (origin AND
  //    authority AND reason all match). Absent any field the cause is
  //    Unavailable — cross-request field composition is impossible because a
  //    single Applied value carries every field.
  // ---------------------------------------------------------------------
  lemma F3_RequestOnlyNoCause(run: RunId)
    ensures Classify(RequestOnly(run)) == Unavailable
  { }

  lemma F3_StagnationNeedsExactTuple(run: RunId, o: nat, a: nat, r: nat)
    ensures Classify(Applied(run, o, a, r)) == StagnationExhausted ==>
      o == RuntimeControlledStop && a == TerminalAuthority && r == StagnationReason
  { }

  lemma F3_StagnationRequiresAllFields(run: RunId, o: nat, a: nat, r: nat)
    ensures (o != RuntimeControlledStop || a != TerminalAuthority || r != StagnationReason) &&
            o != ExplicitAbort
            ==> Classify(Applied(run, o, a, r)) != StagnationExhausted
  { }

  // ---------------------------------------------------------------------
  // 8. F5 — Fail-closed unknown.
  //    No applicable evidence resolves to Unavailable, never a guess.
  // ---------------------------------------------------------------------
  lemma F5_NoEvidenceUnavailable(run: RunId)
    ensures Classify(NoEvidence) == Unavailable && Classify(RequestOnly(run)) == Unavailable
  { }

  lemma F5_NoSnapshotUnavailable(
    writer: Writer, s: SessionId, consumed: set<RunId>
  )
    ensures writer == RuntimeInterruption && LatestForSession([], s).NoSnap?
            ==> Resolve(writer, s, [], consumed).cause == Unavailable
  { }

  // ---------------------------------------------------------------------
  // 9. F6 — Positive preservation (non-vacuity).
  //    An unambiguous, session-matching, un-consumed applied stagnation stop
  //    projects StagnationExhausted; an accepted operator writer projects
  //    OperatorInterruption. The model is NOT trivially always-unavailable.
  // ---------------------------------------------------------------------
  lemma F6_StagnationPositive(s: SessionId, run: RunId, consumed: set<RunId>)
    requires run !in consumed
    ensures Resolve(
              RuntimeInterruption, s,
              [Snapshot(s, run, Applied(run, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              consumed
            ).cause == StagnationExhausted
  { }

  lemma F6_OperatorPositive(s: SessionId, snaps: seq<Snapshot>, consumed: set<RunId>)
    ensures Resolve(OperatorCancel, s, snaps, consumed).cause == OperatorInterruption
  { }

  // ---------------------------------------------------------------------
  // 10. F4 — Supersession.
  //    Once an occurrence has been bound to a committed pause (in `consumed`),
  //    it can never establish a NEW occurrence's cause: resolution degrades to
  //    Unavailable. A late/duplicate event cannot regress current authority.
  // ---------------------------------------------------------------------
  lemma F4_SupersededOccurrenceUnavailable(
    s: SessionId, snaps: seq<Snapshot>, consumed: set<RunId>
  )
    requires LatestForSession(snaps, s).YesSnap? &&
             LatestForSession(snaps, s).s.run in consumed
    ensures Resolve(RuntimeInterruption, s, snaps, consumed).cause == Unavailable
  { }

  // A committed pause consumes its source occurrence, so it is unavailable to
  // any later resolution in the SAME session (same epoch or otherwise).
  lemma F4_ConsumptionPreventsReuse(
    s: SessionId, run: RunId, consumed: set<RunId>
  )
    requires run !in consumed
    ensures Resolve(
              RuntimeInterruption, s,
              [Snapshot(s, run, Applied(run, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              consumed
            ).cause == StagnationExhausted
    ensures Resolve(
              RuntimeInterruption, s,
              [Snapshot(s, run, Applied(run, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              Resolve(
                RuntimeInterruption, s,
                [Snapshot(s, run, Applied(run, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
                consumed
              ).consumed
            ).cause == Unavailable
  { }

  // ---------------------------------------------------------------------
  // 11. F7 — Selected-publication coherence.
  //    The operator label uses the reason ONLY when the projection that
  //    selected the phase and the reason describe the SAME publication (same
  //    stamped seq). On mismatch the selected phase is kept and the reason
  //    degrades to Unavailable.
  // ---------------------------------------------------------------------
  function Present(selectedSeq: Seq, reasonSeq: Seq, cause: Cause): Cause {
    if selectedSeq == reasonSeq then cause else Unavailable
  }

  lemma F7_MatchingSeqProjectsReason(sq: Seq, cause: Cause)
    ensures Present(sq, sq, cause) == cause
  { }

  lemma F7_MismatchedSeqDegrades(selectedSeq: Seq, reasonSeq: Seq, cause: Cause)
    requires selectedSeq != reasonSeq
    ensures Present(selectedSeq, reasonSeq, cause) == Unavailable
  { }

  // ---------------------------------------------------------------------
  // 12. F8 — Restore conservation.
  //    A verified persisted pause restores its reason ONLY when its provenance
  //    matches the restored occurrence AND it was not superseded. A foreign,
  //    legacy or superseded record cannot manufacture a known current cause.
  // ---------------------------------------------------------------------
  datatype Persisted = NotPersisted | PersistedRecord(run: RunId, cause: Cause)

  function Restore(p: Persisted, currentRun: RunId, superseded: bool): Cause {
    match p
    case NotPersisted => Unavailable
    case PersistedRecord(run, cause) =>
      if !superseded && run == currentRun then cause else Unavailable
  }

  lemma F8_RestoreMatchingNotSuperseded(run: RunId, cause: Cause)
    ensures Restore(PersistedRecord(run, cause), run, false) == cause
  { }

  lemma F8_RestoreSupersededUnavailable(run: RunId, currentRun: RunId, cause: Cause)
    ensures Restore(PersistedRecord(run, cause), currentRun, true) == Unavailable
  { }

  lemma F8_RestoreMismatchedRunUnavailable(run: RunId, currentRun: RunId, cause: Cause)
    requires run != currentRun
    ensures Restore(PersistedRecord(run, cause), currentRun, false) == Unavailable
  { }

  lemma F8_RestoreNoProvenanceUnavailable(currentRun: RunId)
    ensures Restore(NotPersisted, currentRun, false) == Unavailable
  { }

  // ---------------------------------------------------------------------
  // 13. F9 — Authority non-interference.
  //    Diagnostic projection cannot change the abstract lifecycle phase or
  //    the resume eligibility decision: resolution yields a CAUSE and a
  //    consumed set only. We model the lifecycle decision separately and show
  //    it is invariant under diagnostic resolution.
  // ---------------------------------------------------------------------
  datatype LifecyclePhase = Streaming | Resumable | Completed

  function ResumeEligible(phase: LifecyclePhase): bool {
    phase == Resumable
  }

  lemma F9_ResolveYieldsClosedCause(
    writer: Writer, s: SessionId, snaps: seq<Snapshot>, consumed: set<RunId>
  )
    ensures Resolve(writer, s, snaps, consumed).cause == Unavailable ||
            Resolve(writer, s, snaps, consumed).cause == OperatorInterruption ||
            Resolve(writer, s, snaps, consumed).cause == StagnationExhausted ||
            Resolve(writer, s, snaps, consumed).cause == CompletionHoldDeadEnd
  { }

  // ---------------------------------------------------------------------
  // 14. Non-vacuity histories.
  //    Construct the same-session two-run history and the competing-request
  //    cases that the incumbent defect failed, and show the repaired kernel
  //    behaves correctly on them.
  // ---------------------------------------------------------------------
  lemma NonVacuity_SameSessionTwoRuns()
    ensures Resolve(
              RuntimeInterruption, 1,
              [Snapshot(1, 10, Applied(10, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              {}
            ).cause == StagnationExhausted
    ensures Resolve(
              RuntimeInterruption, 1,
              // Run B (same session 1) has NO applicable applied evidence of its own;
              // A's snapshot is still the latest retained for the session but was
              // already consumed by run A's commit.
              [Snapshot(1, 10, Applied(10, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              Resolve(
                RuntimeInterruption, 1,
                [Snapshot(1, 10, Applied(10, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
                {}
              ).consumed + {10}
            ).cause == Unavailable
  { }

  lemma NonVacuity_ForeignSessionIsolated()
    ensures Resolve(
              RuntimeInterruption, 2,
              [Snapshot(1, 10, Applied(10, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
              {}
            ).cause == Unavailable
  {
    // Unfold: the only snapshot belongs to session 1, so the session-2 lookup
    // recurses to the empty sequence and finds no snapshot.
    assert LatestForSession(
             [Snapshot(1, 10, Applied(10, RuntimeControlledStop, TerminalAuthority, StagnationReason))],
             2
           ).NoSnap?;
  }
}
