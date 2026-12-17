// ACT-CLINEMM-EAC-TOCA-C5-C3-C2-FORMAL-AND-CORRESPONDENCE-CLOSURE-01
// ACT-SPECIFIC DAFNY STATE-TRANSITION MODEL: COMMITTED HANDOFF SETTLEMENT.
//
// Core obligations (this file, first commit):
//   L01  Configured eligible handoff is transported with conserved identity,
//        reaches the real commit authority, and enables discharge of valid
//        owned evidence; conditional progress under stated delivery premises.
//   L03  Same-run / authorized cross-run observation consumption is
//        identity-preserving and idempotent; stale or foreign identity cannot
//        discharge.
//   L08  Missing, foreign, stale, unavailable or unauthorized evidence cannot
//        discharge; unrelated obligations are conserved.
//
// Honest modelling boundary: this transitions a MODELLED state machine; it does
// not schedule the runtime nor guarantee callback delivery. Progress is
// CONDITIONAL on an eligible handoff actually being delivered (delivery-premise).
// Pinned Dafny 4.11.0. No proof escapes are used anywhere in this file.

datatype Owner = Owner(session: nat, task: nat, epoch: nat, run: nat)

// A callback slot: an absent slot or a present identity token.
datatype Slot = Absent | Present(id: nat)

// Hook transport configuration: the configured callback identity (the closure
// installed by the host) and the two forwarding stages that carry it to the
// runtime commit authority:
//   hostForwards    - the host AgentConfig literal forwards onToolResultCommitted
//   builderForwards - the runtime config builder forwards onToolResultCommitted
datatype HookConfig = HookConfig(configured: Slot, hostForwards: bool, builderForwards: bool)

// Stage 1 (host literal): forwards the configured slot iff the stage is present.
function HostStage(c: HookConfig, s: Slot): Slot
{
  if c.hostForwards && s.Present? then s else Absent
}

// Stage 2 (runtime config builder): forwards iff the stage is present.
function BuilderStage(c: HookConfig, s: Slot): Slot
{
  if c.builderForwards && s.Present? then s else Absent
}

// The hook identity that actually reaches the runtime commit authority.
function DeliveredHook(c: HookConfig): Slot
{
  BuilderStage(c, HostStage(c, c.configured))
}

// An owned canonical observation obligation for a background job.
datatype Obligation = Obligation(owner: Owner, tool: nat)

// A deferred canonical observation registration recorded at OBSERVATION time.
datatype Deferred = Deferred(owner: Owner, job: nat, tool: nat)

// The runtime-committed tool-result handoff delivered to the commit authority.
// `carriesFact` is whether `output` carries a successful terminal record for the
// recorded job at the observed state.
datatype Handoff = Handoff(inv: nat, tool: nat, isError: bool, carriesFact: bool, owner: Owner)

datatype ExhaustionReason = NoExhaustion | Exhausted
datatype Phase = PhaseRunning | PhaseCompleted

// Bounded deferred-retention capacity (discovered production value 12) and the
// finite autonomous no-progress recovery budget for one episode.
const MAX_DEFERRED: nat := 12
const RECOVERY_BUDGET: nat := 2

datatype State = State(
  hook: HookConfig,
  owner: Owner,
  pending: map<nat, set<Deferred>>,   // registrations keyed by invocation identity
  owed: map<nat, Obligation>,         // outstanding owned obligations keyed by job
  settled: set<nat>,                  // discharged job ids
  consumed: set<nat>,                 // invocations already consumed (idempotence)
  registrations: nat,                 // number of accepted registrations
  exhaustion: ExhaustionReason,       // exhaustion reason, conserved until intervention
  recoveryBudget: nat,                // remaining autonomous no-progress budget
  completionRequested: bool,          // a valid completion request exists
  publications: nat,                  // at most one logical publication
  phase: Phase
)

datatype Event =
  | Register(inv: nat, d: Deferred)
  | Commit(h: Handoff)
  | Evict(inv: nat)
  | OwnerChange(o: Owner)
  | RequestCompletion
  | Publish(id: nat)
  | NoProgressCycle
  | Intervene

