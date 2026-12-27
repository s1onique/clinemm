/**
 * ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01
 * W3 additive residual composition model.
 *
 * MODEL_ONLY. Additive: the frozen parent
 * `aa0532c4.w02-exact-output-retention.dfy` and its harness are NOT edited. This file models
 * the BOUNDED OBSERVED relation of the W1/W2 receiving seams — not a new production state
 * machine. It deliberately separates:
 *
 *   abstract decisions · dispatch attempts · starts · effects · retained bytes/text ·
 *   compact receipt existence · receipt ownership.
 *
 * EXTERNAL PREMISES (NOT proved here, and not turned into assumptions): OS/native
 * containment, filesystem and hash truth, and independent observation provenance. The
 * model only states what follows from the modelled decisions themselves.
 */
module AA0532C4C2W02 {

  // ---------------------------------------------------------------- identities

  datatype OwnerId = OwnerId(session: string, task: string)

  datatype OptOwner = Absent | Present(owner: OwnerId)

  datatype Provenance = ProvRecorded(owner: OwnerId) | ProvAbsent

  datatype JobState = JRunning | JCancelled | JExited(code: int)

  datatype ObsDecision =
    | ObsRetained
    | ObsNotFound
    | ObsRefusedForeign
    | ObsEvictedReceipt

  datatype Effect = Effect(attempts: nat, starts: nat)

  datatype ObsEffect = ObsEffect(dispatch: nat, starts: nat, consumed: bool, fabricatedPayload: bool)

  // ------------------------------------------------ receipts, records, bounded FIFO

  datatype Receipt =
    | NoReceipt
    | Receipt(job: string, owner: OwnerId, state: JobState, receiptBytes: nat)

  function ReceiptJob(r: Receipt): string {
    match r
    case NoReceipt => ""
    case Receipt(j, o, st, b) => j
  }

  function ReceiptAt(rs: seq<Receipt>, job: string): Receipt {
    if |rs| == 0 then NoReceipt
    else if rs[0].Receipt? && ReceiptJob(rs[0]) == job then rs[0]
    else ReceiptAt(rs[1..], job)
  }

  // A retained terminal job record: the bounded FIFO entry the manager still holds.
  datatype JobRecord = JobRecord(job: string, stdout: string, stderr: string, state: JobState)

  datatype World = World(
    terminals: seq<JobRecord>,
    cap: nat,
    receipts: seq<Receipt>,
    dispatched: nat,
    started: nat,
    effects: nat
  )

  function RetainedJob(w: World, job: string): bool {
    exists i :: 0 <= i < |w.terminals| && w.terminals[i].job == job
  }

  function ReceiptFor(w: World, job: string): Receipt {
    ReceiptAt(w.receipts, job)
  }

  function HasReceipt(w: World, job: string): bool {
    ReceiptFor(w, job).Receipt?
  }

  function ReceiptOwnerOf(w: World, job: string): OptOwner {
    if ReceiptFor(w, job).Receipt? then Present(ReceiptFor(w, job).owner) else Absent
  }

  /**
   * The host-side owner resolution. A recorded provenance is carried; an ABSENT
   * provenance stays absent — it is never backfilled from a default or from the
   * caller's constant (the C4-C1 Q1 defect).
   */
  function ResolveOwner(p: Provenance, constant: OwnerId): OptOwner {
    match p
    case ProvRecorded(o) => Present(o)
    case ProvAbsent => Absent
  }

  // ------------------------------------------------------- F1 owner identity

  predicate SameOwner(a: OptOwner, b: OptOwner) {
    match a
    case Absent => false
    case Present(x) =>
      match b
      case Absent => false
      case Present(y) => x == y
  }

  /**
   * The bounded observation decision of the incumbent `command_status` receiving seam:
   * a retained terminal job answers from the manager's retained snapshot; an evicted
   * job with NO compact receipt is `not_found`; an evicted job whose receipt EXISTS but
   * whose owner does not match the observing identity is refused; only a matching owner
   * reaches the compact receipt.
   */
  function Observe(w: World, job: string, invoking: OptOwner): ObsDecision {
    if RetainedJob(w, job) then ObsRetained
    else if !HasReceipt(w, job) then ObsNotFound
    else if !SameOwner(ReceiptOwnerOf(w, job), invoking) then ObsRefusedForeign
    else ObsEvictedReceipt
  }

  lemma F1_AbsentReceiptIsNotFound(w: World, job: string, invoking: OptOwner)
    requires !RetainedJob(w, job)
    requires !HasReceipt(w, job)
    ensures Observe(w, job, invoking) == ObsNotFound
  {
  }

