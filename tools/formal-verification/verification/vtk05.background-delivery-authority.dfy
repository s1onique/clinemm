// ACT-CLINEMM-VTK-05-BACKGROUND-DELIVERY-AUTHORITY-FORMALIZATION-01
//
// THE BACKGROUND DELIVERY AUTHORITY, AS A DETERMINISTIC STATE MACHINE.
//
// This model is the ABSTRACTION of the authority that production already
// implements in
//   apps/vscode/src/sdk/background-notify-coordinator.ts
//   apps/vscode/src/sdk/host-owned-job-observation-delivery.ts
//   apps/vscode/src/sdk/command-status-tool.ts            (explicit observation)
//   apps/vscode/src/sdk/SdkController.ts                  (terminal wake)
// and it is written INDEPENDENTLY of those implementations: the properties
// below state what MUST hold, not what the code happens to do.
//
// The correspondence obligation (which production observable is which abstract
// set) is discharged by the executed differential in
//   tools/formal-verification/verification/vtk05.correspondence.ts
// and by the gate
//   tools/formal-verification/gate/vtk05-qualify.ts
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// There is no `assume`, no `{:axiom}`, no `{:verify false}` and no bodyless
// declaration in this closure; the gate audits that mechanically.

// ---------------------------------------------------------------- identifiers

/**
 * Ownership scope. Production carries a `(sessionId, taskId)` triple; the TASK
 * identity is what decides ownership, and `epoch` models the runtime epoch the
 * scope is currently in, so a stale-epoch event is a foreign event (BD06).
 */
datatype Scope = Scope(owner: int, epoch: int)

type JobId = int
type AuthId = int

// -------------------------------------------------------------------- events

/**
 * The legal external events of the authority. Every event carries the scope it
 * CLAIMS to act for; an event whose scope is not the current one is rejected
 * without mutating anything (BD06).
 *
 * Events that report an EXTERNAL EFFECT (`DeliveryCommitted`,
 * `ObservationAcknowledged`, `CompletionCommitted`, `WakeDispatched`) are
 * supplied by the host adapter, which is the only party able to observe that
 * the effect happened. The decision core never invents such an outcome.
 */
datatype Event =
  | TerminalResultAdmitted(scope: Scope, job: JobId)
  | DeliveryReserved(scope: Scope, job: JobId)
  | DeliveryCommitted(scope: Scope, job: JobId)
  | DeliveryFailed(scope: Scope, job: JobId)
  | ExplicitObservationCommitted(scope: Scope, job: JobId)
  | ObservationAcknowledged(scope: Scope, job: JobId)
  | ObligationRetired(scope: Scope, job: JobId)
  | WakeRequested(scope: Scope, job: JobId)
  | WakeDispatched(scope: Scope, job: JobId)
  | WakeRetired(scope: Scope, job: JobId)
  | CompletionAuthorized(scope: Scope, auth: AuthId)
  | CompletionCommitted(scope: Scope, auth: AuthId)
  | CompletionFailed(scope: Scope, auth: AuthId)
  | TaskCancelled(scope: Scope)
  | StateRestored(scope: Scope, jobs: set<JobId>)

// --------------------------------------------------------------------- state

/**
 * The abstract authority state.
 *
 *   admitted         every terminal-result identity the authority admitted
 *   pending          admitted, owed to the conversation, not in flight
 *   inflight         a delivery is RESERVED for this identity
 *   settled          released by authorized settlement
 *   retired          released by authorized retirement WITHOUT delivery
 *   observed         an authoritative observation COMMITTED for this identity
 *   wakeReasons      identities that currently justify a background wake
 *   wakeDispatched   wake reasons handed to the host transport
 *   auths            issued logical completion authorizations
 *   committedAuths   completion authorizations that produced a publication
 *   cancelled        the scope was explicitly cancelled
 *
 * `pending`, `inflight`, `settled` and `retired` are the four logical
 * dispositions of an admitted identity; they partition `admitted` (BD02).
 */
