// ACT-CLINEMM-VTK-TOCA-01 — TERMINAL AUTHORITY FORMAL COMPOSITION (verified core model)
//
// Hand-authored VERIFIED Dafny transition system of the terminal observation,
// recovery, ownership, containment and completion-authority composition. It is
// the formal counterpart of the ACTUAL production seams:
//
//   - BackgroundNotifyCoordinator            (apps/vscode/src/sdk/background-notify-coordinator.ts)
//       observation obligation ledger, bounded receipt stores (primary 128 /
//       secondary 128), truthful unavailable dispositions
//       (`terminal_fact_unretained`, `capacity_refused`, `containment_failed`),
//       canonical owner resolution from the held-obligation record,
//       `resolveContainmentRequirement` (owner + ORIGINAL PGID),
//       `commitDeferredCanonicalObservations` (invocation-keyed handoff).
//   - SdkSessionEventCoordinator             (apps/vscode/src/sdk/sdk-session-event-coordinator.ts)
//       `bcbSuccessorAdmissionGeneration` (monotonic successor admission
//       generation, captured at the decision boundary), the generation fence in
//       `applyBlockedCompletionContinuationOutcome`, the per-marker idempotent
//       blocked-verdict publication (`reason === reason` refusal),
//       `checkElmCompletionAuthority`.
//   - Elm completion authority                (apps/vscode/elm/completion-authority/src/Authority.elm)
//       `computeHoldReasons` / `completionAuthorized = List.isEmpty`.
//   - PRODUCTION_EXECUTION_STAGNATION_POLICY  (apps/vscode/src/sdk/cline-session-factory.ts)
//       `maxRecoveryInstructions = 2` (replenishable per episode),
//       `maxTotalRecoveryInstructions = 4` (finite absolute ceiling).
//
// DOMAIN (assumptions, see evidence assumptions.md):
//   - Identities are abstract `nat` tokens. A token models a correlated
//     identity triple (session, task, job / invocation / generation) whose
//     equality is the production correlation predicate. No global uniqueness is
//     assumed: the properties are stated over the tokens the events carry.
//   - The model is the SPECIFICATION of the incumbent contracts; it is not a
//     claim of universal TypeScript/Elm equivalence. Correspondence is
//     established separately by finite executable witnesses through the actual
//     production seams (W3).
//   - The canonical owner (`owner`) and the successor generation (`gen`) are
//     state fields advanced ONLY by the admission transition, which models the
//     real producer (`pending_prompt_submitted` admission writer). They are
//     not free inputs.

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

datatype Deferral = Deferral(inv: nat, job: nat)

datatype Event =
  // successor admission (pending_prompt_submitted) and run end (agent_turn_done)
  | Admit(newOwner: nat)
  | RunEnd(actor: nat)
  // phase write from an async handoff carrying the captured owner
  | PhaseWrite(writer: nat, capturedOwner: nat, phase: Phase)
  // blocked-verdict / intervention publication
  | PublishIntervention(key: nat, capturedGen: nat, capturedOwner: nat, capturedEpoch: nat, reason: nat)
  // observation obligation registration (non-notify terminal observation)
  | RegisterObligation(job: nat)
  // terminal fact retention (recordTerminalReceipt / lifecycle ingestion)
  | RecordReceipt(job: nat)
  // unbacked retained fact -> terminal_fact_unretained disposition
  | RetainUnretained(job: nat)
  // pending-handoff reservation (protected or ordinary) and its pressure/release
  | Reserve(id: nat, isProtected: bool)
  | PressureEvict(id: nat)
  | ReleaseAuthorized(id: nat)
  // snapshot-backed observation (deferred until committed handoff) and the handoff
  | SnapshotObserve(observer: nat, job: nat, inv: nat)
  | CommitHandoff(inv: nat, job: nat)
  // receipt-backed observation (command_status)
  | Observe(observer: nat, job: nat, evidenceFor: nat)
  // bounded recovery instruction consumption
  | RecoveryInstruction(actor: nat)
  // containment disposition and reconciliation
  | ContainmentFail(job: nat)
  | Reconcile(job: nat, reqOwner: nat, recordedOwner: nat, pgid: nat, origPgid: nat)
  // completion authorization and completion commit handoff
  | Authorize(actor: nat)
  | Commit(actor: nat, capturedGen: nat)

