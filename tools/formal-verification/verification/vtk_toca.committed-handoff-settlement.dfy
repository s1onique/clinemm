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

// A GENERALIZED LEGITIMATE INITIAL STATE. Every field carries its initial
// value — no pending invocation, nothing settled or consumed, the full
// recovery budget, no publication, running phase — and only the owner-scoped
// OWED obligation map is a parameter. It is needed because the production
// obligation store is MULTI-OWNER: an UNRELATED FOREIGN obligation can already
// be retained when the local episode begins (the production witness records the
// local job J and the unrelated foreign job K in the same store). `Init` is the
// single-owned-obligation member of this family, proven equal below, so no
// incumbent initial-state contract is changed.
function InitWithObligations(o: Owner, c: HookConfig, owed: map<nat, Obligation>): State
{
  State(c, o, 0, 0, [], owed, {}, {}, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning)
}

lemma InitWithObligationsSatisfiesInvariant(o: Owner, c: HookConfig, owed: map<nat, Obligation>)
  ensures Invariant(InitWithObligations(o, c, owed))
{
}

lemma InitIsInitWithObligations(o: Owner, c: HookConfig)
  ensures Init(o, c) == InitWithObligations(o, c, map[7 := Obligation(o, 3)])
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
//
// EXACT PENDING-LIST SHAPE OF DISTINCT REGISTRATIONS.
//
// `InvRange(from, n, d)` is n DISTINCT invocations from, from+1, ..., each
// carrying the SAME deferred observation record `d`: the production shape of n
// re-observations of ONE owed job under n distinct invocation identities.
// `RegisterDistinct` applies the model's own `RegisterStep` n times, so the
// transition sequence is the model's real transition sequence, never a
// hand-built pending list.
function InvRange(from: nat, n: nat, d: Deferred): seq<Invocation>
  decreases n
{
  if n == 0 then []
  else [Invocation(from, [d])] + InvRange(from + 1, n - 1, d)
}

function RegisterDistinct(s: State, from: nat, n: nat, d: Deferred): State
  decreases n
{
  if n == 0 then s
  else RegisterDistinct(RegisterStep(s, from, s.run, d), from + 1, n - 1, d)
}

lemma InvRangeLen(from: nat, n: nat, d: Deferred)
  ensures |InvRange(from, n, d)| == n
  decreases n
{
  if n == 0 {
  } else {
    InvRangeLen(from + 1, n - 1, d);
  }
}

lemma InvRangeHas(from: nat, n: nat, d: Deferred, x: nat)
  ensures HasInvocation(InvRange(from, n, d), x) <==> (from <= x && x < from + n)
  decreases n
{
  if n == 0 {
    assert InvRange(from, 0, d) == [];
  } else {
    var tail := InvRange(from + 1, n - 1, d);
    assert InvRange(from, n, d) == [Invocation(from, [d])] + tail;
    assert ([Invocation(from, [d])] + tail)[0] == Invocation(from, [d]);
    assert ([Invocation(from, [d])] + tail)[1..] == tail;
    InvRangeHas(from + 1, n - 1, d, x);
    if x == from {
      assert HasInvocation(InvRange(from, n, d), x);
    } else {
      assert HasInvocation(InvRange(from, n, d), x) == HasInvocation(tail, x);
    }
  }
}

// Membership after appending ONE invocation (exact, both directions).
lemma HasInvocationAppendExact(ps: seq<Invocation>, inv: nat, recs: seq<Deferred>, x: nat)
  ensures HasInvocation(ps + [Invocation(inv, recs)], x) <==> (HasInvocation(ps, x) || x == inv)
  decreases ps
{
  var t := Invocation(inv, recs);
  if |ps| == 0 {
    assert ps + [t] == [t];
  } else {
    assert (ps + [t])[0] == ps[0];
    assert (ps + [t])[1..] == ps[1..] + [t];
    if ps[0].inv == x {
      assert HasInvocation(ps, x);
      assert HasInvocation(ps + [t], x);
    } else {
      assert HasInvocation(ps, x) == HasInvocation(ps[1..], x);
      assert HasInvocation(ps + [t], x) == HasInvocation(ps[1..] + [t], x);
      HasInvocationAppendExact(ps[1..], inv, recs, x);
    }
  }
}

// A lookup of an invocation that is not registered returns no records.
lemma FindInvAbsentEmpty(ps: seq<Invocation>, inv: nat)
  requires !HasInvocation(ps, inv)
  ensures FindInv(ps, inv) == []
  decreases ps
{
  if |ps| == 0 {
  } else {
    assert ps[0].inv != inv;
    FindInvAbsentEmpty(ps[1..], inv);
  }
}