datatype State = State(
  scope: Scope,
  admitted: set<JobId>,
  pending: set<JobId>,
  inflight: set<JobId>,
  settled: set<JobId>,
  retired: set<JobId>,
  observed: set<JobId>,
  wakeReasons: set<JobId>,
  wakeDispatched: set<JobId>,
  auths: set<AuthId>,
  committedAuths: set<AuthId>,
  cancelled: bool
)

function Init(scope: Scope): State {
  State(scope, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, false)
}

// --------------------------------------------------------------- transitions

/**
 * BD01 — UNIQUE LOGICAL OBLIGATION. Re-admitting an already admitted identity
 * is a NO-OP, so duplicate terminal notifications cannot create a second
 * logical obligation. A genuinely new revision of the same command is a
 * distinct `JobId`: identity, never adjacency or output text, distinguishes them.
 */
function Admit(s: State, j: JobId): State {
  if j in s.admitted || s.cancelled then
    s
  else
    s.(admitted := s.admitted + {j}, pending := s.pending + {j})
}

/** A delivery reservation is NOT committed observation: the identity stays in flight. */
function Reserve(s: State, j: JobId): State {
  if j in s.pending then
    s.(pending := s.pending - {j}, inflight := s.inflight + {j})
  else
    s
}

/** The host reports that the request carrying this identity was actually dispatched. */
function CommitDelivery(s: State, j: JobId): State {
  if j in s.inflight then
    s.(observed := s.observed + {j})
  else
    s
}

/**
 * BD10 — FAILURE AND RETRY CONSERVATION. A failed attempt returns the identity
 * to `pending` (recoverable) and never records a committed observation; its
 * unconsumed wake reservation is dropped so a retry re-derives authority.
 *
 * An identity whose observation was already committed may not "fail" back to
 * pending: that would let a stale attempt re-open settled evidence.
 */
function FailDelivery(s: State, j: JobId): State {
  if j in s.inflight && j !in s.observed then
    s.(inflight := s.inflight - {j}, pending := s.pending + {j}, wakeDispatched := s.wakeDispatched - {j})
  else
    s
}

/**
 * BD09 — OBSERVATION-PATH CONVERGENCE. An explicit observation (production:
 * `command_status` returning the terminal snapshot, which consumes the
 * obligation directly) is sufficient for settlement and settles immediately.
 * The asynchronous delivery path must then reconcile against the SAME identity
 * and become a no-op.
 */
function ExplicitObserve(s: State, j: JobId): State {
  if j in s.pending || j in s.inflight then
    s.(pending := s.pending - {j}, inflight := s.inflight - {j}, settled := s.settled + {j},
      observed := s.observed + {j}, wakeReasons := s.wakeReasons - {j}, wakeDispatched := s.wakeDispatched - {j})
  else
    s
}

/**
 * BD03 — SETTLEMENT SOUNDNESS. Settlement of the asynchronous path requires an
 * AUTHORITATIVE OBSERVATION to have been committed for the SAME identity while
 * it is in flight. A reservation alone, or an acknowledgement naming an
 * identity that never reached the commitment boundary, settles nothing.
 */
function Acknowledge(s: State, j: JobId): State {
  if j in s.inflight && j in s.observed then
    s.(inflight := s.inflight - {j}, settled := s.settled + {j}, wakeReasons := s.wakeReasons - {j},
      wakeDispatched := s.wakeDispatched - {j})
  else
    s
}

/**
 * Authorized retirement WITHOUT delivery (explicit abandonment). It is a
 * SEPARATE disposition from settlement and can never be relabelled as one: an
 * identity whose observation was committed is settled, not retired.
 */
