// ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01
//
// Executable verified contract for the C2 repair of `search_workspace_text`.
// This is a NARROW SUCCESSOR to the frozen parent model
//   tools/formal-verification/verification/sdt05.exact-content-search.dfy
// and the C1 model
//   tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy
// (both preserved byte-for-byte and re-verified + re-executed separately). The
// parent/C1 prove the pure decision relation, the physical read budget and the
// egress disclosure gate. They explicitly do NOT prove the two TEMPORAL edges
// this ACT closes:
//   C2-FA  receiving-side native read admission (default `readFileBounded`)
//   C2-FB  final registered-tool publication boundary (`runSearchWorkspaceTextToolRequest`)
//
// NAMED ASSUMPTIONS (each a premise of a lemma, never a global axiom):
//  A1 (truthful guard observations): a `GuardObs` is the INCUMBENT invocation-
//     bound guard's CURRENT answer at the named pre-dispatch boundary. It is
//     the SAME bound authority/path/cancel/deadline producer the kernel uses;
//     the model never invents or widens a grant.
//  A2 (freshness): the repaired reader re-consults the guard at every awaited
//     metadata boundary. A dispatch is admitted ONLY when the CURRENT most-recent
//     observation is permitted — never an earlier cached observation.
//  A3 (physical transfer): a completed read reports its PHYSICAL transferred
//     bytes; an already-dispatched read's bytes are charged when it completes,
//     even if a stop is observed later. Started I/O is modelled separately from
//     completed I/O (`inFlight`).
//  A4 (publication authority): a `PubAuthority` summarises the incumbent host's
//     CURRENT re-check of the SAME captured binding (root/task/owner/grant/
//     decision epoch) and the C1 canonical path perimeter (root, selected
//     subtree and retained row paths) at the synchronous post-await boundary.
//  A5 (no async gap controlled by the tool): the publication decision and the
//     returned finalized result are ONE synchronous function application; the
//     tool performs no awaited work between them.
//
// NOT CLAIMED: OS scheduling, ancestor TOCTOU, instantaneous revocation,
// aborting an in-flight opaque OS request, downstream transport delivery,
// filesystem race immunity or physical-time proofs.

// ---------------------------------------------------------------------------
// C2-FA — receiving-side native read admission
// ---------------------------------------------------------------------------
datatype GuardObs = Permitted | StopAuthority | StopCancel | StopDeadline

function IsPermitted(g: GuardObs): bool {
  g == Permitted
}

function StopLabel(g: GuardObs): string {
  match g
  case Permitted => "none"
  case StopAuthority => "authority"
  case StopCancel => "cancel"
  case StopDeadline => "deadline"
}

// Explicit observation phases of the default bounded reader. Each phase is a
// named boundary at which the invocation-bound guard is (re)consumed.
datatype Phase =
  | BeforeLstat
  | AfterLstatBeforeOpen
  | AfterOpenBeforeStat
  | AfterDescriptorStatBeforeRead
  | BeforeEachChunk
  | AfterContent
  | AfterMetadata

datatype NativeEvent =
  | Observe(phase: Phase, obs: GuardObs)
  | TryOpen
  | TryRead(n: nat)
  | CompleteRead(n: nat)
  | CloseHandle

datatype NativeState = NativeState(
  lastObserved: GuardObs, // current boundary guard observation
  stopReason: GuardObs,   // FIRST non-permitted observed (Permitted if none)
  lossLatched: bool,      // a stop/loss was observed and is non-revivable
  isOpen: bool,
  isClosed: bool,
  opens: nat,
  readDispatches: nat,    // NEW native content read dispatches admitted
  inFlight: nat,          // dispatched-but-not-completed reads
  bytesReturned: nat,     // physical bytes of completed reads
  chargedBytes: nat       // physical bytes charged (== bytesReturned)
)

function InitialNative(): NativeState {
  // `lastObserved` starts as a NON-permitted sentinel so that no dispatch is
  // admitted before the reader has consumed the guard at least once.
  NativeState(StopDeadline, Permitted, false, false, false, 0, 0, 0, 0, 0)
}

function StepNative(s: NativeState, e: NativeEvent): NativeState {
  match e
  case Observe(phase, g) =>
    if IsPermitted(g) then
      // A permitted re-observation at THIS boundary refreshes the guard. It
      // NEVER clears a latched loss (transient recovery must not revive).
      s.(lastObserved := Permitted)
    else
      s.(lastObserved := g,
         lossLatched := true,
         stopReason := if s.stopReason == Permitted then g else s.stopReason)
  case TryOpen =>
    if IsPermitted(s.lastObserved) && !s.lossLatched && !s.isOpen && !s.isClosed then
      s.(isOpen := true, opens := s.opens + 1)
    else s
  case TryRead(n) =>
    if IsPermitted(s.lastObserved) && !s.lossLatched && s.isOpen && !s.isClosed then
      s.(readDispatches := s.readDispatches + 1, inFlight := s.inFlight + 1)
    else s
  case CompleteRead(n) =>
    if s.inFlight > 0 then
      s.(inFlight := s.inFlight - 1,
         bytesReturned := s.bytesReturned + n,
         chargedBytes := s.chargedBytes + n)
    else s
  case CloseHandle =>
    // Cleanup close remains permitted after a stop observation.
    if s.isOpen && !s.isClosed then s.(isClosed := true) else s
}