function EntriesFor(s: State, inv: nat): set<Deferred>
{
  if inv in s.pending then s.pending[inv] else {}
}

// Authentication: the committed part must come from the SAME declared tool that
// recorded the observation, carry no error classification, carry a successful
// terminal record for the SAME owned job, for the SAME current owner.
predicate Authenticates(s: State, h: Handoff, d: Deferred)
{
  d.tool == h.tool &&
  !h.isError &&
  h.carriesFact &&
  d.owner == s.owner &&
  h.owner == s.owner &&
  d.job in s.owed &&
  s.owed[d.job].owner == s.owner &&
  s.owed[d.job].tool == d.tool
}

function DischargedIn(s: State, h: Handoff): set<nat>
{
  set d | d in EntriesFor(s, h.inv) && Authenticates(s, h, d) :: d.job
}

function RegisterStep(s: State, inv: nat, d: Deferred): State
{
  if !(d.owner == s.owner && d.job in s.owed && s.owed[d.job].owner == s.owner && inv !in s.consumed) then s
  else
    var prior := if inv in s.pending then s.pending[inv] else {};
    s.(pending := s.pending[inv := prior + {d}], registrations := s.registrations + 1)
}

function CommitStep(s: State, h: Handoff): State
{
  if DeliveredHook(s.hook).Absent? then s
  else if h.inv in s.consumed then s
  else if h.inv !in s.pending then s
  else
    var dis := DischargedIn(s, h);
    s.(pending := s.pending - {h.inv},
      owed := s.owed - dis,
      settled := s.settled + dis,
      consumed := s.consumed + {h.inv})
}

function EvictStep(s: State, inv: nat): State
{
  if inv in s.pending then s.(pending := s.pending - {inv}) else s
}

function OwnerChangeStep(s: State, o: Owner): State
{
  if o == s.owner then s
  else s.(owner := o, pending := map[])
}

// L04 — a valid completion request is NOT itself progress and discharges
// nothing; it only records the request.
function RequestCompletionStep(s: State): State
{
  s.(completionRequested := true)
}

// L07 — at most one logical completion publication. Under all actual barrier
// predicates (no outstanding owned obligation), a requested episode publishes
// exactly once; publication never invents a request and never doubles.
function PublishStep(s: State, id: nat): State
{
  if !s.completionRequested then s
  else if |s.owed| > 0 then s
  else if s.publications > 0 then s
  else s.(publications := 1, phase := PhaseCompleted)
}

// L06 — an autonomous no-progress cycle spends one finite budget unit; it never
// resets or replenishes the budget. When the budget is exhausted the episode
// records truthful exhaustion rather than looping unboundedly.
function NoProgressStep(s: State): State
{
  if s.recoveryBudget > 0 then s.(recoveryBudget := s.recoveryBudget - 1)
  else if s.exhaustion == NoExhaustion then s.(exhaustion := Exhausted)
  else s
}

// L05 — a legitimate authorized intervention supersedes the exhaustion reason
// and starts a fresh finite budget; nothing else clears the reason.
function InterveneStep(s: State): State
{
  s.(exhaustion := NoExhaustion, recoveryBudget := RECOVERY_BUDGET)
}

function Step(s: State, e: Event): State
{
  match e
  case Register(inv, d) => RegisterStep(s, inv, d)
  case Commit(h) => CommitStep(s, h)
  case Evict(inv) => EvictStep(s, inv)
  case OwnerChange(o) => OwnerChangeStep(s, o)
  case RequestCompletion => RequestCompletionStep(s)
  case Publish(id) => PublishStep(s, id)
  case NoProgressCycle => NoProgressStep(s)
  case Intervene => InterveneStep(s)
}

// ---------------------------------------------------------------------------
// L01 — TRANSPORT / SETTLEMENT CORE
// ---------------------------------------------------------------------------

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