function Retire(s: State, j: JobId): State {
  if (j in s.pending || j in s.inflight) && j !in s.observed then
    s.(pending := s.pending - {j}, inflight := s.inflight - {j}, retired := s.retired + {j},
      wakeReasons := s.wakeReasons - {j}, wakeDispatched := s.wakeDispatched - {j})
  else
    s
}

/**
 * BD05 — WAKE JUSTIFICATION. A wake reason may only be derived from an
 * OUTSTANDING (pending or in-flight) obligation. A settled or retired
 * obligation can never authorize a background continuation.
 */
function RequestWake(s: State, j: JobId): State {
  if j in s.pending || j in s.inflight then
    s.(wakeReasons := s.wakeReasons + {j})
  else
    s
}

/** Handing a wake to the host transport consumes no obligation and settles nothing. */
function DispatchWake(s: State, j: JobId): State {
  if j in s.wakeReasons then
    s.(wakeDispatched := s.wakeDispatched + {j})
  else
    s
}

/**
 * Retiring ONE reason must not erase the other reasons of a batched wake: only
 * the named identity's authority is withdrawn.
 */
function RetireWake(s: State, j: JobId): State {
  if j in s.wakeReasons then
    s.(wakeReasons := s.wakeReasons - {j}, wakeDispatched := s.wakeDispatched - {j})
  else
    s
}

/** A logical completion authorization. Re-authorizing the same identity is a no-op. */
function AuthorizeCompletion(s: State, a: AuthId): State {
  s.(auths := s.auths + {a})
}

/**
 * BD07 / BD08 — COMPLETION PUBLICATION CONSERVATION AND DELIVERY INTERACTION.
 *
 * Publication requires an issued authorization, is at most once per
 * authorization, and may not silently discard a delivery obligation. The
 * incumbent policy is the completion BARRIER: publication only when nothing is
 * pending or in flight. The other policies the ACT allows (defer, or preserve
 * through an authorized post-completion channel) refine the same conservation
 * obligation; selecting among them is a production decision, not a proof one.
 *
 * A cancelled scope publishes nothing.
 */
function CommitCompletion(s: State, a: AuthId): State {
  if a in s.auths && a !in s.committedAuths && s.pending == {} && s.inflight == {} && !s.cancelled then
    s.(committedAuths := s.committedAuths + {a})
  else
    s
}

/** A failed publication attempt must never appear as a committed publication (BD10). */
function FailCompletion(s: State, a: AuthId): State {
  s
}

/**
 * B18 — CANCELLATION AND SCOPE DISPOSAL. Cancellation gives EVERY outstanding
 * identity an EXPLICIT disposition: an identity whose observation was already
 * committed is settled, an unobserved one is retired. Nothing is silently lost
 * and no wake authority survives.
 */
function CancelScope(s: State): State {
  s.(pending := {}, inflight := {},
    settled := s.settled + ((s.pending + s.inflight) * s.observed),
    retired := s.retired + ((s.pending + s.inflight) - s.observed),
    wakeReasons := {}, wakeDispatched := {}, cancelled := true)
}

/**
 * BD11 — PRESENTATION NON-AUTHORITY. Restoring a scope from retained history
 * may only re-admit identities; it can never mint completion authority and can
 * never manufacture an observation, a settlement or a wake reason.
 */
function Restore(s: State, jobs: set<JobId>): State {
  if s.cancelled then
    s
  else
    s.(admitted := s.admitted + jobs, pending := s.pending + (jobs - s.admitted))
}

// ------------------------------------------------------------------ the step

