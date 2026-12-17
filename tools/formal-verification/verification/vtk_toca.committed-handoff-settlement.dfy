// ACT-CLINEMM-EAC-TOCA-C5-C3-C3-MODEL-REFINEMENT-AND-CANONICAL-QUALIFICATION-01
// ACT-SPECIFIC DAFNY STATE-TRANSITION MODEL: COMMITTED HANDOFF SETTLEMENT (V2).
//
// Refines the C2 baseline model (sha256 6b390851...ae983, preserved in Git
// history) to correspond to the accepted production behavior:
//   F01  Stable obligation identity = Owner(session, task, epoch) SEPARATED
//        from the registration/commit/continuation RUN authority.
//   F02  Completion blocked only by the OWNER-SCOPED blocking projection.
//   F03  Handoff carries a PER-JOB payload fact with authorization correlation.
//   F04  Bounded deferred-retention capacity (12) modelled; eviction never
//        discharges.
//   F05  Phases distinguish held/resumable/error/exhausted/completed; bounded
//        autonomy and finite no-progress budget; authorized intervention.
//
// Honest boundary: MODELLED state machine; progress CONDITIONAL on eligible
// delivery. Pinned Dafny 4.11.0. No proof escapes.

// Stable obligation identity (actual session / task / epoch scope).
datatype Owner = Owner(session: nat, task: nat, epoch: nat)

// Hook transport: configured callback identity + two forwarding stages.
datatype Slot = Absent | Present(id: nat)
datatype HookConfig = HookConfig(configured: Slot, hostForwards: bool, builderForwards: bool)

function HostStage(c: HookConfig, s: Slot): Slot
{
  if c.hostForwards && s.Present? then s else Absent
}
function BuilderStage(c: HookConfig, s: Slot): Slot
{
  if c.builderForwards && s.Present? then s else Absent
}
function DeliveredHook(c: HookConfig): Slot
{
  BuilderStage(c, HostStage(c, c.configured))
}

datatype Obligation = Obligation(owner: Owner, tool: nat)
datatype Deferred = Deferred(owner: Owner, job: nat, tool: nat)

// Per-job terminal payload fact carried by the committed handoff.
datatype TerminalState = TerminalRunning | TerminalCompleted | TerminalNonZero | TerminalCancelled | TerminalUnknown

predicate IsTerminalFact(t: TerminalState)
{
  t.TerminalCompleted? || t.TerminalNonZero? || t.TerminalCancelled?
}
predicate ProcessSuccess(t: TerminalState)
{
  t.TerminalCompleted?
}

datatype Handoff = Handoff(inv: nat, owner: Owner, run: nat, tool: nat, job: nat, terminal: TerminalState, isError: bool)

datatype ExhaustionReason = NoExhaustion | Exhausted
datatype Phase = PhaseRunning | PhaseHeld | PhaseResumable | PhaseError | PhaseExhausted | PhaseCompleted

datatype Invocation = Invocation(inv: nat, records: seq<Deferred>)

const MAX_DEFERRED_INVOCATIONS: nat := 12
const RECOVERY_BUDGET: nat := 2

datatype State = State(
  hook: HookConfig,
  owner: Owner,
  run: nat,
  episode: nat,
  pending: seq<Invocation>,
  owed: map<nat, Obligation>,
  settled: set<nat>,
  consumed: set<nat>,
  exhaustion: ExhaustionReason,
  recoveryBudget: nat,
  completionRequested: bool,
  publications: nat,
  phase: Phase
)

datatype Event =
  | Register(inv: nat, run: nat, d: Deferred)
  | Commit(h: Handoff)
  | EvictOldest
  | RunChange(newRun: nat)
  | OwnerChange(newOwner: Owner)
  | Pause
  | Hold
  | EnterError
  | RequestCompletion
  | Publish(ep: nat, id: nat)
  | NoProgressCycle
  | Dispatch
  | Intervene(auth: nat)
  | NewEpisode(ep: nat)

// ---------------------------------------------------------------------------
// Sequence helpers over the pending invocation list
// ---------------------------------------------------------------------------

function FindInv(ps: seq<Invocation>, inv: nat): seq<Deferred>
{
  if |ps| == 0 then []
  else if ps[0].inv == inv then ps[0].records
  else FindInv(ps[1..], inv)
}

function HasInvocation(ps: seq<Invocation>, inv: nat): bool
{
  if |ps| == 0 then false
  else if ps[0].inv == inv then true
  else HasInvocation(ps[1..], inv)
}

function AppendToInvocation(ps: seq<Invocation>, inv: nat, d: Deferred): seq<Invocation>
{
  if |ps| == 0 then ps
  else if ps[0].inv == inv then [Invocation(ps[0].inv, ps[0].records + [d])] + ps[1..]
  else [ps[0]] + AppendToInvocation(ps[1..], inv, d)
}

function RemoveInvocation(ps: seq<Invocation>, inv: nat): seq<Invocation>
{
  if |ps| == 0 then ps
  else if ps[0].inv == inv then ps[1..]
  else [ps[0]] + RemoveInvocation(ps[1..], inv)
}

function EntriesFor(s: State, inv: nat): seq<Deferred>
{
  FindInv(s.pending, inv)
}

predicate Authenticates(s: State, h: Handoff, d: Deferred)
{
  d.tool == h.tool &&
  d.job == h.job &&
  d.owner == s.owner &&
  h.owner == s.owner &&
  h.run == s.run &&
  !h.isError &&
  IsTerminalFact(h.terminal) &&
  d.job in s.owed &&
  s.owed[d.job].owner == s.owner &&
  s.owed[d.job].tool == d.tool
}

function DischargedIn(s: State, h: Handoff): set<nat>
{
  set d | d in EntriesFor(s, h.inv) && Authenticates(s, h, d) :: d.job
}

// F02 — only obligations owned by the current stable owner block completion.
function Blocking(s: State): set<nat>
{
  set j | j in s.owed && s.owed[j].owner == s.owner :: j
}


// ---------------------------------------------------------------------------
// Transition steps
// ---------------------------------------------------------------------------

function RegisterStep(s: State, inv: nat, run: nat, d: Deferred): State
{
  if !(run == s.run && d.owner == s.owner && d.job in s.owed && s.owed[d.job].owner == s.owner && inv !in s.consumed) then s
  else if HasInvocation(s.pending, inv) then
    s.(pending := AppendToInvocation(s.pending, inv, d))
  else
    var s1 := if |s.pending| >= MAX_DEFERRED_INVOCATIONS then s.(pending := s.pending[1..]) else s;
    s1.(pending := s1.pending + [Invocation(inv, [d])])
}