// A lookup of the TRAILING registered invocation returns exactly its records.
lemma FindInvAppendLast(ps: seq<Invocation>, inv: nat, recs: seq<Deferred>)
  requires !HasInvocation(ps, inv)
  ensures FindInv(ps + [Invocation(inv, recs)], inv) == recs
  decreases ps
{
  if |ps| == 0 {
    assert ps + [Invocation(inv, recs)] == [Invocation(inv, recs)];
  } else {
    assert ps[0].inv != inv;
    assert (ps + [Invocation(inv, recs)])[0] == ps[0];
    assert (ps + [Invocation(inv, recs)])[1..] == ps[1..] + [Invocation(inv, recs)];
    FindInvAppendLast(ps[1..], inv, recs);
  }
}

// The tail of a one-element prefix concatenation is the suffix.
lemma AppendSingletonTail(x: Invocation, rest: seq<Invocation>)
  ensures ([x] + rest)[1..] == rest
{
  assert |[x]| == 1;
  assert ([x] + rest)[|[x]|..] == rest;
}

// Removing an invocation that is not registered leaves the list unchanged.
lemma RemoveInvocationAppendLast(ps: seq<Invocation>, inv: nat, recs: seq<Deferred>)
  requires !HasInvocation(ps, inv)
  ensures RemoveInvocation(ps + [Invocation(inv, recs)], inv) == ps
  decreases ps
{
  if |ps| == 0 {
    assert ps + [Invocation(inv, recs)] == [Invocation(inv, recs)];
  } else {
    assert ps[0].inv != inv;
    assert (ps + [Invocation(inv, recs)])[0] == ps[0];
    assert (ps + [Invocation(inv, recs)])[1..] == ps[1..] + [Invocation(inv, recs)];
    RemoveInvocationAppendLast(ps[1..], inv, recs);
  }
}

// THE COMMITMENT TRANSITION AT A TRAILING REGISTRATION.
//
// For a state whose pending list ends with the INVOCATION `inv`, carrying the
// single deferred record `drec`, and where `inv` occurs nowhere earlier, the
// model's ACTUAL commitment transition removes exactly that invocation and
// discharges exactly that record's job — and nothing else.
lemma CommitAtTrailingRegistration(
    s: State, h: Handoff, inv: nat, drec: Deferred, rest: seq<Invocation>)
  requires s.pending == rest + [Invocation(inv, [drec])]
  requires !HasInvocation(rest, inv)
  requires h.inv == inv
  requires h.owner == s.owner && h.run == s.run
  requires DeliveredHook(s.hook).Present?
  requires inv !in s.consumed
  requires Authenticates(s, h, drec)
  ensures CommitStep(s, h).pending == rest
  ensures CommitStep(s, h).consumed == s.consumed + {inv}
  ensures CommitStep(s, h).settled == s.settled + {drec.job}
  ensures CommitStep(s, h).owed == s.owed - {drec.job}
  ensures CommitStep(s, h).hook == s.hook
  ensures CommitStep(s, h).owner == s.owner
  ensures CommitStep(s, h).run == s.run
{
  HasInvocationAppendExact(rest, inv, [drec], inv);
  assert HasInvocation(s.pending, h.inv);
  FindInvAppendLast(rest, inv, [drec]);
  assert EntriesFor(s, h.inv) == [drec];
  assert DischargedIn(s, h) == {drec.job};
  RemoveInvocationAppendLast(rest, inv, [drec]);
}

// A CONSUMED invocation cannot commit again: the transition is a no-op, so a
// duplicate commitment of an already-consumed invocation settles nothing new.
lemma CommitAtConsumedInvocationIsNoop(s: State, h: Handoff)
  requires h.inv in s.consumed
  ensures CommitStep(s, h) == s
{
}

// An EVICTED registration authenticates nothing: the invocation is absent from
// the pending list, so it has no deferred entries, discharges nothing and the
// commitment transition is a no-op.
lemma EvictedRegistrationBlocksCommit(s: State, h: Handoff)
  requires !HasInvocation(s.pending, h.inv)
  ensures EntriesFor(s, h.inv) == []
  ensures DischargedIn(s, h) == {}
  ensures CommitStep(s, h) == s
{
  FindInvAbsentEmpty(s.pending, h.inv);
}

