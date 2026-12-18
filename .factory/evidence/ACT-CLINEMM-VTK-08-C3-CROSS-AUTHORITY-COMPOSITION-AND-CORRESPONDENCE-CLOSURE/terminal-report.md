# ACT-CLINEMM-VTK-08-C3 — Terminal report

ACT_ID=ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE
ENTRY_HEAD=abdea57bef8b8e1bd8f3975eacd68e936ad3d2b7
ENTRY_TREE=ebbaf457000f5e488510e04251818c478af96702
C2_REUSE=C2 evidence root read immutably; C2 model vtk08c2.mandatory-work-authority.dfy and
  C1 model vtk08c1.terminal-success-admission.dfy preserved untouched; C2 recorder
  apps/vscode/src/sdk/__tests__/vtk08c2.mandatory-work-authority.discriminator.test.ts
  conserved as DIRECT-GATE COMPONENT evidence only (no runtime consumer / no commit)
QUALIFICATION_SUBJECT_HEAD=cdf550e3fbdbc99640fae5da1042db0bca85397b
QUALIFICATION_SUBJECT_TREE=84a8e8a873b8e171aed95b41ab0201410de36760
FINAL_HEAD=evidence-only closure commit succeeding cdf550e3f (see `git log -1`)
FINAL_TREE=see closure commit tree

TERMINAL_DISPOSITION=D2 — VTK08_BOUNDED_FORMAL_QUALIFICATION_PARTIAL

ASSURANCE:
  A05 composed witness (A05-W / A05-O / A05-Autonomy): SYNTHETIC_REAL /
    REAL_PRODUCTION_SEAM, offline, NOT LIVE, observed real decision + effect in
    one shared fixture.
  Formal model T01–T08: STRUCTURAL (abstract Dafny, 72 verified / 0 errors), premises
    discharged by source freeze invariant + A05 witness, NOT by the model.
  CP roster: PARTIAL (CP01/CP02/CP03/CP05/CP06/CP07/CP11-partial executed at the real
    composed seam; CP04/CP08/CP09/CP10/CP12 NOT_EXECUTED in this ACT).
  M roster M01–M08: NOT_EXECUTED (no runtime mutation fixtures run; model-level
    reasoning only, which the ACT explicitly says cannot substitute real mapping).
  Canonical qualifier registration: NOT_ESTABLISHED.
  V3 NOT claimed.

A05_WORK_FIRST=EXECUTED (real seam): mandatory child (`mandatory-child`, `exists:` artifact
  absent) + real required observation (`job-a05w`) outstanding for the same task;
  attempt through the REAL AgentRuntime consumed the REAL taskWorkLedgerCompletionGate
  -> HELD (hold text containing "TASK WORK LEDGER" delivered on the next model
  request; run status not "completed"). After real qualification
  (`verifyItem(mandatory-child)`, `verifyItem(root)`) upstream RELEASED (status
  "completed"). Downstream real deferred barrier with the real compiled Elm
  completion-authority kernel: `submit_and_exit` candidate while the observation was
  outstanding -> completionCommits 0, phase not "completed". Through the real
  settlement `consumeNonNotifyTerminalObservation(job-a05w)` + `notifyAgentTurnDone`
  -> completionCommits 1, phase "completed".
A05_OBSERVATION_FIRST=EXECUTED (real seam): observation settled first while the mandatory
  child remained outstanding -> real runtime still HELD (upstream withholds); after
  qualification upstream released (status "completed") and the downstream real path
  committed once, phase "completed".
AUTONOMOUS_WORK=
  pendingPromptAuthorityUnknown=true  -> downstream REFUSED (0 commits, phase not completed)
  pendingPromptsKnown>0               -> downstream REFUSED (0 commits, phase not completed)
  activeNotifyCount>0                 -> downstream REFUSED (0 commits, phase not completed)
  cleared matched control             -> downstream ADMITTED (1 commit, phase completed)
  perJobOutstandingNotifyWork         -> NOT separately injected at runtime (requires a
    launched background-job id from messageTranslatorState.getLaunchedBackgroundJobIds());
    exercised in the model only (T07_autonomous_per_job_holds); classified NOT_EXECUTED
    at runtime.
