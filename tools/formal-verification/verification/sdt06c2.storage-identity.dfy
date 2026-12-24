// ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
//
// SUCCESSOR / DELTA model of the finite decision and composition relation
// consumed by the bounded read-only Git-history inspection kernel
// (`apps/vscode/src/sdk/git-history-inspection.ts`,
//  `git-history-inspection-decision.ts`, `repository-inspection-tool.ts`).
//
// It extends the FROZEN parent model `sdt06.bounded-git-history.dfy` (preserved
// byte-exact) with the two C2 obligations and the C1 repair deltas the parent
// model does not cover:
//
//   SDT06-C2 F2-A  effective NESTED object-storage admission (a nested store is
//                  not admitted merely because its enclosing directory is);
//   SDT06-C2 F2-B  original FILESYSTEM storage identity across observed
//                  operation boundaries, with permanent latching, no recapture
//                  of the HEAD pin and suppression of publication;
//   SDT06-C1 F1/F3 lossless path identity + complete NUL terminal framing;
//   SDT06-C1 F4   shallow parent truth (parentsComplete = complete && graph);
//   SDT06-C1 F5   authority-loss DOMINANCE over a prior complete/partial/
//                  cancelled outcome.
//
// NAMED PREMISES (premises of the correspondence gate — NOT axioms; this file
// contains no `assume`):
//   P1  a native Git observation (exit class, tree/parent header, frame) is the
//       ACTUAL observation of the installed Git;
//   P2  the raw-byte transport is faithful and bounded (exact retained bytes,
//       never a decoded approximation);
//   P3  the host/authority path observation is correct (root, binding epoch);
//   P4  at each modelled boundary the filesystem identity observation
//       (`dev`/`ino`/type) is the ACTUAL local observation of that path;
//   P5  the stop/deadline and the bounded process transport are cooperative.
//
// NOT CLAIMED: OS/filesystem race freedom, Git internal algorithms, hard
// wall-clock guarantees, kernel-level read confinement or snapshot immutability.

// ---------------------------------------------------------------------------
// F2-A — effective storage perimeter admission (nested storage is explicit)
// ---------------------------------------------------------------------------
datatype CompKind = KDir | KFile

datatype EntryObs = ODir | OFile | OSymlink | OUnreadable

datatype Component = Component(relPath: string, required: CompKind, observed: EntryObs)

function Admits(observed: EntryObs, required: CompKind): bool {
  match required
  case KDir => observed == ODir
  case KFile => observed == OFile
}

function ComponentAdmitted(c: Component): bool {
  Admits(c.observed, c.required)
}

function PerimeterAdmitted(cs: seq<Component>): bool
  decreases |cs|
{
  if |cs| == 0 then true
  else ComponentAdmitted(cs[0]) && PerimeterAdmitted(cs[1..])
}

lemma PerimeterAdmittedImpliesAllAdmitted(cs: seq<Component>, i: nat)
  requires PerimeterAdmitted(cs) && i < |cs|
  ensures ComponentAdmitted(cs[i])
  decreases |cs|
{
  if i == 0 {
  } else {
    PerimeterAdmittedImpliesAllAdmitted(cs[1..], i - 1);
  }
}

// The F2-A obligation: ONE unadmitted effective component (a symlinked or
// unreadable nested object store) refuses the WHOLE perimeter.
lemma F2A_UnadmittedComponentRefuses(cs: seq<Component>, i: nat)
  requires i < |cs| && !ComponentAdmitted(cs[i])
  ensures !PerimeterAdmitted(cs)
{
  if PerimeterAdmitted(cs) {
    PerimeterAdmittedImpliesAllAdmitted(cs, i);
    assert false;
  }
}

lemma F2A_SymlinkNestedStoreRefused(relPath: string, required: CompKind)
  ensures !ComponentAdmitted(Component(relPath, required, OSymlink))
{
}

lemma F2A_UnreadableNestedStoreRefused(relPath: string, required: CompKind)
  ensures !ComponentAdmitted(Component(relPath, required, OUnreadable))
{
}

// A required DIRECTORY is never satisfied by a regular file (a loose fan-out or
// pack directory replaced by a file is not storage).
lemma F2A_FileIsNotADirectory(relPath: string)
  ensures !ComponentAdmitted(Component(relPath, KDir, OFile))
{
}

