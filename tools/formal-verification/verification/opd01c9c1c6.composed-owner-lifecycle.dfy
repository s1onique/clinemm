// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06 -- COMPOSED ACCEPTED-OWNER LIFECYCLE
// SUCCESSOR MODEL (W2, versioned over the frozen C5 model).
//
// The predecessor `opd01c9c1c5.composed-owner-lifecycle.dfy` is included BYTE-
// EXACT and never modified. This successor introduces NO new transition, NO new
// premise and NO weakened invariant: it adds ONLY the witnesses CONTINUATION-06
// W3b per-step roster needs, and the corrected S7 context.
//
//   S7  The abandoned in-flight A operation is observed AFTER an independent
//       current B has SETTLED, so the scenario starts from the settled B state
//       (`c6`), never from the settled A state (`c3`). The frozen C5 harness
//       branched S7 from `c3` (A settled), comparing an unrelated A state with
//       B. `S7_AbandonedFromSettledBIsNoOp` fixes the CONTEXT; the transition
//       itself (`ComposedStep5(c, false, input) == c`) is the conserved C5 rule.
//   S8  The positive control: from the SAME settled B state a CURRENT permitted
//       operation still proceeds (the C5 `ITrustedActivation` advances the
//       generation, clears the owner and commits Streaming).
//   F2  The RAW older non-displaced replay BINDS on the raw route while the
//       source-mapped `TransportAdmits` premise EXCLUDES it; an explicit trusted
//       reactivation after the replay re-establishes a legitimate pending-start
//       before a genuine newer start binds.
//   F3  A rejected (non-admitted) terminal is a total no-op on the composed
//       transition; an admitted applied terminal samples the arriving occurrence
//       in the translator/history WITHOUT mutating the owner.
//   F4  The three derived truthful outcomes (Resumable / Completed /
//       AwaitingFollowup) are discriminated on the SAME composed transition from
//       independent inputs; AwaitingFollowup is NEVER collapsed into Completed.
//   F5  A stateful A->B->C trace: a DIRECT matching authentic terminal duplicate
//       is an effective no-op (the raw stamp/history write is distinguished from
//       the effective settlement), and a stale foreign terminal is rejected.
//   F6  Requested-only confers no authority; a hold deposit samples the admitted
//       generation; a blocked release retains; an obsolete marker is discarded
//       WITHOUT publication; an eligible release is marker-derived and settles.

include "opd01c9c1c5.composed-owner-lifecycle.dfy"

module Opd01C9C1C6ComposedOwnerLifecycle {

  import C5 = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // SHARED SAMPLE INPUTS (independent observations, never the desired outcome)
  // =====================================================================

  function AppliedObs6(run: C8.RunId, interrupted: bool, committed: bool): C4.TerminalObservation {
    C4.TerminalObservation(C8.YesRun(run), C3.Terminal(C3.AbortedStatus, C3.Applied, C3.StagnationReasonToken, C3.YesEval(11)), interrupted, committed)
  }

  function NoBlock6(): C4.BlockerContext { C4.BlockerContext(false, true, true) }
  function Block6(): C4.BlockerContext { C4.BlockerContext(true, true, true) }

  // =====================================================================
  // S7 -- the CORRECTED abandoned-operation context.
  // =====================================================================

  // The settled-B state the production seam actually reaches: B is the bound
  // accepted owner at generation 4 and the committed phase is the settled
  // terminal phase. This is the state S7 must start from.
  function SettledBState6(): C8.State {
    C8.State(C8.YesRun(2), false, 4, C8.NoRun, C8.Translator(true, C8.YesRun(2)), C8.Resumable, 2, false, C8.NoMarker, C3.StagnationExhausted, [1, 2])
  }

  // An abandoned (non-current) in-flight operation releases AFTER B settled and
  // mutates NOTHING attributable to it -- owner, pending, displaced, generation,
  // phase, stamp, occurrence and effective count are all conserved.
  lemma S7_AbandonedFromSettledBIsNoOp(input: C5.ComposedInput5)
    ensures
      var b := C4.InitComp(SettledBState6());
      C5.ComposedStep5(b, false, input) == b &&
      C5.ComposedStep5(b, false, input).base.owner == C8.YesRun(2) &&
      !C5.ComposedStep5(b, false, input).base.pendingStart &&
      C5.ComposedStep5(b, false, input).base.generation == 4 &&
      C5.ComposedStep5(b, false, input).base.phase == C8.Resumable &&
      C5.ComposedStep5(b, false, input).base.stamp == 2 &&
      C5.ComposedStep5(b, false, input).truthful == C4.TResumable &&
      C5.ComposedStep5(b, false, input).effectiveCount == 0
  { }

