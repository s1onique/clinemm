// ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01
//
// SCOPED SUCCESSOR DELTA over `sdt06c2.storage-identity.dfy`. It narrows the
// receiving/publication relation in THREE ways only:
//   R2  ACTUAL dispatch history is distinguished from the MODEL-VISIBLE counter
//       that is suppressed on authority loss, and the latch is proved permanent
//       (no follow-on dispatch, no revival after a healthy later observation);
//   R1  storage admission requires COMPLETE observation of the required
//       effective storage components (including the loose-object class);
//   R4  a bounded observation that exceeds the per-directory cap or the
//       pass-wide budget is REFUSED rather than silently truncated.
//
// Model premises are premises about OBSERVATIONS (finite, truthful); nothing
// here claims to prove OS or Git internals.
include "sdt06c2.storage-identity.dfy"

// ---------------------------------------------------------------------------
// R2 — actual dispatch history vs the model-visible counter
// ---------------------------------------------------------------------------

// The ACTUAL number of runner invocations performed. Not suppressed by loss.
function ActualDispatched(r: Receiving): nat {
  Dispatched(r)
}

// The model-visible invocation counter. Suppressed by a latched loss.
function ReportedCounter(r: Receiving): nat {
  ReportedInvocations(r)
}

// Publication: the underlying kernel dispatch history is NOT erased by a
// suppressed publication, while the published counter IS.
function PublishedActual(r: Receiving, a: PubAuth): nat {
  Dispatched(r)
}

function PublishedCounter(r: Receiving, a: PubAuth): nat {
  if PublishPermittedC2(a) then ReportedInvocations(r) else 0
}

// An authority loss observed after earlier allowed execution: the actual
// dispatch history survives and the reported counter is suppressed. This is
// exactly the property the C2 `dispatch=` field conflated.
lemma R2_LossSuppressesCounterNotHistory(r: Receiving)
  requires r.lost && r.operandAdmitted && r.perimeterAdmitted && r.requestedInvocations > 0
  ensures ReportedCounter(r) == 0
  ensures ActualDispatched(r) > 0
{
}

lemma R2_UnadmittedPerimeterDispatchesNothing(r: Receiving)
  requires !r.perimeterAdmitted
  ensures ActualDispatched(r) == 0
  ensures ReportedCounter(r) == 0
{
}

// Outer publication loss: the kernel really did dispatch, the final result
// reports neither the counter nor a follow-on dispatch permission.
lemma R2_OuterPublicationLossSuppressesCounterNotHistory(r: Receiving, a: PubAuth)
  requires !PublishPermittedC2(a) && Dispatched(r) > 0
  ensures PublishedCounter(r, a) == 0
  ensures PublishedActual(r, a) == Dispatched(r)
  ensures PublishedActual(r, a) > 0
{
}

// ---------------------------------------------------------------------------
// R2 — the LATCH is permanent over a finite observation sequence
// ---------------------------------------------------------------------------

datatype LatchState = LatchState(latched: bool, actualDispatches: nat)

datatype ObsEvent = ObsHealthy | ObsLoss | ObsDispatch

function Step(s: LatchState, e: ObsEvent): LatchState {
  if s.latched then s
  else if e.ObsLoss? then LatchState(true, s.actualDispatches)
  else if e.ObsDispatch? then LatchState(false, s.actualDispatches + 1)
  else s
}

function Run(s: LatchState, events: seq<ObsEvent>): LatchState
  decreases |events|
{
  if |events| == 0 then s else Run(Step(s, events[0]), events[1..])
}

function ReportedOf(s: LatchState): nat {
  if s.latched then 0 else s.actualDispatches
}

lemma Step_WhenLatched(s: LatchState, e: ObsEvent)
  requires s.latched
  ensures Step(s, e) == s
{
}

lemma Run_LatchedIsAbsorbing(s: LatchState, events: seq<ObsEvent>)
  requires s.latched
  ensures Run(s, events) == s
  decreases |events|
{
  if |events| != 0 {
    Step_WhenLatched(s, events[0]);
    Run_LatchedIsAbsorbing(s, events[1..]);
  }
}

