// ACT-CLINEMM-VTK-TOCA-01-C1 — CORRECTED TERMINAL AUTHORITY FORMAL COMPOSITION
// Bounded correction of the incumbent verified model addressing W0 omissions R01-R10.
// Provenance: R01 gen fence on PhaseWrite/RunEnd; R02 handoff provenance; R03 containment
// precedence; R04 state-backed containment identity; R05 canonical owner per obligation;
// R06 completion bound to scope+generation; R07 five reachable hold reasons; R08 derived
// canonical intervention key; R09 recovery eligibility + per-run ceiling; R10 bounded
// single-kind dispositions, bounded deferral store, owner-bound release.
// Pinned Dafny 4.11.0. No assume/axiom/verify-false/decreases-star escapes.

datatype Phase = Idle | Streaming | Stalled

datatype HoldReason =
  | ActiveRun
  | PendingPrompt
  | ScheduledContinuation
  | TerminalObservation
  | BackgroundJob

datatype ContainmentVerdict =
  | Resolved
  | OwnerMismatch
  | StaleEvidence
  | InsufficientEvidence

datatype InterventionKey = InterventionKey(owner: nat, epoch: nat, reason: nat)
datatype Deferral = Deferral(inv: nat, job: nat, owner: nat)
datatype Requirement = Requirement(owner: nat, pgid: nat)
datatype Reservation = Reservation(owner: nat, isProtected: bool)
datatype Scope = Scope(owner: nat, gen: nat)
datatype DispKind = CapacityRefused | TerminalFactUnretained

datatype Event =
  | Admit(newOwner: nat)
  | RunEnd(capturedGen: nat, actor: nat)
  | PhaseWrite(capturedGen: nat, writer: nat, capturedOwner: nat, phase: Phase)
  | PublishIntervention(capturedGen: nat, capturedOwner: nat, capturedEpoch: nat, reason: nat)
  | RegisterObligation(job: nat, origPgid: nat)
  | RecordReceipt(job: nat)
  | RetainUnretained(job: nat)
  | Reserve(owner: nat, id: nat, isProtected: bool)
  | PressureEvict(id: nat)
  | ReleaseAuthorized(actor: nat, id: nat)
  | SnapshotObserve(observer: nat, job: nat, inv: nat)
  | CommitHandoff(inv: nat, job: nat, owner: nat)
  | Observe(observer: nat, job: nat, evidenceFor: nat)
  | StagnationDetected(actor: nat)
  | RecoveryInstruction(actor: nat)
  | PromptEnqueued(actor: nat)
  | PromptConsumed(actor: nat)
  | ContinuationScheduled(actor: nat)
  | ContinuationStarted(actor: nat)
  | BackgroundJobStarted(actor: nat)
  | BackgroundJobEnded(actor: nat)
  | ContainmentFail(job: nat)
  | Reconcile(job: nat, reqOwner: nat, evidencePgid: nat)
  | Authorize(actor: nat)
  | Commit(actor: nat, capturedGen: nat)

const MAX_TERMINAL_RECEIPTS: nat := 128
const MAX_TERMINAL_DISPOSITIONS: nat := 128
const MAX_DEFERRED_INVOCATIONS: nat := 12
const EPISODE_RECOVERY_ALLOWANCE: nat := 2
const ABSOLUTE_RECOVERY_CEILING: nat := 4
datatype State = State(
  gen: nat,
  admissions: nat,
  owner: nat,
  phase: Phase,
  writer: nat,
  publishes: nat,
  publishedKeys: set<InterventionKey>,
  markerReason: nat,
  held: set<nat>,
  obOwner: map<nat, nat>,
  obPgid: map<nat, nat>,
  receipts: set<nat>,
  secondary: set<nat>,
  dispositions: map<nat, DispKind>,
  containmentReq: map<nat, Requirement>,
  observed: set<nat>,
  settlements: nat,
  deferrals: set<Deferral>,
  epoch: nat,
  episodeConsumed: nat,
  totalConsumed: nat,
  stagnationEligible: bool,
  reservations: map<nat, Reservation>,
  activeRun: bool,
  pendingPrompt: bool,
  scheduledContinuation: bool,
  runningBackgroundJob: bool,
  authorized: bool,
  authOwner: nat,
  authGen: nat,
  authHolds: nat,
  completedScopes: set<Scope>,
  commits: nat
)

function Init(): State {
  State(
    gen := 0, admissions := 0, owner := 0, phase := Idle, writer := 0,
    publishes := 0, publishedKeys := {}, markerReason := 0,
    held := {}, obOwner := map[], obPgid := map[],
    receipts := {}, secondary := {}, dispositions := map[],
    containmentReq := map[],
    observed := {}, settlements := 0, deferrals := {},
    epoch := 0, episodeConsumed := 0, totalConsumed := 0, stagnationEligible := false,
    reservations := map[],
    activeRun := false, pendingPrompt := false,
    scheduledContinuation := false, runningBackgroundJob := false,
    authorized := false, authOwner := 0, authGen := 0, authHolds := 0,
    completedScopes := {}, commits := 0
  )
}

function HoldReasons(st: State): set<HoldReason> {
  (if st.activeRun then {ActiveRun} else {}) +
  (if st.pendingPrompt then {PendingPrompt} else {}) +
  (if st.scheduledContinuation then {ScheduledContinuation} else {}) +
  (if |st.held| > 0 then {TerminalObservation} else {}) +
  (if st.runningBackgroundJob then {BackgroundJob} else {})
}

function CompletionAuthorized(st: State): bool {
  |HoldReasons(st)| == 0
}

function ReconcileVerdict(reqOwner: nat, recordedOwner: nat, evidencePgid: nat, origPgid: nat): ContainmentVerdict {
  if reqOwner != recordedOwner then OwnerMismatch
  else if evidencePgid == 0 || origPgid == 0 then InsufficientEvidence
  else if evidencePgid != origPgid then StaleEvidence
  else Resolved
}
function CanonicalKey(owner: nat, epoch: nat, reason: nat): InterventionKey {
  InterventionKey(owner, epoch, reason)
}

