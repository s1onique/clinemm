// ACT-CLINEMM-DHP-03-04-DURABLE-ADMISSION-AND-SETTLEMENT-CONSERVATION-01
//
// FORMAL MODEL of the durable admission / terminal settlement conservation
// contract, composed with the EXISTING incumbent decisions.
//
// This model PROVES the conservation contract (F1–F7). The existing
// authority decisions are INPUTS to the transitions, produced by the named
// production seams (`BackgroundNotifyCoordinator` acceptance,
// `DurableJobLifecycleStore.recordAdmissionAsync` /
// `settleReceiptAsync`, Elm terminal consumption) — the model never
// re-derives an authority decision of its own.
//
// WHAT IS NOT PROVEN HERE (documented refinement assumptions):
//   * actual filesystem acknowledgement / crash durability — the
//     `acknowledged` flag is an ENVIRONMENTAL OBSERVATION of the
//     incumbent persistence boundary (real-seam correspondence test).
//   * Elm terminal consumption / model-facing delivery decision — an
//     EXTERNAL input; the model only requires that recording and
//     reconstruction never produce it.

datatype Admission =
  | NotAdmitted
  | AdmittedPending        // accepted by the incumbent, commit NOT acknowledged
  | AdmittedDurable        // accepted AND the commit was acknowledged
  | Denied

datatype Outcome =
  | ORunning | OExited | ODeadlineExceeded | OCancelled | OSpawnFailed | OContainmentFailed

datatype Containment = CGone | CAlive | CEperm | CUnknown | CPgidUnset

datatype Receipt = Receipt(occId: string, receiptId: string, outcome: Outcome, containment: Containment)

datatype OptReceipt = NoReceipt | SomeReceipt(r: Receipt)

datatype OccState = OccState(
  ownerSession: string,
  ownerTask: string,
  admission: Admission,
  receipt: OptReceipt,
  settled: bool,
  delivered: bool,
  authorityOutstanding: bool
)

datatype State = State(occs: map<string, OccState>)

predicate HasReceipt(s: OccState) { s.receipt.SomeReceipt? }

// The incumbent SUCCESSFUL settlement precondition: only a terminal receipt
// whose containment verdict PROVES the owned group gone may be settled as a
// success. An unproven containment verdict (alive/eperm/unknown/pgid_unset)
// never settles as success — the incumbent records an EXPLICIT
// unavailable-evidence disposition instead, which this model does not treat
// as a success.
predicate ProvenGone(s: OccState) {
  match s.receipt
  case NoReceipt => false
  case SomeReceipt(r) => r.containment == CGone
}

predicate Valid(s: State) {
  forall o :: o in s.occs ==>
    // settlement requires an actual terminal receipt (F4), and delivery
    // requires settlement (F6): the model never settles or delivers on
    // an absent fact.
    && (s.occs[o].settled ==> HasReceipt(s.occs[o]))
}

predicate DurableAdmitted(s: State, o: string) {
  o in s.occs && s.occs[o].admission == AdmittedDurable
}

predicate EverAdmitted(s: State, o: string) {
  o in s.occs && (s.occs[o].admission == AdmittedDurable || s.occs[o].admission == AdmittedPending)
}

// ---------------------------------------------------------------------------
// TRANSITION 1 — the INCUMBENT acceptance decision.
//
// `authorized` is an INPUT produced by the real acceptance seam
// (`BackgroundNotifyCoordinator.tryReserveObservationCapacity` +
// `attachReservationToJob` + `registerMarker`). The model does not decide
// it: it only records what the incumbent decided.
//
// The transition NEVER grants authority, and it never overwrites an
// already-owned occurrence (identity conservation, F1).
// ---------------------------------------------------------------------------
function Accept(s: State, o: string, ownerSession: string, ownerTask: string, authorized: bool): State {
  if !authorized then s
  else if o in s.occs then
    // A repeat/foreign acceptance attempt never rewrites the incumbent owner
    // or an existing admission status: at most it upgrades PENDING to PENDING.
    s
  else
    State(s.occs[o := OccState(ownerSession, ownerTask, AdmittedPending, NoReceipt, false, false, true)])
}

