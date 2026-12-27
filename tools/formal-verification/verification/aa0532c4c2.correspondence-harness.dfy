/**
 * ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01
 * W4 — compiled executable correspondence harness (oracle).
 *
 * Every row below is COMPUTED by the verified relation in
 * `aa0532c4c2.w02-residual-composition.dfy`; no observed outcome is injected and no
 * expected string is copied from a witness run.
 * Run: `dafny run --target:py aa0532c4c2.correspondence-harness.dfy`.
 */
include "aa0532c4c2.w02-residual-composition.dfy"

module AA0532C4C2Harness {

  import opened AA0532C4C2W02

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

  method Main() {
    var o := OwnerId("session-aa0532c4c2", "task-aa0532c4c2");
    var stranger := Present(OwnerId("session-foreign", "task-foreign"));
    var owner := Present(o);
    var retainedB := JobRecord("jobB", "B-OUT", "B-ERR", JCancelled);
    var evictedReceipt := Receipt("jobA", o, JCancelled, 0);

    // ---- the fixture world: jobA evicted with a compact receipt, jobB retained, cap = 1
    var w := World([retainedB], 1, [evictedReceipt], 2, 2, 0);
    var wNoReceipt := World([retainedB], 1, [], 2, 2, 0);

    // ---- M01 owner propagation (identity, not backfill)
    print "AA0532C4C2_MODEL|key=M01_OWNER_PROPAGATION|owner=",
      ShowOwner(ResolveOwner(ProvRecorded(o), OwnerId("unused", "unused"))),
      "|ownerBackfilled=", ShowBool(ResolveOwner(ProvAbsent, o) != Absent),
      "|ownerJoin=", if SameOwner(ReceiptOwnerOf(w, "jobA"), owner) then "matched" else "refused",
      "|starts=", ObserveEffect(w, "jobA", owner).starts, "\n";

    // ---- M02 retained content and bounded eviction
    print "AA0532C4C2_MODEL|key=M02_RETAINED_CONTENT|preEvictionNonempty=",
      ShowBool(RetainedStdout(retainedB) != ""),
      "|evictedCountAfterCap=", |BoundedAppend([JobRecord("jobA", "A-OUT", "A-ERR", JCancelled)], retainedB, 1)|,
      "|retainedAfterCap=", if RetainedJob(World(BoundedAppend([JobRecord("jobA", "A-OUT", "A-ERR", JCancelled)], retainedB, 1), 1, [], 2, 2, 0), "jobB") then "jobB" else "none",
      "|oldestEvicted=", ShowBool(RetainedJob(World(BoundedAppend([JobRecord("jobA", "A-OUT", "A-ERR", JCancelled)], retainedB, 1), 1, [], 2, 2, 0), "jobA") == false),
      "\n";

    // ---- M03 foreign-first: refusal WHILE the receipt is present, nothing consumed
    print "AA0532C4C2_MODEL|key=M03_FOREIGN_FIRST|receiptPresent=", ShowBool(HasReceipt(w, "jobA")),
      "|decision=", ShowObs(Observe(w, "jobA", stranger)),
      "|consumedByForeign=", ShowBool(ObserveEffect(w, "jobA", stranger).consumed),
      "|starts=", ObserveEffect(w, "jobA", stranger).starts, "\n";

    // ---- M04 rightful receipt: matched owner drains the present receipt, no payload
    var payload := EvictedObservationPayload("evicted-A-out", "evicted-A-err");
    print "AA0532C4C2_MODEL|key=M04_RIGHTFUL_RECEIPT|receiptPresent=", ShowBool(HasReceipt(w, "jobA")),
      "|decision=", ShowObs(Observe(w, "jobA", owner)),
      "|consumed=", ShowBool(ObserveEffect(w, "jobA", owner).consumed),
      "|payloadEmpty=", ShowBool(payload.stdout == "" && payload.stderr == ""),
      "|outputRetained=", ShowBool(payload.outputRetained),
      "|fabricated=", ShowBool(ObserveEffect(w, "jobA", owner).fabricatedPayload),
      "|starts=", ObserveEffect(w, "jobA", owner).starts, "\n";

    // ---- M05 absent receipt / missing provenance
    print "AA0532C4C2_MODEL|key=M05_ABSENT_RECEIPT|decision=", ShowObs(Observe(wNoReceipt, "jobA", owner)),
      "|receiptPresent=", ShowBool(HasReceipt(wNoReceipt, "jobA")),
      "|starts=", ObserveEffect(wNoReceipt, "jobA", owner).starts, "\n";

    var orphan := World([retainedB], 1, [], 1, 1, 0);
    print "AA0532C4C2_MODEL|key=M05_MISSING_OWNER_PROVENANCE|owner=", ShowOwner(ResolveOwner(ProvAbsent, o)),
      "|receiptCreated=", ShowBool(HasReceipt(orphan, "job-orphan")),
      "|decision=", ShowObs(Observe(orphan, "job-orphan", owner)),
      "|starts=", ObserveEffect(orphan, "job-orphan", owner).starts, "\n";

    // ---- M06 repeated observation of a retained terminal job
    print "AA0532C4C2_MODEL|key=M06_REPEAT_STATUS|decision=", ShowObs(Observe(w, "jobB", owner)),
      "|repeatedEqual=", ShowBool(ObserveTwice(w, "jobB", owner) == Observe(w, "jobB", owner)),
      "|consumed=", ShowBool(ObserveEffect(w, "jobB", owner).consumed),
      "|starts=", ObserveEffect(w, "jobB", owner).starts, "\n";
  }
}