// DISTINCT REGISTRATIONS BELOW CAPACITY: n applications of the real
// registration transition append exactly `InvRange(from, n, d)` and conserve the
// obligations, the settled identities and the consumed set.
lemma RegisterDistinctBelowCapacity(s: State, from: nat, n: nat, d: Deferred)
  requires d.owner == s.owner
  requires d.job in s.owed && s.owed[d.job].owner == s.owner
  requires |s.pending| + n <= MAX_DEFERRED_INVOCATIONS
  requires forall x :: from <= x < from + n ==> (x !in s.consumed && !HasInvocation(s.pending, x))
  ensures RegisterDistinct(s, from, n, d).pending == s.pending + InvRange(from, n, d)
  ensures |RegisterDistinct(s, from, n, d).pending| == |s.pending| + n
  ensures RegisterDistinct(s, from, n, d).owed == s.owed
  ensures RegisterDistinct(s, from, n, d).settled == s.settled
  ensures RegisterDistinct(s, from, n, d).consumed == s.consumed
  ensures RegisterDistinct(s, from, n, d).owner == s.owner
  ensures RegisterDistinct(s, from, n, d).run == s.run
  decreases n
{
  if n == 0 {
    assert InvRange(from, 0, d) == [];
  } else {
    var t := Invocation(from, [d]);
    assert from !in s.consumed;
    assert !HasInvocation(s.pending, from);
    assert |s.pending| < MAX_DEFERRED_INVOCATIONS;
    var s1 := RegisterStep(s, from, s.run, d);
    assert s1.pending == s.pending + [t];
    assert s1.owed == s.owed && s1.settled == s.settled && s1.consumed == s.consumed;
    assert s1.owner == s.owner && s1.run == s.run;
    assert |s1.pending| + (n - 1) <= MAX_DEFERRED_INVOCATIONS;
    forall x | from + 1 <= x < from + n
      ensures x !in s1.consumed && !HasInvocation(s1.pending, x)
    {
      assert x !in s.consumed;
      assert x != from;
      HasInvocationAppendExact(s.pending, from, [d], x);
      assert !HasInvocation(s1.pending, x);
    }
    RegisterDistinctBelowCapacity(s1, from + 1, n - 1, d);
    assert RegisterDistinct(s, from, n, d) == RegisterDistinct(s1, from + 1, n - 1, d);
    assert InvRange(from, n, d) == [t] + InvRange(from + 1, n - 1, d);
    assert s1.pending + InvRange(from + 1, n - 1, d) == s.pending + InvRange(from, n, d);
  }
}
// R04 — CAPACITY EVICTION, RE-OBSERVATION AND EXACTLY-ONE SETTLEMENT, PROVEN
// REACHABLE FROM THE LEGITIMATE INITIAL STATE.
//
// ONE consistent identity set is used throughout:
//   owner o = Owner(1, 2, 0); owed terminal job J = 7 (tool 3);
//   unrelated foreign job K = 8 (tool 4, foreign owner f = Owner(9, 9, 0));
//   invocation A = 1; the eleven distinct filler invocations 2..12;
//   the capacity-exceeding invocation 13; the fresh re-observation B = 14.
// Every state is produced by the MODEL'S OWN transition functions from an
// initial state — no intermediate state is constructed:
//   s0   initial: J owned and K owed by the foreign owner, no registration
//   s1   = RegisterStep(s0, A)          A registers for J (no discharge)
//   sCap = RegisterDistinct(s1, 2, 11)  distinct registrations reach capacity
//   sEv  = RegisterStep(sCap, 13)       capacity exceeded: EXACTLY A evicted
//   sB   = RegisterStep(sEv, B)         fresh invocation B registered for J
//   sS   = CommitStep(sB, hB)           the actual commitment transition for B
//   sPub = PublishStep(RequestCompletionStep(sS), 0, 5)
//
// PRODUCTION CORRESPONDENCE (REAL_PRODUCTION_SEAM witness committed at
// 042bb735d781dd096f3c1bbd8f7c43b02d2eea5d, "L02/R04: bounded deferred-
// invocation eviction releases exactly the oldest registration ..."): the
// production witness drives the SAME sequence — invocation A, eleven further
// distinct invocations to the real bound MAX_DEFERRED_CANONICAL_INVOCATIONS
// (12), a thirteenth that evicts exactly A, the authentic evicted commitment
// settling nothing, a real re-observation under B settling J exactly once,
// duplicate B and late A settling nothing, the foreign obligation conserved and
// exactly one authoritative completion published.
lemma R04_CapacityEvictsOldestAndReobservationSettles()
  ensures exists o: Owner ::
    (var c := GoodHook();
     var f := Owner(9, 9, 0);
     var d := Deferred(o, 7, 3);
     var s0 := InitWithObligations(o, c, map[7 := Obligation(o, 3), 8 := Obligation(f, 4)]);
     var s1 := RegisterStep(s0, 1, 0, d);
     var sCap := RegisterDistinct(s1, 2, MAX_DEFERRED_INVOCATIONS - 1, d);
     var sEv := RegisterStep(sCap, 13, 0, d);
     var hA := Handoff(1, o, 0, 3, 7, TerminalCompleted, false);
     var sB := RegisterStep(sEv, 14, 0, d);
     var hB := Handoff(14, o, 0, 3, 7, TerminalCompleted, false);
     var sS := CommitStep(sB, hB);
     var sReq := RequestCompletionStep(sS);
     var sPub := PublishStep(sReq, 0, 5);
     // 1/2  A registered for J; distinct registrations reach the capacity
     HasInvocation(s1.pending, 1) && s1.owed == s0.owed && s1.settled == {} &&
     |sCap.pending| == MAX_DEFERRED_INVOCATIONS &&
     HasInvocation(sCap.pending, 1) && HasInvocation(sCap.pending, 12) &&
     sCap.owed == s0.owed && sCap.settled == {} &&
     // 3  capacity exceeded: EXACTLY A evicted, nothing discharged
     |sEv.pending| == MAX_DEFERRED_INVOCATIONS &&
     !HasInvocation(sEv.pending, 1) && HasInvocation(sEv.pending, 13) &&
     HasInvocation(sEv.pending, 2) && HasInvocation(sEv.pending, 12) &&
     sEv.owed == s0.owed && sEv.settled == {} &&
     // 4  J remains owed; the authentic late A commitment discharges nothing
     Authenticates(sCap, hA, d) && DischargedIn(sEv, hA) == {} &&
     CommitStep(sEv, hA) == sEv && 7 in sEv.owed &&
     // 5  fresh B registered for the SAME J
     HasInvocation(sB.pending, 14) && !HasInvocation(sB.pending, 2) &&
     |sB.pending| == MAX_DEFERRED_INVOCATIONS && 7 in sB.owed && sB.settled == {} &&
     // 6/7  the actual commitment transition for B discharges J EXACTLY ONCE
     sS == CommitStep(sB, hB) && sS.settled == {7} && 7 !in sS.owed &&
     sS.consumed == {14} && sS.owed == map[8 := Obligation(f, 4)] &&
     // 8  duplicate B and late A commitments discharge NOTHING further
     CommitStep(sS, hB) == sS && CommitStep(sS, hA) == sS &&
     CommitStep(CommitStep(sS, hB), hA) == sS &&
     // 9  the unrelated FOREIGN obligation is conserved
     8 in sS.owed && sS.owed[8] == Obligation(f, 4) &&
     8 in CommitStep(sS, hA).owed &&
     CommitStep(sS, hA).owed[8] == Obligation(f, 4) &&
     // 10 exactly ONE completion publication once owner-scoped eligibility holds
     PublishStep(RequestCompletionStep(sEv), 0, 5).publications == 0 &&
     PublishStep(RequestCompletionStep(sB), 0, 5).publications == 0 &&
     sReq.completionRequested && |Blocking(sReq)| == 0 &&
     sPub.publications == 1 && sPub.phase == PhaseCompleted &&
     PublishStep(sPub, 0, 6).publications == 1 &&
     8 in sPub.owed && sPub.owed[8] == Obligation(f, 4))
{
  var o := Owner(1, 2, 0);
  var f := Owner(9, 9, 0);
  var c := GoodHook();
  var d := Deferred(o, 7, 3);
  var owed0 := map[7 := Obligation(o, 3), 8 := Obligation(f, 4)];
  var s0 := InitWithObligations(o, c, owed0);
  InitWithObligationsSatisfiesInvariant(o, c, owed0);
  InitWithObligationsFacts(o, c, owed0);
  assert s0.pending == [] && s0.settled == {} && s0.consumed == {};
  assert s0.owner == o && s0.run == 0 && s0.episode == 0 && s0.hook == c;
  assert 7 in s0.owed && 8 in s0.owed;

  // ---- 1: register invocation A for the owed terminal job J ------------
  var s1 := RegisterStep(s0, 1, 0, d);
  RegisterStepConservesFrames(s0, 1, 0, d);
  assert Step(s0, Register(1, 0, d)) == s1;
  assert s1.pending == [Invocation(1, [d])];
  assert HasInvocation(s1.pending, 1);
  assert s1.owed == s0.owed && s1.settled == {} && s1.consumed == {};
  assert s1.owner == o && s1.run == 0 && s1.hook == c && s1.episode == 0;

  // ---- 2: distinct registrations reach the deferred capacity -----------
  var sCap := RegisterDistinct(s1, 2, MAX_DEFERRED_INVOCATIONS - 1, d);
  RegisterDistinctConservesFrames(s1, 2, MAX_DEFERRED_INVOCATIONS - 1, d);
  assert |s1.pending| == 1 && s1.owner == o && s1.consumed == {};
  assert !HasInvocation(s1.pending, 2);
  RegisterDistinctBelowCapacity(s1, 2, MAX_DEFERRED_INVOCATIONS - 1, d);
  assert sCap.pending == [Invocation(1, [d])] + InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d);
  assert sCap.pending == InvRange(1, MAX_DEFERRED_INVOCATIONS, d);
  InvRangeLen(1, MAX_DEFERRED_INVOCATIONS, d);
  assert |sCap.pending| == MAX_DEFERRED_INVOCATIONS;
  InvRangeHas(1, MAX_DEFERRED_INVOCATIONS, d, 1);
  InvRangeHas(1, MAX_DEFERRED_INVOCATIONS, d, 12);
  assert HasInvocation(sCap.pending, 1);
  assert HasInvocation(sCap.pending, 12);
  assert sCap.owed == s0.owed && sCap.settled == {};

  // ---- 3: exceed the capacity — EXACTLY invocation A is evicted --------
  assert |sCap.pending| >= MAX_DEFERRED_INVOCATIONS;
  assert sCap.pending == [Invocation(1, [d])] + InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d);
  AppendSingletonTail(Invocation(1, [d]), InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d));
  assert sCap.pending[1..] == InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d);
  InvRangeHas(1, MAX_DEFERRED_INVOCATIONS, d, 13);
  assert !HasInvocation(sCap.pending, 13);
  assert d.owner == sCap.owner && d.job in sCap.owed;
  assert sCap.owed[d.job].owner == sCap.owner && 13 !in sCap.consumed;
  assert sCap.owner == o && sCap.run == 0;
  var sEv := RegisterStep(sCap, 13, 0, d);
  RegisterStepConservesFrames(sCap, 13, 0, d);
  assert Step(sCap, Register(13, 0, d)) == sEv;
  assert sEv.pending == sCap.pending[1..] + [Invocation(13, [d])];
  assert sEv.pending == InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d) + [Invocation(13, [d])];
  InvRangeHas(2, MAX_DEFERRED_INVOCATIONS - 1, d, 1);
  HasInvocationAppendExact(InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d), 13, [d], 1);
  assert !HasInvocation(sEv.pending, 1);
  InvRangeHas(2, MAX_DEFERRED_INVOCATIONS - 1, d, 13);
  HasInvocationAppendExact(InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d), 13, [d], 13);
  assert HasInvocation(sEv.pending, 13);
  InvRangeHas(2, MAX_DEFERRED_INVOCATIONS - 1, d, 2);
  InvRangeHas(2, MAX_DEFERRED_INVOCATIONS - 1, d, 12);
  HasInvocationAppendExact(InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d), 13, [d], 2);
  HasInvocationAppendExact(InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d), 13, [d], 12);
  assert HasInvocation(sEv.pending, 2) && HasInvocation(sEv.pending, 12);
  assert |sEv.pending| == MAX_DEFERRED_INVOCATIONS;
  assert sEv.owed == s0.owed && sEv.settled == {} && sEv.consumed == {};

  // ---- 4: J remains owed; the authentic late A commitment cannot settle -
  var hA := Handoff(1, o, 0, 3, 7, TerminalCompleted, false);
  assert 7 in sEv.owed;
  assert Authenticates(sCap, hA, d);
  EvictedRegistrationBlocksCommit(sEv, hA);
  assert EntriesFor(sEv, 1) == [];
  assert DischargedIn(sEv, hA) == {};
  assert CommitStep(sEv, hA) == sEv;
  assert 7 in CommitStep(sEv, hA).owed;

  // ---- 5: register a fresh invocation B for the SAME terminal job J -----
  assert d.owner == sEv.owner && d.job in sEv.owed && sEv.owed[d.job].owner == sEv.owner;
  assert 14 !in sEv.consumed;
  InvRangeHas(2, MAX_DEFERRED_INVOCATIONS - 1, d, 14);
  HasInvocationAppendExact(InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d), 13, [d], 14);
  assert !HasInvocation(sEv.pending, 14);
  var rest := InvRange(3, MAX_DEFERRED_INVOCATIONS - 2, d) + [Invocation(13, [d])];
  assert InvRange(2, MAX_DEFERRED_INVOCATIONS - 1, d)
    == [Invocation(2, [d])] + InvRange(3, MAX_DEFERRED_INVOCATIONS - 2, d);
  assert sEv.pending == [Invocation(2, [d])] + rest;
  AppendSingletonTail(Invocation(2, [d]), rest);
  assert sEv.pending[1..] == rest;
  var sB := RegisterStep(sEv, 14, 0, d);
  RegisterStepConservesFrames(sEv, 14, 0, d);
  assert sB.pending == sEv.pending[1..] + [Invocation(14, [d])];
  assert sB.pending == rest + [Invocation(14, [d])];
  assert |sB.pending| == MAX_DEFERRED_INVOCATIONS;
  // EXACT retained membership: the oldest retained invocation (2) is evicted
  // by B's registration, A (1) is still gone, and B (14) is registered.
  InvRangeHas(3, MAX_DEFERRED_INVOCATIONS - 2, d, 2);
  HasInvocationAppendExact(InvRange(3, MAX_DEFERRED_INVOCATIONS - 2, d), 13, [d], 2);
  HasInvocationAppendExact(rest, 14, [d], 2);
  assert !HasInvocation(sB.pending, 2);
  InvRangeHas(3, MAX_DEFERRED_INVOCATIONS - 2, d, 1);
  HasInvocationAppendExact(InvRange(3, MAX_DEFERRED_INVOCATIONS - 2, d), 13, [d], 1);
  HasInvocationAppendExact(rest, 14, [d], 1);
  assert !HasInvocation(sB.pending, 1);
  InvRangeHas(3, MAX_DEFERRED_INVOCATIONS - 2, d, 14);
  HasInvocationAppendExact(InvRange(3, MAX_DEFERRED_INVOCATIONS - 2, d), 13, [d], 14);
  HasInvocationAppendExact(rest, 14, [d], 14);
  assert HasInvocation(sB.pending, 14);
  assert 7 in sB.owed && sB.settled == {} && sB.consumed == {};

  // ---- 6/7: the ACTUAL model commitment transition for B settles J ------
  var hB := Handoff(14, o, 0, 3, 7, TerminalCompleted, false);
  FindInvAppendLast(rest, 14, [d]);
  assert EntriesFor(sB, 14) == [d];
  assert Authenticates(sB, hB, d);
  // the delivered hook identity is conserved along the whole trace
  assert s1.hook == c && sCap.hook == c && sEv.hook == c && sB.hook == c;
  GoodHookDeliversPresent();
  assert DeliveredHook(sB.hook) == Present(99);
  assert DeliveredHook(sB.hook).Present?;
  assert sB.owner == o && sB.run == 0 && 14 !in sB.consumed;
  CommitAtTrailingRegistration(sB, hB, 14, d, rest);
  var sS := CommitStep(sB, hB);
  assert Step(sB, Commit(hB)) == sS;
  assert sS.pending == rest;
  assert sS.settled == {7};
  assert 7 !in sS.owed;
  assert sS.consumed == {14};
  assert sS.owed == map[8 := Obligation(f, 4)];
  assert sS.owed == owed0 - {7};

  // ---- 8: duplicate B and late A commitments discharge nothing further --
  assert 14 in sS.consumed;
  CommitAtConsumedInvocationIsNoop(sS, hB);
  assert CommitStep(sS, hB) == sS;
  assert !HasInvocation(sS.pending, 1);
  EvictedRegistrationBlocksCommit(sS, hA);
  assert CommitStep(sS, hA) == sS;
  assert CommitStep(CommitStep(sS, hB), hA) == sS;
  assert CommitStep(CommitStep(sS, hB), hA).settled == {7};
  assert CommitStep(CommitStep(sS, hB), hA).owed == map[8 := Obligation(f, 4)];

  // ---- 9: the unrelated FOREIGN obligation is conserved -----------------
  assert 8 in sS.owed && sS.owed[8] == Obligation(f, 4);
  assert 8 in CommitStep(sS, hA).owed;
  assert CommitStep(sS, hA).owed[8] == Obligation(f, 4);
  assert 8 in CommitStep(sS, hB).owed;

  // ---- 10: exactly ONE completion publication once the OWNER-SCOPED
  // eligibility conditions are satisfied -------------------------------
  assert s1.episode == 0 && sCap.episode == 0 && sEv.episode == 0 && sB.episode == 0;
  assert s1.publications == 0 && sCap.publications == 0;
  assert sEv.publications == 0 && sB.publications == 0;
  // While the owned J is still owed, the owner-scoped barrier blocks it.
  RequestCompletionFacts(sEv);
  var sReqEv := RequestCompletionStep(sEv);
  assert sReqEv.completionRequested && sReqEv.publications == 0;
  assert sReqEv.episode == 0 && sReqEv.owner == o && sReqEv.owed == owed0;
  BlockingOwnedJobBlocksPublication(sReqEv, 7, 0, 5);
  assert PublishStep(sReqEv, 0, 5).publications == 0;
  RequestCompletionFacts(sB);
  var sReqB := RequestCompletionStep(sB);
  assert sReqB.completionRequested && sReqB.publications == 0;
  assert sReqB.episode == 0 && sReqB.owner == o && sReqB.owed == owed0;
  BlockingOwnedJobBlocksPublication(sReqB, 7, 0, 5);
  assert PublishStep(sReqB, 0, 5).publications == 0;
  // After the settlement the owner-scoped blocking projection is EMPTY: the
  // retained obligation 8 belongs to the FOREIGN owner f, not to this owner.
  CommitStepConservesFrames(sB, hB);
  RequestCompletionFacts(sS);
  var sReq := RequestCompletionStep(sS);
  assert sReq.owed == map[8 := Obligation(f, 4)] && sReq.owner == o;
  assert sReq.episode == 0 && sReq.publications == 0;
  assert f != o && Obligation(f, 4).owner == f;
  assert forall j :: j in sReq.owed ==> sReq.owed[j].owner != sReq.owner;
  PublishWhenOwnerScopedBarrierEmpty(sReq, 0, 5);
  var sPub := PublishStep(sReq, 0, 5);
  assert sPub.publications == 1 && sPub.phase == PhaseCompleted;
  assert Blocking(sReq) == {};
  PublishAfterPublicationIsNoop(sPub, 0, 6);
  assert PublishStep(sPub, 0, 6).publications == 1;
  assert 8 in sPub.owed && sPub.owed[8] == Obligation(f, 4);
}