lemma Run_Compose(s: LatchState, first: seq<ObsEvent>, second: seq<ObsEvent>)
  ensures Run(s, first + second) == Run(Run(s, first), second)
  decreases |first|
{
  if |first| == 0 {
    assert first == [];
    assert first + second == second;
    assert Run(s, first) == s;
    assert Run(s, second) == Run(Run(s, first), second);
  } else {
    var head := first[0];
    var rest := first[1..];
    assert first == [head] + rest;
    assert first + second == [head] + (rest + second);
    assert ([head] + (rest + second))[0] == head;
    assert ([head] + (rest + second))[1..] == rest + second;
    assert Run(s, first + second) == Run(Step(s, head), rest + second);
    assert Run(s, first) == Run(Step(s, head), rest);
    Run_Compose(Step(s, head), rest, second);
  }
}

lemma Run_LossLatches(s: LatchState, events: seq<ObsEvent>, at: nat)
  requires at < |events| && events[at].ObsLoss?
  ensures Run(s, events).latched
  decreases at
{
  if at == 0 {
    assert Step(s, events[0]).latched;
    Run_LatchedIsAbsorbing(Step(s, events[0]), events[1..]);
  } else {
    assert Run(s, events) == Run(Step(s, events[0]), events[1..]);
    Run_LossLatches(Step(s, events[0]), events[1..], at - 1);
  }
}

// NO follow-on dispatch and NO revival, whatever the later observation is —
// including a genuinely healthy observation ("recovery"). The whole retained
// state after a loss is immutable forever.
lemma R2_NoFollowOnDispatchOrRevivalAfterLoss(s: LatchState, events: seq<ObsEvent>, at: nat, later: seq<ObsEvent>)
  requires at < |events| && events[at].ObsLoss?
  ensures Run(s, events + later) == Run(s, events)
  ensures Run(s, events + later).latched
  ensures ReportedOf(Run(s, events + later)) == 0
  ensures Run(s, events + later).actualDispatches == Run(s, events).actualDispatches
{
  Run_LossLatches(s, events, at);
  Run_Compose(s, events, later);
  Run_LatchedIsAbsorbing(Run(s, events), later);
}

// ---------------------------------------------------------------------------
// R1 / R4 — bounded, COMPLETE storage admission
// ---------------------------------------------------------------------------

datatype StorageObservation = StorageObservation(
  requiredComponents: nat,    // effective storage components Git actually reads
  observedComponents: nat,    // components admitted by non-following observation
  entryCap: nat,              // host-owned per-directory observation bound
  maxDirectoryEntries: nat,   // largest number of entries examined in one directory
  examinedEntries: nat,       // entries examined across the whole pass
  aggregateBudget: nat,       // host-owned pass-wide observation budget
  supportedKind: bool         // every required observation was representable and of the expected kind
)

// A bounded observation never examines more than its per-directory cap or its
// pass-wide budget.
function BoundedObservation(o: StorageObservation): bool {
  o.maxDirectoryEntries <= o.entryCap && o.examinedEntries <= o.aggregateBudget
}

// Admission requires COMPLETE observation of the required components, a
// supported kind for every required observation, and a bounded pass.
function StorageAdmitted(o: StorageObservation): bool {
  o.supportedKind &&
  o.observedComponents == o.requiredComponents &&
  BoundedObservation(o)
}

lemma R1_IncompleteObservationRefuses(o: StorageObservation)
  requires o.observedComponents < o.requiredComponents
  ensures !StorageAdmitted(o)
{
}

lemma R1_LooseObjectClassIncompleteRefuses(requiredLoose: nat, observedLoose: nat, requiredOther: nat, observedOther: nat, cap: nat, maxDir: nat, examined: nat, budget: nat)
  requires requiredLoose > 0 && observedLoose < requiredLoose && observedOther == requiredOther
  ensures !StorageAdmitted(StorageObservation(
    requiredLoose + requiredOther, observedLoose + observedOther, cap, maxDir, examined, budget, true))
{
}

lemma R1_UnsupportedKindRefuses(o: StorageObservation)
  requires !o.supportedKind
  ensures !StorageAdmitted(o)
{
}

lemma R4_OverCapRefuses(o: StorageObservation)
  requires o.maxDirectoryEntries > o.entryCap
  ensures !StorageAdmitted(o)
{
}