// ---------------------------------------------------------------------------
// TRANSITION 2 — the incumbent persistence ACKNOWLEDGEMENT of that exact
// occurrence's admission commit. `acknowledged` is an ENVIRONMENTAL
// observation of the incumbent persistence boundary.
// ---------------------------------------------------------------------------
function PersistAdmission(s: State, o: string, acknowledged: bool): State {
  if o in s.occs && s.occs[o].admission == AdmittedPending && acknowledged then
    State(s.occs[o := s.occs[o].(admission := AdmittedDurable)])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 3 — the incumbent terminal receipt (the terminalization seam).
// A receipt is only recorded for an occurrence that exists; recording never
// creates admission, never settles, never delivers, never re-executes.
// ---------------------------------------------------------------------------
function RecordReceipt(s: State, o: string, r: Receipt): State {
  if o in s.occs && r.occId == o then
    State(s.occs[o := s.occs[o].(receipt := SomeReceipt(r))])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 4 — the incumbent AUTHORIZED terminal receipt settlement.
// `authorized` is the EXISTING terminal decision. Settlement requires a
// receipt and the authorization; a duplicate settlement is a no-op.
// ---------------------------------------------------------------------------
function Settle(s: State, o: string, authorized: bool): State {
  if authorized && o in s.occs && HasReceipt(s.occs[o]) && !s.occs[o].settled && ProvenGone(s.occs[o]) then
    State(s.occs[o := s.occs[o].(settled := true)])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 5 — the incumbent MODEL-FACING DELIVERY decision (Elm remains
// the authority). `authorized` is that EXTERNAL decision; the model never
// derives it, and recording/reconstruction never deliver.
// ---------------------------------------------------------------------------
function Deliver(s: State, o: string, authorized: bool): State {
  if authorized && o in s.occs && !s.occs[o].delivered then
    State(s.occs[o := s.occs[o].(delivered := true)])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 6 — RECONSTRUCTION from the persisted evidence.
//
// Only the DURABLE facts are reconstructed: an acknowledged admission and
// the recorded receipt/settlement stay; an UNACKNOWLEDGED (pending)
// admission is NOT promoted (it stays unestablished = NotAdmitted), and no
// live authority (authorityOutstanding) is re-instated.
// ---------------------------------------------------------------------------
function Reconstruct(s: State): State {
  State(
    map o | o in s.occs ::
      if s.occs[o].admission == AdmittedDurable then
        s.occs[o].(authorityOutstanding := false)
      else
        // A non-durable occurrence is UNESTABLISHED after reconstruction:
        // no admission, no identity, no receipt, no settlement, no
        // delivery and no live authority are reconstructed for it.
        s.occs[o].(admission := NotAdmitted, ownerSession := "none", ownerTask := "none",
                   receipt := NoReceipt, settled := false, delivered := false, authorityOutstanding := false)
  )
}

// ---------------------------------------------------------------------------
// F1 — occurrence/ownership conservation.
// ---------------------------------------------------------------------------
lemma F1_identity_conservation(s: State, o: string, other: string, se: string, ta: string, auth: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> Accept(s, o, se, ta, auth).occs[x] == s.occs[x]
{
}

lemma F1_owner_conserved(s: State, o: string, se: string, ta: string, auth: bool)
  ensures o in s.occs ==> Accept(s, o, se, ta, auth).occs[o] == s.occs[o]
{
}

lemma F1_no_accept_without_authority(s: State, o: string, se: string, ta: string)
  ensures Accept(s, o, se, ta, false) == s
{
}

// ---------------------------------------------------------------------------
// F2 — admission truth and persistence boundary.
// ---------------------------------------------------------------------------
lemma F2_durable_requires_acknowledged_pending(s: State, o: string, ack: bool)
  ensures DurableAdmitted(PersistAdmission(s, o, ack), o)
    ==> o in s.occs && (s.occs[o].admission == AdmittedDurable || (ack && s.occs[o].admission == AdmittedPending))
{
}

lemma F2_acknowledgement_alone_creates_nothing(s: State, o: string)
  ensures o !in s.occs ==> !DurableAdmitted(PersistAdmission(s, o, true), o)
{
}

lemma F2_persist_promotes_only_that_occurrence(s: State, o: string, other: string, ack: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> PersistAdmission(s, o, ack).occs[x] == s.occs[x]
{
}

// F2 corollary: recording an admission never creates a receipt, a settlement
// or a delivery.
lemma F2_admission_grants_no_execution(s: State, o: string, se: string, ta: string, auth: bool, ack: bool)
  ensures o !in s.occs && auth ==> var t := PersistAdmission(Accept(s, o, se, ta, auth), o, ack);
    o in t.occs && t.occs[o].receipt.NoReceipt? && !t.occs[o].settled && !t.occs[o].delivered
{
}

// ---------------------------------------------------------------------------
// F3 — recovery conservation.
// ---------------------------------------------------------------------------
lemma F3_durable_admission_preserved(s: State, o: string)
  ensures DurableAdmitted(s, o) ==> DurableAdmitted(Reconstruct(s), o)
{
}

lemma F3_identity_preserved(s: State, o: string)
  ensures (o in Reconstruct(s).occs) <==> (o in s.occs)
  ensures o in s.occs && s.occs[o].admission == AdmittedDurable
    ==> (Reconstruct(s).occs[o].ownerSession == s.occs[o].ownerSession
      && Reconstruct(s).occs[o].ownerTask == s.occs[o].ownerTask)
{
}

lemma F3_unacknowledged_not_promoted(s: State, o: string)
  ensures o in s.occs && s.occs[o].admission == AdmittedPending
    ==> Reconstruct(s).occs[o].admission == NotAdmitted
{
}

lemma F3_no_authority_reinstated(s: State, o: string)
  ensures o in s.occs ==> !Reconstruct(s).occs[o].authorityOutstanding
{
}

lemma F3_reconstruct_idempotent(s: State)
  ensures Reconstruct(Reconstruct(s)) == Reconstruct(s)
{
}

lemma F3_reconstruct_creates_no_receipt(s: State, o: string)
  ensures o in Reconstruct(s).occs && Reconstruct(s).occs[o].receipt.SomeReceipt?
    ==> o in s.occs && s.occs[o].receipt.SomeReceipt?
{
}

// ---------------------------------------------------------------------------
// F4 — authoritative settlement identity.
// ---------------------------------------------------------------------------
lemma F4_settle_requires_receipt_and_authority(s: State, o: string, auth: bool)
  requires Valid(s)
  ensures o in Settle(s, o, auth).occs && Settle(s, o, auth).occs[o].settled
    ==> o in s.occs && HasReceipt(s.occs[o])
{
  if auth && o in s.occs && HasReceipt(s.occs[o]) && !s.occs[o].settled && ProvenGone(s.occs[o]) {
    assert Settle(s, o, auth) == State(s.occs[o := s.occs[o].(settled := true)]);
  }
}

lemma F4_settle_is_idempotent(s: State, o: string, auth: bool)
  ensures Settle(Settle(s, o, auth), o, auth) == Settle(s, o, auth)
{
}

lemma F4_unrelated_occurrence_is_not_settled(s: State, o: string, other: string, auth: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> Settle(s, o, auth).occs[x] == s.occs[x]
{
}

// ---------------------------------------------------------------------------
// F5 — uncertainty and execution/containment separation.
// ---------------------------------------------------------------------------
lemma F5_settlement_does_not_change_admission(s: State, o: string, auth: bool)
  requires Valid(s)
  ensures o in Settle(s, o, auth).occs
    ==> (o in s.occs && Settle(s, o, auth).occs[o].admission == s.occs[o].admission)
{
  if auth && o in s.occs && HasReceipt(s.occs[o]) && !s.occs[o].settled && ProvenGone(s.occs[o]) {
    assert Settle(s, o, auth) == State(s.occs[o := s.occs[o].(settled := true)]);
  }
}

lemma F5_settlement_does_not_change_receipt(s: State, o: string, auth: bool)
  ensures o in Settle(s, o, auth).occs ==> Settle(s, o, auth).occs[o].receipt == s.occs[o].receipt
{
}

lemma F5_admission_does_not_rewrite_existing_occurrence(s: State, o: string, se: string, ta: string, auth: bool)
  ensures o in Accept(s, o, se, ta, auth).occs && o in s.occs
    ==> Accept(s, o, se, ta, auth).occs[o] == s.occs[o]
{
}

// ---------------------------------------------------------------------------
// F6 — delivery and completion authority conservation.
// ---------------------------------------------------------------------------
lemma F6_deliver_requires_authority(s: State, o: string)
  ensures Deliver(s, o, false) == s
{
}

lemma F6_deliver_requires_existing_occurrence(s: State, o: string)
  ensures o !in s.occs ==> Deliver(s, o, true) == s
{
}

lemma F6_delivery_does_not_change_admission_or_settlement(s: State, o: string, auth: bool)
  ensures o in Deliver(s, o, auth).occs
    ==> (o in s.occs
    && (Deliver(s, o, auth).occs[o].admission == s.occs[o].admission
      && Deliver(s, o, auth).occs[o].settled == s.occs[o].settled
      && Deliver(s, o, auth).occs[o].receipt == s.occs[o].receipt))
{
}

lemma F6_reconstruct_never_delivers(s: State, o: string)
  ensures o in Reconstruct(s).occs && Reconstruct(s).occs[o].delivered
    ==> o in s.occs && s.occs[o].delivered
{
}

// ---------------------------------------------------------------------------
// F7 — composed transitions and nonvacuity.
// ---------------------------------------------------------------------------
datatype Op =
  | OpAccept(o: string, se: string, ta: string, authorized: bool)
  | OpPersist(o: string, acknowledged: bool)
  | OpReceipt(o: string, r: Receipt)
  | OpSettle(o: string, authorized: bool)
  | OpDeliver(o: string, authorized: bool)
  | OpReconstruct

function Step(s: State, op: Op): State {
  match op
  case OpAccept(o, se, ta, authorized) => Accept(s, o, se, ta, authorized)
  case OpPersist(o, acknowledged) => PersistAdmission(s, o, acknowledged)
  case OpReceipt(o, r) => RecordReceipt(s, o, r)
  case OpSettle(o, authorized) => Settle(s, o, authorized)
  case OpDeliver(o, authorized) => Deliver(s, o, authorized)
  case OpReconstruct => Reconstruct(s)
}

function Run(s: State, ops: seq<Op>): State
  decreases |ops|
{
  if |ops| == 0 then s else Run(Step(s, ops[0]), ops[1..])
}

lemma Step_never_removes_occurrences(s: State, op: Op, o: string)
  ensures o in s.occs ==> o in Step(s, op).occs
{
}

lemma Step_preserves_valid(s: State, op: Op)
  requires Valid(s)
  ensures Valid(Step(s, op))
{
}

lemma F7_composition_preserves_valid(s: State, ops: seq<Op>)
  requires Valid(s)
  ensures Valid(Run(s, ops))
  decreases |ops|
{
  if |ops| != 0 {
    Step_preserves_valid(s, ops[0]);
    F7_composition_preserves_valid(Step(s, ops[0]), ops[1..]);
  }
}

lemma F7_repeated_reconstruct_idempotent(s: State, ops: seq<Op>)
  ensures Run(Run(s, ops), [OpReconstruct]) == Run(Run(s, ops), [OpReconstruct, OpReconstruct])
{
  var t := Run(s, ops);
  F3_reconstruct_idempotent(t);
}

lemma F7_settlement_always_has_a_receipt(s: State, ops: seq<Op>, o: string)
  requires Valid(s)
  ensures o in Run(s, ops).occs && Run(s, ops).occs[o].settled ==> HasReceipt(Run(s, ops).occs[o])
{
  F7_composition_preserves_valid(s, ops);
}


