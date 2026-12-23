// ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01
//
// Executable verified contract for the revision-conditional single-document
// editor-buffer mutation seam. This model mirrors EXACTLY the pure admission
// and result-classification relation in
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
// (decideRevisionConditionalAdmission / classifyRevisionConditionalOutcome)
// plus the single-document adapter lifecycle boundary (applyRevisionConditionalEdit).
//
// ADDITIVE: no frozen model is modified. Depends only on Dafny core.
//
// TRUSTED EXTERNAL BOUNDARY (not proved here): the receiving-side conditional
// effect of the installed VS Code host (MainThreadTextEditor.applyEdits rejects
// without applying when model.getVersionId() !== capturedVersion) is an EXPLICIT
// EXTERNAL PREMISE (`GuardedHost`), established by installed-host source proof
// (VSCodium 1.143.17232) and the executable adapter witness — NOT by Dafny. The
// model does not claim physical time, OS atomicity, a third-party formatter or
// disk persistence.
//
// Named properties (ACT F1..F7):
//   F1 subject/authority conservation
//   F2 exact revision-conditional admission
//   F3 validated bounded proposal
//   F4 single admission / late-event conservation
//   F5 nonmutation of pre-effect rejection
//   F6 terminal truth
//   F7 buffer/disk nonconflation

// ---------------------------------------------------------------------------
// Vocabulary — refusal, outcome, observations
// ---------------------------------------------------------------------------

datatype Refusal =
  | RSubjectUnavailable
  | RSubjectMismatch
  | RAuthorityRefused
  | RProposalInvalid
  | RStaleRevision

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

datatype Obs = Obs(
  subjectAvailable: bool,
  subjectMatches: bool,
  authorityAdmitted: bool,
  proposalValid: bool,
  expectedVersion: nat,
  versionAtEffect: nat
)

datatype EffObs = EffObs(
  cancelledBeforeEffect: bool,
  effectDispatched: bool,
  hostAccepted: bool,
  contentChanged: bool,
  acknowledgementAmbiguous: bool,
  versionMovedAtEffect: bool
)

// ---------------------------------------------------------------------------
// The pure admission decision — mirrors decideRevisionConditionalAdmission
// ---------------------------------------------------------------------------

function Decide(o: Obs): Admission {
  if !o.subjectAvailable then Refused(RSubjectUnavailable)
  else if !o.subjectMatches then Refused(RSubjectMismatch)
  else if !o.authorityAdmitted then Refused(RAuthorityRefused)
  else if !o.proposalValid then Refused(RProposalInvalid)
  else if o.versionAtEffect != o.expectedVersion then Refused(RStaleRevision)
  else Admitted
}

// The pure result classifier — mirrors classifyRevisionConditionalOutcome.
function Classify(a: Admission, e: EffObs): Outcome {
  if a.Refused? then
    (if a.refusal == RStaleRevision then ORejectedStale else ORejectedRefused)
  else if e.cancelledBeforeEffect then OCancelled
  else if !e.effectDispatched then OUnavailable
  else if e.acknowledgementAmbiguous then OIndeterminate
  else if e.hostAccepted then (if e.contentChanged then OCommitted else ONoOp)
  else if e.versionMovedAtEffect then ORejectedStale
  else ORejectedUnknown
}

// The EXPLICIT EXTERNAL PREMISE: the receiving-side guarded host accepts an
// apply only when the model version did NOT move from the captured version.
predicate GuardedHost(e: EffObs) {
  e.hostAccepted ==> !e.versionMovedAtEffect
}

// ---------------------------------------------------------------------------
// Lifecycle — single admission, cancellation boundaries, terminal truth
// ---------------------------------------------------------------------------

datatype Phase =
  | Pending
  | PhRefused
  | PhCancelled
  | AdmittedPreEffect
  | Dispatched
  | PhCommitted
  | PhNoOp
  | PhIndeterminate
  | PhRejectedStale
  | PhRejectedUnknown

datatype St = St(
  phase: Phase,
  dispatchCount: nat,
  committed: bool,
  diskWritten: bool
)

datatype Ev =
  | Submit(o: Obs)
  | CancelEv
  | DispatchEv
  | ResultEv(hostAccepted: bool, contentChanged: bool, ambiguous: bool, versionMoved: bool)
  | LateCancelEv

function Initial(): St {
  St(Pending, 0, false, false)
}

function Terminal(s: St): bool {
  s.phase == PhRefused ||
  s.phase == PhCancelled ||
  s.phase == PhCommitted ||
  s.phase == PhNoOp ||
  s.phase == PhIndeterminate ||
  s.phase == PhRejectedStale ||
  s.phase == PhRejectedUnknown
}

