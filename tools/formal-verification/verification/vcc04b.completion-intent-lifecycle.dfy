// ACT-CLINEMM-VCC-04B — COMPLETION-INTENT LIFECYCLE KERNEL.
//
// WHAT THIS IS. A directly verified transition system of the REPAIRED
// completion-candidate lifecycle in
// `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:
//
//   * the turn-scoped promotion target  `pendingCompletionAuthorityRow`
//   * the identity-fenced deferred barrier `deferredCompletionBarrier`
//     (which owns `completionAuthorityRow` after VCC-03I-R)
//   * the promotion seam `promoteCompletionAuthorityMarker`
//   * the deferred release `reevaluateDeferredCompletionBarrier`
//
// WHY A HAND-AUTHORED MODEL AND NOT A LemmaScript OVERLAY. The pinned
// translator (lemmascript 0.6.21) does not carry quantified contracts over a
// state machine with sequence-valued ghost history (the same limit recorded by
// VCC-04A). The verified functions below ARE the executed reference that
// `harness_vcc04b_correspondence.dfy` runs and that
// `vcc04b.differential.ts` compares case-by-case against the actual
// production seam.
//
// THE ABSTRACTION (declared, not hidden).
//   * `Owner` is the OCURRING triple `{sessionId, taskId, epoch}`: the two
//     strings are represented by order-preserving tokens (the adapter maps a
//     concrete session/task string to a token), and `epoch` is the JS number
//     used by `MessageIdMinter.epoch`.
//   * `Candidate.id` is the row identity (`ClineMessage.ts`, the JS number
//     minted by `MessageIdMinter` — injective in the tested domain).
//   * `Candidate.payload` is an ABSTRACT payload token. Production compares
//     the exact report text; the adapter maps the text to a token by the
//     identity function on the roster's report strings, so token equality IS
//     exact text equality on the exercised domain (`Candidate.payload: nat`).
//   * `Candidate.valid` is the candidate's substative validity. PRODUCTION HAS
//     NO INDEPENDENT CANDIDATE-VALIDITY AUTHORITY: the only production
//     invalidations are identity-based supersession (a fresh candidate with a
//     different row identity) and ownership drift (session/task/epoch). The
//     kernel carries `valid` as an INPUT so F03 can be stated exactly, and the
//     evidence record declares the missing production authority rather than
//     reading "no replacement" as validity.
//   * `blocked` models the genuine hold predicates (pending prompt / active
//     owner run / unconsumed owned terminal result / containment failure).
//   * `elmAuthorized` models the Elm completion-authority decision. It is an
//     INPUT here; the adapter derives it from the real Elm kernel.
//   * `committed` models the completed-phase / commit decision (the production
//     phase writer `session-event-turn-complete-completed`). The production
//     authoritative-commit EVENT is NOT directly observable; the evidence
//     record classifies AUTHORITATIVE_COMMIT_CARDINALITY=NOT_OBSERVED.
//   * `promotions` is the GHOST effect history: one entry per authoritative
//     promotion emission, recording the exact selected candidate (id+payload).
//
// NOTHING HERE CLAIMS: asynchronous/scheduler liveness, real provider
// dispatch, GUI rendering, or historical incident causality.

/** The completion owner identity triple `{sessionId, taskId, epoch}`. */
datatype Owner = Owner(sessionId: nat, taskId: nat, epoch: nat)

/** One accepted completion candidate: row identity, abstract payload, validity. */
datatype Candidate = Candidate(id: nat, payload: nat, valid: bool)

/** Optional candidate (the production branch is candidate-less-legal). */
datatype MaybeCandidate = NoCandidate | CandidateOf(c: Candidate)

/** The deferred completion barrier: owner, held candidate (or none), reason. */
datatype Barrier = NoBarrier | Barrier(owner: Owner, held: MaybeCandidate, reason: nat)

/**
 * THE LIFECYCLE STATE.
 *
 * `turn`                = `pendingCompletionAuthorityRow` (turn-scoped target)
 * `barrier`             = `deferredCompletionBarrier` (identity-fenced, owns
 *                         an optional `completionAuthorityRow`)
 * `superseded`          = `supersededCompletionAuthorityRows` (observable; the
 *                         production list is drained at the turn boundary and
 *                         at a published promotion)
 * `supersededHistory`   = GHOST append-only history of superseded identities
 * `blocked`             = genuine hold predicates (input)
 * `elmAuthorized`       = Elm completion-authority decision (input)
 * `committed`           = completed-phase / commit decision
 * `promotions`          = GHOST effect history of authoritative promotions
 */