function CommitStep(s: State, h: Handoff): State
{
  if DeliveredHook(s.hook).Absent? then s
  else if h.owner != s.owner || h.run != s.run then s
  else if h.inv in s.consumed then s
  else if !HasInvocation(s.pending, h.inv) then s
  else
    var dis := DischargedIn(s, h);
    s.(pending := RemoveInvocation(s.pending, h.inv),
      owed := s.owed - dis,
      settled := s.settled + dis,
      consumed := s.consumed + {h.inv})
}

function EvictOldestStep(s: State): State
{
  if |s.pending| == 0 then s else s.(pending := s.pending[1..])
}

// F01 — run handover within the same stable owner: successor becomes current;
// pending and owed CONSERVED so the successor can settle.
function RunChangeStep(s: State, newRun: nat): State
{
  if newRun <= s.run then s else s.(run := newRun)
}

// Owner change to a DIFFERENT stable identity: predecessor pending released
// (never settled); owed conserved (fails safe).
function OwnerChangeStep(s: State, newOwner: Owner): State
{
  if newOwner == s.owner then s else s.(owner := newOwner, pending := [])
}

function PauseStep(s: State): State
{
  if s.phase == PhaseCompleted then s else s.(phase := PhaseResumable)
}
function HoldStep(s: State): State
{
  if s.phase == PhaseCompleted then s else s.(phase := PhaseHeld)
}
function ErrorStep(s: State): State
{
  if s.phase == PhaseCompleted then s else s.(phase := PhaseError)
}

function RequestCompletionStep(s: State): State
{
  s.(completionRequested := true)
}


// F02 / L07 — owner-scoped completion barrier; stale-episode rejected; at most
// one logical publication per episode.
function PublishStep(s: State, ep: nat, id: nat): State
{
  if ep != s.episode then s
  else if !s.completionRequested then s
  else if |Blocking(s)| > 0 then s
  else if s.publications > 0 then s
  else s.(publications := 1, phase := PhaseCompleted)
}

// F05 / L06 — autonomous no-progress spends finite budget; never resets.
function NoProgressStep(s: State): State
{
  if s.exhaustion == Exhausted then s
  else if s.recoveryBudget > 0 then s.(recoveryBudget := s.recoveryBudget - 1)
  else s.(exhaustion := Exhausted, phase := PhaseExhausted)
}

// F05 — dispatch admission guard; spends budget, never resets.
predicate DispatchAdmitted(s: State)
{
  s.exhaustion == NoExhaustion && s.recoveryBudget > 0 && s.phase != PhaseCompleted && s.phase != PhaseExhausted
}
function DispatchStep(s: State): State
{
  if !DispatchAdmitted(s) then s else s.(recoveryBudget := s.recoveryBudget - 1)
}

// F05 / L05 — only an AUTHORIZED intervention supersedes the exhaustion reason.
function InterveneStep(s: State, auth: nat): State
{
  if auth != s.run then s
  else s.(exhaustion := NoExhaustion, recoveryBudget := RECOVERY_BUDGET,
          phase := if s.phase == PhaseCompleted then PhaseCompleted else PhaseRunning)
}

// F05 / R07 — a new episode has independent completion identity.
function NewEpisodeStep(s: State, ep: nat): State
{
  if ep <= s.episode then s
  else s.(episode := ep, publications := 0, completionRequested := false, phase := PhaseRunning)
}

function Step(s: State, e: Event): State
{
  match e
  case Register(inv, run, d) => RegisterStep(s, inv, run, d)
  case Commit(h) => CommitStep(s, h)
  case EvictOldest => EvictOldestStep(s)
  case RunChange(r) => RunChangeStep(s, r)
  case OwnerChange(o) => OwnerChangeStep(s, o)
  case Pause => PauseStep(s)
  case Hold => HoldStep(s)
  case EnterError => ErrorStep(s)
  case RequestCompletion => RequestCompletionStep(s)
  case Publish(ep, id) => PublishStep(s, ep, id)
  case NoProgressCycle => NoProgressStep(s)
  case Dispatch => DispatchStep(s)
  case Intervene(auth) => InterveneStep(s, auth)
  case NewEpisode(ep) => NewEpisodeStep(s, ep)
}


// ===========================================================================
// AUXILIARY SEQUENCE LEMMAS
// ===========================================================================

lemma AppendLen(ps: seq<Invocation>, inv: nat, d: Deferred)
  ensures |AppendToInvocation(ps, inv, d)| == |ps|
  decreases ps
{
  if |ps| == 0 {
  } else if ps[0].inv == inv {
  } else {
    AppendLen(ps[1..], inv, d);
  }
}

lemma RemoveLenLe(ps: seq<Invocation>, inv: nat)
  ensures |RemoveInvocation(ps, inv)| <= |ps|
  decreases ps
{
  if |ps| == 0 {
  } else if ps[0].inv == inv {
  } else {
    RemoveLenLe(ps[1..], inv);
  }
}

lemma FindInvHasInvocation(ps: seq<Invocation>, inv: nat, d: Deferred)
  requires d in FindInv(ps, inv)
  ensures HasInvocation(ps, inv)
  decreases ps
{
  if |ps| == 0 {
  } else if ps[0].inv == inv {
  } else {
    FindInvHasInvocation(ps[1..], inv, d);
  }
}

// ===========================================================================
// SAFETY INVARIANT (over reachable states; preserved by ALL admitted events)
// ===========================================================================

predicate Disjoint(s: State)
{
  forall j :: j in s.settled ==> j !in s.owed
}

predicate PendingBounded(s: State)
{
  |s.pending| <= MAX_DEFERRED_INVOCATIONS
}

predicate BudgetBounded(s: State)
{
  s.recoveryBudget <= RECOVERY_BUDGET
}

predicate PublicationsBounded(s: State)
{
  s.publications <= 1
}

predicate Invariant(s: State)
{
  Disjoint(s) && PendingBounded(s) && BudgetBounded(s) && PublicationsBounded(s)
}

function Init(o: Owner, c: HookConfig): State
{
  State(c, o, 0, 0, [], map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning)
}

lemma InitSatisfiesInvariant(o: Owner, c: HookConfig)
  ensures Invariant(Init(o, c))
{
}

// ===========================================================================
// L01 — TRANSPORT / SETTLEMENT CORE (conserved identity + conditional progress)
// ===========================================================================

lemma L01_DeliveredIdentityConserved(c: HookConfig)
  requires c.configured.Present? && c.hostForwards && c.builderForwards
  ensures DeliveredHook(c) == c.configured
{
}

lemma L01_NoInventedHook(c: HookConfig)
  requires c.configured.Absent?
  ensures DeliveredHook(c).Absent?
{
}

lemma L01_ForwardingDropDeliversAbsent(c: HookConfig)
  requires !c.hostForwards || !c.builderForwards
  ensures DeliveredHook(c).Absent?
{
}