// --- SOURCE-DERIVED CONSTANTS -------------------------------------------------
// `MAX_TERMINAL_RECEIPTS = 128` / `MAX_CAPACITY_DROPPED_RECEIPTS = 128`
// (background-notify-coordinator.ts:111, :129).
const MAX_TERMINAL_RECEIPTS: nat := 128
// PRODUCTION_EXECUTION_STAGNATION_POLICY.maxRecoveryInstructions
// (cline-session-factory.ts:1101)
const EPISODE_RECOVERY_ALLOWANCE: nat := 2
// PRODUCTION_EXECUTION_STAGNATION_POLICY.maxTotalRecoveryInstructions
// (cline-session-factory.ts:1102)
const ABSOLUTE_RECOVERY_CEILING: nat := 4
datatype State = State(
  // identity & authority
  gen: nat,                        // bcbSuccessorAdmissionGeneration
  admissions: nat,                 // successor admissions (ghost: gen == admissions)
  owner: nat,                      // canonical owner identity (held-obligation record)
  phase: Phase,                    // committed turn phase
  writer: nat,                     // owner token that wrote the phase
  // intervention publication
  publishes: nat,                  // effective blocked-verdict publications
  publishedKeys: set<nat>,         // canonical intervention identities published
  markerReason: nat,               // 0 none, 1 stalled_no_progress, 2 delivery_rejected
  // observation obligation ledger
  held: set<nat>,                  // outstanding observation obligations
  receipts: set<nat>,              // primary retained receipts
  secondary: set<nat>,             // capacity-dropped secondary receipts
  refused: set<nat>,               // capacity_refused dispositions
  unretained: set<nat>,            // terminal_fact_unretained dispositions
  containment: set<nat>,           // containment_failed dispositions
  observed: set<nat>,              // identities positively settled by a receipt
  settlements: nat,                // positive settlement count
  // deferred snapshot settlement (pending-handoff, invocation-keyed)
  deferrals: set<Deferral>,
  // bounded recovery (execution-stagnation policy)
  epoch: nat,                      // progress episode identity
  episodeConsumed: nat,            // recovery instructions consumed in the episode
  totalConsumed: nat,              // recovery instructions consumed in the run
  // protected reservations
  reservations: map<nat, bool>,    // id -> protected flag
  // completion authority (Elm computeHoldReasons)
  activeRun: bool,
  pendingPrompt: bool,
  scheduledContinuation: bool,
  runningBackgroundJob: bool,
  authorized: bool,                // Elm authorize granted (single-shot)
  authHolds: nat,                  // |hold reasons| at the authorizing state
  completed: bool,                 // completion commit occurred
  commits: nat                     // completion commit count
)

function Init(): State {
  State(
    gen := 0, admissions := 0, owner := 0, phase := Idle, writer := 0,
    publishes := 0, publishedKeys := {}, markerReason := 0,
    held := {}, receipts := {}, secondary := {}, refused := {},
    unretained := {}, containment := {}, observed := {}, settlements := 0,
    deferrals := {},
    epoch := 0, episodeConsumed := 0, totalConsumed := 0,
    reservations := map[],
    activeRun := false, pendingPrompt := false,
    scheduledContinuation := false, runningBackgroundJob := false,
    authorized := false, authHolds := 0, completed := false, commits := 0
  )
}

// --- PURE HELPERS (source contracts) -----------------------------------------

// Elm `computeHoldReasons` (Authority.elm:542-640). `unconsumed_terminal_observation`
// is exactly the non-empty outstanding obligation set.
function HoldReasons(st: State): set<HoldReason> {
  (if st.activeRun then {ActiveRun} else {}) +
  (if st.pendingPrompt then {PendingPrompt} else {}) +
  (if st.scheduledContinuation then {ScheduledContinuation} else {}) +
  (if |st.held| > 0 then {TerminalObservation} else {}) +
  (if st.runningBackgroundJob then {BackgroundJob} else {})
}

