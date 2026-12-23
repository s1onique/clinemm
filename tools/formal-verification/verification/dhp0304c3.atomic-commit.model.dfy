// ACT-CLINEMM-DHP-03-04-C3-ATOMIC-COMMIT-ACKNOWLEDGEMENT-CONSERVATION-01
//
// ADDITIVE SUCCESSOR of the PRESERVED C2 model
//   dhp0304c2.classification-persistence.model.dfy (bytes preserved: it is
//   INCLUDED, never edited, so the historical C2 classifier and the historical
//   C2 overlap-gap counterexample remain byte-for-byte available).
//
// This model discharges the C3 obligations F1-F6 over the ONE seam the C3 ACT
// identifies: the incumbent serialized commit boundary
// (`runExclusiveCommit` + `commitDurablyAsync` in
//  apps/vscode/src/sdk/durable-job-lifecycle-store.ts).
//
// THE CORRECTED CONTRACT that is verified here is the implementation's:
//   the ACKNOWLEDGEMENT PUBLICATION of a successful commit happens INSIDE the
//   exclusive section, BEFORE the exclusive section is handed to a queued
//   successor. The model represents that ordering explicitly (Acquire ->
//   ResolveOk(publish) -> Release) instead of collapsing the steps, and keeps
//   the LEGACY ordering (publish AFTER Release) as an explicitly proved
//   VIOLATING transition so the causal necessity is a theorem, not prose.
//
// The model never assumes the conservation invariant: `WellFormed` is purely
// structural, and `Conserved` is proved to be preserved by every transition
// from any well-formed state (F6).

include "dhp0304c2.classification-persistence.model.dfy"

// ---------------------------------------------------------------------------
// F1 - identity-bearing facts. The EXACT incumbent tuples (no bare booleans).
// ---------------------------------------------------------------------------

// The durable ADMISSION fact (the incumbent `DurableJobAdmissionPersistedRecord`
// minus the constant `recordKind`, which is fixed to "admission").
datatype AdmissionFact = AdmissionFact(
  jobId: string,
  ownerSessionId: string,
  ownerTaskId: OptStr,        // optionality preserved
  admissionIdentity: OptStr,  // optionality preserved
  admittedAtMs: int,          // the incumbent always records a number
  reexecutionAllowed: bool    // valid admission: always false
)

predicate ValidAdmissionFact(f: AdmissionFact) {
  |f.jobId| > 0 && |f.ownerSessionId| > 0 && f.reexecutionAllowed == false
}

// The independently retained TERMINAL (disposition) fact, with the incumbent
// fields that the shared writer carries.
datatype TerminalFact = TerminalFact(
  jobId: string,
  ownerSessionId: string,
  executionOutcome: string,
  containment: string,
  exitCode: int,
  receiptSettled: bool,
  delivered: bool,
  reexecutionAllowed: bool,
  authorityOutstanding: bool
)

// The AUTHORITATIVE COMMITTED REPRESENTATION: exactly the records the
// incumbent sink acknowledged. The production artifact is one array; the two
// sets model membership with EXACT IDENTITY.
datatype Representation = Representation(
  rAdmissions: set<AdmissionFact>,
  rTerminals: set<TerminalFact>
)

// ---------------------------------------------------------------------------
// The reachable state of the shared serialized boundary.
//
//   pendingAdm  accepted in memory, NOT acknowledged (a request, queued or not)
//   ackedAdm    acknowledged facts: the publication of a successful commit
//   terminals   incumbent authoritative retained terminal facts
//   committed   the last acknowledged successful commit
//   busy        ownership of the exclusive serialized section
//   queue       eligible requests waiting for the exclusive section (FIFO)
// ---------------------------------------------------------------------------
datatype CState = CState(
  pendingAdm: set<AdmissionFact>,
  ackedAdm: set<AdmissionFact>,
  terminals: set<TerminalFact>,
  committed: Representation,
  busy: bool,
  queue: seq<AdmissionFact>
)