lemma F2A_AdmittedLooseAndPackedStore()
  ensures PerimeterAdmitted(
    [Component("", KDir, ODir),
     Component(".git/objects", KDir, ODir),
     Component(".git/objects/info", KDir, ODir),
     Component(".git/objects/pack", KDir, ODir),
     Component(".git/objects/pack/pack-1.pack", KFile, OFile)])
{
}

// ---------------------------------------------------------------------------
// F2-B — original filesystem storage identity, latching and publication
// ---------------------------------------------------------------------------
datatype Identity = Identity(dev: nat, ino: nat)

datatype BoundComponent = BoundComponent(relPath: string, original: Identity, observed: Identity)

function IdentityIntact(bs: seq<BoundComponent>): bool
  decreases |bs|
{
  if |bs| == 0 then true
  else bs[0].original == bs[0].observed && IdentityIntact(bs[1..])
}

lemma IdentityIntactImpliesAllIntact(bs: seq<BoundComponent>, i: nat)
  requires IdentityIntact(bs) && i < |bs|
  ensures bs[i].original == bs[i].observed
  decreases |bs|
{
  if i == 0 {
  } else {
    IdentityIntactImpliesAllIntact(bs[1..], i - 1);
  }
}

// The boundary decision: the ORIGINAL host binding must still be current AND
// the ORIGINAL filesystem identity must be intact AND the effective perimeter
// must still be admitted. Canonical pathname equality is a SEPARATE, weaker
// observation that is deliberately NOT sufficient.
datatype Observation = Observation(
  bindingCurrent: bool,
  pathTextEqual: bool,
  identityIntact: bool,
  perimeterAdmitted: bool
)

function BoundaryIntact(o: Observation): bool {
  o.bindingCurrent && o.identityIntact && o.perimeterAdmitted
}

// The F2-B obligation: equal canonical pathname text is NOT identity.
lemma F2B_EqualPathIsNotIdentity(bindingCurrent: bool, admitted: bool)
  ensures !BoundaryIntact(Observation(bindingCurrent, true, false, admitted))
{
}

// A substituted storage object at an equal path (one component identity changed)
// is not intact.
lemma F2B_SubstitutedComponentIsNotIntact(bs: seq<BoundComponent>, i: nat)
  requires i < |bs| && bs[i].original != bs[i].observed
  ensures !IdentityIntact(bs)
{
  if IdentityIntact(bs) {
    IdentityIntactImpliesAllIntact(bs, i);
    assert false;
  }
}

// Kernel state: the loss flag is MONOTONE (once observed, always lost), which is
// what forbids any later dispatch, rebind or HEAD recapture.
datatype KernelState = KernelState(
  lost: bool,
  invocations: nat,
  headPinned: bool,
  head: string,
  cancelled: bool,
  truncatedBy: string
)

function InitialKernel(): KernelState {
  KernelState(false, 0, false, "", false, "none")
}

// ONE re-consumption of the original binding/identity at a real boundary.
function ObserveLoss(k: KernelState, o: Observation): KernelState {
  if k.lost || BoundaryIntact(o) then k else k.(lost := true)
}

function RunObservations(k: KernelState, trace: seq<Observation>): KernelState
  decreases |trace|
{
  if |trace| == 0 then k
  else RunObservations(ObserveLoss(k, trace[0]), trace[1..])
}

// A dispatch is permitted only while no loss has been observed.
function Dispatch(k: KernelState): bool {
  !k.lost
}

// The pin is captured ONCE at admission and never recaptured: a later loss does
// not change which HEAD was pinned, and it never installs a substituted HEAD.
function Recapture(k: KernelState, substituted: string): KernelState {
  if !k.lost && !k.headPinned then k.(headPinned := true, head := substituted) else k
}

lemma F2B_LossLatches(k: KernelState, o: Observation)
  requires k.lost
  ensures ObserveLoss(k, o).lost
{
}

lemma F2B_LossLatchesThroughHealthyObservation(k: KernelState, healthy: Observation)
  requires k.lost && BoundaryIntact(healthy)
  ensures ObserveLoss(k, healthy).lost && !Dispatch(ObserveLoss(k, healthy))
{
}