// `completionAuthorized = List.isEmpty computeHoldReasons` (Authority.elm:645).
function CompletionAuthorized(st: State): bool {
  |HoldReasons(st)| == 0
}

// `resolveContainmentRequirement`: recorded owner + ORIGINAL PGID validation
// (background-notify-coordinator.ts:5970). A zero pgid models an unset/missing PGID.
function ReconcileVerdict(reqOwner: nat, recordedOwner: nat, pgid: nat, origPgid: nat): ContainmentVerdict {
  if reqOwner != recordedOwner then OwnerMismatch
  else if pgid == 0 || origPgid == 0 then InsufficientEvidence
  else if pgid != origPgid then StaleEvidence
  else Resolved
}
// --- TRANSITION SYSTEM ---------------------------------------------------------

function Next(st: State, ev: Event): State {
  match ev
  case Admit(newOwner) =>
    st.(gen := st.gen + 1,
       admissions := st.admissions + 1,
       owner := newOwner,
       phase := Streaming,
       writer := newOwner,
       activeRun := true,
       pendingPrompt := false)
  case RunEnd(actor) =>
    if actor == st.owner then st.(activeRun := false) else st
  case PhaseWrite(writer, capturedOwner, p) =>
    if capturedOwner == st.owner then
      st.(phase := p, writer := writer)
    else
      st
  case PublishIntervention(key, g, o, e, r) =>
    if g == st.gen && o == st.owner && e == st.epoch then
      if key in st.publishedKeys then
        st
      else
        st.(publishedKeys := st.publishedKeys + {key},
           publishes := st.publishes + 1,
           markerReason := r,
           phase := Stalled,
           writer := st.owner)
    else
      st
  case RegisterObligation(job) =>
    if job in st.held || job in st.observed then st
    else st.(held := st.held + {job})
  case RecordReceipt(job) =>
    if job in st.receipts || job in st.secondary then
      st
    else if |st.receipts| < MAX_TERMINAL_RECEIPTS then
      st.(receipts := st.receipts + {job})
    else if |st.secondary| < MAX_TERMINAL_RECEIPTS then
      st.(secondary := st.secondary + {job})
    else if job in st.observed then
      st
    else
      st.(refused := st.refused + {job})
  case RetainUnretained(job) =>
    if |st.receipts| < MAX_TERMINAL_RECEIPTS || job in st.observed then
      st
    else
      st.(unretained := st.unretained + {job})
  case Reserve(id, isProtected) =>
    if id in st.reservations then st
    else st.(reservations := st.reservations[id := isProtected])
  case PressureEvict(id) =>
    if id in st.reservations && !st.reservations[id] then
      st.(reservations := st.reservations - {id})
    else
      st
  case ReleaseAuthorized(id) =>
    if id in st.reservations then
      st.(reservations := st.reservations - {id})
    else
      st
  case SnapshotObserve(observer, job, inv) =>
    if observer == st.owner && job in st.held then
      st.(deferrals := st.deferrals + {Deferral(inv, job)})
    else
      st
  case CommitHandoff(inv, job) =>
    if Deferral(inv, job) in st.deferrals && job in st.held then
      st.(deferrals := st.deferrals - {Deferral(inv, job)},
         held := st.held - {job},
         observed := st.observed + {job},
         settlements := st.settlements + 1,
         epoch := st.epoch + 1,
         episodeConsumed := 0)
    else
      st
  case Observe(observer, job, evidenceFor) =>
    if observer == st.owner && evidenceFor == job && job in st.held &&
       (job in st.receipts || job in st.secondary) then
      st.(held := st.held - {job},
         receipts := st.receipts - {job},
         secondary := st.secondary - {job},
         observed := st.observed + {job},
         settlements := st.settlements + 1,
         epoch := st.epoch + 1,
         episodeConsumed := 0)
    else
      st
  case RecoveryInstruction(actor) =>
    if actor == st.owner &&
       st.episodeConsumed < EPISODE_RECOVERY_ALLOWANCE &&
       st.totalConsumed < ABSOLUTE_RECOVERY_CEILING then
      st.(episodeConsumed := st.episodeConsumed + 1,
         totalConsumed := st.totalConsumed + 1)
    else
      st
  case ContainmentFail(job) =>
    st.(containment := st.containment + {job})
  case Reconcile(job, reqOwner, recordedOwner, pgid, origPgid) =>
    if ReconcileVerdict(reqOwner, recordedOwner, pgid, origPgid) == Resolved &&
       job in st.containment then
      st.(containment := st.containment - {job})
    else
      st
  case Authorize(actor) =>
    if actor == st.owner && !st.completed && CompletionAuthorized(st) then
      st.(authorized := true, authHolds := |HoldReasons(st)|)
    else
      st
  case Commit(actor, capturedGen) =>
    if actor == st.owner && capturedGen == st.gen && st.authorized &&
       !st.completed && CompletionAuthorized(st) then
      st.(completed := true, commits := st.commits + 1, authorized := false)
    else
      st
}

