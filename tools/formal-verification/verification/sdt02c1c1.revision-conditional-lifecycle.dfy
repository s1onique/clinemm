// ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01
//
// SUCCESSOR verified contract for the revision-conditional single-document
// editor-buffer mutation seam. Mirrors EXACTLY the production relation in
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
//
// ADDITIVE: the C1 model `sdt02c1.revision-conditional-editor-mutation.dfy` is
// preserved unchanged. This successor SUPERSEDES the C1 `EffObs` shape, which
// conflated acknowledgement-time readback (`versionMovedAtEffect`) with the
// receiving-side guard observation, and it models the CONSUMED operation
// lifecycle that production actually executes (registry reservation, single
// dispatch, terminal absorption, identity reuse refusal).
//
// TEMPORAL PHASES ARE SEPARATE TYPES HERE:
//   proposal baseline  -> `Obs` (expectedVersion vs versionAtDispatch)
//   dispatch           -> `DispatchEv` (consumes the single dispatch slot)
//   receiving guard    -> `HostEffect` guarded by the explicit host premise
//   acknowledgement    -> `Ack` (AckAccepted | AckRejected | AckAmbiguous | AckNone)
//   later readback     -> `Readback` (never a guard value, never a commit receipt)
//
// TRUSTED EXTERNAL BOUNDARY (not proved here): the installed host's
// receiving-side guard (`MainThreadTextEditor.applyEdits` returns false without
// applying when the model version moved from the captured version) is the
// EXPLICIT PREMISE `GuardedHostPremise`. Document identity, range conversion,
// authority and API/RPC ordering are separately qualified premises, not Dafny
// proofs of editor internals or OS/disk atomicity.

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

datatype Refusal =
  | RSubjectUnavailable
  | RSubjectMismatch
  | RAuthorityRefused
  | RProposalInvalid
  | RStaleRevision
  | RIdentityReused
  | RLimitReached

datatype Outcome =
  | OCommitted
  | ONoOp
  | ORejectedStale
  | ORejectedRefused
  | ORejectedUnknown
  | OCancelled
  | OIndeterminate
  | OUnavailable

datatype Admission = Admitted | Refused(refusal: Refusal)

datatype Ack = AckAccepted | AckRejected | AckAmbiguous | AckNone

datatype Obs = Obs(
  subjectAvailable: bool,
  subjectMatches: bool,
  authorityAdmitted: bool,
  proposalValid: bool,
  expectedVersion: nat,
  versionAtDispatch: nat
)

datatype EffObs = EffObs(
  cancelledBeforeEffect: bool,
  dispatched: bool,
  acknowledgement: Ack,
  receivingGuardRejected: bool,
  planIsNoOp: bool
)

// ---------------------------------------------------------------------------
// The pure admission decision — mirrors decideRevisionConditionalAdmission
// ---------------------------------------------------------------------------

function Decide(o: Obs): Admission {
  if !o.subjectAvailable then Refused(RSubjectUnavailable)
  else if !o.subjectMatches then Refused(RSubjectMismatch)
  else if !o.authorityAdmitted then Refused(RAuthorityRefused)
  else if !o.proposalValid then Refused(RProposalInvalid)
  else if o.versionAtDispatch != o.expectedVersion then Refused(RStaleRevision)
  else Admitted
}

// The pure result classifier — mirrors classifyRevisionConditionalOutcome.
// NOTE the guard dimension is `receivingGuardRejected`, an acknowledgement-side
// fact, NEVER a post-await `host.version` readback comparison.
function Classify(a: Admission, e: EffObs): Outcome {
  if a.Refused? then
    (if a.refusal == RStaleRevision then ORejectedStale else ORejectedRefused)
  else if e.cancelledBeforeEffect then OCancelled
  else if !e.dispatched then OUnavailable
  else if e.acknowledgement == AckAmbiguous then OIndeterminate
  else if e.acknowledgement == AckAccepted then (if e.planIsNoOp then ONoOp else OCommitted)
  else if e.acknowledgement == AckRejected then
    (if e.receivingGuardRejected then ORejectedStale else ORejectedUnknown)
  else OIndeterminate
}

// ---------------------------------------------------------------------------
// The EXPLICIT EXTERNAL PREMISE — the installed receiving-side guard.
// ---------------------------------------------------------------------------

datatype HostEffect = HostEffect(
  capturedVersion: nat,
  modelVersionAtApply: nat,
  accepted: bool,
  guardRejected: bool
)

