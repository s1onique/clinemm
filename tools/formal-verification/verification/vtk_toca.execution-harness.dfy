// ACT-CLINEMM-VTK-TOCA-01-C1 corrected-model execution harness (test-only).
include "vtk_toca.terminal-authority.dfy"

function FillReceipts(st: State, k: nat): State
  decreases k
{
  if k == 0 then st
  else FillReceipts(Next(st, RecordReceipt(k - 1)), k - 1)
}

function PhaseName(p: Phase): string {
  if p == Idle then "Idle" else if p == Streaming then "Streaming" else "Stalled"
}

function Flag(m: map<nat, Reservation>, id: nat): bool {
  if id in m then m[id].isProtected else false
}

method Row(id: string, st: State) {
  print id,
    "|safe=", Safety(st),
    "|gen=", st.gen,
    "|owner=", st.owner,
    "|phase=", PhaseName(st.phase),
    "|writer=", st.writer,
    "|held=", |st.held|,
    "|observed=", |st.observed|,
    "|settlements=", st.settlements,
    "|publishes=", st.publishes,
    "|epoch=", st.epoch,
    "|episode=", st.episodeConsumed,
    "|total=", st.totalConsumed,
    "|authorized=", st.authorized,
    "|completedScopes=", |st.completedScopes|,
    "|commits=", st.commits,
    "|containment=", |st.containmentReq|,
    "|reservations=", |st.reservations|,
    "|dispositions=", |st.dispositions|,
    "|receipts=", |st.receipts|,
    "|secondary=", |st.secondary|,
    "|deferrals=", |st.deferrals|,
    "|holds=", |HoldReasons(st)|,
    "|activeRun=", st.activeRun,
    "|pendingPrompt=", st.pendingPrompt,
    "|schedCont=", st.scheduledContinuation,
    "|runningBg=", st.runningBackgroundJob,
    "|heldSet=", st.held,
    "|observedSet=", st.observed,
    "|containmentSet=", st.containmentReq.Keys,
    "|dispositionsMap=", st.dispositions,
    "|deferralsSet=", st.deferrals,
    "|completedSet=", st.completedScopes,
    "|obOwnerMap=", st.obOwner,
    "|obPgidMap=", st.obPgid,
    "|publishedKeys=", st.publishedKeys,
    "\n";
}