// ---------------------------------------------------------------------------
// R04 frame / single-step lemmas
//
// WHY THEY EXIST. The trace below is a chain of real transitions over one
// concrete identity set. Projecting a frame field through that chain (or
// discharging one publication step) is a SMALL, LOCAL fact; proving it by
// unfolding the whole chain inside the trace lemma makes the solver enumerate
// the recursive pending-list shape instead. Each fact is therefore established
// once, generically, in its own small context and then instantiated.
// ---------------------------------------------------------------------------

// Every field of the generalized initial state (only `owed` is a parameter).
lemma InitWithObligationsFacts(o: Owner, c: HookConfig, owed: map<nat, Obligation>)
  ensures InitWithObligations(o, c, owed).hook == c
  ensures InitWithObligations(o, c, owed).owner == o
  ensures InitWithObligations(o, c, owed).run == 0
  ensures InitWithObligations(o, c, owed).episode == 0
  ensures InitWithObligations(o, c, owed).pending == []
  ensures InitWithObligations(o, c, owed).owed == owed
  ensures InitWithObligations(o, c, owed).settled == {}
  ensures InitWithObligations(o, c, owed).consumed == {}
  ensures InitWithObligations(o, c, owed).exhaustion == NoExhaustion
  ensures InitWithObligations(o, c, owed).recoveryBudget == RECOVERY_BUDGET
  ensures !InitWithObligations(o, c, owed).completionRequested
  ensures InitWithObligations(o, c, owed).publications == 0
  ensures InitWithObligations(o, c, owed).phase == PhaseRunning
{
}

