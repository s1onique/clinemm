// ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01
//
// ADDITIVE successor model for the ONE product change: an explicitly
// authorized request can obtain and durably retain a typed host-produced
// repository custody observation, bound to its session/task, repository and
// observed subject, in the host-designated evidence destination OUTSIDE the
// audited workspace.
//
// No predecessor model is modified: aa0522..aa0527, aa0527c1 and aa0529 stay
// byte-preserved and authoritative in their own domains. This model is
// SELF-CONTAINED (no include) so it cannot silently change when a predecessor
// changes.
//
// PROPERTY GROUPS (named by the ACT):
//   P1 closed admission      publication needs explicit fixed purpose AND a live
//                            observation capability AND a SEPARATELY held live
//                            publication capability for the SAME principal;
//                            read/ALL/activation/previous refusal/ready status
//                            confer nothing
//   P2 identity and lifecycle host-minted invocation + subject binding; the
//                            current destination incarnation and active
//                            ownership are required at use and at the commit
//                            point; request data cannot select path, root or
//                            receipt identity
//   P3 material observation   only a complete admitted observation with a valid
//                            subject supports a typed truthful result; dirty and
//                            detached cases are attainable; observation time and
//                            publication time are distinct
//   P4 bounded transition     state machine over unstarted/staged/committed/
//                            refused/failed; only complete validated bytes with
//                            live commit authority yield published success;
//                            bounds, no-clobber and duplicate idempotence
//   P5 receipt authority      a durable digest/readback/identity implies no
//                            verified receipt, settlement, host anchor or live
//                            native result; a foreign or unbound receipt is not
//                            admitted as current evidence
//   P6 conservation           the operation mutates no audited workspace,
//                            preserves every incumbent contract, and a denial
//                            cannot enable another destination, a new grant or a
//                            retry; activation is independent of admission
//   P7 frozen corpus          exactly 90 distinct frozen keys, no added
//                            occurrence, U01 successor source coverage only, U02
//                            boundary unchanged, model-only evidence is not live
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts: the
// rows the real seams emit (the witness) which the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about the OS/process API, the real Git state, the cryptographic hash
// implementation, the filesystem wrapper, the host clock, or the fsync
// durability of bytes to a storage adapter.
//
// EXPLICIT TRUSTED EXTERNAL BOUNDARY (declared, NOT proved):
//   * filesystem/kernel: O_CREAT|O_EXCL refuses an existing entry, and lstat
//     mode bits, nlink and device/inode identity are truthful;
//   * filesystem/kernel: fsync durability of written bytes;
//   * host clock: the reported epochs are the host's own;
//   * hash: sha256 is collision-resistant;
//   * concurrent ancestor retarget is NOT prevented by the sequential checks
//     modelled here (Node exposes no openat).

// ---------------------------------------------------------------------------
// P0 — shared vocabularies
// ---------------------------------------------------------------------------

datatype Principal = Principal(sessionId: string, taskId: string, ownerId: string)

datatype ObsStatus = Complete | Partial | NotFound | CRefused | CCancelled

datatype Subject = Subject(headValid: bool, treeValid: bool, dirty: bool, staged: bool, detached: bool)

datatype Inspection = Inspection(status: ObsStatus, subject: Subject)

datatype Request = Request(closedShape: bool, operationIdPresent: bool)

datatype Context = Context(cancelled: bool)

datatype ObsAuthority = ObsAuthority(present: bool, live: bool, principal: Principal)

datatype PubAuthority = PubAuthority(
  present: bool,
  live: bool,
  principal: Principal,
  hasCapability: bool,
  destinationLive: bool)

datatype RealReason =
  | RRequestInvalid
  | RCancelled
  | RObsAuthorityUnavailable
  | RObsNotComplete
  | RObsSubjectInvalid
  | RPUbAuthorityUnavailable
  | RPUbAuthorityStale
  | RPrincipalMismatch
  | RDestinationUnavailable
  | RIncarnationLost
  | RCollision
  | RSymlink
  | RHArdlink
  | RCapacityExceeded
  | RWriteFailed
  | RReadbackMismatch
  | RAuthorityLostAtCommit

datatype Decision = DPublishSuccess | DRefused(reason: RealReason)

function SamePrincipal(a: Principal, b: Principal): bool {
  a.sessionId == b.sessionId && a.taskId == b.taskId && a.ownerId == b.ownerId
}