function Step(s: State, e: Event): State {
  if e.scope != s.scope then
    s
  else
    match e
      case TerminalResultAdmitted(_, j) => Admit(s, j)
      case DeliveryReserved(_, j) => Reserve(s, j)
      case DeliveryCommitted(_, j) => CommitDelivery(s, j)
      case DeliveryFailed(_, j) => FailDelivery(s, j)
      case ExplicitObservationCommitted(_, j) => ExplicitObserve(s, j)
      case ObservationAcknowledged(_, j) => Acknowledge(s, j)
      case ObligationRetired(_, j) => Retire(s, j)
      case WakeRequested(_, j) => RequestWake(s, j)
      case WakeDispatched(_, j) => DispatchWake(s, j)
      case WakeRetired(_, j) => RetireWake(s, j)
      case CompletionAuthorized(_, a) => AuthorizeCompletion(s, a)
      case CompletionCommitted(_, a) => CommitCompletion(s, a)
      case CompletionFailed(_, a) => FailCompletion(s, a)
      case TaskCancelled(_) => CancelScope(s)
      case StateRestored(_, jobs) => Restore(s, jobs)
}

/** The authority state after an arbitrary finite trace. */
function Run(s: State, trace: seq<Event>): State
  decreases |trace|
{
  if |trace| == 0 then
    s
  else
    Run(Step(s, trace[0]), trace[1..])
}

// ---------------------------------------------------------------- invariants

predicate Disjoint4(a: set<JobId>, b: set<JobId>, c: set<JobId>, d: set<JobId>) {
  a !! b && a !! c && a !! d && b !! c && b !! d && c !! d
}

/**
 * THE SAFETY INVARIANTS.
 *
 * BD02 conservation + pairwise disjointness of the four dispositions
 * BD03 settlement soundness (settlement needs committed observation; retirement
 *      is not delivery and never overlaps a committed observation)
 * BD05 wake justification (a reason is always an outstanding obligation; a
 *      dispatched wake is always a current reason)
 * BD07 completion publication conservation (publication implies authorization)
 * BD08/B18 cancellation leaves nothing outstanding and no wake authority
 */
predicate Invariant(s: State) {
  && s.admitted == s.pending + s.inflight + s.settled + s.retired
  && Disjoint4(s.pending, s.inflight, s.settled, s.retired)
  && s.settled <= s.observed
  && s.retired !! s.observed
  && s.wakeReasons <= s.pending + s.inflight
  && s.wakeDispatched <= s.wakeReasons
  && s.committedAuths <= s.auths
  && (s.cancelled ==> (s.pending == {} && s.inflight == {} && s.wakeReasons == {} && s.wakeDispatched == {}))
}

/**
 * The CONDITIONAL PROGRESS measure: the number of unresolved delivery
 * obligations. Progress transitions strictly decrease it; legitimate stuttering
 * (wake bookkeeping, duplicate events, completion bookkeeping) does not, which
 * is exactly why safety alone cannot imply liveness (see the W5.3 witness).
 */
function Unresolved(s: State): int {
  |s.pending| + |s.inflight|
}

// -------------------------------------------------------------- set utilities

lemma NotInUnionStaysOut(a: set<JobId>, b: set<JobId>, x: JobId)
  requires x !in a + b
  ensures x !in a && x !in b
{
}

lemma PendingUnionConserved(s: State, j: JobId)
  requires Invariant(s) && j in s.pending
  ensures (s.pending - {j}) + (s.inflight + {j}) == s.pending + s.inflight
{
  assert s.pending - {j} + (s.inflight + {j}) == (s.pending - {j} + s.inflight) + {j};
  assert s.pending - {j} + {j} == s.pending;
}

lemma InflightUnionConserved(s: State, j: JobId)
  requires Invariant(s) && j in s.inflight
  ensures (s.inflight - {j}) + (s.pending + {j}) == s.pending + s.inflight
{
  assert (s.inflight - {j}) + (s.pending + {j}) == (s.inflight - {j} + s.pending) + {j};
  assert s.inflight - {j} + {j} == s.inflight;
}

// ------------------------------------------------------------------- proofs

lemma InitEstablishesInvariant(sc: Scope)
  ensures Invariant(Init(sc))
{
}