// The good hook delivers its configured identity.
lemma GoodHookDeliversPresent()
  ensures DeliveredHook(GoodHook()) == Present(99)
  ensures DeliveredHook(GoodHook()).Present?
{
}

// RegisterStep changes ONLY the pending list: every frame field is conserved.
lemma RegisterStepConservesFrames(s: State, inv: nat, run: nat, d: Deferred)
  ensures RegisterStep(s, inv, run, d).hook == s.hook
  ensures RegisterStep(s, inv, run, d).owner == s.owner
  ensures RegisterStep(s, inv, run, d).run == s.run
  ensures RegisterStep(s, inv, run, d).episode == s.episode
  ensures RegisterStep(s, inv, run, d).owed == s.owed
  ensures RegisterStep(s, inv, run, d).settled == s.settled
  ensures RegisterStep(s, inv, run, d).consumed == s.consumed
  ensures RegisterStep(s, inv, run, d).exhaustion == s.exhaustion
  ensures RegisterStep(s, inv, run, d).recoveryBudget == s.recoveryBudget
  ensures RegisterStep(s, inv, run, d).completionRequested == s.completionRequested
  ensures RegisterStep(s, inv, run, d).publications == s.publications
  ensures RegisterStep(s, inv, run, d).phase == s.phase
{
}