datatype State = State(
    owner: Owner,
    turn: MaybeCandidate,
    barrier: Barrier,
    superseded: seq<nat>,
    supersededHistory: seq<nat>,
    blocked: bool,
    elmAuthorized: bool,
    committed: bool,
    promotions: seq<Candidate>
)

/** The initial state: one owner, no candidate, no barrier, nothing pending. */
function InitialState(owner: Owner): State {
    State(owner, NoCandidate, NoBarrier, [], [], false, true, false, [])
}

/** Does the optional candidate carry identity `id`? */
predicate HoldsId(m: MaybeCandidate, id: nat) {
    m.CandidateOf? && m.c.id == id
}

/** Does the barrier hold candidate identity `id`? */
predicate BarrierHoldsId(b: Barrier, id: nat) {
    b.Barrier? && b.held.CandidateOf? && b.held.c.id == id
}

/** Is `id` a live candidate identity (turn target or barrier-held)? */
predicate LiveId(s: State, id: nat) {
    HoldsId(s.turn, id) || BarrierHoldsId(s.barrier, id)
}

/** The barrier belongs to the CURRENT owner (the production identity fence). */
predicate BarrierAtOwner(s: State) {
    s.barrier.Barrier? && s.barrier.owner == s.owner
}

/** The barrier is live for a FOREIGN owner. */
predicate BarrierForeign(s: State) {
    s.barrier.Barrier? && s.barrier.owner != s.owner
}

/** The held candidate of a barrier, if any. */
function HeldOf(b: Barrier): MaybeCandidate {
    match b
    case NoBarrier => NoCandidate
    case Barrier(_, h, _) => h
}

/** The selected promotion target: the turn's target, else the barrier's held. */
function Selected(s: State): MaybeCandidate {
    match s.turn
    case CandidateOf(t) => CandidateOf(t)
    case NoCandidate => HeldOf(s.barrier)
}

/** Does the selected target exist and is it valid? */
function SelectedValid(s: State): bool {
    match Selected(s)
    case CandidateOf(c) => c.valid
    case NoCandidate => false
}

/** A FIXED-IDENTITY view: the turn is empty or holds `id`. */
predicate TurnNoneOrId(s: State, id: nat) {
    match s.turn
    case NoCandidate => true
    case CandidateOf(t) => t.id == id
}

/** A valid held candidate with exact identity and payload, at the current owner. */
predicate HeldValid(s: State, id: nat, payload: nat) {
    match s.barrier
    case Barrier(o, h, _) =>
        o == s.owner && h.CandidateOf? && h.c.id == id && h.c.payload == payload && h.c.valid
    case NoBarrier => false
}

/** At most one promotion effect, and a promotion implies a commit decision. */
predicate PromotionsConsistent(s: State) {
    |s.promotions| <= 1 && (|s.promotions| == 1 ==> s.committed)
}

/** No live candidate identity has ever been superseded. */
predicate LiveNotSuperseded(s: State) {
    forall id :: LiveId(s, id) ==> !(id in s.supersededHistory)
}

// ============================================================================
// TRANSITIONS — one per production microstep the adapter can execute.
// ============================================================================

/**
 * ACCEPT — a completion candidate is accepted into the current turn
 * (`retainCompletionAuthorityTarget`).
 *
 * Supersession is IDENTITY-based: a candidate with a DIFFERENT row identity
 * displaces the turn target and the barrier-held candidate (they become
 * superseded provisional rows); the SAME identity is the in-place finalization
 * of the current attempt and manufactures no new attempt.
 *
 * Precondition: a fresh identity has never been superseded (production row
 * identities are minted fresh by `MessageIdMinter`).
 */
function Accept(s: State, id: nat, payload: nat): State
    requires !(id in s.supersededHistory)
{
    var turnId := if s.turn.CandidateOf? then s.turn.c.id else 0;
    var turnHasOther := s.turn.CandidateOf? && turnId != id;
    var heldId := if s.barrier.Barrier? && s.barrier.held.CandidateOf? then s.barrier.held.c.id else 0;
    var heldHasOther :=
        s.barrier.Barrier? && s.barrier.held.CandidateOf? && heldId != id;
    var newlySuperseded :=
        (if turnHasOther then [turnId] else []) + (if heldHasOther then [heldId] else []);
    var barrier' :=
        if heldHasOther then
            var b := s.barrier;
            Barrier(b.owner, NoCandidate, b.reason)
        else s.barrier;
    s.(
        turn := CandidateOf(Candidate(id, payload, true)),
        barrier := barrier',
        superseded := s.superseded + newlySuperseded,
        supersededHistory := s.supersededHistory + newlySuperseded
    )
}

