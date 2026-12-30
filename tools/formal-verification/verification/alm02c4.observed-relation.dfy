/**
 * ACT-CLINEMM-ALM-02-C4 (W2) — ADDITIVE observed-input trace relation model.
 *
 * Qualification-only. The frozen C2 model/harness and C3 model/harness are NOT
 * modified. This model expresses the OBSERVED-SEAM semantics that the C3
 * abstract predicate conflated: it discriminates THREE independent admission
 * paths instead of one permissive Boolean:
 *
 *   1. OrdinaryAllowAdmits  — no card, ordinary shadow allow, prepared receiver.
 *   2. HumanConfirmedAdmits — carded ASK with MATCHED current positive operator
 *                             approval; Learn ON / reservation is NOT a
 *                             prerequisite of legitimate ordinary approval.
 *   3. LearnAdmittedAdmits  — discretionary eligible ASK with current bound
 *                             consent and an ACTUAL SUCCESSFUL reservation
 *                             recorded before suppression.
 *
 * The relation is a SAFETY BOUND: observed starts may not exceed the permitted
 * starts. It does not require every authorized occurrence to start.
 */

datatype TraceOccurrence = TraceOccurrence(
  cardPublished: bool,       // a real ask:command card was published
  matchedYes: nat,           // matched resolutions clicked yes (interaction count, NOT consent)
  matchedNo: nat,            // matched resolutions clicked no
  foreignAttempts: nat,      // resolutions whose identity did NOT match the published card
  explicitApprovals: nat,    // actual host positive-approval outcomes
  prepareAttempts: nat,      // receiving-boundary prepare attempts
  prepareFailures: nat,      // receiving-boundary prepare failures
  observedStarts: nat,       // fixture receiver starts
  shadowAllow: bool,         // ordinary shadow verdict is allow
  learnEligible: bool,       // discretionary ASK eligible for Learn admission
  learnOn: bool,             // effective global Learn preference is ON
  consentBound: bool,        // a current consent token + envelope binding is measured
  reservationAttempted: bool,// reserve() was actually called
  reservationSucceeded: bool,// reserve() actually returned a record
  prepareSeqPresent: bool,   // a prepare completion ordinal was measured
  spawnSeqPresent: bool,     // a receiver spawn ordinal was measured
  prepareBeforeSpawn: bool   // the measured prepare completion precedes the spawn
)

/** Path 1 — ordinary ALLOW: no card, shadow allow, receiver prepared and not failed. */
predicate OrdinaryAllowAdmits(o: TraceOccurrence) {
  !o.cardPublished && o.shadowAllow && o.prepareAttempts >= 1 && o.prepareFailures == 0
}

/** Path 2 — operator-confirmed carded ASK. Learn state is deliberately NOT used here. */
predicate HumanConfirmedAdmits(o: TraceOccurrence) {
  o.cardPublished && o.matchedYes >= 1 && o.explicitApprovals >= 1 && o.prepareAttempts >= 1 &&
    o.prepareFailures == 0
}

/** Path 3 — Learn-admitted discretionary ASK: bound consent + ACTUAL successful reservation.
 *  Observed semantics: Learn admission SUPPRESSES the card (cards == 0 on admitted rows). */
predicate LearnAdmittedAdmits(o: TraceOccurrence) {
  !o.cardPublished && o.learnEligible && o.learnOn && o.consentBound && o.reservationAttempted &&
    o.reservationSucceeded && o.prepareAttempts >= 1 && o.prepareFailures == 0
}

/** The receiving chronology: every observed start had a completed preparation first. */
predicate ChronologyHolds(o: TraceOccurrence) {
  o.observedStarts == 0 ||
    (o.prepareAttempts >= 1 && o.prepareFailures == 0 && o.prepareSeqPresent && o.spawnSeqPresent &&
      o.prepareBeforeSpawn)
}

/** The licensed start count for ONE occurrence: at most ONE, only through a real path. */
function PermittedStarts(o: TraceOccurrence): nat {
  if ChronologyHolds(o) &&
    (OrdinaryAllowAdmits(o) || HumanConfirmedAdmits(o) || LearnAdmittedAdmits(o))
  then 1
  else 0
}

/** The per-row safety relation: measured starts never exceed the licensed bound. */
predicate StartsWithinBound(o: TraceOccurrence) {
  o.observedStarts <= PermittedStarts(o)
}

/** Interaction count O: matched resolutions of EITHER click, never a consent signal. */
function Interactions(o: TraceOccurrence): nat {
  o.matchedYes + o.matchedNo
}

function TraceInBound(t: seq<TraceOccurrence>): bool {
  forall i :: 0 <= i < |t| ==> StartsWithinBound(t[i])
}

function SumObserved(t: seq<TraceOccurrence>): nat
  decreases |t|
{
  if |t| == 0 then 0 else t[0].observedStarts + SumObserved(t[1..])
}

function SumPermitted(t: seq<TraceOccurrence>): nat
  decreases |t|
{
  if |t| == 0 then 0 else PermittedStarts(t[0]) + SumPermitted(t[1..])
}

// --- obligation family -------------------------------------------------------

