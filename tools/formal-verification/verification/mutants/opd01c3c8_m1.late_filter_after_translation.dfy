// ACT-CLINEMM-OPD-01-C3-C8 — TERMINAL ADMISSION ATOMICITY AND SOURCE-BOUND
// FORMAL CORRESPONDENCE.
//
// VERSIONED MINIMAL SUCCESSOR of the frozen C3-C3 kernel
// (`opd01c3c3.terminal-application-authority.dfy`, byte-exact, included here,
// never modified). This model adds ONLY the three C8 discriminator families
// and the conservation obligation, importing the C3-C3 resolver /
// selected-publication kernel rather than re-defining it:
//
//   F-A1  Rejected terminal preserves current-owner semantic state, including
//         affected translator state; an admitted current event can progress
//         even without applied diagnostic evidence.
//   F-A2  Deferred deposit is permitted only for an admitted occurrence;
//         deposit cannot transfer authority to another generation. Release
//         preserves current state if obsolete; a valid current marker releases.
//   F-A3  Start acceptance is independently bound to the accepted activation:
//         any OLDER occurrence (not only the immediate predecessor) cannot
//         acquire pending successor authority; the authentic current start and
//         repeated current iterations remain possible.
//   F-C   Conserve existing owner/application and selected-publication
//         semantics, fieldwise diagnostic detail, idempotent resolver and
//         policy non-interference; distinguish current-state mutations from
//         allowed historical record writes.
//
// INDEPENDENT PREMISE FOR F-A3 (source-mapped, not assumed as the conclusion):
// the producer (`AgentRuntime`) emits `turn-started` (-> `iteration_start`)
// ONLY while the occurrence is its CURRENT run, and a successor run starts
// only after the predecessor run finished; the session-event route delivers
// those events to `handleSessionEvent` synchronously in emission order and the
// bind / supersession decisions execute before any await. This model encodes
// that ingress constraint as `TransportAdmits` and proves the incumbent
// production bind rule is sound under it. The constraint itself is exercised
// by the executed producer-boundary control `A3-excl` in
// `opd01c3c8.terminal-admission-atomicity.test.ts`.

include "../opd01c3c3.terminal-application-authority.dfy"

module Opd01C3C8TerminalAdmissionAtomicity {

  import C3 = Opd01C3C3TerminalApplicationAuthority

  type RunId = nat
  type Gen = nat

  datatype OptRun = NoRun | YesRun(r: RunId)
  datatype Phase = Streaming | Resumable | Completed | Idle

  // Translator turn-scoped interruption state (mutated by translation).
  datatype Translator = Translator(interrupted: bool, occurrence: OptRun)

  // Bounded Q5 deferred-continuation marker. `generation` is the ACCEPTED
  // owner generation sampled at admission; `occurrence` is the admitted
  // occurrence the marker was bound to.
  datatype Marker = Marker(session: C3.SessionId, occurrence: OptRun, generation: Gen, interrupted: bool)
  datatype OptMarker = NoMarker | YesMarker(m: Marker)

  // The current-owner semantic state. `history` is the separate historical
  // record (allowed writes, NOT current-owner authority).
  datatype State = State(
    owner: OptRun,
    pendingStart: bool,
    generation: Gen,
    displaced: OptRun,
    translator: Translator,
    phase: Phase,
    stamp: nat,
    running: bool,
    marker: OptMarker,
    cause: C3.Cause,
    history: seq<RunId>
  )

  // ---------------------------------------------------------------------
  // Terminal admission (the C8 atomic admission boundary).
  // ---------------------------------------------------------------------
  function Admits(st: State, arriving: OptRun): bool {
    if st.phase == Idle then true
    else if st.owner.YesRun? then arriving.YesRun? && arriving.r == st.owner.r
    else if st.pendingStart then false
    else true
  }

  // Selected publication delegated to the frozen C3-C3 resolver.
  function SelectedCause(st: State): C3.Cause {
    C3.SelectedCause(
      (if st.phase == Resumable then C3.Resumable else C3.Streaming),
      st.stamp, 0, 0,
      C3.YesReason(C3.ReasonProj(st.cause, st.stamp, 0, 0))
    )
  }