  // S8 -- POSITIVE CONTROL: from the SAME settled-B state a CURRENT permitted
  // operation still proceeds.
  lemma S8_CurrentOperationProceedsFromSettledB()
    ensures
      var b := C4.InitComp(SettledBState6());
      var activated := C5.ComposedStep5(b, true, C5.ITrustedActivation);
      activated.base.pendingStart &&
      activated.base.owner.NoRun? &&
      activated.base.generation == 5 &&
      activated.truthful == C4.TStreaming &&
      activated.base.phase == C8.Streaming &&
      activated.base.displaced == C8.YesRun(2) &&
      activated.effectiveCount == b.effectiveCount
  { }

  // =====================================================================
  // F2 -- RAW older non-displaced replay vs the source-mapped legality premise.
  // =====================================================================

  // The C-pending / displaced-B state: C activated from a settled B, so the
  // single displaced slot holds B and the generation advanced to 5.
  function CPendingDisplacedB6(): C8.State {
    C8.State(C8.NoRun, true, 5, C8.YesRun(2), C8.Translator(true, C8.YesRun(2)), C8.Streaming, 2, false, C8.NoMarker, C3.StagnationExhausted, [1, 2])
  }

  // RAW replay of the OLDER non-displaced A: the single-slot guard rejects only
  // the displaced B, so the raw route BINDS the re-addressed older A. This is the
  // preserved ADVERSARIAL_SYNTHETIC counterexample -- NOT a legal local delivery.
  lemma F2_RawOlderNonDisplacedReplayBinds6()
    ensures
      var c := C4.InitComp(CPendingDisplacedB6());
      var older := C8.Occurrence(1, 1);
      older.bornGen < c.base.generation &&
      !C8.TransportAdmits(c.base, older) &&
      C4.ComposedBind(c, older.runId).base.owner == C8.YesRun(older.runId) &&
      !C4.ComposedBind(c, older.runId).base.pendingStart &&
      C4.ComposedBind(c, older.runId).base.generation == c.base.generation + 1 &&
      C4.ComposedBind(c, older.runId).base.displaced.NoRun?
  { }

  // The single displaced slot rejects ONLY the displaced B.
  lemma F2_DisplacedSlotRejectsOnlyDisplaced6()
    ensures
      var c := C4.InitComp(CPendingDisplacedB6());
      C4.ComposedBind(c, 2) == c &&
      C4.ComposedBind(c, 3).base.owner == C8.YesRun(3) &&
      !C4.ComposedBind(c, 3).base.pendingStart
  { }

  // An EXPLICIT trusted reactivation after the raw replay is what re-establishes
  // a legitimate pending-start; a genuine newer start (C, run 3) then binds.
  lemma F2_ExplicitReactivationThenGenuineCBinds6()
    ensures
      var c := C4.InitComp(CPendingDisplacedB6());
      var replayed := C4.ComposedBind(c, 1);
      var reactivated := C5.ComposedStep5(replayed, true, C5.ITrustedActivation);
      var bound := C4.ComposedBind(reactivated, 3);
      reactivated.base.pendingStart &&
      reactivated.truthful == C4.TStreaming &&
      bound.base.owner == C8.YesRun(3) &&
      !bound.base.pendingStart &&
      bound.base.generation == reactivated.base.generation + 1
  { }

  // =====================================================================
  // F3 -- atomic admission before translation on the composed transition.
  // =====================================================================

  // A terminal whose arrival identity is NOT the current accepted owner is
  // REJECTED: no translator, phase or authority change.
  lemma F3_NonAdmittedTerminalNoOp6(obs: C4.TerminalObservation, bc: C4.BlockerContext)
    requires !C8.Admits(C4.InitComp(SettledBState6()).base, obs.arriving)
    ensures C5.ComposedStep5(C4.InitComp(SettledBState6()), true, C5.ITerminal5(obs, bc)) == C4.InitComp(SettledBState6())
  { }