// The structural well-formedness of a state. NOTE: this does NOT include the
// conservation invariant - the invariant is PROVED, never assumed.
predicate WellFormed(s: CState) {
  // accepted and acknowledged facts are disjoint
  (forall x :: x in s.pendingAdm ==> !(x in s.ackedAdm)) &&
  (forall x :: x in s.ackedAdm ==> !(x in s.pendingAdm)) &&
  // every queued request is an accepted, still unacknowledged fact
  (forall x :: x in s.queue ==> x in s.pendingAdm) &&
  // only valid, non-authorizing admission facts are ever represented
  (forall f :: f in s.pendingAdm ==> ValidAdmissionFact(f)) &&
  (forall f :: f in s.ackedAdm ==> ValidAdmissionFact(f)) &&
  (forall f :: f in s.committed.rAdmissions ==> ValidAdmissionFact(f)) &&
  // a terminal fact never carries re-execution authority
  (forall t :: t in s.terminals ==> t.reexecutionAllowed == false) &&
  (forall t :: t in s.committed.rTerminals ==> t.reexecutionAllowed == false)
}

// THE REQUIRED CONSERVATION INVARIANT: at every applicable successful commit
// and acknowledgement publication boundary, every acknowledged fact still
// entitled to retention is present, with its conserved identity, in the
// authoritative committed representation; retained terminal facts likewise.
predicate Conserved(s: CState) {
  s.ackedAdm <= s.committed.rAdmissions &&
  s.terminals == s.committed.rTerminals
}

function EmptyState(): CState {
  CState({}, {}, {}, Representation({}, {}), false, [])
}

// Two DISTINCT, inert, valid synthetic admission facts used by the reachable
// non-vacuity / composition witnesses (F2/F5/F6). They carry no authority.
function FactA(): AdmissionFact {
  AdmissionFact("jA", "sA", Present("tA"), Present("permit-a"), 10, false)
}

function FactB(): AdmissionFact {
  AdmissionFact("jB", "sB", Absent, Present("permit-b"), 20, false)
}

function FactC(): AdmissionFact {
  AdmissionFact("jC", "sC", Present("tC"), Absent, 30, false)
}

// An inert independently retained TERMINAL fact and its settled successor.
function TerminalOpen(): TerminalFact {
  TerminalFact("jT", "sT", "exited", "gone", 0, false, false, false, true)
}

function TerminalSettled(): TerminalFact {
  TerminalFact("jT", "sT", "exited", "gone", 0, true, false, false, true)
}

// ---------------------------------------------------------------------------
// The incumbent writer's SNAPSHOT: every fact ALREADY ACKNOWLEDGED at snapshot
// time plus the candidate (`admissionRecordsIncluding(candidate)` in the
// implementation). A pending fact that is not this candidate is NOT a durable
// fact and is deliberately not projected.
// ---------------------------------------------------------------------------
function CommitSnap(s: CState, cand: AdmissionFact): Representation {
  Representation(s.ackedAdm + {cand}, s.terminals)
}

function ReplaceTerminal(ts: set<TerminalFact>, cand: TerminalFact): set<TerminalFact> {
  (set t: TerminalFact | t in ts && t.jobId != cand.jobId :: t) + {cand}
}

// ---------------------------------------------------------------------------
// TRANSITIONS of the corrected implementation.
// ---------------------------------------------------------------------------

// A request becomes eligible: it is accepted in memory (pending) and queued
// for the exclusive section. It certifies NOTHING. An ineligible/duplicate
// request leaves the state unchanged (idempotent: the incumbent refuses a
// conflicting owner and treats a same-owner repeat as idempotent).
function Enqueue(s: CState, f: AdmissionFact): CState {
  if (f in s.pendingAdm) || (f in s.ackedAdm) || !ValidAdmissionFact(f) then s
  else CState(s.pendingAdm + {f}, s.ackedAdm, s.terminals, s.committed, s.busy, s.queue + [f])
}

// Acquisition of the exclusive section: the head of the FIFO queue becomes the
// single active owner. (An idle commit starts at the caller's own call site,
// so the caller acquires and then resolves in the same turn.) A request cannot
// acquire while the section is held: the state is unchanged.
function Acquire(s: CState): CState {
  if s.busy || |s.queue| == 0 then s
  else CState(s.pendingAdm, s.ackedAdm, s.terminals, s.committed, true, s.queue[1..])
}