  // The ENTIRE translation + terminal-write effect, gated by admission BEFORE
  // any current-owner mutation (C8 A1).
  function ApplyTerminal(st: State, arriving: OptRun, interrupted: bool, cause: C3.Cause, committedPhase: Phase): State {
    // MUTANT M1: translation mutates the current-owner translator BEFORE admission.
    if !Admits(st, arriving) then
      State(st.owner, st.pendingStart, st.generation, st.displaced, Translator(interrupted, (if arriving.YesRun? then arriving else NoRun)), st.phase, st.stamp, st.running, st.marker, st.cause, st.history)
    else
      var t := Translator(interrupted, (if interrupted && arriving.YesRun? then arriving else NoRun));
      State(st.owner, st.pendingStart, st.generation, st.displaced,
        t, committedPhase, st.stamp + 1, false, st.marker, cause,
        if arriving.YesRun? then st.history + [arriving.r] else st.history)
  }

  // Q5 deferred deposit: an ADMITTED occurrence only; the marker is stamped
  // with the accepted generation (C8 A2).
  function Deposit(st: State, arriving: OptRun, interrupted: bool): State {
    if !Admits(st, arriving) then st
    else
      State(st.owner, st.pendingStart, st.generation, st.displaced, st.translator,
        st.phase, st.stamp, st.running,
        YesMarker(Marker(0, (if interrupted && arriving.YesRun? then arriving else NoRun), st.generation, interrupted)),
        st.cause,
        if arriving.YesRun? then st.history + [arriving.r] else st.history)
  }

  // A newer activation supersedes the accepted owner: clears the bound owner,
  // remembers the displaced occurrence, advances the generation.
  function Supersede(st: State): State {
    State(NoRun, true, st.generation + 1, (if st.owner.YesRun? then st.owner else st.displaced),
      st.translator, st.phase, st.stamp, st.running, st.marker, st.cause, st.history)
  }

  // Release of a deferred marker. Only the CURRENT accepted generation may
  // release; an obsolete marker is discarded without mutating current state.
  function Release(st: State, committedPhase: Phase, cause: C3.Cause): State {
    if st.marker.NoMarker? then st
    else if st.marker.m.generation != st.generation then
      State(st.owner, st.pendingStart, st.generation, st.displaced, st.translator,
        st.phase, st.stamp, st.running, NoMarker, st.cause, st.history)
    else
      State(st.owner, st.pendingStart, st.generation, st.displaced, st.translator,
        committedPhase, st.stamp + 1, st.running, NoMarker, cause, st.history)
  }

  // Production start-binding rule (the incumbent C7 rule, unchanged).
  function BindStart(st: State, r: RunId): State {
    if st.owner.YesRun? then
      if r == st.owner.r then
        State(st.owner, false, st.generation, st.displaced, st.translator, st.phase, st.stamp, st.running, st.marker, st.cause, st.history)
      else st
    else if st.pendingStart then
      if st.displaced.YesRun? && r == st.displaced.r then st
      else
        State(YesRun(r), false, st.generation + 1, NoRun, st.translator, st.phase, st.stamp, st.running, st.marker, st.cause, st.history)
    else
      State(YesRun(r), false, st.generation + 1, st.displaced, st.translator, st.phase, st.stamp, st.running, st.marker, st.cause, st.history)
  }

  // Transport ingress constraint (source-mapped independent premise):
  // an occurrence carries the activation generation at which the producer
  // started its run. The producer emits an occurrence's start ONLY while that
  // occurrence is its current run, so at the pending-start boundary an
  // arriving start belongs to the CURRENT generation unless it is a mid-run
  // iteration of the currently bound owner.
  datatype Occurrence = Occurrence(runId: RunId, bornGen: Gen)

  function TransportAdmits(st: State, occ: Occurrence): bool {
    if st.owner.YesRun? && occ.runId == st.owner.r then true
    else occ.bornGen == st.generation
  }

  // =====================================================================
  // F-A1 — ADMISSION BEFORE CURRENT-OWNER MUTATION
  // =====================================================================