lemma L01_EligibleHandoffDischarges(s: State, h: Handoff, d: Deferred)
  requires DeliveredHook(s.hook).Present?
  requires h.inv in s.pending && d in s.pending[h.inv]
  requires h.inv !in s.consumed
  requires Authenticates(s, h, d)
  ensures d.job in CommitStep(s, h).settled
  ensures d.job !in CommitStep(s, h).owed
{
  assert d in EntriesFor(s, h.inv);
  assert d.job in DischargedIn(s, h);
}

// ---------------------------------------------------------------------------
// L03 — CONSUMPTION IDENTITY PRESERVATION AND IDEMPOTENCE
// ---------------------------------------------------------------------------

lemma L03_ConsumptionIdempotent(s: State, h: Handoff)
  ensures CommitStep(CommitStep(s, h), h) == CommitStep(s, h)
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.inv in s.consumed {
  } else if h.inv !in s.pending {
  } else {
    assert h.inv in CommitStep(s, h).consumed;
    assert CommitStep(s, h).hook == s.hook;
  }
}

lemma L03_ForeignOwnerNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires h.owner != s.owner || d.owner != s.owner
  ensures !Authenticates(s, h, d)
{
}

lemma L03_DischargedIdentityPreserved(s: State, h: Handoff)
  ensures forall j :: j in DischargedIn(s, h) ==>
    exists d :: d in EntriesFor(s, h.inv) && Authenticates(s, h, d) && d.job == j
{
}

// ---------------------------------------------------------------------------
// L08 — INVALID EVIDENCE CANNOT DISCHARGE; UNRELATED OBLIGATIONS CONSERVED
// ---------------------------------------------------------------------------

lemma L08_ErrorNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires h.isError
  ensures !Authenticates(s, h, d)
{
}

lemma L08_MissingFactNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires !h.carriesFact
  ensures !Authenticates(s, h, d)
{
}

lemma L08_ToolMismatchNotAuthenticated(s: State, h: Handoff, d: Deferred)
  requires d.tool != h.tool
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
  } else if h.inv in s.consumed {
  } else if h.inv !in s.pending {
  } else {
    assert job !in DischargedIn(s, h);
  }
}

// ---------------------------------------------------------------------------
// SAFETY INVARIANTS (over ALL admitted transitions, no fairness premise)
// ---------------------------------------------------------------------------

predicate Disjoint(s: State)
{
  forall j :: j in s.settled ==> j !in s.owed
}

predicate PendingOwned(s: State)
{
  forall inv :: inv in s.pending ==> forall d :: d in s.pending[inv] ==> d.owner == s.owner
}

lemma DisjointPreservedByCommit(s: State, h: Handoff)
  requires Disjoint(s)
  ensures Disjoint(CommitStep(s, h))
{
  if DeliveredHook(s.hook).Absent? {
  } else if h.inv in s.consumed {
  } else if h.inv !in s.pending {
  } else {
    var dis := DischargedIn(s, h);
    forall j | j in CommitStep(s, h).settled
      ensures j !in CommitStep(s, h).owed
    {
      if j in dis {
      } else {
      }
    }
  }
}

lemma PendingOwnedPreservedRegister(s: State, d: Deferred, inv: nat)
  requires PendingOwned(s)
  requires d.owner == s.owner && d.job in s.owed && s.owed[d.job].owner == s.owner && inv !in s.consumed
  ensures PendingOwned(RegisterStep(s, inv, d))
{
  var prior := if inv in s.pending then s.pending[inv] else {};
  forall i | i in RegisterStep(s, inv, d).pending
    ensures forall x :: x in RegisterStep(s, inv, d).pending[i] ==> x.owner == RegisterStep(s, inv, d).owner
  {
  }
}

lemma PendingOwnedPreservedCommit(s: State, h: Handoff)
  requires PendingOwned(s)
  ensures PendingOwned(CommitStep(s, h))
{
}

// ---------------------------------------------------------------------------
// L02 — BOUNDED EVICTION NEVER CREATES A DISCHARGE; CONSERVES THE OBLIGATION
// ---------------------------------------------------------------------------