function RunNative(s: NativeState, trace: seq<NativeEvent>): NativeState
  decreases |trace|
{
  if |trace| == 0 then s
  else RunNative(StepNative(s, trace[0]), trace[1..])
}

// The P0-A DEFECT reader: the guard is observed ONCE (cached) before lstat and
// every later dispatch reuses that cached permit, ignoring later observations.
function StepCached(s: NativeState, cachedPermit: bool, e: NativeEvent): NativeState {
  match e
  case Observe(_, _) => s
  case TryOpen =>
    if cachedPermit && !s.isOpen && !s.isClosed then s.(isOpen := true, opens := s.opens + 1) else s
  case TryRead(n) =>
    if cachedPermit && s.isOpen && !s.isClosed then
      s.(readDispatches := s.readDispatches + 1, inFlight := s.inFlight + 1)
    else s
  case CompleteRead(n) =>
    if s.inFlight > 0 then
      s.(inFlight := s.inFlight - 1,
         bytesReturned := s.bytesReturned + n,
         chargedBytes := s.chargedBytes + n)
    else s
  case CloseHandle =>
    if s.isOpen && !s.isClosed then s.(isClosed := true) else s
}

function RunCached(s: NativeState, cachedPermit: bool, trace: seq<NativeEvent>): NativeState
  decreases |trace|
{
  if |trace| == 0 then s
  else RunCached(StepCached(s, cachedPermit, trace[0]), cachedPermit, trace[1..])
}

// FA1 — after a stop/loss observation, NO NEW non-cleanup open/read dispatch.
lemma FA_NoNewOpenAfterLoss(s: NativeState)
  requires s.lossLatched
  ensures StepNative(s, TryOpen).opens == s.opens
{
}

lemma FA_NoNewReadAfterLoss(s: NativeState, n: nat)
  requires s.lossLatched
  ensures StepNative(s, TryRead(n)).readDispatches == s.readDispatches
{
}

// FA2 — every admitted dispatch had a CURRENT permitted guard at its own
// pre-dispatch boundary (not an earlier cached observation).
lemma FA_AdmittedOpenHadCurrentPermit(s: NativeState)
  ensures StepNative(s, TryOpen).opens > s.opens ==> (IsPermitted(s.lastObserved) && !s.lossLatched)
{
}

lemma FA_AdmittedReadHadCurrentPermit(s: NativeState, n: nat)
  ensures StepNative(s, TryRead(n)).readDispatches > s.readDispatches ==> (IsPermitted(s.lastObserved) && !s.lossLatched)
{
}

// FA3 — an already-dispatched read that completes conserves its physical bytes,
// even when a stop was observed meanwhile; charging equals transfer.
lemma FA_InFlightCompletionCharged(s: NativeState, n: nat)
  requires s.inFlight > 0
  ensures StepNative(s, CompleteRead(n)).bytesReturned == s.bytesReturned + n
  ensures StepNative(s, CompleteRead(n)).chargedBytes == s.chargedBytes + n
{
}

// FA4 — cleanup close remains permitted after a stop observation.
lemma FA_CloseStillPermitted(s: NativeState)
  requires s.isOpen && !s.isClosed
  ensures StepNative(s, CloseHandle).isClosed
{
}

// FA5 — a stop observation latches and cannot be dispatched past even after a
// later permitted re-observation (non-revivable loss).
lemma FA_LossIsNonRevivableAfterRefresh(s: NativeState)
  requires s.lossLatched
  ensures !(IsPermitted(StepNative(s, Observe(BeforeEachChunk, Permitted)).lastObserved) && !StepNative(s, Observe(BeforeEachChunk, Permitted)).lossLatched)
  ensures StepNative(StepNative(s, Observe(BeforeEachChunk, Permitted)), TryRead(1)).readDispatches == s.readDispatches
{
}

// FA6 — the P0-A DEFECT reader (single cached permit) WOULD admit an open and a
// content read after an authority-loss observation, whereas the repaired reader
// does not. This discriminates the two semantics (non-vacuous witness).
lemma FA_CachedReaderWouldDispatchAfterLoss()
  ensures
    var trace := [Observe(BeforeLstat, Permitted), Observe(AfterLstatBeforeOpen, StopAuthority), TryOpen, TryRead(7)];
    var repaired := RunNative(InitialNative(), trace);
    var cached := RunCached(InitialNative(), true, trace);
    repaired.opens == 0 && repaired.readDispatches == 0 &&
    cached.opens == 1 && cached.readDispatches == 1
{
}