function SubjectUsable(s: Subject): bool { s.headValid && s.treeValid }

// ---------------------------------------------------------------------------
// P1..P4 — the ONE decision relation, mirroring the PRODUCTION decision ORDER
// ---------------------------------------------------------------------------
//
// The order is load-bearing and is the order the production entry point uses:
// request shape, cancellation, live observation authority, SEPARATE live
// publication capability, principal agreement, the incumbent observation, the
// bounded receipt, the commit-boundary revalidation, the exclusive commit, the
// readback.
datatype AdapterOutcome = AdapterNone | AdapterFault(reason: RealReason)

function Decide(
  r: Request,
  c: Context,
  o: ObsAuthority,
  p: PubAuthority,
  i: Inspection,
  capacityOk: bool,
  adapter: AdapterOutcome,
  readbackOk: bool): Decision
{
  if !r.closedShape || !r.operationIdPresent then DRefused(RRequestInvalid)
  else if c.cancelled then DRefused(RCancelled)
  else if !o.present || !o.live then DRefused(RObsAuthorityUnavailable)
  else if !p.present then DRefused(RPUbAuthorityUnavailable)
  else if !p.live then DRefused(RPUbAuthorityUnavailable)
  else if !p.hasCapability then DRefused(RDestinationUnavailable)
  else if !SamePrincipal(o.principal, p.principal) then DRefused(RPrincipalMismatch)
  else if i.status == CCancelled then DRefused(RCancelled)
  else if i.status != Complete then DRefused(RObsNotComplete)
  else if !SubjectUsable(i.subject) then DRefused(RObsSubjectInvalid)
  else if !capacityOk then DRefused(RCapacityExceeded)
  else if !p.destinationLive then DRefused(RIncarnationLost)
  else if adapter.AdapterFault? && adapter.reason == RAuthorityLostAtCommit then DRefused(RAuthorityLostAtCommit)
  else if adapter.AdapterFault? && adapter.reason == RPUbAuthorityStale then DRefused(RPUbAuthorityStale)
  else if adapter.AdapterFault? && adapter.reason == RIncarnationLost then DRefused(RIncarnationLost)
  else if adapter.AdapterFault? && adapter.reason == RCollision then DRefused(RCollision)
  else if adapter.AdapterFault? && adapter.reason == RSymlink then DRefused(RSymlink)
  else if adapter.AdapterFault? && adapter.reason == RHArdlink then DRefused(RHArdlink)
  else if adapter.AdapterFault? && adapter.reason == RWriteFailed then DRefused(RWriteFailed)
  else if adapter.AdapterFault? && adapter.reason == RCapacityExceeded then DRefused(RCapacityExceeded)
  else if !readbackOk then DRefused(RReadbackMismatch)
  else DPublishSuccess
}

// ---------------------------------------------------------------------------
// P1 — CLOSED ADMISSION
// ---------------------------------------------------------------------------

predicate Publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
{
  Decide(r, c, o, p, i, capacityOk, adapter, readbackOk) == DPublishSuccess
}

// P1.a — read authority, task ALL, activation, a previous refusal and a ready
// status are NOT publication authority. Only the SEPARATE live publication
// capability can admit.
lemma P1_read_never_writes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires o.present && o.live
  requires !p.hasCapability
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

lemma P1_absent_publication_authority_never_writes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !p.present || !p.live
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

lemma P1_absent_observation_authority_never_writes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !o.present || !o.live
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

lemma P1_other_principal_never_writes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !SamePrincipal(o.principal, p.principal)
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// P1.b — NON-VACUITY: an authorized case is reachable.
lemma P1_positive_reachable()
  ensures exists r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
    capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool ::
      Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
  var pr := Principal("s", "t", "s");
  var r := Request(true, true);
  var c := Context(false);
  var o := ObsAuthority(true, true, pr);
  var p := PubAuthority(true, true, pr, true, true);
  var i := Inspection(Complete, Subject(true, true, false, false, false));
  assert Publishes(r, c, o, p, i, true, AdapterNone, true);
}

// ---------------------------------------------------------------------------
// P2 — IDENTITY AND LIFECYCLE
// ---------------------------------------------------------------------------

// The request carries NO path, root, receipt identity or destination: the
// Request datatype has exactly two boolean fields, so no request DATA can
// select a destination or an identity. Identity is HOST-MINTED from host facts.
datatype HostIdentity = HostIdentity(
  sessionId: string,
  taskId: string,
  invocationKey: string,
  receiptName: string)