/**
 * HOLD — register / re-register the deferred barrier at the CURRENT owner
 * (BCB hold, Elm withhold, containment-failure hold, unrecoverable-settled
 * hold, deferred re-withhold).
 *
 * `heldCompletionAuthorityRowField`: the current turn's promotion target if
 * present, otherwise the candidate the previous barrier already owns IF AND
 * ONLY IF that barrier has the SAME owner identity triple. A foreign barrier's
 * candidate is NEVER inherited.
 */
function Hold(s: State, reason: nat): State {
    var inherited: MaybeCandidate :=
        match s.turn
        case CandidateOf(t) => CandidateOf(t)
        case NoCandidate =>
            match s.barrier
            case Barrier(o, h, _) => if o == s.owner then h else NoCandidate
            case NoBarrier => NoCandidate;
    s.(barrier := Barrier(s.owner, inherited, reason))
}

/**
 * CONTINUATION — the turn boundary `pending_prompt_submitted`: the turn-scoped
 * promotion target and the supersession bookkeeping are released, the deferred
 * barrier (and the candidate it owns) survives the turn it spans.
 */
function Continuation(s: State): State {
    s.(turn := NoCandidate, superseded := [])
}

/** Mark every live occurrence of candidate identity `id` with validity `v`. */
function MarkValidity(m: MaybeCandidate, id: nat, v: bool): MaybeCandidate {
    match m
    case NoCandidate => NoCandidate
    case CandidateOf(c) =>
        if c.id == id then CandidateOf(Candidate(c.id, c.payload, v)) else CandidateOf(c)
}

/**
 * INVALIDATE — INDEPENDENT invalidation of candidate identity `id`
 * (substantive new work admitted / a required evidence dependency withdrawn).
 * PRODUCTION HAS NO SUCH INDEPENDENT AUTHORITY; see the header. The transition
 * exists so F03 is stated exactly over the model, and its absence in
 * production is a declared boundary, never silently read as validity.
 */
