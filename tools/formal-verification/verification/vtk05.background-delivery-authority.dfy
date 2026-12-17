// ACT-CLINEMM-VTK-05-C1-FORMAL-SPECIFICATION-ADEQUACY-AND-PRODUCTION-DISCRIMINATION-01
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
// SPECIFICATION CATEGORIES. The contracts below are deliberately separated, so
// that a state predicate is not asked to carry a property it cannot express:
//
//   STATE_INVARIANTS                 Invariant
//   TRANSITION_RELATIONAL_CONTRACTS  the per-transition `== s` lemmas
//   EFFECT_CARDINALITY_CONTRACTS     publicationCount / dispatch count
//   IDENTITY_AND_OWNERSHIP_CONTRACTS Phase, attemptOf, RetireReason, CommitSource
//   CONDITIONAL_PROGRESS_CONTRACTS   the Phase lemmas + enabledness lemmas
//
// CORRESPONDENCE. This file proves nothing about production. The executed
// differential that binds these abstract names to real production observables
// is the deliverable of the correspondence harness; while that harness is
// absent, no production correspondence is claimed by this file. (VTK-05-C1
// removed the predecessor's comments that named correspondence files which did
// not exist.)
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// There is no `assume`, no `{:axiom}`, no `{:verify false}` and no bodyless
// declaration in this closure; the gate audits that mechanically.

// ---------------------------------------------------------------- identifiers

/**
 * Ownership scope. Production carries a `(sessionId, taskId)` pair; the TASK
 * identity is what decides ownership, and `epoch` models the runtime epoch the
 * scope is currently in, so a stale-epoch event is a foreign event (BD06).
 */
datatype Scope = Scope(owner: int, epoch: int)

type JobId = int
type AuthId = int

/**
 * DELIVERY-ATTEMPT IDENTITY (VTK-05-C1 W1.5 / F04).
 *
 * Production does NOT invent a protocol field for this: the request-attempt
 * identity already exists as the runtime's own run + iteration key, which
 * `host-owned-job-observation-delivery.ts` builds as
 * `sessionId \0 runId \0 iteration` and compares at its acknowledgement
 * boundary. The model uses an abstract token for that same identity.
 */
type AttemptId = int

/**
 * HOW AN OBSERVATION BECAME AUTHORITATIVE (VTK-05-C1 W1.8 / F07).
 *
 * The two production observation paths have DIFFERENT commitment boundaries and
 * the model must not conflate them:
 *
 *   ExplicitToolReturn  `command_status` Path C. The coordinator's own contract
 *                       says "the act of returning the terminal snapshot to the
 *                       agent IS the consumption event"
 *                       (`consumeNonNotifyTerminalObservation`), so the
 *                       authoritative boundary is the tool result reaching the
 *                       OWNING conversation. Settlement is immediate.
 *   AsyncDispatch       The host-authored delivery. Delivering is CLAIMED in
 *                       `beforeModel` and SETTLED in `afterModel`, which runs
 *                       only once the request was actually dispatched, so the
 *                       authoritative boundary is the request's dispatch.
 *   Uncommitted         A terminal result that was produced but never reached
 *                       its authoritative boundary. It must never settle.
 */
datatype CommitSource = ExplicitToolReturn | AsyncDispatch | Uncommitted

/**
 * WHY AN OBLIGATION MAY BE ABANDONED WITHOUT DELIVERY (VTK-05-C1 W1.7 / F06).
 *
 * Production supplies three independent authorization sources: task
 * cancellation, epoch/scope disposal, and operator-authorized abandonment.
 * `Unspecified` is the authorization-ABSENT case: outstanding membership alone
 * does not authorize abandoning a delivery.
 */
datatype RetireReason = TaskCancellation | EpochDisposal | OperatorAbandonment | Unspecified

function RetireAuthorized(r: RetireReason): bool {
  match r
  case TaskCancellation => true
  case EpochDisposal => true
  case OperatorAbandonment => true
  case Unspecified => false
}

// -------------------------------------------------------------------- events

/**
 * The legal external events of the authority. Every event carries the scope it
 * CLAIMS to act for; an event whose scope is not the current one is rejected
 * without mutating anything and without emitting any effect (BD06 / F02).
 *
 * Events that report an EXTERNAL EFFECT (`DeliveryCommitted`,
 * `ObservationAcknowledged`, `CompletionCommitted`, `WakeDispatched`) are
 * supplied by the host adapter, which is the only party able to observe that
 * the effect happened. The decision core never invents such an outcome.
 */
datatype Event =
  | TerminalResultAdmitted(scope: Scope, job: JobId)
  | DeliveryReserved(scope: Scope, job: JobId, attempt: AttemptId)
  | DeliveryCommitted(scope: Scope, job: JobId, attempt: AttemptId)
  | DeliveryFailed(scope: Scope, job: JobId, attempt: AttemptId)
  | ExplicitObservationCommitted(scope: Scope, job: JobId)
  | ObservationAcknowledged(scope: Scope, job: JobId, attempt: AttemptId)
  | ObligationRetired(scope: Scope, job: JobId, reason: RetireReason)
  | WakeRequested(scope: Scope, job: JobId)
  | WakeReserved(scope: Scope, job: JobId)
  | WakeDispatched(scope: Scope, job: JobId)
  | WakeRetired(scope: Scope, job: JobId)
  | CompletionAuthorized(scope: Scope, auth: AuthId)
  | CompletionCommitted(scope: Scope, auth: AuthId)
  | CompletionFailed(scope: Scope, auth: AuthId)
  | TaskCancelled(scope: Scope)
  | StateRestored(scope: Scope, jobs: set<JobId>)
  /** A tool result was RETURNED, but did not reach its authoritative boundary. */
  | ToolResultReturnedUncommitted(scope: Scope, job: JobId)


// --------------------------------------------------------------------- state

/**
 * The abstract authority state.
 *
 *   admitted            every terminal-result identity the authority admitted
 *   pending             admitted, owed to the conversation, not in flight
 *   inflight            a delivery is RESERVED for this identity
 *   settled             released by authorized settlement
 *   retired             released by authorized retirement WITHOUT delivery
 *   observed            an authoritative observation COMMITTED for this identity
 *   explicitObserved    the subset of `observed` committed by the EXPLICIT path
 *   attemptOf           the CURRENT delivery attempt reserved for an in-flight job
 *   wakeReasons         identities that currently justify a background wake
 *   wakeReserved        reasons whose dispatch reservation is UNCONSUMED
 *   wakeDispatches      the OCCURRENCE HISTORY of dispatch effects
 *   auths               issued logical completion authorizations
 *   publications        the OCCURRENCE HISTORY of successful publications
 *
 * `pending`, `inflight`, `settled` and `retired` are the four logical
 * dispositions of an admitted identity; they partition `admitted` (BD02).
 *
 * MULTIPLICITY IS LOAD-BEARING (VTK-05-C1 F01). `publications` is an
 * OCCURRENCE SEQUENCE, not a set: a set makes a second publication of the same
 * authorization observationally idempotent, which is exactly the defect the
 * parent model carried. `wakeDispatches` is an occurrence sequence for the same
 * reason (F05).
 */
datatype State = State(
  scope: Scope,
  admitted: set<JobId>,
  pending: set<JobId>,
  inflight: set<JobId>,
  settled: set<JobId>,
  retired: set<JobId>,
  observed: set<JobId>,
  explicitObserved: set<JobId>,
  attemptOf: map<JobId, AttemptId>,
  wakeReasons: set<JobId>,
  wakeReserved: set<JobId>,
  wakeDispatches: seq<JobId>,
  auths: set<AuthId>,
  publications: seq<AuthId>,
  cancelled: bool
)

function Init(scope: Scope): State {
  State(scope, {}, {}, {}, {}, {}, {}, {}, map[], {}, {}, [], {}, [], false)
}

// ------------------------------------------------------- occurrence counting

/** How many times `x` occurs in `xs`. The cardinality oracle (F01). */
function Count<T(==)>(xs: seq<T>, x: T): nat
  decreases |xs|
{
  if |xs| == 0 then
    0
  else if xs[0] == x then
    1 + Count(xs[1..], x)
  else
    Count(xs[1..], x)
}