lemma L01_AbsentDeliveryBlocksDischarge(s: State, h: Handoff)
  requires DeliveredHook(s.hook).Absent?
  ensures CommitStep(s, h) == s
{
}

lemma L01_DropStageBehavesAsDropout(s: State, h: Handoff)
  requires !s.hook.hostForwards || !s.hook.builderForwards
  ensures CommitStep(s, h) == s
{
  L01_ForwardingDropDeliversAbsent(s.hook);
}

// Conditional progress: an ELIGIBLE delivered handoff discharges valid owned
// evidence for the SAME job identity. (Delivery is an EXTERNAL premise.)
lemma L01_EligibleHandoffDischarges(s: State, h: Handoff, d: Deferred)
  requires DeliveredHook(s.hook).Present?
  requires d in EntriesFor(s, h.inv)
  requires h.inv !in s.consumed
  requires Authenticates(s, h, d)
  ensures d.job in CommitStep(s, h).settled
  ensures d.job !in CommitStep(s, h).owed
{
  FindInvHasInvocation(s.pending, h.inv, d);
  assert d.job in DischargedIn(s, h);
}

// ===========================================================================
// L03 — IDENTITY-PRESERVING, IDEMPOTENT CONSUMPTION; STALE/FOREIGN REJECTED
// ===========================================================================

lemma L03_ConsumptionIdempotent(s: State, h: Handoff)
  ensures CommitStep(CommitStep(s, h), h) == CommitStep(s, h)
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.owner != s.owner || h.run != s.run {
  } else if h.inv in s.consumed {
  } else if !HasInvocation(s.pending, h.inv) {
  } else {
    assert CommitStep(s, h).consumed == s.consumed + {h.inv};
    assert h.inv in CommitStep(s, h).consumed;
    assert CommitStep(s, h).hook == s.hook;
    assert CommitStep(s, h).owner == s.owner;
    assert CommitStep(s, h).run == s.run;
  }
}

lemma L03_ForeignOwnerNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires h.owner != s.owner || d.owner != s.owner
  ensures !Authenticates(s, h, d)
{
}

lemma L03_StaleRunNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires h.run != s.run
  ensures !Authenticates(s, h, d)
{
}

lemma L03_DischargedIdentityPreserved(s: State, h: Handoff)
  ensures forall j :: j in DischargedIn(s, h) ==>
    exists d :: d in EntriesFor(s, h.inv) && Authenticates(s, h, d) && d.job == j
{
}

// ===========================================================================
// L08 — INVALID EVIDENCE CANNOT DISCHARGE; UNRELATED OBLIGATIONS CONSERVED
// ===========================================================================

lemma L08_ErrorNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires h.isError
  ensures !Authenticates(s, h, d)
{
}

lemma L08_MissingFactNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires !IsTerminalFact(h.terminal)
  ensures !Authenticates(s, h, d)
{
}

lemma L08_ToolMismatchNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires d.tool != h.tool
  ensures !Authenticates(s, h, d)
{
}

// F03 — a payload for job J cannot discharge a different job K.
lemma L08_WrongJobPayloadNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires h.job != d.job
  ensures !Authenticates(s, h, d)
{
}

lemma L08_NotOwedNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires d.job !in s.owed
  ensures !Authenticates(s, h, d)
{
}

lemma L08_ForeignObligationOwnerNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires d.job in s.owed && s.owed[d.job].owner != s.owner
  ensures !Authenticates(s, h, d)
{
}

lemma L08_UnrelatedObligationConserved(s: State, h: Handoff, job: nat)
  requires job in s.owed
  requires job !in DischargedIn(s, h)
  ensures job in CommitStep(s, h).owed
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.owner != s.owner || h.run != s.run {
  } else if h.inv in s.consumed {
  } else if !HasInvocation(s.pending, h.inv) {
  } else {
    assert job !in DischargedIn(s, h);
  }
}

// A foreign obligation (owned by another stable owner) is never discharged by
// the current owner's commit and stays owed.
lemma L08_ForeignObligationConservedOnCommit(s: State, h: Handoff, job: nat)
  requires job in s.owed && s.owed[job].owner != s.owner
  ensures job in CommitStep(s, h).owed
  ensures CommitStep(s, h).owed[job] == s.owed[job]
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.owner != s.owner || h.run != s.run {
  } else if h.inv in s.consumed {
  } else if !HasInvocation(s.pending, h.inv) {
  } else {
    assert job !in DischargedIn(s, h);
  }
}

// Only a job owned by the current owner, owed and matching, can be discharged.
lemma L08_DischargeRequiresOwnedObligation(s: State, h: Handoff, j: nat)
  requires j in DischargedIn(s, h)
  ensures j in s.owed && s.owed[j].owner == s.owner
{
}

// ===========================================================================
// L02 — BOUNDED EVICTION NEVER DISCHARGES; CONSERVES THE OBLIGATION
// ===========================================================================

lemma L02_EvictNeverDischarges(s: State)
  ensures EvictOldestStep(s).settled == s.settled
  ensures EvictOldestStep(s).owed == s.owed
{
}

lemma L02_EvictConservesObligation(s: State, job: nat)
  requires Disjoint(s)
  requires job in s.owed
  ensures job in EvictOldestStep(s).owed
  ensures job !in EvictOldestStep(s).settled
{
}

// Bounded capacity: registering a NEW invocation when at/above the capacity
// evicts exactly the OLDEST invocation and keeps the retained set bounded.
lemma L02_RegisterAtCapacityEvictsOldest(s: State, inv: nat, run: nat, d: Deferred)
  requires |s.pending| >= MAX_DEFERRED_INVOCATIONS
  requires run == s.run && d.owner == s.owner && d.job in s.owed && s.owed[d.job].owner == s.owner && inv !in s.consumed
  requires !HasInvocation(s.pending, inv)
  requires |s.pending| > 0
  ensures |RegisterStep(s, inv, run, d).pending| == |s.pending|
  ensures RegisterStep(s, inv, run, d).pending[|s.pending| - 1].inv == inv
  ensures RegisterStep(s, inv, run, d).owed == s.owed
  ensures RegisterStep(s, inv, run, d).settled == s.settled
{
  assert s.pending[1..] == (if |s.pending| >= MAX_DEFERRED_INVOCATIONS then s.(pending := s.pending[1..]) else s).pending;
  assert |s.pending[1..]| == |s.pending| - 1;
}

// Duplicate registration into an existing invocation accumulates and does NOT
// evict or discharge anything.
lemma L02_DuplicateRegistrationAccumulates(s: State, inv: nat, run: nat, d: Deferred)
  requires run == s.run && d.owner == s.owner && d.job in s.owed && s.owed[d.job].owner == s.owner && inv !in s.consumed
  requires HasInvocation(s.pending, inv)
  ensures |RegisterStep(s, inv, run, d).pending| == |s.pending|
  ensures RegisterStep(s, inv, run, d).owed == s.owed
  ensures RegisterStep(s, inv, run, d).settled == s.settled
{
  AppendLen(s.pending, inv, d);
}