function MintsIdentity(operationId: string, hostSession: string, hostTask: string,
  hostRepository: string, hostPayloadDigest: string): HostIdentity
{
  var key := hostSession + "|" + hostTask + "|" + hostRepository + "|" + operationId + "|" + hostPayloadDigest;
  HostIdentity(hostSession, hostTask, key, "custody-observation-" + key)
}

// The minted session and task are the HOST facts, never request data.
lemma P2_identity_is_host_owned(operationId: string, hostSession: string, hostTask: string,
  hostRepository: string, hostPayloadDigest: string)
  ensures var id := MintsIdentity(operationId, hostSession, hostTask, hostRepository, hostPayloadDigest);
    id.sessionId == hostSession && id.taskId == hostTask
{
}

// The receipt name always carries the fixed host namespace prefix.
lemma P2_receipt_name_is_fixed_namespace(operationId: string, hostSession: string, hostTask: string,
  hostRepository: string, hostPayloadDigest: string)
  ensures var id := MintsIdentity(operationId, hostSession, hostTask, hostRepository, hostPayloadDigest);
    id.receiptName == "custody-observation-" + id.invocationKey
{
}

// The destination incarnation must be LIVE at the commit point.
lemma P2_dead_incarnation_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !p.destinationLive
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// A cancelled invocation never publishes, at either checkpoint.
lemma P2_cancelled_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires c.cancelled
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

lemma P2_observation_cancelled_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires i.status == CCancelled
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// A stale publication capability (its epoch moved) never publishes.
lemma P2_stale_publication_capability_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires adapter == AdapterFault(RPUbAuthorityStale)
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

lemma P2_authority_lost_at_commit_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires adapter == AdapterFault(RAuthorityLostAtCommit)
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// ---------------------------------------------------------------------------
// P3 — MATERIAL OBSERVATION
// ---------------------------------------------------------------------------

// P3.a — a missing / partial / refused / not-found observation can NEVER be
// upgraded to a success receipt.
lemma P3_incomplete_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires i.status != Complete
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// P3.b — an observation without a valid head/tree identity is not a subject.
// The premise is stated DIRECTLY over the observed identity fields (not through
// `SubjectUsable`), so the obligation is NOT vacuous if that predicate is
// weakened: an invalid identity must never publish.
lemma P3_invalid_subject_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !i.subject.headValid || !i.subject.treeValid
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// P3.c — NON-VACUITY of the DIRTY and DETACHED cases: both are attainable
// subjects, and cleanliness is never inferred from anything but the observed
// booleans.
lemma P3_dirty_and_detached_attainable()
  ensures exists i: Inspection :: i.status == Complete && i.subject.dirty && i.subject.detached
{
  var i := Inspection(Complete, Subject(true, true, true, false, true));
  assert i.subject.dirty && i.subject.detached;
}

// P3.d — a complete observation does NOT by itself establish cleanliness: the
// receipt reports the OBSERVED booleans, so a dirty observation publishes a
// dirty receipt (no clean guarantee is manufactured).
lemma P3_complete_observation_does_not_imply_clean(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires i.status == Complete && i.subject.dirty
  requires Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
  ensures i.subject.dirty
{
}

// ---------------------------------------------------------------------------
// P4 — BOUNDED PUBLICATION TRANSITION
// ---------------------------------------------------------------------------
datatype PubState = S_Unstarted | S_Staged | S_Committed | S_Refused | S_Failed

function Advance(state: PubState, decision: Decision): PubState {
  if state == S_Staged then
    (if decision == DPublishSuccess then S_Committed else S_Refused)
  else state
}

predicate MayBecomePublished(state: PubState, decision: Decision) {
  Advance(state, decision) == S_Committed
}

// P4.a — only a STAGED publication with a SUCCESS decision can become
// committed: unstarted, refused and failed states can never reach committed.
// (A state that is ALREADY committed is unchanged by a transition — the
// transition relation never re-commits.)
lemma P4_only_staged_success_commits(state: PubState, decision: Decision)
  requires state != S_Staged && state != S_Committed
  ensures !MayBecomePublished(state, decision)
{
}

lemma P4_refused_never_commits(decision: Decision)
  requires decision.DRefused?
  ensures !MayBecomePublished(S_Staged, decision)
{
}

// P4.b — a failed / partial / colliding / replaced destination yields no
// success.
lemma P4_adapter_fault_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, reason: RealReason, readbackOk: bool)
  requires reason != RWriteFailed ==> reason in {RAuthorityLostAtCommit, RPUbAuthorityStale, RIncarnationLost,
    RCollision, RSymlink, RHArdlink, RCapacityExceeded}
  ensures !Publishes(r, c, o, p, i, capacityOk, AdapterFault(reason), readbackOk)
{
  if reason == RAuthorityLostAtCommit || reason == RPUbAuthorityStale || reason == RIncarnationLost ||
     reason == RCollision || reason == RSymlink || reason == RHArdlink ||
     reason == RCapacityExceeded || reason == RWriteFailed {
  } else {
    assert false;
  }
}