// --- EXECUTABLE TRACE SEMANTICS ------------------------------------------------

function Run(st: State, es: seq<Event>): State
  decreases |es|
{
  if |es| == 0 then st
  else Run(Next(st, es[0]), es[1..])
}
// --- SAFETY INVARIANT ----------------------------------------------------------

predicate Safety(st: State) {
  // intervention publication: one effective publication per canonical key
  st.publishes == |st.publishedKeys| &&
  // successor generation is exactly the admission count (monotonic)
  st.gen == st.admissions &&
  // bounded recovery: per-episode allowance and finite absolute ceiling
  st.episodeConsumed <= EPISODE_RECOVERY_ALLOWANCE &&
  st.totalConsumed <= ABSOLUTE_RECOVERY_CEILING &&
  st.episodeConsumed <= st.totalConsumed &&
  // bounded observation capacity
  |st.receipts| <= MAX_TERMINAL_RECEIPTS &&
  |st.secondary| <= MAX_TERMINAL_RECEIPTS &&
  // mutual exclusion between the physical stores for one logical obligation
  st.receipts * st.secondary == {} &&
  // a positively settled identity is no longer held
  st.observed * st.held == {} &&
  // positive settlement count equals positively settled identities
  st.settlements == |st.observed| &&
  // completion authorization requires an empty authoritative hold set
  ((st.authorized || st.completed) ==> (st.authHolds == 0)) &&
  // a completion commit is single-shot within an authorization
  (st.completed ==> !st.authorized)
}

// =============================================================================
// T01 — STALE PREDECESSOR CANNOT MUTATE SUCCESSOR AUTHORITY
// =============================================================================

// A publication whose captured (generation, owner, epoch) triple does not match
// the live authority triple is a FRAME.
lemma T01_StalePublishIsFrame(st: State, key: nat, g: nat, o: nat, e: nat, r: nat)
  requires Safety(st)
  requires g != st.gen || o != st.owner || e != st.epoch
  ensures Next(st, PublishIntervention(key, g, o, e, r)) == st
{
}

// A phase write from an async handoff naming a non-authoritative owner is a FRAME.
lemma T01_ForeignPhaseWriteIsFrame(st: State, writer: nat, o: nat, p: Phase)
  requires Safety(st)
  requires o != st.owner
  ensures Next(st, PhaseWrite(writer, o, p)) == st
{
}

// Successor admission advances the generation by exactly one and installs the
// successor owner as the authority.
lemma T01_AdmitAdvancesGeneration(st: State, newOwner: nat)
  requires Safety(st)
  ensures Next(st, Admit(newOwner)).gen == st.gen + 1
  ensures Next(st, Admit(newOwner)).owner == newOwner
  ensures Next(st, Admit(newOwner)).admissions == st.admissions + 1
{
}