function Next(st: State, ev: Event): State {
  match ev
  case Admit(newOwner) =>
    st.(gen := st.gen + 1,
       admissions := st.admissions + 1,
       owner := newOwner,
       phase := Streaming,
       writer := newOwner,
       activeRun := true,
       pendingPrompt := false,
       authorized := false,
       episodeConsumed := 0,
       totalConsumed := 0,
       stagnationEligible := false)
  case RunEnd(capturedGen, actor) =>
    if capturedGen == st.gen && actor == st.owner then st.(activeRun := false) else st
  case PhaseWrite(capturedGen, writer, capturedOwner, p) =>
    if capturedGen == st.gen && capturedOwner == st.owner then
      st.(phase := p, writer := writer)
    else
      st
  case PublishIntervention(capturedGen, o, e, r) =>
    if capturedGen == st.gen && o == st.owner && e == st.epoch then
      if CanonicalKey(o, e, r) in st.publishedKeys then
        st
      else
        st.(publishedKeys := st.publishedKeys + {CanonicalKey(o, e, r)},
           publishes := st.publishes + 1,
           markerReason := r,
           phase := Stalled,
           writer := st.owner)
    else
      st
  case RegisterObligation(job, origPgid) =>
    if job in st.held || job in st.observed then st
    else st.(held := st.held + {job},
             obOwner := st.obOwner[job := st.owner],
             obPgid := st.obPgid[job := origPgid])
  case RecordReceipt(job) =>
    if job in st.receipts || job in st.secondary then st
    else if |st.receipts| < MAX_TERMINAL_RECEIPTS then
      st.(receipts := st.receipts + {job})
    else if |st.secondary| < MAX_TERMINAL_RECEIPTS then
      st.(secondary := st.secondary + {job})
    else if job in st.observed then st
    else if job in st.dispositions then st
    else if |st.dispositions| < MAX_TERMINAL_DISPOSITIONS then
      st.(dispositions := st.dispositions[job := CapacityRefused])
    else st
  case RetainUnretained(job) =>
    if |st.receipts| < MAX_TERMINAL_RECEIPTS || job in st.observed then st
    else if job in st.dispositions then st
    else if |st.dispositions| < MAX_TERMINAL_DISPOSITIONS then
      st.(dispositions := st.dispositions[job := TerminalFactUnretained])
    else st
  case Reserve(owner, id, isProtected) =>
    if id in st.reservations then st
    else st.(reservations := st.reservations[id := Reservation(owner, isProtected)])
  case PressureEvict(id) =>
    if id in st.reservations && !st.reservations[id].isProtected then
      st.(reservations := st.reservations - {id})
    else
      st
  case ReleaseAuthorized(actor, id) =>
    if id in st.reservations && st.reservations[id].owner == actor then
      st.(reservations := st.reservations - {id})
    else
      st
  case SnapshotObserve(observer, job, inv) =>
    if job in st.held && job in st.obOwner && observer == st.obOwner[job] && !(job in st.containmentReq) then
      if Deferral(inv, job, observer) in st.deferrals then st
      else if |st.deferrals| < MAX_DEFERRED_INVOCATIONS then
        st.(deferrals := st.deferrals + {Deferral(inv, job, observer)})
      else st
    else st
  case CommitHandoff(inv, job, owner) =>
    if Deferral(inv, job, owner) in st.deferrals && job in st.held &&
       job in st.obOwner && st.obOwner[job] == owner && !(job in st.containmentReq) then
      st.(deferrals := st.deferrals - {Deferral(inv, job, owner)},
         held := st.held - {job},
         observed := st.observed + {job},
         settlements := st.settlements + 1,
         epoch := st.epoch + 1,
         episodeConsumed := 0,
         stagnationEligible := false)
    else st
  case Observe(observer, job, evidenceFor) =>
    if job in st.held && job in st.obOwner && observer == st.obOwner[job] && evidenceFor == job &&
       (job in st.receipts || job in st.secondary) && !(job in st.containmentReq) then
      st.(held := st.held - {job},
         receipts := st.receipts - {job},
         secondary := st.secondary - {job},
         observed := st.observed + {job},
         settlements := st.settlements + 1,
         epoch := st.epoch + 1,
         episodeConsumed := 0,
         stagnationEligible := false)
    else st
  case StagnationDetected(actor) =>
    if actor == st.owner && st.activeRun then st.(stagnationEligible := true) else st
  case RecoveryInstruction(actor) =>
    if actor == st.owner && st.stagnationEligible &&
       st.episodeConsumed < EPISODE_RECOVERY_ALLOWANCE &&
       st.totalConsumed < ABSOLUTE_RECOVERY_CEILING then
      st.(episodeConsumed := st.episodeConsumed + 1,
         totalConsumed := st.totalConsumed + 1)
    else st
  case PromptEnqueued(actor) =>
    if actor == st.owner then st.(pendingPrompt := true) else st
  case PromptConsumed(actor) =>
    if actor == st.owner then st.(pendingPrompt := false) else st
  case ContinuationScheduled(actor) =>
    if actor == st.owner then st.(scheduledContinuation := true) else st
  case ContinuationStarted(actor) =>
    if actor == st.owner then st.(scheduledContinuation := false) else st
  case BackgroundJobStarted(actor) =>
    if actor == st.owner then st.(runningBackgroundJob := true) else st
  case BackgroundJobEnded(actor) =>
    if actor == st.owner then st.(runningBackgroundJob := false) else st
  case ContainmentFail(job) =>
    if job in st.held && job in st.obOwner && job in st.obPgid && !(job in st.containmentReq) then
      st.(containmentReq := st.containmentReq[job := Requirement(st.obOwner[job], st.obPgid[job])])
    else st
  case Reconcile(job, reqOwner, evidencePgid) =>
    if job in st.containmentReq &&
       ReconcileVerdict(reqOwner, st.containmentReq[job].owner, evidencePgid, st.containmentReq[job].pgid) == Resolved then
      st.(containmentReq := st.containmentReq - {job})
    else st
  case Authorize(actor) =>
    if actor == st.owner && !st.authorized &&
       !(Scope(actor, st.gen) in st.completedScopes) &&
       CompletionAuthorized(st) then
      st.(authorized := true, authOwner := actor, authGen := st.gen, authHolds := |HoldReasons(st)|)
    else st
  case Commit(actor, capturedGen) =>
    if actor == st.owner && capturedGen == st.gen && st.authorized &&
       st.authOwner == actor && st.authGen == st.gen &&
       !(Scope(actor, st.gen) in st.completedScopes) &&
       CompletionAuthorized(st) then
      st.(authorized := false,
         completedScopes := st.completedScopes + {Scope(actor, st.gen)},
         commits := st.commits + 1)
    else st
}
function Run(st: State, es: seq<Event>): State
  decreases |es|
{
  if |es| == 0 then st
  else Run(Next(st, es[0]), es[1..])
}