lemma AdmitPreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(Admit(s, j))
{
  if j in s.admitted {
  } else {
    assert j !in s.pending;
    assert j !in s.inflight;
    assert j !in s.settled;
    assert j !in s.retired;
    assert j !in s.wakeReasons;
    assert j !in s.wakeDispatched;
    assert s.admitted + {j} == (s.pending + {j}) + s.inflight + s.settled + s.retired;
    assert Disjoint4(s.pending + {j}, s.inflight, s.settled, s.retired);
    assert s.wakeReasons <= (s.pending + {j}) + s.inflight;
  }
}

lemma ReservePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(Reserve(s, j))
{
  if j in s.pending {
    assert j !in s.inflight;
    assert j !in s.settled;
    assert j !in s.retired;
    PendingUnionConserved(s, j);
    assert s.admitted == (s.pending - {j}) + (s.inflight + {j}) + s.settled + s.retired;
    assert Disjoint4(s.pending - {j}, s.inflight + {j}, s.settled, s.retired);
    assert s.wakeReasons <= (s.pending - {j}) + (s.inflight + {j});
    assert s.wakeDispatched <= s.wakeReasons;
  }
}

lemma CommitDeliveryPreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(CommitDelivery(s, j))
{
}

lemma FailDeliveryPreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(FailDelivery(s, j))
{
  if j in s.inflight && j !in s.observed {
    assert j !in s.pending;
    assert j !in s.settled;
    assert j !in s.retired;
    InflightUnionConserved(s, j);
    assert s.admitted == (s.pending + {j}) + (s.inflight - {j}) + s.settled + s.retired;
    assert Disjoint4(s.pending + {j}, s.inflight - {j}, s.settled, s.retired);
    assert s.wakeReasons <= (s.pending + {j}) + (s.inflight - {j});
    assert s.wakeDispatched - {j} <= s.wakeReasons;
  }
}

lemma ExplicitObservePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(ExplicitObserve(s, j))
{
  if j in s.pending || j in s.inflight {
    assert j !in s.settled;
    assert j !in s.retired;
    var p := s.pending - {j};
    var f := s.inflight - {j};
    var st := s.settled + {j};
    assert p + f + st + s.retired == s.pending + s.inflight + s.settled + s.retired;
    assert Disjoint4(p, f, st, s.retired);
    assert st <= s.observed + {j};
    assert s.retired !! (s.observed + {j});
    assert s.wakeReasons - {j} <= p + f;
    assert s.wakeDispatched - {j} <= s.wakeReasons - {j};
  }
}

lemma AcknowledgePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(Acknowledge(s, j))
{
  if j in s.inflight && j in s.observed {
    assert j !in s.pending;
    assert j !in s.settled;
    assert j !in s.retired;
    assert s.pending + (s.inflight - {j}) + (s.settled + {j}) + s.retired
      == s.pending + s.inflight + s.settled + s.retired;
    assert Disjoint4(s.pending, s.inflight - {j}, s.settled + {j}, s.retired);
    assert s.settled + {j} <= s.observed;
    assert s.wakeReasons - {j} <= s.pending + (s.inflight - {j});
    assert s.wakeDispatched - {j} <= s.wakeReasons - {j};
  }
}

lemma RequestWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(RequestWake(s, j))
{
  if j in s.pending || j in s.inflight {
    assert s.wakeReasons + {j} <= s.pending + s.inflight;
    assert s.wakeDispatched <= s.wakeReasons + {j};
  }
}

lemma DispatchWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(DispatchWake(s, j))
{
  if j in s.wakeReasons {
    assert s.wakeDispatched + {j} <= s.wakeReasons;
  }
}

lemma RetireWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(RetireWake(s, j))
{
  if j in s.wakeReasons {
    assert s.wakeReasons - {j} <= s.pending + s.inflight;
    assert s.wakeDispatched - {j} <= s.wakeReasons - {j};
  }
}

lemma AuthorizeCompletionPreserves(s: State, a: AuthId)
  requires Invariant(s)
  ensures Invariant(AuthorizeCompletion(s, a))
{
}