// The installed guard accepts an apply ONLY when the model version still equals
// the version captured at dispatch. `guardRejected` is a cause the host
// ESTABLISHES; an unestablished bare false is NOT a guard rejection.
predicate GuardedHostPremise(h: HostEffect) {
  (h.accepted ==> h.modelVersionAtApply == h.capturedVersion) &&
  (h.guardRejected ==> (h.modelVersionAtApply != h.capturedVersion && !h.accepted))
}

datatype Readback = Readback(
  available: bool,
  readVersion: nat,
  textEqualsBaseline: bool
)

// ---------------------------------------------------------------------------
// The consumed operation lifecycle — mirrors RevisionConditionalOperationRegistry
// ---------------------------------------------------------------------------

datatype Phase = POpen | PDispatched | PTerminal

datatype St = St(
  phase: Phase,
  admitted: bool,
  dispatchCount: nat,
  outcome: Outcome,
  committed: bool,
  ack: Ack,
  diskWritten: bool
)

datatype Ev =
  // Submission of the operation identity with an observation.
  | Submit(o: Obs)
  // Cancellation observed before dispatch.
  | CancelEv
  // The single dispatch slot is consumed.
  | DispatchEv
  // The correlated acknowledgement of the dispatched operation.
  | AckEv(e: EffObs)
  // A separate later readback observation.
  | LaterReadbackEv(rb: Readback)
  // Cancellation arriving after dispatch.
  | LateCancelEv
  // An obsolete/reused identifier with a different baseline.
  | ReusedEv

function Initial(): St {
  St(POpen, false, 0, OUnavailable, false, AckNone, false)
}

function Terminal(s: St): bool {
  s.phase == PTerminal
}

function Step(s: St, ev: Ev): St {
  if Terminal(s) then s
  else if ev.Submit? then
    if s.phase == POpen && !s.admitted then
      (match Decide(ev.o)
        case Admitted =>
          St(POpen, true, s.dispatchCount, s.outcome, s.committed, s.ack, s.diskWritten)
        case Refused(r) =>
          var oc := Classify(Refused(r), EffObs(false, false, AckNone, false, false));
          St(PTerminal, false, 0, oc, false, AckNone, s.diskWritten))
    else
      // Duplicate submission while admitted/dispatched: no re-admission and no
      // dispatch; the state is conserved.
      s
  else if ev.DispatchEv? then
    if s.phase == POpen && s.admitted && s.dispatchCount == 0 then
      St(PDispatched, true, 1, s.outcome, s.committed, s.ack, s.diskWritten)
    else s
  else if ev.CancelEv? then
    if s.admitted && s.phase == POpen && s.dispatchCount == 0 then
      St(PTerminal, s.admitted, 0, OCancelled, false, AckNone, s.diskWritten)
    else s
  else if ev.AckEv? then
    if s.phase == PDispatched then
      var oc := Classify(Admitted, ev.e);
      St(PTerminal, true, s.dispatchCount, oc, oc == OCommitted, ev.e.acknowledgement, s.diskWritten)
    else s
  else if ev.LaterReadbackEv? then
    // A later readback NEVER changes the terminal truth.
    s
  else if ev.ReusedEv? then
    // An obsolete/reused identifier cannot reopen a retired operation.
    s
  else
    // Late cancellation: a confirmed commit survives; nothing else changes.
    s
}

function RunFrom(s: St, evs: seq<Ev>): St
  decreases |evs|
{
  if |evs| == 0 then s else RunFrom(Step(s, evs[0]), evs[1..])
}

function Run(evs: seq<Ev>): St {
  RunFrom(Initial(), evs)
}

predicate Inv(s: St) {
  s.dispatchCount <= 1 && !s.diskWritten &&
  (s.committed ==> (s.phase == PTerminal && s.outcome == OCommitted))
}

// ---------------------------------------------------------------------------
// Concrete bounded proposal validation model (C1-F3)
// ---------------------------------------------------------------------------

datatype Edit = Edit(sl: nat, sc: nat, el: nat, ec: nat, textLen: nat)

function ValidEdit(lens: seq<nat>, e: Edit): bool {
  e.sl < |lens| && e.el < |lens| && e.sl <= e.el &&
  (e.sl == e.el ==> e.sc <= e.ec) &&
  e.sc <= lens[e.sl] && e.ec <= lens[e.el] &&
  e.textLen <= 1000000
}

function SamePosition(a: Edit, b: Edit): bool {
  a.sl == b.sl && a.sc == b.sc
}

function Overlaps(a: Edit, b: Edit): bool {
  a.sl == b.sl && a.sc < b.sc && b.sc < a.ec
}

predicate PairwiseDisjoint(edits: seq<Edit>) {
  forall i, j :: 0 <= i < j < |edits| ==> !SamePosition(edits[i], edits[j]) && !Overlaps(edits[i], edits[j])
}