  // An admitted applied terminal records the arriving occurrence in the
  // translator/history WITHOUT mutating the accepted owner.
  lemma F3_AdmittedTerminalKeepsOwner6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(2, true, true);
      C8.Admits(c.base, obs.arriving) &&
      C5.ComposedStep5(c, true, C5.ITerminal5(obs, NoBlock6())).base.owner == C8.YesRun(2) &&
      C5.ComposedStep5(c, true, C5.ITerminal5(obs, NoBlock6())).base.generation == c.base.generation
  { }

  // =====================================================================
  // F4 -- the three derived truthful outcomes, discriminated and NOT collapsed.
  // =====================================================================

  // Resumable: admitted applied, no blocker, INTERRUPTED.
  lemma F4_DerivedResumable6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(2, true, true);
      C4.DerivedTruthfulPhase(c, obs, NoBlock6()) == C4.TResumable
  { }

  // Completed: admitted applied, no blocker, not interrupted, COMMITTED response.
  lemma F4_DerivedCompleted6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(2, false, true);
      C4.DerivedTruthfulPhase(c, obs, NoBlock6()) == C4.TCompleted
  { }

  // AwaitingFollowup: admitted applied, no blocker, not interrupted, NO committed
  // response -- and it is NOT Completed.
  lemma F4_DerivedAwaitingFollowupNotCompleted6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(2, false, false);
      C4.DerivedTruthfulPhase(c, obs, NoBlock6()) == C4.TAwaitingFollowup &&
      C4.DerivedTruthfulPhase(c, obs, NoBlock6()) != C4.TCompleted
  { }

  // =====================================================================
  // F5 -- stateful A->B->C: duplicate effective terminal vs raw record write.
  // =====================================================================

  // The state after a genuine C activation + C bind: C is bound and the truthful
  // phase is still Streaming (no terminal yet).
  function StreamingBoundC6(): C8.State {
    C8.State(C8.YesRun(3), false, 8, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 4, true, C8.NoMarker, C3.Unavailable, [1, 2, 3])
  }

  // The FIRST genuine applied interruption terminal settles EFFECTIVELY exactly
  // once; the DIRECT matching authentic duplicate then leaves the effective
  // count and the truthful phase unchanged, while the accepted owner is unchanged.
  lemma F5_DuplicateEffectiveTerminalSettlesOnce6()
    ensures
      var c := C4.InitComp(StreamingBoundC6());
      var obs := AppliedObs6(3, true, true);
      var once := C5.ComposedStep5(c, true, C5.ITerminal5(obs, NoBlock6()));
      var twice := C5.ComposedStep5(once, true, C5.ITerminal5(obs, NoBlock6()));
      once.truthful == C4.TResumable &&
      once.effectiveCount == 1 &&
      twice.truthful == C4.TResumable &&
      twice.effectiveCount == once.effectiveCount &&
      twice.base.owner == C8.YesRun(3)
  { }

  // A STALE FOREIGN terminal (an occurrence that is not the accepted owner) is
  // rejected outright -- neither raw record nor effective authority moves.
  lemma F5_StaleForeignTerminalRejected6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(1, true, true);
      !C8.Admits(c.base, obs.arriving) &&
      C5.ComposedStep5(c, true, C5.ITerminal5(obs, NoBlock6())) == c
  { }

  // =====================================================================
  // F6 -- requested vs applied, hold deposit/retain/discard/release.
  // =====================================================================

  // REQUESTED-ONLY (not Applied): no terminal authority, no effective settlement.
  lemma F6_RequestedOnlyNoSettlement6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var req := C4.TerminalObservation(C8.YesRun(2), C3.Terminal(C3.AbortedStatus, C3.Requested, C3.StagnationReasonToken, C3.YesEval(11)), true, false);
      C8.Admits(c.base, req.arriving) &&
      C5.ComposedStep5(c, true, C5.ITerminal5(req, NoBlock6())).truthful == c.truthful &&
      C5.ComposedStep5(c, true, C5.ITerminal5(req, NoBlock6())).effectiveCount == c.effectiveCount
  { }