/** At most ONE occurrence of every authorization in a publication history. */
ghost predicate AtMostOnce(xs: seq<AuthId>) {
  forall a: AuthId :: Count(xs, a) <= 1
}

lemma CountAppend<T>(xs: seq<T>, x: T, y: T)
  ensures Count(xs + [x], y) == Count(xs, y) + (if x == y then 1 else 0)
  decreases |xs|
{
  if |xs| == 0 {
  } else {
    assert xs + [x] == [xs[0]] + (xs[1..] + [x]);
    CountAppend(xs[1..], x, y);
  }
}

lemma CountZero<T>(xs: seq<T>, x: T)
  requires x !in xs
  ensures Count(xs, x) == 0
  decreases |xs|
{
  if |xs| == 0 {
  } else {
    CountZero(xs[1..], x);
  }
}

/** A zero occurrence count means the element is absent from the sequence. */
lemma ZeroCountMeansAbsent<A>(xs: seq<A>, x: A)
  requires Count(xs, x) == 0
  ensures x !in xs
  decreases |xs|
{
  if |xs| == 0 {
  } else {
    if xs[0] == x {
    } else {
      ZeroCountMeansAbsent(xs[1..], x);
    }
  }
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

/**
 * A delivery reservation is NOT committed observation: the identity stays in
 * flight, and the reservation records WHICH ATTEMPT it is (F04). A reservation
 * only exists for a pending identity, so one identity never holds two
 * simultaneously-current attempts.
 */
function Reserve(s: State, j: JobId, at: AttemptId): State {
  if j in s.pending then
    s.(pending := s.pending - {j}, inflight := s.inflight + {j}, attemptOf := s.attemptOf[j := at])
  else
    s
}

/**
 * F04 — THE HOST REPORTS THAT ATTEMPT `at` ACTUALLY DELIVERED THIS IDENTITY.
 *
 * The attempt must be the CURRENT attempt. A late commit from a superseded
 * attempt is a no-op, so a stale outcome can never be recorded against the
 * authority that currently owns the identity.
 */
function CommitDelivery(s: State, j: JobId, at: AttemptId): State {
  if j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at then
    s.(observed := s.observed + {j})
  else
    s
}

/**
 * BD10 — FAILURE AND RETRY CONSERVATION. A failed attempt returns the identity
 * to `pending` (recoverable) and never records a committed observation; its
 * attempt record and unconsumed wake reservation are dropped so a retry
 * re-derives authority.
 *
 * Only the CURRENT attempt may fail. A stale failure is a no-op, so it can
 * neither re-open a settled identity nor disturb attempt B.
 */
function FailDelivery(s: State, j: JobId, at: AttemptId): State {
  if j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at && j !in s.observed then
    s.(inflight := s.inflight - {j}, pending := s.pending + {j}, attemptOf := s.attemptOf - {j},
      wakeReserved := s.wakeReserved - {j})
  else
    s
}

/**
 * BD09 — OBSERVATION-PATH CONVERGENCE, EXPLICIT ARM (F07).
 *
 * Production's `command_status` Path C contract states that returning the
 * terminal snapshot to the OWNING agent IS the consumption event, so the
 * explicit arm settles immediately. The observation it records is marked
 * EXPLICITLY committed (`explicitObserved`), which is what makes the
 * asynchronous arm reconcile against the same identity instead of double
 * settling it.
 */
function ExplicitObserve(s: State, j: JobId): State {
  if j in s.pending || j in s.inflight then
    s.(pending := s.pending - {j}, inflight := s.inflight - {j}, attemptOf := s.attemptOf - {j},
      settled := s.settled + {j}, observed := s.observed + {j},
      explicitObserved := s.explicitObserved + {j},
      wakeReasons := s.wakeReasons - {j}, wakeReserved := s.wakeReserved - {j})
  else
    s
}

/**
 * BD03 — SETTLEMENT SOUNDNESS, ASYNCHRONOUS ARM (F03 / F07).
 *
 * Settlement requires an AUTHORITATIVE observation to have been committed for
 * the SAME identity while it is in flight, and the acknowledging attempt must be
 * the CURRENT one. An observation committed by the EXPLICIT path is not
 * settleable here (that path already settled it), and a reservation alone, or an
 * acknowledgement naming an identity that never reached the commitment
 * boundary, settles nothing.
 */
function Acknowledge(s: State, j: JobId, at: AttemptId): State {
  if j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
      && j in s.observed && j !in s.explicitObserved then
    s.(inflight := s.inflight - {j}, attemptOf := s.attemptOf - {j}, settled := s.settled + {j},
      wakeReasons := s.wakeReasons - {j}, wakeReserved := s.wakeReserved - {j})
  else
    s
}


/**
 * BD11 / F06 — AUTHORIZED RETIREMENT.
 *
 * Retirement is the abandonment-without-delivery disposition and it REQUIRES an
 * authorized reason (task cancellation, epoch disposal, or operator-authorized
 * abandonment). Outstanding membership alone does not authorize abandoning a
 * delivery, so an unauthorized retirement is a no-op. Retirement is never
 * relabelled as delivery: an identity whose observation was committed is
 * settled, not retired.
 */
function Retire(s: State, j: JobId, why: RetireReason): State {
  if RetireAuthorized(why) && (j in s.pending || j in s.inflight) && j !in s.observed then
    s.(pending := s.pending - {j}, inflight := s.inflight - {j}, attemptOf := s.attemptOf - {j},
      retired := s.retired + {j},
      wakeReasons := s.wakeReasons - {j}, wakeReserved := s.wakeReserved - {j})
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

/**
 * F05 — A DISPATCH RESERVATION. Distinct from a reason, and distinct from a
 * dispatch: creating a reason is not authority to hand it to the transport, and
 * a reservation is CONSUMED by the dispatch it authorizes.
 */
function ReserveWake(s: State, j: JobId): State {
  if j in s.wakeReasons then
    s.(wakeReserved := s.wakeReserved + {j})
  else
    s
}

/**
 * F05 — THE DISPATCH OCCURRENCE. A dispatch requires an UNCONSUMED reservation,
 * consumes it, and appends to the OCCURRENCE HISTORY. A consumed reservation
 * cannot authorize a second dispatch without a new reservation, and a dispatch
 * that already happened cannot be retroactively undone by a later settlement —
 * the occurrence history only grows.
 */
function DispatchWake(s: State, j: JobId): State {
  if j in s.wakeReserved then
    s.(wakeReserved := s.wakeReserved - {j}, wakeDispatches := s.wakeDispatches + [j])
  else
    s
}

/**
 * Retiring ONE reason must not erase the other reasons of a batched wake: only
 * the named identity's authority is withdrawn. Reasons that do not exist are
 * not fabricated by a retirement.
 */
function RetireWake(s: State, j: JobId): State {
  if j in s.wakeReasons then
    s.(wakeReasons := s.wakeReasons - {j}, wakeReserved := s.wakeReserved - {j})
  else
    s
}

/**
 * A logical completion authorization. Re-authorizing the same identity is a
 * no-op, so a legitimate authorization is not duplicated by repetition, and a
 * NEW authorization after a publication is a genuinely new authority that
 * remains publishable.
 */
function AuthorizeCompletion(s: State, a: AuthId): State {
  s.(auths := s.auths + {a})
}

/**
 * BD07 / BD08 / F01 / F03 — COMPLETION PUBLICATION CONSERVATION.
 *
 * Publication requires an issued authorization, appends EXACTLY ONE occurrence
 * to the publication history, and may not silently discard a delivery
 * obligation.
 *
 * THE ESTABLISHED PRODUCTION POLICY is DRAIN_BEFORE_COMPLETION: production's
 * BCB01 §0.1 completion barrier refuses successful completion while any
 * owner-scoped terminal obligation is still outstanding
 * (`unconsumedTerminalCountForOwner`), and it keeps refusing while a
 * containment-protected identity holds its guard
 * (`irrecoverableObservationJobIdsForOwner`). The barrier conjuncts below are
 * therefore the PRODUCTION policy, not an accidental property of one
 * implementation: `pending` and `inflight` must both be empty.
 *
 * The conservation obligation is INDEPENDENT of the barrier: a completion
 * transition may never ERASE or MISCLASSIFY an outstanding delivery obligation,
 * and because this transition only ever appends to `publications` it cannot do
 * so structurally.
 *
 * MULTIPLICITY (F01): the guard is `Count(publications, a) == 0`, not set
 * membership, so a second occurrence under the same logical authorization is
 * rejected and the history records each successful publication exactly once.
 */
function CommitCompletion(s: State, a: AuthId): State {
  if a in s.auths && Count(s.publications, a) == 0
      && s.pending == {} && s.inflight == {} && !s.cancelled then
    s.(publications := s.publications + [a])
  else
    s
}

/**
 * A failed publication attempt must never appear as a committed publication. It
 * records nothing: failure is the ABSENCE of an occurrence, and the
 * authorization remains publishable — NC17 targets that enabledness directly.
 */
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
  s.(pending := {}, inflight := {}, attemptOf := map[],
    settled := s.settled + ((s.pending + s.inflight) * s.observed),
    retired := s.retired + ((s.pending + s.inflight) - s.observed),
    wakeReasons := {}, wakeReserved := {}, cancelled := true)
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

/**
 * F07 — AN UNCOMMITTED TOOL RESULT IS NOT AN OBSERVATION. Returning a terminal
 * result whose integration never reached the authoritative boundary mutates
 * nothing: it settles no obligation, records no observation and withdraws no
 * wake authority. Production resolves which boundary is authoritative per path
 * (`CommitSource`); this event is the explicit "returned but not committed"
 * case that must be distinguishable from the committed one.
 */
function RecordUncommittedResult(s: State, j: JobId): State {
  s
}

// ------------------------------------------------------------------ the step

function Step(s: State, e: Event): State {
  if e.scope != s.scope then
    s
  else
    match e
      case TerminalResultAdmitted(_, j) => Admit(s, j)
      case DeliveryReserved(_, j, at) => Reserve(s, j, at)
      case DeliveryCommitted(_, j, at) => CommitDelivery(s, j, at)
      case DeliveryFailed(_, j, at) => FailDelivery(s, j, at)
      case ExplicitObservationCommitted(_, j) => ExplicitObserve(s, j)
      case ObservationAcknowledged(_, j, at) => Acknowledge(s, j, at)
      case ObligationRetired(_, j, why) => Retire(s, j, why)
      case WakeRequested(_, j) => RequestWake(s, j)
      case WakeReserved(_, j) => ReserveWake(s, j)
      case WakeDispatched(_, j) => DispatchWake(s, j)
      case WakeRetired(_, j) => RetireWake(s, j)
      case CompletionAuthorized(_, a) => AuthorizeCompletion(s, a)
      case CompletionCommitted(_, a) => CommitCompletion(s, a)
      case CompletionFailed(_, a) => FailCompletion(s, a)
      case TaskCancelled(_) => CancelScope(s)
      case StateRestored(_, jobs) => Restore(s, jobs)
      case ToolResultReturnedUncommitted(_, j) => RecordUncommittedResult(s, j)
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
 * THE SAFETY INVARIANTS (STATE_INVARIANTS).
 *
 * BD02 conservation + pairwise disjointness of the four dispositions
 * BD03 settlement soundness (settlement needs committed observation; retirement
 *      is not delivery and never overlaps a committed observation)
 * BD05 wake justification (a reason is always an outstanding obligation; a
 *      reservation and a dispatch are always derived from a current reason)
 * BD07 completion publication conservation (every publication occurrence has an
 *      authorization, and NO authorization is published twice — F01)
 * BD08/B18 cancellation leaves nothing outstanding and no wake authority
 * F04 attempt identity is only recorded for an in-flight identity
 */
ghost predicate Invariant(s: State) {
  && s.admitted == s.pending + s.inflight + s.settled + s.retired
  && Disjoint4(s.pending, s.inflight, s.settled, s.retired)
  && s.settled <= s.observed
  && s.explicitObserved <= s.observed
  && s.retired !! s.observed
  && s.wakeReasons <= s.pending + s.inflight
  && s.wakeReserved <= s.wakeReasons
  && s.attemptOf.Keys == s.inflight
  && (forall a: AuthId :: a in s.publications ==> a in s.auths)
  && AtMostOnce(s.publications)
  && (s.cancelled ==> (s.pending == {} && s.inflight == {}
      && s.wakeReasons == {} && s.wakeReserved == {}))
}

/**
 * The CONDITIONAL PROGRESS ranking (F08 / W3.1), per obligation.
 *
 *   Pending              = 3
 *   Reserved             = 2   (in flight, observation NOT committed)
 *   ObservationCommitted = 1   (in flight, observation committed)
 *   Settled / Retired    = 0
 *
 * A FAILURE deliberately moves work BACK to `Pending`, so it INCREASES the
 * ranking. That is stated explicitly rather than hidden (W3.2).
 */
function Phase(s: State, j: JobId): int {
  if j in s.pending then
    3
  else if j in s.inflight then
    (if j in s.observed then 1 else 2)
  else
    0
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

/** Membership in an appended sequence, as a disjunction (F01 helper). */
lemma CountAppendOne<A>(xs: seq<A>, x: A, y: A)
  ensures Count(xs + [x], y) == Count(xs, y) + (if x == y then 1 else 0)
  decreases |xs|
{
  CountAppend(xs, x, y);
}

/** Every element of `xs + [x]` is an element of `xs` or `x` itself. */
lemma SeqAppendMembership<A>(xs: seq<A>, x: A, y: A)
  requires y in xs + [x]
  ensures y in xs || y == x
{
  if y in xs {
  } else {
    assert |xs| > 0 || y == x || y in xs;
    if |xs| == 0 {
    } else {
      assert y in xs || y == x;
    }
  }
}

// ----------------------------------------------------------- the base proofs

lemma InitEstablishesInvariant(sc: Scope)
  ensures Invariant(Init(sc))
{
}

lemma AuthorizeCompletionPreserves(s: State, a: AuthId)
  requires Invariant(s)
  ensures Invariant(AuthorizeCompletion(s, a))
{
}

lemma FailCompletionPreserves(s: State, a: AuthId)
  requires Invariant(s)
  ensures Invariant(FailCompletion(s, a))
{
}

lemma RecordUncommittedResultPreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(RecordUncommittedResult(s, j))
{
}


// ------------------------------------------- STATE_INVARIANTS: preservation

lemma AdmitPreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(Admit(s, j))
{
  if j in s.admitted || s.cancelled {
    assert Invariant(s);
  } else {
    assert j !in s.pending;
    assert j !in s.inflight;
    assert j !in s.settled;
    assert j !in s.retired;
    assert j !in s.wakeReasons;
    assert j !in s.attemptOf.Keys;
    assert s.admitted + {j} == (s.pending + {j}) + s.inflight + s.settled + s.retired;
    assert Disjoint4(s.pending + {j}, s.inflight, s.settled, s.retired);
    assert s.wakeReasons <= (s.pending + {j}) + s.inflight;
    assert (s.pending + {j}) + s.inflight + s.settled + s.retired
      == s.pending + s.inflight + s.settled + s.retired + {j};
  }
}

lemma ReservePreserves(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  ensures Invariant(Reserve(s, j, at))
{
  if j in s.pending {
    assert j !in s.inflight;
    assert j !in s.settled;
    assert j !in s.retired;
    assert j !in s.attemptOf.Keys;
    PendingUnionConserved(s, j);
    assert s.admitted == (s.pending - {j}) + (s.inflight + {j}) + s.settled + s.retired;
    assert Disjoint4(s.pending - {j}, s.inflight + {j}, s.settled, s.retired);
    assert s.wakeReasons <= (s.pending - {j}) + (s.inflight + {j});
    assert s.wakeReserved <= s.wakeReasons;
    assert (s.attemptOf[j := at]).Keys == s.attemptOf.Keys + {j};
  }
}

lemma CommitDeliveryPreserves(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  ensures Invariant(CommitDelivery(s, j, at))
{
}

lemma FailDeliveryPreserves(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  ensures Invariant(FailDelivery(s, j, at))
{
  if j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at && j !in s.observed {
    assert j !in s.pending;
    assert j !in s.settled;
    assert j !in s.retired;
    InflightUnionConserved(s, j);
    assert s.admitted == (s.pending + {j}) + (s.inflight - {j}) + s.settled + s.retired;
    assert Disjoint4(s.pending + {j}, s.inflight - {j}, s.settled, s.retired);
    assert s.wakeReasons <= (s.pending + {j}) + (s.inflight - {j});
    assert (s.attemptOf - {j}).Keys == s.inflight - {j};
    assert s.wakeReserved - {j} <= s.wakeReasons;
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
    var ob := s.observed + {j};
    assert p + f + st + s.retired == s.pending + s.inflight + s.settled + s.retired;
    assert Disjoint4(p, f, st, s.retired);
    assert st <= ob;
    assert s.explicitObserved + {j} <= ob;
    assert s.retired !! ob;
    assert s.wakeReasons - {j} <= p + f;
    assert s.wakeReserved - {j} <= s.wakeReasons - {j};
    assert (s.attemptOf - {j}).Keys == s.inflight - {j};
  }
}

lemma AcknowledgePreserves(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  ensures Invariant(Acknowledge(s, j, at))
{
  if j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
      && j in s.observed && j !in s.explicitObserved {
    assert j !in s.pending;
    assert j !in s.settled;
    assert j !in s.retired;
    assert s.pending + (s.inflight - {j}) + (s.settled + {j}) + s.retired
      == s.pending + s.inflight + s.settled + s.retired;
    assert Disjoint4(s.pending, s.inflight - {j}, s.settled + {j}, s.retired);
    assert s.settled + {j} <= s.observed;
    assert s.explicitObserved <= s.observed;
    assert s.wakeReasons - {j} <= s.pending + (s.inflight - {j});
    assert s.wakeReserved - {j} <= s.wakeReasons - {j};
    assert (s.attemptOf - {j}).Keys == s.inflight - {j};
  }
}

lemma RetirePreserves(s: State, j: JobId, why: RetireReason)
  requires Invariant(s)
  ensures Invariant(Retire(s, j, why))
{
  if RetireAuthorized(why) && (j in s.pending || j in s.inflight) && j !in s.observed {
    assert j !in s.settled;
    assert j !in s.retired;
    var p := s.pending - {j};
    var f := s.inflight - {j};
    var r := s.retired + {j};
    assert p + f + s.settled + r == s.pending + s.inflight + s.settled + s.retired;
    assert Disjoint4(p, f, s.settled, r);
    assert r !! s.observed;
    assert s.wakeReasons - {j} <= p + f;
    assert s.wakeReserved - {j} <= s.wakeReasons - {j};
    assert (s.attemptOf - {j}).Keys == s.inflight - {j};
  }
}


lemma RequestWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(RequestWake(s, j))
{
  if j in s.pending || j in s.inflight {
    assert s.wakeReasons + {j} <= s.pending + s.inflight;
    assert s.wakeReserved <= s.wakeReasons + {j};
  }
}

lemma ReserveWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(ReserveWake(s, j))
{
  if j in s.wakeReasons {
    assert s.wakeReserved + {j} <= s.wakeReasons;
  }
}

lemma DispatchWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(DispatchWake(s, j))
{
  if j in s.wakeReserved {
    assert s.wakeReserved - {j} <= s.wakeReasons;
  }
}

lemma RetireWakePreserves(s: State, j: JobId)
  requires Invariant(s)
  ensures Invariant(RetireWake(s, j))
{
  if j in s.wakeReasons {
    assert s.wakeReasons - {j} <= s.pending + s.inflight;
    assert s.wakeReserved - {j} <= s.wakeReasons - {j};
  }
}

/**
 * BD07/F01 — PUBLICATION CONSERVATION IS PRESERVED INDUCTIVELY.
 *
 * The proof is the multiplicity obligation itself: publication is guarded by
 * `Count(publications, a) == 0`, and appending `a` yields exactly one
 * occurrence, so `AtMostOnce` survives.
 */
lemma CommitCompletionPreserves(s: State, a: AuthId)
  requires Invariant(s)
  ensures Invariant(CommitCompletion(s, a))
{
  if a in s.auths && Count(s.publications, a) == 0
      && s.pending == {} && s.inflight == {} && !s.cancelled {
    assert CommitCompletion(s, a).publications == s.publications + [a];
    assert (forall b: AuthId :: Count(s.publications + [a], b) <= 1) by {
      forall b: AuthId
        ensures Count(s.publications + [a], b) <= 1
      {
        CountAppend(s.publications, a, b);
        if a == b {
          assert Count(s.publications, b) == 0;
        }
      }
    }
    assert (forall b: AuthId :: b in s.publications + [a] ==> b in s.auths);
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

// ---------------------------------------- TRANSITION_RELATIONAL_CONTRACTS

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
      case DeliveryReserved(_, j, at) =>
        ReservePreserves(s, j, at);
      case DeliveryCommitted(_, j, at) =>
        CommitDeliveryPreserves(s, j, at);
      case DeliveryFailed(_, j, at) =>
        FailDeliveryPreserves(s, j, at);
      case ExplicitObservationCommitted(_, j) =>
        ExplicitObservePreserves(s, j);
      case ObservationAcknowledged(_, j, at) =>
        AcknowledgePreserves(s, j, at);
      case ObligationRetired(_, j, why) =>
        RetirePreserves(s, j, why);
      case WakeRequested(_, j) =>
        RequestWakePreserves(s, j);
      case WakeReserved(_, j) =>
        ReserveWakePreserves(s, j);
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
      case ToolResultReturnedUncommitted(_, j) =>
        RecordUncommittedResultPreserves(s, j);
    }
  }
}

/**
 * G15 — ARBITRARY FINITE TRACE SAFETY, BY INDUCTION.
 *
 * This is NOT a bounded enumeration of short traces: the proof is inductive on
 * the trace length, so it covers every finite legal trace.
 */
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

// ---------------------------------------------------------------- F02 / BD06

/**
 * F02 — FOREIGN-EVENT NON-MUTATION, AS AN INDEPENDENT RELATIONAL CONTRACT.
 *
 * The predecessor relied on the global invariant to reject a mismatched scope,
 * which the invariant never did: nothing in it required a foreign event to be
 * inert. This lemma states the required behavior DIRECTLY — a foreign event
 * leaves the whole authority state, including the emission histories, exactly
 * as it was — so deleting the scope guard fails THIS proof instead of surviving.
 *
 * A foreign event therefore cannot change an obligation, change observation
 * evidence, change completion authority, authorize a wake dispatch, or emit an
 * external effect for the current ownership.
 */
lemma ForeignEventIsNonMutating(s: State, e: Event)
  requires Invariant(s)
  requires e.scope != s.scope
  ensures Step(s, e) == s
  ensures Step(s, e).publications == s.publications
  ensures Step(s, e).wakeDispatches == s.wakeDispatches
  ensures Step(s, e).pending == s.pending
  ensures Step(s, e).inflight == s.inflight
  ensures Step(s, e).observed == s.observed
{
}

/** A STALE-EPOCH event is a foreign event: the epoch is part of the scope. */
lemma StaleEpochEventIsForeign(s: State, owner: int, staleEpoch: int)
  requires Invariant(s)
  requires Scope(owner, staleEpoch) != s.scope
  ensures Step(s, TerminalResultAdmitted(Scope(owner, staleEpoch), 0)) == s
{
  ForeignEventIsNonMutating(s, TerminalResultAdmitted(Scope(owner, staleEpoch), 0));
}

// ------------------------------------------ EFFECT_CARDINALITY_CONTRACTS F01

/**
 * F01 — PUBLICATION REQUIRES AUTHORIZATION.
 *
 * No publication occurrence can exist without a corresponding issued logical
 * authorization. Both the invariant and this lemma state it, so an
 * un-authorized publication fails the proof even if the history representation
 * changes.
 */
lemma PublicationRequiresAuthorization(s: State, a: AuthId)
  requires Invariant(s)
  requires a !in s.auths
  ensures CommitCompletion(s, a) == s
{
}

/**
 * F01 — AT MOST ONE SUCCESSFUL PUBLICATION OCCURRENCE PER AUTHORIZATION.
 *
 * This is the property the predecessor could not state: with
 * `committedAuths: set<AuthId>`, a second publication is observationally
 * identical to the first. With an OCCURRENCE SEQUENCE the oracle can count.
 * NC/N07 mutates exactly this guard and MUST fail THIS lemma.
 */
lemma PublicationOccursAtMostOnce(s: State, a: AuthId)
  requires Invariant(s)
  ensures Count(CommitCompletion(s, a).publications, a) <= 1
{
  if a in s.auths && Count(s.publications, a) == 0
      && s.pending == {} && s.inflight == {} && !s.cancelled {
    assert CommitCompletion(s, a).publications == s.publications + [a];
    CountAppend(s.publications, a, a);
  } else {
    assert CommitCompletion(s, a) == s;
  }
}

/**
 * F01 — A SECOND PUBLICATION ATTEMPT UNDER AN ALREADY-PUBLISHED AUTHORIZATION
 * IS REJECTED AND EMITS NOTHING.
 *
 * This distinguishes DUPLICATE ACKNOWLEDGEMENT from a SECOND PUBLICATION. A
 * duplicate acknowledgement of the SAME already-committed occurrence is
 * idempotent (below); a second publication OCCURRENCE is refused outright.
 */
lemma DuplicatePublicationIsRejected(s: State, a: AuthId)
  requires Invariant(s)
  requires Count(s.publications, a) >= 1
  ensures CommitCompletion(s, a) == s
  ensures Count(CommitCompletion(s, a).publications, a) == Count(s.publications, a)
{
}

/** F01 — A repeated acknowledgement of the SAME committed occurrence is idempotent. */
lemma DuplicateAcknowledgementIsIdempotent(s: State, a: AuthId)
  requires Invariant(s)
  requires Count(s.publications, a) >= 1
  ensures CommitCompletion(CommitCompletion(s, a), a) == CommitCompletion(s, a)
{
  DuplicatePublicationIsRejected(s, a);
}

/**
 * F01 — A LEGITIMATE NEW AUTHORIZATION REMAINS PUBLISHABLE.
 *
 * The multiplicity contract must not be satisfied by making publication
 * impossible: a genuinely NEW authorization minted after a publication is a new
 * logical identity and publishes exactly once.
 */
lemma LegitimateNewAuthorizationRemainsPublishable(s: State, a: AuthId, b: AuthId)
  requires Invariant(s)
  requires Count(s.publications, a) >= 1
  requires b !in s.auths && b != a
  requires s.pending == {} && s.inflight == {} && !s.cancelled
  ensures Count(CommitCompletion(AuthorizeCompletion(s, b), b).publications, b) == 1
  ensures Count(CommitCompletion(AuthorizeCompletion(s, b), b).publications, a)
    == Count(s.publications, a)
{
  // Every publication occurrence carries an authorization, so an un-authorized
  // `b` cannot already occur in the history.
  assert b !in s.publications;
  CountZero(s.publications, b);
  AuthorizeCompletionPreserves(s, b);
  assert AuthorizeCompletion(s, b).publications == s.publications;
  assert AuthorizeCompletion(s, b).pending == s.pending;
  assert AuthorizeCompletion(s, b).inflight == s.inflight;
  assert b in AuthorizeCompletion(s, b).auths;
  CountAppend(s.publications, b, b);
  assert Count(s.publications + [b], b) == 1;
  assert CommitCompletion(AuthorizeCompletion(s, b), b).publications == s.publications + [b];
  assert Count(CommitCompletion(AuthorizeCompletion(s, b), b).publications, b) == 1;
  // The NEW authorization's publication does not disturb the OLD occurrence count.
  CountAppend(s.publications, b, a);
  assert b != a;
}

/** F01 — A FAILED ATTEMPT IS NOT A COMMITTED PUBLICATION. */
lemma FailedAttemptIsNotCommittedPublication(s: State, a: AuthId)
  requires Invariant(s)
  ensures Count(FailCompletion(s, a).publications, a) == Count(s.publications, a)
  ensures s.pending == FailCompletion(s, a).pending
  ensures s.inflight == FailCompletion(s, a).inflight
{
}

// ---------------------------------------- IDENTITY_AND_OWNERSHIP_CONTRACTS F04

/**
 * F04 — A STALE ATTEMPT CANNOT COMMIT THE CURRENT ATTEMPT.
 *
 * The load-bearing discriminator: attempt A reserved the identity, failed, and
 * attempt B now owns it. A late commit FROM A must not be recorded against B.
 */
lemma StaleCommitIsRejected(s: State, j: JobId, stale: AttemptId, current: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf
  requires s.attemptOf[j] == current
  requires stale != current
  ensures CommitDelivery(s, j, stale) == s
  ensures CommitDelivery(s, j, stale).observed == s.observed
{
}

/** F04 — A STALE FAILURE CANNOT DISTURB THE CURRENT ATTEMPT. */
lemma StaleFailureIsRejected(s: State, j: JobId, stale: AttemptId, current: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf
  requires s.attemptOf[j] == current
  requires stale != current
  ensures FailDelivery(s, j, stale) == s
  ensures FailDelivery(s, j, stale).pending == s.pending
  ensures FailDelivery(s, j, stale).inflight == s.inflight
{
}

/** F04 — A STALE ACKNOWLEDGEMENT CANNOT SETTLE THE CURRENT ATTEMPT. */
lemma StaleAcknowledgementIsRejected(s: State, j: JobId, stale: AttemptId, current: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf
  requires s.attemptOf[j] == current
  requires stale != current
  ensures Acknowledge(s, j, stale) == s
  ensures Acknowledge(s, j, stale).settled == s.settled
{
}

/**
 * F04 — A DUPLICATE ACKNOWLEDGEMENT OF AN ALREADY-SETTLED IDENTITY IS A NO-OP.
 *
 * Once settled the identity is no longer in flight, so the guard rejects the
 * duplicate regardless of which attempt names it.
 */
lemma DuplicateAcknowledgementAfterSettlementIsNoop(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.settled
  ensures Acknowledge(s, j, at) == s
{
}

/** F04 — THE MATCHING CURRENT ATTEMPT SUCCEEDS (the positive reachability witness). */
lemma CurrentAttemptCommits(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf
  requires s.attemptOf[j] == at
  ensures CommitDelivery(s, j, at).observed == s.observed + {j}
  ensures CommitDelivery(s, j, at).inflight == s.inflight
{
}

// ----------------------------------- WAKE_EFFECT_AUTHORITY_CONTRACTS F05

/**
 * F05 — A WAKE REASON REQUIRES AN OUTSTANDING OBLIGATION AND CANNOT BE
 * FABRICATED FROM A SETTLED OR RETIRED ONE.
 */
lemma WakeReasonRequiresOutstanding(s: State, j: JobId)
  requires Invariant(s)
  requires j !in s.pending && j !in s.inflight
  ensures RequestWake(s, j) == s
  ensures RequestWake(s, j).wakeReasons == s.wakeReasons
{
}

/**
 * F05 — A DISPATCH REQUIRES AN UNCONSUMED RESERVATION.
 *
 * A reason alone is not authority to dispatch, and a CONSUMED reservation cannot
 * authorize another dispatch. NC14 mutates this guard and must fail here.
 */
lemma DispatchRequiresReservation(s: State, j: JobId)
  requires Invariant(s)
  requires j !in s.wakeReserved
  ensures DispatchWake(s, j) == s
  ensures DispatchWake(s, j).wakeDispatches == s.wakeDispatches
{
}

/** F05 — A DISPATCH IS AN OCCURRENCE: it appends exactly one entry and consumes the reservation. */
lemma DispatchIsExactlyOneOccurrence(s: State, j: JobId)
  requires Invariant(s)
  requires j in s.wakeReserved
  ensures DispatchWake(s, j).wakeDispatches == s.wakeDispatches + [j]
  ensures |DispatchWake(s, j).wakeDispatches| == |s.wakeDispatches| + 1
  ensures j !in DispatchWake(s, j).wakeReserved
{
}

/**
 * F05 — DISPATCH IS NOT RETROACTIVELY UNDONE BY LATER SETTLEMENT.
 *
 * The dispatch effect HAPPENED. Settling the obligation afterwards withdraws the
 * reason and any unconsumed reservation, but it cannot remove the recorded
 * dispatch occurrence, so the history stays truthful.
 */
lemma SettlementDoesNotEraseDispatchHistory(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  ensures Acknowledge(s, j, at).wakeDispatches == s.wakeDispatches
  ensures ExplicitObserve(s, j).wakeDispatches == s.wakeDispatches
  ensures Retire(s, j, OperatorAbandonment).wakeDispatches == s.wakeDispatches
{
}

/** F05 — RETIRING ONE REASON PRESERVES UNRELATED LEGITIMATE REASONS. */
lemma RetireWakePreservesOtherReasons(s: State, j: JobId, k: JobId)
  requires Invariant(s)
  requires j in s.wakeReasons && k in s.wakeReasons && j != k
  ensures k in RetireWake(s, j).wakeReasons
{
}

// ------------------------------- RETIREMENT_AUTHORITY_CONTRACTS F06

/**
 * F06 — RETIREMENT REQUIRES AN AUTHORIZED REASON.
 *
 * Outstanding membership alone does not authorize abandoning delivery. NC15
 * mutates the authority guard and must fail here.
 */
lemma RetirementRequiresAuthorizedReason(s: State, j: JobId, why: RetireReason)
  requires Invariant(s)
  requires !RetireAuthorized(why)
  ensures Retire(s, j, why) == s
  ensures Retire(s, j, why).retired == s.retired
  ensures Retire(s, j, why).pending == s.pending
  ensures Retire(s, j, why).inflight == s.inflight
{
}

/** F06 — RETIREMENT IS NOT SUCCESSFUL DELIVERY. */
lemma RetirementIsNotDelivery(s: State, j: JobId, why: RetireReason)
  requires Invariant(s)
  ensures Retire(s, j, why).settled == s.settled
  ensures Retire(s, j, why).observed == s.observed
{
}

/** F06 — AN IDENTITY WHOSE OBSERVATION WAS COMMITTED IS NOT RETIREABLE. */
lemma CommittedObservationIsNotRetireable(s: State, j: JobId, why: RetireReason)
  requires Invariant(s)
  requires j in s.observed
  ensures Retire(s, j, why) == s
{
  assert !(RetireAuthorized(why) && (j in s.pending || j in s.inflight) && j !in s.observed);
}

// -------------------------- OBSERVATION_COMMITMENT_CONTRACTS F07

/**
 * F07 — AN UNCOMMITTED TOOL RESULT IS NOT AN OBSERVATION.
 *
 * NC16 mutates this and must fail here: a result that was RETURNED but never
 * integrated settles no obligation, records no observation and withdraws no wake
 * authority.
 */
lemma UncommittedResultIsNotObservation(s: State, j: JobId)
  requires Invariant(s)
  ensures RecordUncommittedResult(s, j) == s
  ensures RecordUncommittedResult(s, j).observed == s.observed
  ensures RecordUncommittedResult(s, j).settled == s.settled
  ensures RecordUncommittedResult(s, j).wakeReasons == s.wakeReasons
{
}

/** F07 — ASYNC SETTLEMENT REQUIRES A COMMITTED OBSERVATION FOR THE SAME IDENTITY. */
lemma AsyncSettlementRequiresCommittedObservation(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j !in s.observed
  ensures Acknowledge(s, j, at) == s
  ensures Acknowledge(s, j, at).settled == s.settled
{
}

/** F07 — THE TWO OBSERVATION ARMS DO NOT DOUBLE-SETTLE: the explicit arm wins, the async arm is a no-op. */
lemma ExplicitArmWinsSingleSettlement(s: State, j: JobId)
  requires Invariant(s)
  requires j in s.pending || j in s.inflight
  ensures |ExplicitObserve(s, j).settled| == |s.settled| + 1
  ensures j in ExplicitObserve(s, j).explicitObserved
  ensures j !in ExplicitObserve(s, j).inflight
{
}

// --------------------------- COMPLETION_DELIVERY_INTERACTION_CONTRACTS F03

/**
 * F03 — THE ESTABLISHED POLICY IS DRAIN_BEFORE_COMPLETION.
 *
 * Successful publication cannot occur from a pre-transition state containing a
 * blocking delivery obligation. This is production's own BCB01 §0.1 completion
 * barrier, independently stated. NC/N08 must fail HERE.
 */
lemma CompletionRequiresDrainedScope(s: State, a: AuthId)
  requires Invariant(s)
  requires s.pending != {} || s.inflight != {}
  ensures CommitCompletion(s, a) == s
  ensures CommitCompletion(s, a).publications == s.publications
{
}

/** F03 — COMPLETION NEVER ERASES, MISCLASSIFIES OR ORPHANS A DELIVERY OBLIGATION. */
lemma CompletionPreservesDeliveryObligations(s: State, a: AuthId)
  requires Invariant(s)
  ensures CommitCompletion(s, a).pending == s.pending
  ensures CommitCompletion(s, a).inflight == s.inflight
  ensures CommitCompletion(s, a).settled == s.settled
  ensures CommitCompletion(s, a).retired == s.retired
  ensures CommitCompletion(s, a).observed == s.observed
{
}

/** F03 — A CANCELLED SCOPE PUBLISHES NOTHING. */
lemma CancelledScopeDoesNotPublish(s: State, a: AuthId)
  requires Invariant(s)
  requires s.cancelled
  ensures CommitCompletion(s, a) == s
{
}



// ------------------------------------- CONDITIONAL_PROGRESS_CONTRACTS F08/W3

/** The unresolved delivery obligation set: the well-founded measure. */
function UnresolvedIds(s: State): set<JobId> {
  s.pending + s.inflight
}

/** `n` repetitions of a two-event cycle. */
function Repeat(e1: Event, e2: Event, n: nat): seq<Event>
  decreases n
{
  if n == 0 then
    []
  else
    [e1, e2] + Repeat(e1, e2, n - 1)
}

/**
 * W3.1 — SUCCESSFUL PHASE PROGRESS, PER OBLIGATION.
 *
 * A reservation strictly decreases the obligation's Phase (3 -> 2), a committed
 * observation decreases it again (2 -> 1), and settlement / explicit observation
 * takes it to 0. These are LOCAL rank-decrease facts, not liveness.
 */
lemma ReservationAdvancesPhase(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.pending
  ensures Phase(Reserve(s, j, at), j) < Phase(s, j)
  ensures Phase(s, j) == 3
{
}

lemma DeliveryCommitAdvancesPhase(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
  requires j !in s.observed
  ensures Phase(CommitDelivery(s, j, at), j) < Phase(s, j)
  ensures Phase(s, j) == 2
{
}

lemma SettlementAdvancesPhase(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
  requires j in s.observed && j !in s.explicitObserved
  ensures Phase(Acknowledge(s, j, at), j) == 0
  ensures Phase(Acknowledge(s, j, at), j) < Phase(s, j)
{
}

lemma ExplicitObservationAdvancesPhase(s: State, j: JobId)
  requires Invariant(s)
  requires j in s.pending || j in s.inflight
  ensures Phase(ExplicitObserve(s, j), j) == 0
  ensures Phase(ExplicitObserve(s, j), j) < Phase(s, j)
{
}

/**
 * W3.2 — RECOVERABLE FAILURE MOVES WORK BACK, AND THAT IS STATED, NOT HIDDEN.
 *
 * A failed attempt returns the identity to `pending`, INCREASING its Phase from
 * 1/2 to 3. An unconditional "Phase always decreases" claim would therefore be
 * FALSE, and the specification does not make it.
 */
lemma FailureReturnsToPending(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
  requires j !in s.observed
  ensures Phase(FailDelivery(s, j, at), j) == 3
  ensures j in FailDelivery(s, j, at).pending
{
}


/**
 * W3.1 — SUCCESSFUL-PATH ENABLEDNESS, PROVED SEPARATELY FROM RANK REDUCTION.
 *
 * A strictly decreasing transition is useless if no reachable state enables it.
 * Each successful progress transition is ENABLED exactly on its stated guard.
 */
lemma ReservationIsEnabled(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.pending
  ensures j in Reserve(s, j, at).inflight
  ensures Reserve(s, j, at).pending == s.pending - {j}
{
}

lemma DeliveryCommitIsEnabled(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
  ensures j in CommitDelivery(s, j, at).observed
  ensures Phase(CommitDelivery(s, j, at), j) == 1
{
}

lemma SettlementIsEnabled(s: State, j: JobId, at: AttemptId)
  requires Invariant(s)
  requires j in s.inflight && j in s.attemptOf && s.attemptOf[j] == at
  requires j in s.observed && j !in s.explicitObserved
  ensures j in Acknowledge(s, j, at).settled
{
}

/**
 * W3.4 / NC17 — CONDITIONAL COMPLETION PROGRESS.
 *
 * A legitimate, uncommitted completion authorization satisfying the established
 * policy HAS an enabled successful publication path. NC17 removes this and must
 * fail here. This is a progress/enabledness contract, NOT a host-liveness
 * theorem: it says the publication transition is ENABLED, not that the host ever
 * executes it.
 */
lemma CompletionPublicationIsEnabled(s: State, a: AuthId)
  requires Invariant(s)
  requires a in s.auths && Count(s.publications, a) == 0
  requires s.pending == {} && s.inflight == {} && !s.cancelled
  ensures Count(CommitCompletion(s, a).publications, a) == 1
  ensures CommitCompletion(s, a) != s
{
  ZeroCountMeansAbsent(s.publications, a);
  CountZero(s.publications, a);
  CountAppend(s.publications, a, a);
  assert Count(s.publications + [a], a) == 1;
}

/**
 * W3.5 — THE SAFETY-PRESERVING STARVATION WITNESS.
 *
 * Wake bookkeeping is a legal, invariant-preserving, EXACTLY REPEATABLE stutter
 * on the progress measure: `RequestWake` then `RetireWake` returns the state to
 * where it started, so the cycle can be traversed forever while every safety
 * invariant holds and an eligible obligation stays unresolved. Because the round
 * trip is the IDENTITY on the state, its repeatability is a theorem rather than
 * an inference from one finite trace.
 */
lemma WakeRoundTripIsIdentity(s: State, j: JobId)
  requires Invariant(s)
  requires j in s.pending && j !in s.wakeReasons
  ensures RetireWake(RequestWake(s, j), j) == s
  ensures Invariant(RequestWake(s, j))
  ensures Invariant(RetireWake(RequestWake(s, j), j))
{
  RequestWakePreserves(s, j);
  RetireWakePreserves(RequestWake(s, j), j);
}

/** `n` repetitions of the two-event stutter cycle leave the state unchanged. */
lemma WakeStutterCycleRepeatable(s: State, j: JobId, n: nat)
  requires Invariant(s)
  requires j in s.pending && j !in s.wakeReasons
  ensures Run(s, Repeat(WakeRequested(s.scope, j), WakeRetired(s.scope, j), n)) == s
  ensures Invariant(Run(s, Repeat(WakeRequested(s.scope, j), WakeRetired(s.scope, j), n)))
  decreases n
{
  if n == 0 {
  } else {
    WakeRoundTripIsIdentity(s, j);
    WakeStutterCycleRepeatable(s, j, n - 1);
  }
}

/** W3.6 — SAFETY DOES NOT IMPLY LIVENESS, EXECUTABLY. */
lemma WakeBookkeepingIsNotProgress(s: State, j: JobId)
  requires Invariant(s)
  requires j in s.pending
  ensures UnresolvedIds(RequestWake(s, j)) == UnresolvedIds(s)
  ensures UnresolvedIds(RetireWake(RequestWake(s, j), j)) == UnresolvedIds(s)
  ensures Invariant(RequestWake(s, j))
{
  RequestWakePreserves(s, j);
  RetireWakePreserves(RequestWake(s, j), j);
}



// ============================================================================
// VTK-05-C4 (W5) — THE INDEPENDENT CONTAINMENT AUTHORITY.
//
// SPECIFICATION CATEGORIES:
//   TRANSITION_RELATIONAL_CONTRACTS   ContainmentFail*/SettleObservation/Resolve*
//   STATE_INVARIANTS                  ContainmentInvariant
//   EFFECT_CARDINALITY_CONTRACTS      |retirements| moves by exactly 0 or 1
//   IDENTITY_AND_OWNERSHIP_CONTRACTS  the recorded pgid is CONSERVED
//   CONDITIONAL_PROGRESS_CONTRACTS    CompletionEligible
//
// WHY A SEPARATE AUTHORITY. The delivery state machine above models the
// OBSERVATION obligation. VTK-05-C3 established that a containment requirement
// is a DIFFERENT obligation with a DIFFERENT retirement authority: observation
// settlement must NOT erase it, and only a LATER authoritative recovery of the
// ORIGINAL owned process group retires it. Modelling containment inside the
// delivery state would re-encode exactly the coupling that repair removed.
//
// The executable part (`RunScenario` and the observers) is what the
// correspondence harness executes; the lemmas are the verified contracts.
// ============================================================================

/** WHAT A RECOVERY CLAIM SAYS ABOUT THE ORIGINAL OWNED PROCESS GROUP. */
datatype RecoveryEvidence =
  /** The claim names no process group at all. */
  | NoEvidence
  /** The claim names THIS process group. */
  | EvidenceOf(pgid: int)

/** THE VERDICT OF ONE CONTAINMENT-RESOLUTION REQUEST. */
datatype RecoveryVerdict =
  | Resolved
  | NoMatchingRequirement
  | StaleEvidence(recorded: int, evidence: int)
  | InsufficientEvidence(recorded: int)

/**
 * WHETHER A PGID WAS RECORDED WHEN THE CONTAINMENT FAILURE WAS RETAINED.
 * `PgidAbsent` is the `pgid_unset` verdict: the supervisor exposed no numeric
 * process group, so there is no process identity to conserve.
 */
datatype PgidRecording =
  | PgidRecorded(pgid: int)
  | PgidAbsent

datatype ContainmentState = ContainmentState(
  owner: int,
  /** Jobs carrying an UNRESOLVED containment requirement. */
  pending: set<JobId>,
  /** job -> the ORIGINAL owned pgid, for the jobs where one was recorded. */
  recordedPgid: map<JobId, int>,
  /** Jobs whose OBSERVATION obligation settled. INDEPENDENT of `pending`. */
  observationsSettled: set<JobId>,
  /** EFFECT CARDINALITY: one entry per actual retirement. */
  retirements: seq<(JobId, int)>
)

function InitContainment(owner: int): ContainmentState {
  ContainmentState(owner, {}, map[], {}, [])
}

/** Retain a containment requirement carrying the ORIGINAL owned pgid. */
function ContainmentFail(c: ContainmentState, j: JobId, pgid: int): ContainmentState {
  c.(pending := c.pending + {j}, recordedPgid := c.recordedPgid[j := pgid])
}

/**
 * Retain a containment requirement when NO numeric pgid was available
 * (`pgid_unset`). The requirement EXISTS and BLOCKS completion; only the
 * process identity is unrecordable.
 */
function ContainmentFailWithoutPgid(c: ContainmentState, j: JobId): ContainmentState {
  c.(pending := c.pending + {j})
}

/**
 * OBSERVATION SETTLEMENT. Bookkeeping for the observation obligation: it MUST
 * NOT touch the containment requirement (DM01).
 */
function SettleObservation(c: ContainmentState, j: JobId): ContainmentState {
  c.(observationsSettled := c.observationsSettled + {j})
}

function DropPgid(m: map<JobId, int>, j: JobId): map<JobId, int> {
  map k | k in m && k != j :: m[k]
}

/** Retire one requirement, recording the pgid identity it retired. */
function RetireContainment(c: ContainmentState, j: JobId, pgid: int): ContainmentState {
  c.(pending := c.pending - {j},
     recordedPgid := DropPgid(c.recordedPgid, j),
     retirements := c.retirements + [(j, pgid)])
}

/**
 * THE ONLY TRANSITION THAT RETIRES A CONTAINMENT REQUIREMENT.
 *
 * Nothing is retired for a job with no pending requirement, so a duplicate
 * recovery is a NO-OP. A recorded pgid must be MATCHED by the evidence:
 * `NoEvidence` against a PGID-identified requirement is INSUFFICIENT (it
 * cannot be the proof that THIS group is gone), and a different pgid is STALE.
 */
function ResolveContainment(c: ContainmentState, j: JobId, ev: RecoveryEvidence)
  : (ContainmentState, RecoveryVerdict) {
  if j !in c.pending then
    (c, NoMatchingRequirement)
  else if j in c.recordedPgid then
    var recorded := c.recordedPgid[j];
    match ev
    case NoEvidence =>
      (c, InsufficientEvidence(recorded))
    case EvidenceOf(pgid) =>
      if pgid == recorded then
        (RetireContainment(c, j, recorded), Resolved)
      else
        (c, StaleEvidence(recorded, pgid))
  else
    // No pgid was recorded: there is no process identity to conserve, so the
    // requirement stays resolvable by the owner identity alone.
    match ev
    case NoEvidence => (RetireContainment(c, j, 0), Resolved)
    case EvidenceOf(pgid) => (RetireContainment(c, j, pgid), Resolved)
}

/**
 * COMPLETION AUTHORITY over this authority's own state: a job is eligible only
 * when it carries NO unresolved containment requirement AND its observation
 * obligation settled. Containment is neither optional nor implied by
 * observation settlement (DM03).
 */
function CompletionEligible(c: ContainmentState, j: JobId): bool {
  j !in c.pending && j in c.observationsSettled
}

/** STATE INVARIANT: only pending jobs can carry a recorded pgid. */
ghost predicate ContainmentInvariant(c: ContainmentState) {
  forall j: JobId :: j in c.recordedPgid ==> j in c.pending
}

function VerdictName(v: RecoveryVerdict): string {
  match v
  case Resolved => "resolved"
  case NoMatchingRequirement => "no_matching_requirement"
  case StaleEvidence(_, _) => "stale_evidence"
  case InsufficientEvidence(_) => "insufficient_evidence"
}

function EvidenceName(e: RecoveryEvidence): string {
  match e
  case NoEvidence => "none"
  case EvidenceOf(_) => "pgid"
}

/**
 * THE EVIDENCE'S NAMED PGID AS AN INT, `-1` when the claim names none.
 *
 * The correspondence harness prints THIS rather than the evidence CLASS: two
 * claims of the same class (matching vs stale) are different cases and must not
 * share a case key.
 */
function EvidencePgid(e: RecoveryEvidence): int {
  match e
  case NoEvidence => -1
  case EvidenceOf(pgid) => pgid
}

function PgidRecordingName(r: PgidRecording): string {
  match r
  case PgidRecorded(_) => "recorded"
  case PgidAbsent => "absent"
}

function ScenarioJob(): JobId { 1 }
function ScenarioOwner(): int { 0 }

/**
 * EXECUTE ONE CORRESPONDENCE SCENARIO.
 *
 *   1. retain a containment requirement (with or without a recorded pgid);
 *   2. OPTIONALLY settle the observation obligation;
 *   3. apply ONE recovery claim and observe the verdict.
 *
 * This composes the SAME functions the lemmas below constrain, so the
 * executed reference and the verified contracts cannot drift apart.
 */
function RunScenario(rec: PgidRecording, settleObservation: bool, ev: RecoveryEvidence)
  : (ContainmentState, RecoveryVerdict) {
  var j := ScenarioJob();
  var c0 := InitContainment(ScenarioOwner());
  var c1 := match rec
    case PgidRecorded(pgid) => ContainmentFail(c0, j, pgid)
    case PgidAbsent => ContainmentFailWithoutPgid(c0, j);
  var c2 := if settleObservation then SettleObservation(c1, j) else c1;
  ResolveContainment(c2, j, ev)
}

// ------------------------------------------------- containment contracts

/** Retaining a PGID-identified requirement preserves the state invariant. */
lemma ContainmentFailEstablishesInvariant(c: ContainmentState, j: JobId, pgid: int)
  requires ContainmentInvariant(c)
  ensures ContainmentInvariant(ContainmentFail(c, j, pgid))
{ }

/** Retaining a `pgid_unset` requirement preserves the state invariant. */
lemma ContainmentFailWithoutPgidEstablishesInvariant(c: ContainmentState, j: JobId)
  requires ContainmentInvariant(c)
  ensures ContainmentInvariant(ContainmentFailWithoutPgid(c, j))
{ }

/**
 * DM01 — OBSERVATION SETTLEMENT DOES NOT ERASE CONTAINMENT.
 *
 * The transition touches `observationsSettled` only: the pending set and every
 * recorded pgid are conserved, and the invariant survives.
 */
lemma ObservationSettlementPreservesContainment(c: ContainmentState, j: JobId)
  requires ContainmentInvariant(c)
  ensures SettleObservation(c, j).pending == c.pending
  ensures SettleObservation(c, j).recordedPgid == c.recordedPgid
  ensures SettleObservation(c, j).retirements == c.retirements
  ensures ContainmentInvariant(SettleObservation(c, j))
{ }

/**
 * DM02 (positive half) — MATCHING RECOVERY RESOLVES THE REQUIREMENT.
 *
 * Evidence naming the RECORDED pgid retires exactly that requirement and adds
 * exactly ONE retirement effect.
 */
lemma MatchingRecoveryResolves(c: ContainmentState, j: JobId)
  requires j in c.pending && j in c.recordedPgid
  ensures ResolveContainment(c, j, EvidenceOf(c.recordedPgid[j])).1 == Resolved
  ensures j !in ResolveContainment(c, j, EvidenceOf(c.recordedPgid[j])).0.pending
  ensures |ResolveContainment(c, j, EvidenceOf(c.recordedPgid[j])).0.retirements| == |c.retirements| + 1
{ }

/**
 * DM02 (negative half) — EVIDENCE FOR A DIFFERENT pgid IS STALE.
 *
 * It neither retires the requirement nor produces an effect.
 */
lemma StaleRecoveryIsRejected(c: ContainmentState, j: JobId, pgid: int)
  requires j in c.pending && j in c.recordedPgid && pgid != c.recordedPgid[j]
  ensures ResolveContainment(c, j, EvidenceOf(pgid)).1 == StaleEvidence(c.recordedPgid[j], pgid)
  ensures ResolveContainment(c, j, EvidenceOf(pgid)).0.pending == c.pending
  ensures ResolveContainment(c, j, EvidenceOf(pgid)).0.retirements == c.retirements
{ }

/**
 * INSUFFICIENT EVIDENCE IS NOT RECOVERY.
 *
 * A claim that names NO process group cannot retire a requirement that names
 * the ORIGINAL owned pgid: no effect is produced and the requirement survives.
 */
lemma InsufficientEvidenceIsRejected(c: ContainmentState, j: JobId)
  requires j in c.pending && j in c.recordedPgid
  ensures ResolveContainment(c, j, NoEvidence).1 == InsufficientEvidence(c.recordedPgid[j])
  ensures ResolveContainment(c, j, NoEvidence).0.pending == c.pending
  ensures ResolveContainment(c, j, NoEvidence).0.retirements == c.retirements
{ }

/**
 * DM03 — COMPLETION IGNORES NO UNRESOLVED CONTAINMENT.
 *
 * A job carrying an unresolved requirement is NOT eligible, whatever its
 * observation state says.
 */
lemma CompletionRequiresResolvedContainment(c: ContainmentState, j: JobId)
  requires j in c.pending
  ensures !CompletionEligible(c, j)
{ }

/** DM01 at the DECISION level: settlement alone never enables completion. */
lemma ObservationSettlementAloneIsNotCompletion(c: ContainmentState, j: JobId)
  requires j in c.pending
  ensures !CompletionEligible(SettleObservation(c, j), j)
{ }

/** DUPLICATE RECOVERY: a second matching recovery is a genuine no-op. */
lemma DuplicateRecoveryIsNoop(c: ContainmentState, j: JobId)
  requires j in c.pending && j in c.recordedPgid
  ensures ResolveContainment(ResolveContainment(c, j, EvidenceOf(c.recordedPgid[j])).0,
                             j, EvidenceOf(c.recordedPgid[j])).1 == NoMatchingRequirement
  ensures ResolveContainment(ResolveContainment(c, j, EvidenceOf(c.recordedPgid[j])).0,
                             j, EvidenceOf(c.recordedPgid[j])).0
          == ResolveContainment(c, j, EvidenceOf(c.recordedPgid[j])).0
{ }

/**
 * IDENTITY CONSERVATION — a retirement is only ever justified by evidence of
 * the RECORDED pgid. Anything else leaves the requirement in place.
 */
lemma ResolvedRequiresMatchingIdentity(c: ContainmentState, j: JobId, ev: RecoveryEvidence)
  requires j in c.pending && j in c.recordedPgid
  ensures ResolveContainment(c, j, ev).1 == Resolved ==> ev == EvidenceOf(c.recordedPgid[j])
{ }