lemma F2B_NoDispatchAfterLoss(k: KernelState, o: Observation)
  requires k.lost
  ensures !Dispatch(ObserveLoss(k, o))
{
}

lemma F2B_ObservedLossDisablesDispatch(k: KernelState, o: Observation)
  requires !k.lost && !BoundaryIntact(o)
  ensures ObserveLoss(k, o).lost && !Dispatch(ObserveLoss(k, o))
{
}

// No HEAD recapture after an observed loss (a substituted fixture's HEAD can
// never be adopted).
lemma F2B_NoHeadRecaptureAfterLoss(k: KernelState, substituted: string)
  requires k.lost
  ensures Recapture(k, substituted).head == k.head
  ensures Recapture(k, substituted).headPinned == k.headPinned
{
}

// ---------------------------------------------------------------------------
// C1 delta — F1/F3 lossless path identity + complete NUL terminal framing
// ---------------------------------------------------------------------------
datatype Frame = Frame(terminatedNul: bool, pairedTokens: bool, validUtf8: bool, nonEmptyPath: bool)

function FrameAccepted(f: Frame): bool {
  f.terminatedNul && f.pairedTokens && f.validUtf8 && f.nonEmptyPath
}

// A record stream is admitted only when EVERY frame is accepted; a malformed
// stream is a typed refusal, never a shortened-but-successful row list.
function StreamAdmitted(fs: seq<Frame>): bool
  decreases |fs|
{
  if |fs| == 0 then true else FrameAccepted(fs[0]) && StreamAdmitted(fs[1..])
}

lemma StreamAdmittedImpliesAllAccepted(fs: seq<Frame>, i: nat)
  requires StreamAdmitted(fs) && i < |fs|
  ensures FrameAccepted(fs[i])
  decreases |fs|
{
  if i == 0 {
  } else {
    StreamAdmittedImpliesAllAccepted(fs[1..], i - 1);
  }
}

lemma F1_MissingTerminalNulRefusesStream(fs: seq<Frame>, i: nat)
  requires i < |fs| && !fs[i].terminatedNul
  ensures !StreamAdmitted(fs)
{
  if StreamAdmitted(fs) {
    StreamAdmittedImpliesAllAccepted(fs, i);
    assert false;
  }
}

lemma F1_InvalidUtf8PathRefusesStream(fs: seq<Frame>, i: nat)
  requires i < |fs| && !fs[i].validUtf8
  ensures !StreamAdmitted(fs)
{
  if StreamAdmitted(fs) {
    StreamAdmittedImpliesAllAccepted(fs, i);
    assert false;
  }
}

lemma F1_ValidStrictUtf8StreamAdmitted(fs: seq<Frame>)
  requires forall i :: 0 <= i < |fs| ==> FrameAccepted(fs[i])
  ensures StreamAdmitted(fs)
  decreases |fs|
{
  if |fs| == 0 {
  } else {
    assert FrameAccepted(fs[0]);
    F1_ValidStrictUtf8StreamAdmitted(fs[1..]);
  }
}

// ---------------------------------------------------------------------------
// C1 delta — F4 shallow parent truth
// ---------------------------------------------------------------------------
function ParentsComplete(parentsWithinCeiling: bool, graphComplete: bool): bool {
  parentsWithinCeiling && graphComplete
}

lemma F4_ShallowGraphNeverAssertsExactRoot(parents: bool)
  ensures !ParentsComplete(parents, false)
{
}

lemma F4_CompleteGraphConservesExactRoot()
  ensures ParentsComplete(true, true)
{
}

// ---------------------------------------------------------------------------
// Composition — receiving outcome, authority-loss dominance and publication
// ---------------------------------------------------------------------------
datatype Receiving = Receiving(
  operandAdmitted: bool,
  perimeterAdmitted: bool,
  requestedInvocations: nat,
  requestedRows: nat,
  streamAdmitted: bool,
  scopeExhausted: bool,
  cancelled: bool,
  lost: bool
)

// Invocation count as actually DISPATCHED: an unadmitted perimeter or operand
// dispatches NOTHING.
function Dispatched(r: Receiving): nat {
  if !r.operandAdmitted || !r.perimeterAdmitted then 0 else r.requestedInvocations
}

