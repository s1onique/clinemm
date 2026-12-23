// ACT-CLINEMM-DHP-03-04-C2-DECODER-AND-PERSISTENCE-CONSERVATION-CLOSURE-01
//
// NARROWLY ADDITIVE SUCCESSOR of
//   dhp0304c1.admission-settlement.model.dfy  (C1, bytes preserved)
//   dhp0304.admission-settlement.model.dfy    (parent, bytes preserved)
//
// This model discharges the C2 proof obligations F1-F5 over the TWO seams the
// C2 ACT identifies:
//   * the FIRST authoritative persisted-entry CLASSIFICATION boundary
//     (`createDurableJobLifecycleStore.restore()` disposition projection), and
//   * the incumbent SERIALIZED-COMMIT writer boundary
//     (`runExclusiveCommit` + `commitDurablyAsync`), qualified ONLY for its
//     serialized scope — SERIALIZED_COMMIT_CONSERVATION.
//
// F1 — TOTAL, DISJOINT CLASSIFICATION of the supported raw persisted-entry
//      representation: valid admission | valid incumbent disposition | rejected.
// F2 — PROJECTION CONSERVATION: both projections from the same raw input
//      respect the classification; a rejected entry creates no fact; valid
//      independently retained facts survive unrelated malformed input; decode
//      creates no authority.
// F3 — ACKNOWLEDGEMENT LINEAGE: a retained fact is certified only by
//      acknowledgement of an applicable committed representation for its exact
//      identity; failed/pending/unrelated acknowledgements certify nothing.
// F4 — SUPPORTED PERSISTENCE COMPOSITION: the writer serializes commits
//      (at most one commit in flight). Conservation of acknowledged unrelated
//      facts is proven ONLY for the serialized (awaited) scope. The model
//      HONESTLY exposes the reproduced overlapping gap: an acknowledgement
//      whose flag is recorded AFTER the next queued snapshot was built is not
//      present in that snapshot (SERIALIZED_COMMIT_CONSERVATION scope).
// F5 — NONVACUITY AND COMPOSITION: reachable valid admission, valid terminal,
//      mixed valid facts, rejected entry, pending, acknowledged, failed and
//      reconstruction states; restore idempotence; no authority effects.

// ---------------------------------------------------------------------------
// Raw persisted-entry representation (the supported wire shape).
// ---------------------------------------------------------------------------
datatype OptStr = Absent | Present(value: string)
datatype OptBool = BoolAbsent | BoolPresent(value: bool)

datatype RawEntry = RawEntry(
  recordKind: string,        // "" = legacy disposition; "admission" = admission claim
  jobId: string,
  ownerSessionId: string,
  ownerTaskId: OptStr,
  admissionIdentity: OptStr,
  admittedAtMs: OptStr,      // Absent | Present(decimal rendering)
  reexecutionAllowed: OptBool
)

// ---------------------------------------------------------------------------
// The ACTUAL discriminator (`isAdmissionRecordClaim`) and the ACTUAL schema
// guard (`isDurableJobAdmissionRecord`) expressed over the raw shape.
// ---------------------------------------------------------------------------
predicate AdmissionClaim(r: RawEntry) {
  r.recordKind == "admission"
}

predicate ValidAdmission(r: RawEntry) {
  AdmissionClaim(r)
    && |r.jobId| > 0
    && |r.ownerSessionId| > 0
    && r.admittedAtMs.Present?
    && r.reexecutionAllowed == BoolPresent(false)
}

// ---------------------------------------------------------------------------
// F1 — TOTAL, EXCLUSIVE classification.
// ---------------------------------------------------------------------------
datatype Classification = CAdmission | CRejected | CDisposition

function Classify(r: RawEntry): Classification {
  if AdmissionClaim(r) then
    if ValidAdmission(r) then CAdmission else CRejected
  else CDisposition
}

// Disjointness / correspondence to the discriminator + schema rules.
lemma F1_classification_total(r: RawEntry)
  ensures Classify(r) == CAdmission || Classify(r) == CRejected || Classify(r) == CDisposition
{
}

lemma F1_classification_disjoint(r: RawEntry)
  ensures Classify(r) == CAdmission ==> ValidAdmission(r) && !(Classify(r) == CRejected) && !(Classify(r) == CDisposition)
  ensures Classify(r) == CRejected ==> AdmissionClaim(r) && !ValidAdmission(r) && !(Classify(r) == CAdmission)
  ensures Classify(r) == CDisposition ==> !AdmissionClaim(r) && !(Classify(r) == CAdmission) && !(Classify(r) == CRejected)
{
}

lemma F1_valid_admission_only_admission_evidence(r: RawEntry)
  ensures Classify(r) == CAdmission ==> AdmissionClaim(r) && ValidAdmission(r)
{
}

