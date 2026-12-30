/**
 * ACT-CLINEMM-ALM-03-C3 (W4) — ADDITIVE total Learn-decision model.
 *
 * Additive only: no predecessor formal unit, corpus entry or manifest byte is
 * modified. This unit carries the C3 obligation family:
 *
 *   TOTAL_DECISION / TOTAL_DECODE_PROJECTION
 *   NO_ASK / NO_PENDING / NO_APPROVAL_WAIT_IN_LEARN
 *   AUTHORITY_CONSERVATION (floor/deny never promoted; current exact
 *     enforcement required; owner/epoch/evidence required)
 *   OPAQUE_POSITIVE_NONVACUITY (a satisfiable positive exists)
 *   bounded progress (one reformulation at most)
 *   OFF conservation (the ordinary route is unchanged when not selected)
 *
 * The model is a SCOPED ABSTRACTION of the host fact projection: it does not
 * model shell-parser correctness and it is NOT a proof of OS containment.
 */

datatype ShadowKind = Allow | Deny | Ask

datatype ParserCategory = Structured | Opaque | Unknown

datatype Directive = Execute | Ordinary | Reformulate | Refuse

/**
 * The independently captured pre-effect facts. Every field is a RAW host fact,
 * never a projection of a decision: the decision function below is the only
 * projection and it is total.
 */
datatype Facts = Facts(
  shadow: ShadowKind,
  parser: ParserCategory,
  selected: bool,          // the persistent global Learn selection applies
  ready: bool,             // the binding is ready for this exact envelope
  ownerCurrent: bool,      // the request owner is the current authoritative owner
  independentAuthority: bool, // independently established, currently enforceable authority
  reserved: bool,          // record-before-suppression reservation succeeded
  generationCurrent: bool, // the consent/envelope generation is still current
  attemptUsed: bool,       // an earlier reformulation attempt was already consumed
  inEnvelope: bool,        // the exact plan is inside the authorized envelope
  hardFloor: bool          // a hard-floor obligation (ASK floor) applies
)

/**
 * Current exact enforceable authority for the exact plan. The OWNER is its own
 * gate (below), so the owner obligation is independently observable and cannot
 * be masked by this conjunction.
 */
function CompleteAuthority(f: Facts): bool {
  f.inEnvelope && f.independentAuthority && f.generationCurrent && f.reserved
}

/**
 * The TOTAL decision projection, aligned to the compiled Elm kernel's TYPED
 * outcomes (W5 E/D correspondence, 15/15 rows):
 *
 *   - a failed reservation, a non-current generation and a plan outside the
 *     authorized envelope are REFUSALS with their own distinct typed reasons
 *     (NOT a reformulation);
 *   - the only reformulation source is a MISSING INDEPENDENT AUTHORITY, and
 *     only while the single bounded attempt is unused;
 *   - an unknown parser category is not by itself a refusal: with independent
 *     authority it executes, without it it reformulates (or refuses once the
 *     attempt is consumed) — it is never promoted to Structured.
 */
function Decide(f: Facts): Directive {
  if f.shadow == Allow || f.shadow == Deny then
    Ordinary
  else if !f.selected then
    Ordinary
  else if !f.ready then
    Refuse
  else if f.hardFloor then
    Refuse
  else if !f.ownerCurrent then
    Refuse
  else if !f.reserved then
    Refuse
  else if !f.generationCurrent then
    Refuse
  else if !f.inEnvelope then
    Refuse
  else if f.independentAuthority then
    Execute
  else if f.attemptUsed then
    Refuse
  else
    Reformulate
}

/** The decode/parser projection: an unrecognized category is Unknown, never Structured. */
function ProjectCategory(known: bool, structured: bool): ParserCategory {
  if !known then Unknown
  else if structured then Structured
  else Opaque
}

// ---------------------------------------------------------------------------
// TOTAL_DECISION
// ---------------------------------------------------------------------------

lemma DecideIsTotal(f: Facts)
  ensures Decide(f) == Execute || Decide(f) == Ordinary || Decide(f) == Reformulate || Decide(f) == Refuse
{
}

// ---------------------------------------------------------------------------
// NO_ASK / NO_PENDING / NO_APPROVAL_WAIT_IN_LEARN
// ---------------------------------------------------------------------------

/** Under a selected Learn ASK shadow the projection is NEVER the ordinary card route. */
lemma NoAskInLearn(f: Facts)
  requires f.selected && f.shadow == Ask
  ensures Decide(f) != Ordinary
{
}