HANDOFF_H01_H02_H03_H04=
  H01 = PARTIAL-POSITIVE: within the A05 fixture the upstream release and the downstream
    eligible commit occur for the same SESSION_ID/TASK_ID candidate with the real
    candidate/marker identity; identity is composed inside one fixture, not by
    chronology alone. UNAVAILABLE_FROM_TRACE: no separate cross-epoch/epoch-key field
    is exposed at this seam, so linkage is at session/task/candidate granularity.
  H02 = SOURCE-BACKED EXCLUSION, not executed: the authoritative terminal ledger is
    frozen (apps/vscode/elm/task-work-ledger/src/Transition.elm:289
    `TerminalLedgerFrozen`; apps/vscode/src/sdk/task-work-ledger/session-host.ts:2412
    refuses re-evaluation of a terminal completed ledger as `terminal_ledger_frozen`).
    Legitimate post-release registration/reopening of mandatory work is refused by the
    authoritative ledger; no such transition was executed, so no runtime refusal
    capture was produced in this ACT.
  H03 = NOT_EXECUTED (no post-release qualification-invalidation sequence run; producer
    policy reason recorded in the model side as the freeze + per-obligation Q model).
  H04 = NOT_EXECUTED as a dedicated negative; positive legitimate matched path shown in
    A05; no global cross-epoch theorem claimed.
RELEASE_COMMIT_INVARIANT=CONDITIONAL, source-backed: the mandatory domain is conserved
  from release to commit by the real terminal-ledger freeze invariant
  (Transition.elm:289; session-host.ts:2412), not by a re-check inside the deferred
  barrier. The model encodes this as `T08_freeze_conserves_B_TWL` and
  `T08_barrier_alone_does_not_exclude_mandatory` (the barrier does NOT read TWL mandatory
  work; exclusion is upstream-only via the gate + correlation).
FIRST_AUTHORITATIVE_CONTRADICTION=none observed within the bounded deferred scope.

DOMAIN_AND_EXCLUSIONS=
  Modelled/qualified: the DEFERRED completion path with an enabled TWL profile, real
  AgentRuntime consuming taskWorkLedgerCompletionGate, and the real
  SdkSessionEventCoordinator deferred barrier + compiled Elm completion-authority kernel.
  Excluded and separately classified: the immediate `turn_complete` commit path
  (not covered by any deferred-only theorem); global cardinality / cross-epoch fencing
  (VTK-CA / VTK-09); arbitrary scheduling liveness; live operation.

FORMAL_THEOREMS=all of T01–T08 PROVED in
  `tools/formal-verification/verification/vtk08c3.cross-authority-composition.dfy`
  (Dafny 4.11.0, 72 verified / 0 errors; log logs/c3-model-verify.log): T01 mandatory
  safety + controls; T02 qualification validity (wrong subject/oracle/stale contract);
  T03 observation receipt-vs-settlement + count OR list OR unavailable guard; T04
  domain independence + both clearing orders; T05 optional work not invented as
  blocker; T06 candidate identity preserved, invalid rejected; T07 precedence,
  autonomous disjuncts, Elm hold/failure, final containment revalidation; T08 bounded
  cross-time composition with the freeze premise + both clearing orders. C2 P0/P1
  corrections implemented (all 4 autonomous disjuncts; observation guard at BOTH
  actual authorities; distinct snapshots s_u/s_d linked by Handoff; M vs Q separated).
  Premises are NOT proved by Dafny alone — they are discharged by the source freeze
  invariant and the A05 real-seam witness.

CORRESPONDENCE=
  CP01 satisfied by A05-O/A05-W final eligible commit (matched session/task/candidate).
  CP02 satisfied by A05-W/A05-O upstream runtime refusal (real runtime, not direct gate).
  CP03 satisfied by A05-W/A05-O post-qualification release via the same real caller.
  CP04 NOT_EXECUTED in this ACT (C2 A03 covers missing-artifact only; wrong oracle/
       subject/stale handled structurally in T02 only).
  CP05 satisfied by A05-W downstream hold with observation outstanding.
  CP06 PARTIAL: real settlement via consumeNonNotifyTerminalObservation changed the
       decision; receipt-vs-settlement separation asserted structurally in the model.
  CP07 satisfied by both clearing orders (A05-W work-first, A05-O observation-first).
  CP08 NOT_EXECUTED at runtime (multiple required IDs / partial + duplicate settlement).
  CP09 NOT_EXECUTED at runtime (optional/unrelated obligations) — model T05 only.
  CP10 PARTIAL: real held candidate + continuation reevaluation occurred in A05;
       dedicated invalid-path-then-success case NOT_EXECUTED.
  CP11 PARTIAL: three autonomous-work disjuncts + cleared control executed at the real
       downstream seam; owner-running / per-job suppress / competing blockers
       NOT_EXECUTED at runtime (model T07 only).
  CP12 PARTIAL: positive matched handoff shown in A05; H02/H03/H04 negatives NOT_EXECUTED;
       no global cardinality claim.

MUTATIONS=M01–M08 NOT_EXECUTED at runtime (no isolated mutant fixtures run in this ACT).
  No mutant was claimed killed. Model-internal lemma structure may support later mutation
  targets, but a modeling-only challenge does not substitute the real mapping challenges
  the ACT requires (M01–M08 remain open).