predicate ValidPlan(lens: seq<nat>, edits: seq<Edit>) {
  |lens| <= 2000000 &&
  |edits| <= 256 &&
  (forall i :: 0 <= i < |edits| ==> ValidEdit(lens, edits[i])) &&
  PairwiseDisjoint(edits)
}

// ===========================================================================
// C1-F1 — subject/incarnation and incumbent authority conservation
// ===========================================================================

lemma C1F1_AdmittedConservesAuthority(o: Obs)
  ensures Decide(o) == Admitted ==> (
    o.subjectAvailable && o.subjectMatches && o.authorityAdmitted &&
    o.proposalValid && o.versionAtDispatch == o.expectedVersion)
{
}

lemma C1F1_RefusalPrecedenceIsFrozen(o: Obs)
  ensures !o.subjectAvailable ==> Decide(o) == Refused(RSubjectUnavailable)
  ensures o.subjectAvailable && !o.subjectMatches ==> Decide(o) == Refused(RSubjectMismatch)
  ensures o.subjectAvailable && o.subjectMatches && !o.authorityAdmitted ==> Decide(o) == Refused(RAuthorityRefused)
  ensures o.subjectAvailable && o.subjectMatches && o.authorityAdmitted && !o.proposalValid ==>
    Decide(o) == Refused(RProposalInvalid)
{
}

// ===========================================================================
// C1-F2 — exact revision-conditional effect; later movement is not the guard
// ===========================================================================

lemma C1F2_AcceptanceCompatibleWithOriginalCapturedVersion(h: HostEffect)
  requires GuardedHostPremise(h)
  requires h.accepted
  ensures h.modelVersionAtApply == h.capturedVersion
{
}

lemma C1F2_LaterReadbackDoesNotRefuteAcceptance(s: St, rb: Readback)
  requires s.phase == PTerminal && s.committed
  ensures Step(s, LaterReadbackEv(rb)) == s
  ensures Step(s, LaterReadbackEv(rb)).committed == s.committed
{
}

lemma C1F2_LaterReadbackDoesNotEstablishGuardRejection(s: St, rb: Readback)
  requires s.phase == PTerminal
  ensures Step(s, LaterReadbackEv(rb)) == s
{
}

// ===========================================================================
// C1-F3 — valid bounded proposal only
// ===========================================================================

lemma C1F3_AdmittedProposalValidated(o: Obs)
  ensures Decide(o) == Admitted ==> o.proposalValid
{
}

lemma C1F3_ValidEditWithinLineLengths(lens: seq<nat>, e: Edit)
  requires ValidEdit(lens, e)
  ensures e.sc <= lens[e.sl] && e.ec <= lens[e.el]
{
}

lemma C1F3_SamePositionInsertionRefused(a: Edit, b: Edit)
  requires SamePosition(a, b)
  ensures !PairwiseDisjoint([a, b])
{
  if PairwiseDisjoint([a, b]) {
    assert [a, b][0] == a;
    assert [a, b][1] == b;
    assert !SamePosition(a, b);
  }
}

lemma C1F3_ValidPlanExists()
  ensures ValidPlan([5, 4], [Edit(0, 0, 0, 5, 5)])
{
  var e := Edit(0, 0, 0, 5, 5);
  assert ValidEdit([5, 4], e);
  assert PairwiseDisjoint([e]);
}

// ===========================================================================
// C1-F4 — at-most-once dispatch per admitted operation, terminal absorption
// ===========================================================================

lemma C1F4_StepPreservesInv(s: St, ev: Ev)
  requires Inv(s)
  ensures Inv(Step(s, ev))
{
}

lemma C1F4_RunFromPreservesInv(s: St, evs: seq<Ev>)
  requires Inv(s)
  ensures Inv(RunFrom(s, evs))
  decreases |evs|
{
  if |evs| == 0 {
  } else {
    C1F4_StepPreservesInv(s, evs[0]);
    C1F4_RunFromPreservesInv(Step(s, evs[0]), evs[1..]);
  }
}

lemma C1F4_RunPreservesInv(evs: seq<Ev>)
  ensures Inv(Run(evs))
{
  C1F4_RunFromPreservesInv(Initial(), evs);
}

lemma C1F4_TerminalAbsorption(s: St, ev: Ev)
  requires Terminal(s)
  ensures Step(s, ev) == s
{
}

lemma C1F4_DuplicateSubmitWhileDispatched(s: St, o: Obs)
  requires s.phase == PDispatched
  ensures Step(s, Submit(o)) == s
{
}