method Main() {
  Row("C01-init", Init());
  Row("C02-stale-phase-after-successor", Run(Init(), [Admit(1), Admit(1), PhaseWrite(1, 7, 1, Stalled)]));
  Row("C03-stale-runend-after-successor", Run(Init(), [Admit(1), Admit(1), RunEnd(1, 1)]));
  Row("C04-valid-phase-write", Run(Init(), [Admit(1), PhaseWrite(1, 7, 1, Stalled)]));
  Row("C05-valid-run-end", Run(Init(), [Admit(1), RunEnd(1, 1)]));
  Row("C06-intervention-idempotent", Run(Init(), [
    Admit(1), PublishIntervention(1, 1, 0, 1), PublishIntervention(1, 1, 0, 1)]));
  Row("C07-handoff-settles", Run(Init(), [
    Admit(1), RegisterObligation(10, 5), SnapshotObserve(1, 10, 3), CommitHandoff(3, 10, 1)]));
  Row("C08-handoff-no-snapshot-refused", Run(Init(), [
    Admit(1), RegisterObligation(10, 5), CommitHandoff(3, 10, 1)]));
  Row("C09-handoff-foreign-owner-refused", Run(Init(), [
    Admit(1), RegisterObligation(10, 5), SnapshotObserve(1, 10, 3), CommitHandoff(3, 10, 2)]));
  Row("C10-containment-blocks-observe", Run(Init(), [
    Admit(1), RegisterObligation(20, 5), RecordReceipt(20), ContainmentFail(20), Observe(1, 20, 20)]));
  Row("C11-containment-blocks-completion", Run(Init(), [
    Admit(1), RegisterObligation(20, 5), RecordReceipt(20), ContainmentFail(20), Observe(1, 20, 20),
    RunEnd(1, 1), Authorize(1), Commit(1, 1)]));
  Row("C12-reconcile-then-discharge", Run(Init(), [
    Admit(1), RegisterObligation(20, 5), RecordReceipt(20), ContainmentFail(20),
    Reconcile(20, 1, 5), Observe(1, 20, 20)]));
  Row("C13-reconcile-forged-owner-refused", Run(Init(), [
    Admit(1), RegisterObligation(20, 5), ContainmentFail(20), Reconcile(20, 99, 5)]));
  Row("C14-reconcile-stale-pgid-refused", Run(Init(), [
    Admit(1), RegisterObligation(20, 5), ContainmentFail(20), Reconcile(20, 1, 7)]));
  Row("C15-distinct-scope-no-transfer", Run(Init(), [
    Admit(1), RegisterObligation(10, 5), RecordReceipt(10), Admit(2), Observe(2, 10, 10)]));
  Row("C16-same-owner-successor-settles", Run(Init(), [
    Admit(1), RegisterObligation(10, 5), RecordReceipt(10), Admit(1), Observe(1, 10, 10)]));
  Row("C17-old-auth-cannot-commit-new-gen", Run(Init(), [
    Admit(1), RunEnd(1, 1), Authorize(1), Admit(2), RunEnd(2, 2), Commit(2, 2)]));
  Row("C18-new-scope-completes", Run(Init(), [
    Admit(1), RunEnd(1, 1), Authorize(1), Commit(1, 1),
    Admit(2), RunEnd(2, 2), Authorize(2), Commit(2, 2)]));
  Row("C19-hold-activeRun", Run(Init(), [Admit(1)]));
  Row("C20-hold-pendingPrompt", Run(Init(), [Admit(1), RunEnd(1, 1), PromptEnqueued(1)]));
  Row("C21-hold-scheduledContinuation", Run(Init(), [Admit(1), RunEnd(1, 1), ContinuationScheduled(1)]));
  Row("C22-hold-backgroundJob", Run(Init(), [Admit(1), RunEnd(1, 1), BackgroundJobStarted(1)]));
  Row("C23-hold-terminalObservation", Run(Init(), [Admit(1), RunEnd(1, 1), RegisterObligation(10, 5)]));
  Row("C24-recovery-no-eligibility", Run(Init(), [Admit(1), RecoveryInstruction(1)]));
  Row("C25-recovery-eligible", Run(Init(), [Admit(1), StagnationDetected(1), RecoveryInstruction(1)]));
  Row("C26-new-run-budget", Run(Init(), [
    Admit(1), StagnationDetected(1), RecoveryInstruction(1), RecoveryInstruction(1),
    Admit(2), StagnationDetected(2), RecoveryInstruction(2)]));
  var fill := FillReceipts(Run(Init(), [Admit(1)]), 256);
  Row("C27-both-at-cap", fill);
  Row("C28-refused-disposition", Next(fill, RecordReceipt(501)));
  Row("C29-single-kind-disposition", Run(Init(), [
    Admit(1), RegisterObligation(502, 9), RecordReceipt(502), RetainUnretained(502)]));
  var pres := Run(Init(), [Reserve(9, 1, true), Reserve(9, 2, false), PressureEvict(1), PressureEvict(2)]);
  Row("C30-protected-pressure", pres);
  print "C30-flags|prot1=", Flag(pres.reservations, 1), "|has1=", (1 in pres.reservations),
        "|has2=", (2 in pres.reservations), "\n";
  Row("C31-release-wrong-owner", Run(Init(), [Reserve(1, 1, true), ReleaseAuthorized(2, 1)]));
  Row("C32-release-owner", Run(Init(), [Reserve(1, 1, true), ReleaseAuthorized(1, 1)]));
  Row("C33-multi-obligation-partial", Run(Init(), [
    Admit(1), RegisterObligation(10, 5), RegisterObligation(11, 6), RegisterObligation(12, 7),
    RecordReceipt(10), RecordReceipt(12), Observe(1, 10, 10)]));
  Row("C34-composed-trace", Run(Init(), [
    Admit(1),
    RegisterObligation(40, 5), RegisterObligation(41, 6),
    Reserve(9, 9, true),
    RecordReceipt(40),
    ContainmentFail(41),
    PressureEvict(9),
    StagnationDetected(1),
    RecoveryInstruction(1),
    PublishIntervention(1, 1, 0, 1),
    Admit(2),
    PublishIntervention(1, 1, 0, 1),
    Observe(2, 40, 40),
    RunEnd(2, 2),
    Authorize(2),
    Commit(2, 2)]));
}
// END-HARNESS