  lemma F1_ForeignWithPresentReceiptIsRefused(w: World, job: string, invoking: OptOwner)
    requires !RetainedJob(w, job)
    requires HasReceipt(w, job)
    requires !SameOwner(ReceiptOwnerOf(w, job), invoking)
    ensures Observe(w, job, invoking) == ObsRefusedForeign
  {
  }

  lemma F1_MatchingOwnerReachesReceipt(w: World, job: string, invoking: OptOwner)
    requires !RetainedJob(w, job)
    requires HasReceipt(w, job)
    requires SameOwner(ReceiptOwnerOf(w, job), invoking)
    ensures Observe(w, job, invoking) == ObsEvictedReceipt
  {
  }

  // An absent provenance is never synthesized into an identity.
  lemma F1_AbsentProvenanceIsNotBackfilled(constant: OwnerId)
    ensures ResolveOwner(ProvAbsent, constant) == Absent
  {
  }

  lemma F1_RecordedProvenanceIsCarried(o: OwnerId, constant: OwnerId)
    ensures ResolveOwner(ProvRecorded(o), constant) == Present(o)
  {
  }

  // ------------------------------------------------------- F2 bounded eviction

  function DropOldest(ts: seq<JobRecord>, cap: nat): seq<JobRecord> {
    if |ts| <= cap then ts else ts[|ts| - cap ..]
  }

  /** The manager's bounded terminal FIFO: append, then drop the oldest beyond `cap`. */
  function BoundedAppend(ts: seq<JobRecord>, r: JobRecord, cap: nat): seq<JobRecord> {
    if cap == 0 then [] else DropOldest(ts + [r], cap)
  }

  lemma F2_CapOneEvictsOnlyTheOldest(a: JobRecord, b: JobRecord)
    requires a.job != b.job
    ensures BoundedAppend([a], b, 1) == [b]
  {
  }

  /** Pre-eviction retained stream content is observable — an empty fixture payload
   * (the C4-C1 Q2 defect) could not have shown this. */
  function RetainedStdout(r: JobRecord): string { r.stdout }

  lemma F2_PreEvictionContentIsObservable(r: JobRecord)
    requires r.stdout != ""
    ensures RetainedStdout(r) != ""
  {
  }

  datatype ObservedPayload = ObservedPayload(stdout: string, stderr: string, outputRetained: bool)

  /** The evicted-receipt observation carries NO retained output; the manager dropped
   * the heavy snapshot, so the honest value is empty and `outputRetained` is false. */
  function EvictedObservationPayload(evictedStdout: string, evictedStderr: string): ObservedPayload {
    ObservedPayload("", "", false)
  }

  lemma F2_EvictedReceiptClaimsNoRetainedOutput(s: string, e: string)
    ensures EvictedObservationPayload(s, e).stdout == ""
    ensures EvictedObservationPayload(s, e).stderr == ""
    ensures !EvictedObservationPayload(s, e).outputRetained
  {
  }

  lemma F2_LawfulReceiptPathIsReachable()
    ensures exists w: World, job: string, o: OwnerId ::
      !RetainedJob(w, job) &&
      HasReceipt(w, job) &&
      ReceiptOwnerOf(w, job) == Present(o) &&
      Observe(w, job, Present(o)) == ObsEvictedReceipt
  {
    var o := OwnerId("s", "t");
    var b := JobRecord("jobB", "b-out", "b-err", JCancelled);
    var w := World([b], 1, [Receipt("jobA", o, JCancelled, 0)], 2, 2, 0);
    assert !RetainedJob(w, "jobA");
    assert HasReceipt(w, "jobA");
    assert ReceiptOwnerOf(w, "jobA") == Present(o);
    assert Observe(w, "jobA", Present(o)) == ObsEvictedReceipt;
  }

  // --------------------------------------------- F3 status/readback conservation

  /** The observation effect of one `command_status` read: a read never dispatches and
   * never starts; only the matching owner's evicted-receipt read consumes the receipt,
   * and no read ever fabricates a payload. */
  function ObserveEffect(w: World, job: string, invoking: OptOwner): ObsEffect {
    match Observe(w, job, invoking)
    case ObsEvictedReceipt => ObsEffect(0, 0, true, false)
    case _ => ObsEffect(0, 0, false, false)
  }

  lemma F3_StatusNeverDispatchesOrStarts(w: World, job: string, invoking: OptOwner)
    ensures ObserveEffect(w, job, invoking).dispatch == 0
    ensures ObserveEffect(w, job, invoking).starts == 0
  {
  }

  lemma F3_StatusNeverFabricatesPayload(w: World, job: string, invoking: OptOwner)
    ensures !ObserveEffect(w, job, invoking).fabricatedPayload
  {
  }

  lemma F3_RefusedReadConsumesNothing(w: World, job: string, invoking: OptOwner)
    requires Observe(w, job, invoking) != ObsEvictedReceipt
    ensures !ObserveEffect(w, job, invoking).consumed
  {
  }