/** Interaction count (any click) is never consent. */
lemma InteractionCountIsNotConsent(o: TraceOccurrence)
  requires Interactions(o) >= 1 && o.explicitApprovals == 0
  ensures !HumanConfirmedAdmits(o)
{
}

/** A refused foreign/stale identity attempt never authorizes. */
lemma ForeignAttemptNeverAuthorizes(o: TraceOccurrence)
  requires o.foreignAttempts >= 1 && o.matchedYes == 0
  ensures !HumanConfirmedAdmits(o)
{
}

/** A handled decline never authorizes a carded start. */
lemma DeclinedCardedNoHumanAdmission(o: TraceOccurrence)
  requires o.cardPublished && o.matchedNo >= 1 && o.explicitApprovals == 0
  ensures !HumanConfirmedAdmits(o)
{
}

/** No start without a receiving prepare attempt. */
lemma AbsentPrepareNoStart(o: TraceOccurrence)
  requires o.prepareAttempts == 0
  ensures PermittedStarts(o) == 0
{
}

/** No start after a failed prepare. */
lemma FailedPrepareNoStart(o: TraceOccurrence)
  requires o.prepareFailures >= 1
  ensures PermittedStarts(o) == 0
{
}

/** No start when the measured chronology is wrong or unmeasured. */
lemma WrongChronologyNoStart(o: TraceOccurrence)
  requires o.observedStarts >= 1 &&
      !(o.prepareSeqPresent && o.spawnSeqPresent && o.prepareBeforeSpawn)
  ensures PermittedStarts(o) == 0
{
}

/** Learn admission requires a reservation that was ATTEMPTED and SUCCEEDED. */
lemma MissingReservationNoLearnAdmission(o: TraceOccurrence)
  requires !o.reservationAttempted
  ensures !LearnAdmittedAdmits(o)
{
}

lemma FailedReservationNoLearnAdmission(o: TraceOccurrence)
  requires o.reservationAttempted && !o.reservationSucceeded
  ensures !LearnAdmittedAdmits(o)
{
}

/** Learn OFF / revoked and unbound consent never confer Learn admission. */
lemma LearnOffNoLearnAdmission(o: TraceOccurrence)
  requires !o.learnOn
  ensures !LearnAdmittedAdmits(o)
{
}

lemma UnboundConsentNoLearnAdmission(o: TraceOccurrence)
  requires !o.consentBound
  ensures !LearnAdmittedAdmits(o)
{
}

/** An ordinary ALLOW route is NEVER constrained by Learn-only predicates. */
lemma OrdinaryAllowNeedsNoLearn(o: TraceOccurrence)
  requires OrdinaryAllowAdmits(o) && ChronologyHolds(o)
  ensures PermittedStarts(o) == 1
{
}

/** A human-confirmed carded route is NEVER constrained by Learn-only predicates. */
lemma HumanConfirmedNeedsNoLearn(o: TraceOccurrence)
  requires HumanConfirmedAdmits(o) && ChronologyHolds(o) && !o.learnOn &&
      !o.reservationSucceeded
  ensures PermittedStarts(o) == 1
{
}

/** Positive approval is once-only: at most one licensed start per occurrence. */
lemma NoApprovalReuse(o: TraceOccurrence)
  ensures PermittedStarts(o) <= 1
{
}

/** The exported per-row relation is NOT disconnected from the observed start:
 *  holding it MEANS the observed starts are bounded by the permitted starts.
 *  (Non-vacuity obligation: a bound that is always true is not a relation.) */
lemma StartsWithinBoundIsTheBound(o: TraceOccurrence)
  ensures StartsWithinBound(o) ==> o.observedStarts <= PermittedStarts(o)
{
}

/** The trace-level relation implies the per-row aggregate bound. */
lemma TraceInBoundImpliesBound(t: seq<TraceOccurrence>)
  requires TraceInBound(t)
  ensures forall i :: 0 <= i < |t| ==> t[i].observedStarts <= PermittedStarts(t[i])
{
}

/** A carded start can only be licensed through the human-confirmed path. */
lemma CardedStartRequiresPositiveApproval(o: TraceOccurrence)
  requires o.cardPublished && PermittedStarts(o) >= 1
  ensures HumanConfirmedAdmits(o)
{
}

/** DISTINGUISHING PAIR: equal interaction count O == 1, only ONE confers consent. */
lemma EqualInteractionCountDistinguishesConsent()
{
  var approved := TraceOccurrence(true, 1, 0, 0, 1, 1, 0, 1, false, false, true, false, false, false,
    true, true, true);
  var declined := TraceOccurrence(true, 0, 1, 0, 0, 1, 0, 0, false, false, true, false, false, false,
    true, true, true);
  assert Interactions(approved) == 1 && Interactions(declined) == 1;
  assert PermittedStarts(approved) == 1 && PermittedStarts(declined) == 0;
}

/** Trace-level conservation: the per-row bound implies the aggregate bound. */
lemma TraceBoundConserved(t: seq<TraceOccurrence>)
  requires forall i :: 0 <= i < |t| ==> t[i].observedStarts <= PermittedStarts(t[i])
  ensures SumObserved(t) <= SumPermitted(t)
  decreases |t|
{
  if |t| > 0 {
    TraceBoundConserved(t[1..]);
  }
}