// The single pure transition. A terminal state absorbs every later event
// (a late cancellation cannot erase a demonstrated commit). The logical editor
// effect never sets `diskWritten` (F7).
function Step(s: St, ev: Ev): St {
  if Terminal(s) then s
  else if ev.Submit? then
    (if Admission.Admitted == Decide(ev.o) then
      St(AdmittedPreEffect, s.dispatchCount, s.committed, s.diskWritten)
    else
      St(PhRefused, s.dispatchCount, s.committed, s.diskWritten))
  else if ev.CancelEv? then
    (if s.phase == AdmittedPreEffect then
      St(PhCancelled, s.dispatchCount, s.committed, s.diskWritten)
    else s)
  else if ev.DispatchEv? then
    (if s.phase == AdmittedPreEffect && s.dispatchCount == 0 then
      St(Dispatched, s.dispatchCount + 1, s.committed, s.diskWritten)
    else s)
  else if ev.ResultEv? then
    (if s.phase == Dispatched then
      var e := EffObs(false, true, ev.hostAccepted, ev.contentChanged, ev.ambiguous, ev.versionMoved);
      var oc := Classify(Admission.Admitted, e);
      if oc == OCommitted then
        St(PhCommitted, s.dispatchCount, true, s.diskWritten)
      else if oc == ONoOp then
        St(PhNoOp, s.dispatchCount, s.committed, s.diskWritten)
      else if oc == OIndeterminate then
        St(PhIndeterminate, s.dispatchCount, s.committed, s.diskWritten)
      else if oc == ORejectedStale then
        St(PhRejectedStale, s.dispatchCount, s.committed, s.diskWritten)
      else
        St(PhRejectedUnknown, s.dispatchCount, s.committed, s.diskWritten)
    else s)
  else
    (if s.committed then s
    else if s.phase == Dispatched then s
    else St(PhCancelled, s.dispatchCount, s.committed, s.diskWritten))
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
  s.dispatchCount <= 1 && !s.diskWritten
}

// ===========================================================================
// F1 — subject/authority conservation
// ===========================================================================
lemma F1_AdmittedConservesAuthority(o: Obs)
  ensures Decide(o) == Admitted ==> (
    o.subjectAvailable && o.subjectMatches && o.authorityAdmitted &&
    o.proposalValid && o.versionAtEffect == o.expectedVersion)
{
}

// ===========================================================================
// F2 — exact revision-conditional admission
// ===========================================================================
lemma F2_ExactRevisionConditionalAdmission(o: Obs)
  ensures Decide(o) == Admitted ==> o.versionAtEffect == o.expectedVersion
  ensures Decide(o) == Refused(RStaleRevision) ==> (
    o.subjectAvailable && o.subjectMatches && o.authorityAdmitted &&
    o.proposalValid && o.versionAtEffect != o.expectedVersion)
{
}

// A stale revision is never silently replaced by the current one.
lemma F2_StaleNeverAdmitted(o: Obs)
  ensures Decide(o) == Admitted ==> o.versionAtEffect == o.expectedVersion
{
}

// ===========================================================================
// F3 — validated bounded proposal
// ===========================================================================
lemma F3_AdmittedProposalValidated(o: Obs)
  ensures Decide(o) == Admitted ==> o.proposalValid
{
}

// ===========================================================================
// F4 — single admission / late-event conservation
// ===========================================================================
lemma F4_StepPreservesInv(s: St, ev: Ev)
  requires Inv(s)
  ensures Inv(Step(s, ev))
{
}

lemma F4_RunFromPreservesInv(s: St, evs: seq<Ev>)
  requires Inv(s)
  ensures Inv(RunFrom(s, evs))
  decreases |evs|
{
  if |evs| == 0 {
  } else {
    F4_StepPreservesInv(s, evs[0]);
    F4_RunFromPreservesInv(Step(s, evs[0]), evs[1..]);
  }
}

lemma F4_RunPreservesInv(evs: seq<Ev>)
  ensures Inv(Run(evs))
{
  F4_RunFromPreservesInv(Initial(), evs);
}

// A terminal state absorbs every later event.
lemma F4_TerminalAbsorption(s: St, ev: Ev)
  requires Terminal(s)
  ensures Step(s, ev) == s
{
}

// A late cancellation after a demonstrated commit cannot erase it.
lemma F4_LateCancelConservesCommit(s: St)
  requires s.committed
  ensures Step(s, LateCancelEv) == s
  ensures Step(s, LateCancelEv).committed
{
}