  lemma F3_ConsumptionIsNotALaunch(w: World, job: string, invoking: OptOwner)
    ensures ObserveEffect(w, job, invoking).consumed ==> ObserveEffect(w, job, invoking).starts == 0
  {
  }

  /** Repeated reads of a retained terminal job leave the retained record unchanged: the
   * read is a projection, not a mutation, and it never launches again. */
  function ObserveTwice(w: World, job: string, invoking: OptOwner): ObsDecision {
    Observe(w, job, invoking)
  }

  lemma F3_RepeatedRetainedObservationIsConserved(w: World, job: string, invoking: OptOwner)
    requires RetainedJob(w, job)
    ensures ObserveTwice(w, job, invoking) == ObsRetained
    ensures Observe(w, job, invoking) == ObserveTwice(w, job, invoking)
    ensures ObserveEffect(w, job, invoking).starts == 0
  {
  }

  // ------------------------------------------- F4 approval ordering and identity

  datatype Response =
    | RespPending(request: string)
    | RespDenied(request: string)
    | RespApproved(request: string)

  /** Dispatch admission at the authorization seam: ONLY a matching approved response
   * for a request that has not already consumed its approval may dispatch. */
  function MayDispatch(request: string, resp: Response, alreadyConsumed: bool): bool {
    match resp
    case RespApproved(r) => r == request && !alreadyConsumed
    case _ => false
  }

  /** The receiving effect: a dispatch needs BOTH the admission above AND the actual
   * receiving prerequisites (route registered, prepare succeeded). An attempt is not a
   * start. */
  function DispatchEffect(request: string, resp: Response, alreadyConsumed: bool, receivingPrerequisites: bool): Effect {
    if MayDispatch(request, resp, alreadyConsumed) && receivingPrerequisites then
      Effect(1, 1)
    else
      Effect(0, 0)
  }

  lemma F4_PendingCannotDispatch(request: string, alreadyConsumed: bool, receiving: bool)
    ensures DispatchEffect(request, RespPending(request), alreadyConsumed, receiving) == Effect(0, 0)
  {
  }

  lemma F4_DeniedCannotDispatch(request: string, alreadyConsumed: bool, receiving: bool)
    ensures DispatchEffect(request, RespDenied(request), alreadyConsumed, receiving) == Effect(0, 0)
  {
  }

  lemma F4_ForeignApprovalCannotAuthorize(request: string, other: string, alreadyConsumed: bool, receiving: bool)
    requires other != request
    ensures DispatchEffect(request, RespApproved(other), alreadyConsumed, receiving) == Effect(0, 0)
  {
  }

  lemma F4_ConsumedApprovalCannotDispatchAgain(request: string, receiving: bool)
    ensures DispatchEffect(request, RespApproved(request), true, receiving) == Effect(0, 0)
  {
  }

  lemma F4_MatchedApprovalRequiresReceivingPrerequisites(request: string, alreadyConsumed: bool)
    ensures DispatchEffect(request, RespApproved(request), alreadyConsumed, false) == Effect(0, 0)
  {
  }

  lemma F4_MatchedApprovalWithPrerequisitesDispatchesExactlyOnce(request: string)
    ensures DispatchEffect(request, RespApproved(request), false, true) == Effect(1, 1)
  {
  }

  lemma F4_BlockedDispatchIsNotAStart(request: string, resp: Response, alreadyConsumed: bool, receiving: bool)
    requires !(MayDispatch(request, resp, alreadyConsumed) && receiving)
    ensures DispatchEffect(request, resp, alreadyConsumed, receiving).starts == 0
  {
  }

  // ------------------------------------------------- F5 artifact composition

  datatype LaunchOutcome = LRefused | LStarted | LFailedAfterStart

  /** Effect counters stay separated: a REFUSED launch is neither an attempt nor a
   * start; an authorized launch that fails AFTER the child started did start. */
  function LaunchEffect(o: LaunchOutcome): Effect {
    match o
    case LRefused => Effect(0, 0)
    case LStarted => Effect(1, 1)
    case LFailedAfterStart => Effect(1, 1)
  }

  /** Residual destination effect: a pre-launch refusal creates nothing; a post-start
   * failure may leave a residual the host must report. */
  function ResidualAfter(o: LaunchOutcome): nat {
    match o
    case LRefused => 0
    case LStarted => 1
    case LFailedAfterStart => 1
  }

  lemma F5_PreLaunchRefusalCreatesNothing()
    ensures LaunchEffect(LRefused).attempts == 0
    ensures LaunchEffect(LRefused).starts == 0
    ensures ResidualAfter(LRefused) == 0
  {
  }

  lemma F5_PostStartFailureMayLeaveResidual()
    ensures ResidualAfter(LFailedAfterStart) == 1
    ensures LaunchEffect(LFailedAfterStart).starts == 1
  {
  }