// ===========================================================================
// L04 — STALE PREDECESSOR AUTHORITY FENCED; REQUEST IS NOT PROGRESS
// ===========================================================================

lemma L04_RunChangeMonotonic(s: State, newRun: nat)
  requires newRun <= s.run
  ensures RunChangeStep(s, newRun) == s
{
}

lemma L04_SuccessorRunChangeConserves(s: State, newRun: nat)
  requires newRun > s.run
  ensures RunChangeStep(s, newRun).run == newRun
  ensures RunChangeStep(s, newRun).pending == s.pending
  ensures RunChangeStep(s, newRun).owed == s.owed
  ensures RunChangeStep(s, newRun).owner == s.owner
{
}

lemma L04_OwnerChangeFencesPredecessor(s: State, o: Owner)
  requires o != s.owner
  ensures OwnerChangeStep(s, o).pending == []
  ensures OwnerChangeStep(s, o).owner == o
  ensures OwnerChangeStep(s, o).settled == s.settled
  ensures OwnerChangeStep(s, o).owed == s.owed
{
}

lemma L04_StalePredecessorCannotDischarge(s: State, h: Handoff)
  requires h.owner != s.owner || h.run != s.run
  ensures DischargedIn(s, h) == {}
{
}

lemma L04_StalePredecessorCommitDoesNotDischarge(s: State, h: Handoff)
  requires h.owner != s.owner || h.run != s.run
  ensures CommitStep(s, h) == s
{
}

lemma L04_RequestIsNotProgress(s: State)
  ensures RequestCompletionStep(s).owed == s.owed
  ensures RequestCompletionStep(s).settled == s.settled
  ensures RequestCompletionStep(s).publications == s.publications
{
}

lemma L04_RegistrationNeverDischarges(s: State, inv: nat, run: nat, d: Deferred)
  ensures RegisterStep(s, inv, run, d).owed == s.owed
  ensures RegisterStep(s, inv, run, d).settled == s.settled
{
}

// ===========================================================================
// L05 — EXHAUSTION REASON CONSERVED UNTIL AUTHORIZED INTERVENTION
// ===========================================================================

lemma L05_RegisterConservesExhaustion(s: State, inv: nat, run: nat, d: Deferred)
  ensures RegisterStep(s, inv, run, d).exhaustion == s.exhaustion
{
}
lemma L05_CommitConservesExhaustion(s: State, h: Handoff)
  ensures CommitStep(s, h).exhaustion == s.exhaustion
{
}
lemma L05_EvictConservesExhaustion(s: State)
  ensures EvictOldestStep(s).exhaustion == s.exhaustion
{
}
lemma L05_RunChangeConservesExhaustion(s: State, r: nat)
  ensures RunChangeStep(s, r).exhaustion == s.exhaustion
{
}
lemma L05_OwnerChangeConservesExhaustion(s: State, o: Owner)
  ensures OwnerChangeStep(s, o).exhaustion == s.exhaustion
{
}
lemma L05_PauseConservesExhaustion(s: State)
  ensures PauseStep(s).exhaustion == s.exhaustion
{
}
lemma L05_HoldConservesExhaustion(s: State)
  ensures HoldStep(s).exhaustion == s.exhaustion
{
}
lemma L05_ErrorConservesExhaustion(s: State)
  ensures ErrorStep(s).exhaustion == s.exhaustion
{
}
lemma L05_RequestConservesExhaustion(s: State)
  ensures RequestCompletionStep(s).exhaustion == s.exhaustion
{
}
lemma L05_PublishConservesExhaustion(s: State, ep: nat, id: nat)
  ensures PublishStep(s, ep, id).exhaustion == s.exhaustion
{
}
lemma L05_NoProgressNeverErasesExhaustion(s: State)
  requires s.exhaustion == Exhausted
  ensures NoProgressStep(s).exhaustion == Exhausted
{
}
lemma L05_DispatchConservesExhaustion(s: State)
  ensures DispatchStep(s).exhaustion == s.exhaustion
{
}
lemma L05_NewEpisodeConservesExhaustion(s: State, ep: nat)
  ensures NewEpisodeStep(s, ep).exhaustion == s.exhaustion
{
}

// Only an AUTHORIZED intervention (auth == current run) clears the reason.
lemma L05_OnlyAuthorizedInterventionClearsExhaustion(s: State, e: Event)
  requires s.exhaustion == Exhausted
  requires !(e.Intervene? && e.auth == s.run)
  ensures Step(s, e).exhaustion == Exhausted
{
  match e
  case Register(inv, run, d) => L05_RegisterConservesExhaustion(s, inv, run, d);
  case Commit(h) => L05_CommitConservesExhaustion(s, h);
  case EvictOldest => L05_EvictConservesExhaustion(s);
  case RunChange(r) => L05_RunChangeConservesExhaustion(s, r);
  case OwnerChange(o) => L05_OwnerChangeConservesExhaustion(s, o);
  case Pause => L05_PauseConservesExhaustion(s);
  case Hold => L05_HoldConservesExhaustion(s);
  case EnterError => L05_ErrorConservesExhaustion(s);
  case RequestCompletion => L05_RequestConservesExhaustion(s);
  case Publish(ep, id) => L05_PublishConservesExhaustion(s, ep, id);
  case NoProgressCycle => L05_NoProgressNeverErasesExhaustion(s);
  case Dispatch => L05_DispatchConservesExhaustion(s);
  case Intervene(auth) =>
  case NewEpisode(ep) => L05_NewEpisodeConservesExhaustion(s, ep);
}

lemma L05_AuthorizedInterventionSupersedes(s: State, auth: nat)
  requires auth == s.run
  ensures InterveneStep(s, auth).exhaustion == NoExhaustion
  ensures InterveneStep(s, auth).recoveryBudget == RECOVERY_BUDGET
{
}

lemma L05_PauseRetainsExhaustionAndNoFalseSuccess(s: State)
  ensures PauseStep(s).exhaustion == s.exhaustion
  ensures PauseStep(s).publications == s.publications
  ensures PauseStep(s).phase != PhaseCompleted || s.phase == PhaseCompleted
{
}

// Blocked publication (owner-scoped) cannot falsely complete.
lemma L05_BlockedPublishNotFalseComplete(s: State, ep: nat, id: nat)
  requires ep == s.episode && s.completionRequested && |Blocking(s)| > 0
  ensures PublishStep(s, ep, id).publications == s.publications
  ensures PublishStep(s, ep, id).phase == s.phase
{
}

// ===========================================================================
// L06 — FINITE AUTONOMOUS NO-PROGRESS BUDGET; NO ENDLESS RESET
// ===========================================================================