lemma R4_OverBudgetRefuses(o: StorageObservation)
  requires o.examinedEntries > o.aggregateBudget
  ensures !StorageAdmitted(o)
{
}

lemma R4_ExactFitAdmits(cap: nat, required: nat, budget: nat)
  requires required <= cap && required <= budget
  ensures StorageAdmitted(StorageObservation(required, required, cap, required, required, budget, true))
{
}

// A layout that fails admission is refused BEFORE any native dispatch.
function StorageBoundReceiving(
  o: StorageObservation,
  operandAdmitted: bool,
  requestedInvocations: nat,
  requestedRows: nat,
  streamAdmitted: bool,
  scopeExhausted: bool,
  cancelled: bool,
  lost: bool
): Receiving {
  if StorageAdmitted(o) then
    Receiving(operandAdmitted, true, requestedInvocations, requestedRows, streamAdmitted, scopeExhausted, cancelled, lost)
  else
    Receiving(operandAdmitted, false, requestedInvocations, requestedRows, streamAdmitted, scopeExhausted, cancelled, lost)
}

lemma R1R4_FailedStorageAdmissionNeverDispatches(
  o: StorageObservation,
  operandAdmitted: bool,
  requestedInvocations: nat,
  requestedRows: nat,
  streamAdmitted: bool,
  scopeExhausted: bool,
  cancelled: bool,
  lost: bool)
  requires !StorageAdmitted(o)
  ensures ActualDispatched(StorageBoundReceiving(o, operandAdmitted, requestedInvocations, requestedRows, streamAdmitted, scopeExhausted, cancelled, lost)) == 0
  ensures ReportedCounter(StorageBoundReceiving(o, operandAdmitted, requestedInvocations, requestedRows, streamAdmitted, scopeExhausted, cancelled, lost)) == 0
{
  var r := StorageBoundReceiving(o, operandAdmitted, requestedInvocations, requestedRows,
    streamAdmitted, scopeExhausted, cancelled, lost);
  assert !r.perimeterAdmitted;
}

// With an admitted operand and no latched stop, an unadmitted storage perimeter
// is reported as `out_of_scope` — the existing truthful typed refusal.
lemma R1R4_FailedStorageAdmissionReason(
  o: StorageObservation,
  requestedInvocations: nat,
  requestedRows: nat,
  streamAdmitted: bool,
  scopeExhausted: bool)
  requires !StorageAdmitted(o)
  ensures ReceivingReason(StorageBoundReceiving(o, true, requestedInvocations, requestedRows, streamAdmitted, scopeExhausted, false, false)) == "out_of_scope"
  ensures ReceivingStatus(StorageBoundReceiving(o, true, requestedInvocations, requestedRows, streamAdmitted, scopeExhausted, false, false)) == "refused"
{
}

// ---------------------------------------------------------------------------
// F6 — envelope with SEPARATE actual/reported columns
// ---------------------------------------------------------------------------

datatype EnvelopeRow2 = EnvelopeRow2(
  status: string,
  reason: string,
  rows: nat,
  head: bool,
  complete: bool,
  actual: nat,
  reported: nat
)

// `kernelActual` is the ACTUAL dispatch history the kernel already performed
// before the host-owned output ceiling is applied at the FINAL boundary.
function EnvelopeResult2(b: nat, cap: nat, minEnv: nat, baseRows: nat, kernelActual: nat): EnvelopeRow2 {
  if cap < minEnv then
    EnvelopeRow2("refused", "request_invalid", 0, false, false, kernelActual, 0)
  else if b <= cap then
    EnvelopeRow2("complete", "none", baseRows, true, true, kernelActual, kernelActual)
  else
    EnvelopeRow2("truncated", "none", if baseRows > 0 then baseRows - 1 else 0, true, false, kernelActual, kernelActual)
}

lemma F6_InfeasibleCapReportsNoCounter(cap: nat, minEnv: nat, b: nat, baseRows: nat, kernelActual: nat)
  requires cap < minEnv
  ensures EnvelopeResult2(b, cap, minEnv, baseRows, kernelActual).reported == 0
  ensures EnvelopeResult2(b, cap, minEnv, baseRows, kernelActual).status == "refused"
{
}