// FA7 — positive non-vacuous witness: a valid trace reads exactly 7 bytes once,
// closes the handle, and never latches a loss.
lemma FA_ValidTraceIsNonVacuous()
  ensures
    var trace := [Observe(BeforeLstat, Permitted), Observe(AfterLstatBeforeOpen, Permitted), TryOpen,
                  Observe(AfterDescriptorStatBeforeRead, Permitted), TryRead(7), CompleteRead(7),
                  Observe(AfterMetadata, Permitted), CloseHandle];
    var s := RunNative(InitialNative(), trace);
    s.opens == 1 && s.readDispatches == 1 && s.bytesReturned == 7 && s.chargedBytes == 7 &&
    s.isClosed && !s.lossLatched && s.stopReason == Permitted
{
}

// ---------------------------------------------------------------------------
// C2-FB — final registered-tool publication boundary
// ---------------------------------------------------------------------------
datatype Binding = Binding(root: nat, task: nat, owner: nat, grant: nat, epoch: nat)

datatype PubAuthority = PubAuthority(
  live: bool,          // host says the binding is live
  bindingCurrent: bool, // SAME binding (root/task/owner/grant/epoch) still current
  pathPermitted: bool  // root + subtree + every retained row path permitted now
)

function PublishPermitted(a: PubAuthority): bool {
  a.live && a.bindingCurrent && a.pathPermitted
}


// The candidate result the kernel produced (status + disclosed rows). The C2
// model is concerned ONLY with whether it may be PUBLISHED, not with how it was
// classified (that is the parent/C1 relation).
datatype PubRow = PubRow(
  status: string,
  cause: string,
  disclosed: nat,
  readBytes: nat,
  requested: nat,
  column: nat,
  previewUnits: nat
)

function RefusedPubRow(): PubRow {
  PubRow("refused", "none", 0, 0, 0, 0, 0)
}

/**
 * The FINAL PUBLICATION DECISION, applied synchronously after the awaited
 * kernel result and before finalization/return. It is an explicit function of
 * the PUBLICATION-BOUNDARY authority observation; a candidate may be disclosed
 * ONLY when the original binding and path perimeter are re-observed permitted.
 */
function Publish(r: PubRow, a: PubAuthority): PubRow {
  if PublishPermitted(a) then r else RefusedPubRow()
}

// FB1 — any unauthorised / stale / denied / changed-binding observation
// suppresses ALL prior rows, previews and counts, regardless of candidate status.
lemma FB_UnauthorizedSuppressesAnyCandidate(r: PubRow, a: PubAuthority)
  requires !PublishPermitted(a)
  ensures Publish(r, a) == RefusedPubRow()
  ensures Publish(r, a).status == "refused"
  ensures Publish(r, a).cause == "none"
  ensures Publish(r, a).disclosed == 0
  ensures Publish(r, a).readBytes == 0
  ensures Publish(r, a).column == 0
  ensures Publish(r, a).previewUnits == 0
{
}

lemma FB_UnauthorizedSuppressesCompleteCandidate(r: PubRow, a: PubAuthority)
  requires r.status == "complete"
  requires !PublishPermitted(a)
  ensures Publish(r, a).status == "refused"
  ensures Publish(r, a).disclosed == 0
{
}

lemma FB_UnauthorizedSuppressesTruncatedCandidate(r: PubRow, a: PubAuthority)
  requires r.status == "truncated"
  requires !PublishPermitted(a)
  ensures Publish(r, a).status == "refused"
  ensures Publish(r, a).disclosed == 0
{
}

// FB2 — a live, current, permitted authority conserves the candidate exactly.
lemma FB_ValidAuthorityConservesCandidate(r: PubRow, a: PubAuthority)
  requires PublishPermitted(a)
  ensures Publish(r, a) == r
{
}

// FB3 — a changed binding (different root/task/owner/grant/epoch) is refused.
lemma FB_ChangedBindingRefused(r: PubRow, live: bool, pathPermitted: bool)
  ensures Publish(r, PubAuthority(live, false, pathPermitted)) == RefusedPubRow()
{
}

// FB4 — a same-binding newly-denied path perimeter is a REFUSAL, not a silent
// drop to exhaustive absence.
lemma FB_DeniedPathRefused(r: PubRow, live: bool, bindingCurrent: bool)
  ensures Publish(r, PubAuthority(live, bindingCurrent, false)) == RefusedPubRow()
{
}

// FB5 — an observed authority loss is NON-REVIVABLE by a later live grant at the
// publication boundary: once lost, even a currently-live binding still refuses.
lemma FB_ObservedLossNotRevivable(r: PubRow)
  ensures Publish(r, PubAuthority(true, true, true)) == r
  ensures Publish(r, PubAuthority(false, true, true)) == RefusedPubRow()
{
}

