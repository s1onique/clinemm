// ACT-CLINEMM-DHP-03-04-C1-ADMISSION-SETTLEMENT-CORRESPONDENCE-CLOSURE-01
//
// NARROWLY ADDITIVE SUCCESSOR of
//   dhp0304.admission-settlement.model.dfy   (parent, bytes preserved)
//
// It REFINES the parent contract to close the correspondence gaps the parent
// D1 review identified. Every obligation F1-F7 of the ACT is discharged here.
//
// WHAT CHANGED, AND WHY.
//   1. ADMISSION and TERMINAL facts are SEPARATE, INDEPENDENT fields. The
//      parent's `Reconstruct` destroyed the terminal fact whenever the
//      admission was not durable; recovery now preserves each fact to the
//      extent its OWN retained evidence permits.
//   2. The modeled OCCURRENCE IDENTITY is COMPLETE — the incumbent admission
//      tuple: jobId, ownerSession, OPTIONAL ownerTask, OPTIONAL
//      admissionIdentity (the incumbent observation-capacity permit id),
//      admittedAtMs and the always-false reexecution marker.
//   3. RETENTION is modeled as an INTENTIONAL transition distinct from
//      unexpected loss, with a bound and a conservation obligation.
//   4. HISTORICAL ABSENCE is UNESTABLISHED. There is no `Denied` state: a
//      refused acceptance leaves NO record, and an unestablished occurrence
//      is never promoted to a denial or to an admission.
//
// WHAT IS NOT PROVEN HERE (documented refinement assumptions; witnessed at
// the real production seam by the R1-R8 witnesses):
//   * the incumbent filesystem commit acknowledgement — the `acknowledged`
//     input is an ENVIRONMENTAL OBSERVATION of the persistence boundary;
//   * the incumbent Elm terminal-consumption decision — an EXTERNAL input;
//   * an OS restart / crash-mid-write durability claim.

// ---------------------------------------------------------------------------
// The complete incumbent identity tuple.
// ---------------------------------------------------------------------------
datatype OptStr =
  | Absent
  | Present(value: string)

datatype Identity = Identity(
  jobId: string,
  ownerSession: string,
  ownerTask: OptStr,
  admissionIdentity: OptStr,
  // Decimal rendering of the persisted `admittedAtMs` (an opaque immutable
  // metadata component: only equality/immutability matter here).
  admittedAtMs: string,
  reexecutionAllowed: bool
)

// ---------------------------------------------------------------------------
// INDEPENDENT facts.
// ---------------------------------------------------------------------------
datatype AdmissionFact =
  | NoAdmissionFact
  | PendingAdmission(ident: Identity)
  | DurableAdmission(ident: Identity)

datatype Outcome = ORunning | OExited | ODeadlineExceeded | OCancelled | OSpawnFailed | OContainmentFailed

datatype Containment = CGone | CAlive | CEperm | CUnknown | CPgidUnset

datatype Receipt = Receipt(rOcc: string, rOutcome: Outcome, rContainment: Containment, rRecordedAtMs: int)

datatype OptReceipt = NoReceipt | SomeReceipt(r: Receipt)

datatype OccState = OccState(
  admission: AdmissionFact,
  terminal: OptReceipt,
  settled: bool,
  delivered: bool,
  authorityOutstanding: bool
)

datatype State = State(occs: map<string, OccState>)

// ---------------------------------------------------------------------------
// Accessors (total: the model never relies on a partial destructor).
// ---------------------------------------------------------------------------
function AdmissionIdent(a: AdmissionFact): Identity {
  match a
  case NoAdmissionFact => Identity("", "", Absent, Absent, "none", false)
  case PendingAdmission(i) => i
  case DurableAdmission(i) => i
}

function HasAdmissionFact(a: AdmissionFact): bool {
  match a
  case NoAdmissionFact => false
  case PendingAdmission(_) => true
  case DurableAdmission(_) => true
}

function AdmissionName(a: AdmissionFact): string {
  match a
  case NoAdmissionFact => "NotAdmitted"
  case PendingAdmission(_) => "AdmittedPending"
  case DurableAdmission(_) => "AdmittedDurable"
}

function OptName(v: OptStr): string {
  match v
  case Absent => "none"
  case Present(x) => x
}

function ReceiptOcc(t: OptReceipt): string {
  match t
  case NoReceipt => "none"
  case SomeReceipt(r) => r.rOcc
}