lemma F1_rejected_contributes_neither(r: RawEntry)
  ensures Classify(r) == CRejected ==> !ValidAdmission(r) && !(Classify(r) == CAdmission) && !(Classify(r) == CDisposition)
{
}

// ---------------------------------------------------------------------------
// F2 — PROJECTION CONSERVATION.
//
// The TWO projections from ONE raw input respect the classification:
//   * admission projection  <=> Classify == CAdmission
//   * disposition projection <=> Classify == CDisposition
// A rejected (malformed admission claim) entry is in NEITHER projection, so it
// cannot establish either fact.
// ---------------------------------------------------------------------------
function FilterAdmission(rs: seq<RawEntry>): seq<RawEntry> {
  if |rs| == 0 then []
  else if Classify(rs[0]) == CAdmission then [rs[0]] + FilterAdmission(rs[1..])
  else FilterAdmission(rs[1..])
}

function FilterDisposition(rs: seq<RawEntry>): seq<RawEntry> {
  if |rs| == 0 then []
  else if Classify(rs[0]) == CDisposition then [rs[0]] + FilterDisposition(rs[1..])
  else FilterDisposition(rs[1..])
}

lemma FilterAdmission_only_admissions(rs: seq<RawEntry>, r: RawEntry)
  ensures r in FilterAdmission(rs) ==> (r in rs && Classify(r) == CAdmission)
{
  if |rs| == 0 {
  } else if Classify(rs[0]) == CAdmission {
    if r == rs[0] {
    } else {
      FilterAdmission_only_admissions(rs[1..], r);
    }
  } else {
    FilterAdmission_only_admissions(rs[1..], r);
  }
}

lemma FilterDisposition_only_dispositions(rs: seq<RawEntry>, r: RawEntry)
  ensures r in FilterDisposition(rs) ==> (r in rs && Classify(r) == CDisposition)
{
  if |rs| == 0 {
  } else if Classify(rs[0]) == CDisposition {
    if r == rs[0] {
    } else {
      FilterDisposition_only_dispositions(rs[1..], r);
    }
  } else {
    FilterDisposition_only_dispositions(rs[1..], r);
  }
}

lemma F2_projections_disjoint(rs: seq<RawEntry>, r: RawEntry)
  ensures !(r in FilterAdmission(rs) && r in FilterDisposition(rs))
{
  FilterAdmission_only_admissions(rs, r);
  FilterDisposition_only_dispositions(rs, r);
}

lemma F2_rejected_contributes_to_neither(rs: seq<RawEntry>, r: RawEntry)
  requires Classify(r) == CRejected
  ensures !(r in FilterAdmission(rs)) && !(r in FilterDisposition(rs))
{
  FilterAdmission_only_admissions(rs, r);
  FilterDisposition_only_dispositions(rs, r);
}

lemma F2_valid_admission_survives(rs: seq<RawEntry>, r: RawEntry)
  requires r in rs && Classify(r) == CAdmission
  ensures r in FilterAdmission(rs)
{
  if |rs| == 0 {
  } else if rs[0] == r {
  } else {
    assert r in rs[1..];
    F2_valid_admission_survives(rs[1..], r);
  }
}

lemma F2_valid_disposition_survives(rs: seq<RawEntry>, r: RawEntry)
  requires r in rs && Classify(r) == CDisposition
  ensures r in FilterDisposition(rs)
{
  if |rs| == 0 {
  } else if rs[0] == r {
  } else {
    assert r in rs[1..];
    F2_valid_disposition_survives(rs[1..], r);
  }
}

lemma F2_admissions_never_grant_reexecution(rs: seq<RawEntry>, r: RawEntry)
  requires r in FilterAdmission(rs)
  ensures ValidAdmission(r) && r.reexecutionAllowed == BoolPresent(false)
{
  FilterAdmission_only_admissions(rs, r);
}

// A valid admission and a valid incumbent disposition for DIFFERENT entries
// in a MIXED artifact each survive in their OWN projection untouched.
lemma F2_mixed_artifact_conserves_both(rs: seq<RawEntry>, a: RawEntry, d: RawEntry)
  requires a in rs && Classify(a) == CAdmission
  requires d in rs && Classify(d) == CDisposition
  ensures a in FilterAdmission(rs) && !(a in FilterDisposition(rs))
  ensures d in FilterDisposition(rs) && !(d in FilterAdmission(rs))
{
  F2_valid_admission_survives(rs, a);
  F2_valid_disposition_survives(rs, d);
  F2_projections_disjoint(rs, a);
  F2_projections_disjoint(rs, d);
}