// COMPOSITION: a predecessor verdict captured at the live generation, applied
// after a successor admission, is refused and successor authority is conserved.
lemma T01_SuccessorAuthorityConserved(st: State, key: nat, r: nat, newOwner: nat, key2: nat)
  requires Safety(st)
  ensures var st1 := Next(st, PublishIntervention(key, st.gen, st.owner, st.epoch, r));
          var st2 := Next(st1, Admit(newOwner));
          var st3 := Next(st2, PublishIntervention(key2, st1.gen, st1.owner, st1.epoch, r));
          st3 == st2
{
}

// =============================================================================
// T02 — UNCHANGED EPISODE CANNOT GRANT UNBOUNDED RECOVERY ENTITLEMENT
// =============================================================================

// The episode identity changes ONLY through a genuine receipt-backed
// contraction of the held obligation set.
lemma T02_EpochChangesOnlyOnContraction(st: State, ev: Event)
  requires Safety(st)
  ensures Next(st, ev).epoch != st.epoch ==> Next(st, ev).held < st.held
{
}

// The invariant's recovery bounds are preserved by every event, and an
// unchanged episode cannot decrease the per-episode consumption.
lemma T02_UnchangedEpisodeBound(st: State, ev: Event)
  requires Safety(st)
  ensures Next(st, ev).episodeConsumed <= EPISODE_RECOVERY_ALLOWANCE
  ensures Next(st, ev).totalConsumed <= ABSOLUTE_RECOVERY_CEILING
  ensures Next(st, ev).epoch == st.epoch ==> Next(st, ev).episodeConsumed >= st.episodeConsumed
  ensures Next(st, ev).totalConsumed >= st.totalConsumed
{
  T10_Preservation(st, ev);
}