lemma L02_EvictNeverDischarges(s: State, inv: nat)
  ensures EvictStep(s, inv).settled == s.settled
  ensures EvictStep(s, inv).owed == s.owed
{
}

lemma L02_EvictConservesObligation(s: State, inv: nat, job: nat)
  requires Disjoint(s)
  requires job in s.owed
  ensures job in EvictStep(s, inv).owed
  ensures job !in EvictStep(s, inv).settled
{
}

// Evicting the sole deferred registration leaves the obligation OWED (truthful
// unavailability of the deferred route), so no settlement is fabricated.
lemma L02_EvictSoleRouteRetainsObligation(s: State, inv: nat, d: Deferred)
  requires Disjoint(s)
  requires inv in s.pending && d in s.pending[inv]
  requires d.job in s.owed
  ensures d.job in EvictStep(s, inv).owed
  ensures d.job !in EvictStep(s, inv).settled
{
  L02_EvictConservesObligation(s, inv, d.job);
}

// ---------------------------------------------------------------------------
// L04 — STALE PREDECESSOR AUTHORITY FENCED; REQUEST IS NOT PROGRESS
// ---------------------------------------------------------------------------

lemma L04_OwnerChangeFencesPredecessor(s: State, o: Owner)
  requires o != s.owner
  ensures OwnerChangeStep(s, o).pending == map[]
  ensures OwnerChangeStep(s, o).owner == o
  ensures OwnerChangeStep(s, o).settled == s.settled
  ensures OwnerChangeStep(s, o).owed == s.owed
{
}

lemma L04_StalePredecessorCannotDischarge(s: State, h: Handoff)
  requires h.owner != s.owner
  ensures DischargedIn(s, h) == {}
{
}

lemma L04_StalePredecessorCommitDoesNotDischarge(s: State, h: Handoff)
  requires h.owner != s.owner
  ensures CommitStep(s, h).owed == s.owed
  ensures CommitStep(s, h).settled == s.settled
{
  L04_StalePredecessorCannotDischarge(s, h);
}

lemma L04_RequestIsNotProgress(s: State)
  ensures RequestCompletionStep(s).owed == s.owed
  ensures RequestCompletionStep(s).settled == s.settled
  ensures RequestCompletionStep(s).publications == s.publications
{
}

// ---------------------------------------------------------------------------
// L05 — EXHAUSTION REASON CONSERVED UNTIL AUTHORIZED INTERVENTION
// ---------------------------------------------------------------------------

lemma L05_RegisterConservesExhaustion(s: State, inv: nat, d: Deferred)
  ensures RegisterStep(s, inv, d).exhaustion == s.exhaustion
{
}

lemma L05_CommitConservesExhaustion(s: State, h: Handoff)
  ensures CommitStep(s, h).exhaustion == s.exhaustion
{
}

lemma L05_EvictConservesExhaustion(s: State, inv: nat)
  ensures EvictStep(s, inv).exhaustion == s.exhaustion
{
}

lemma L05_OwnerChangeConservesExhaustion(s: State, o: Owner)
  ensures OwnerChangeStep(s, o).exhaustion == s.exhaustion
{
}

lemma L05_RequestConservesExhaustion(s: State)
  ensures RequestCompletionStep(s).exhaustion == s.exhaustion
{
}

lemma L05_PublishConservesExhaustion(s: State, id: nat)
  ensures PublishStep(s, id).exhaustion == s.exhaustion
{
}

lemma L05_NoProgressNeverErasesExhaustion(s: State)
  requires s.exhaustion == Exhausted
  ensures NoProgressStep(s).exhaustion == Exhausted
{
}

// Only an explicit authorized intervention clears the exhaustion reason.
lemma L05_OnlyInterventionClearsExhaustion(s: State, e: Event)
  requires s.exhaustion == Exhausted
  requires !e.Intervene?
  ensures Step(s, e).exhaustion == Exhausted
{
  match e
  case Register(inv, d) => L05_RegisterConservesExhaustion(s, inv, d);
  case Commit(h) => L05_CommitConservesExhaustion(s, h);
  case Evict(inv) => L05_EvictConservesExhaustion(s, inv);
  case OwnerChange(o) => L05_OwnerChangeConservesExhaustion(s, o);
  case RequestCompletion => L05_RequestConservesExhaustion(s);
  case Publish(id) => L05_PublishConservesExhaustion(s, id);
  case NoProgressCycle => L05_NoProgressNeverErasesExhaustion(s);
  case Intervene =>
}