function ReceiptContainment(t: OptReceipt): Containment {
  match t
  case NoReceipt => CPgidUnset
  case SomeReceipt(r) => r.rContainment
}

predicate HasTerminal(x: OccState) {
  x.terminal.SomeReceipt?
}

predicate ProvenGone(x: OccState) {
  match x.terminal
  case NoReceipt => false
  case SomeReceipt(r) => r.rContainment == CGone
}

// ---------------------------------------------------------------------------
// The structural invariant.
//   * a settlement requires an ACTUAL terminal receipt proving containment
//     gone (F4) — settlement never exists on an absent fact;
//   * a receipt belongs to THIS occurrence (identity relation, F1/F4);
//   * a recorded admission fact is keyed to ITS OWN occurrence and never
//     grants re-execution (F1/F2/F6).
// ---------------------------------------------------------------------------
predicate Valid(s: State) {
  forall o :: o in s.occs ==>
    // a settlement exists only on an ACTUAL terminal receipt (F4) — the
    // incumbent permits a later terminal event to REPLACE the receipt while
    // the settlement flag is kept, so `ProvenGone` is the Settle GUARD and
    // NOT an invariant of the retained state;
    && (s.occs[o].settled ==> HasTerminal(s.occs[o]))
    && (HasTerminal(s.occs[o]) ==> ReceiptOcc(s.occs[o].terminal) == o)
    && (HasAdmissionFact(s.occs[o].admission) ==> AdmissionIdent(s.occs[o].admission).jobId == o)
    && (HasAdmissionFact(s.occs[o].admission) ==> !AdmissionIdent(s.occs[o].admission).reexecutionAllowed)
}

// ---------------------------------------------------------------------------
// TRANSITION 1 — the INCUMBENT acceptance decision.
//
// `authorized` is an INPUT produced by the real acceptance seam. The model
// never decides it: it records the incumbent decision.
//   * a REFUSED acceptance leaves NO record (absence stays UNESTABLISHED);
//   * a repeat/foreign acceptance NEVER rewrites an existing admission.
// ---------------------------------------------------------------------------
function Accept(s: State, o: string, ident: Identity, authorized: bool): State {
  if !authorized then s
  else if o in s.occs then s
  else if ident.jobId != o then s
  else if ident.reexecutionAllowed then s
  else State(s.occs[o := OccState(PendingAdmission(ident), NoReceipt, false, false, true)])
}