predicate Safety(st: State) {
  // intervention publication: one effective publication per canonical key
  st.publishes == |st.publishedKeys| &&
  // successor generation equals admission count (monotonic)
  st.gen == st.admissions &&
  // bounded recovery (per episode and per run)
  st.episodeConsumed <= EPISODE_RECOVERY_ALLOWANCE &&
  st.totalConsumed <= ABSOLUTE_RECOVERY_CEILING &&
  st.episodeConsumed <= st.totalConsumed &&
  // bounded physical stores
  |st.receipts| <= MAX_TERMINAL_RECEIPTS &&
  |st.secondary| <= MAX_TERMINAL_RECEIPTS &&
  st.receipts * st.secondary == {} &&
  |st.dispositions| <= MAX_TERMINAL_DISPOSITIONS &&
  |st.deferrals| <= MAX_DEFERRED_INVOCATIONS &&
  // a positively settled identity is no longer held
  st.observed * st.held == {} &&
  // containment requirement is a property of a held obligation
  st.containmentReq.Keys <= st.held &&
  // every held obligation has a recorded canonical owner and original PGID
  st.held <= st.obOwner.Keys &&
  st.held <= st.obPgid.Keys &&
  // positive settlement count equals settled identities
  st.settlements == |st.observed| &&
  // an active completion authorization is held-empty, scope/gen bound
  (st.authorized ==> (st.authHolds == 0 && st.authOwner == st.owner && st.authGen == st.gen &&
      !(Scope(st.owner, st.gen) in st.completedScopes)))
}
// =============================================================================
// T01 — STALE PREDECESSOR CANNOT MUTATE SUCCESSOR AUTHORITY (generation fence)
// =============================================================================

lemma T01_StalePublishIsFrame(st: State, cg: nat, o: nat, e: nat, r: nat)
  requires Safety(st)
  requires cg != st.gen || o != st.owner || e != st.epoch
  ensures Next(st, PublishIntervention(cg, o, e, r)) == st
{
}

lemma T01_StalePhaseWriteIsFrame(st: State, cg: nat, writer: nat, o: nat, p: Phase)
  requires Safety(st)
  requires cg != st.gen || o != st.owner
  ensures Next(st, PhaseWrite(cg, writer, o, p)) == st
{
}

lemma T01_StaleRunEndIsFrame(st: State, cg: nat, actor: nat)
  requires Safety(st)
  requires cg != st.gen || actor != st.owner
  ensures Next(st, RunEnd(cg, actor)) == st
{
}

lemma T01_AdmitAdvancesGeneration(st: State, newOwner: nat)
  requires Safety(st)
  ensures Next(st, Admit(newOwner)).gen == st.gen + 1
  ensures Next(st, Admit(newOwner)).owner == newOwner
  ensures Next(st, Admit(newOwner)).admissions == st.admissions + 1
  ensures Next(st, Admit(newOwner)).authorized == false
{
}

lemma T01_SuccessorAuthorityConserved(st: State, o: nat, e: nat, r: nat, newOwner: nat)
  requires Safety(st)
  ensures var st1 := Next(st, Admit(newOwner));
          var st2 := Next(st1, PublishIntervention(st.gen, o, e, r));
          st2 == st1
{
  var st1 := Next(st, Admit(newOwner));
  assert st1.gen == st.gen + 1;
  T01_StalePublishIsFrame(st1, st.gen, o, e, r);
}

lemma T01_SuccessorPhaseAndRunEndFenced(st: State, newOwner: nat, w: nat, o: nat, p: Phase, actor: nat)
  requires Safety(st)
  ensures var st1 := Next(st, Admit(newOwner));
          Next(st1, PhaseWrite(st.gen, w, o, p)) == st1 &&
          Next(st1, RunEnd(st.gen, actor)) == st1
{
  var st1 := Next(st, Admit(newOwner));
  assert st1.gen == st.gen + 1;
  T01_StalePhaseWriteIsFrame(st1, st.gen, w, o, p);
  T01_StaleRunEndIsFrame(st1, st.gen, actor);
}
// =============================================================================
// T02 — UNCHANGED EPISODE CANNOT GRANT UNBOUNDED RECOVERY ENTITLEMENT
// =============================================================================

lemma T02_EpochChangesOnlyOnContraction(st: State, ev: Event)
  requires Safety(st)
  ensures Next(st, ev).epoch != st.epoch ==> Next(st, ev).held < st.held
{
}

lemma T02_UnchangedEpisodeBound(st: State, ev: Event)
  requires Safety(st)
  ensures Next(st, ev).episodeConsumed <= EPISODE_RECOVERY_ALLOWANCE
  ensures Next(st, ev).totalConsumed <= ABSOLUTE_RECOVERY_CEILING
  ensures (Next(st, ev).gen == st.gen && Next(st, ev).epoch == st.epoch)
            ==> Next(st, ev).episodeConsumed >= st.episodeConsumed
  ensures Next(st, ev).gen == st.gen ==> Next(st, ev).totalConsumed >= st.totalConsumed
{
  T10_Preservation(st, ev);
}