// SUCCESSFUL commit of the active owner, with the acknowledgement PUBLISHED
// INSIDE the exclusive section (the C3 correction). The exclusive section is
// still held here: `Release` hands it over.
function ResolveOk(s: CState, cand: AdmissionFact): CState {
  if !s.busy || !(cand in s.pendingAdm) then s
  else
    var r := CommitSnap(s, cand);
    CState(s.pendingAdm - {cand}, s.ackedAdm + {cand}, s.terminals, r, true, s.queue)
}

// FAILED / unverifiable commit of the active owner: NOTHING is published. The
// committed representation, the acknowledged set and the retained terminals
// are unchanged; the candidate stays accepted-in-memory only (pending,
// unacknowledged). No rollback claim is made and nothing is certified.
function ResolveFail(s: CState, cand: AdmissionFact): CState {
  if !s.busy || !(cand in s.pendingAdm) then s
  else CState(s.pendingAdm, s.ackedAdm, s.terminals, s.committed, true, s.queue)
}

// Handoff of the exclusive section: ownership is released so the next queued
// request can acquire it and build ITS snapshot from the published state.
function Release(s: CState): CState {
  if !s.busy then s
  else CState(s.pendingAdm, s.ackedAdm, s.terminals, s.committed, false, s.queue)
}

// Incumbent-authorized terminal settlement: the candidate replaces the
// retained terminal fact for the same job. The shared writer conserves the
// acknowledged admissions in the committed representation.
function SettleTerminalOk(s: CState, cand: TerminalFact): CState {
  if s.busy || !cand.receiptSettled || cand.reexecutionAllowed ||
     !(exists t :: t in s.terminals && t.jobId == cand.jobId && !t.receiptSettled) then s
  else
    var ts := ReplaceTerminal(s.terminals, cand);
    CState(s.pendingAdm, s.ackedAdm, ts, Representation(s.ackedAdm, ts), false, s.queue)
}

// A LAWFUL retention removal (the incumbent `enforceAdmissionRetention`): the
// explicitly evicted fact ends retention AND the trimmed representation is
// re-published, so the committed artifact equals the retained state.
function Evict(s: CState, f: AdmissionFact): CState {
  if !(f in s.ackedAdm) then s
  else
    CState(
      s.pendingAdm,
      s.ackedAdm - {f},
      s.terminals,
      Representation(s.ackedAdm - {f}, s.terminals),
      s.busy,
      s.queue
    )
}

// RECONSTRUCTION from an identical committed representation (the readback
// path). Restores the acknowledged facts ONLY: no pending, no queue, no
// execution, no re-admission.
function Restore(rep: Representation): CState {
  CState({}, rep.rAdmissions, rep.rTerminals, rep, false, [])
}

// ---------------------------------------------------------------------------
// THE LEGACY (PRE-C3) ORDERING, kept as a proved VIOLATING discriminator:
// the acknowledgement of a successful commit is published OUTSIDE the
// exclusive section, so a queued successor may build its snapshot before the
// publication.
// ---------------------------------------------------------------------------
function LegacyResolveOk(s: CState, cand: AdmissionFact): CState
  requires s.busy
  requires cand in s.pendingAdm
{
  // commit + release, WITHOUT publishing the acknowledgement
  CState(s.pendingAdm, s.ackedAdm, s.terminals, CommitSnap(s, cand), false, s.queue)
}

function LegacyPublish(s: CState, cand: AdmissionFact): CState
  requires cand in s.pendingAdm
{
  CState(s.pendingAdm - {cand}, s.ackedAdm + {cand}, s.terminals, s.committed, s.busy, s.queue)
}

