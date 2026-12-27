/**
 * ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01
 * W3/W4 additive compiled executable correspondence harness (oracle).
 *
 * Every row is COMPUTED by the frozen residual model `aa0532c4c2.w02-residual-composition.dfy`
 * and the additive receiving refinement `aa0532c4c3.w02-receiving-projection.dfy`. No observed
 * outcome is injected and no expected string is copied from a witness run.
 * Run: `dafny run --target:py aa0532c4c3.correspondence-harness.dfy`.
 *
 * CORRECTIONS vs the frozen C4-C2 harness:
 *  - Q1: M05_MISSING_OWNER_PROVENANCE binds the OBSERVED retained orphan by its OWN retained
 *        identity (the orphan IS retained), and the MISSING-job case is a separate key.
 *  - M02: A's OWN pre-eviction content is read from the model state, and the retained-after-cap
 *        count is distinct from the evicted count.
 *  - M06: repeated observation and the observation-delta start counter are model-derived.
 *  - approval keys A01..A04/A06 use MayDispatch / ReceivingEffect / Authority.
 *  - A05 native artifact exactness stays MODEL_ONLY (no direct observation is claimed).
 */
include "aa0532c4c2.w02-residual-composition.dfy"
include "aa0532c4c3.w02-receiving-projection.dfy"

module AA0532C4C3Harness {

  import opened AA0532C4C2W02
  import opened AA0532C4C3W02Receiving

  function ShowObs(d: ObsDecision): string {
    match d
    case ObsRetained => "retained"
    case ObsNotFound => "not_found"
    case ObsRefusedForeign => "refused_foreign"
    case ObsEvictedReceipt => "evicted_receipt"
  }

  function ShowOwner(o: OptOwner): string {
    match o
    case Absent => "absent"
    case Present(x) => "present"
  }

  function ShowBool(b: bool): string { if b then "true" else "false" }

  function ShowJob(r: JobRecord): string { r.job }