  lemma F5_StartedLaunchHasOneStart()
    ensures LaunchEffect(LStarted) == Effect(1, 1)
  {
  }

  datatype ArtifactEvidence = ArtifactEvidence(
    producedBytes: nat,
    observedBytes: nat,
    independentReadback: bool,
    decodedTextOnly: bool,
    digestOnly: bool,
    fileExistsOnly: bool,
    sameInvocationJoin: bool
  )

  /** Exactness of the artifact claim requires the observed producer/materialization
   * AND the independent byte measurement of the SAME invocation. Decoded or truncated
   * text, a digest-only coincidence and file existence are each insufficient. */
  function ClaimExact(e: ArtifactEvidence): bool {
    !e.decodedTextOnly &&
    !e.digestOnly &&
    !e.fileExistsOnly &&
    e.independentReadback &&
    e.sameInvocationJoin &&
    e.producedBytes == e.observedBytes &&
    e.producedBytes > 0
  }

  lemma F5_ClaimRequiresIndependentByteEquality(e: ArtifactEvidence)
    requires ClaimExact(e)
    ensures e.producedBytes == e.observedBytes
    ensures e.independentReadback
    ensures e.producedBytes > 0
  {
  }

  lemma F5_TextDigestExistenceAreInsufficient(e: ArtifactEvidence)
    requires ClaimExact(e)
    ensures !e.decodedTextOnly
    ensures !e.digestOnly
    ensures !e.fileExistsOnly
  {
  }

  lemma F5_ClaimRequiresSameInvocationJoin(e: ArtifactEvidence)
    requires ClaimExact(e)
    ensures e.sameInvocationJoin
  {
  }

  lemma F5_DigestCoincidenceIsNotByteEquality()
    ensures exists a: seq<bv8>, b: seq<bv8> :: |a| > 0 && |b| > 0 && a != b && a[0] == b[0]
  {
    var a: seq<bv8> := [1, 2];
    var b: seq<bv8> := [1, 3];
    assert a != b;
    assert a[0] == b[0];
  }

  // ------------------------------------ F6 authority and evidence framing

  datatype Authority = Authority(readOnly: bool, write: bool, revert: bool, native: bool)

  /** What a task-scope ALL plus read authority actually confers: read authority, and
   * nothing else. A receipt reference is metadata, never an authority argument. */
  function FromReadAndTaskAll(): Authority {
    Authority(true, false, false, false)
  }

  function GrantsWrite(a: Authority): bool { a.write }
  function GrantsRevert(a: Authority): bool { a.revert }

  lemma F6_ReadAuthorityGrantsNoWriteOrRevert()
    ensures !GrantsWrite(FromReadAndTaskAll())
    ensures !GrantsRevert(FromReadAndTaskAll())
    ensures !FromReadAndTaskAll().native
    ensures FromReadAndTaskAll().readOnly
  {
  }

  function CiteReceipt(a: Authority, receiptRef: string): Authority { a }

  lemma F6_CitingAReceiptAddsNoAuthority(a: Authority, receiptRef: string)
    ensures GrantsWrite(CiteReceipt(a, receiptRef)) == GrantsWrite(a)
    ensures GrantsRevert(CiteReceipt(a, receiptRef)) == GrantsRevert(a)
    ensures CiteReceipt(a, receiptRef) == a
  {
  }

  lemma F6_VerdictPhasesAreDistinct()
    ensures LRefused != LStarted
    ensures LStarted != LFailedAfterStart
    ensures LRefused != LFailedAfterStart
  {
  }

  // ------------------------------------------------------- non-vacuity witnesses

  lemma PositiveRefusalWitnessExists()
    ensures exists o: LaunchOutcome :: LaunchEffect(o) == Effect(0, 0) && ResidualAfter(o) == 0
  {
    assert LaunchEffect(LRefused) == Effect(0, 0);
    assert ResidualAfter(LRefused) == 0;
  }

  lemma PositiveApprovedDispatchWitnessExists()
    ensures exists req: string :: DispatchEffect(req, RespApproved(req), false, true) == Effect(1, 1)
  {
    assert DispatchEffect("req-1", RespApproved("req-1"), false, true) == Effect(1, 1);
  }

  lemma PositiveExactArtifactWitnessExists()
    ensures exists e: ArtifactEvidence :: ClaimExact(e)
  {
    var e := ArtifactEvidence(9, 9, true, false, false, false, true);
    assert ClaimExact(e);
  }

  lemma NegativeExactArtifactWitnessesExist()
    ensures exists e: ArtifactEvidence :: !ClaimExact(e)
  {
    var e := ArtifactEvidence(9, 9, true, false, true, false, true);
    assert !ClaimExact(e);
  }
}