// Duplicate / stutter observations do not replenish the episode allowance.
lemma T02_DuplicateObservationNoReplenish(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires !(job in st.held) || (!(job in st.receipts) && !(job in st.secondary)) || observer != st.owner || evidenceFor != job
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

// Exhausted allowance refuses further recovery instructions in the episode.
lemma T02_ExhaustedEpisodeRefuses(st: State, actor: nat)
  requires Safety(st)
  requires st.episodeConsumed == EPISODE_RECOVERY_ALLOWANCE
  ensures Next(st, RecoveryInstruction(actor)) == st
{
}

// =============================================================================
// T03 — INTERVENTION PUBLICATION IS IDEMPOTENT PER CANONICAL IDENTITY
// =============================================================================

lemma T03_PublishIdempotent(st: State, key: nat, g: nat, o: nat, e: nat, r: nat)
  requires Safety(st)
  requires key in st.publishedKeys
  ensures Next(st, PublishIntervention(key, g, o, e, r)) == st
{
}

lemma T03_FirstPublishEffective(st: State, key: nat, r: nat)
  requires Safety(st)
  requires !(key in st.publishedKeys)
  ensures Next(st, PublishIntervention(key, st.gen, st.owner, st.epoch, r)).publishes == st.publishes + 1
  ensures Next(st, PublishIntervention(key, st.gen, st.owner, st.epoch, r)).publishedKeys == st.publishedKeys + {key}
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

// Foreign / mismatched settlement is rejected (frame).
lemma T04_ForeignOrUncorrelatedSettlementRefused(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires observer != st.owner || evidenceFor != job
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

// =============================================================================
// T05 — MISSING / UNRETAINED EVIDENCE CANNOT FABRICATE SUCCESSFUL OBSERVATION
// =============================================================================

lemma T05_UnretainedCannotFabricate(st: State, observer: nat, job: nat)
  requires Safety(st)
  requires job in st.unretained || job in st.refused
  requires !(job in st.receipts) && !(job in st.secondary)
  ensures Next(st, Observe(observer, job, job)) == st
{
}

// Missing evidence (no retained receipt) is a frame: no settlement is manufactured.
lemma T05_MissingEvidenceCannotFabricate(st: State, observer: nat, job: nat)
  requires Safety(st)
  requires !(job in st.receipts) && !(job in st.secondary)
  ensures Next(st, Observe(observer, job, job)) == st
{
}

// A snapshot-backed observation defers; without the committed handoff the held
// obligation is conserved and nothing is positively settled.
lemma T05_SnapshotOnlyDoesNotSettle(st: State, observer: nat, job: nat, inv: nat)
  requires Safety(st)
  ensures Next(st, SnapshotObserve(observer, job, inv)).settlements == st.settlements
  ensures Next(st, SnapshotObserve(observer, job, inv)).observed == st.observed
  ensures Next(st, SnapshotObserve(observer, job, inv)).held == st.held
{
}

// =============================================================================
// T06 — PROTECTED RESERVATIONS SURVIVE DISPOSITION / RETENTION PRESSURE
// =============================================================================

lemma T06_ProtectedNotEvictedByPressure(st: State, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id]
  ensures Next(st, PressureEvict(id)) == st
  ensures id in Next(st, PressureEvict(id)).reservations
{
}

lemma T06_NonReleaseEventsConserveProtection(st: State, ev: Event, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id]
  requires !(ev.ReleaseAuthorized?)
  ensures id in Next(st, ev).reservations
  ensures Next(st, ev).reservations[id]
{
}

lemma T06_ReleaseAuthorizedRemoves(st: State, id: nat)
  requires Safety(st)
  requires id in st.reservations && st.reservations[id]
  ensures !(id in Next(st, ReleaseAuthorized(id)).reservations)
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

lemma T07_ReconcileVerdictDiscriminates(reqOwner: nat, recordedOwner: nat, pgid: nat, origPgid: nat)
  ensures (reqOwner != recordedOwner)
            <==> (ReconcileVerdict(reqOwner, recordedOwner, pgid, origPgid) == OwnerMismatch)
  ensures (reqOwner == recordedOwner && pgid != 0 && origPgid != 0 && pgid != origPgid)
            <==> (ReconcileVerdict(reqOwner, recordedOwner, pgid, origPgid) == StaleEvidence)
{
}

// =============================================================================
// T08 — VALID PROGRESS CAN GRANT FRESH RECOVERY ENTITLEMENT
// =============================================================================

lemma T08_ProgressResetsEpisode(st: State, observer: nat, job: nat)
  requires Safety(st)
  requires observer == st.owner && job in st.held && (job in st.receipts || job in st.secondary)
  ensures Next(st, Observe(observer, job, job)).epoch == st.epoch + 1
  ensures Next(st, Observe(observer, job, job)).episodeConsumed == 0
  ensures Next(st, Observe(observer, job, job)).totalConsumed == st.totalConsumed
  ensures Next(st, Observe(observer, job, job)).held == st.held - {job}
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

// Commit is independently guarded: a change of the hold set between
// authorization and commit (or a stale generation) refuses the commit.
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
// =============================================================================
// T10 — ARBITRARY FINITE ADMISSIBLE HISTORIES PRESERVE ALL SAFETY INVARIANTS
// =============================================================================

lemma T10_Preservation(st: State, ev: Event)
  requires Safety(st)
  ensures Safety(Next(st, ev))
{
  match ev {
    case Admit(_) =>
    case RunEnd(_) =>
    case PhaseWrite(_, _, _) =>
    case PublishIntervention(_, _, _, _, _) =>
    case RegisterObligation(_) =>
    case RecordReceipt(_) =>
    case RetainUnretained(_) =>
    case Reserve(_, _) =>
    case PressureEvict(_) =>
    case ReleaseAuthorized(_) =>
    case SnapshotObserve(_, _, _) =>
    case CommitHandoff(_, _) =>
    case Observe(_, _, _) =>
    case RecoveryInstruction(_) =>
    case ContainmentFail(_) =>
    case Reconcile(_, _, _, _, _) =>
    case Authorize(_) =>
      if ev.actor == st.owner && !st.completed && CompletionAuthorized(st) {
        assert |HoldReasons(st)| == 0;
      }
    case Commit(_, _) =>
      if ev.actor == st.owner && ev.capturedGen == st.gen && st.authorized &&
         !st.completed && CompletionAuthorized(st) {
        assert (st.authorized || st.completed) ==> st.authHolds == 0;
        assert st.authHolds == 0;
      }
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

// A foreign observer never mutates any scope state.
lemma Frame_ForeignObserverIsFrame(st: State, observer: nat, job: nat, evidenceFor: nat)
  requires Safety(st)
  requires observer != st.owner
  ensures Next(st, Observe(observer, job, evidenceFor)) == st
{
}

// A settlement of `job` conserves every other held obligation and every
// reservation, including the protected ones.
lemma Frame_SettlementConservesReservations(st: State, observer: nat, job: nat)
  requires Safety(st)
  ensures Next(st, Observe(observer, job, job)).reservations == st.reservations
{
}

// Recovery instruction consumption mutates only the recovery accounting and
// unrelated observation state is conserved.
lemma Frame_RecoveryInstructionIsScoped(st: State, actor: nat)
  requires Safety(st)
  ensures Next(st, RecoveryInstruction(actor)).held == st.held
  ensures Next(st, RecoveryInstruction(actor)).receipts == st.receipts
  ensures Next(st, RecoveryInstruction(actor)).reservations == st.reservations
  ensures Next(st, RecoveryInstruction(actor)).observed == st.observed
{
}

// =============================================================================
// REACHABILITY / NON-VACUITY CONTROLS
// =============================================================================

// Legitimate discharge: obligation -> receipt-backed observation -> settled.
lemma Reach_LegitimateDischarge()
  ensures var st := Run(Init(), [Admit(1), RegisterObligation(10), RecordReceipt(10), Observe(1, 10, 10)]);
          |st.held| == 0 && 10 in st.observed && st.settlements == 1
{
}

// Legitimate new recovery entitlement after genuine progress (T08 reachability):
// consumption reaches the per-episode allowance, progress resets the episode,
// and the allowance is available again while the absolute ceiling still bounds
// the run.
lemma Reach_FreshEntitlementAfterProgress()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(10), RecordReceipt(10),
      RecoveryInstruction(1), RecoveryInstruction(1),
      Observe(1, 10, 10),
      RecoveryInstruction(1)]);
          st.epoch == 1 && st.episodeConsumed == 1 && st.totalConsumed == 3 && 10 in st.observed
{
}

// Valid intervention: one effective publication; duplicate is inert.
lemma Reach_ValidIntervention()
  ensures var st := Run(Init(), [
      Admit(1),
      PublishIntervention(7, 1, 1, 0, 1),
      PublishIntervention(7, 1, 1, 0, 1)]);
          st.publishes == 1 && st.markerReason == 1 && 7 in st.publishedKeys
{
}

// Containment handling: disposition then authorised reconciliation; the later
// observation discharge remains reachable.
lemma Reach_ContainmentThenDischarge()
  ensures var st := Run(Init(), [
      Admit(1), RegisterObligation(20), RecordReceipt(20),
      ContainmentFail(20),
      Reconcile(20, 1, 1, 5, 5),
      Observe(1, 20, 20)]);
          !(20 in st.containment) && 20 in st.observed && st.settlements == 1
{
}

// Successor transition and completion with an empty authoritative hold set.
lemma Reach_SuccessorAndCompletion()
  ensures var st := Run(Init(), [
      Admit(1), Admit(2), RunEnd(2),
      Authorize(2), Commit(2, 2)]);
          st.completed && st.commits == 1 && st.owner == 2 && st.gen == 2
{
}

// Protected reservation survives pressure; unprotected victim is evicted.
lemma Reach_ProtectedSurvivesPressure()
  ensures var st := Run(Init(), [
      Reserve(1, true), Reserve(2, false),
      PressureEvict(1), PressureEvict(2)]);
          1 in st.reservations && st.reservations[1] && !(2 in st.reservations)
{
}
// END-OF-MODEL