lemma L05_InterventionSupersedesExhaustion(s: State)
  ensures InterveneStep(s).exhaustion == NoExhaustion
  ensures InterveneStep(s).recoveryBudget == RECOVERY_BUDGET
{
}

// Resumable state stays truthful: exhaustion is not erased by ordinary pause.
lemma L05_PublishDoesNotFalselyCompleteWhileExhaustedObligated(s: State, id: nat)
  requires |s.owed| > 0
  ensures PublishStep(s, id).publications == s.publications
  ensures PublishStep(s, id).phase == s.phase
{
}

// ---------------------------------------------------------------------------
// L06 — FINITE RECOVERY BUDGET; REDUNDANT REGISTRATION DOES NOT REPLENISH
// ---------------------------------------------------------------------------

lemma L06_NoProgressDecreasesBudget(s: State)
  requires s.recoveryBudget > 0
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

lemma L06_RegistrationDoesNotReplenishBudget(s: State, inv: nat, d: Deferred)
  ensures RegisterStep(s, inv, d).recoveryBudget == s.recoveryBudget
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

// Bounded autonomous no-progress recovery: a finite episode that starts without
// exhaustion reaches truthful exhaustion after at most (budget + 1) autonomous
// no-progress cycles — no endless autonomous budget reset.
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

// ---------------------------------------------------------------------------
// L07 — AT MOST ONE LOGICAL COMPLETION; NO INVENTION OF REQUEST OR PUBLICATION
// ---------------------------------------------------------------------------

lemma L07_AtMostOnePublication(s: State, id: nat)
  requires s.publications <= 1
  ensures PublishStep(s, id).publications <= 1
{
}

lemma L07_NoInventionWithoutRequest(s: State, id: nat)
  requires !s.completionRequested
  ensures PublishStep(s, id).publications == s.publications
  ensures PublishStep(s, id).phase == s.phase
{
}

lemma L07_BlockedByOutstandingObligation(s: State, id: nat)
  requires |s.owed| > 0
  ensures PublishStep(s, id).publications == s.publications
{
}

lemma L07_PublishIdempotent(s: State, id: nat)
  ensures PublishStep(PublishStep(s, id), id).publications == PublishStep(s, id).publications
{
}

lemma L07_PublishRespectsRequestAndBarrier(s: State, id: nat)
  requires s.completionRequested
  requires |s.owed| == 0
  requires s.publications == 0
  ensures PublishStep(s, id).publications == 1
  ensures PublishStep(s, id).phase == PhaseCompleted
{
}

// ---------------------------------------------------------------------------
// REACHABILITY WITNESSES (non-vacuous; concrete states)
// ---------------------------------------------------------------------------

// Helper: the canonical initial state with one owned obligation for job 7.
function InitPendingJ(o: Owner, c: HookConfig): State
{
  State(c, o, map[10 := {Deferred(o, 7, 3)}], map[7 := Obligation(o, 3)],
    {}, {}, 1, NoExhaustion, RECOVERY_BUDGET, false, 0, PhaseRunning)
}

// Reachable initial pending-J, then a delivered eligible handoff settles J.
lemma Witness_PendingJ_ThenSettled()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, true) &&
    DeliveredHook(c).Present? &&
    (var s0 := InitPendingJ(o, c);
     var h := Handoff(10, 3, false, true, o);
     var s1 := CommitStep(s0, h);
     7 in s1.settled && 7 !in s1.owed)
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o, c);
  var h := Handoff(10, 3, false, true, o);
  var s1 := CommitStep(s0, h);
  assert DeliveredHook(c).Present?;
  assert 7 in s1.settled && 7 !in s1.owed;
}