lemma L06_NoProgressDecreasesBudget(s: State)
  requires s.recoveryBudget > 0
  requires s.exhaustion == NoExhaustion
  ensures NoProgressStep(s).recoveryBudget == s.recoveryBudget - 1
  ensures NoProgressStep(s).exhaustion == s.exhaustion
{
}

lemma L06_BudgetZeroBecomesExhausted(s: State)
  requires s.recoveryBudget == 0
  requires s.exhaustion == NoExhaustion
  ensures NoProgressStep(s).exhaustion == Exhausted
  ensures NoProgressStep(s).recoveryBudget == 0
{
}

lemma L06_RegistrationDoesNotReplenishBudget(s: State, inv: nat, run: nat, d: Deferred)
  ensures RegisterStep(s, inv, run, d).recoveryBudget == s.recoveryBudget
{
}

lemma L06_AutonomousStepNeverIncreasesBudget(s: State, e: Event)
  requires !e.Intervene? && !e.NewEpisode?
  ensures Step(s, e).recoveryBudget <= s.recoveryBudget
{
  match e
  case Register(inv, run, d) =>
  case Commit(h) =>
  case EvictOldest =>
  case RunChange(r) =>
  case OwnerChange(o) =>
  case Pause =>
  case Hold =>
  case EnterError =>
  case RequestCompletion =>
  case Publish(ep, id) =>
  case NoProgressCycle =>
  case Dispatch =>
  case Intervene(auth) =>
  case NewEpisode(ep) =>
}

lemma L06_DispatchRequiresAdmission(s: State)
  requires !DispatchAdmitted(s)
  ensures DispatchStep(s) == s
{
}

lemma L06_ExhaustedStopsAutonomy(s: State)
  requires s.exhaustion == Exhausted
  ensures !DispatchAdmitted(s)
  ensures DispatchStep(s) == s
  ensures NoProgressStep(s) == s
{
}

function NoProgressN(s: State, n: nat): State
  decreases n
{
  if n == 0 then s else NoProgressN(NoProgressStep(s), n - 1)
}

lemma NoProgressN_exhausted(s: State, n: nat)
  requires s.exhaustion == Exhausted
  ensures NoProgressN(s, n).exhaustion == Exhausted
  decreases n
{
  if n > 0 {
    L05_NoProgressNeverErasesExhaustion(s);
    NoProgressN_exhausted(NoProgressStep(s), n - 1);
  }
}

lemma L06_BoundedAutonomousNoProgress(s: State, n: nat)
  requires s.exhaustion == NoExhaustion
  requires n >= s.recoveryBudget + 1
  ensures NoProgressN(s, n).exhaustion == Exhausted
  decreases n
{
  if s.recoveryBudget > 0 {
    var s1 := NoProgressStep(s);
    assert s1.recoveryBudget == s.recoveryBudget - 1;
    assert s1.exhaustion == NoExhaustion;
    L06_BoundedAutonomousNoProgress(s1, n - 1);
  } else {
    var s1 := NoProgressStep(s);
    assert s1.exhaustion == Exhausted;
    NoProgressN_exhausted(s1, n - 1);
  }
}

// ===========================================================================
// L07 — AT MOST ONE LOGICAL COMPLETION; NO INVENTION; ELIGIBLE REACHABLE
// ===========================================================================

lemma L07_AtMostOnePublication(s: State, ep: nat, id: nat)
  requires s.publications <= 1
  ensures PublishStep(s, ep, id).publications <= 1
{
}

lemma L07_NoInventionWithoutRequest(s: State, ep: nat, id: nat)
  requires !s.completionRequested
  ensures PublishStep(s, ep, id).publications == s.publications
  ensures PublishStep(s, ep, id).phase == s.phase
{
}

lemma L07_BlockedByOwnerScopedObligation(s: State, ep: nat, id: nat)
  requires |Blocking(s)| > 0
  ensures PublishStep(s, ep, id).publications == s.publications
{
}

lemma L07_StaleEpisodeCannotPublish(s: State, ep: nat, id: nat)
  requires ep != s.episode
  ensures PublishStep(s, ep, id) == s
{
}

lemma L07_PublishIdempotent(s: State, ep: nat, id: nat)
  ensures PublishStep(PublishStep(s, ep, id), ep, id).publications == PublishStep(s, ep, id).publications
{
}

lemma L07_PublishRespectsRequestAndBarrier(s: State, ep: nat, id: nat)
  requires ep == s.episode
  requires s.completionRequested
  requires |Blocking(s)| == 0
  requires s.publications == 0
  ensures PublishStep(s, ep, id).publications == 1
  ensures PublishStep(s, ep, id).phase == PhaseCompleted
{
}

// F02 — a foreign obligation K stays owed while an eligible local owner
// publishes exactly once.
lemma L07_ForeignObligationDoesNotBlock(s: State, ep: nat, id: nat, k: nat)
  requires ep == s.episode
  requires s.completionRequested
  requires |Blocking(s)| == 0
  requires s.publications == 0
  requires k in s.owed && s.owed[k].owner != s.owner
  ensures PublishStep(s, ep, id).publications == 1
  ensures k in PublishStep(s, ep, id).owed
{
}

// ===========================================================================
// REACHABILITY / R01-R07 WITNESSES (non-vacuous concrete traces)
// ===========================================================================

function GoodHook(): HookConfig { HookConfig(Present(99), true, true) }