  // A rejected terminal preserves the WHOLE current-owner semantic state,
  // including the affected translator interruption state.
  lemma FA1_RejectedTerminalPreservesCurrentOwner(st: State, arriving: OptRun, interrupted: bool, cause: C3.Cause, committedPhase: Phase)
    requires !Admits(st, arriving)
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase) == st
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).translator == st.translator
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).phase == st.phase
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).stamp == st.stamp
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).running == st.running
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).owner == st.owner
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).marker == st.marker
  { }

  // An ADMITTED current terminal progresses (phase/seq/translator) EVEN WHEN
  // the diagnostic cause is Unavailable (no applied evidence).
  lemma FA1_AdmittedTerminalProgressesWithoutEvidence(st: State, arriving: OptRun, interrupted: bool, committedPhase: Phase)
    requires Admits(st, arriving)
    requires committedPhase != st.phase
    ensures ApplyTerminal(st, arriving, interrupted, C3.Unavailable, committedPhase).phase == committedPhase
    ensures ApplyTerminal(st, arriving, interrupted, C3.Unavailable, committedPhase).stamp == st.stamp + 1
    ensures ApplyTerminal(st, arriving, interrupted, C3.Unavailable, committedPhase).owner == st.owner
    ensures ApplyTerminal(st, arriving, interrupted, C3.Unavailable, committedPhase).translator.interrupted == interrupted
  { }

  // A rejected terminal may still be written to the SEPARATE historical record
  // while the current-owner state is preserved (allowed historical writes).
  lemma FA1_HistoricalWriteSeparateFromCurrentOwnerMutation(st: State, arriving: OptRun, interrupted: bool, cause: C3.Cause, committedPhase: Phase)
    requires !Admits(st, arriving)
    requires arriving.YesRun?
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).phase == st.phase
    ensures ApplyTerminal(st, arriving, interrupted, cause, committedPhase).stamp == st.stamp
  { }

  // =====================================================================
  // F-A2 — DEFERRED ADMISSION BEFORE GENERATION STAMPING
  // =====================================================================

  // A rejected terminal deposits NOTHING (cannot replace an existing valid
  // successor marker nor create one under the successor's generation).
  lemma FA2_RejectedTerminalDepositsNothing(st: State, arriving: OptRun, interrupted: bool)
    requires !Admits(st, arriving)
    ensures Deposit(st, arriving, interrupted) == st
    ensures Deposit(st, arriving, interrupted).marker == st.marker
    ensures Deposit(st, arriving, interrupted).generation == st.generation
  { }

  // An admitted deposit is bound to the ACCEPTED generation and admitted
  // occurrence; it cannot transfer authority to another generation.
  lemma FA2_AdmittedDepositBindsAcceptedGeneration(st: State, arriving: OptRun, interrupted: bool)
    requires Admits(st, arriving)
    ensures Deposit(st, arriving, interrupted).marker.YesMarker?
    ensures Deposit(st, arriving, interrupted).marker.m.generation == st.generation
    ensures Deposit(st, arriving, interrupted).generation == st.generation
    ensures interrupted && arriving.YesRun? ==> Deposit(st, arriving, interrupted).marker.m.occurrence == arriving
  { }

  // An OBSOLETE marker (deposited before supersession) cannot release: the
  // current phase and seq are preserved when it is discarded.
  lemma FA2_ObsoleteMarkerReleasePreservesCurrentState(st: State, committedPhase: Phase, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation != st.generation
    ensures Release(st, committedPhase, cause).phase == st.phase
    ensures Release(st, committedPhase, cause).stamp == st.stamp
    ensures Release(st, committedPhase, cause).owner == st.owner
    ensures Release(st, committedPhase, cause).translator == st.translator
    ensures Release(st, committedPhase, cause).marker == NoMarker
  { }

  // Supersession after a legitimate deposit makes that marker obsolete: the
  // release preserves the successor's current state. (A marker deposited at
  // the accepted generation is older than the supersession's generation.)
  lemma FA2_SupersededMarkerCannotMutateSuccessor(st: State, committedPhase: Phase, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation == st.generation
    ensures Release(Supersede(st), committedPhase, cause).phase == (Supersede(st)).phase
    ensures Release(Supersede(st), committedPhase, cause).stamp == (Supersede(st)).stamp
    ensures Release(Supersede(st), committedPhase, cause).owner == NoRun
    ensures Release(Supersede(st), committedPhase, cause).pendingStart
  { }

  // A VALID CURRENT marker releases: the committed phase advances and seq moves.
  lemma FA2_CurrentMarkerReleases(st: State, committedPhase: Phase, cause: C3.Cause)
    requires st.marker.YesMarker?
    requires st.marker.m.generation == st.generation
    ensures Release(st, committedPhase, cause).phase == committedPhase
    ensures Release(st, committedPhase, cause).stamp == st.stamp + 1
    ensures Release(st, committedPhase, cause).marker == NoMarker
  { }

  // =====================================================================
  // F-A3 — MULTI-OCCURRENCE OWNER ADOPTION (under the transport premise)
  // =====================================================================

  // Any OLDER occurrence (born at an earlier generation) is EXCLUDED by the
  // ingress constraint at the pending-start boundary — not only the immediate
  // predecessor.
  lemma FA3_TransportExcludesOlderStart(st: State, occ: Occurrence)
    requires st.pendingStart
    requires st.owner.NoRun?
    requires occ.bornGen < st.generation
    ensures !TransportAdmits(st, occ)
  { }

  // An arrival that the transport admits at the pending-start boundary IS the
  // authentic successor occurrence: the production bind rule adopts it.
  // The displaced occurrence was displaced BY the supersession that created
  // this generation, so a run born at the current generation cannot be the
  // displaced one (explicit premise, not a conclusion).
  lemma FA3_AdmittedArrivalBindsAuthenticSuccessor(st: State, occ: Occurrence)
    requires st.pendingStart
    requires st.owner.NoRun?
    requires TransportAdmits(st, occ)
    requires !(st.displaced.YesRun? && st.displaced.r == occ.runId)
    ensures BindStart(st, occ.runId).owner == YesRun(occ.runId)
    ensures !BindStart(st, occ.runId).pendingStart
  { }

  // The displaced immediate predecessor (a legitimately arriving mid-run
  // iteration while its run is still the current one) cannot take authority.
  lemma FA3_DisplacedPredecessorRejected(st: State, r: RunId)
    requires st.pendingStart
    requires st.owner.NoRun?
    requires st.displaced == YesRun(r)
    ensures BindStart(st, r) == st
  { }

  // A repeated iteration of the SAME bound run stays valid (O4 conservation).
  lemma FA3_RepeatedCurrentIterationValid(st: State, r: RunId)
    requires st.owner == YesRun(r)
    ensures BindStart(st, r).owner == YesRun(r)
    ensures !BindStart(st, r).pendingStart
    ensures BindStart(st, r).generation == st.generation
  { }

  // A DIFFERENT occurrence cannot rebind a bound successor without a
  // supersession (O3 conservation).
  lemma FA3_BoundSuccessorCannotBeRebound(st: State, r: RunId)
    requires st.owner.YesRun?
    requires r != st.owner.r
    ensures BindStart(st, r) == st
  { }

  // =====================================================================
  // F-C — CONSERVATION OF THE FROZEN C3-C3 SEMANTICS
  // =====================================================================

  // Diagnostic evidence non-interference: two different causes produce the
  // SAME lifecycle effect (phase/seq/owner/translator) for an admitted
  // terminal; only the selected cause differs.
  lemma FC_DiagnosticNonInterference(st: State, arriving: OptRun, interrupted: bool, c1: C3.Cause, c2: C3.Cause, committedPhase: Phase)
    requires Admits(st, arriving)
    ensures ApplyTerminal(st, arriving, interrupted, c1, committedPhase).phase ==
            ApplyTerminal(st, arriving, interrupted, c2, committedPhase).phase
    ensures ApplyTerminal(st, arriving, interrupted, c1, committedPhase).stamp ==
            ApplyTerminal(st, arriving, interrupted, c2, committedPhase).stamp
    ensures ApplyTerminal(st, arriving, interrupted, c1, committedPhase).owner ==
            ApplyTerminal(st, arriving, interrupted, c2, committedPhase).owner
    ensures ApplyTerminal(st, arriving, interrupted, c1, committedPhase).translator ==
            ApplyTerminal(st, arriving, interrupted, c2, committedPhase).translator
  { }

  // Selected-publication coherence is conserved: the frozen C3-C3 projection
  // yields the committed cause for the current stamp, and degrades for a
  // mismatched stamp.
  lemma FC_SelectedPublicationCoherence(st: State, cause: C3.Cause, sq: C3.Seq, t: C3.TaskId, ep: C3.Epoch)
    ensures C3.SelectedCause(C3.Resumable, sq, t, ep, C3.YesReason(C3.ReasonProj(cause, sq, t, ep))) == cause
  { }

  lemma FC_SelectedPublicationDegradesOnMismatch(sq1: C3.Seq, sq2: C3.Seq, t: C3.TaskId, ep: C3.Epoch, cause: C3.Cause)
    requires sq1 != sq2
    ensures C3.SelectedCause(C3.Resumable, sq1, t, ep, C3.YesReason(C3.ReasonProj(cause, sq2, t, ep))) == C3.Unavailable
  { }

  // Fieldwise diagnostic detail conservation (mixed validity preserves valid
  // siblings, omits only the malformed field) — delegated to the frozen
  // C3-C3 kernel obligation.
  lemma FC_FieldwiseDetailConserved(s: C3.SessionId, run: C3.RunId)
    ensures C3.Resolve(C3.RuntimeInterruption, C3.YesExpected(C3.Expected(s, run)),
              [C3.Snapshot(s, run, C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)),
                [C3.Request(run, 11, C3.Counts(C3.Valid(5), C3.Malformed, C3.Valid(2), C3.Valid(2), C3.Valid(3), C3.Valid(4)))])]).cause == C3.StagnationExhausted
  {
    C3.QF5_MixedValidityHeadlinePreserved(s, run);
  }
}