// RegisterDistinct conserves the same frames across every one of its steps.
lemma RegisterDistinctConservesFrames(s: State, from: nat, n: nat, d: Deferred)
  ensures RegisterDistinct(s, from, n, d).hook == s.hook
  ensures RegisterDistinct(s, from, n, d).owner == s.owner
  ensures RegisterDistinct(s, from, n, d).run == s.run
  ensures RegisterDistinct(s, from, n, d).episode == s.episode
  ensures RegisterDistinct(s, from, n, d).owed == s.owed
  ensures RegisterDistinct(s, from, n, d).settled == s.settled
  ensures RegisterDistinct(s, from, n, d).consumed == s.consumed
  ensures RegisterDistinct(s, from, n, d).publications == s.publications
  ensures RegisterDistinct(s, from, n, d).phase == s.phase
  decreases n
{
  if n == 0 {
  } else {
    RegisterStepConservesFrames(s, from, s.run, d);
    RegisterDistinctConservesFrames(RegisterStep(s, from, s.run, d), from + 1, n - 1, d);
  }
}

// CommitStep conserves every frame field (it changes pending / owed / settled
// / consumed ONLY).
lemma CommitStepConservesFrames(s: State, h: Handoff)
  ensures CommitStep(s, h).hook == s.hook
  ensures CommitStep(s, h).owner == s.owner
  ensures CommitStep(s, h).run == s.run
  ensures CommitStep(s, h).episode == s.episode
  ensures CommitStep(s, h).exhaustion == s.exhaustion
  ensures CommitStep(s, h).recoveryBudget == s.recoveryBudget
  ensures CommitStep(s, h).completionRequested == s.completionRequested
  ensures CommitStep(s, h).publications == s.publications
  ensures CommitStep(s, h).phase == s.phase
{
}