// Admitted rows: an unadmitted frame stream, an unadmitted perimeter or a lost
// authority yields NONE.
function AdmittedRows(r: Receiving): nat {
  if r.lost || !r.streamAdmitted || !r.perimeterAdmitted then 0 else r.requestedRows
}

// Terminal status precedence of the receiving kernel: authority loss dominates
// a prior completion, truncation or cancellation.
function ReceivingStatus(r: Receiving): string {
  if r.lost then "refused"
  else if r.cancelled then "cancelled"
  else if !r.operandAdmitted then "unsupported_input"
  else if !r.perimeterAdmitted then "refused"
  else if !r.streamAdmitted then "truncated"
  else if !r.scopeExhausted then "truncated"
  else "complete"
}

function ReceivingReason(r: Receiving): string {
  if r.lost then "authority_unavailable"
  else if r.cancelled then "cancelled"
  else if !r.operandAdmitted then "request_invalid"
  else if !r.perimeterAdmitted then "out_of_scope"
  else "none"
}

// A truncated outcome carries its truncation cause in the typed `truncatedBy`
// field, NOT in `reason`; `reason` is reserved for refused/cancelled.
function HeadExposed(r: Receiving): bool {
  if r.lost then false
  else if !r.operandAdmitted || !r.perimeterAdmitted then false
  else true
}

// The reported (model-visible) invocation counter: a latched authority loss
// suppresses the counters exactly like the identities and rows.
function ReportedInvocations(r: Receiving): nat {
  if r.lost then 0 else Dispatched(r)
}

function DispatchHappened(r: Receiving): bool {
  ReportedInvocations(r) > 0
}

// Reported `scopeComplete`: exhaustion observed, and nothing suppressed it.
function ScopeComplete(r: Receiving): bool {
  if r.lost then false
  else if !r.operandAdmitted || !r.perimeterAdmitted then false
  else if r.cancelled then false
  else if !r.streamAdmitted then false
  else r.scopeExhausted
}

// The reported captured-HEAD presence: the pin is disclosed only from an
// admitted receiving path that never observed an authority loss, and only when
// the pin was actually captured.
function HeadReported(r: Receiving, headCaptured: bool): bool {
  if r.lost then false
  else if !r.operandAdmitted || !r.perimeterAdmitted then false
  else headCaptured
}

lemma F2B_LossNeverReportsHead(r: Receiving, headCaptured: bool)
  requires r.lost
  ensures !HeadReported(r, headCaptured)
  ensures ReportedInvocations(r) == 0
  ensures !ScopeComplete(r)
{
}

lemma F2A_UnadmittedPerimeterReportsNothing(r: Receiving, headCaptured: bool)
  requires !r.perimeterAdmitted
  ensures !HeadReported(r, headCaptured)
  ensures ReportedInvocations(r) == 0
  ensures !ScopeComplete(r)
  ensures !DispatchHappened(r)
{
}

lemma F2A_RefusalPrecedesDispatch(r: Receiving)
  requires !r.perimeterAdmitted
  ensures Dispatched(r) == 0
  ensures AdmittedRows(r) == 0
  ensures !HeadExposed(r)
{
}

lemma F1_RejectedOperandNeverDispatches(r: Receiving)
  requires !r.operandAdmitted
  ensures Dispatched(r) == 0
  ensures !HeadExposed(r)
{
}

lemma F5_LossDominatesPriorCompletion(r: Receiving)
  requires r.lost
  ensures ReceivingStatus(r) == "refused"
  ensures ReceivingReason(r) == "authority_unavailable"
  ensures AdmittedRows(r) == 0
  ensures !HeadExposed(r)
{
}

lemma F5_LossDominatesPriorCancellation(r: Receiving)
  requires r.lost && r.cancelled
  ensures ReceivingStatus(r) == "refused"
{
}

lemma F5_LossDominatesPriorTruncation(r: Receiving)
  requires r.lost && !r.streamAdmitted
  ensures ReceivingStatus(r) == "refused"
  ensures AdmittedRows(r) == 0
{
}

lemma F4_TruncatedStreamNeverComplete(r: Receiving)
  requires !r.streamAdmitted
  ensures ReceivingStatus(r) != "complete"
  ensures AdmittedRows(r) == 0
{
}