  // A HOLD (outstanding blocker) withholds the terminal: phase and effective
  // count are conserved.
  lemma F6_HoldWithholdsSettlement6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(2, true, true);
      C5.ComposedStep5(c, true, C5.ITerminal5(obs, Block6())).truthful == c.truthful &&
      C5.ComposedStep5(c, true, C5.ITerminal5(obs, Block6())).effectiveCount == c.effectiveCount
  { }

  // The hold DEPOSIT samples the admitted generation and settles nothing.
  lemma F6_AdmittedDepositSamplesGeneration6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(2, true, true);
      var dep := C5.ComposedStep5(c, true, C5.IDeposit5(obs));
      dep.base.marker.YesMarker? &&
      dep.base.marker.m.generation == c.base.generation &&
      dep.effectiveCount == c.effectiveCount
  { }

  // A REJECTED deposit (non-admitted arrival) is a total no-op.
  lemma F6_RejectedDepositNoOp6()
    ensures
      var c := C4.InitComp(SettledBState6());
      var obs := AppliedObs6(1, true, true);
      !C8.Admits(c.base, obs.arriving) &&
      C5.ComposedStep5(c, true, C5.IDeposit5(obs)) == c
  { }

  // A BLOCKED release (outstanding blocker) RETAINS the marker.
  lemma F6_BlockedReleaseRetains6()
    ensures
      var mk := C8.YesMarker(C8.Marker(0, C8.YesRun(2), 4, true));
      var c := C4.InitComp(C8.State(C8.YesRun(2), false, 4, C8.NoRun, C8.Translator(true, C8.YesRun(2)), C8.Streaming, 2, false, mk, C3.Unavailable, [1, 2]));
      C5.ComposedStep5(c, true, C5.IRelease5(Block6(), C3.StagnationExhausted)) == c
  { }

  // An OBSOLETE marker (generation no longer current) is DISCARDED WITHOUT any
  // publication: phase, stamp and effective count are all conserved.
  lemma F6_ObsoleteMarkerDiscardNoPublication6()
    ensures
      var mk := C8.YesMarker(C8.Marker(0, C8.YesRun(1), 1, true));
      var c := C4.InitComp(C8.State(C8.YesRun(2), false, 4, C8.NoRun, C8.Translator(true, C8.YesRun(2)), C8.Streaming, 2, false, mk, C3.Unavailable, [1, 2]));
      var rel := C5.ComposedStep5(c, true, C5.IRelease5(NoBlock6(), C3.StagnationExhausted));
      rel.truthful == c.truthful &&
      rel.effectiveCount == c.effectiveCount &&
      rel.base.phase == c.base.phase &&
      rel.base.stamp == c.base.stamp &&
      rel.base.marker.NoMarker?
  { }

  // An ELIGIBLE release is MARKER-DERIVED: an interrupted marker resumes, an
  // ordinary marker is an open follow-up (never Completed).
  lemma F6_EligibleReleaseMarkerDerived6()
    ensures
      var mkI := C8.YesMarker(C8.Marker(0, C8.YesRun(2), 4, true));
      var cI := C4.InitComp(C8.State(C8.YesRun(2), false, 4, C8.NoRun, C8.Translator(true, C8.YesRun(2)), C8.Streaming, 2, false, mkI, C3.Unavailable, [1, 2]));
      var relI := C5.ComposedStep5(cI, true, C5.IRelease5(NoBlock6(), C3.StagnationExhausted));
      relI.truthful == C4.MarkerDerivedPhase(cI) &&
      relI.truthful == C4.TResumable &&
      relI.effectiveCount == cI.effectiveCount + 1 &&
      relI.base.marker.NoMarker? &&
      var mkO := C8.YesMarker(C8.Marker(0, C8.NoRun, 4, false));
      var cO := C4.InitComp(C8.State(C8.YesRun(2), false, 4, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Streaming, 2, false, mkO, C3.Unavailable, [1, 2]));
      var relO := C5.ComposedStep5(cO, true, C5.IRelease5(NoBlock6(), C3.StagnationExhausted));
      relO.truthful == C4.TAwaitingFollowup &&
      relO.truthful != C4.TCompleted &&
      relO.effectiveCount == cO.effectiveCount + 1
  { }

}