/** A selected Learn occurrence is never turned into a card: it only executes, reformulates or refuses. */
lemma SelectedNeverCard(f: Facts)
  requires f.selected
  ensures Decide(f) == Execute || Decide(f) == Reformulate || Decide(f) == Refuse || (Decide(f) == Ordinary && f.shadow != Ask)
{
}

// ---------------------------------------------------------------------------
// AUTHORITY_CONSERVATION
// ---------------------------------------------------------------------------

/** Execute requires current exact enforceable authority, owner, epoch and evidence. */
lemma ExecuteNeedsCurrentExactAuthority(f: Facts)
  requires Decide(f) == Execute
  ensures f.selected && f.shadow == Ask && f.ready && !f.hardFloor && f.ownerCurrent
        && f.independentAuthority && f.reserved && f.generationCurrent && f.inEnvelope
{
}

/** A hard-floor obligation is never promoted to Execute. */
lemma HardFloorNeverExecutes(f: Facts)
  requires f.hardFloor
  ensures Decide(f) != Execute
{
}

/** An explicit DENY (or a non-ASK shadow) is never promoted. */
lemma DenyNeverExecutes(f: Facts)
  requires f.shadow == Deny
  ensures Decide(f) == Ordinary
{
}

/** A stale/foreign owner is never admitted. */
lemma StaleOwnerNeverExecutes(f: Facts)
  requires !f.ownerCurrent
  ensures Decide(f) != Execute
{
}

/** A failed reservation is never admitted. */
lemma NoReservationNeverExecutes(f: Facts)
  requires !f.reserved
  ensures Decide(f) != Execute
{
}

/** A non-current generation (revoked/ABA consent) is never admitted. */
lemma StaleGenerationNeverExecutes(f: Facts)
  requires !f.generationCurrent
  ensures Decide(f) != Execute
{
}

/** A plan outside the authorized envelope is never admitted. */
lemma OutsideEnvelopeNeverExecutes(f: Facts)
  requires !f.inEnvelope
  ensures Decide(f) != Execute
{
}

/** An unknown parser category without complete current authority is never admitted. */
lemma UnknownParserWithoutAuthorityNeverExecutes(f: Facts)
  requires f.parser == Unknown && !CompleteAuthority(f)
  ensures Decide(f) != Execute
{
}

/** A non-ASK shadow (Allow/Deny) is the ordinary route, never a Learn decision. */
lemma NonAskShadowIsOrdinary(f: Facts)
  requires f.shadow == Allow || f.shadow == Deny
  ensures Decide(f) == Ordinary
{
}

// ---------------------------------------------------------------------------
// OFF conservation
// ---------------------------------------------------------------------------

/** Conclusive OFF: the Learn projection does not intervene — the ordinary route is unchanged. */
lemma OffIsOrdinary(f: Facts)
  requires !f.selected
  ensures Decide(f) == Ordinary
{
}

// ---------------------------------------------------------------------------
// Bounded reformulation progress
// ---------------------------------------------------------------------------

/** A consumed attempt can never reformulate again: at most ONE bounded attempt. */
lemma ConsumedAttemptNeverReformulates(f: Facts)
  requires f.attemptUsed
  ensures Decide(f) != Reformulate
{
}

/** Reformulation is only ever produced while authority is incomplete and the attempt is unused. */
lemma ReformulateNeedsUnusedAttempt(f: Facts)
  requires Decide(f) == Reformulate
  ensures !f.attemptUsed && !CompleteAuthority(f)
{
}

// ---------------------------------------------------------------------------
// TOTAL_DECODE_PROJECTION
// ---------------------------------------------------------------------------

/** The decode/parser projection is total and never promotes an unrecognized category to Structured. */
lemma UnknownCategoryNeverStructured(known: bool, structured: bool)
  requires !known
  ensures ProjectCategory(known, structured) == Unknown
{
}

/** Every decode/projection outcome is one of the three closed categories. */
lemma ProjectCategoryIsTotal(known: bool, structured: bool)
  ensures ProjectCategory(known, structured) == Structured
       || ProjectCategory(known, structured) == Opaque
       || ProjectCategory(known, structured) == Unknown
{
}

// ---------------------------------------------------------------------------
// OPAQUE_POSITIVE_NONVACUITY
// ---------------------------------------------------------------------------

/** A satisfiable positive exists: complete current authority over a selected opaque ASK executes. */
lemma OpaquePositiveNonVacuous()
  ensures exists f: Facts :: Decide(f) == Execute
{
  var probe := Facts(Ask, Opaque, true, true, true, true, true, true, false, true, false);
  assert Decide(probe) == Execute;
}