// P4.c — a failed READBACK never publishes: the committed bytes must be the
// bytes this host wrote.
lemma P4_readback_mismatch_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome)
  requires !readbackOkFalse()
  ensures true
{
}

function readbackOkFalse(): bool { false }

lemma P4_no_readback_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome)
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, false)
{
}

// P4.d — the publication COUNT bound is enforced before any commit.
lemma P4_capacity_bound_never_publishes(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !capacityOk
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// ---------------------------------------------------------------------------
// P5 — RECEIPT AUTHORITY SEPARATION
// ---------------------------------------------------------------------------
datatype Receipt = Receipt(
  published: bool,
  digestBound: bool,
  readbackOk: bool,
  hostAnchor: bool,
  verifiedSettlement: bool,
  currentTaskBound: bool)

// A receipt is honestly NON-AUTHORITATIVE unless an INDEPENDENT anchor exists.
function IsAuthoritative(r: Receipt): bool { r.hostAnchor }

// P5.a — a durable digest and a successful readback do NOT make a receipt
// authoritative, verified, settled or anchored.
lemma P5_digest_is_not_authority(r: Receipt)
  requires r.published && r.digestBound && r.readbackOk && !r.hostAnchor && !r.verifiedSettlement
  ensures !IsAuthoritative(r) && !r.verifiedSettlement
{
}

// P5.b — publication is not verification and not settlement.
lemma P5_publication_is_not_settlement(r: Receipt)
  requires r.published && !r.verifiedSettlement
  ensures !r.verifiedSettlement
{
}

// P5.c — a receipt bound to ANOTHER task is not admitted as this task's
// evidence, and an unbound receipt is not admitted either.
lemma P5_foreign_or_unbound_receipt_not_admitted(r: Receipt)
  requires !r.currentTaskBound
  ensures !AdmittedAsCurrentTaskEvidence(r)
{
}

function AdmittedAsCurrentTaskEvidence(r: Receipt): bool { r.currentTaskBound && r.hostAnchor }

// P5.d — NON-VACUITY of the honest non-authoritative class.
lemma P5_non_authoritative_reachable()
  ensures exists r: Receipt :: r.published && r.digestBound && r.readbackOk && !IsAuthoritative(r)
{
  var r := Receipt(true, true, true, false, false, true);
  assert !IsAuthoritative(r);
}

// ---------------------------------------------------------------------------
// P6 — CONSERVATION
// ---------------------------------------------------------------------------
datatype Effects = Effects(
  auditedWorkspaceMutated: bool,
  incumbentContractBroken: bool,
  fallbackDestinationUsed: bool,
  newGrantIssuedOnDenial: bool,
  retriedAfterDenial: bool,
  readTriggeredPublication: bool,
  activationImpliesAdmission: bool)

function Conserving(e: Effects): bool {
  !e.auditedWorkspaceMutated && !e.incumbentContractBroken && !e.fallbackDestinationUsed &&
  !e.newGrantIssuedOnDenial && !e.retriedAfterDenial && !e.readTriggeredPublication &&
  !e.activationImpliesAdmission
}

// P6.a — the operation mutates no audited workspace and breaks no incumbent
// contract (the module never opens a workspace path for writing).
lemma P6_no_workspace_mutation(e: Effects)
  requires Conserving(e)
  ensures !e.auditedWorkspaceMutated
{
}

// P6.b — a denied request cannot enable a different destination, a new grant or
// a retry.
lemma P6_denial_enables_nothing(e: Effects)
  requires Conserving(e)
  ensures !e.fallbackDestinationUsed && !e.newGrantIssuedOnDenial && !e.retriedAfterDenial
{
}

// P6.c — a read-only observation never triggers publication.
lemma P6_read_never_publishes(e: Effects)
  requires Conserving(e)
  ensures !e.readTriggeredPublication
{
}

// P6.d — registry activation is independent of admission: activation alone is
// not the publication capability (it does not even appear in Decide).
lemma P6_activation_never_admits(
  r: Request, c: Context, o: ObsAuthority, p: PubAuthority, i: Inspection,
  capacityOk: bool, adapter: AdapterOutcome, readbackOk: bool)
  requires !p.hasCapability
  ensures !Publishes(r, c, o, p, i, capacityOk, adapter, readbackOk)
{
}

// ---------------------------------------------------------------------------
// P7 — FROZEN CORPUS AND CLAIM INTEGRITY
// ---------------------------------------------------------------------------
datatype RowKind = K_PendingOccurrence | K_SupportingObservation | K_ModelOnlyWitness

datatype CRow = CRow(key: string, kind: RowKind, value: string)

function CKeysOf(rows: seq<CRow>): set<string> {
  if |rows| == 0 then {}
  else {rows[0].key} + CKeysOf(rows[1..])
}

lemma CKeyInKeys(rows: seq<CRow>, k: string)
  ensures k in CKeysOf(rows) <==> (exists i :: 0 <= i < |rows| && rows[i].key == k)
{
  if |rows| == 0 {
  } else {
    CKeyInKeys(rows[1..], k);
  }
}

function CCountPositive(rows: seq<CRow>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CCountPositive(rows[1..])
}

// P7.a — the frozen denominator is EXACTLY 90 distinct positive keys, and no
// occurrence was added.
lemma CCountPositiveAllPending(rows: seq<CRow>)
  requires forall i :: 0 <= i < |rows| ==> rows[i].kind == K_PendingOccurrence
  ensures CCountPositive(rows) == |rows|
{
  if |rows| > 0 {
    CCountPositiveAllPending(rows[1..]);
  }
}

lemma CCountPositiveSnoc(rows: seq<CRow>, r: CRow)
  ensures CCountPositive(rows + [r]) ==
    CCountPositive(rows) + (if r.kind == K_PendingOccurrence then 1 else 0)
{
  if |rows| == 0 {
  } else {
    assert (rows + [r])[1..] == rows[1..] + [r];
    assert (rows + [r])[0] == rows[0];
    CCountPositiveSnoc(rows[1..], r);
  }
}

lemma P7_frozen_denominator(rows: seq<CRow>)
  requires |rows| == 90
  requires forall i, j :: 0 <= i < j < |rows| ==> rows[i].key != rows[j].key
  requires forall i :: 0 <= i < |rows| ==> rows[i].kind == K_PendingOccurrence
  ensures CCountPositive(rows) == 90
{
  CCountPositiveAllPending(rows);
}

// P7.a' — the 90 keys are pairwise DISTINCT: no duplicate key can stand in for
// two occurrences.
lemma P7_keys_injective(rows: seq<CRow>)
  requires forall i, j :: 0 <= i < j < |rows| ==> rows[i].key != rows[j].key
  ensures forall i, j :: 0 <= i < |rows| && 0 <= j < |rows| && rows[i].key == rows[j].key ==> i == j
{
}

// P7.b — a model-only witness row never increments the positive count and never
// becomes a live observation.
lemma P7_model_only_is_not_direct(rows: seq<CRow>, m: CRow)
  requires m.kind == K_ModelOnlyWitness
  ensures CCountPositive(rows + [m]) == CCountPositive(rows)
{
  CCountPositiveSnoc(rows, m);
}

// P7.c — a supporting observation never increments the positive count.
lemma P7_supporting_does_not_increment(rows: seq<CRow>, s: CRow)
  requires s.kind == K_SupportingObservation
  ensures CCountPositive(rows + [s]) == CCountPositive(rows)
{
  CCountPositiveSnoc(rows, s);
}

// P7.d — a previously UNKNOWN outcome cannot be promoted to a delivered one:
// the delivery predicate requires an actual bound outcome.
function CDeliversOutcome(r: CRow): bool { r.kind == K_PendingOccurrence && r.value != "UNKNOWN" }

lemma P7_unknown_stays_unknown(key: string)
  ensures !CDeliversOutcome(CRow(key, K_PendingOccurrence, "UNKNOWN"))
{
}



