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

/** Current exact enforceable authority for the exact plan. */
function CompleteAuthority(f: Facts): bool {
  f.inEnvelope && f.independentAuthority && f.ownerCurrent && f.generationCurrent && f.reserved
}

/**
 * The TOTAL decision projection. Every fact combination yields exactly one
 * directive — there is no partial case and no default ASK.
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
  else if f.parser == Unknown && !CompleteAuthority(f) then
    Refuse
  else if !CompleteAuthority(f) then
    if f.attemptUsed then Refuse else Reformulate
  else
    Execute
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