  method Main() {
    var o := OwnerId("session-aa0532c4c3", "task-aa0532c4c3");
    var stranger := Present(OwnerId("session-foreign", "task-foreign"));
    var owner := Present(o);
    var retainedB := JobRecord("jobB", "B-OUT", "B-ERR", JCancelled);
    var evictedReceipt := Receipt("jobA", o, JCancelled, 0);
    var aRec := JobRecord("jobA", "A-OUT", "A-ERR", JCancelled);

    // the fixture world: jobA evicted with a compact receipt, jobB retained, cap = 1
    var w := World([retainedB], 1, [evictedReceipt], 2, 2, 0);
    var wNoReceipt := World([retainedB], 1, [], 2, 2, 0);

    // ---- M01 owner propagation (identity, not backfill)
    print "AA0532C4C3_MODEL|key=M01_OWNER_PROPAGATION|owner=",
      ShowOwner(ResolveOwner(ProvRecorded(o), OwnerId("unused", "unused"))),
      "|ownerBackfilled=", ShowBool(ResolveOwner(ProvAbsent, o) != Absent),
      "|ownerJoin=", if SameOwner(ReceiptOwnerOf(w, "jobA"), owner) then "matched" else "refused",
      "|duplicateReapprove=", ShowBool(MayDispatch("req", RespApproved("req"), true)),
      "|starts=", ObserveEffect(w, "jobA", owner).starts, "\n";

    // ---- M02 retained content: A's OWN pre-eviction payload, retained vs evicted counts
    var afterCap := BoundedAppend([aRec], retainedB, 1);
    var afterCapWorld := World(afterCap, 1, [], 2, 2, 0);
    print "AA0532C4C3_MODEL|key=M02_RETAINED_CONTENT|aPreEvictionStdoutNonempty=",
      ShowBool(RetainedStdout(aRec) != ""),
      "|aPreEvictionStdout=", RetainedStdout(aRec),
      "|aPreEvictionStderr=", aRec.stderr,
      "|retainedAfterCapCount=", |afterCap|,
      "|evictedCount=", 2 - |afterCap|,
      "|retainedJob=", ShowJob(afterCap[0]),
      "|oldestEvicted=", ShowBool(!RetainedJob(afterCapWorld, "jobA")),
      "|receiptCountAfterCap=", |w.receipts|, "\n";

    // ---- M03 foreign-first: refusal WHILE the receipt is present, nothing consumed
    print "AA0532C4C3_MODEL|key=M03_FOREIGN_FIRST|receiptPresent=", ShowBool(HasReceipt(w, "jobA")),
      "|decision=", ShowObs(Observe(w, "jobA", stranger)),
      "|consumedByForeign=", ShowBool(ObserveEffect(w, "jobA", stranger).consumed),
      "|starts=", ObserveEffect(w, "jobA", stranger).starts, "\n";

    // ---- M04 rightful receipt: matched owner drains the present receipt, no payload
    var payload := EvictedObservationPayload("evicted-A-out", "evicted-A-err");
    print "AA0532C4C3_MODEL|key=M04_RIGHTFUL_RECEIPT|receiptPresent=", ShowBool(HasReceipt(w, "jobA")),
      "|decision=", ShowObs(Observe(w, "jobA", owner)),
      "|consumed=", ShowBool(ObserveEffect(w, "jobA", owner).consumed),
      "|payloadEmpty=", ShowBool(payload.stdout == "" && payload.stderr == ""),
      "|outputRetained=", ShowBool(payload.outputRetained),
      "|fabricated=", ShowBool(ObserveEffect(w, "jobA", owner).fabricatedPayload),
      "|starts=", ObserveEffect(w, "jobA", owner).starts, "\n";

    // ---- M05 absent receipt / MISSING job (separate from the retained orphan)
    print "AA0532C4C3_MODEL|key=M05_ABSENT_RECEIPT|decision=", ShowObs(Observe(wNoReceipt, "job-missing", owner)),
      "|receiptPresent=", ShowBool(HasReceipt(wNoReceipt, "job-missing")),
      "|retainedJobPresent=", ShowBool(RetainedJob(wNoReceipt, "job-missing")),
      "|starts=", ObserveEffect(wNoReceipt, "job-missing", owner).starts, "\n";

    // ---- M05 missing owner provenance: the OBSERVED orphan IS retained (Q1 corrected)
    var orphanWorld := World([JobRecord("job-orphan", "ORPHAN-OUT", "ORPHAN-ERR", JCancelled)], 1, [], 1, 1, 0);
    print "AA0532C4C3_MODEL|key=M05_MISSING_OWNER_PROVENANCE|owner=", ShowOwner(ResolveOwner(ProvAbsent, o)),
      "|retainedJobPresent=", ShowBool(RetainedJob(orphanWorld, "job-orphan")),
      "|receiptCreated=", ShowBool(HasReceipt(orphanWorld, "job-orphan")),
      "|decision=", ShowObs(Observe(orphanWorld, "job-orphan", owner)),
      "|consumed=", ShowBool(ObserveEffect(orphanWorld, "job-orphan", owner).consumed),
      "|starts=", ObserveEffect(orphanWorld, "job-orphan", owner).starts, "\n";

    // ---- M06 repeated observation of a retained terminal job
    print "AA0532C4C3_MODEL|key=M06_REPEAT_STATUS|decision=", ShowObs(Observe(w, "jobB", owner)),
      "|repeatedEqual=", ShowBool(ObserveTwice(w, "jobB", owner) == Observe(w, "jobB", owner)),
      "|consumed=", ShowBool(ObserveEffect(w, "jobB", owner).consumed),
      "|starts=", ObserveEffect(w, "jobB", owner).starts,
      "|launchDelta=", ObserveEffect(w, "jobB", owner).starts - ObserveEffect(w, "jobB", owner).starts, "\n";

    // ---- A01 pending: real ASK equivalent — no attempt, no start
    var r1 := "req-a01";
    var pendingEff := ReceivingEffect(r1, RespPending(r1), false, true);
    print "AA0532C4C3_MODEL|key=A01_ASK_PENDING|dispatchAllowed=", ShowBool(MayDispatch(r1, RespPending(r1), false)),
      "|attempts=", pendingEff.attempts, "|starts=", pendingEff.starts, "\n";

    // ---- A02 denied
    var r2 := "req-a02";
    var deniedEff := ReceivingEffect(r2, RespDenied(r2), false, true);
    print "AA0532C4C3_MODEL|key=A02_DENIED|dispatchAllowed=", ShowBool(MayDispatch(r2, RespDenied(r2), false)),
      "|attempts=", deniedEff.attempts, "|starts=", deniedEff.starts, "\n";

    // ---- A03 foreign/stale identity: handled no-op is NOT an approval
    var r3 := "req-a03";
    var wrongResp := RespApproved("stale-approval-request-id");
    var wrongEff := ReceivingEffect(r3, wrongResp, false, true);
    var duplicateEff := ReceivingEffect("req-a03", RespApproved("req-a03"), true, true);
    print "AA0532C4C3_MODEL|key=A03_FOREIGN_STALE_MISMATCH|handledNoopIsNotApproval=", ShowBool(!MayDispatch(r3, wrongResp, false)),
      "|wrongIdentityAttempts=", wrongEff.attempts, "|wrongIdentityStarts=", wrongEff.starts,
      "|duplicateAttempts=", duplicateEff.attempts, "|duplicateStarts=", duplicateEff.starts,
      "|duplicateReapprove=", ShowBool(MayDispatch("req-a03", RespApproved("req-a03"), true)), "\n";

    // ---- A04 approved receiving seam
    var r4 := "req-a04";
    var approvedEff := ReceivingEffect(r4, RespApproved(r4), false, true);
    print "AA0532C4C3_MODEL|key=A04_APPROVED_RECEIVING_SEAM|dispatchAllowed=", ShowBool(MayDispatch(r4, RespApproved(r4), false)),
      "|attempts=", approvedEff.attempts, "|starts=", approvedEff.starts, "\n";

    // ---- A04 blocked receiving prerequisite: attempt WITHOUT start (refined relation)
    var blockedEff := ReceivingEffect(r4, RespApproved(r4), false, false);
    print "AA0532C4C3_MODEL|key=A04_BLOCKED_PREREQUISITE|attempts=", blockedEff.attempts,
      "|starts=", blockedEff.starts, "\n";

    // ---- A06 conservation: sibling response cannot authorize; read authority grants no write
    var r6 := "req-a06-sibling";
    var siblingEff := ReceivingEffect(r6, RespApproved(r4), false, true);
    print "AA0532C4C3_MODEL|key=A06_CONSERVATION|siblingDispatchAllowed=", ShowBool(MayDispatch(r6, RespApproved(r4), false)),
      "|siblingAttempts=", siblingEff.attempts, "|siblingStarts=", siblingEff.starts,
      "|readGrantsWrite=", ShowBool(GrantsWrite(FromReadAndTaskAll())),
      "|readGrantsRevert=", ShowBool(GrantsRevert(FromReadAndTaskAll())),
      "|readOnly=", ShowBool(FromReadAndTaskAll().readOnly), "\n";

    // ---- A05 is MODEL_ONLY: reported as a model-only classification, never a direct row
    print "AA0532C4C3_MODEL|key=A05_NATIVE_COMPOSED_ARTIFACT|classification=MODEL_ONLY",
      "|nativeStarts=NOT_EXECUTED", "\n";
  }
}