lemma CommitCompletionPreserves(s: State, a: AuthId)
  requires Invariant(s)
  ensures Invariant(CommitCompletion(s, a))
{
  if a in s.auths && a !in s.committedAuths && s.pending == {} && s.inflight == {} && !s.cancelled {
    assert s.committedAuths + {a} <= s.auths;
  }
}

lemma FailCompletionPreserves(s: State, a: AuthId)
  requires Invariant(s)
  ensures Invariant(FailCompletion(s, a))
{
}





lemma RetirePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(Retire(s, j))
{
  if (j in s.pending || j in s.inflight) && j !in s.observed {
    assert j !in s.settled;
    assert j !in s.retired;
    var p := s.pending - {j};
    var f := s.inflight - {j};
    var r := s.retired + {j};
    assert p + f + s.settled + r == s.pending + s.inflight + s.settled + s.retired;
    assert Disjoint4(p, f, s.settled, r);
    assert r !! s.observed;
    assert s.wakeReasons - {j} <= p + f;
    assert s.wakeDispatched - {j} <= s.wakeReasons - {j};
  }
}

lemma CancelScopePreserves(s: State)
  requires Invariant(s)
  ensures Invariant(CancelScope(s))
{
  var observedOutstanding := (s.pending + s.inflight) * s.observed;
  var unobservedOutstanding := (s.pending + s.inflight) - s.observed;
  assert observedOutstanding + unobservedOutstanding == s.pending + s.inflight;
  assert s.settled + observedOutstanding <= s.observed;
  assert (s.retired + unobservedOutstanding) !! s.observed;
  assert (s.settled + observedOutstanding) !! (s.retired + unobservedOutstanding);
  assert s.pending + s.inflight + s.settled + s.retired
    == (s.settled + observedOutstanding) + (s.retired + unobservedOutstanding);
}

lemma RestorePreserves(s: State, jobs: set<JobId>)
  requires Invariant(s)
  ensures Invariant(Restore(s, jobs))
{
  var added := jobs - s.admitted;
  assert added !! s.pending && added !! s.inflight && added !! s.settled && added !! s.retired;
  assert s.admitted + added == s.pending + s.inflight + s.settled + s.retired + added;
  assert (s.pending + added) + s.inflight + s.settled + s.retired
    == s.pending + s.inflight + s.settled + s.retired + added;
  assert Disjoint4(s.pending + added, s.inflight, s.settled, s.retired);
  assert s.wakeReasons <= (s.pending + added) + s.inflight;
}

/**
 * G14 — EVERY TRANSITION PRESERVES THE INVARIANT.
 *
 * The single place the transition table meets the properties. A new event kind
 * cannot be added to `Step` without extending this proof.
 */
lemma StepPreservesInvariant(s: State, e: Event)
  requires Invariant(s)
  ensures Invariant(Step(s, e))
{
  if e.scope != s.scope {
  } else {
    match e {
      case TerminalResultAdmitted(_, j) =>
        AdmitPreserves(s, j);
      case DeliveryReserved(_, j) =>
        ReservePreserves(s, j);
      case DeliveryCommitted(_, j) =>
        CommitDeliveryPreserves(s, j);
      case DeliveryFailed(_, j) =>
        FailDeliveryPreserves(s, j);
      case ExplicitObservationCommitted(_, j) =>
        ExplicitObservePreserves(s, j);
      case ObservationAcknowledged(_, j) =>
        AcknowledgePreserves(s, j);
      case ObligationRetired(_, j) =>
        RetirePreserves(s, j);
      case WakeRequested(_, j) =>
        RequestWakePreserves(s, j);
      case WakeDispatched(_, j) =>
        DispatchWakePreserves(s, j);
      case WakeRetired(_, j) =>
        RetireWakePreserves(s, j);
      case CompletionAuthorized(_, a) =>
        AuthorizeCompletionPreserves(s, a);
      case CompletionCommitted(_, a) =>
        CommitCompletionPreserves(s, a);
      case CompletionFailed(_, a) =>
        FailCompletionPreserves(s, a);
      case TaskCancelled(_) =>
        CancelScopePreserves(s);
      case StateRestored(_, jobs) =>
        RestorePreserves(s, jobs);
    }
  }
}