lemma F3_IncompleteScopeNeverComplete(r: Receiving)
  requires !r.scopeExhausted
  ensures ReceivingStatus(r) != "complete"
{
}

datatype PubAuth = PubAuth(bindingCurrent: bool, pathsPermitted: bool, storageIntact: bool)

function PublishPermittedC2(a: PubAuth): bool {
  a.bindingCurrent && a.pathsPermitted && a.storageIntact
}

datatype PublishedC2 = PublishedC2(status: string, reason: string, rows: nat, headExposed: bool)

function PublishC2(r: Receiving, a: PubAuth): PublishedC2 {
  if PublishPermittedC2(a) then
    PublishedC2(ReceivingStatus(r), ReceivingReason(r), AdmittedRows(r), HeadExposed(r))
  else
    PublishedC2("refused", "authority_unavailable", 0, false)
}

lemma F5_OuterBindingLossSuppressesEverything(r: Receiving)
  ensures PublishC2(r, PubAuth(false, true, true)).rows == 0
  ensures PublishC2(r, PubAuth(false, true, true)).status == "refused"
  ensures !PublishC2(r, PubAuth(false, true, true)).headExposed
{
}

lemma F5_OuterPathDenialSuppressesEverything(r: Receiving)
  ensures PublishC2(r, PubAuth(true, false, true)).rows == 0
  ensures PublishC2(r, PubAuth(true, false, true)).status == "refused"
  ensures !PublishC2(r, PubAuth(true, false, true)).headExposed
{
}

lemma F2B_OuterStorageSwapSuppressesEverything(r: Receiving)
  ensures PublishC2(r, PubAuth(true, true, false)).rows == 0
  ensures PublishC2(r, PubAuth(true, true, false)).status == "refused"
  ensures !PublishC2(r, PubAuth(true, true, false)).headExposed
{
}

lemma F5_PermittedPublicationConserves(r: Receiving)
  ensures PublishC2(r, PubAuth(true, true, true)).status == ReceivingStatus(r)
  ensures PublishC2(r, PubAuth(true, true, true)).rows == AdmittedRows(r)
{
}

// The published `scopeComplete` / `dispatch` fields: a suppressed publication
// reports NEITHER (every counter and identity is suppressed exactly like rows).
function PublishedComplete(r: Receiving, a: PubAuth): bool {
  if PublishPermittedC2(a) then ScopeComplete(r) else false
}

function PublishedDispatch(r: Receiving, a: PubAuth): bool {
  if PublishPermittedC2(a) then DispatchHappened(r) else false
}

lemma F2B_SuppressedPublicationReportsNothing(r: Receiving)
  ensures !PublishedComplete(r, PubAuth(true, true, false))
  ensures !PublishedDispatch(r, PubAuth(true, true, false))
  ensures PublishC2(r, PubAuth(true, true, false)).rows == 0
  ensures !PublishC2(r, PubAuth(true, true, false)).headExposed
{
}

// ---------------------------------------------------------------------------
// F6 — final UTF-8 envelope: exact fit, whole-row trim, infeasible cap
// ---------------------------------------------------------------------------
datatype EnvelopeRow = EnvelopeRow(
  status: string,
  reason: string,
  rows: nat,
  head: bool,
  complete: bool,
  dispatch: bool
)

// `b` is the actual serialized byte size of the candidate, `cap` the
// host-owned output ceiling and `minEnv` the absolute minimal legal envelope.
function EnvelopeResult(b: nat, cap: nat, minEnv: nat, baseRows: nat): EnvelopeRow {
  if cap < minEnv then
    EnvelopeRow("refused", "request_invalid", 0, false, false, false)
  else if b <= cap then
    EnvelopeRow("complete", "none", baseRows, true, true, true)
  else
    EnvelopeRow("truncated", "none", if baseRows > 0 then baseRows - 1 else 0, true, false, true)
}

lemma F6_InfeasibleCapRefusesBeforeWork(cap: nat, minEnv: nat, b: nat, baseRows: nat)
  requires cap < minEnv
  ensures EnvelopeResult(b, cap, minEnv, baseRows).status == "refused"
  ensures EnvelopeResult(b, cap, minEnv, baseRows).reason == "request_invalid"
  ensures EnvelopeResult(b, cap, minEnv, baseRows).rows == 0
  ensures !EnvelopeResult(b, cap, minEnv, baseRows).dispatch
  ensures !EnvelopeResult(b, cap, minEnv, baseRows).complete
{
}