GATES=
  G01 PASS (repository hygiene): 19221 tracked paths, 0 ephemeral root fixtures; log
      logs/g01-repository-hygiene.log; committed-subject recheck in
      logs/g01-repository-hygiene-committed-subject.log (HEAD cdf550e3f, 19231 tracked
      files, protected stash SEP01-baseline-vscode present, clean worktree).
  G02 PASS (canonical extension check-types: protos + tsc + compat + webview, exit 0);
      log logs/g02-extension-check-types.log.
  G03 PARTIAL: A05 witness re-run on the EXACT committed subject cdf550e3f -> 3 passed,
      exit 0 (logs/g03-a05-composed-witness-committed-subject.log). Incumbent
      predecessor regressions / incumbent kernels NOT re-run in this ACT.
  G04 PARTIAL: corrected contract + authority-map delta written (corrected-contract.md,
      authority-map-delta.md); release-to-commit mapping documented with the freeze
      premise; no missing load-bearing assumption identified within scope.
  G05 PARTIAL: model proved (72 verified / 0 errors), premises discharged by source + A05;
      no canonical diagnostic receipt.
  G06 PARTIAL: A05 subset executed on the exact committed subject; CP04/08/09/10/12
      not executed.
  G07 NOT_EXECUTED.
  G08 NOT_EXECUTED (no canonical registration / fail-closed receipt control).
  G09 NOT_EXECUTED (no canonical qualification on the exact subject; manifest.sha256
      recorded for the artifacts that exist).

CANONICAL_QUALIFIER=NOT_ESTABLISHED. tools/formal-verification/qualify.sh -> gate/vtk-qualify.ts
  was not bound to this composite subject in this ACT; the incumbent interface sources a
  single model/kernel subject and does not source-link the composed upstream-gate +
  runtime-consumer + deferred-barrier subject. No parallel qualifier and no default
  gate-engine extension were added (forbidden).

MANDATORY_EXECUTABLE_REGISTRATION=root (semantic attestation) + children
  `repository-hygiene` and `extension-typecheck` (executable_verification, host-verified)
  registered in the task work ledger for this ACT.
MANDATORY_VERIFIED_RECEIPTS=repository-hygiene and extension-typecheck host verification
  requested against the committed working copy; root settled by bounded semantic
  attestation (NOT host-verified executable receipts for VTK-08-C3-specific qualification).
MANDATORY_OUTSTANDING=no ACT-specific executable work items were registered for the CP/M/
  canonical rosters (the trusted capability population is restricted; this ACT does not
  expand the runtime catalog). Those remain the open gap.

ROOT_ATTESTATION=bounded semantic attestation only; it is NOT a host-verified executable
  receipt and does NOT establish VTK-08-C3 V3 qualification.

PRODUCTION_SOURCE_DELTA=0 (no runtime/Elm/TS policy, no task-work-ledger catalog, no
  gate-engine change; added files are test-only harness, a Dafny model and evidence).
PRODUCTION_SEMANTIC_DELTA=0.

EVIDENCE_MANIFEST=.factory/evidence/ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE/manifest.sha256
MANIFEST_SHA256=745a4001ba5e62b6c53b1d008c4f507571452bbd1f1060e8f3fee7c22b3332bf
PROTECTED_STASHES=2419b000f533af247bce3457bbfa29118e96eb35 (SEP01-baseline-vscode) present,
  untouched (`git stash list` -> stash@{0}: On main: SEP01-baseline-vscode).
WORKTREE=clean at subject cdf550e3f (this evidence-only closure commit follows).

GLOBAL_CARDINALITY=NOT_ESTABLISHED_BY_THIS_ACT
LIVE_QUALIFICATION=NOT_EXECUTED
DOGFOOD=INDEPENDENT

FIRST_UNESTABLISHED_BOUNDARY=The frozen CP/M rosters are incomplete (CP04, CP08, CP09,
  CP10-negative, CP12-negatives, M01–M08 not executed) and the canonical qualifier binding
  for this composite subject is not established, so V3 (D1) cannot be claimed. Strongest
  established local authority: bounded V2 — real composed upstream-gate + runtime-consumer
  + deferred-barrier + real commit witness (A05) agreeing with a 72-verified corrected model
  under a source-backed freeze premise; hygiene + full extension typecheck PASS on the
  committed subject.

REOPEN_CONDITION=Register the remaining CP/M obligations executable (multiple required
  observation IDs + partial/duplicate settlement, optional/unrelated obligations,
  qualification-invalidation freshness, dedicated correlation negatives, and isolated
  mutant fixtures M01–M08), then bind a source-linked canonical qualifier receipt for the
  composite subject via the incumbent qualifier and re-run G07–G09 on the exact committed
  subject. Until then parent VTK-08 stays at bounded partial, not CLOSED at V3.
