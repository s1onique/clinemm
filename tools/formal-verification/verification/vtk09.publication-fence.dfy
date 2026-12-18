// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
//
// Source-linked formal model of the production publication-fencing authority
// `PublishedTaskStateStore` (apps/vscode/src/sdk/published-task-state.ts) and
// its read fence `projectControlSeamTaskState`
// (apps/vscode/src/sdk/control-seam/control-seam-authority.ts).
//
// Domain abstraction (only the fields the production decision compares):
//   identity     = (sessionId, taskId)  (opaque, equality-only)
//   epoch        = process-wide monotone conversation fence (MessageIdMinter.epoch)
//   stateVersion = publication ordering cursor within an identity+epoch
//   projectionSeq= carried provenance payload (varied so replacement/corruption is detectable)
//
// State/transition representation (W3 lifecycle contract):
//   Store     = OptRecord          (production `record: PublishedTaskState | undefined`)
//   Authority = (store, currentEpoch)   (store + live controller epoch)
//   Capture   = PublishedTaskStateStore.capture
//   Invalidate= PublishedTaskStateStore.invalidate  (epoch bump + clear in production)
//   ReadFence = projectControlSeamTaskState (sessionId/taskId/epoch equality)

datatype Record = Record(
  sessionId: string,
  taskId: string,
  epoch: nat,
  stateVersion: nat,
  projectionSeq: nat
)

datatype OptRecord = NoRecord | Rec(rec: Record)
datatype Store = Store(record: OptRecord)
datatype Authority = Authority(store: Store, currentEpoch: nat)

predicate SameIdentity(cur: Record, r: Record) {
  cur.sessionId == r.sessionId && cur.taskId == r.taskId
}

// Post-VTK-09 production decision (`PublishedTaskStateStore.capture`).
predicate Accept(cur: Record, r: Record) {
  if r.epoch < cur.epoch then
    false
  else if SameIdentity(cur, r) then
    !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)
  else
    true
}

// Pre-VTK-09 defective decision (epoch fence nested inside the identity scope).
predicate AcceptDefective(cur: Record, r: Record) {
  if SameIdentity(cur, r) then
    !(r.epoch < cur.epoch) && !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)
  else
    true
}

function Apply(cur: Record, r: Record): Record {
  if Accept(cur, r) then r else cur
}

function ApplyDefective(cur: Record, r: Record): Record {
  if AcceptDefective(cur, r) then r else cur
}

// Full capture over the store state. An EMPTY store always accepts a
// well-formed publication (production: `if (current)` is skipped).
function CaptureAccepted(s: Store, r: Record): bool {
  match s.record
  case NoRecord => true
  case Rec(cur) => Accept(cur, r)
}

function CaptureState(s: Store, r: Record): Store {
  match s.record
  case NoRecord => Store(Rec(r))
  case Rec(cur) => if Accept(cur, r) then Store(Rec(r)) else Store(Rec(cur))
}

function Invalidate(s: Store): Store {
  Store(NoRecord)
}

// Read fence (`projectControlSeamTaskState`): a record projects only when the
// active session/task/epoch all match the record.
predicate ReadFence(rec: Record, sid: string, tid: string, ep: nat) {
  rec.sessionId == sid && rec.taskId == tid && rec.epoch == ep
}

function ProjectPresent(s: Store, sid: string, tid: string, ep: nat): bool {
  match s.record
  case NoRecord => false
  case Rec(rec) => ReadFence(rec, sid, tid, ep)
}

function ProjectedRecord(s: Store, sid: string, tid: string, ep: nat): OptRecord {
  match s.record
  case NoRecord => NoRecord
  case Rec(rec) => if ReadFence(rec, sid, tid, ep) then Rec(rec) else NoRecord
}

// ---------- Universal verified properties (proofs are actual bodies) ----------