// ---------------------------------------------------------------------------
// TRANSITION 2 — the INCUMBENT persistence ACKNOWLEDGEMENT of that exact
// occurrence's admission commit. `acknowledged` is an ENVIRONMENTAL
// OBSERVATION: ONLY a VERIFIED commit of THIS candidate promotes PENDING to
// DURABLE. Anything else leaves the state unchanged (F2).
// ---------------------------------------------------------------------------
function Acknowledge(s: State, o: string, acknowledged: bool): State {
  if acknowledged && o in s.occs && s.occs[o].admission.PendingAdmission? then
    State(s.occs[o := s.occs[o].(admission := DurableAdmission(AdmissionIdent(s.occs[o].admission)))])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 3 — the INCUMBENT terminal receipt (the terminalization seam).
//
// INDEPENDENT of admission. A receipt for ANOTHER occurrence is refused.
// Recording never admits, settles, delivers or re-executes (F1/F4).
// ---------------------------------------------------------------------------
function RecordTerminal(s: State, o: string, r: Receipt): State {
  if r.rOcc != o then s
  else if o in s.occs then
    // A repeated terminal event replaces the receipt in place and NEVER
    // un-settles or un-delivers.
    State(s.occs[o := s.occs[o].(terminal := SomeReceipt(r))])
  else
    // A terminal fact with NO admission fact at all is still a real,
    // independent fact. It grants no authority and no admission.
    State(s.occs[o := OccState(NoAdmissionFact, SomeReceipt(r), false, false, false)])
}

// ---------------------------------------------------------------------------
// TRANSITION 4 — the INCUMBENT authorized terminal settlement.
//
// Requires a terminal receipt proving containment gone AND the incumbent
// authorization input. Duplicate settlement is a no-op; settlement never
// touches admission or receipt identity (F4).
// ---------------------------------------------------------------------------
function Settle(s: State, o: string, authorized: bool): State {
  if authorized && o in s.occs && HasTerminal(s.occs[o]) && !s.occs[o].settled && ProvenGone(s.occs[o]) then
    State(s.occs[o := s.occs[o].(settled := true)])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 5 — the INCUMBENT model-facing DELIVERY decision (Elm authority).
// `authorized` is that EXTERNAL decision; the model never derives it, and no
// other transition ever delivers.
// ---------------------------------------------------------------------------
function Deliver(s: State, o: string, authorized: bool): State {
  if authorized && o in s.occs && !s.occs[o].delivered then
    State(s.occs[o := s.occs[o].(delivered := true)])
  else s
}

// ---------------------------------------------------------------------------
// TRANSITION 6 — RECONSTRUCTION from the retained evidence.
//
// EACH FACT IS RESTORED FROM ITS OWN EVIDENCE, INDEPENDENTLY:
//   * a DURABLE admission keeps its COMPLETE identity;
//   * a PENDING (unacknowledged) admission is NOT promoted — it becomes
//     UNESTABLISHED (NoAdmissionFact);
//   * a TERMINAL receipt, its SETTLEMENT and its DELIVERY survive whether or
//     not an admission fact survived (F3) — the parent model's defect;
//   * the live observation authority is NEVER re-instated;
//   * reconstruction never settles, delivers or re-admits.
// ---------------------------------------------------------------------------
function Reconstruct(s: State): State {
  State(
    map o | o in s.occs ::
      if s.occs[o].admission.DurableAdmission? then
        s.occs[o].(authorityOutstanding := false)
      else
        s.occs[o].(admission := NoAdmissionFact, authorityOutstanding := false)
  )
}

// ---------------------------------------------------------------------------
// TRANSITION 7 — INTENTIONAL, BOUNDED retention expiry of an ADMISSION FACT.
//
// It mirrors the actual production retention mechanism
// (`DurableJobLifecycleStore.evictExcessAdmissions`): the bounded retention
// expires the ADMISSION record of an occurrence and NEVER the terminal or
// settlement fact, which are retained independently.
//
// Only an acknowledged admission fact that NO LONGER backs a live obligation
// may expire: no outstanding observation authority and no unsettled terminal
// disposition. Intentional expiry is DISTINCT from unexpected loss, and it
// preserves every unrelated retained fact AND the terminal fact of the same
// occurrence (F5).
// ---------------------------------------------------------------------------
predicate Evictable(s: State, o: string) {
  o in s.occs
    && s.occs[o].admission.DurableAdmission?
    && !s.occs[o].authorityOutstanding
    && (!HasTerminal(s.occs[o]) || s.occs[o].settled)
}

function Evict(s: State, o: string): State {
  if Evictable(s, o) then
    State(s.occs[o := s.occs[o].(admission := NoAdmissionFact)])
  else s
}

predicate NoEvictable(s: State) {
  forall k :: k in s.occs ==> !Evictable(s, k)
}

// ---------------------------------------------------------------------------
// F1 — COMPLETE IDENTITY CONSERVATION.
// ---------------------------------------------------------------------------
lemma F1_accept_conserves_other(s: State, o: string, other: string, ident: Identity, auth: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> Accept(s, o, ident, auth).occs[x] == s.occs[x]
{
}

lemma F1_accept_never_relabels_existing(s: State, o: string, ident: Identity, auth: bool)
  ensures o in s.occs ==> Accept(s, o, ident, auth).occs[o] == s.occs[o]
{
}

lemma F1_accept_refused_records_nothing(s: State, o: string, ident: Identity)
  ensures Accept(s, o, ident, false) == s
{
}

lemma F1_acknowledge_conserves_complete_identity(s: State, o: string, ack: bool)
  ensures o in s.occs && s.occs[o].admission.PendingAdmission? && ack
    ==> (AdmissionIdent(Acknowledge(s, o, ack).occs[o].admission) == AdmissionIdent(s.occs[o].admission))
{
}

lemma F1_acknowledge_conserves_other(s: State, o: string, other: string, ack: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> Acknowledge(s, o, ack).occs[x] == s.occs[x]
{
}

lemma F1_reconstruct_conserves_durable_identity(s: State, o: string)
  ensures o in s.occs && s.occs[o].admission.DurableAdmission?
    ==> (o in Reconstruct(s).occs
      && AdmissionIdent(Reconstruct(s).occs[o].admission) == AdmissionIdent(s.occs[o].admission))
{
}

lemma F1_optional_fields_conserved(s: State, o: string)
  requires Valid(s)
  ensures o in s.occs && s.occs[o].admission.DurableAdmission?
    ==> (o in Reconstruct(s).occs
      && AdmissionIdent(Reconstruct(s).occs[o].admission).ownerTask
          == AdmissionIdent(s.occs[o].admission).ownerTask
      && AdmissionIdent(Reconstruct(s).occs[o].admission).admissionIdentity
          == AdmissionIdent(s.occs[o].admission).admissionIdentity
      && AdmissionIdent(Reconstruct(s).occs[o].admission).admittedAtMs
          == AdmissionIdent(s.occs[o].admission).admittedAtMs
      && AdmissionIdent(Reconstruct(s).occs[o].admission).ownerSession
          == AdmissionIdent(s.occs[o].admission).ownerSession
      && !AdmissionIdent(Reconstruct(s).occs[o].admission).reexecutionAllowed)
{
}

// Two DISTINCT admitted occurrences never share an occurrence identity: a
// recorded admission fact is keyed to its OWN jobId, so distinct occurrences
// have distinct identities (no aliasing).
lemma F1_distinct_occurrences_do_not_alias(s: State, a: string, b: string, identA: Identity, auth: bool)
  requires Valid(s)
  requires a != b && a !in s.occs
  requires identA.jobId == a && !identA.reexecutionAllowed && auth
  ensures AdmissionIdent(Accept(s, a, identA, auth).occs[a].admission).jobId == a
  ensures b in s.occs
    ==> (AdmissionIdent(Accept(s, a, identA, auth).occs[b].admission) == AdmissionIdent(s.occs[b].admission))
{
}

// ---------------------------------------------------------------------------
// F2 — DURABLE TRUTH.
// ---------------------------------------------------------------------------
lemma F2_durable_requires_acknowledged_pending(s: State, o: string, ack: bool)
  ensures o in Acknowledge(s, o, ack).occs && Acknowledge(s, o, ack).occs[o].admission.DurableAdmission?
    ==> o in s.occs && (s.occs[o].admission.DurableAdmission? || (ack && s.occs[o].admission.PendingAdmission?))
{
  if o in s.occs && s.occs[o].admission.PendingAdmission? && ack {
    var t := Acknowledge(s, o, ack);
    assert t.occs[o] == s.occs[o].(admission := DurableAdmission(AdmissionIdent(s.occs[o].admission)));
  }
}

lemma F2_acknowledgement_alone_creates_nothing(s: State, o: string)
  ensures o !in s.occs ==> o !in Acknowledge(s, o, true).occs
{
}

lemma F2_rejected_acknowledgement_no_durable(s: State, o: string)
  ensures o in s.occs && s.occs[o].admission.PendingAdmission?
    ==> Acknowledge(s, o, false).occs[o].admission.PendingAdmission?
{
}

lemma F2_persist_only_that_occurrence(s: State, o: string, other: string, ack: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> Acknowledge(s, o, ack).occs[x] == s.occs[x]
{
}

lemma F2_admission_grants_no_execution(s: State, o: string, ident: Identity)
  requires o !in s.occs
  ensures var t := Acknowledge(Accept(s, o, ident, true), o, true);
    o in t.occs ==> (t.occs[o].terminal.NoReceipt? && !t.occs[o].settled && !t.occs[o].delivered)
{
}

// ---------------------------------------------------------------------------
// F3 — INDEPENDENT RECOVERY.
// ---------------------------------------------------------------------------
lemma F3_terminal_fact_survives_missing_admission(s: State, o: string)
  requires o in s.occs && HasTerminal(s.occs[o])
  ensures o in Reconstruct(s).occs && HasTerminal(Reconstruct(s).occs[o])
{
}

lemma F3_terminal_fact_survives_pending_admission(s: State, o: string)
  requires o in s.occs && s.occs[o].admission.PendingAdmission? && HasTerminal(s.occs[o])
  ensures o in Reconstruct(s).occs && HasTerminal(Reconstruct(s).occs[o])
{
}

lemma F3_settlement_survives_recovery(s: State, o: string)
  requires o in s.occs && s.occs[o].settled
  ensures Reconstruct(s).occs[o].settled
{
}

lemma F3_admission_does_not_imply_terminal(s: State, o: string)
  requires Valid(s)
  requires o in s.occs && s.occs[o].admission.DurableAdmission? && s.occs[o].terminal.NoReceipt?
  ensures Reconstruct(s).occs[o].terminal.NoReceipt? && !Reconstruct(s).occs[o].settled
{
}

lemma F3_pending_not_promoted(s: State, o: string)
  requires o in s.occs && s.occs[o].admission.PendingAdmission? && !s.occs[o].admission.DurableAdmission?
  ensures Reconstruct(s).occs[o].admission.NoAdmissionFact?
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

lemma F3_reconstruct_never_creates_terminal(s: State, o: string)
  ensures o in Reconstruct(s).occs && HasTerminal(Reconstruct(s).occs[o])
    ==> o in s.occs && HasTerminal(s.occs[o])
{
}

lemma F3_reconstruct_never_delivers(s: State, o: string)
  ensures o in Reconstruct(s).occs && Reconstruct(s).occs[o].delivered
    ==> o in s.occs && s.occs[o].delivered
{
}

// ---------------------------------------------------------------------------
// F4 — RECEIPT / SETTLEMENT LINEAGE.
// ---------------------------------------------------------------------------
lemma F4_settle_requires_receipt_and_authority(s: State, o: string, auth: bool)
  requires Valid(s)
  ensures o in s.occs && Settle(s, o, auth).occs[o].settled && !s.occs[o].settled
    ==> (HasTerminal(s.occs[o]) && ProvenGone(s.occs[o]) && auth)
{
  if auth && o in s.occs && HasTerminal(s.occs[o]) && !s.occs[o].settled && ProvenGone(s.occs[o]) {
    assert Settle(s, o, auth) == State(s.occs[o := s.occs[o].(settled := true)]);
    assert HasTerminal(s.occs[o]) && ProvenGone(s.occs[o]);
  }
}

lemma F4_settle_is_idempotent(s: State, o: string, auth: bool)
  ensures Settle(Settle(s, o, auth), o, auth) == Settle(s, o, auth)
{
}

lemma F4_settle_does_not_rewrite_identity(s: State, o: string, auth: bool)
  ensures o in Settle(s, o, auth).occs
    ==> (o in s.occs
      && Settle(s, o, auth).occs[o].admission == s.occs[o].admission
      && Settle(s, o, auth).occs[o].terminal == s.occs[o].terminal)
{
}

lemma F4_unrelated_occurrence_not_settled(s: State, o: string, other: string, auth: bool)
  requires o != other
  ensures forall x :: x in s.occs && x != o ==> Settle(s, o, auth).occs[x] == s.occs[x]
{
}

lemma F4_unavailable_containment_never_settles_as_success(s: State, o: string, auth: bool)
  requires o in s.occs && HasTerminal(s.occs[o]) && !ProvenGone(s.occs[o]) && !s.occs[o].settled
  ensures !Settle(s, o, auth).occs[o].settled
{
  assert !(auth && o in s.occs && HasTerminal(s.occs[o]) && !s.occs[o].settled && ProvenGone(s.occs[o]));
}

// ---------------------------------------------------------------------------
// F5 — WRITE AND LIFETIME COMPOSITION.
// ---------------------------------------------------------------------------
lemma F5_evict_preserves_unrelated(s: State, o: string, other: string)
  requires o != other
  ensures other in s.occs ==> (other in Evict(s, o).occs && Evict(s, o).occs[other] == s.occs[other])
{
}

lemma F5_evict_never_removes_live_obligation(s: State, o: string)
  requires o in s.occs
  requires s.occs[o].authorityOutstanding || (HasTerminal(s.occs[o]) && !s.occs[o].settled)
  ensures Evict(s, o) == s
{
  assert !Evictable(s, o);
}

lemma F5_evict_preserves_terminal_fact(s: State, o: string)
  ensures o in s.occs
    ==> (o in Evict(s, o).occs
      && Evict(s, o).occs[o].terminal == s.occs[o].terminal
      && Evict(s, o).occs[o].settled == s.occs[o].settled
      && Evict(s, o).occs[o].delivered == s.occs[o].delivered)
{
}

lemma F5_evict_removes_only_evictable(s: State, o: string)
  requires o in s.occs
  ensures s.occs[o].admission.DurableAdmission? && Evict(s, o).occs[o].admission.NoAdmissionFact?
    ==> Evictable(s, o)
{
  if !Evictable(s, o) {
    assert Evict(s, o) == s;
  }
}

lemma F5_evict_never_removes_an_occurrence(s: State, o: string, other: string)
  ensures other in s.occs ==> other in Evict(s, o).occs
{
}

lemma F5_reconstruct_preserves_unrelated(s: State, o: string, other: string)
  requires o != other
  ensures other in s.occs ==> (other in Reconstruct(s).occs && Reconstruct(s).occs[other].admission == ReconstructAdmission(s.occs[other].admission))
{
}

function ReconstructAdmission(a: AdmissionFact): AdmissionFact {
  if a.DurableAdmission? then a else NoAdmissionFact
}

lemma F5_step_conserves_every_other_occurrence(s: State, a: string, other: string, ident: Identity, auth: bool, ack: bool, r: Receipt, dAuth: bool)
  requires a != other
  ensures other in s.occs
    ==> (Acknowledge(RecordTerminal(Settle(Accept(Deliver(s, a, dAuth), a, ident, auth), a, auth), a, r), a, ack).occs[other] == s.occs[other])
{
}

// ---------------------------------------------------------------------------
// F6 — NON-AUTHORITY.
// ---------------------------------------------------------------------------
lemma F6_recording_never_delivers(s: State, o: string, ident: Identity, ack: bool)
  requires o !in s.occs
  ensures var t := Acknowledge(Accept(s, o, ident, true), o, ack);
    o in t.occs ==> !t.occs[o].delivered
{
}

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
      && Deliver(s, o, auth).occs[o].admission == s.occs[o].admission
      && Deliver(s, o, auth).occs[o].settled == s.occs[o].settled
      && Deliver(s, o, auth).occs[o].terminal == s.occs[o].terminal)
{
}

lemma F6_reexecution_never_granted(s: State, o: string)
  requires Valid(s)
  ensures o in Reconstruct(s).occs && HasAdmissionFact(Reconstruct(s).occs[o].admission)
    ==> !AdmissionIdent(Reconstruct(s).occs[o].admission).reexecutionAllowed
{
  if o in s.occs && s.occs[o].admission.DurableAdmission? {
    assert Reconstruct(s).occs[o] == s.occs[o].(authorityOutstanding := false);
  }
}

// ---------------------------------------------------------------------------
// F7 — COMPOSITION AND NONVACUITY.
// ---------------------------------------------------------------------------
datatype Op =
  | OpAccept(o: string, ident: Identity, authorized: bool)
  | OpAcknowledge(o: string, acknowledged: bool)
  | OpTerminal(o: string, r: Receipt)
  | OpSettle(o: string, authorized: bool)
  | OpDeliver(o: string, authorized: bool)
  | OpReconstruct
  | OpEvict(o: string)

function Step(s: State, op: Op): State {
  match op
  case OpAccept(o, ident, authorized) => Accept(s, o, ident, authorized)
  case OpAcknowledge(o, acknowledged) => Acknowledge(s, o, acknowledged)
  case OpTerminal(o, r) => RecordTerminal(s, o, r)
  case OpSettle(o, authorized) => Settle(s, o, authorized)
  case OpDeliver(o, authorized) => Deliver(s, o, authorized)
  case OpReconstruct => Reconstruct(s)
  case OpEvict(o) => Evict(s, o)
}

function Run(s: State, ops: seq<Op>): State
  decreases |ops|
{
  if |ops| == 0 then s else Run(Step(s, ops[0]), ops[1..])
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
  ensures o in Run(s, ops).occs && Run(s, ops).occs[o].settled ==> HasTerminal(Run(s, ops).occs[o])
{
  F7_composition_preserves_valid(s, ops);
}

// --- NONVACUITY: every required state class is REACHABLE. ----------------
lemma F7_reachable_accepted_pending(ident: Identity)
  requires ident.jobId == "occ-a" && !ident.reexecutionAllowed
  ensures var s := Accept(State(map[]), "occ-a", ident, true);
    "occ-a" in s.occs && s.occs["occ-a"].admission.PendingAdmission?
      && s.occs["occ-a"].terminal.NoReceipt? && s.occs["occ-a"].authorityOutstanding
{
}

lemma F7_reachable_acknowledged(ident: Identity)
  requires ident.jobId == "occ-a" && !ident.reexecutionAllowed
  ensures var s := Acknowledge(Accept(State(map[]), "occ-a", ident, true), "occ-a", true);
    "occ-a" in s.occs && s.occs["occ-a"].admission.DurableAdmission?
      && s.occs["occ-a"].terminal.NoReceipt?
{
}

lemma F7_reachable_unestablished_refused(ident: Identity)
  requires ident.jobId == "occ-a"
  ensures Accept(State(map[]), "occ-a", ident, false) == State(map[])
{
}

lemma F7_reachable_terminal_only(r: Receipt)
  requires r.rOcc == "occ-a"
  ensures var s := RecordTerminal(State(map[]), "occ-a", r);
    "occ-a" in s.occs && s.occs["occ-a"].admission.NoAdmissionFact?
      && s.occs["occ-a"].terminal.SomeReceipt?
{
}

lemma F7_reachable_both(ident: Identity, r: Receipt)
  requires ident.jobId == "occ-a" && !ident.reexecutionAllowed && r.rOcc == "occ-a"
  ensures var s := RecordTerminal(Acknowledge(Accept(State(map[]), "occ-a", ident, true), "occ-a", true), "occ-a", r);
    "occ-a" in s.occs && s.occs["occ-a"].admission.DurableAdmission?
      && s.occs["occ-a"].terminal.SomeReceipt?
{
}

lemma F7_reachable_pending_with_durable_terminal(ident: Identity, r: Receipt)
  requires ident.jobId == "occ-a" && !ident.reexecutionAllowed && r.rOcc == "occ-a"
  ensures var s := RecordTerminal(Accept(State(map[]), "occ-a", ident, true), "occ-a", r);
    var t := Reconstruct(s);
    "occ-a" in t.occs && t.occs["occ-a"].admission.NoAdmissionFact? && t.occs["occ-a"].terminal.SomeReceipt?
{
}

lemma F7_reachable_settled_then_evicted(ident: Identity, r: Receipt)
  requires ident.jobId == "occ-a" && !ident.reexecutionAllowed && r.rOcc == "occ-a" && r.rContainment == CGone
  ensures var s := Settle(RecordTerminal(Acknowledge(Accept(State(map[]), "occ-a", ident, true), "occ-a", true), "occ-a", r), "occ-a", true);
    var d := Reconstruct(s);
    var e := Evict(d, "occ-a");
    // retention expires the ADMISSION fact only; the terminal/settlement fact
    // is retained independently and the occurrence is never removed;
    "occ-a" in e.occs && e.occs["occ-a"].admission.NoAdmissionFact? && e.occs["occ-a"].settled
      && e.occs["occ-a"].terminal.SomeReceipt?
{
}

lemma F7_reachable_retained_unrelated(identA: Identity, identB: Identity, r: Receipt)
  requires identA.jobId == "occ-a" && identB.jobId == "occ-b"
    && !identA.reexecutionAllowed && !identB.reexecutionAllowed && r.rOcc == "occ-a" && r.rContainment == CGone
  ensures var s := Settle(RecordTerminal(Acknowledge(Accept(State(map[]), "occ-a", identA, true), "occ-a", true), "occ-a", r), "occ-a", true);
    var withB := Accept(s, "occ-b", identB, true);
    var d := Reconstruct(withB);
    var e := Evict(d, "occ-a");
    // the UNRELATED occurrence is retained and its admission is UNESTABLISHED
    // after recovery (a pending admission is never promoted);
    "occ-b" in e.occs && e.occs["occ-b"].admission.NoAdmissionFact? && e.occs["occ-a"].terminal.SomeReceipt?
{
}

// --- GUARDS ADMIT VALID CASES AND REJECT INVALID ONES. --------------------
lemma F7_guard_refuses_foreign_receipt(s: State, o: string, r: Receipt)
  requires r.rOcc != o
  ensures RecordTerminal(s, o, r) == s
{
}

lemma F7_guard_refuses_unproven_settlement(s: State, o: string, auth: bool)
  requires o in s.occs && HasTerminal(s.occs[o]) && !ProvenGone(s.occs[o])
  ensures Settle(s, o, auth) == s
{
}

lemma F7_guard_refuses_unauthorized_accept(s: State, o: string, ident: Identity)
  ensures Accept(s, o, ident, false) == s
{
}