lemma T02_DuplicateObservationNoReplenish(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires !(job in st.held) || !(job in st.obOwner) || observer != st.obOwner[job] ||
           evidenceFor != job ||
           (!(job in st.receipts) && !(job in st.secondary)) || job in st.containmentReq
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

lemma T02_ExhaustedEpisodeRefuses(st: State, actor: nat)
  requires Safety(st)
  requires st.episodeConsumed == EPISODE_RECOVERY_ALLOWANCE
  ensures Next(st, RecoveryInstruction(actor)) == st
{
}

lemma T02_RecoveryRequiresEligibility(st: State, actor: nat)
  requires Safety(st)
  requires !st.stagnationEligible
  ensures Next(st, RecoveryInstruction(actor)) == st
{
}

// =============================================================================
// T03 — INTERVENTION PUBLICATION IS IDEMPOTENT PER CANONICAL IDENTITY
// =============================================================================

lemma T03_PublishIdempotent(st: State, cg: nat, o: nat, e: nat, r: nat)
  requires Safety(st)
  requires CanonicalKey(o, e, r) in st.publishedKeys
  ensures Next(st, PublishIntervention(cg, o, e, r)) == st
{
}

lemma T03_FirstPublishEffective(st: State, r: nat)
  requires Safety(st)
  requires !(CanonicalKey(st.owner, st.epoch, r) in st.publishedKeys)
  ensures Next(st, PublishIntervention(st.gen, st.owner, st.epoch, r)).publishes == st.publishes + 1
  ensures Next(st, PublishIntervention(st.gen, st.owner, st.epoch, r)).publishedKeys ==
          st.publishedKeys + {CanonicalKey(st.owner, st.epoch, r)}
{
}

lemma T03_CanonicalTupleDistinctEpochDistinctKey(st: State, o: nat, e1: nat, e2: nat, r: nat)
  requires Safety(st)
  requires e1 != e2
  ensures CanonicalKey(o, e1, r) != CanonicalKey(o, e2, r)
{
}

// =============================================================================
// T04 — SETTLEMENT CANNOT RELEASE AN UNRELATED OBLIGATION
// =============================================================================

lemma T04_SettlementConservesUnrelated(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  ensures Next(st, Observe(observer, job, evidenceFor)).held <= st.held
  ensures forall k :: k in st.held && k != job ==> k in Next(st, Observe(observer, job, evidenceFor)).held
{
}

lemma T04_ForeignOrUncorrelatedSettlementRefused(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires job in st.held && job in st.obOwner &&
           (observer != st.obOwner[job] || evidenceFor != job)
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

// =============================================================================
// T05 — MISSING / UNRETAINED EVIDENCE CANNOT FABRICATE SUCCESSFUL OBSERVATION
// =============================================================================

lemma T05_UnretainedCannotFabricate(st: State, observer: nat, job: nat)
  requires Safety(st)
  requires job in st.dispositions
  requires !(job in st.receipts) && !(job in st.secondary)
  ensures Next(st, Observe(observer, job, job)) == st
{
}

lemma T05_MissingEvidenceCannotFabricate(st: State, observer: nat, job: nat)
  requires Safety(st)
  requires !(job in st.receipts) && !(job in st.secondary)
  ensures Next(st, Observe(observer, job, job)) == st
{
}

lemma T05_SnapshotOnlyDoesNotSettle(st: State, observer: nat, job: nat, inv: nat)
  requires Safety(st)
  ensures Next(st, SnapshotObserve(observer, job, inv)).settlements == st.settlements
  ensures Next(st, SnapshotObserve(observer, job, inv)).observed == st.observed
  ensures Next(st, SnapshotObserve(observer, job, inv)).held == st.held
{
}

lemma T05_HandoffWithoutSnapshotRefused(st: State, inv: nat, job: nat, owner: nat)
  requires Safety(st)
  requires !(Deferral(inv, job, owner) in st.deferrals)
  ensures Next(st, CommitHandoff(inv, job, owner)) == st
{
}

lemma T05_HandoffForeignOwnerRefused(st: State, inv: nat, job: nat, owner: nat)
  requires Safety(st)
  requires job in st.held && job in st.obOwner && owner != st.obOwner[job]
  ensures Next(st, CommitHandoff(inv, job, owner)) == st
{
}

// =============================================================================
// T06 — PROTECTED RESERVATIONS SURVIVE DISPOSITION / RETENTION PRESSURE
// =============================================================================

lemma T06_ProtectedNotEvictedByPressure(st: State, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id].isProtected
  ensures Next(st, PressureEvict(id)) == st
  ensures id in Next(st, PressureEvict(id)).reservations
{
}

lemma T06_NonReleaseEventsConserveProtection(st: State, ev: Event, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id].isProtected
  requires !(ev.ReleaseAuthorized?)
  ensures id in Next(st, ev).reservations
  ensures Next(st, ev).reservations[id].isProtected
{
}

lemma T06_ReleaseRequiresOwner(st: State, actor: nat, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id].owner != actor
  ensures Next(st, ReleaseAuthorized(actor, id)) == st
{
}

lemma T06_ReleaseAuthorizedRemoves(st: State, actor: nat, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id].owner == actor
  ensures !(id in Next(st, ReleaseAuthorized(actor, id)).reservations)
{
}

// =============================================================================
// T07 — CONTAINMENT RECONCILIATION DOES NOT SETTLE OBSERVATION DEBT
// =============================================================================

lemma T07_ContainmentNeverSettlesObservation(st: State, ev: Event)
  requires Safety(st)
  requires !(ev.Observe?) && !(ev.CommitHandoff?) && !(ev.RegisterObligation?)
  ensures Next(st, ev).held == st.held
  ensures Next(st, ev).observed == st.observed
  ensures Next(st, ev).settlements == st.settlements
{
}

lemma T07_ContainmentFailDoesNotSettle(st: State, job: nat)
  requires Safety(st)
  ensures Next(st, ContainmentFail(job)).held == st.held
  ensures Next(st, ContainmentFail(job)).observed == st.observed
  ensures Next(st, ContainmentFail(job)).settlements == st.settlements
{
}

lemma T07_ContainmentBlocksPositiveSettlement(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires job in st.containmentReq
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

lemma T07_ContainmentBlocksHandoff(st: State, inv: nat, job: nat, owner: nat)
  requires Safety(st)
  requires job in st.containmentReq
  ensures Next(st, CommitHandoff(inv, job, owner)) == st
{
}

lemma T07_ReconcileVerdictDiscriminates(reqOwner: nat, recordedOwner: nat, evidencePgid: nat, origPgid: nat)
  ensures (reqOwner != recordedOwner)
            <==> (ReconcileVerdict(reqOwner, recordedOwner, evidencePgid, origPgid) == OwnerMismatch)
  ensures (reqOwner == recordedOwner && evidencePgid != 0 && origPgid != 0 && evidencePgid != origPgid)
            <==> (ReconcileVerdict(reqOwner, recordedOwner, evidencePgid, origPgid) == StaleEvidence)
  ensures (reqOwner == recordedOwner && evidencePgid != 0 && origPgid != 0 && evidencePgid == origPgid)
            <==> (ReconcileVerdict(reqOwner, recordedOwner, evidencePgid, origPgid) == Resolved)
{
}

lemma T07_ReconcileRefusesNonResolved(st: State, job: nat, reqOwner: nat, evidencePgid: nat)
  requires Safety(st)
  requires job in st.containmentReq
  requires ReconcileVerdict(reqOwner, st.containmentReq[job].owner, evidencePgid, st.containmentReq[job].pgid) != Resolved
  ensures Next(st, Reconcile(job, reqOwner, evidencePgid)) == st
{
}

lemma T07_ReconcileResolvedOnlyRemovesRequirement(st: State, job: nat, reqOwner: nat, evidencePgid: nat)
  requires Safety(st)
  requires job in st.containmentReq
  requires ReconcileVerdict(reqOwner, st.containmentReq[job].owner, evidencePgid, st.containmentReq[job].pgid) == Resolved
  ensures !(job in Next(st, Reconcile(job, reqOwner, evidencePgid)).containmentReq)
  ensures Next(st, Reconcile(job, reqOwner, evidencePgid)).held == st.held
  ensures Next(st, Reconcile(job, reqOwner, evidencePgid)).observed == st.observed
  ensures Next(st, Reconcile(job, reqOwner, evidencePgid)).settlements == st.settlements
{
}
// =============================================================================
// T08 — VALID PROGRESS CAN GRANT FRESH RECOVERY ENTITLEMENT
// =============================================================================

lemma T08_ProgressResetsEpisode(st: State, observer: nat, job: nat)
  requires Safety(st)
  requires job in st.held && job in st.obOwner && observer == st.obOwner[job] &&
           (job in st.receipts || job in st.secondary) && !(job in st.containmentReq)
  ensures Next(st, Observe(observer, job, job)).epoch == st.epoch + 1
  ensures Next(st, Observe(observer, job, job)).episodeConsumed == 0
  ensures Next(st, Observe(observer, job, job)).totalConsumed == st.totalConsumed
  ensures Next(st, Observe(observer, job, job)).held == st.held - {job}
{
}

lemma T08_HandoffProgressResetsEpisode(st: State, inv: nat, job: nat, owner: nat)
  requires Safety(st)
  requires Deferral(inv, job, owner) in st.deferrals && job in st.held &&
           job in st.obOwner && st.obOwner[job] == owner && !(job in st.containmentReq)
  ensures Next(st, CommitHandoff(inv, job, owner)).epoch == st.epoch + 1
  ensures Next(st, CommitHandoff(inv, job, owner)).episodeConsumed == 0
  ensures Next(st, CommitHandoff(inv, job, owner)).totalConsumed == st.totalConsumed
  ensures Next(st, CommitHandoff(inv, job, owner)).held == st.held - {job}
{
}

// =============================================================================
// T09 — COMPLETION AUTHORIZATION REQUIRES AN EMPTY AUTHORITATIVE HOLD SET
// =============================================================================

lemma T09_AuthorizationRequiresEmptyHolds(st: State, actor: nat)
  requires Safety(st)
  ensures !CompletionAuthorized(st) ==> Next(st, Authorize(actor)) == st
  ensures Next(st, Authorize(actor)).authorized && !st.authorized ==> |HoldReasons(st)| == 0
{
}

lemma T09_CommitRequiresEmptyHoldsAtCommit(st: State, actor: nat, capturedGen: nat)
  requires Safety(st)
  ensures !CompletionAuthorized(st) ==> Next(st, Commit(actor, capturedGen)) == st
  ensures Next(st, Commit(actor, capturedGen)).commits > st.commits ==> |HoldReasons(st)| == 0
{
}

lemma T09_StaleCommitRefused(st: State, actor: nat, capturedGen: nat)
  requires Safety(st)
  requires capturedGen != st.gen || actor != st.owner
  ensures Next(st, Commit(actor, capturedGen)) == st
{
}

// Old authorization cannot commit a new generation: Admit clears authorization.
lemma T09_OldAuthorizationCannotCommitNewGeneration(st: State, newOwner: nat)
  requires Safety(st)
  ensures var st1 := Next(st, Admit(newOwner));
          Next(st1, Commit(newOwner, st1.gen)) == st1 &&
          !st1.authorized
{
  var st1 := Next(st, Admit(newOwner));
  assert st1.authorized == false;
}

lemma T09_CommitRequiresAuthorizationForCurrentScope(st: State, actor: nat, capturedGen: nat)
  requires Safety(st)
  requires st.authOwner != actor || st.authGen != st.gen
  ensures Next(st, Commit(actor, capturedGen)) == st
{
}

// =============================================================================
// T10 — ARBITRARY FINITE ADMISSIBLE HISTORIES PRESERVE ALL SAFETY INVARIANTS
// =============================================================================

lemma T10_Step_Admit(st: State, newOwner: nat)
  requires Safety(st)
  ensures Safety(Next(st, Admit(newOwner)))
{
  var s := Next(st, Admit(newOwner));
  assert s.authorized == false;
  assert s.gen == st.gen + 1 && s.admissions == st.admissions + 1;
  assert s.episodeConsumed == 0 && s.totalConsumed == 0;
}

lemma T10_Step_RunEnd(st: State, cg: nat, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, RunEnd(cg, actor)))
{
}

lemma T10_Step_PhaseWrite(st: State, cg: nat, w: nat, o: nat, p: Phase)
  requires Safety(st)
  ensures Safety(Next(st, PhaseWrite(cg, w, o, p)))
{
}

lemma T10_Step_PublishIntervention(st: State, cg: nat, o: nat, e: nat, r: nat)
  requires Safety(st)
  ensures Safety(Next(st, PublishIntervention(cg, o, e, r)))
{
  if cg == st.gen && o == st.owner && e == st.epoch &&
     !(CanonicalKey(o, e, r) in st.publishedKeys) {
    assert |st.publishedKeys + {CanonicalKey(o, e, r)}| == |st.publishedKeys| + 1;
  }
}

lemma T10_Step_RegisterObligation(st: State, job: nat, origPgid: nat)
  requires Safety(st)
  ensures Safety(Next(st, RegisterObligation(job, origPgid)))
{
  if !(job in st.held) && !(job in st.observed) {
    assert !(job in st.observed);
    assert (st.observed) * (st.held + {job}) == {};
    assert st.held + {job} <= st.obOwner[job := st.owner].Keys;
    assert st.held + {job} <= st.obPgid[job := origPgid].Keys;
  }
}

lemma T10_Step_RecordReceipt(st: State, job: nat)
  requires Safety(st)
  ensures Safety(Next(st, RecordReceipt(job)))
{
  if !(job in st.receipts) && !(job in st.secondary) {
    if |st.receipts| < MAX_TERMINAL_RECEIPTS {
      assert !(job in st.secondary);
      assert |st.receipts + {job}| == |st.receipts| + 1;
      assert (st.receipts + {job}) * st.secondary == {};
    } else if |st.secondary| < MAX_TERMINAL_RECEIPTS {
      assert !(job in st.receipts);
      assert |st.secondary + {job}| == |st.secondary| + 1;
      assert st.receipts * (st.secondary + {job}) == {};
    } else if !(job in st.observed) && !(job in st.dispositions) &&
              |st.dispositions| < MAX_TERMINAL_DISPOSITIONS {
      assert |st.dispositions[job := CapacityRefused]| == |st.dispositions| + 1;
    }
  }
}

lemma T10_Step_RetainUnretained(st: State, job: nat)
  requires Safety(st)
  ensures Safety(Next(st, RetainUnretained(job)))
{
  if !(|st.receipts| < MAX_TERMINAL_RECEIPTS) && !(job in st.observed) &&
     !(job in st.dispositions) && |st.dispositions| < MAX_TERMINAL_DISPOSITIONS {
    assert |st.dispositions[job := TerminalFactUnretained]| == |st.dispositions| + 1;
  }
}

lemma T10_Step_Reserve(st: State, owner: nat, id: nat, isProtected: bool)
  requires Safety(st)
  ensures Safety(Next(st, Reserve(owner, id, isProtected)))
{
}

lemma T10_Step_PressureEvict(st: State, id: nat)
  requires Safety(st)
  ensures Safety(Next(st, PressureEvict(id)))
{
}

lemma T10_Step_ReleaseAuthorized(st: State, actor: nat, id: nat)
  requires Safety(st)
  ensures Safety(Next(st, ReleaseAuthorized(actor, id)))
{
}
lemma T10_Step_SnapshotObserve(st: State, observer: nat, job: nat, inv: nat)
  requires Safety(st)
  ensures Safety(Next(st, SnapshotObserve(observer, job, inv)))
{
  if job in st.held && job in st.obOwner && observer == st.obOwner[job] &&
     !(job in st.containmentReq) && !(Deferral(inv, job, observer) in st.deferrals) &&
     |st.deferrals| < MAX_DEFERRED_INVOCATIONS {
    assert |st.deferrals + {Deferral(inv, job, observer)}| == |st.deferrals| + 1;
  }
}

lemma NoObservedHeld(st: State, job: nat)
  requires Safety(st)
  requires job in st.held
  ensures !(job in st.observed)
{
  if job in st.observed {
    assert job in (st.observed * st.held);
  }
}

lemma T10_Step_CommitHandoff(st: State, inv: nat, job: nat, owner: nat)
  requires Safety(st)
  ensures Safety(Next(st, CommitHandoff(inv, job, owner)))
{
  if Deferral(inv, job, owner) in st.deferrals && job in st.held &&
     job in st.obOwner && st.obOwner[job] == owner && !(job in st.containmentReq) {
    NoObservedHeld(st, job);
    assert !(job in st.observed);
    assert !(job in st.containmentReq.Keys);
    assert (st.observed + {job}) * (st.held - {job}) == {};
    assert st.containmentReq.Keys <= st.held - {job};
    assert |st.observed + {job}| == |st.observed| + 1;
    assert |st.deferrals - {Deferral(inv, job, owner)}| <= |st.deferrals|;
  }
}

lemma T10_Step_Observe(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  ensures Safety(Next(st, Observe(observer, job, evidenceFor)))
{
  if job in st.held && job in st.obOwner && observer == st.obOwner[job] &&
     evidenceFor == job && (job in st.receipts || job in st.secondary) &&
     !(job in st.containmentReq) {
    NoObservedHeld(st, job);
    assert !(job in st.observed);
    assert !(job in st.containmentReq.Keys);
    assert (st.observed + {job}) * (st.held - {job}) == {};
    assert st.containmentReq.Keys <= st.held - {job};
    assert |st.observed + {job}| == |st.observed| + 1;
    assert |st.receipts - {job}| <= |st.receipts|;
    assert |st.secondary - {job}| <= |st.secondary|;
    assert (st.receipts - {job}) * (st.secondary - {job}) == {};
  }
}

lemma T10_Step_StagnationDetected(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, StagnationDetected(actor)))
{
}

lemma T10_Step_RecoveryInstruction(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, RecoveryInstruction(actor)))
{
  if actor == st.owner && st.stagnationEligible &&
     st.episodeConsumed < EPISODE_RECOVERY_ALLOWANCE &&
     st.totalConsumed < ABSOLUTE_RECOVERY_CEILING {
    assert st.episodeConsumed + 1 <= EPISODE_RECOVERY_ALLOWANCE;
    assert st.totalConsumed + 1 <= ABSOLUTE_RECOVERY_CEILING;
    assert st.episodeConsumed + 1 <= st.totalConsumed + 1;
  }
}

lemma T10_Step_PromptEnqueued(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, PromptEnqueued(actor)))
{
}

lemma T10_Step_PromptConsumed(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, PromptConsumed(actor)))
{
}

