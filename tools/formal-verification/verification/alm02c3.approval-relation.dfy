/**
 * ACT-CLINEMM-ALM-02-C3 (W4) — ADDITIVE approval-outcome / receiving relation model.
 *
 * Additive only: the frozen C2 model, harness and manifest are NOT modified.
 * This model carries the C3 obligation family that the C2 model did not express:
 * the operator's RESOLUTION OUTCOME is not the INTERACTION COUNT, and a carded
 * human-authorized start requires an EXACT, positively approved occurrence.
 */

datatype ApprovalOutcome =
  | Approved
  | Declined
  | Cancelled
  | Absent
  | ForeignIdentity
  | StaleEpoch

datatype Occurrence = Occurrence(
  card: bool,            // a real ask:command card was published for this occurrence
  outcome: ApprovalOutcome,
  prepares: nat,         // receiving-boundary prepare count
  ordinaryAllow: bool,   // independently authorized ordinary ALLOW / eligible Learn
  learnOn: bool,         // the Learn capability is currently ON (not OFF/revoked)
  reserved: bool         // record-before-suppression / reservation present
)

type Trace = seq<Occurrence>

/** The interaction count O: every carded occurrence counts, whatever the outcome. */
function Interactions(t: Trace): nat
  decreases |t|
{
  if |t| == 0 then 0 else (if t[0].card then 1 else 0) + Interactions(t[1..])
}

/** EXPLICIT positive approvals, kept strictly separate from O. */
function ExplicitApprovals(t: Trace): nat
  decreases |t|
{
  if |t| == 0 then 0
  else (if t[0].card && t[0].outcome == Approved then 1 else 0) + ExplicitApprovals(t[1..])
}

/** The licensed start decision for ONE occurrence. */
function PermittedStarts(o: Occurrence): nat {
  if o.card then
    if o.outcome == Approved && o.prepares >= 1 && o.learnOn && o.reserved then 1 else 0
  else
    if o.ordinaryAllow && o.prepares >= 1 then 1 else 0
}

/** The licensed card publication for ONE occurrence. */
function CardOf(o: Occurrence): nat {
  if o.card && !o.ordinaryAllow then 1 else 0
}

lemma InteractionDoesNotImplyConsent(t: Trace)
  requires forall i :: 0 <= i < |t| ==> t[i].card && t[i].outcome != Approved
  ensures ExplicitApprovals(t) == 0
  decreases |t|
{
  if |t| > 0 {
    InteractionDoesNotImplyConsent(t[1..]);
  }
}

lemma DeclineNeverAuthorizesCardedStart(o: Occurrence)
  ensures o.card && o.outcome == Declined ==> PermittedStarts(o) == 0
{
}

lemma NonApprovedNeverAuthorizesCardedStart(o: Occurrence)
  ensures o.card && o.outcome != Approved ==> PermittedStarts(o) == 0
{
}

lemma CardedStartRequiresExactPositiveApproval(o: Occurrence)
  ensures PermittedStarts(o) >= 1 ==> o.prepares >= 1
  ensures PermittedStarts(o) >= 1 && o.card ==> o.outcome == Approved && o.learnOn && o.reserved
{
}

lemma AbsentPrepareNoStart(o: Occurrence)
  ensures o.prepares == 0 ==> PermittedStarts(o) == 0
{
}

lemma OffOrRevokedNeverCardedStarts(o: Occurrence)
  ensures o.card && !o.learnOn ==> PermittedStarts(o) == 0
{
}

lemma NoApprovalReuse(o: Occurrence)
  ensures PermittedStarts(o) <= 1
{
}

lemma ApprovedPositiveCase(o: Occurrence)
  requires o.card && o.outcome == Approved && o.prepares >= 1 && o.learnOn && o.reserved
  ensures PermittedStarts(o) == 1
{
}

lemma AutonomousPositivePathConserved(o: Occurrence)
  requires !o.card && o.ordinaryAllow && o.prepares >= 1
  ensures PermittedStarts(o) == 1
{
}

/** DISTINGUISHING PAIR: equal interaction count O == 1, only ONE confers consent. */
lemma EqualInteractionCountDistinguishesConsent()
{
  var approved := Occurrence(true, Approved, 1, true, true, true);
  var declined := Occurrence(true, Declined, 1, true, true, true);
  assert Interactions([approved]) == 1 && Interactions([declined]) == 1;
  assert ExplicitApprovals([approved]) == 1 && ExplicitApprovals([declined]) == 0;
  assert PermittedStarts(approved) == 1 && PermittedStarts(declined) == 0;
}

/** An ordinary ALLOW path needs no operator approval at all. */
lemma OrdinaryAllowNeedsNoApproval(o: Occurrence)
  requires !o.card && o.ordinaryAllow && o.prepares >= 1
  ensures ExplicitApprovals([o]) == 0
  ensures PermittedStarts(o) == 1
{
}