lemma C1F4_SecondDispatchRefused(s: St)
  requires s.dispatchCount >= 1
  ensures Step(s, DispatchEv).dispatchCount == s.dispatchCount
{
}

lemma C1F4_RetryAfterAmbiguousCannotRedispatch()
  ensures var good := Obs(true, true, true, true, 1, 1);
          var s := Run([Submit(good), DispatchEv,
                        AckEv(EffObs(false, true, AckAmbiguous, false, false)),
                        Submit(good), DispatchEv]);
          s.phase == PTerminal && s.dispatchCount == 1 && s.outcome == OIndeterminate
{
}

lemma C1F4_RetryAfterRejectedUnchangedCannotRedispatch()
  ensures var good := Obs(true, true, true, true, 1, 1);
          var s := Run([Submit(good), DispatchEv,
                        AckEv(EffObs(false, true, AckRejected, false, false)),
                        Submit(good), DispatchEv]);
          s.phase == PTerminal && s.dispatchCount == 1 && s.outcome == ORejectedUnknown
{
}

lemma C1F4_ReusedIdentifierCannotReopen()
  ensures var good := Obs(true, true, true, true, 1, 1);
          var s := Run([Submit(good), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false)),
                        ReusedEv, Submit(good), DispatchEv]);
          s.phase == PTerminal && s.dispatchCount == 1 && s.outcome == OCommitted
{
}

// ===========================================================================
// C1-F5 — pre-dispatch refusal/cancellation has no effect
// ===========================================================================

lemma C1F5_RefusalNoDispatch(o: Obs)
  ensures Decide(o).Refused? ==> (
    var s := Step(Initial(), Submit(o));
    s.phase == PTerminal && !s.committed && s.dispatchCount == 0 && !s.diskWritten)
{
}

lemma C1F5_PreEffectCancelNoDispatch()
  ensures var s := Run([Submit(Obs(true, true, true, true, 1, 1)), CancelEv]);
          s.phase == PTerminal && s.outcome == OCancelled && s.dispatchCount == 0 && !s.committed
{
}

lemma C1F5_LateCancelCannotManufactureKnownNonmutation()
  ensures var good := Obs(true, true, true, true, 1, 1);
          var s := Run([Submit(good), DispatchEv, LateCancelEv]);
          s.phase == PDispatched && s.dispatchCount == 1 && s.outcome != OCancelled && !s.committed
{
}

lemma C1F5_GuardedStaleRejectionConservesNewerContent()
  ensures var s := Run([Submit(Obs(true, true, true, true, 1, 1)), DispatchEv,
                        AckEv(EffObs(false, true, AckRejected, true, false))]);
          s.phase == PTerminal && s.outcome == ORejectedStale && !s.committed && s.dispatchCount == 1
{
}

// ===========================================================================
// C1-F6 — terminal epistemic truth
// ===========================================================================

lemma C1F6_CommittedImpliesAcceptedNotNoOp(e: EffObs)
  requires e.dispatched && !e.cancelledBeforeEffect
  ensures Classify(Admitted, e) == OCommitted ==> (
    e.acknowledgement == AckAccepted && !e.planIsNoOp)
{
}

lemma C1F6_NoOpGroundedInPlanFact(e: EffObs)
  requires e.dispatched && !e.cancelledBeforeEffect
  ensures Classify(Admitted, e) == ONoOp ==> (e.acknowledgement == AckAccepted && e.planIsNoOp)
{
}

lemma C1F6_AmbiguousIsNotSuccessOrStale(e: EffObs)
  requires e.dispatched && !e.cancelledBeforeEffect && e.acknowledgement == AckAmbiguous
  ensures Classify(Admitted, e) == OIndeterminate
  ensures Classify(Admitted, e) != OCommitted
  ensures Classify(Admitted, e) != ONoOp
  ensures Classify(Admitted, e) != ORejectedStale
{
}

lemma C1F6_BareRejectionWithoutGuardCauseIsUnknown(e: EffObs)
  requires e.dispatched && !e.cancelledBeforeEffect
  requires e.acknowledgement == AckRejected && !e.receivingGuardRejected
  ensures Classify(Admitted, e) == ORejectedUnknown
{
}

lemma C1F6_GuardRejectionIsStale(e: EffObs)
  requires e.dispatched && !e.cancelledBeforeEffect
  requires e.acknowledgement == AckRejected && e.receivingGuardRejected
  ensures Classify(Admitted, e) == ORejectedStale
{
}