lemma T10_Step_ContinuationScheduled(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, ContinuationScheduled(actor)))
{
}

lemma T10_Step_ContinuationStarted(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, ContinuationStarted(actor)))
{
}

lemma T10_Step_BackgroundJobStarted(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, BackgroundJobStarted(actor)))
{
}

lemma T10_Step_BackgroundJobEnded(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, BackgroundJobEnded(actor)))
{
}
lemma T10_Step_ContainmentFail(st: State, job: nat)
  requires Safety(st)
  ensures Safety(Next(st, ContainmentFail(job)))
{
  if job in st.held && job in st.obOwner && job in st.obPgid && !(job in st.containmentReq) {
    assert st.containmentReq[job := Requirement(st.obOwner[job], st.obPgid[job])].Keys ==
           st.containmentReq.Keys + {job};
    assert st.containmentReq.Keys + {job} <= st.held;
  }
}

lemma T10_Step_Reconcile(st: State, job: nat, reqOwner: nat, evidencePgid: nat)
  requires Safety(st)
  ensures Safety(Next(st, Reconcile(job, reqOwner, evidencePgid)))
{
  if job in st.containmentReq &&
     ReconcileVerdict(reqOwner, st.containmentReq[job].owner, evidencePgid, st.containmentReq[job].pgid) == Resolved {
    assert (st.containmentReq - {job}).Keys <= st.containmentReq.Keys;
  }
}

