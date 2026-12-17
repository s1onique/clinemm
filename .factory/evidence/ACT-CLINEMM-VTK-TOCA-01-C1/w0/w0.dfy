// C1 W0 disposible discriminator harness over the INCUMBENT model
include "vtk_toca.terminal-authority.dfy"

function FillReceipts(st: State, k: nat): State
  decreases k
{
  if k == 0 then st
  else FillReceipts(Next(st, RecordReceipt(k - 1)), k - 1)
}

method Row(id: string, st: State) {
  print id,
    "|safe=", Safety(st),
    "|gen=", st.gen,
    "|owner=", st.owner,
    "|phase=", (if st.phase == Idle then "Idle" else if st.phase == Streaming then "Streaming" else "Stalled"),
    "|writer=", st.writer,
    "|activeRun=", st.activeRun,
    "|pendingPrompt=", st.pendingPrompt,
    "|schedCont=", st.scheduledContinuation,
    "|runningBg=", st.runningBackgroundJob,
    "|holds=", |HoldReasons(st)|,
    "|held=", |st.held|,
    "|hasHeld10=", (10 in st.held),
    "|hasHeld20=", (20 in st.held),
    "|observed=", |st.observed|,
    "|hasObs10=", (10 in st.observed),
    "|settlements=", st.settlements,
    "|publishes=", st.publishes,
    "|hasKey7=", (7 in st.publishedKeys),
    "|hasKey1=", (1 in st.publishedKeys),
    "|hasKey2=", (2 in st.publishedKeys),
    "|epoch=", st.epoch,
    "|episode=", st.episodeConsumed,
    "|total=", st.totalConsumed,
    "|authorized=", st.authorized,
    "|completed=", st.completed,
    "|commits=", st.commits,
    "|containment=", |st.containment|,
    "|hasCont20=", (20 in st.containment),
    "|reservations=", |st.reservations|,
    "|hasRes1=", (1 in st.reservations),
    "|unretained=", |st.unretained|,
    "|hasUnr501=", (501 in st.unretained),
    "|refused=", |st.refused|,
    "|hasRef501=", (501 in st.refused),
    "|receipts=", |st.receipts|,
    "|secondary=", |st.secondary|,
    "|deferrals=", |st.deferrals|,
    "\n";
}