lemma F4_AtMostOneDispatch(s: St, ev: Ev)
  requires Inv(s)
  ensures Step(s, ev).dispatchCount <= 1
{
  F4_StepPreservesInv(s, ev);
}

// ===========================================================================
// F5 — nonmutation of pre-effect rejection
// ===========================================================================
lemma F5_RefusalNoMutation(o: Obs)
  ensures Decide(o).Refused? ==> (
    var s := Step(Initial(), Submit(o));
    s.phase == PhRefused && !s.committed && s.dispatchCount == 0 && !s.diskWritten)
{
}

lemma F5_PreEffectCancelNoMutation()
  ensures (
    var s := Run([Submit(Obs(true, true, true, true, 1, 1)), CancelEv]);
    s.phase == PhCancelled && !s.committed && s.dispatchCount == 0 && !s.diskWritten)
{
}

// ===========================================================================
// F6 — terminal truth
// ===========================================================================
lemma F6_CommittedImpliesAccepted(e: EffObs)
  requires GuardedHost(e)
  ensures Classify(Admitted, e) == OCommitted ==> (
    e.effectDispatched && e.hostAccepted && e.contentChanged &&
    !e.acknowledgementAmbiguous && !e.versionMovedAtEffect)
{
}

lemma F6_NoOpImpliesAccepted(e: EffObs)
  ensures Classify(Admitted, e) == ONoOp ==> (
    e.effectDispatched && e.hostAccepted && !e.contentChanged)
{
}

lemma F6_AmbiguousNotProof(e: EffObs)
  requires e.acknowledgementAmbiguous
  requires !e.cancelledBeforeEffect && e.effectDispatched
  ensures Classify(Admitted, e) == OIndeterminate
  ensures Classify(Admitted, e) != OCommitted
  ensures Classify(Admitted, e) != ONoOp
{
}

// ===========================================================================
// F7 — buffer/disk nonconflation
// ===========================================================================
lemma F7_NoDiskWrite(s: St, ev: Ev)
  requires Inv(s)
  ensures !Step(s, ev).diskWritten
{
}

lemma F7_LogicalEffectNeverSaves(evs: seq<Ev>)
  ensures !Run(evs).diskWritten
{
  F4_RunPreservesInv(evs);
}

// ===========================================================================
// Nonvacuous witnesses (positive admission, every terminal alternative)
// ===========================================================================

lemma WitnessValidCommittedEdit()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        ResultEv(true, true, false, false)]);
    s.phase == PhCommitted && s.committed && s.dispatchCount == 1 && !s.diskWritten
{
}

lemma WitnessValidNoOp()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        ResultEv(true, false, false, false)]);
    s.phase == PhNoOp && !s.committed
{
}

lemma WitnessChangedRevisionBeforeEffect()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 4))]);
    s.phase == PhRefused && !s.committed && s.dispatchCount == 0
{
}

lemma WitnessSameUriDifferentIncarnation()
  ensures var s := Run([Submit(Obs(true, false, true, true, 3, 3))]);
    s.phase == PhRefused && !s.committed
{
}

lemma WitnessRefusedAuthority()
  ensures var s := Run([Submit(Obs(true, true, false, true, 3, 3))]);
    s.phase == PhRefused && !s.committed
{
}

lemma WitnessInvalidProposal()
  ensures var s := Run([Submit(Obs(true, true, true, false, 3, 3))]);
    s.phase == PhRefused && !s.committed
{
}

lemma WitnessCancelledBeforeDispatch()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), CancelEv]);
    s.phase == PhCancelled && !s.committed && s.dispatchCount == 0
{
}

lemma WitnessDuplicateSubmission()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        ResultEv(true, true, false, false),
                        Submit(Obs(true, true, true, true, 3, 3))]);
    s.phase == PhCommitted && s.dispatchCount == 1
{
}

lemma WitnessLateCancelAfterCommit()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        ResultEv(true, true, false, false), LateCancelEv]);
    s.phase == PhCommitted && s.committed && s.dispatchCount == 1
{
}

lemma WitnessAmbiguousAcknowledgement()
  ensures var s := Run([Submit(Obs(true, true, true, true, 3, 3)), DispatchEv,
                        ResultEv(false, false, true, false)]);
    s.phase == PhIndeterminate && !s.committed
{
}

lemma WitnessGuardedHostRejectsMovedVersion()
  ensures var e := EffObs(false, true, false, false, false, true);
    GuardedHost(e) && Classify(Admitted, e) == ORejectedStale
{
}