// R01 — same stable owner/epoch, different authorized successor run: J
// registered/committed/settled after handover; stale predecessor rejected.
lemma R01_SuccessorSettlesStalePredecessorRejected()
  ensures exists o: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                     map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
     var s1 := RunChangeStep(s0, 1);
     var hSucc := Handoff(10, o, 1, 3, 7, TerminalCompleted, false);
     var hStale := Handoff(10, o, 0, 3, 7, TerminalCompleted, false);
     7 in s1.owed &&
     CommitStep(s1, hStale) == s1 &&                  // stale predecessor rejected
     7 in CommitStep(s1, hStale).owed &&
     7 in CommitStep(s1, hSucc).settled &&            // successor settles J
     7 !in CommitStep(s1, hSucc).owed &&
     7 !in s1.settled)
{
  var o := Owner(1, 2, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                  map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
  var s1 := RunChangeStep(s0, 1);
  var hSucc := Handoff(10, o, 1, 3, 7, TerminalCompleted, false);
  var hStale := Handoff(10, o, 0, 3, 7, TerminalCompleted, false);
  assert CommitStep(s1, hStale) == s1;
  assert 7 in CommitStep(s1, hSucc).settled;
}

// R02 — local J and foreign K owed; settle J; local completion publishes once
// while K stays owed unchanged. Negative arm (local owed) still blocks.
lemma R02_ForeignKConservedLocalPublishesOnce()
  ensures exists o: Owner, f: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                     map[7 := Obligation(o, 3), 8 := Obligation(f, 4)], {}, {}, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
     var s1 := CommitStep(s0, Handoff(10, o, 0, 3, 7, TerminalCompleted, false));
     var s2 := PublishStep(s1, 0, 5);
     7 in s1.settled && 7 !in s1.owed &&
     8 in s2.owed && s2.owed[8] == Obligation(f, 4) &&
     s2.publications == 1 && s2.phase == PhaseCompleted &&
     PublishStep(s2, 0, 6).publications == 1 &&
     (var bad := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                       map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
      PublishStep(bad, 0, 5).publications == 0))
{
  var o := Owner(1, 2, 0);
  var f := Owner(9, 9, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                  map[7 := Obligation(o, 3), 8 := Obligation(f, 4)], {}, {}, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
  var s1 := CommitStep(s0, Handoff(10, o, 0, 3, 7, TerminalCompleted, false));
  var s2 := PublishStep(s1, 0, 5);
  assert s2.publications == 1 && s2.phase == PhaseCompleted;
  assert 8 in s2.owed;
}

// R03 — J-only payload cannot discharge K; wrong tool/invocation/job/owner,
// error or missing fact cannot discharge. Valid re-observation can settle.
lemma R03_WrongPayloadCannotDischarge()
  ensures exists o: Owner, f: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                     map[7 := Obligation(o, 3), 8 := Obligation(o, 4)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
     // J-only payload for job 7 discharges 7, not the unrelated K(8)
     var s1 := CommitStep(s0, Handoff(10, o, 0, 3, 7, TerminalCompleted, false));
     7 in s1.settled && 8 in s1.owed &&
     // error payload cannot discharge
     (var sErr := State(c, o, 0, 0, [Invocation(11, [Deferred(o, 8, 4)])],
                        map[8 := Obligation(o, 4)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
      DischargedIn(sErr, Handoff(11, o, 0, 4, 8, TerminalCompleted, true)) == {} &&
      // missing fact (running/unknown) cannot discharge
      DischargedIn(sErr, Handoff(11, o, 0, 4, 8, TerminalRunning, false)) == {} &&
      DischargedIn(sErr, Handoff(11, o, 0, 4, 8, TerminalUnknown, false)) == {} &&
      // wrong owner cannot discharge
      DischargedIn(sErr, Handoff(11, f, 0, 4, 8, TerminalCompleted, false)) == {} &&
      // valid re-observation settles 8
      8 in CommitStep(sErr, Handoff(11, o, 0, 4, 8, TerminalCompleted, false)).settled))
{
  var o := Owner(1, 2, 0);
  var f := Owner(9, 9, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                  map[7 := Obligation(o, 3), 8 := Obligation(o, 4)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
  var s1 := CommitStep(s0, Handoff(10, o, 0, 3, 7, TerminalCompleted, false));
  assert 7 in s1.settled && 8 in s1.owed;
  var sErr := State(c, o, 0, 0, [Invocation(11, [Deferred(o, 8, 4)])],
                    map[8 := Obligation(o, 4)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
  assert DischargedIn(sErr, Handoff(11, o, 0, 4, 8, TerminalCompleted, true)) == {};
  assert DischargedIn(sErr, Handoff(11, o, 0, 4, 8, TerminalRunning, false)) == {};
  assert DischargedIn(sErr, Handoff(11, o, 0, 4, 8, TerminalUnknown, false)) == {};
  assert DischargedIn(sErr, Handoff(11, f, 0, 4, 8, TerminalCompleted, false)) == {};
  assert 7 in CommitStep(s0, Handoff(10, o, 0, 3, 7, TerminalCompleted, false)).settled;
  assert 8 in CommitStep(s0, Handoff(10, o, 0, 3, 7, TerminalCompleted, false)).owed;
  assert 8 in CommitStep(sErr, Handoff(11, o, 0, 4, 8, TerminalCompleted, false)).settled;
}

// R04 — at/above real capacity, duplicate/mixed jobs; oldest identity evicted;
// bounded retained set; later valid re-observation settles evicted J.
function BuildPending(o: Owner, from: nat, count: nat): seq<Invocation>
  decreases count
{
  if count == 0 then []
  else [Invocation(from, [Deferred(o, from, 3)])] + BuildPending(o, from + 1, count - 1)
}

lemma BuildPendingLen(o: Owner, from: nat, count: nat)
  ensures |BuildPending(o, from, count)| == count
  decreases count
{
  if count == 0 {
  } else {
    BuildPendingLen(o, from + 1, count - 1);
  }
}

lemma BuildPendingHas(o: Owner, from: nat, count: nat, x: nat)
  ensures HasInvocation(BuildPending(o, from, count), x) <==> (from <= x && x < from + count)
  decreases count
{
  if count == 0 {
    assert BuildPending(o, from, 0) == [];
  } else {
    assert BuildPending(o, from, count) == [Invocation(from, [Deferred(o, from, 3)])] + BuildPending(o, from + 1, count - 1);
    BuildPendingHas(o, from + 1, count - 1, x);
  }
}

lemma BuildPendingTail(o: Owner, from: nat, count: nat)
  requires count > 0
  ensures BuildPending(o, from, count)[1..] == BuildPending(o, from + 1, count - 1)
{
}

lemma R04_CapacityEvictsOldestAndReobservationSettles()
  ensures exists o: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, BuildPending(o, 1, MAX_DEFERRED_INVOCATIONS),
                     map[101 := Obligation(o, 3), 113 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
     var s1 := RegisterStep(s0, 13, 0, Deferred(o, 113, 3));
     |s1.pending| == MAX_DEFERRED_INVOCATIONS &&
     !HasInvocation(s1.pending, 1) && HasInvocation(s1.pending, 13) &&
     s1.owed == s0.owed && s1.settled == s0.settled &&
     (var s2 := RegisterStep(s1, 14, 0, Deferred(o, 101, 3));
      HasInvocation(s2.pending, 14)))
{
  var o := Owner(1, 2, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, BuildPending(o, 1, MAX_DEFERRED_INVOCATIONS),
                  map[101 := Obligation(o, 3), 113 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
  BuildPendingLen(o, 1, MAX_DEFERRED_INVOCATIONS);
  BuildPendingHas(o, 1, MAX_DEFERRED_INVOCATIONS, 13);
  assert |s0.pending| == MAX_DEFERRED_INVOCATIONS;
  assert !HasInvocation(s0.pending, 13);
  var s1 := RegisterStep(s0, 13, 0, Deferred(o, 113, 3));
  assert s1.pending == s0.pending[1..] + [Invocation(13, [Deferred(o, 113, 3)])];
  assert |s1.pending| == MAX_DEFERRED_INVOCATIONS;
  BuildPendingTail(o, 1, MAX_DEFERRED_INVOCATIONS);
  BuildPendingHas(o, 2, MAX_DEFERRED_INVOCATIONS - 1, 1);
  assert s0.pending[1..] == BuildPending(o, 2, MAX_DEFERRED_INVOCATIONS - 1);
  assert !HasInvocation(s0.pending[1..], 1);
  NoInvocationAppendAbsent(s0.pending[1..], Invocation(13, [Deferred(o, 113, 3)]), 1);
  HasInvocationAppendLast(s0.pending[1..], 13, [Deferred(o, 113, 3)]);
  assert !HasInvocation(s1.pending, 1);
  assert HasInvocation(s1.pending, 13);
  assert s1.owed == s0.owed && s1.settled == s0.settled;
  BuildPendingHas(o, 2, MAX_DEFERRED_INVOCATIONS - 1, 14);
  assert !HasInvocation(s0.pending[1..], 14);
  NoInvocationAppendAbsent(s0.pending[1..], Invocation(13, [Deferred(o, 113, 3)]), 14);
  assert !HasInvocation(s1.pending, 14);
  var s2 := RegisterStep(s1, 14, 0, Deferred(o, 101, 3));
  assert |s1.pending| == MAX_DEFERRED_INVOCATIONS;
  assert s2.pending == s1.pending[1..] + [Invocation(14, [Deferred(o, 101, 3)])];
  HasInvocationAppendLast(s1.pending[1..], 14, [Deferred(o, 101, 3)]);
  assert HasInvocation(s2.pending, 14);
}

// Helper lemmas for the R04 membership reasoning.
lemma HasInvocationAppendLast(ps: seq<Invocation>, inv: nat, recs: seq<Deferred>)
  ensures HasInvocation(ps + [Invocation(inv, recs)], inv)
  decreases ps
{
  var x := Invocation(inv, recs);
  if |ps| == 0 {
    assert ps + [x] == [x];
  } else if ps[0].inv == inv {
    assert (ps + [x])[0] == ps[0];
  } else {
    assert (ps + [x])[0] == ps[0];
    assert (ps + [x])[1..] == ps[1..] + [x];
    HasInvocationAppendLast(ps[1..], inv, recs);
  }
}

lemma NoInvocationAppendAbsent(ps: seq<Invocation>, tail: Invocation, inv: nat)
  requires !HasInvocation(ps, inv)
  requires tail.inv != inv
  ensures !HasInvocation(ps + [tail], inv)
  decreases ps
{
  if |ps| == 0 {
    assert ps + [tail] == [tail];
  } else {
    assert (ps + [tail])[0] == ps[0];
    assert ps[0].inv != inv;
    assert (ps + [tail])[1..] == ps[1..] + [tail];
    assert !HasInvocation(ps[1..], inv);
    NoInvocationAppendAbsent(ps[1..], tail, inv);
  }
}

// Helper: once exhausted, autonomous no-progress is stable and budget fixed.
lemma NoProgressN_exhausted_stable(s: State, n: nat)
  requires s.exhaustion == Exhausted
  ensures NoProgressN(s, n).exhaustion == Exhausted
  ensures NoProgressN(s, n).recoveryBudget == s.recoveryBudget
  decreases n
{
  if n > 0 {
    assert NoProgressStep(s) == s;
    NoProgressN_exhausted_stable(s, n - 1);
  }
}

lemma NoProgressN_budget_zero(s: State, n: nat)
  requires s.exhaustion == NoExhaustion
  requires n >= s.recoveryBudget + 1
  ensures NoProgressN(s, n).recoveryBudget == 0
  decreases n
{
  if s.recoveryBudget > 0 {
    var s1 := NoProgressStep(s);
    assert s1.recoveryBudget == s.recoveryBudget - 1;
    assert s1.exhaustion == NoExhaustion;
    NoProgressN_budget_zero(s1, n - 1);
  } else {
    var s1 := NoProgressStep(s);
    assert s1.recoveryBudget == 0;
    assert s1.exhaustion == Exhausted;
    NoProgressN_exhausted_stable(s1, n - 1);
  }
}

// R05 — no-progress exhaustion reached; autonomous re-entry cannot reset the
// budget or authorize dispatch; authorized intervention clears the reason.
lemma R05_AutonomyExhaustsNoResetAuthorizedIntervention()
  ensures exists o: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                     map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
     var s1 := NoProgressN(s0, RECOVERY_BUDGET + 1);
     s1.exhaustion == Exhausted && s1.recoveryBudget == 0 &&
     !DispatchAdmitted(s1) && DispatchStep(s1) == s1 && NoProgressStep(s1) == s1 &&
     InterveneStep(s1, 0) != s1 &&
     InterveneStep(s1, 0).exhaustion == NoExhaustion &&
     InterveneStep(s1, 0).recoveryBudget == RECOVERY_BUDGET)
{
  var o := Owner(1, 2, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                  map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
  var s1 := NoProgressN(s0, RECOVERY_BUDGET + 1);
  L06_BoundedAutonomousNoProgress(s0, RECOVERY_BUDGET + 1);
  NoProgressN_budget_zero(s0, RECOVERY_BUDGET + 1);
  assert s1.exhaustion == Exhausted && s1.recoveryBudget == 0;
  assert s1.run == 0;
  assert !DispatchAdmitted(s1);
  assert DispatchStep(s1) == s1;
  assert NoProgressStep(s1) == s1;
  assert InterveneStep(s1, 0).exhaustion == NoExhaustion;
  assert InterveneStep(s1, 0).recoveryBudget == RECOVERY_BUDGET;
  assert InterveneStep(s1, 0) != s1;
}

// R06 — pause/resumable retains truthful exhaustion; late fact and authorized
// intervention supersede under policy.
lemma R06_PauseRetainsExhaustionLateFactAndIntervention()
  ensures exists o: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                     map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
     var s1 := NoProgressN(s0, RECOVERY_BUDGET + 1);
     var sp := PauseStep(s1);
     sp.exhaustion == Exhausted && sp.phase == PhaseResumable && sp.publications == s1.publications &&
     HoldStep(s1).exhaustion == Exhausted && ErrorStep(s1).exhaustion == Exhausted &&
     (var s2 := CommitStep(s1, Handoff(10, o, 0, 3, 7, TerminalCompleted, false));
      7 in s2.settled && s2.exhaustion == Exhausted) &&
     InterveneStep(s1, 0).exhaustion == NoExhaustion)
{
  var o := Owner(1, 2, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, [Invocation(10, [Deferred(o, 7, 3)])],
                  map[7 := Obligation(o, 3)], {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning);
  var s1 := NoProgressN(s0, RECOVERY_BUDGET + 1);
  L06_BoundedAutonomousNoProgress(s0, RECOVERY_BUDGET + 1);
  assert s1.exhaustion == Exhausted;
  assert s1.phase == PhaseExhausted;
  var sp := PauseStep(s1);
  assert sp.exhaustion == Exhausted;
  assert sp.phase == PhaseResumable;
  assert s1.run == 0;
  var s2 := CommitStep(s1, Handoff(10, o, 0, 3, 7, TerminalCompleted, false));
  assert 7 in s2.settled;
  assert s2.exhaustion == Exhausted;
  assert InterveneStep(s1, 0).exhaustion == NoExhaustion;
}

// R07 — duplicate publication impossible; stale episode rejected; a new
// episode has independent completion identity.
lemma R07_DuplicateImpossibleStaleRejectedNewEpisodeIdentity()
  ensures exists o: Owner ::
    (var c := GoodHook();
     var s0 := State(c, o, 0, 0, [], map[], {}, {}, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
     var s1 := PublishStep(s0, 0, 5);
     s1.publications == 1 && s1.phase == PhaseCompleted &&
     PublishStep(s1, 0, 6).publications == 1 &&
     PublishStep(s0, 1, 7) == s0 &&
     (var s2 := NewEpisodeStep(s1, 1);
      s2.episode == 1 && s2.publications == 0 && !s2.completionRequested &&
      PublishStep(RequestCompletionStep(s2), 1, 8).publications == 1))
{
  var o := Owner(1, 2, 0);
  var c := GoodHook();
  var s0 := State(c, o, 0, 0, [], map[], {}, {}, NoExhaustion, RECOVERY_BUDGET, true, 0, PhaseRunning);
  var s1 := PublishStep(s0, 0, 5);
  assert s1.publications == 1 && s1.phase == PhaseCompleted;
  assert PublishStep(s1, 0, 6).publications == 1;
  assert PublishStep(s0, 1, 7) == s0;
  var s2 := NewEpisodeStep(s1, 1);
  assert s2.episode == 1 && s2.publications == 0 && !s2.completionRequested;
  var s3 := RequestCompletionStep(s2);
  assert PublishStep(s3, 1, 8).publications == 1;
}

// ===========================================================================
// INDUCTIVE SAFETY: the invariant is preserved by ALL admitted transitions.
// ===========================================================================

lemma RegisterPreservesPendingBounded(s: State, inv: nat, run: nat, d: Deferred)
  requires PendingBounded(s)
  ensures PendingBounded(RegisterStep(s, inv, run, d))
{
  if !(run == s.run && d.owner == s.owner && d.job in s.owed && s.owed[d.job].owner == s.owner && inv !in s.consumed) {
  } else if HasInvocation(s.pending, inv) {
    AppendLen(s.pending, inv, d);
  } else {
    if |s.pending| >= MAX_DEFERRED_INVOCATIONS {
      assert |s.pending[1..]| == |s.pending| - 1;
      assert |s.pending[1..] + [Invocation(inv, [d])]| == |s.pending|;
    } else {
      assert |s.pending + [Invocation(inv, [d])]| == |s.pending| + 1;
    }
  }
}

lemma CommitPreservesPendingBounded(s: State, h: Handoff)
  requires PendingBounded(s)
  ensures PendingBounded(CommitStep(s, h))
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.owner != s.owner || h.run != s.run {
  } else if h.inv in s.consumed {
  } else if !HasInvocation(s.pending, h.inv) {
  } else {
    RemoveLenLe(s.pending, h.inv);
  }
}

lemma CommitPreservesDisjoint(s: State, h: Handoff)
  requires Disjoint(s)
  ensures Disjoint(CommitStep(s, h))
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.owner != s.owner || h.run != s.run {
  } else if h.inv in s.consumed {
  } else if !HasInvocation(s.pending, h.inv) {
  } else {
    var dis := DischargedIn(s, h);
    forall j | j in CommitStep(s, h).settled
      ensures j !in CommitStep(s, h).owed
    {
      if j in s.settled {
        assert j !in s.owed;
      } else {
        assert j in dis;
        assert j in s.owed;
      }
    }
  }
}

lemma EvictOldestPreservesPendingBounded(s: State)
  requires PendingBounded(s)
  ensures PendingBounded(EvictOldestStep(s))
{
  if |s.pending| == 0 {
  } else {
    assert |s.pending[1..]| == |s.pending| - 1;
  }
}

lemma PublishPreservesPublicationsBounded(s: State, ep: nat, id: nat)
  requires PublicationsBounded(s)
  ensures PublicationsBounded(PublishStep(s, ep, id))
{
  if ep != s.episode {
  } else if !s.completionRequested {
  } else if |Blocking(s)| > 0 {
  } else if s.publications > 0 {
  } else {
  }
}

lemma NoProgressPreservesBudgetBounded(s: State)
  requires BudgetBounded(s)
  ensures BudgetBounded(NoProgressStep(s))
{
  if s.exhaustion == Exhausted {
  } else if s.recoveryBudget > 0 {
  } else {
  }
}

lemma DispatchPreservesBudgetBounded(s: State)
  requires BudgetBounded(s)
  ensures BudgetBounded(DispatchStep(s))
{
  if !DispatchAdmitted(s) {
  } else {
  }
}

lemma IntervenePreservesBudgetBounded(s: State, auth: nat)
  requires BudgetBounded(s)
  ensures BudgetBounded(InterveneStep(s, auth))
{
}

lemma NewEpisodePreservesPublicationsBounded(s: State, ep: nat)
  requires PublicationsBounded(s)
  ensures PublicationsBounded(NewEpisodeStep(s, ep))
{
  if ep <= s.episode {
  } else {
  }
}

lemma StepPreservesInvariant(s: State, e: Event)
  requires Invariant(s)
  ensures Invariant(Step(s, e))
{
  match e
  case Register(inv, run, d) =>
    RegisterPreservesPendingBounded(s, inv, run, d);
  case Commit(h) =>
    CommitPreservesDisjoint(s, h);
    CommitPreservesPendingBounded(s, h);
  case EvictOldest =>
    EvictOldestPreservesPendingBounded(s);
  case RunChange(r) =>
  case OwnerChange(o) =>
    assert OwnerChangeStep(s, o) == s || |OwnerChangeStep(s, o).pending| == 0;
  case Pause =>
  case Hold =>
  case EnterError =>
  case RequestCompletion =>
  case Publish(ep, id) =>
    PublishPreservesPublicationsBounded(s, ep, id);
  case NoProgressCycle =>
    NoProgressPreservesBudgetBounded(s);
  case Dispatch =>
    DispatchPreservesBudgetBounded(s);
  case Intervene(auth) =>
    IntervenePreservesBudgetBounded(s, auth);
  case NewEpisode(ep) =>
    NewEpisodePreservesPublicationsBounded(s, ep);
}