// F02: a superseded-context (lower-epoch) candidate is rejected across ANY identity.
lemma L_F02_StaleContextExcluded(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

// F04: scope isolation — a lower-epoch publication from ONE identity cannot
// authorise itself against ANOTHER identity's newer fenced state.
lemma L_F04_CrossIdentityScopeIsolated(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires !SameIdentity(cur, r)
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

// F04/F05: within one identity+epoch, an equal/older stateVersion is rejected.
lemma L_F05_OrderingWithinEpoch(cur: Record, r: Record)
  requires SameIdentity(cur, r)
  requires r.epoch == cur.epoch
  requires r.stateVersion <= cur.stateVersion
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

// F05 positive: strictly newer version within identity+epoch advances.
lemma L_F05_NewerVersionAdmitted(cur: Record, r: Record)
  requires SameIdentity(cur, r)
  requires r.epoch == cur.epoch
  requires r.stateVersion > cur.stateVersion
  ensures Accept(cur, r)
  ensures Apply(cur, r) == r
{
}

// F06: a genuinely newer context (higher epoch) IS admitted — owner change.
lemma L_F06_SuccessorEpochAdmitted(cur: Record, r: Record)
  requires r.epoch > cur.epoch
  ensures Accept(cur, r)
  ensures Apply(cur, r) == r
{
}

// F01: non-vacuity — a permitted current-context publication is admitted.
lemma L_F01_CurrentAuthorityAdmitted(cur: Record, r: Record)
  requires r.epoch > cur.epoch
  ensures Accept(cur, r)
{
}

// F03: once a newer epoch is installed, an old writer cannot recover authority
// merely by a high sequence — the epoch fence dominates.
lemma L_F03_RetiredWriterCannotRecover(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires r.stateVersion > cur.stateVersion
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

// F08: exact record conservation on refusal (atomic rejection).
lemma L_F08_RejectionConserves(cur: Record, r: Record)
  requires !Accept(cur, r)
  ensures Apply(cur, r) == cur
  ensures CaptureState(Store(Rec(cur)), r) == Store(Rec(cur))
  ensures !CaptureAccepted(Store(Rec(cur)), r)
{
}

// F01 (empty init): an EMPTY store admits any publication.
lemma L_F01_EmptyStoreAdmits(r: Record)
  ensures CaptureAccepted(Store(NoRecord), r)
  ensures CaptureState(Store(NoRecord), r) == Store(Rec(r))
{
}

// F07: invalidate clears the record (empty window).
lemma L_F07_InvalidateEmpties(s: Store)
  ensures Invalidate(s) == Store(NoRecord)
  ensures !ProjectPresent(Invalidate(s), "sA", "tA", 0)
{
}

// F07: an empty window admits the next publication; the reseed installs it.
lemma L_F07_ReseedAfterInvalidate(s: Store, r: Record)
  ensures CaptureAccepted(Invalidate(s), r)
  ensures CaptureState(Invalidate(s), r) == Store(Rec(r))
{
}

// F09: read fence — matching identity+epoch projects the stored record.
lemma L_F09_ReadFenceMatching(rec: Record)
  ensures ProjectPresent(Store(Rec(rec)), rec.sessionId, rec.taskId, rec.epoch)
  ensures ProjectedRecord(Store(Rec(rec)), rec.sessionId, rec.taskId, rec.epoch) == Rec(rec)
{
}

// F09: read fence — any mismatch (identity OR epoch) yields no projection.
lemma L_F09_ReadFenceMismatch(rec: Record, sid: string, tid: string, ep: nat)
  requires rec.sessionId != sid || rec.taskId != tid || rec.epoch != ep
  ensures !ProjectPresent(Store(Rec(rec)), sid, tid, ep)
  ensures ProjectedRecord(Store(Rec(rec)), sid, tid, ep) == NoRecord
{
}

// ---------- Repair characterization (bidirectional) ----------

// The repair differs from the defect EXACTLY on {lower epoch AND different identity}.
lemma L_Repair_DiffersOnlyOnCrossIdentityStale(cur: Record, r: Record)
  ensures (Accept(cur, r) != AcceptDefective(cur, r)) <==> (r.epoch < cur.epoch && !SameIdentity(cur, r))
{
}

// On that class the POST-STATE also differs: the defective decision accepts and
// replaces the record, the repaired decision rejects and conserves it.
lemma L_Repair_PostStateDiffersOnCrossIdentityStale(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires !SameIdentity(cur, r)
  ensures AcceptDefective(cur, r) && !Accept(cur, r)
  ensures ApplyDefective(cur, r) == r
  ensures Apply(cur, r) == cur
  ensures Apply(cur, r) != ApplyDefective(cur, r)
{
  assert cur != r;
}

// Outside the class the two decisions AND post-states agree.
lemma L_Repair_AgreesOutsideClass(cur: Record, r: Record)
  requires !(r.epoch < cur.epoch && !SameIdentity(cur, r))
  ensures Accept(cur, r) == AcceptDefective(cur, r)
  ensures Apply(cur, r) == ApplyDefective(cur, r)
{
}

// ---------- F11: trace composition over the declared transition alphabet ----------
//
// Transition alphabet: a finite trace is a sequence of
//   EvCapture(r)  — a publication attempt carrying candidate record r
//   EvBump        — an epoch boundary: bump the current epoch AND clear the store
//                    (production resetMessageTranslatorAndFence: bumpEpoch()+invalidate())
// The ONLY external premise is the snapshot-epoch well-formedness
// `r.epoch <= currentEpoch` (a snapshot is minted at the live epoch, which never
// decreases). It is made explicit as a per-event precondition below.

datatype Event =
  | EvCapture(r: Record)
  | EvBump

predicate WFEvent(a: Authority, e: Event) {
  match e
  case EvCapture(r) => r.epoch <= a.currentEpoch
  case EvBump => true
}

function Step(a: Authority, e: Event): Authority {
  match e
  case EvCapture(r) => Authority(CaptureState(a.store, r), a.currentEpoch)
  case EvBump => Authority(Invalidate(a.store), a.currentEpoch + 1)
}

function Run(a: Authority, es: seq<Event>): Authority
  decreases |es|
{
  if |es| == 0 then a else Run(Step(a, es[0]), es[1..])
}

// Every event is well-formed at its own pre-state.
function WFEvents(a: Authority, es: seq<Event>): bool
  decreases |es|
{
  if |es| == 0 then true
  else WFEvent(a, es[0]) && WFEvents(Step(a, es[0]), es[1..])
}

// Inductive invariant: any stored record's epoch never exceeds the live epoch.
predicate Inv(a: Authority) {
  match a.store.record
  case NoRecord => true
  case Rec(rec) => rec.epoch <= a.currentEpoch
}

lemma L_F11_StepPreservesInv(a: Authority, e: Event)
  requires Inv(a)
  requires WFEvent(a, e)
  ensures Inv(Step(a, e))
{
  match e {
    case EvBump =>
    case EvCapture(r) =>
      match a.store.record {
        case NoRecord =>
        case Rec(cur) =>
          if Accept(cur, r) {
          } else {
          }
      }
  }
}

lemma L_F11_TraceInvariant(a: Authority, es: seq<Event>)
  requires Inv(a)
  requires WFEvents(a, es)
  ensures Inv(Run(a, es))
  decreases |es|
{
  if |es| > 0 {
    L_F11_StepPreservesInv(a, es[0]);
    L_F11_TraceInvariant(Step(a, es[0]), es[1..]);
  }
}

// currentEpoch never decreases across any single step or any trace.
lemma L_F11_StepCurrentEpochMonotone(a: Authority, e: Event)
  ensures Step(a, e).currentEpoch >= a.currentEpoch
{
  match e {
    case EvBump =>
    case EvCapture(r) =>
  }
}

lemma L_F11_TraceCurrentEpochMonotone(a: Authority, es: seq<Event>)
  ensures Run(a, es).currentEpoch >= a.currentEpoch
  decreases |es|
{
  if |es| > 0 {
    L_F11_StepCurrentEpochMonotone(a, es[0]);
    L_F11_TraceCurrentEpochMonotone(Step(a, es[0]), es[1..]);
  }
}

// ---------- W3 (C2): lifecycle authority conservation ----------
//
// DECLARED LIFECYCLE ALPHABET (production-backed, C2 W1 source inventory):
//   LECapture(r)          PublishedTaskStateStore.capture(record)
//   LEOwnershipChange(o)  resetMessageTranslatorAndFence: bumpEpoch() + invalidate()
//                         + the new publication owner (sessionId, taskId)
//   LEEpochAdvance        raiseCancelFence: bumpEpoch() WITHOUT invalidate()
//   LEInvalidate          clearTask / dispose: invalidate() WITHOUT bumpEpoch()
//
// The ACTUAL authoritative owner is the live publication identity sampled at
// snapshot construction (SdkController.getStateToPostToWebview):
//   owner = (sessions.getActiveSession().sessionId, this.task.taskId)
// It is NOT "whichever candidate is in the store".
//
// SOURCE-BACKED EXTERNAL PREMISES (C2 W1 evidence):
//   P1  a publication attempt carries an epoch not greater than the live epoch
//       (the snapshot samples minter.epoch synchronously at build time).
//   P2  every production path that CHANGES the publication identity executes
//       bumpEpoch() + invalidate() (resetMessageTranslatorAndFence). Paths that do
//       not bump preserve the identity (config.sessionId = oldSessionId, honored by
//       local-runtime-host.startSession's requestedSessionId).
//   P3  the read fence compares the stored record against the LIVE owner identity
//       and LIVE epoch (projectControlSeamTaskState) — LiveProjected.

datatype Owner = Owner(sessionId: string, taskId: string)
datatype Lifecycle = Lifecycle(store: Store, currentEpoch: nat, owner: Owner)
datatype LifeEvent =
  | LECapture(r: Record)
  | LEOwnershipChange(o: Owner)
  | LEEpochAdvance
  | LEInvalidate

function LifeStep(a: Lifecycle, e: LifeEvent): Lifecycle {
  match e
  case LECapture(r) => Lifecycle(CaptureState(a.store, r), a.currentEpoch, a.owner)
  case LEOwnershipChange(o) => Lifecycle(Invalidate(a.store), a.currentEpoch + 1, o)
  case LEEpochAdvance => Lifecycle(a.store, a.currentEpoch + 1, a.owner)
  case LEInvalidate => Lifecycle(Invalidate(a.store), a.currentEpoch, a.owner)
}

function LifeRun(a: Lifecycle, es: seq<LifeEvent>): Lifecycle
  decreases |es|
{
  if |es| == 0 then a else LifeRun(LifeStep(a, es[0]), es[1..])
}

predicate WFEventL(a: Lifecycle, e: LifeEvent) {
  match e
  case LECapture(r) => r.epoch <= a.currentEpoch
  case LEOwnershipChange(o) => true
  case LEEpochAdvance => true
  case LEInvalidate => true
}

function WFEventsL(a: Lifecycle, es: seq<LifeEvent>): bool
  decreases |es|
{
  if |es| == 0 then true
  else WFEventL(a, es[0]) && WFEventsL(LifeStep(a, es[0]), es[1..])
}

// The live read projection: the stored record is projected ONLY when it matches the
// LIVE owner identity and the LIVE epoch (production `projectControlSeamTaskState`).
function LiveProjected(a: Lifecycle): OptRecord {
  ProjectedRecord(a.store, a.owner.sessionId, a.owner.taskId, a.currentEpoch)
}

function AfterCapture(a: Lifecycle, r: Record): Lifecycle {
  Lifecycle(CaptureState(a.store, r), a.currentEpoch, a.owner)
}

predicate EstablishedCurrent(a: Lifecycle) {
  match a.store.record
  case NoRecord => false
  case Rec(rec) => rec.epoch == a.currentEpoch
}

predicate InvL(a: Lifecycle) {
  match a.store.record
  case NoRecord => true
  case Rec(rec) => rec.epoch <= a.currentEpoch
}

// ---------- S01: a legitimate successor activates, publishes and projects ----------

lemma L_S01_SuccessorAdmitted(a: Lifecycle, o: Owner, r: Record)
  requires r.sessionId == o.sessionId && r.taskId == o.taskId && r.epoch == a.currentEpoch + 1
  ensures CaptureAccepted(LifeStep(a, LEOwnershipChange(o)).store, r)
{
  var b := LifeStep(a, LEOwnershipChange(o));
  assert b.store == Store(NoRecord);
  assert CaptureAccepted(b.store, r);
}

lemma L_S01_SuccessorPublishesAndProjects(a: Lifecycle, o: Owner, r: Record)
  requires r.sessionId == o.sessionId && r.taskId == o.taskId && r.epoch == a.currentEpoch + 1
  ensures LiveProjected(AfterCapture(LifeStep(a, LEOwnershipChange(o)), r)) == Rec(r)
{
  var b := LifeStep(a, LEOwnershipChange(o));
  assert b.store == Store(NoRecord);
  assert b.owner == o;
  assert b.currentEpoch == a.currentEpoch + 1;
  assert CaptureState(b.store, r) == Store(Rec(r));
  assert ReadFence(r, o.sessionId, o.taskId, b.currentEpoch);
}

// ---------- S02: delayed superseded-epoch publication cannot displace the owner ----------

lemma L_S02_LowerEpochCannotDisplaceEstablished(a: Lifecycle, r: Record)
  requires EstablishedCurrent(a)
  requires r.epoch < a.currentEpoch
  ensures !CaptureAccepted(a.store, r)
  ensures AfterCapture(a, r).store == a.store
  ensures LiveProjected(AfterCapture(a, r)) == LiveProjected(a)
{
  match a.store.record {
    case Rec(cur) =>
      assert r.epoch < cur.epoch;
      L_F02_StaleContextExcluded(cur, r);
      assert CaptureState(a.store, r) == Store(Rec(cur));
    case NoRecord =>
  }
}

// A lower-epoch publication NEVER changes the live projection — in either direction.
lemma L_S02_LowerEpochNeverChangesLiveProjection(a: Lifecycle, r: Record)
  requires r.epoch < a.currentEpoch
  ensures LiveProjected(AfterCapture(a, r)) == LiveProjected(a)
{
  match a.store.record {
    case NoRecord =>
      assert CaptureState(a.store, r) == Store(Rec(r));
      assert !ReadFence(r, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
    case Rec(cur) =>
      if Accept(cur, r) {
        assert !(r.epoch < cur.epoch);
        assert !ReadFence(cur, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
        assert CaptureState(a.store, r) == Store(Rec(r));
        assert !ReadFence(r, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
      } else {
        assert CaptureState(a.store, r) == Store(Rec(cur));
      }
  }
}

// ---------- S03: obsolete provenance can never become falsely current ----------

// Any record that projects at the live read path carries EXACTLY the live owner
// identity and the live epoch — the fence compares against the LIVE authority.
lemma L_S03_LiveProjectionIsCurrent(a: Lifecycle)
  ensures match LiveProjected(a) {
    case NoRecord => true
    case Rec(rec) => rec.epoch == a.currentEpoch && rec.sessionId == a.owner.sessionId && rec.taskId == a.owner.taskId
  }
{
  match a.store.record {
    case NoRecord =>
    case Rec(rec) =>
      if ReadFence(rec, a.owner.sessionId, a.owner.taskId, a.currentEpoch) {
      } else {
      }
  }
}

// A candidate of a FOREIGN identity (a superseded occurrence, or the transient
// hybrid) can never itself become the projected record; it can at most displace
// the stored record (projection becomes absent), never fabricate a projection.
lemma L_S03_ForeignIdentityNeverProjects(a: Lifecycle, r: Record)
  requires r.sessionId != a.owner.sessionId || r.taskId != a.owner.taskId
  ensures LiveProjected(AfterCapture(a, r)) == NoRecord || LiveProjected(AfterCapture(a, r)) == LiveProjected(a)
{
  match a.store.record {
    case NoRecord =>
      assert CaptureState(a.store, r) == Store(Rec(r));
      assert !ReadFence(r, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
    case Rec(cur) =>
      if Accept(cur, r) {
        assert CaptureState(a.store, r) == Store(Rec(r));
        assert !ReadFence(r, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
      } else {
        assert CaptureState(a.store, r) == Store(Rec(cur));
      }
  }
}

// ---------- S04: ownership change and legitimate reactivation semantics ----------

// Re-activating a PREVIOUS identity advances the epoch, so its succRec publication is
// admitted and projects, while its OLD occurrence stays excluded — both before and
// after the successor establishes its record.
lemma L_S04_PriorOccurrenceExcludedAfterReactivation(a: Lifecycle, o: Owner, prior: Record, succRec: Record)
  requires prior.epoch <= a.currentEpoch
  requires succRec.sessionId == o.sessionId && succRec.taskId == o.taskId && succRec.epoch == a.currentEpoch + 1
  ensures LiveProjected(AfterCapture(LifeStep(a, LEOwnershipChange(o)), prior)) == NoRecord
  ensures LiveProjected(AfterCapture(AfterCapture(LifeStep(a, LEOwnershipChange(o)), prior), succRec)) == Rec(succRec)
  ensures LiveProjected(AfterCapture(AfterCapture(LifeStep(a, LEOwnershipChange(o)), succRec), prior)) == Rec(succRec)
{
  var b := LifeStep(a, LEOwnershipChange(o));
  assert b.store == Store(NoRecord);
  assert b.currentEpoch == a.currentEpoch + 1;
  assert !ReadFence(prior, o.sessionId, o.taskId, b.currentEpoch);
  assert CaptureState(b.store, prior) == Store(Rec(prior));
  assert CaptureAccepted(Store(Rec(prior)), succRec);
  assert CaptureState(Store(Rec(prior)), succRec) == Store(Rec(succRec));
  assert CaptureAccepted(Store(Rec(succRec)), prior) == false;
  assert CaptureState(Store(Rec(succRec)), prior) == Store(Rec(succRec));
}

// ---------- S05: independent invalidate / epoch-advance boundaries ----------

lemma L_S05_InvalidateClearsProjection(a: Lifecycle)
  ensures LiveProjected(LifeStep(a, LEInvalidate)) == NoRecord
{
  assert LifeStep(a, LEInvalidate).store == Store(NoRecord);
}

lemma L_S05_SuccessorBaselineAttainable(a: Lifecycle, succRec: Record)
  requires succRec.sessionId == a.owner.sessionId && succRec.taskId == a.owner.taskId && succRec.epoch == a.currentEpoch
  ensures LiveProjected(AfterCapture(LifeStep(a, LEInvalidate), succRec)) == Rec(succRec)
{
  assert LifeStep(a, LEInvalidate).store == Store(NoRecord);
  assert CaptureState(Store(NoRecord), succRec) == Store(Rec(succRec));
  assert ReadFence(succRec, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
}

lemma L_S05_ForeignCandidateAfterInvalidateNeverProjects(a: Lifecycle, r: Record)
  requires r.sessionId != a.owner.sessionId || r.taskId != a.owner.taskId
  ensures LiveProjected(AfterCapture(LifeStep(a, LEInvalidate), r)) == NoRecord
{
  assert LifeStep(a, LEInvalidate).store == Store(NoRecord);
  assert CaptureState(Store(NoRecord), r) == Store(Rec(r));
  assert !ReadFence(r, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
}

lemma L_S05_SuccessorReplacesForeignAfterInvalidate(a: Lifecycle, r: Record, succRec: Record)
  requires r.sessionId != a.owner.sessionId || r.taskId != a.owner.taskId
  requires r.epoch <= a.currentEpoch
  requires succRec.sessionId == a.owner.sessionId && succRec.taskId == a.owner.taskId && succRec.epoch == a.currentEpoch
  ensures LiveProjected(AfterCapture(AfterCapture(LifeStep(a, LEInvalidate), r), succRec)) == Rec(succRec)
{
  assert LifeStep(a, LEInvalidate).store == Store(NoRecord);
  assert CaptureState(Store(NoRecord), r) == Store(Rec(r));
  assert Accept(r, succRec);
  assert CaptureState(Store(Rec(r)), succRec) == Store(Rec(succRec));
  assert ReadFence(succRec, a.owner.sessionId, a.owner.taskId, a.currentEpoch);
}

lemma L_S05_EpochAdvanceInvalidatesProjection(a: Lifecycle)
  requires InvL(a)
  ensures LiveProjected(LifeStep(a, LEEpochAdvance)) == NoRecord
{
  match a.store.record {
    case NoRecord =>
    case Rec(rec) =>
      assert rec.epoch <= a.currentEpoch;
      assert rec.epoch < a.currentEpoch + 1;
      assert !ReadFence(rec, a.owner.sessionId, a.owner.taskId, a.currentEpoch + 1);
  }
}

// ---------- S06: parent lower-epoch exclusion and same-context ordering ----------

lemma L_S06_ParentLowerEpochRetained(a: Lifecycle, r: Record)
  requires EstablishedCurrent(a)
  requires r.epoch < a.currentEpoch
  ensures !CaptureAccepted(a.store, r)
  ensures AfterCapture(a, r).store == a.store
{
  L_S02_LowerEpochCannotDisplaceEstablished(a, r);
}

lemma L_S06_SameIdentityOrderingRetained(cur: Record, r: Record)
  requires SameIdentity(cur, r)
  requires r.epoch == cur.epoch
  requires r.stateVersion <= cur.stateVersion
  ensures !Accept(cur, r)
  ensures CaptureState(Store(Rec(cur)), r) == Store(Rec(cur))
{
  L_F05_OrderingWithinEpoch(cur, r);
}

// ---------- S07: trace composition over the admitted lifecycle alphabet ----------

lemma L_S07_StepPreservesInvL(a: Lifecycle, e: LifeEvent)
  requires InvL(a)
  requires WFEventL(a, e)
  ensures InvL(LifeStep(a, e))
{
  match e {
    case LECapture(r) =>
      match a.store.record {
        case NoRecord =>
        case Rec(cur) =>
          if Accept(cur, r) {
            assert r.epoch <= a.currentEpoch;
          } else {
          }
      }
    case LEOwnershipChange(o) =>
      assert LifeStep(a, LEOwnershipChange(o)).store == Store(NoRecord);
    case LEEpochAdvance =>
      match a.store.record {
        case NoRecord =>
        case Rec(rec) =>
          assert rec.epoch <= a.currentEpoch;
      }
    case LEInvalidate =>
      assert LifeStep(a, LEInvalidate).store == Store(NoRecord);
  }
}

lemma L_S07_TraceInvL(a: Lifecycle, es: seq<LifeEvent>)
  requires InvL(a)
  requires WFEventsL(a, es)
  ensures InvL(LifeRun(a, es))
  decreases |es|
{
  if |es| > 0 {
    L_S07_StepPreservesInvL(a, es[0]);
    L_S07_TraceInvL(LifeStep(a, es[0]), es[1..]);
  }
}

lemma L_S07_StepEpochMonotone(a: Lifecycle, e: LifeEvent)
  ensures LifeStep(a, e).currentEpoch >= a.currentEpoch
{
  match e {
    case LECapture(r) =>
    case LEOwnershipChange(o) =>
    case LEEpochAdvance =>
    case LEInvalidate =>
  }
}

lemma L_S07_TraceEpochMonotone(a: Lifecycle, es: seq<LifeEvent>)
  ensures LifeRun(a, es).currentEpoch >= a.currentEpoch
  decreases |es|
{
  if |es| > 0 {
    L_S07_StepEpochMonotone(a, es[0]);
    L_S07_TraceEpochMonotone(LifeStep(a, es[0]), es[1..]);
  }
}

// S07 (the exact S02/S03 safety invariant over ARBITRARY finite traces): in every
// reachable state the live projection is either absent or exactly the live owner's
// record at the live epoch; an obsolete-epoch publication can never change it.
lemma L_S07_TraceProjectionSound(a: Lifecycle, es: seq<LifeEvent>)
  ensures match LiveProjected(LifeRun(a, es)) {
    case NoRecord => true
    case Rec(rec) => rec.epoch == LifeRun(a, es).currentEpoch && rec.sessionId == LifeRun(a, es).owner.sessionId && rec.taskId == LifeRun(a, es).owner.taskId
  }
{
  L_S03_LiveProjectionIsCurrent(LifeRun(a, es));
}

// ---------- C2 discriminator / necessity ablation ----------

// The C1 comparison relation deliberately admits a DIFFERENT identity at an EQUAL
// epoch (I6, the owner-change rule). That same-epoch admission is what the C2
// modelled counterexample exercises; it is admissible ONLY because production
// advances the epoch at every REAL ownership change (premise P2), so the pair
// (same epoch, different identity) is unreachable for an ownership transition.
lemma L_C2_SameEpochCrossIdentityAdmitted(cur: Record, r: Record)
  requires !SameIdentity(cur, r)
  requires r.epoch == cur.epoch
  ensures Accept(cur, r)
  ensures Apply(cur, r) == r
{
}

// NECESSITY: the parent VTK-09 epoch fence is load-bearing for supersession
// conservation. With the PRE-REPAIR (nested) relation, a superseded-epoch
// candidate carrying a different identity IS accepted and DOES displace the
// established successor record; the repaired relation rejects and conserves it.
lemma L_C2_DefectiveEpochFenceDisplacesSuccessor(a: Lifecycle, r: Record)
  requires match a.store.record {
    case Rec(cur) => cur.epoch == a.currentEpoch && (r.sessionId != cur.sessionId || r.taskId != cur.taskId)
    case NoRecord => false
  }
  requires r.epoch < a.currentEpoch
  ensures match a.store.record {
    case Rec(cur) => AcceptDefective(cur, r) && !Accept(cur, r) && ApplyDefective(cur, r) == r && Apply(cur, r) == cur
    case NoRecord => true
  }
{
  match a.store.record {
    case NoRecord =>
    case Rec(cur) =>
      L_Repair_PostStateDiffersOnCrossIdentityStale(cur, r);
  }
}

// ---------- Executable finite-domain harness (proves nothing) ----------

function Ident(i: int): string {
  if i == 0 then "sA" else if i == 1 then "sB" else "sC"
}
function Task(i: int): string {
  if i == 0 then "tA" else if i == 1 then "tB" else "tC"
}
function Epoch(e: int): nat {
  if e == 0 then 3 else if e == 1 then 4 else 5
}
function Version(v: int): nat {
  if v == 0 then 99 else if v == 1 then 100 else 101
}

function EventOfDigit(d: nat): Event {
  if d == 0 then EvCapture(Record("sA", "tA", 3, 99, 1))
  else if d == 1 then EvCapture(Record("sB", "tB", 4, 100, 2))
  else EvBump
}
function DigitOfEvent(e: Event): nat {
  if e == EvCapture(Record("sA", "tA", 3, 99, 1)) then 0
  else if e == EvCapture(Record("sB", "tB", 4, 100, 2)) then 1
  else 2
}
function TraceDigit(d: nat): string {
  if d == 0 then "A" else if d == 1 then "B" else "U"
}
function TraceCode(es: seq<Event>): string {
  if |es| == 0 then "" else TraceDigit(DigitOfEvent(es[0])) + TraceCode(es[1..])
}

method PrintProj(s: Store, sid: string, tid: string, ep: nat) {
  match ProjectedRecord(s, sid, tid, ep) {
    case NoRecord => print "absent";
    case Rec(rec) => print "present:", rec.sessionId, ":", rec.taskId, ":", rec.epoch, ":", rec.stateVersion, ":", rec.projectionSeq;
  }
}

method PrintTraceRow(es: seq<Event>) {
  var init := Authority(Store(NoRecord), 4);
  var fin := Run(init, es);
  print "TRACE:", TraceCode(es), "|epoch=", fin.currentEpoch, "|stored=";
  match fin.store.record {
    case NoRecord => print "none";
    case Rec(rec) => print rec.sessionId, ":", rec.taskId, ":", rec.epoch, ":", rec.stateVersion, ":", rec.projectionSeq;
  }
  print "|projA=";
  PrintProj(fin.store, "sA", "tA", fin.currentEpoch);
  print "|projB=";
  PrintProj(fin.store, "sB", "tB", fin.currentEpoch);
  print "\n";
}

// ---------- W4 (C2): focused lifecycle subcampaign harness ----------
//
// Declared lifecycle event alphabet for the focused subcampaign (initial state:
// empty store, live epoch 5, live owner A=(sA,tA)):
//   0  LECapture(A@5, v100)         live-owner publication at the live epoch
//   1  LECapture(B@5, v101)         same-epoch FOREIGN identity (owner-change shape)
//   2  LECapture(B@5, v103)         same-epoch same-identity advance (control)
//   3  LEOwnershipChange(B)         bumpEpoch()+invalidate(), owner -> B
//   4  LEOwnershipChange(A)         bumpEpoch()+invalidate(), owner -> A (reactivation)
//   5  LEEpochAdvance               bumpEpoch() without invalidate (cancel fence)
//   6  LEInvalidate                 invalidate() without bump (clear/dispose)
// Trace length 0..3 over 7 events: 1 + 7 + 49 + 343 = 400 distinct traces.

function LifeEventOfDigit(d: nat): LifeEvent {
  if d == 0 then LECapture(Record("sA", "tA", 5, 100, 1))
  else if d == 1 then LECapture(Record("sB", "tB", 5, 101, 2))
  else if d == 2 then LECapture(Record("sB", "tB", 5, 103, 4))
  else if d == 3 then LEOwnershipChange(Owner("sB", "tB"))
  else if d == 4 then LEOwnershipChange(Owner("sA", "tA"))
  else if d == 5 then LEEpochAdvance
  else LEInvalidate
}

function DigitStr(d: nat): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5" else "6"
}

function DigitCode(ds: seq<nat>): string
  decreases |ds|
{
  if |ds| == 0 then "" else DigitStr(ds[0]) + DigitCode(ds[1..])
}

function EventsOf(ds: seq<nat>): seq<LifeEvent>
  decreases |ds|
{
  if |ds| == 0 then [] else [LifeEventOfDigit(ds[0])] + EventsOf(ds[1..])
}

method PrintLifeRow(ds: seq<nat>) {
  var init := Lifecycle(Store(NoRecord), 5, Owner("sA", "tA"));
  var fin := LifeRun(init, EventsOf(ds));
  print "LIFE:", DigitCode(ds), "|epoch=", fin.currentEpoch, "|owner=", fin.owner.sessionId, ":", fin.owner.taskId, "|stored=";
  match fin.store.record {
    case NoRecord => print "none";
    case Rec(rec) => print rec.sessionId, ":", rec.taskId, ":", rec.epoch, ":", rec.stateVersion, ":", rec.projectionSeq;
  }
  print "|live=";
  PrintProj(fin.store, fin.owner.sessionId, fin.owner.taskId, fin.currentEpoch);
  print "\n";
}

method Main() {
  print "#CARTESIAN\n";
  for ci := 0 to 3 {
    for cj := 0 to 3 {
      for ce := 0 to 3 {
        for cv := 0 to 3 {
          var cur := Record(Ident(ci), Task(cj), Epoch(ce), Version(cv), 1);
          for ri := 0 to 3 {
            for rj := 0 to 3 {
              for re := 0 to 3 {
                for rv := 0 to 3 {
                  var r := Record(Ident(ri), Task(rj), Epoch(re), Version(rv), 2);
                  var a := Accept(cur, r);
                  var post := Apply(cur, r);
                  print cur.sessionId, ":", cur.taskId, ":", cur.epoch, ":", cur.stateVersion,
                    "|", r.sessionId, ":", r.taskId, ":", r.epoch, ":", r.stateVersion,
                    "|", if a then "accept" else "reject",
                    "|", post.sessionId, ":", post.taskId, ":", post.epoch, ":", post.stateVersion, ":", post.projectionSeq,
                    "|";
                  PrintProj(Store(Rec(post)), post.sessionId, post.taskId, post.epoch);
                  print "\n";
                }
              }
            }
          }
        }
      }
    }
  }

  print "#EMPTY_INIT\n";
  for ri := 0 to 3 {
    for rj := 0 to 3 {
      for re := 0 to 3 {
        for rv := 0 to 3 {
          var r := Record(Ident(ri), Task(rj), Epoch(re), Version(rv), 2);
          var a := CaptureAccepted(Store(NoRecord), r);
          var post := r;
          print "EMPTY|", r.sessionId, ":", r.taskId, ":", r.epoch, ":", r.stateVersion, ":", r.projectionSeq,
            "|", if a then "accept" else "reject",
            "|", post.sessionId, ":", post.taskId, ":", post.epoch, ":", post.stateVersion, ":", post.projectionSeq,
            "|";
          PrintProj(Store(Rec(post)), post.sessionId, post.taskId, post.epoch);
          print "\n";
        }
      }
    }
  }

  print "#INVALIDATE_SEED\n";
  for ci := 0 to 3 {
    for cj := 0 to 3 {
      for ce := 0 to 3 {
        for cv := 0 to 3 {
          var cur := Record(Ident(ci), Task(cj), Epoch(ce), Version(cv), 1);
          for ri := 0 to 3 {
            for rj := 0 to 3 {
              for re := 0 to 3 {
                for rv := 0 to 3 {
                  var r := Record(Ident(ri), Task(rj), Epoch(re), Version(rv), 2);
                  var afterInv := Invalidate(Store(Rec(cur)));
                  var empty := !ProjectPresent(afterInv, cur.sessionId, cur.taskId, cur.epoch);
                  var reseed := CaptureAccepted(afterInv, r);
                  var post := r;
                  print "INV:", cur.sessionId, ":", cur.taskId, ":", cur.epoch, ":", cur.stateVersion,
                    "|", r.sessionId, ":", r.taskId, ":", r.epoch, ":", r.stateVersion,
                    "|", if empty then "empty" else "nonempty",
                    "|", if reseed then "accept" else "reject",
                    "|", post.sessionId, ":", post.taskId, ":", post.epoch, ":", post.stateVersion, ":", post.projectionSeq,
                    "|";
                  PrintProj(Store(Rec(post)), post.sessionId, post.taskId, post.epoch);
                  print "\n";
                }
              }
            }
          }
        }
      }
    }
  }

  print "#READ_FENCE\n";
  for ri := 0 to 3 {
    for rj := 0 to 3 {
      for re := 0 to 3 {
        for rv := 0 to 3 {
          var rec := Record(Ident(ri), Task(rj), Epoch(re), Version(rv), 1);
          for qi := 0 to 3 {
            for qj := 0 to 3 {
              for qe := 0 to 3 {
                print rec.sessionId, ":", rec.taskId, ":", rec.epoch, ":", rec.stateVersion,
                  "|", Ident(qi), ":", Task(qj), ":", Epoch(qe), "|";
                PrintProj(Store(Rec(rec)), Ident(qi), Task(qj), Epoch(qe));
                print "\n";
              }
            }
          }
        }
      }
    }
  }

  print "#TRACE\n";
  PrintTraceRow([]);
  for d1 := 0 to 3 {
    var e1 := EventOfDigit(d1);
    PrintTraceRow([e1]);
    for d2 := 0 to 3 {
      var e2 := EventOfDigit(d2);
      PrintTraceRow([e1, e2]);
    }
  }

  print "#LIFECYCLE\n";
  PrintLifeRow([]);
  for d1 := 0 to 7 {
    PrintLifeRow([d1]);
    for d2 := 0 to 7 {
      PrintLifeRow([d1, d2]);
      for d3 := 0 to 7 {
        PrintLifeRow([d1, d2, d3]);
      }
    }
  }
}