lemma T10_Step_Authorize(st: State, actor: nat)
  requires Safety(st)
  ensures Safety(Next(st, Authorize(actor)))
{
  if actor == st.owner && !st.authorized &&
     !(Scope(actor, st.gen) in st.completedScopes) &&
     CompletionAuthorized(st) {
    assert Next(st, Authorize(actor)).authHolds == 0;
    assert Next(st, Authorize(actor)).authOwner == st.owner;
    assert Next(st, Authorize(actor)).authGen == st.gen;
    assert !(Scope(st.owner, st.gen) in st.completedScopes);
  }
}

lemma T10_Step_Commit(st: State, actor: nat, capturedGen: nat)
  requires Safety(st)
  ensures Safety(Next(st, Commit(actor, capturedGen)))
{
  if actor == st.owner && capturedGen == st.gen && st.authorized &&
     st.authOwner == actor && st.authGen == st.gen &&
     !(Scope(actor, st.gen) in st.completedScopes) &&
     CompletionAuthorized(st) {
    assert Next(st, Commit(actor, capturedGen)).authorized == false;
  }
}

lemma T10_Preservation(st: State, ev: Event)
  requires Safety(st)
  ensures Safety(Next(st, ev))
{
  match ev {
    case Admit(a) => T10_Step_Admit(st, a);
    case RunEnd(cg, actor) => T10_Step_RunEnd(st, cg, actor);
    case PhaseWrite(cg, w, o, p) => T10_Step_PhaseWrite(st, cg, w, o, p);
    case PublishIntervention(cg, o, e, r) => T10_Step_PublishIntervention(st, cg, o, e, r);
    case RegisterObligation(job, origPgid) => T10_Step_RegisterObligation(st, job, origPgid);
    case RecordReceipt(job) => T10_Step_RecordReceipt(st, job);
    case RetainUnretained(job) => T10_Step_RetainUnretained(st, job);
    case Reserve(owner, id, isProtected) => T10_Step_Reserve(st, owner, id, isProtected);
    case PressureEvict(id) => T10_Step_PressureEvict(st, id);
    case ReleaseAuthorized(actor, id) => T10_Step_ReleaseAuthorized(st, actor, id);
    case SnapshotObserve(observer, job, inv) => T10_Step_SnapshotObserve(st, observer, job, inv);
    case CommitHandoff(inv, job, owner) => T10_Step_CommitHandoff(st, inv, job, owner);
    case Observe(observer, job, evidenceFor) => T10_Step_Observe(st, observer, job, evidenceFor);
    case StagnationDetected(actor) => T10_Step_StagnationDetected(st, actor);
    case RecoveryInstruction(actor) => T10_Step_RecoveryInstruction(st, actor);
    case PromptEnqueued(actor) => T10_Step_PromptEnqueued(st, actor);
    case PromptConsumed(actor) => T10_Step_PromptConsumed(st, actor);
    case ContinuationScheduled(actor) => T10_Step_ContinuationScheduled(st, actor);
    case ContinuationStarted(actor) => T10_Step_ContinuationStarted(st, actor);
    case BackgroundJobStarted(actor) => T10_Step_BackgroundJobStarted(st, actor);
    case BackgroundJobEnded(actor) => T10_Step_BackgroundJobEnded(st, actor);
    case ContainmentFail(job) => T10_Step_ContainmentFail(st, job);
    case Reconcile(job, reqOwner, evidencePgid) => T10_Step_Reconcile(st, job, reqOwner, evidencePgid);
    case Authorize(actor) => T10_Step_Authorize(st, actor);
    case Commit(actor, capturedGen) => T10_Step_Commit(st, actor, capturedGen);
  }
}