lemma C1F6_ConfirmedAcceptanceSurvivesReadbackAndLateCancel()
  ensures var s := Run([Submit(Obs(true, true, true, true, 1, 1)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false)),
                        LaterReadbackEv(Readback(true, 1, true)), LateCancelEv]);
          s.phase == PTerminal && s.outcome == OCommitted && s.committed && s.dispatchCount == 1
{
}

lemma C1F6_UnavailableReadbackCannotDowngrade()
  ensures var s := Run([Submit(Obs(true, true, true, true, 1, 1)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false)),
                        LaterReadbackEv(Readback(false, 0, false))]);
          s.outcome == OCommitted && s.committed
{
}

// ===========================================================================
// C1-F7 — single-document editor-buffer confinement; no implicit save
// ===========================================================================

lemma C1F7_StepNeverWritesDisk(s: St, ev: Ev)
  requires Inv(s)
  ensures !Step(s, ev).diskWritten
{
}

lemma C1F7_RunNeverWritesDisk(evs: seq<Ev>)
  ensures !Run(evs).diskWritten
{
  C1F4_RunPreservesInv(evs);
}

// ===========================================================================
// Nonvacuous witnesses (positive admission prevents an always-refuse proof)
// ===========================================================================

lemma WitnessValidCommit()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false))]);
          s.phase == PTerminal && s.outcome == OCommitted && s.committed &&
          s.dispatchCount == 1 && !s.diskWritten
{
}

lemma WitnessDefinedNoOp()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, true))]);
          s.outcome == ONoOp && !s.committed && s.dispatchCount == 1
{
}

lemma WitnessOrdinaryPostCommitVersionAdvance(h: HostEffect)
  requires GuardedHostPremise(h)
  requires h.accepted
  ensures h.modelVersionAtApply == h.capturedVersion
{
}

lemma WitnessIndependentReadbackMutationOrReversion()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false)),
                        LaterReadbackEv(Readback(true, 9, true))]);
          s.outcome == OCommitted && s.committed
{
}

lemma WitnessStaleBeforeDispatch()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 4))]);
          s.phase == PTerminal && s.outcome == ORejectedStale && s.dispatchCount == 0
{
}

lemma WitnessStaleAtHost()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckRejected, true, false))]);
          s.outcome == ORejectedStale && s.dispatchCount == 1
{
}

lemma WitnessSameUriNewIncarnation()
  ensures var s := Run([Submit(Obs(true, false, true, true, 3, 3))]);
          s.phase == PTerminal && s.outcome == ORejectedRefused && s.dispatchCount == 0
{
}

lemma WitnessAuthorityDenial()
  ensures var s := Run([Submit(Obs(true, true, false, true, 3, 3))]);
          s.phase == PTerminal && s.outcome == ORejectedRefused && s.dispatchCount == 0
{
}

lemma WitnessInvalidLineOrCharacter()
  ensures var s := Run([Submit(Obs(true, true, true, false, 3, 3))]);
          s.phase == PTerminal && s.outcome == ORejectedRefused && s.dispatchCount == 0
{
}

lemma WitnessTwoOverlappingOrSamePointEdits()
  ensures !ValidPlan([5, 4], [Edit(0, 0, 0, 3, 1), Edit(0, 2, 0, 5, 1)])
  ensures !ValidPlan([5, 4], [Edit(1, 2, 1, 2, 1), Edit(1, 2, 1, 2, 1)])
{
  var a := Edit(0, 0, 0, 3, 1);
  var b := Edit(0, 2, 0, 5, 1);
  if PairwiseDisjoint([a, b]) {
    assert [a, b][0] == a && [a, b][1] == b;
    assert !Overlaps(a, b);
  }
  var c := Edit(1, 2, 1, 2, 1);
  if PairwiseDisjoint([c, c]) {
    assert [c, c][0] == c && [c, c][1] == c;
    assert !SamePosition(c, c);
  }
}

lemma WitnessDuplicateInFlight()
  ensures var good := Obs(true, true, true, true, 3, 3);
          var s := Run([Submit(good), DispatchEv, Submit(good)]);
          s.phase == PDispatched && s.dispatchCount == 1
{
}

lemma WitnessAcknowledgementException()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckAmbiguous, false, false))]);
          s.outcome == OIndeterminate && !s.committed && s.dispatchCount == 1
{
}

lemma WitnessLateCancellationAfterCommit()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false)), LateCancelEv]);
          s.outcome == OCommitted && s.committed && s.dispatchCount == 1
{
}

lemma WitnessUnavailableReadback()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        AckEv(EffObs(false, true, AckAccepted, false, false)),
                        LaterReadbackEv(Readback(false, 0, false))]);
          s.outcome == OCommitted && s.committed
{
}