method Main() {
  // R01
  Row("R01a-sameowner-successor-phasewrite", Run(Init(), [Admit(1), Admit(1), PhaseWrite(7, 1, Stalled)]));
  Row("R01b-stale-sameowner-runend", Run(Init(), [Admit(1), Admit(1), RunEnd(1)]));
  // R02
  Row("R02a-snapshot-then-handoff", Run(Init(), [Admit(1), RegisterObligation(10), SnapshotObserve(1, 10, 3), CommitHandoff(3, 10)]));
  Row("R02b-handoff-no-snapshot", Run(Init(), [Admit(1), RegisterObligation(10), CommitHandoff(3, 10)]));
  Row("R02c-duplicate-handoff", Run(Init(), [Admit(1), RegisterObligation(10), SnapshotObserve(1, 10, 3), CommitHandoff(3, 10), CommitHandoff(3, 10)]));
  Row("R02d-mismatched-inv-handoff", Run(Init(), [Admit(1), RegisterObligation(10), SnapshotObserve(1, 10, 3), CommitHandoff(4, 10)]));
  Row("R02e-foreign-snapshot", Run(Init(), [Admit(1), RegisterObligation(10), SnapshotObserve(2, 10, 3), CommitHandoff(3, 10)]));
  Row("R02f-label-only-handoff-settles", Run(Init(), [Admit(1), RegisterObligation(10), SnapshotObserve(1, 10, 3), CommitHandoff(3, 10)]));
  // R03
  Row("R03a-observe-while-contains", Run(Init(), [Admit(1), RegisterObligation(20), RecordReceipt(20), ContainmentFail(20), Observe(1, 20, 20)]));
  Row("R03b-complete-with-containment", Run(Init(), [Admit(1), RegisterObligation(20), RecordReceipt(20), ContainmentFail(20), Observe(1, 20, 20), RunEnd(1), Authorize(1), Commit(1, 1)]));
  // R04
  Row("R04-self-asserted-owner-pgid-reconcile", Run(Init(), [Admit(1), RegisterObligation(20), ContainmentFail(20), Reconcile(20, 99, 99, 777, 777)]));
  // R05
  Row("R05-global-owner-reassigns-debt", Run(Init(), [Admit(1), RegisterObligation(10), RecordReceipt(10), Admit(2), Observe(2, 10, 10)]));
  // R06
  Row("R06a-old-authorization-survives-admit", Run(Init(), [Admit(1), RunEnd(1), Authorize(1), Admit(2), RunEnd(2), Commit(2, 2)]));
  Row("R06b-global-completion-latch-blocks-new-scope", Run(Init(), [Admit(1), RunEnd(1), Authorize(1), Commit(1, 1), Admit(2), RunEnd(2), Authorize(2), Commit(2, 2)]));
  // R07 — fields stay false under a rich trace
  Row("R07-holdfields-stay-false", Run(Init(), [Admit(1), RegisterObligation(10), RunEnd(1), RecoveryInstruction(1), Admit(2)]));
  // R08
  Row("R08a-two-keys-same-canonical-tuple", Run(Init(), [Admit(1), PublishIntervention(1, 1, 1, 0, 1), PublishIntervention(2, 1, 1, 0, 1)]));
  Row("R08b-repeated-key-new-episode-suppressed", Run(Init(), [Admit(1), PublishIntervention(7, 1, 1, 0, 1), RegisterObligation(10), RecordReceipt(10), Observe(1, 10, 10), PublishIntervention(7, 1, 1, 1, 2)]));
  // R09
  Row("R09a-recovery-on-empty-held", Run(Init(), [Admit(1), RecoveryInstruction(1)]));
  Row("R09b-absolute-exhaustion-crosses-new-run", Run(Init(), [
    Admit(1), RegisterObligation(10), RecordReceipt(10),
    RecoveryInstruction(1), RecoveryInstruction(1), Observe(1, 10, 10),
    RegisterObligation(11), RecordReceipt(11),
    RecoveryInstruction(1), RecoveryInstruction(1), Observe(1, 11, 11),
    Admit(2), RecoveryInstruction(2)
  ]));
  // R10
  var fill := FillReceipts(Run(Init(), [Admit(1)]), 256);
  Row("R10a-receipts-with-no-obligations", fill);
  var both := FillReceipts(Run(Init(), [Admit(1)]), 256);
  Row("R10b-refused-under-pressure", Next(both, RecordReceipt(501)));
  Row("R10c-redelivery-same-job", Run(Init(), [
    Admit(1), RegisterObligation(501),
    // pressure both stores with unrelated receipts
    Reserve(9, true)
  ]));
  Row("R10d-bothfull-refused-then-observe-refused", Run(Init(), [
    Admit(1), RegisterObligation(501)
  ]));
  // Directly build both-full state then act on job 501
  var both2 := FillReceipts(Run(Init(), [Admit(1)]), 256);
  var refused1 := Next(both2, RecordReceipt(501));
  Row("R10e-refused-501", refused1);
  var redeliver := Next(refused1, RecordReceipt(501));
  Row("R10f-redeliver-501", redeliver);
  var unr := Next(refused1, RetainUnretained(501));
  Row("R10g-unretained-501-after-refused", unr);
  var reg501 := Next(refused1, RegisterObligation(501));
  Row("R10h-observe-refused-501", Next(reg501, Observe(1, 501, 501)));
  Row("R10i-protected-release-no-auth", Run(Init(), [Reserve(1, true), ReleaseAuthorized(1)]));
  // R07 enumeration: apply each event kind to representative state and show flags
  var base := Run(Init(), [Admit(1)]);
  Row("R07-after-admit", base);
}