// ---------------------------------------------------------------------------
// F3 — ACKNOWLEDGEMENT LINEAGE.
//
// A fact is CERTIFIED (durable) only by an acknowledgement of an applicable
// incumbent committed representation for that EXACT identity. The candidate /
// committed distinction is EXPLICIT: an acknowledgement that did NOT resolve
// true (pending or failed) certifies nothing, and an acknowledgement for a
// DIFFERENT identity never certifies this one.
// ---------------------------------------------------------------------------
datatype AckEvent = AckEvent(aeId: string, aeResolvedTrue: bool)

function CertifiedBy(events: seq<AckEvent>): set<string> {
  if |events| == 0 then {}
  else
    var rest := CertifiedBy(events[1..]);
    if events[0].aeResolvedTrue then rest + {events[0].aeId} else rest
}

lemma CertifiedBy_member(events: seq<AckEvent>, x: string)
  ensures x in CertifiedBy(events)
    <==> (exists i :: 0 <= i < |events| && events[i].aeId == x && events[i].aeResolvedTrue)
{
  if |events| == 0 {
  } else {
    CertifiedBy_member(events[1..], x);
  }
}

lemma F3_certified_requires_exact_identity_ack(events: seq<AckEvent>, x: string)
  requires x in CertifiedBy(events)
  ensures exists i :: 0 <= i < |events| && events[i].aeId == x && events[i].aeResolvedTrue
{
  CertifiedBy_member(events, x);
}

lemma F3_failed_ack_certifies_nothing(events: seq<AckEvent>, x: string)
  requires forall i :: 0 <= i < |events| && events[i].aeId == x ==> !events[i].aeResolvedTrue
  ensures !(x in CertifiedBy(events))
{
  CertifiedBy_member(events, x);
}

lemma F3_unrelated_ack_does_not_certify(events: seq<AckEvent>, ev: AckEvent, x: string)
  requires x != ev.aeId
  ensures (x in CertifiedBy([ev] + events)) <==> (x in CertifiedBy(events))
{
  CertifiedBy_member([ev] + events, x);
  CertifiedBy_member(events, x);
}

lemma F3_pending_ack_certifies_nothing(events: seq<AckEvent>, x: string)
  requires forall i :: 0 <= i < |events| && events[i].aeId == x ==> !events[i].aeResolvedTrue
  ensures !(x in CertifiedBy(events))
{
  CertifiedBy_member(events, x);
}

// ---------------------------------------------------------------------------
// F4 — SUPPORTED PERSISTENCE COMPOSITION.
//
// The REAL writer boundary named here is the incumbent
// `DurableJobLifecycleStore.runExclusiveCommit` (writeInFlight + FIFO
// writeWaiters) with `commitDurablyAsync` acknowledging ONLY when the sink
// promise resolves true. That boundary SERIALIZES COMMITS (at most one commit
// in flight). The model qualifies conservation ONLY for that serialized scope
// — SERIALIZED_COMMIT_CONSERVATION — and HONESTLY exposes the reproduced
// overlapping gap rather than assuming it away.
// ---------------------------------------------------------------------------
datatype PState = PState(
  acknowledged: set<string>, // facts whose durability flag has been recorded
  committed: set<string>,    // facts present in the last committed snapshot
  pending: set<string>       // facts accepted but not yet committed
)

function Snap(ackedAtSnapshotTime: set<string>, candidate: string): set<string> {
  ackedAtSnapshotTime + {candidate}
}

// The ack flag is recorded in a SEPARATE step from the snapshot it certifies —
// the real ordering (the flag is set AFTER commitDurablyAsync resolves, in the
// caller's continuation).
function RecordAck(s: PState, fact: string): PState {
  PState(s.acknowledged + {fact}, s.committed, s.pending - {fact})
}

function CommitWithSnapshot(s: PState, candidate: string, ackedAtSnapshotTime: set<string>, ok: bool): PState {
  if ok then
    PState(s.acknowledged, Snap(ackedAtSnapshotTime, candidate), s.pending - {candidate})
  else
    PState(s.acknowledged, s.committed, s.pending - {candidate})
}

// SERIALIZED commit (the supported scope): the previous acknowledgement flag is
// already recorded when this candidate's snapshot is built, so the snapshot
// observes it. On success the candidate's own flag is recorded immediately.
function SerializedCommit(s: PState, candidate: string, ok: bool): PState {
  if ok then
    RecordAck(CommitWithSnapshot(s, candidate, s.acknowledged, true), candidate)
  else
    CommitWithSnapshot(s, candidate, s.acknowledged, false)
}

lemma F4_serialized_conserves_acknowledged(s: PState, candidate: string)
  ensures forall x :: x in s.acknowledged ==> x in SerializedCommit(s, candidate, true).committed
{
}