// ---------------------------------------------------------------------------
// F1 - EXACT COMMIT LINEAGE.
// ---------------------------------------------------------------------------
lemma F1_success_certifies_exactly_the_candidate(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  ensures var t := ResolveOk(s, cand);
    cand in t.ackedAdm && cand in t.committed.rAdmissions
  ensures var t := ResolveOk(s, cand);
    forall x :: x in t.ackedAdm <==> (x in s.ackedAdm || x == cand)
{
  assert CommitSnap(s, cand).rAdmissions == s.ackedAdm + {cand};
}

lemma F1_unrelated_ack_does_not_certify(s: CState, cand: AdmissionFact, x: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  requires x != cand
  ensures (x in ResolveOk(s, cand).ackedAdm) <==> (x in s.ackedAdm)
  ensures (x in ResolveOk(s, cand).committed.rAdmissions) <==> (x in s.ackedAdm)
{
}

lemma F1_failed_commit_certifies_nothing(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  ensures var t := ResolveFail(s, cand);
    t.ackedAdm == s.ackedAdm && t.committed == s.committed
{
}

lemma F1_identity_and_optionality_conserved(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm && ValidAdmissionFact(cand)
  ensures var t := ResolveOk(s, cand);
    exists f :: f in t.committed.rAdmissions &&
      f.jobId == cand.jobId && f.ownerSessionId == cand.ownerSessionId &&
      f.ownerTaskId == cand.ownerTaskId && f.admissionIdentity == cand.admissionIdentity &&
      f.admittedAtMs == cand.admittedAtMs && f.reexecutionAllowed == cand.reexecutionAllowed
{
  assert cand in CommitSnap(s, cand).rAdmissions;
}

// ---------------------------------------------------------------------------
// F2 - SERIALIZED PUBLICATION / HANDOFF.
// ---------------------------------------------------------------------------
lemma F2_successor_snapshot_observes_predecessor_ack(
  s: CState, a: AdmissionFact, b: AdmissionFact)
  requires s.busy && a in s.pendingAdm
  ensures forall x :: x in ResolveOk(s, a).ackedAdm ==>
    x in CommitSnap(Release(ResolveOk(s, a)), b).rAdmissions
  ensures b in CommitSnap(Release(ResolveOk(s, a)), b).rAdmissions
{
  var after := ResolveOk(s, a);
  var released := Release(after);
  assert CommitSnap(released, b).rAdmissions == released.ackedAdm + {b};
  assert released.ackedAdm == after.ackedAdm;
  assert after.ackedAdm == s.ackedAdm + {a};
}

lemma F2_acquisition_is_exclusive(s: CState)
  requires !s.busy && |s.queue| > 0
  ensures Acquire(s).busy
  ensures |Acquire(s).queue| == |s.queue| - 1
{
}

lemma F2_release_hands_off(s: CState)
  requires s.busy
  ensures !Release(s).busy
  ensures Release(s).ackedAdm == s.ackedAdm
  ensures Release(s).committed == s.committed
{
}

// The corrected overlap, as the reachable trace of the two outstanding
// requests: both are accepted and queued FIFO, then each acquires the
// exclusive section in turn. A's acknowledgement is published inside A's
// exclusive section, so B's snapshot observes it.
function CorrectedOverlapTrace(): CState {
  var s0 := EmptyState();
  var s1 := Enqueue(s0, FactA());
  var s2 := Enqueue(s1, FactB());
  var s3 := Acquire(s2);
  var s4 := ResolveOk(s3, FactA());
  var s5 := Release(s4);
  var s6 := Acquire(s5);
  var s7 := ResolveOk(s6, FactB());
  s7
}

lemma F2_corrected_overlap_conserves_both()
  ensures FactA() in CorrectedOverlapTrace().ackedAdm
  ensures FactA() in CorrectedOverlapTrace().committed.rAdmissions
  ensures FactB() in CorrectedOverlapTrace().ackedAdm
  ensures FactB() in CorrectedOverlapTrace().committed.rAdmissions
{
  var s0 := EmptyState();
  var s1 := Enqueue(s0, FactA());
  assert s1.pendingAdm == {FactA()} && s1.queue == [FactA()] && !s1.busy;
  var s2 := Enqueue(s1, FactB());
  assert s2.pendingAdm == {FactA(), FactB()} && s2.queue == [FactA(), FactB()];
  var s3 := Acquire(s2);
  assert s3.busy && s3.queue == [FactB()];
  var s4 := ResolveOk(s3, FactA());
  assert s4.ackedAdm == {FactA()} && s4.committed.rAdmissions == {FactA()};
  assert s4.pendingAdm == {FactB()};
  var s5 := Release(s4);
  assert !s5.busy && s5.queue == [FactB()] && s5.ackedAdm == {FactA()};
  var s6 := Acquire(s5);
  assert s6.busy && s6.queue == [] && s6.ackedAdm == {FactA()};
  var s7 := ResolveOk(s6, FactB());
  assert s7.ackedAdm == {FactA(), FactB()};
  assert s7.committed.rAdmissions == {FactA(), FactB()};
}

// ---------------------------------------------------------------------------
// F3 - CONSERVATION.
// ---------------------------------------------------------------------------
lemma F3_success_conserves_acked(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  ensures forall x :: x in s.ackedAdm ==> x in ResolveOk(s, cand).committed.rAdmissions
  ensures ResolveOk(s, cand).ackedAdm <= ResolveOk(s, cand).committed.rAdmissions
  ensures ResolveOk(s, cand).terminals == ResolveOk(s, cand).committed.rTerminals
{
  assert CommitSnap(s, cand).rAdmissions == s.ackedAdm + {cand};
}

lemma F3_success_conserves_terminals(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  ensures ResolveOk(s, cand).committed.rTerminals == s.terminals
{
}

lemma F3_failed_commit_conserves(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  requires s.ackedAdm <= s.committed.rAdmissions
  ensures ResolveFail(s, cand).committed == s.committed
  ensures ResolveFail(s, cand).ackedAdm == s.ackedAdm
  ensures forall x :: x in s.ackedAdm ==> x in ResolveFail(s, cand).committed.rAdmissions
{
}

lemma F3_terminal_settlement_conserves_admissions(s: CState, cand: TerminalFact)
  requires !s.busy
  requires exists t :: t in s.terminals && t.jobId == cand.jobId && !t.receiptSettled
  requires cand.receiptSettled && cand.reexecutionAllowed == false
  ensures SettleTerminalOk(s, cand).ackedAdm == s.ackedAdm
  ensures SettleTerminalOk(s, cand).ackedAdm <= SettleTerminalOk(s, cand).committed.rAdmissions
  ensures SettleTerminalOk(s, cand).terminals == SettleTerminalOk(s, cand).committed.rTerminals
{
}

// A terminal update touches ONLY the addressed terminal: an unrelated
// retained terminal fact survives with its identity.
lemma F3_terminal_settlement_preserves_unrelated(s: CState, cand: TerminalFact, other: TerminalFact)
  requires !s.busy
  requires exists t :: t in s.terminals && t.jobId == cand.jobId && !t.receiptSettled
  requires cand.receiptSettled && cand.reexecutionAllowed == false
  requires other in s.terminals && other.jobId != cand.jobId
  ensures other in SettleTerminalOk(s, cand).committed.rTerminals
{
  var ts := ReplaceTerminal(s.terminals, cand);
  assert other in ts;
}

// A lawful retention removal removes EXACTLY the named fact and re-publishes
// the trimmed representation; every other acknowledged fact is conserved.
lemma F3_eviction_is_explicit_and_conserves_the_rest(
  s: CState, f: AdmissionFact, g: AdmissionFact)
  requires f in s.ackedAdm && g in s.ackedAdm && g != f
  ensures !(f in Evict(s, f).ackedAdm) && !(f in Evict(s, f).committed.rAdmissions)
  ensures g in Evict(s, f).ackedAdm && g in Evict(s, f).committed.rAdmissions
  ensures Evict(s, f).terminals == s.terminals
  ensures Evict(s, f).ackedAdm <= Evict(s, f).committed.rAdmissions
{
}

// A pending (unacknowledged) fact is NEVER projected by another candidate's
// snapshot.
lemma F3_pending_not_projected_by_snapshot(s: CState, cand: AdmissionFact, other: AdmissionFact)
  requires forall x :: x in s.pendingAdm ==> !(x in s.ackedAdm)
  requires other in s.pendingAdm && other != cand
  ensures !(other in CommitSnap(s, cand).rAdmissions)
{
}

// ---------------------------------------------------------------------------
// F4 - FAILURE AND NON-PROMOTION.
// A rejected/unavailable write cannot certify its candidate; the prior
// committed facts are conserved within the observed sink contract, and the
// uncertainty of an unverifiable outcome is explicit: the model publishes
// NOTHING for it (specifically: no claim that the attempted bytes landed).
// ---------------------------------------------------------------------------
lemma F4_failed_commit_leaves_candidate_pending(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  requires !(cand in s.ackedAdm)
  requires !(cand in s.committed.rAdmissions)
  ensures cand in ResolveFail(s, cand).pendingAdm
  ensures !(cand in ResolveFail(s, cand).ackedAdm)
  ensures !(cand in ResolveFail(s, cand).committed.rAdmissions)
{
}

lemma F4_failed_commit_is_not_a_rollback_claim(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  ensures ResolveFail(s, cand).committed == s.committed
  ensures ResolveFail(s, cand).terminals == s.terminals
{
}

lemma F4_no_acknowledgement_from_a_pending_or_unrelated_operation(s: CState, x: AdmissionFact)
  requires !s.busy && |s.queue| > 0
  ensures (x in Acquire(s).ackedAdm) <==> (x in s.ackedAdm)
  ensures Acquire(s).committed == s.committed
{
}

// The legacy ordering IS a genuine violation (the causal necessity witness at
// the model level): commit + release without publishing, then a successor
// snapshot, then the late publication -> the acknowledged fact is absent from
// the authoritative committed representation.
function LegacyOverlapTrace(): CState {
  var s0 := EmptyState();
  var s1 := Enqueue(s0, FactA());
  var s2 := Enqueue(s1, FactB());
  var s3 := Acquire(s2);
  var s4 := LegacyResolveOk(s3, FactA());
  var s5 := Acquire(s4);
  var s6 := LegacyResolveOk(s5, FactB());
  var s7 := LegacyPublish(s6, FactA());
  var s8 := LegacyPublish(s7, FactB());
  s8
}

lemma F4_legacy_ordering_violates_conservation()
  ensures FactA() in LegacyOverlapTrace().ackedAdm
  ensures !(FactA() in LegacyOverlapTrace().committed.rAdmissions)
  ensures FactB() in LegacyOverlapTrace().ackedAdm
  ensures FactB() in LegacyOverlapTrace().committed.rAdmissions
  ensures !Conserved(LegacyOverlapTrace())
{
  assert LegacyOverlapTrace().ackedAdm == {FactA(), FactB()};
  assert LegacyOverlapTrace().committed.rAdmissions == {FactB()};
}

// ---------------------------------------------------------------------------
// F5 - LIFECYCLE AND AUTHORITY NON-INTERFERENCE.
// ---------------------------------------------------------------------------
lemma F5_no_reexecution_authority_ever_published(s: CState, cand: AdmissionFact)
  requires WellFormed(s)
  requires ValidAdmissionFact(cand)
  ensures forall f :: f in ResolveOk(s, cand).committed.rAdmissions ==> f.reexecutionAllowed == false
{
  assert CommitSnap(s, cand).rAdmissions == s.ackedAdm + {cand};
}

lemma F5_restore_is_idempotent(rep: Representation)
  ensures Restore(Restore(rep).committed) == Restore(rep)
{
}

lemma F5_restore_conserves(rep: Representation)
  ensures Conserved(Restore(rep))
  ensures Restore(rep).pendingAdm == {}
  ensures Restore(rep).queue == []
  ensures !Restore(rep).busy
{
}

// Reconstruction creates NO admission, NO queue entry and NO execution: the
// restored store is quiescent and every restored admission is acknowledgment-
// only (it was read from a committed artifact).
lemma F5_restore_creates_no_authority(rep: Representation, f: AdmissionFact)
  requires f in Restore(rep).ackedAdm
  requires forall g :: g in rep.rAdmissions ==> g.reexecutionAllowed == false
  ensures f in rep.rAdmissions
  ensures f.reexecutionAllowed == false
{
}

// The terminal path is separate: a successful admission commit never changes a
// retained terminal fact, and a terminal settlement never changes an
// acknowledged admission.
lemma F5_admission_commit_does_not_touch_terminal_decisions(s: CState, cand: AdmissionFact)
  requires s.busy && cand in s.pendingAdm
  ensures ResolveOk(s, cand).terminals == s.terminals
{
}

lemma F5_terminal_settlement_does_not_touch_admissions(
  s: CState, cand: TerminalFact, f: AdmissionFact)
  requires !s.busy
  requires exists t :: t in s.terminals && t.jobId == cand.jobId && !t.receiptSettled
  requires cand.receiptSettled && cand.reexecutionAllowed == false
  ensures (f in SettleTerminalOk(s, cand).ackedAdm) <==> (f in s.ackedAdm)
{
}

// ---------------------------------------------------------------------------
// F6 - REACHABLE NONVACUITY AND COMPOSITION.
// ---------------------------------------------------------------------------
lemma F6_wellformed_empty()
  ensures WellFormed(EmptyState())
  ensures Conserved(EmptyState())
{
}

lemma F6_reachable_pending_request()
  ensures WellFormed(Enqueue(EmptyState(), FactA()))
  ensures |Enqueue(EmptyState(), FactA()).pendingAdm| == 1
  ensures Enqueue(EmptyState(), FactA()).ackedAdm == {}
  ensures !(FactA() in Enqueue(EmptyState(), FactA()).committed.rAdmissions)
{
}

lemma F6_reachable_queued_successor()
  ensures Acquire(Enqueue(Enqueue(EmptyState(), FactA()), FactB())).busy
  ensures Acquire(Enqueue(Enqueue(EmptyState(), FactA()), FactB())).queue == [FactB()]
{
}

lemma F6_reachable_successful_commit()
  ensures FactA() in ResolveOk(Acquire(Enqueue(EmptyState(), FactA())), FactA()).ackedAdm
  ensures FactA() in ResolveOk(Acquire(Enqueue(EmptyState(), FactA())), FactA()).committed.rAdmissions
  ensures Conserved(ResolveOk(Acquire(Enqueue(EmptyState(), FactA())), FactA()))
{
}

lemma F6_reachable_failed_commit()
  ensures WellFormed(ResolveFail(Acquire(Enqueue(EmptyState(), FactA())), FactA()))
  ensures FactA() in ResolveFail(Acquire(Enqueue(EmptyState(), FactA())), FactA()).pendingAdm
  ensures ResolveFail(Acquire(Enqueue(EmptyState(), FactA())), FactA()).ackedAdm == {}
  ensures ResolveFail(Acquire(Enqueue(EmptyState(), FactA())), FactA()).committed.rAdmissions == {}
{
}

lemma F6_reachable_retained_removal()
  ensures !(FactA() in Evict(CorrectedOverlapTrace(), FactA()).ackedAdm)
  ensures FactB() in Evict(CorrectedOverlapTrace(), FactA()).ackedAdm
  ensures FactB() in Evict(CorrectedOverlapTrace(), FactA()).committed.rAdmissions
  ensures WellFormed(Evict(CorrectedOverlapTrace(), FactA()))
{
  assert CorrectedOverlapTrace().ackedAdm == {FactA(), FactB()};
}

lemma F6_reachable_terminal_and_recovery()
  ensures FactA() in SettleTerminalOk(
    CState({}, {FactA()}, {TerminalOpen()}, Representation({FactA()}, {TerminalOpen()}), false, []),
    TerminalSettled()).committed.rAdmissions
  ensures TerminalSettled() in SettleTerminalOk(
    CState({}, {FactA()}, {TerminalOpen()}, Representation({FactA()}, {TerminalOpen()}), false, []),
    TerminalSettled()).committed.rTerminals
{
}

lemma F6_reachable_recovery()
  ensures Conserved(Restore(CorrectedOverlapTrace().committed))
  ensures FactA() in Restore(CorrectedOverlapTrace().committed).ackedAdm
  ensures FactB() in Restore(CorrectedOverlapTrace().committed).ackedAdm
{
}

// THE INVARIANT IS PRESERVED BY EVERY TRANSITION OF THE CORRECTED CONTRACT,
// from any well-formed state (NOT assumed anywhere: WellFormed is structural).
lemma F6_invariant_preserved_by_enqueue(s: CState, f: AdmissionFact)
  requires WellFormed(s) && Conserved(s)
  requires !(f in s.pendingAdm) && !(f in s.ackedAdm) && ValidAdmissionFact(f)
  ensures WellFormed(Enqueue(s, f))
  ensures Conserved(Enqueue(s, f))
{
}

lemma F6_invariant_preserved_by_acquire(s: CState)
  requires WellFormed(s) && Conserved(s)
  ensures WellFormed(Acquire(s))
  ensures Conserved(Acquire(s))
{
}

lemma F6_invariant_preserved_by_resolve_ok(s: CState, cand: AdmissionFact)
  requires WellFormed(s)
  requires s.busy && cand in s.pendingAdm && ValidAdmissionFact(cand)
  requires !(cand in s.queue)
  ensures WellFormed(ResolveOk(s, cand))
  ensures Conserved(ResolveOk(s, cand))
{
  assert CommitSnap(s, cand).rAdmissions == s.ackedAdm + {cand};
}

lemma F6_invariant_preserved_by_resolve_fail(s: CState, cand: AdmissionFact)
  requires WellFormed(s) && Conserved(s)
  requires s.busy && cand in s.pendingAdm
  requires !(cand in s.queue)
  ensures WellFormed(ResolveFail(s, cand))
  ensures Conserved(ResolveFail(s, cand))
{
}

lemma F6_invariant_preserved_by_release(s: CState)
  requires WellFormed(s) && Conserved(s)
  ensures WellFormed(Release(s))
  ensures Conserved(Release(s))
{
}

lemma F6_invariant_preserved_by_evict(s: CState, f: AdmissionFact)
  requires WellFormed(s)
  requires f in s.ackedAdm
  ensures WellFormed(Evict(s, f))
  ensures Conserved(Evict(s, f))
{
}

lemma F6_invariant_preserved_by_settle_terminal(s: CState, cand: TerminalFact)
  requires WellFormed(s)
  requires !s.busy && cand.receiptSettled && cand.reexecutionAllowed == false
  requires exists t :: t in s.terminals && t.jobId == cand.jobId && !t.receiptSettled
  ensures WellFormed(SettleTerminalOk(s, cand))
  ensures Conserved(SettleTerminalOk(s, cand))
{
  var ts := ReplaceTerminal(s.terminals, cand);
  assert ts == SettleTerminalOk(s, cand).terminals;
}

lemma F6_corrected_trace_is_conserved_and_wellformed()
  ensures WellFormed(CorrectedOverlapTrace())
  ensures Conserved(CorrectedOverlapTrace())
  ensures CorrectedOverlapTrace().busy
  ensures CorrectedOverlapTrace().pendingAdm == {}
  ensures CorrectedOverlapTrace().terminals == {}
{
  assert CorrectedOverlapTrace().ackedAdm == {FactA(), FactB()};
  assert CorrectedOverlapTrace().committed == Representation({FactA(), FactB()}, {});
}

// A discriminating INVALID case: a state that violates conservation (the legacy
// outcome) is NOT silently accepted as conserved, and the corrected commit path
// re-establishes the invariant.
lemma F6_legacy_state_violates_and_is_repaired_by_a_corrected_commit()
  ensures !Conserved(LegacyOverlapTrace())
  ensures Conserved(ResolveOk(
    CState({FactC()}, {FactA(), FactB()}, {}, Representation({FactB()}, {}), true, []), FactC()))
{
  assert LegacyOverlapTrace().ackedAdm == {FactA(), FactB()};
  assert LegacyOverlapTrace().committed.rAdmissions == {FactB()};
}