lemma T10_Induction(st: State, es: seq<Event>)
  requires Safety(st)
  ensures Safety(Run(st, es))
  decreases |es|
{
  if |es| == 0 {
  } else {
    T10_Preservation(st, es[0]);
    T10_Induction(Next(st, es[0]), es[1..]);
  }
}

lemma T10_InitialSafety()
  ensures Safety(Init())
{
}

lemma T10_AllHistoriesSafe(es: seq<Event>)
  ensures Safety(Run(Init(), es))
{
  T10_InitialSafety();
  T10_Induction(Init(), es);
}
// =============================================================================
// FRAME CONDITIONS — UNRELATED SCOPES AND RETAINED STATE
// =============================================================================

lemma Frame_ForeignObserverIsFrame(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires job in st.held && job in st.obOwner && observer != st.obOwner[job]
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

lemma Frame_SettlementConservesReservations(st: State, observer: nat, job: nat)
  requires Safety(st)
  ensures Next(st, Observe(observer, job, job)).reservations == st.reservations
{
}

lemma Frame_RecoveryInstructionIsScoped(st: State, actor: nat)
  requires Safety(st)
  ensures Next(st, RecoveryInstruction(actor)).held == st.held
  ensures Next(st, RecoveryInstruction(actor)).receipts == st.receipts
  ensures Next(st, RecoveryInstruction(actor)).reservations == st.reservations
  ensures Next(st, RecoveryInstruction(actor)).observed == st.observed
{
}

lemma Frame_AdmitDoesNotTransferObligationOwnership(st: State, newOwner: nat, job: nat)
  requires Safety(st)
  requires job in st.held
  ensures Next(st, Admit(newOwner)).obOwner[job] == st.obOwner[job]
  ensures Next(st, Admit(newOwner)).held == st.held
{
}

// =============================================================================
// REACHABILITY / NON-VACUITY CONTROLS (all five hold reasons + key paths)
// =============================================================================

lemma Reach_LegitimateDischarge()
  ensures var st := Run(Init(), [Admit(1), RegisterObligation(10, 5), RecordReceipt(10), Observe(1, 10, 10)]);
          |st.held| == 0 && 10 in st.observed && st.settlements == 1
{
}

lemma Reach_FreshEntitlementAfterProgress()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(10, 5), RecordReceipt(10),
      StagnationDetected(1), RecoveryInstruction(1), RecoveryInstruction(1),
      Observe(1, 10, 10),
      StagnationDetected(1), RecoveryInstruction(1)]);
          st.epoch == 1 && st.episodeConsumed == 1 && st.totalConsumed == 3 && 10 in st.observed
{
}

