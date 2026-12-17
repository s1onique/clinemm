// ACT-CLINEMM-VTK-TOCA-01 — TEST-ONLY EXECUTION HARNESS over the verified model.
//
// It PROVES NOTHING: it `include`s the unchanged verified model
// (vtk_toca.terminal-authority.dfy, byte-for-byte conserved), executes the
// model's own executable functions on a deterministic roster and prints
// machine-readable rows. There is no hand-written clone of the transition
// system here and no theorem family is added; every value printed is computed
// by the compiled verified model.
//
// The gate `vtk_toca.formal-verify.ts` copies model + harness into a disposable
// directory, builds with `dafny build --target:js`, executes the artifact and
// compares the rows against an INDEPENDENT expected map held in the gate.
include "vtk_toca.terminal-authority.dfy"

function Flag(m: map<nat, bool>, id: nat): bool {
  if id in m then m[id] else false
}

function FillReceipts(st: State, k: nat): State
  decreases k
{
  if k == 0 then st
  else FillReceipts(Next(st, RecordReceipt(k - 1)), k - 1)
}

method Row(id: string, st: State) {
  print id,
    "|safe=", Safety(st),
    "|held=", |st.held|,
    "|observed=", |st.observed|,
    "|settlements=", st.settlements,
    "|publishes=", st.publishes,
    "|gen=", st.gen,
    "|owner=", st.owner,
    "|epoch=", st.epoch,
    "|episode=", st.episodeConsumed,
    "|total=", st.totalConsumed,
    "|authorized=", st.authorized,
    "|completed=", st.completed,
    "|commits=", st.commits,
    "|containment=", |st.containment|,
    "|reservations=", |st.reservations|,
    "|unretained=", |st.unretained|,
    "|refused=", |st.refused|,
    "|receipts=", |st.receipts|,
    "|secondary=", |st.secondary|,
    "\n";
}

method Main() {
  Row("H01-init", Init());

  // T01 — stale predecessor refused; duplicate publication idempotent
  Row("H02-valid-intervention", Run(Init(), [
    Admit(1),
    PublishIntervention(7, 1, 1, 0, 1),
    PublishIntervention(7, 1, 1, 0, 1)
  ]));
  Row("H03-stale-after-successor", Run(Init(), [
    Admit(1),
    PublishIntervention(7, 1, 1, 0, 1),
    Admit(2),
    PublishIntervention(8, 1, 1, 0, 1)
  ]));
  Row("H04-foreign-phase-write", Run(Init(), [
    Admit(1),
    PhaseWrite(9, 1, Stalled),
    PhaseWrite(9, 2, Stalled)
  ]));

  // T02 / T08 — bounded recovery and fresh entitlement after genuine progress
  Row("H05-recovery-bounded", Run(Init(), [
    Admit(1),
    RecoveryInstruction(1),
    RecoveryInstruction(1),
    RecoveryInstruction(1),
    RecoveryInstruction(1),
    RecoveryInstruction(1)
  ]));
  Row("H06-fresh-entitlement", Run(Init(), [
    Admit(1), RegisterObligation(10), RecordReceipt(10),
    RecoveryInstruction(1), RecoveryInstruction(1),
    Observe(1, 10, 10),
    RecoveryInstruction(1)
  ]));

  // T04 / T05 — settlement conservation, missing/unretained evidence, snapshot deferral
  Row("H07-missing-evidence", Run(Init(), [
    Admit(1), RegisterObligation(10), Observe(1, 10, 10)
  ]));
  Row("H08-multi-obligation-partial", Run(Init(), [
    Admit(1), RegisterObligation(10), RegisterObligation(11), RegisterObligation(12),
    RecordReceipt(10), RecordReceipt(12),
    Observe(1, 10, 10)
  ]));
  Row("H09-foreign-settlement", Run(Init(), [
    Admit(1), RegisterObligation(10), RecordReceipt(10),
    Observe(2, 10, 10),
    Observe(1, 10, 10)
  ]));
  Row("H10-snapshot-deferred", Run(Init(), [
    Admit(1), RegisterObligation(10),
    SnapshotObserve(1, 10, 3),
    CommitHandoff(3, 10),
    CommitHandoff(3, 10)
  ]));

  // bounded stores: 128 primary -> 128 secondary -> refused
  var fullPrimary := FillReceipts(Init(), 128);
  Row("H11-primary-at-cap", Next(fullPrimary, RecordReceipt(500)));
  var bothFull := FillReceipts(Init(), 256);
  Row("H12-both-at-cap", bothFull);
  Row("H13-refused", Next(bothFull, RecordReceipt(501)));

  // T06 — protected reservation survives pressure
  var res := Run(Init(), [
    Reserve(1, true), Reserve(2, false),
    PressureEvict(1), PressureEvict(2)
  ]);
  Row("H14-reservations", res);
  print "H14-flags|prot1=", Flag(res.reservations, 1), "|has1=", (1 in res.reservations),
        "|has2=", (2 in res.reservations), "\n";

  // T07 — containment disposition / reconciliation / later discharge
  Row("H15-containment-reconciled", Run(Init(), [
    Admit(1), RegisterObligation(20), RecordReceipt(20),
    ContainmentFail(20),
    Reconcile(20, 1, 1, 5, 5),
    Observe(1, 20, 20)
  ]));
  Row("H16-containment-foreign-owner", Run(Init(), [
    Admit(1), RegisterObligation(20),
    ContainmentFail(20),
    Reconcile(20, 2, 1, 5, 5)
  ]));
  Row("H17-containment-stale-pgid", Run(Init(), [
    Admit(1), RegisterObligation(20),
    ContainmentFail(20),
    Reconcile(20, 1, 1, 7, 5)
  ]));

  // T09 — completion authorization and commit handoff
  Row("H18-completion-authorized", Run(Init(), [
    Admit(1), RunEnd(1),
    Authorize(1), Commit(1, 1)
  ]));
  Row("H19-completion-blocked-by-hold", Run(Init(), [
    Admit(1), RegisterObligation(30), RunEnd(1),
    Authorize(1), Commit(1, 1)
  ]));
  Row("H20-completion-blocked-by-run", Run(Init(), [
    Admit(1), Authorize(1), Commit(1, 1)
  ]));
  Row("H21-stale-commit-refused", Run(Init(), [
    Admit(1), RunEnd(1), Authorize(1),
    Commit(1, 0)
  ]));

  // composed trace — owner change, pressure, receipt, containment, recovery,
  // duplicate and reordered events (T10 non-vacuity)
  Row("H22-composed-trace", Run(Init(), [
    Admit(1),
    RegisterObligation(40), RegisterObligation(41),
    Reserve(9, true),
    RecordReceipt(40),
    ContainmentFail(41),
    PressureEvict(9),
    RecoveryInstruction(1),
    PublishIntervention(70, 1, 1, 0, 1),
    Admit(2),
    PublishIntervention(71, 1, 1, 0, 1),
    Observe(2, 40, 40),
    RunEnd(2),
    Authorize(2),
    Commit(2, 2)
  ]));
}