// Missing-delivery path: a dropped forwarding stage (builder off) leaves the
// obligation owed and unsettled (the pre-repair dropout remains reachable).
lemma Witness_MissingDelivery_RetainsObligation()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, false) &&
    DeliveredHook(c).Absent? &&
    (var s0 := InitPendingJ(o, c);
     var h := Handoff(10, 3, false, true, o);
     var s1 := CommitStep(s0, h);
     7 in s1.owed && 7 !in s1.settled)
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, false);
  var s0 := InitPendingJ(o, c);
  var h := Handoff(10, 3, false, true, o);
  var s1 := CommitStep(s0, h);
  assert DeliveredHook(c).Absent?;
  assert 7 in s1.owed && 7 !in s1.settled;
}

// Idempotence witness: consuming the same invocation twice settles exactly once.
lemma Witness_RepeatedConsumption_SettlesOnce()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, true) &&
    (var s0 := InitPendingJ(o, c);
     var h := Handoff(10, 3, false, true, o);
     CommitStep(CommitStep(s0, h), h) == CommitStep(s0, h))
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o, c);
  var h := Handoff(10, 3, false, true, o);
  L03_ConsumptionIdempotent(s0, h);
}

// L02 witness: evicting the only deferred registration retains the obligation.
lemma Witness_EvictionRetainsObligation()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, true) &&
    (var s0 := InitPendingJ(o, c);
     var s1 := EvictStep(s0, 10);
     7 in s1.owed && 7 !in s1.settled && 10 !in s1.pending)
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o, c);
  var s1 := EvictStep(s0, 10);
  assert 7 in s1.owed && 7 !in s1.settled && 10 !in s1.pending;
}

// L06 witness: bounded autonomous no-progress recovery reaches truthful
// exhaustion after at most (budget + 1) cycles.
lemma Witness_ExhaustedRecoveryReachable()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, true) &&
    (var s0 := InitPendingJ(o, c);
     NoProgressN(s0, RECOVERY_BUDGET + 1).exhaustion == Exhausted &&
     NoProgressN(s0, RECOVERY_BUDGET + 1).recoveryBudget == 0)
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o, c);
  L06_BoundedAutonomousNoProgress(s0, RECOVERY_BUDGET + 1);
  assert NoProgressN(s0, RECOVERY_BUDGET + 1).exhaustion == Exhausted;
  assert NoProgressN(s0, RECOVERY_BUDGET + 1).recoveryBudget == 0;
}

// L07 witness: an eligible requested episode with no outstanding obligation
// publishes exactly once.
lemma Witness_CompletionPublicationReachable()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, true) &&
    (var s0 := InitPendingJ(o, c);
     var s1 := CommitStep(s0, Handoff(10, 3, false, true, o));
     var s2 := RequestCompletionStep(s1);
     var s3 := PublishStep(s2, 5);
     s3.publications == 1 && s3.phase == PhaseCompleted && |s3.owed| == 0)
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o, c);
  var s1 := CommitStep(s0, Handoff(10, 3, false, true, o));
  assert |s1.owed| == 0;
  var s2 := RequestCompletionStep(s1);
  var s3 := PublishStep(s2, 5);
  assert s3.publications == 1 && s3.phase == PhaseCompleted;
}

// L07 witness: publication is blocked while an obligation remains owed.
lemma Witness_CompletionHeldByOutstandingObligation()
  ensures exists o: Owner, c: HookConfig ::
    o == Owner(1, 2, 0, 0) &&
    c == HookConfig(Present(99), true, true) &&
    (var s0 := InitPendingJ(o, c);
     var s1 := RequestCompletionStep(s0);
     var s2 := PublishStep(s1, 5);
     s2.publications == 0 && |s2.owed| == 1)
{
  var o := Owner(1, 2, 0, 0);
  var c := HookConfig(Present(99), true, true);
  var s0 := InitPendingJ(o, c);
  var s1 := RequestCompletionStep(s0);
  var s2 := PublishStep(s1, 5);
  assert s2.publications == 0 && |s2.owed| == 1;
}