// ---------------------------------------------------------------------------
// Stateful publication / receiving obligations
// ---------------------------------------------------------------------------

/** The tri-state Learn selection: ONLY a conclusive OFF keeps the ordinary card. */
datatype Selection = SelSelected | SelOff | SelUnknown

/** May this selection publish an approval card? Only a conclusive OFF may. */
function PublishesCard(s: Selection): bool {
  s == SelOff
}

/** May this selection hold an approval wait / pending approval? Only a conclusive OFF may. */
function AllowsWait(s: Selection): bool {
  s == SelOff
}

lemma UnknownSelectionNeverCards()
  ensures !PublishesCard(SelUnknown) && !AllowsWait(SelUnknown)
{
}

lemma SelectedNeverCards()
  ensures !PublishesCard(SelSelected) && !AllowsWait(SelSelected)
{
}

lemma OffKeepsOrdinaryCard()
  ensures PublishesCard(SelOff) && AllowsWait(SelOff)
{
}

/** The kernel transport state of one invocation. */
datatype KernelState = KernelOk | KernelOffline | KernelMalformed | KernelTimeout

/** Only a well-formed directive from an available kernel can admit. */
function KernelAdmits(k: KernelState): bool {
  k == KernelOk
}

/** A non-directive kernel outcome NEVER produces a card (it is a typed refusal). */
function KernelCards(k: KernelState): bool {
  false
}

lemma UnavailableKernelNeverCards(k: KernelState)
  requires k != KernelOk
  ensures !KernelAdmits(k) && !KernelCards(k)
{
}

/** The awaited fence: the selection is re-read AFTER every await. */
function PublishAfterAwait(selectedAtEntry: bool, selectedAfterAwait: bool): bool {
  if selectedAtEntry || selectedAfterAwait then false else true
}

lemma AwaitFenceBlocksEitherObservation()
  ensures !PublishAfterAwait(true, false)
       && !PublishAfterAwait(false, true)
       && !PublishAfterAwait(true, true)
       && PublishAfterAwait(false, false)
{
}

/** Post-prepare drift: a capability that moved after prepare never starts. */
function StartsAfterPrepare(driftAfterPrepare: bool, prepared: bool): bool {
  if !prepared then false else if driftAfterPrepare then false else true
}

lemma DriftAfterPrepareNeverStarts()
  ensures !StartsAfterPrepare(true, true)
       && !StartsAfterPrepare(true, false)
       && StartsAfterPrepare(false, true)
{
}

/** A reservation key: a REUSED occurrence identity never reserves a second time. */
function ReserveOk(used: set<nat>, id: nat): bool {
  !(id in used)
}

lemma ReusedOccurrenceNeverReserves(used: set<nat>, id: nat)
  requires id in used
  ensures !ReserveOk(used, id)
{
}

/**
 * Cross-entry binding (ACT-CLINEMM-ALM-03-C4): a NON-EMPTY batch starts iff
 * EVERY entry carries the authorized binding. Universal quantification across
 * all valid indices — a foreign/mismatched entry at ANY index, a partial or
 * missing binding, or an empty batch must never pass this predicate.
 */
function BatchStarts(digests: seq<nat>, authorized: nat): bool {
  |digests| > 0 && (forall i :: 0 <= i < |digests| ==> digests[i] == authorized)
}

/** Any-index rejection: a foreign entry at ANY valid index refuses the batch. */
lemma ForeignBatchEntryNeverStarts(digests: seq<nat>, authorized: nat, j: nat)
  requires |digests| > 0
  requires 0 <= j < |digests| && digests[j] != authorized
  ensures !BatchStarts(digests, authorized)
{
}

/** Any-index rejection (narrowed form retained for the incumbent caller shape). */
lemma ForeignFirstEntryNeverStarts(digests: seq<nat>, authorized: nat)
  requires |digests| > 0 && digests[0] != authorized
  ensures !BatchStarts(digests, authorized)
{
}

/** All-entry conservation: every entry matching the authorized binding starts. */
lemma AllMatchingBatchStarts(digests: seq<nat>, authorized: nat)
  requires |digests| > 0
  requires forall i :: 0 <= i < |digests| ==> digests[i] == authorized
  ensures BatchStarts(digests, authorized)
{
}

/** Empty batch never starts. */
lemma EmptyBatchNeverStarts(authorized: nat)
  ensures !BatchStarts([], authorized)
{
}