// A completion REQUEST flips only `completionRequested` (L04: a request is not
// progress and is not a publication).
lemma RequestCompletionFacts(s: State)
  ensures RequestCompletionStep(s).completionRequested
  ensures RequestCompletionStep(s).publications == s.publications
  ensures RequestCompletionStep(s).owed == s.owed
  ensures RequestCompletionStep(s).pending == s.pending
  ensures RequestCompletionStep(s).settled == s.settled
  ensures RequestCompletionStep(s).owner == s.owner
  ensures RequestCompletionStep(s).episode == s.episode
  ensures RequestCompletionStep(s).phase == s.phase
{
}

// An OWNED owed job blocks publication: it is IN the owner-scoped blocking
// projection, so the publication transition is inert.
lemma BlockingOwnedJobBlocksPublication(s: State, job: nat, ep: nat, id: nat)
  requires job in s.owed && s.owed[job].owner == s.owner
  requires ep == s.episode
  requires s.completionRequested
  ensures job in Blocking(s)
  ensures PublishStep(s, ep, id).publications == s.publications
  ensures PublishStep(s, ep, id).phase == s.phase
{
  L05_BlockedPublishNotFalseComplete(s, ep, id);
}

// With NO owner-scoped blocking obligation the requested publication happens
// exactly once and completes the phase.
lemma PublishWhenOwnerScopedBarrierEmpty(s: State, ep: nat, id: nat)
  requires ep == s.episode && s.completionRequested && s.publications == 0
  requires forall j :: j in s.owed ==> s.owed[j].owner != s.owner
  ensures Blocking(s) == {}
  ensures PublishStep(s, ep, id).publications == 1
  ensures PublishStep(s, ep, id).phase == PhaseCompleted
{
  forall j | j in Blocking(s)
    ensures false
  {
  }
  assert Blocking(s) == {};
  L07_PublishRespectsRequestAndBarrier(s, ep, id);
}

// A second publication attempt after an already-published episode is inert.
lemma PublishAfterPublicationIsNoop(s: State, ep: nat, id: nat)
  requires s.publications > 0
  ensures PublishStep(s, ep, id) == s
{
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