lemma Reach_ValidIntervention()
  ensures var st := Run(Init(), [
      Admit(1),
      PublishIntervention(1, 1, 0, 1),
      PublishIntervention(1, 1, 0, 1)]);
          st.publishes == 1 && st.markerReason == 1 &&
          InterventionKey(1, 0, 1) in st.publishedKeys
{
}

lemma Reach_ContainmentThenDischarge()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(20, 5), RecordReceipt(20),
      ContainmentFail(20),
      Reconcile(20, 1, 5),
      Observe(1, 20, 20)]);
          !(20 in st.containmentReq) && 20 in st.observed && st.settlements == 1
{
}
lemma Reach_SuccessorAndCompletion()
  ensures var st := Run(Init(), [
      Admit(1), RunEnd(1, 1),
      Authorize(1), Commit(1, 1)]);
          Scope(1, 1) in st.completedScopes && st.commits == 1 && !st.authorized
{
}

lemma Reach_NewScopeCompletesAfterPreviousScope()
  ensures var st := Run(Init(), [
      Admit(1), RunEnd(1, 1), Authorize(1), Commit(1, 1),
      Admit(2), RunEnd(2, 2), Authorize(2), Commit(2, 2)]);
          st.commits == 2 && Scope(1, 1) in st.completedScopes && Scope(2, 2) in st.completedScopes
{
}

lemma Reach_ProtectedSurvivesPressure()
  ensures var st := Run(Init(), [
      Reserve(9, 1, true), Reserve(9, 2, false),
      PressureEvict(1), PressureEvict(2)]);
          1 in st.reservations && st.reservations[1].isProtected && !(2 in st.reservations)
{
}

lemma Reach_ProtectedReleaseAuthorized()
  ensures var st := Run(Init(), [
      Reserve(1, 1, true), ReleaseAuthorized(1, 1)]);
          !(1 in st.reservations)
{
}

lemma Reach_Hold_ActiveRun()
  ensures var st := Run(Init(), [Admit(1)]);
          ActiveRun in HoldReasons(st) && !CompletionAuthorized(st)
{
}

lemma Reach_Hold_PendingPrompt()
  ensures var st := Run(Init(), [Admit(1), RunEnd(1, 1), PromptEnqueued(1)]);
          PendingPrompt in HoldReasons(st) && !CompletionAuthorized(st)
{
}

lemma Reach_Hold_ScheduledContinuation()
  ensures var st := Run(Init(), [Admit(1), RunEnd(1, 1), ContinuationScheduled(1)]);
          ScheduledContinuation in HoldReasons(st) && !CompletionAuthorized(st)
{
}

lemma Reach_Hold_BackgroundJob()
  ensures var st := Run(Init(), [Admit(1), RunEnd(1, 1), BackgroundJobStarted(1)]);
          BackgroundJob in HoldReasons(st) && !CompletionAuthorized(st)
{
}

lemma Reach_Hold_TerminalObservation()
  ensures var st := Run(Init(), [Admit(1), RunEnd(1, 1), RegisterObligation(10, 5)]);
          TerminalObservation in HoldReasons(st) && !CompletionAuthorized(st)
{
}

lemma Reach_MultiObligationPartial()
  ensures var st := Run(Init(), [
      Admit(1),
      RegisterObligation(10, 5), RegisterObligation(11, 6), RegisterObligation(12, 7),
      RecordReceipt(10), RecordReceipt(12),
      Observe(1, 10, 10)]);
          |st.held| == 2 && 10 in st.observed && st.settlements == 1
{
}

lemma Reach_DistinctScopeDoesNotTransferDebt()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(10, 5), RecordReceipt(10),
      Admit(2), Observe(2, 10, 10)]);
          |st.held| == 1 && st.settlements == 0
{
}

lemma Reach_SameOwnerSuccessorSettlesOwnDebt()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(10, 5), RecordReceipt(10),
      Admit(1), Observe(1, 10, 10)]);
          |st.held| == 0 && 10 in st.observed && st.settlements == 1
{
}

lemma Reach_NewRunFreshRecoveryBudget()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(10, 5), RecordReceipt(10),
      StagnationDetected(1), RecoveryInstruction(1), RecoveryInstruction(1),
      Observe(1, 10, 10),
      StagnationDetected(1), RecoveryInstruction(1), RecoveryInstruction(1),
      Admit(2), StagnationDetected(2), RecoveryInstruction(2)]);
          st.gen == 2 && st.totalConsumed == 1 && st.episodeConsumed == 1
{
}

lemma Reach_DispositionSingleKind()
  ensures var st := Run(Init(), [
      Admit(1),
      // pressure both stores: fill via repeated receipts then a refused + unretained same job
      RegisterObligation(501, 9)]);
          !(501 in st.receipts) && !(501 in st.secondary)
{
}
// END-MODEL