lemma F4_serialized_certifies_candidate_into_committed(s: PState, candidate: string)
  ensures candidate in SerializedCommit(s, candidate, true).acknowledged
  ensures candidate in SerializedCommit(s, candidate, true).committed
{
}

lemma F4_failed_commit_conserves_committed(s: PState, candidate: string)
  ensures SerializedCommit(s, candidate, false).committed == s.committed
{
}

lemma F4_failed_commit_certifies_nothing(s: PState, candidate: string)
  requires !(candidate in s.acknowledged)
  ensures !(candidate in SerializedCommit(s, candidate, false).acknowledged)
{
}

lemma F4_failed_commit_conserves_acknowledged(s: PState, candidate: string)
  ensures SerializedCommit(s, candidate, false).acknowledged == s.acknowledged
{
}

// THE REPRODUCED OVERLAPPING GAP (R2-A/B/C/D). When a queued commit B builds
// its snapshot from a state where A's acknowledgement flag is NOT yet recorded
// (A was committed, but its flag is set in a later continuation), A is absent
// from B's committed snapshot even though A is acknowledged afterwards.
function OverlapStep(s: PState, a: string, b: string): PState {
  var s1 := CommitWithSnapshot(s, a, s.acknowledged, true); // A committed, flag not yet recorded
  var s2 := CommitWithSnapshot(s1, b, s1.acknowledged, true); // B snapshot misses A
  RecordAck(RecordAck(s2, a), b) // both flags recorded afterwards
}

lemma F4_overlap_gap_witness()
  ensures var s := OverlapStep(PState({}, {}, {"a", "b"}), "a", "b");
    "a" in s.acknowledged && !("a" in s.committed) && "b" in s.committed
{
}

// The serialized scope is the ONLY conservation claim. This states it as a
// machine-checkable invariant.
lemma F4_serialized_invariant(s: PState, candidate: string)
  ensures s.acknowledged <= SerializedCommit(s, candidate, true).committed
{
}

// ---------------------------------------------------------------------------
// F5 — NONVACUITY AND COMPOSITION.
// ---------------------------------------------------------------------------
function RawAdmission(): RawEntry {
  RawEntry("admission", "j1", "s1", Absent, Absent, Present("1000"), BoolPresent(false))
}

function RawDisposition(): RawEntry {
  RawEntry("", "j2", "s1", Absent, Absent, Absent, BoolAbsent)
}

function RawMalformedAdmission(): RawEntry {
  RawEntry("admission", "j3", "s1", Absent, Absent, Absent, BoolPresent(false))
}

lemma F5_reachable_admission() ensures Classify(RawAdmission()) == CAdmission {}
lemma F5_reachable_disposition() ensures Classify(RawDisposition()) == CDisposition {}
lemma F5_reachable_rejected() ensures Classify(RawMalformedAdmission()) == CRejected {}

lemma FilterAdmission_idempotent(rs: seq<RawEntry>)
  ensures FilterAdmission(FilterAdmission(rs)) == FilterAdmission(rs)
{
  if |rs| == 0 {
  } else {
    if Classify(rs[0]) == CAdmission {
      FilterAdmission_idempotent(rs[1..]);
    } else {
      FilterAdmission_idempotent(rs[1..]);
    }
  }
}

lemma F5_restore_idempotent(rs: seq<RawEntry>)
  ensures FilterAdmission(FilterAdmission(rs)) == FilterAdmission(rs)
{
  FilterAdmission_idempotent(rs);
}

// Mixed valid facts + rejected entry: both projections non-empty, the rejected
// entry in neither; decode creates no authority.
lemma F5_mixed_nonvacuous()
  ensures |FilterAdmission([RawAdmission(), RawMalformedAdmission()])| == 1
  ensures |FilterDisposition([RawDisposition(), RawMalformedAdmission()])| == 1
  ensures !(RawMalformedAdmission() in FilterAdmission([RawAdmission(), RawMalformedAdmission(), RawDisposition()]))
  ensures !(RawMalformedAdmission() in FilterDisposition([RawAdmission(), RawMalformedAdmission(), RawDisposition()]))
{
  F5_reachable_admission();
  F5_reachable_disposition();
  F5_reachable_rejected();
  F2_rejected_contributes_to_neither(
    [RawAdmission(), RawMalformedAdmission(), RawDisposition()], RawMalformedAdmission());
}

lemma F5_decode_creates_no_authority(rs: seq<RawEntry>, x: RawEntry)
  requires x in FilterAdmission(rs)
  ensures x.reexecutionAllowed == BoolPresent(false)
{
  F2_admissions_never_grant_reexecution(rs, x);
}