/**
 * G15 — ARBITRARY FINITE TRACE SAFETY, BY INDUCTION.
 *
 * This is NOT a bounded enumeration of short traces: the proof is inductive on
 * the trace length, so it covers every finite legal trace.
 */
/**
 * G19/G20 — THE CONDITIONAL PROGRESS MEASURE AND ITS FAIRNESS BOUNDARY.
 *
 * The measure is the SET of unresolved identities, ordered by strict inclusion
 * (well-founded on finite sets). A progress transition strictly shrinks it, so
 * an obligation that is ELIGIBLE always has a legal next step that makes
 * progress.
 *
 * This is NOT host liveness. It states: IF the host executes the applicable
 * progress transition, THEN the unresolved set strictly shrinks. Whether the
 * scheduler executes it is assumption A2, qualified by executable runtime
 * evidence in the gate — never by this lemma.
 */
function UnresolvedIds(s: State): set<JobId> {
  s.pending + s.inflight
}

lemma DeliveryReservationProgresses(s: State, j: JobId)
  requires Invariant(s) && j in s.pending
  ensures Reserve(s, j).pending < s.pending
{
  assert Reserve(s, j).pending == s.pending - {j};
}

lemma AsyncSettlementProgresses(s: State, j: JobId)
  requires Invariant(s) && j in s.inflight && j in s.observed
  ensures UnresolvedIds(Acknowledge(s, j)) < UnresolvedIds(s)
{
  assert Acknowledge(s, j).pending == s.pending;
  assert Acknowledge(s, j).inflight == s.inflight - {j};
  assert UnresolvedIds(Acknowledge(s, j)) <= UnresolvedIds(s);
}

lemma ExplicitObservationProgresses(s: State, j: JobId)
  requires Invariant(s) && (j in s.pending || j in s.inflight)
  ensures UnresolvedIds(ExplicitObserve(s, j)) < UnresolvedIds(s)
{
  assert ExplicitObserve(s, j).pending == s.pending - {j};
  assert ExplicitObserve(s, j).inflight == s.inflight - {j};
  assert UnresolvedIds(ExplicitObserve(s, j)) <= UnresolvedIds(s);
}

/**
 * G25 — SAFETY DOES NOT IMPLY LIVENESS, EXECUTABLY.
 *
 * Wake bookkeeping is a legal, invariant-preserving, arbitrarily repeatable
 * STUTTER on the progress measure. So a state with an outstanding obligation
 * can loop forever while every safety invariant holds. Conditional progress
 * therefore requires the explicit fairness assumption A2 (the host executes an
 * applicable progress transition), not merely legality.
 */
lemma WakeBookkeepingIsNotProgress(s: State, j: JobId)
  requires Invariant(s) && j in s.pending
  ensures UnresolvedIds(RequestWake(s, j)) == UnresolvedIds(s)
  ensures UnresolvedIds(RetireWake(RequestWake(s, j), j)) == UnresolvedIds(s)
  ensures Invariant(RequestWake(s, j))
{
  RequestWakePreserves(s, j);
  RetireWakePreserves(RequestWake(s, j), j);
}

lemma TracesPreserveInvariant(s: State, trace: seq<Event>)
  requires Invariant(s)
  ensures Invariant(Run(s, trace))
  decreases |trace|
{
  if |trace| != 0 {
    StepPreservesInvariant(s, trace[0]);
    TracesPreserveInvariant(Step(s, trace[0]), trace[1..]);
  }
}