function Invalidate(s: State, id: nat): State {
    var barrier' :=
        match s.barrier
        case NoBarrier => NoBarrier
        case Barrier(o, h, r) => Barrier(o, MarkValidity(h, id, false), r);
    s.(turn := MarkValidity(s.turn, id, false), barrier := barrier')
}

/** REVALIDATE — legitimate revalidation of candidate identity `id`. */
function Revalidate(s: State, id: nat): State {
    var barrier' :=
        match s.barrier
        case NoBarrier => NoBarrier
        case Barrier(o, h, r) => Barrier(o, MarkValidity(h, id, true), r);
    s.(turn := MarkValidity(s.turn, id, true), barrier := barrier')
}

/** SET_BLOCKED — a genuine blocker becomes active / clears (an authorized input). */
function SetBlocked(s: State, b: bool): State {
    s.(blocked := b)
}

/** SET_ELM — the Elm completion-authority decision (an authorized input). */
function SetElm(s: State, a: bool): State {
    s.(elmAuthorized := a)
}

/** OWNER_CHANGE — session / task / epoch changes (a new owner identity). */
function OwnerChange(s: State, o: Owner): State {
    s.(owner := o)
}

/**
 * END_TURN — the turn-complete completion evaluation (Site A).
 *
 * A valid turn target under an authorized, unblocked evaluation commits
 * IMMEDIATELY and promotes that exact candidate (the incumbent immediate
 * path; candidate-less turns remain legal and commit without a promotion).
 * A blocked / negative-Elm / invalid-candidate evaluation registers the
 * deferred barrier instead — that is the HOLD boundary.
 */
function EndTurn(s: State, reason: nat): State {
    if s.committed then s
    else if s.turn.CandidateOf? then
        var c := s.turn.c;
        if s.blocked || !s.elmAuthorized then Hold(s, reason)
        else if !c.valid then Hold(s, reason)
        else s.(turn := NoCandidate, committed := true, promotions := s.promotions + [c])
    else s
}

/**
 * REEVALUATE — the deferred release (`reevaluateDeferredCompletionBarrier`).
 *
 *   barrier absent            -> nothing to release
 *   foreign owner             -> the barrier is RETIRED with its candidate; no
 *                                commit and no promotion
 *   blocker / negative Elm    -> WITHHOLD (re-registered at the same owner and
 *                                keeps the candidate it owns)
 *   already committed         -> idempotent retirement, no duplicate effect
 *   candidate-less            -> authorized completion commits without any
 *                                promotion
 *   invalid candidate         -> NOT promotable until legitimately revalidated
 *   valid candidate           -> the SELECTED candidate is promoted EXACTLY
 */
function Reevaluate(s: State): State {
    match s.barrier
    case NoBarrier => s
    case Barrier(o, h, r) =>
        if o != s.owner then
            s.(barrier := NoBarrier)
        else if s.blocked || !s.elmAuthorized then
            s.(barrier := Barrier(s.owner, h, r))
        else if s.committed then
            s.(barrier := NoBarrier)
        else
            match Selected(s)
            case NoCandidate =>
                s.(barrier := NoBarrier, committed := true)
            case CandidateOf(c) =>
                if c.valid then
                    s.(
                        barrier := NoBarrier,
                        turn := NoCandidate,
                        committed := true,
                        superseded := [],
                        promotions := s.promotions + [c]
                    )
                else s
}

// ============================================================================
// F01 — A VALID HELD CANDIDATE IS CONSERVED ACROSS ARBITRARY FINITE
// NON-INVALIDATING CONTINUATIONS AND RE-HOLDS.
// ============================================================================

lemma ContinuationPreservesHeld(s: State, id: nat, payload: nat)
    requires HeldValid(s, id, payload)
    ensures HeldValid(Continuation(s), id, payload)
{
}

/** The turn is empty or holds the SAME valid candidate as the barrier. */
predicate TurnNoneOrSameCandidate(s: State, id: nat, payload: nat) {
    match s.turn
    case NoCandidate => true
    case CandidateOf(t) => t.id == id && t.payload == payload && t.valid
}

lemma HoldPreservesHeld(s: State, reason: nat, id: nat, payload: nat)
    requires HeldValid(s, id, payload)
    requires TurnNoneOrSameCandidate(s, id, payload)
    ensures HeldValid(Hold(s, reason), id, payload)
{
}

/** A non-invalidating lifecycle event: a continuation or a barrier re-hold. */
datatype NonInvalidatingEvent = NIContinuation | NIRehold(reason: nat)

/** Execute a finite sequence of non-invalidating events. */
function RunNonInvalidating(s: State, events: seq<NonInvalidatingEvent>): State
    decreases |events|
{
    if |events| == 0 then s
    else
        var next :=
            match events[0]
            case NIContinuation => Continuation(s)
            case NIRehold(r) => Hold(s, r);
        RunNonInvalidating(next, events[1..])
}

lemma NonInvalidatingRunsPreserveHeld(
    s: State,
    events: seq<NonInvalidatingEvent>,
    id: nat,
    payload: nat
)
    requires HeldValid(s, id, payload)
    requires TurnNoneOrSameCandidate(s, id, payload)
    ensures HeldValid(RunNonInvalidating(s, events), id, payload)
    ensures TurnNoneOrSameCandidate(RunNonInvalidating(s, events), id, payload)
    decreases |events|
{
    if |events| > 0 {
        var head := events[0];
        var next :=
            match head
            case NIContinuation => Continuation(s)
            case NIRehold(r) => Hold(s, r);
        if head.NIContinuation? {
            ContinuationPreservesHeld(s, id, payload);
            assert TurnNoneOrSameCandidate(next, id, payload);
        } else {
            HoldPreservesHeld(s, head.reason, id, payload);
            assert TurnNoneOrSameCandidate(next, id, payload);
        }
        assert HeldValid(next, id, payload);
        NonInvalidatingRunsPreserveHeld(next, events[1..], id, payload);
    }
}

// ============================================================================
// F02 — NEITHER INHERITANCE NOR PROMOTION CAN CROSS OWNERSHIP.
// ============================================================================

/** A foreign barrier's candidate is NEVER inherited by a re-registration. */
lemma ForeignHoldNeverInherits(s: State, reason: nat)
    requires BarrierForeign(s)
    requires s.turn == NoCandidate
    ensures HeldOf(Hold(s, reason).barrier) == NoCandidate
{
}

/** Hold always fences the barrier it registers to the CURRENT owner. */
lemma HoldFencesToCurrentOwner(s: State, reason: nat)
    ensures var b := Hold(s, reason).barrier;
            b.Barrier? && b.owner == s.owner
{
}

/** A foreign-owner reevaluation retires the barrier: no commit, no promotion. */
lemma ForeignReevaluateRetiresWithoutPromotion(s: State)
    requires BarrierForeign(s)
    ensures Reevaluate(s).promotions == s.promotions
    ensures Reevaluate(s).committed == s.committed
    ensures Reevaluate(s).barrier == NoBarrier
{
}

/** A new owner registering a barrier before a stale marker's next
 *  reevaluation cannot inherit the stale candidate, and the stale marker is
 *  then retired without promotion. */
lemma StaleMarkerCannotCrossNewOwner(s: State, newOwner: Owner, reason: nat)
    requires BarrierForeign(OwnerChange(s, newOwner))
    requires s.turn == NoCandidate
    ensures HeldOf(Hold(OwnerChange(s, newOwner), reason).barrier) == NoCandidate
{
}

// ============================================================================
// F03 — INVALIDATED CANDIDATES CANNOT BE PROMOTED UNTIL LEGITIMATELY
// REVALIDATED; A RESOLVED BLOCKER IS NOT ITSELF REPORT REVALIDATION.
// ============================================================================

lemma InvalidatedCandidateIsNotPromoted(s: State)
    requires BarrierAtOwner(s)
    requires !s.blocked && s.elmAuthorized && !s.committed
    requires Selected(s).CandidateOf? && !Selected(s).c.valid
    ensures Reevaluate(s).promotions == s.promotions
    ensures !Reevaluate(s).committed
    ensures Reevaluate(s) == s
{
}

lemma InvalidationMarksHeldCandidate(s: State, id: nat, p: nat)
    requires HeldValid(s, id, p)
    ensures match Invalidate(s, id).barrier
            case Barrier(o, h, _) => o == s.owner && h.CandidateOf? && h.c.id == id && !h.c.valid
            case NoBarrier => false
{
}

/** Resolving a genuine blocker (SetBlocked false) does NOT revalidate. */
lemma BlockerClearIsNotRevalidation(s: State, id: nat, p: nat)
    requires HeldValid(Invalidate(s, id), id, p) == false
    ensures HeldValid(SetBlocked(Invalidate(s, id), false), id, p) == false
{
}

/** An invalidated held candidate stays unpromotable after its blocker clears;
 *  the incumbent authority has no path from "blocker resolved" to validity. */
lemma InvalidatedHeldCandidateNotPromotedAfterBlockerClear(s: State, id: nat, p: nat)
    requires HeldValid(s, id, p)
    requires s.turn == NoCandidate
    requires !s.committed
    ensures var t := SetBlocked(Invalidate(s, id), false);
            Reevaluate(t).promotions == t.promotions && !Reevaluate(t).committed
{
    InvalidationMarksHeldCandidate(s, id, p);
}

/** Legitimate revalidation restores promotability exactly once. */
lemma RevalidatedCandidatePromotesAfterBlockerClear(s: State, id: nat, p: nat)
    requires HeldValid(s, id, p)
    requires s.turn == NoCandidate && !s.committed && s.elmAuthorized
    ensures var t := Revalidate(SetBlocked(Invalidate(s, id), false), id);
            Reevaluate(t).promotions == t.promotions + [Candidate(id, p, true)]
{
}

// ============================================================================
// F04 — FRESH VALID REPLACEMENT FOLLOWS INCUMBENT IDENTITY-BASED
// SUPERSESSION; SAME-IDENTITY UPDATE MANUFACTURES NO ATTEMPT; SUPERSEDED
// CANDIDATES CANNOT RETURN.
// ============================================================================

lemma FreshCandidateSupersedesHeld(
    s: State,
    oldId: nat,
    newId: nat,
    payload: nat,
    oldPayload: nat
)
    requires HeldValid(s, oldId, oldPayload)
    requires TurnNoneOrId(s, oldId)
    requires oldId != newId
    requires !(newId in s.supersededHistory)
    ensures oldId in Accept(s, newId, payload).superseded
    ensures oldId in Accept(s, newId, payload).supersededHistory
    ensures !LiveId(Accept(s, newId, payload), oldId)
    ensures Accept(s, newId, payload).turn == CandidateOf(Candidate(newId, payload, true))
    ensures !BarrierHoldsId(Accept(s, newId, payload).barrier, oldId)
{
}

lemma SameIdentityUpdateDoesNotSupersede(s: State, id: nat, payload: nat)
    requires !(id in s.supersededHistory)
    requires TurnNoneOrId(s, id)
    requires !(s.barrier.Barrier? && s.barrier.held.CandidateOf? && s.barrier.held.c.id != id)
    ensures Accept(s, id, payload).superseded == s.superseded
    ensures Accept(s, id, payload).supersededHistory == s.supersededHistory
    ensures Accept(s, id, payload).barrier == s.barrier
    ensures Accept(s, id, payload).turn == CandidateOf(Candidate(id, payload, true))
{
}

/** Accept only ever ADDS fresh-identity live state; the history is conserved. */
lemma AcceptPreservesLiveNotSuperseded(s: State, id: nat, payload: nat)
    requires LiveNotSuperseded(s)
    requires !(id in s.supersededHistory)
    ensures LiveNotSuperseded(Accept(s, id, payload))
{
    var t := Accept(s, id, payload);
    forall liveId | LiveId(t, liveId)
        ensures !(liveId in t.supersededHistory)
    {
        if liveId != id {
            // the only remaining live identity is `id`; anything else was cleared
        }
    }
}

lemma HoldPreservesLiveNotSuperseded(s: State, reason: nat)
    requires LiveNotSuperseded(s)
    ensures LiveNotSuperseded(Hold(s, reason))
{
    var t := Hold(s, reason);
    forall liveId | LiveId(t, liveId)
        ensures !(liveId in t.supersededHistory)
    {
    }
}

lemma ContinuationPreservesLiveNotSuperseded(s: State)
    requires LiveNotSuperseded(s)
    ensures LiveNotSuperseded(Continuation(s))
{
}

// A superseded identity is not re-acceptable: Accept is NOT ENABLED for it
// (requires !(id in s.supersededHistory)), and production mints fresh row
// identities. The enabledness precondition IS the no-return guard.

// ============================================================================
// F05 / F07 — THE SELECTED CANDIDATE'S IDENTITY AND PAYLOAD ARE PRESERVED
// EXACTLY; AN AUTHORIZED DEFERRED COMPLETION PROMOTES THAT EXACT CANDIDATE;
// CANDIDATE-LESS BRANCHES REMAIN LEGAL.
// ============================================================================

lemma AuthorizedDeferredCompletion(s: State)
    requires BarrierAtOwner(s)
    requires !s.blocked && s.elmAuthorized && !s.committed
    ensures Selected(s).NoCandidate? ==>
        (Reevaluate(s).committed && Reevaluate(s).barrier == NoBarrier &&
         Reevaluate(s).promotions == s.promotions)
    ensures (Selected(s).CandidateOf? && Selected(s).c.valid) ==>
        (Reevaluate(s).promotions == s.promotions + [Selected(s).c] &&
         Reevaluate(s).committed && Reevaluate(s).barrier == NoBarrier &&
         Reevaluate(s).turn == NoCandidate)
    ensures (Selected(s).CandidateOf? && !Selected(s).c.valid) ==>
        (Reevaluate(s) == s)
{
}

/** F06 — genuine blockers and negative Elm decisions prevent promotion and
 *  successful authorization; nothing is settled by this kernel. */
lemma BlockerOrNegativeElmWithholds(s: State)
    requires BarrierAtOwner(s)
    requires s.blocked || !s.elmAuthorized
    ensures var r := Reevaluate(s);
            r.promotions == s.promotions && r.committed == s.committed &&
            r.barrier == s.barrier && r.turn == s.turn
{
}

/** The immediate path: a valid candidate under an authorized, unblocked
 *  evaluation commits and promotes exactly that candidate. */
lemma ImmediateCommitPromotesExactCandidate(s: State, reason: nat)
    requires !s.committed
    requires s.turn.CandidateOf? && s.turn.c.valid
    requires !s.blocked && s.elmAuthorized
    ensures EndTurn(s, reason).promotions == s.promotions + [s.turn.c]
    ensures EndTurn(s, reason).committed
    ensures EndTurn(s, reason).turn == NoCandidate
{
}

/** A blocked or negative-Elm turn evaluation registers the barrier and
 *  commits nothing (the HOLD boundary). */
lemma BlockedTurnEvaluationHolds(s: State, reason: nat)
    requires !s.committed
    requires s.turn.CandidateOf?
    requires s.blocked || !s.elmAuthorized
    ensures EndTurn(s, reason).committed == s.committed
    ensures EndTurn(s, reason).promotions == s.promotions
    ensures EndTurn(s, reason).barrier.Barrier?
    ensures EndTurn(s, reason).barrier.owner == s.owner
{
}







// ============================================================================
// F08 — AT MOST ONE AUTHORITATIVE PROMOTION EFFECT PER AUTHORIZED COMPLETION
// EPOCH (the independently observed commit cardinality is a separate fact).
// ============================================================================

lemma AcceptPreservesPromotionsConsistent(s: State, id: nat, payload: nat)
    requires PromotionsConsistent(s)
    requires !(id in s.supersededHistory)
    ensures PromotionsConsistent(Accept(s, id, payload))
{
}

lemma HoldPreservesPromotionsConsistent(s: State, reason: nat)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(Hold(s, reason))
{
}

lemma ContinuationPreservesPromotionsConsistent(s: State)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(Continuation(s))
{
}

lemma InvalidatePreservesPromotionsConsistent(s: State, id: nat)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(Invalidate(s, id))
{
}

lemma RevalidatePreservesPromotionsConsistent(s: State, id: nat)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(Revalidate(s, id))
{
}

lemma SetBlockedPreservesPromotionsConsistent(s: State, b: bool)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(SetBlocked(s, b))
{
}

lemma SetElmPreservesPromotionsConsistent(s: State, a: bool)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(SetElm(s, a))
{
}

lemma OwnerChangePreservesPromotionsConsistent(s: State, o: Owner)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(OwnerChange(s, o))
{
}

lemma EndTurnPreservesPromotionsConsistent(s: State, reason: nat)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(EndTurn(s, reason))
{
    if s.committed {
    } else if s.turn.CandidateOf? {
        if s.blocked || !s.elmAuthorized || !s.turn.c.valid {
            HoldPreservesPromotionsConsistent(s, reason);
        } else {
            assert |s.promotions| == 0;
        }
    }
}

lemma ReevaluatePreservesPromotionsConsistent(s: State)
    requires PromotionsConsistent(s)
    ensures PromotionsConsistent(Reevaluate(s))
{
    if s.barrier.Barrier? {
        var o := s.barrier.owner;
        var h := s.barrier.held;
        var r := s.barrier.reason;
        if o != s.owner {
        } else if s.blocked || !s.elmAuthorized {
            assert Barrier(s.owner, h, r) == s.barrier;
        } else if s.committed {
        } else if s.turn.NoCandidate? && h.NoCandidate? {
        } else if s.turn.CandidateOf? && s.turn.c.valid {
            assert |s.promotions| == 0;
        } else if !s.turn.CandidateOf? && h.CandidateOf? && h.c.valid {
            assert |s.promotions| == 0;
        }
    }
}

/** The initial state has no promotion and no commit decision. */
lemma InitialStateConsistent(owner: Owner)
    ensures PromotionsConsistent(InitialState(owner))
    ensures LiveNotSuperseded(InitialState(owner))
    ensures !InitialState(owner).committed
{
}

// ============================================================================
// F09 — RETIREMENT AND DUPLICATE REEVALUATION ARE IDEMPOTENT AND DO NOT
// RESURRECT INVALID OR FOREIGN TARGETS.
// ============================================================================

lemma ReevaluateIdempotent(s: State)
    ensures Reevaluate(Reevaluate(s)) == Reevaluate(s)
{
    if s.barrier.Barrier? {
        var o := s.barrier.owner;
        var h := s.barrier.held;
        var r := s.barrier.reason;
        if o != s.owner {
        } else if s.blocked || !s.elmAuthorized {
            assert Barrier(s.owner, h, r) == s.barrier;
        } else if !s.committed {
            if s.turn.CandidateOf? {
                if !s.turn.c.valid {
                }
            } else if h.CandidateOf? && !h.c.valid {
            }
        }
    }
}

/** Retirement is not resurrected by any later reevaluation. */
lemma RetiredBarrierStaysRetired(s: State)
    ensures Reevaluate(s.(barrier := NoBarrier)) == s.(barrier := NoBarrier)
{
}

/** A foreign owner change retires the barrier; repeated reevaluation never
 *  promotes the retired candidate. */
lemma ForeignRetirementNeverResurrects(s: State, newOwner: Owner)
    requires BarrierForeign(OwnerChange(s, newOwner))
    ensures var t := OwnerChange(s, newOwner);
            Reevaluate(Reevaluate(t)).promotions == t.promotions &&
            Reevaluate(Reevaluate(t)).barrier == NoBarrier
{
    ForeignReevaluateRetiresWithoutPromotion(OwnerChange(s, newOwner));
}

// ============================================================================
// F10 — CONDITIONAL CONVERGENCE: WHEN A VALID CANDIDATE REMAINS, BLOCKERS
// CLEAR AND AN AUTHORIZED REEVALUATION IS PROCESSED, LOCAL FINALIZATION
// PROGRESSES AND TERMINATES IN ONE STEP. (Eventual scheduling is a separate,
// explicit assumption — not a result of a decreasing measure.)
// ============================================================================

lemma AuthorizedReevaluationProgresses(s: State)
    requires BarrierAtOwner(s) && !s.blocked && s.elmAuthorized && !s.committed
    requires Selected(s).CandidateOf? && Selected(s).c.valid
    ensures Reevaluate(s).committed
    ensures Reevaluate(s).barrier == NoBarrier
    ensures |Reevaluate(s).promotions| == |s.promotions| + 1
{
    AuthorizedDeferredCompletion(s);
}

lemma AuthorizedCandidateLessReevaluationCommits(s: State)
    requires BarrierAtOwner(s) && !s.blocked && s.elmAuthorized && !s.committed
    requires Selected(s).NoCandidate?
    ensures Reevaluate(s).committed
    ensures Reevaluate(s).barrier == NoBarrier
    ensures Reevaluate(s).promotions == s.promotions
{
    AuthorizedDeferredCompletion(s);
}

// ============================================================================
// NON-VACUITY — concrete reachable witnesses for every branch the obligations
// quantify over. These are EXECUTED witness states, not assumptions.
// ============================================================================

lemma WitnessHeldCandidateSurvivesContinuationAndRehold() {
    var o1 := Owner(1, 1, 0);
    var s0 := InitialState(o1);
    var s1 := Accept(s0, 1, 42);
    var s2 := Hold(s1, 1);
    assert HeldValid(s2, 1, 42);
    assert TurnNoneOrId(s2, 1);
    var s3 := Continuation(s2);
    assert HeldValid(s3, 1, 42);
    assert TurnNoneOrId(s3, 1);
    var s4 := Hold(s3, 2);
    assert HeldValid(s4, 1, 42);
    assert TurnNoneOrId(s4, 1);
    var s5 := Continuation(s4);
    assert HeldValid(s5, 1, 42);
    var s6 := Reevaluate(s5);
    assert s6.promotions == [Candidate(1, 42, true)];
    assert s6.committed && s6.barrier == NoBarrier;
    assert LiveNotSuperseded(s6);
}

lemma WitnessForeignCandidateNeverInherited() {
    var o1 := Owner(1, 1, 0);
    var o2 := Owner(1, 2, 0);
    var s0 := InitialState(o1);
    var s1 := Accept(s0, 1, 42);
    var s2 := Hold(s1, 1);
    var s3 := Continuation(s2);
    var s4 := OwnerChange(s3, o2);
    assert BarrierForeign(s4);
    var s5 := Hold(s4, 1);
    assert HeldOf(s5.barrier) == NoCandidate;
    var s6 := Reevaluate(s5);
    assert s6.promotions == [];
    assert s6.barrier == NoBarrier;
}

lemma WitnessInvalidatedCandidateAndResolution() {
    var o1 := Owner(1, 1, 0);
    var s0 := InitialState(o1);
    var s1 := Accept(s0, 1, 42);
    var s2 := Hold(s1, 1);
    var s3 := Continuation(s2);
    assert HeldValid(s3, 1, 42);
    var s4 := SetBlocked(Invalidate(s3, 1), false);
    assert Reevaluate(s4).promotions == s4.promotions;
    assert !Reevaluate(s4).committed;
    var s5 := Revalidate(s4, 1);
    assert Reevaluate(s5).promotions == [Candidate(1, 42, true)];
}

lemma WitnessBlockedAndCandidateLessBranches() {
    var o1 := Owner(1, 1, 0);
    var s0 := InitialState(o1);
    var s1 := SetBlocked(s0, true);
    // a candidate-less turn end registers no barrier in production
    assert EndTurn(s1, 1) == s1;
    var s2 := Hold(s1, 1);             // candidate-less barrier (model-only branch)
    assert s2.barrier.Barrier? && HeldOf(s2.barrier) == NoCandidate;
    var s3 := SetBlocked(s2, false);
    var s4 := Reevaluate(s3);
    assert s4.committed && s4.promotions == [] && s4.barrier == NoBarrier;
}

lemma WitnessFreshReplacementSupersedes() {
    var o1 := Owner(1, 1, 0);
    var s0 := InitialState(o1);
    var s1 := Accept(s0, 1, 42);
    var s2 := Hold(s1, 1);
    var s3 := Continuation(s2);
    var s4 := Accept(s3, 2, 77);
    assert 1 in s4.superseded && 1 in s4.supersededHistory;
    assert !LiveId(s4, 1);
    var s5 := EndTurn(SetBlocked(s4, true), 1);
    var s6 := Reevaluate(SetBlocked(s5, false));
    assert s6.promotions == [Candidate(2, 77, true)];
    assert s6.superseded == [];
}

lemma WitnessOnePromotionAcrossDuplicateReevaluation() {
    var o1 := Owner(1, 1, 0);
    var s0 := InitialState(o1);
    var s1 := Hold(Accept(s0, 1, 42), 1);
    var s2 := Continuation(s1);
    var s3 := Reevaluate(s2);
    assert s3.promotions == [Candidate(1, 42, true)];
    assert Reevaluate(Reevaluate(s3)) == s3;
    assert |Reevaluate(s3).promotions| == 1;
}