lemma F6_ExactFitConserves(cap: nat, minEnv: nat, baseRows: nat)
  requires cap >= minEnv
  ensures EnvelopeResult(cap, cap, minEnv, baseRows).status == "complete"
  ensures EnvelopeResult(cap, cap, minEnv, baseRows).rows == baseRows
  ensures EnvelopeResult(cap, cap, minEnv, baseRows).complete
{
}

lemma F6_OneOverTrimDemotesCompleteness(cap: nat, minEnv: nat, baseRows: nat)
  requires cap >= minEnv && cap >= 1 && baseRows >= 1
  ensures EnvelopeResult(cap + 1, cap, minEnv, baseRows).status == "truncated"
  ensures !EnvelopeResult(cap + 1, cap, minEnv, baseRows).complete
  ensures EnvelopeResult(cap + 1, cap, minEnv, baseRows).rows == baseRows - 1
{
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses (executable, no proof shortcuts)
// ---------------------------------------------------------------------------
lemma NonVacuous_PositiveLooseStore()
  ensures
    var r := Receiving(true, true, 3, 1, true, true, false, false);
    Dispatched(r) == 3 && AdmittedRows(r) == 1 && ReceivingStatus(r) == "complete" &&
    ReceivingReason(r) == "none" && HeadExposed(r) &&
    PublishC2(r, PubAuth(true, true, true)).status == "complete"
{
}

lemma NonVacuous_UnadmittedNestedPackRefuses()
  ensures
    var r := Receiving(true, false, 3, 1, true, true, false, false);
    Dispatched(r) == 0 && AdmittedRows(r) == 0 && ReceivingStatus(r) == "refused" &&
    ReceivingReason(r) == "out_of_scope" && !HeadExposed(r)
{
  F2A_RefusalPrecedesDispatch(Receiving(true, false, 3, 1, true, true, false, false));
}

lemma NonVacuous_LossLatchesAndSuppresses()
  ensures
    var k0 := InitialKernel();
    var k1 := RunObservations(k0, [Observation(true, true, true, true)]);
    var k2 := RunObservations(k1, [Observation(true, true, false, true)]);
    var k3 := RunObservations(k2, [Observation(true, true, true, true)]);
    var r := Receiving(true, true, 3, 2, true, true, false, k3.lost);
    k2.lost && k3.lost && !Dispatch(k3) && AdmittedRows(r) == 0 &&
    ReceivingStatus(r) == "refused" && ReceivingReason(r) == "authority_unavailable" &&
    !HeadExposed(r) && PublishC2(r, PubAuth(true, true, true)).rows == 0
{
  var k0 := InitialKernel();
  var k1 := RunObservations(k0, [Observation(true, true, true, true)]);
  var k2 := RunObservations(k1, [Observation(true, true, false, true)]);
  var k3 := RunObservations(k2, [Observation(true, true, true, true)]);
  F2B_ObservedLossDisablesDispatch(k1, Observation(true, true, false, true));
  assert k2.lost;
  F2B_LossLatchesThroughHealthyObservation(k2, Observation(true, true, true, true));
  assert k3.lost;
  F5_LossDominatesPriorCompletion(Receiving(true, true, 3, 2, true, true, false, k3.lost));
}

lemma NonVacuous_ShallowParentsNeverExact()
  ensures
    !ParentsComplete(true, false) && !ParentsComplete(false, false) &&
    ReceivingStatus(Receiving(true, true, 3, 1, true, false, false, false)) == "truncated"
{
}

lemma NonVacuous_MalformedStreamNeverComplete()
  ensures
    var fs := [Frame(true, true, true, true), Frame(false, true, true, true)];
    var r := Receiving(true, true, 3, 2, StreamAdmitted(fs), true, false, false);
    !StreamAdmitted(fs) && AdmittedRows(r) == 0 && ReceivingStatus(r) == "truncated"
{
  F1_MissingTerminalNulRefusesStream([Frame(true, true, true, true), Frame(false, true, true, true)], 1);
}
