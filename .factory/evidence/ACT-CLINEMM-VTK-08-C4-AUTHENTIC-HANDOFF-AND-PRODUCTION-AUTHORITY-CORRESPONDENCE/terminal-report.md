# ACT-CLINEMM-VTK-08-C4 — Terminal report

ACT_ID=ACT-CLINEMM-VTK-08-C4-AUTHENTIC-HANDOFF-AND-PRODUCTION-AUTHORITY-CORRESPONDENCE
ENTRY_HEAD=731a79582a342c61c1ace63061f35ade8e964411
ENTRY_TREE=19c660618d20b8f930240572a33b651b2a7456d3
C3_REUSE=C3 evidence root (.factory/evidence/ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE/) read immutably; C3 model tools/formal-verification/verification/vtk08c3.cross-authority-composition.dfy (72 verified) preserved untouched; C3 component witness apps/vscode/src/sdk/__tests__/vtk08c3.cross-authority.composition.witness.test.ts preserved and re-run (3/3 PASS) as component evidence ONLY.
QUALIFICATION_SUBJECT_HEAD=8a62d79b37bff37fdb83292e0dd53a09c65c3cbd
QUALIFICATION_SUBJECT_TREE=a7bbd636d034b8f482593fdabfb359a9f0cce2bc
FINAL_HEAD=see the evidence closure commit succeeding 8a62d79b3 (`git log -1`)
FINAL_TREE=see the evidence closure commit tree

C4_DISPOSITION=C4-D1 AUTHENTIC_HANDOFF_AND_PRODUCTION_AUTHORITY_CORRESPONDENCE_ESTABLISHED (local executable correspondence result; NOT a V3 claim)
PARENT_VTK08_DISPOSITION=D2 — bounded partial (V3 NOT claimed; full T/CP/M/G roster and canonical qualifier registration remain open)

C4 workflow commits (production source delta 0 throughout):
  c8b7ce857 W1 authentic handoff witness (HJ01/HJ02/HJ03/OP04)
  89fca1c9f W2 selected consumption authority (OP04/OP04b)
  aadaf0194 W2 shared observation provider + OP01/OP02/OP03
  0059e003c W3 terminal-ledger freeze F01/F02/F03
  8a62d79b3 typecheck-clean completion tool construction + valid terminal-state vocabulary
  (this ACT touched ONLY the new witness test file; no production file changed)

HJ01_HJ02_HJ03=
  HJ01 BLOCKED = PASS. Real TWL root with a mandatory child outstanding; the real runtime called the terminal completion tool; the production completion gate HELD; the hold text was delivered as the runtime's own continuation (next model request contained "TASK WORK LEDGER"); the run ended in the runtime's own non-success terminal disposition (status "failed" after maxIterations, adapter event `error`); no `done:completed` was delivered; 0 completion commits; phase != completed.
  HJ02 ELIGIBLE = PASS. After REAL qualification (artifact written; verifyItem child + root committed; mandatoryOutstanding []) the gate RELEASED; runtime status "completed"; the runtime's OWN events (content_start/content_end submit_and_exit + done:completed) were translated by the production RuntimeEventAdapter and delivered unchanged; the coordinator committed at writer `session-event-turn-complete-completed` (1 commit, phase "completed").
  HJ03 CAUSAL NEGATIVE = PASS. The same authentic completed-run events delivered at the real coordinator ingress under a MISMATCHED session identity cannot authorize this session's completion (0 commits, phase != completed).
  NO SYNTHETIC SUCCESS EVENT: nothing in the witness constructs content_start/content_end/done.

PRODUCTION_SELECTED_CONSUMPTION_AUTHORITY=
  `BackgroundNotifyCoordinator` constructed with NO `consumeTerminalAuthority` override -> background-notify-coordinator.ts:6834 selects `defaultElmAuthority` -> `invokeElmForConsumeDecision` (compiled Elm `background-notify-authority` kernel; the kernel compiled during the runs). Real decisions observed through the incumbent `recordNotifyDecision` audit sink (OP04b: decision `drained` with matching sessionId/taskId; `no_marker` for an unmatched job; an invalid terminal state produced `terminal_state_rejected:unknown_terminal_state`). The authority callback was never replaced.

SHARED_OBSERVATION_PROVIDER=
  ONE `BackgroundNotifyCoordinator` instance is the single registry. Upstream registration via `setOutstandingTerminalObservationProvider` (SdkController.ts:2453-2462 closure shape) and the downstream providers `getUnconsumedOwnedTerminalResultCount` / `getUnconsumedOwnedTerminalJobIds` (SdkController.ts:3939-3962 shape) resolve against that instance for the same (SESSION-VTK08C4-HJ, TASK-VTK08C4-HJ) owner triple.

OP01_OP02_OP03_OP04=
  OP01 WORK-FIRST = PASS. Hold on mandatory work; after qualification the SAME upstream provider still HELD and the gate text named the outstanding job `job-vtk08c4-op01`; real settlement then released it and the authentic completion committed (1 commit).
  OP02 OBSERVATION-FIRST = PASS. Settling the observation first (upstream provider []) still refused while mandatory work was outstanding; after qualification the authentic completion committed.
  OP03 GENUINE DEFERRED = PASS. Upstream released (root verified); the real runtime completed with no observation outstanding at the gate consult; the owned observation `job-vtk08c4-op03` became outstanding BEFORE the downstream commit; delivering the runtime's OWN events produced 0 commits (deferred barrier); real settlement fired the production drain trigger (onOwnedTerminalSetDrained, SdkController.ts:2353-2362 -> reevaluateDeferredCompletionBarrier) and the commit landed at `completed:session-event-turn-complete-completed`.
  OP04 SELECTED AUTHORITY = PASS. A result receipt alone does NOT settle the required observation (receipt "recorded", list ["job-vtk08c4-op04"], count 1); wrong-identity settlement clears nothing; matched settlement clears exactly the identity (list [], count 0).

F01_F02_F03=
  F01 = PASS. Terminal disposition reached through the production completion gate; a legitimate new mandatory registration via the real transition API was REFUSED with `terminal_ledger_frozen`; revision and mandatory set unchanged; no new item. Positive control on a genuinely NONTERMINAL ledger accepted the same operation.
  F02 = PASS. `invalidateItemQualificationEvidence` and `verifyItem` on the terminal ledger were both REFUSED with `terminal_ledger_frozen`; removing the EXTERNAL artifact did not change the ledger revision and did not re-open it — the freeze is a LEDGER-RECORD freeze, distinct from external artifact/oracle validity.
  F03 = PASS. The frozen ledger identity (sessionId SESSION-VTK08C4-HJ, taskId TASK-VTK08C4-HJ) is the identity under which the authentic completion committed.

FREEZE_PREMISES=
  DISCHARGED: terminal freeze refusal; refusal conserves revision and mandatory set; the terminal disposition is reachable only through the production completion gate; the freeze is record-scoped.
  CONDITIONAL: C3 `T08_freeze_conserves_B_TWL` (`s_d.mandatory == s_u.mandatory`, `s_d.evidence == s_u.evidence`) should be restated over the frozen LEDGER record, not over external subject/oracle validity. The C3 Dafny model was not modified (no new proof run).
  UNESTABLISHED: a cross-epoch global theorem and any claim about external qualification freshness.

AUTONOMOUS_PER_JOB=
  NOT_EXECUTED at runtime: `perJobOutstandingNotifyWork` requires a launched background-job id from messageTranslatorState.getLaunchedBackgroundJobIds(); C3 model-only coverage stands. Explicit gap.

LOCAL_ADVERSARIAL_CONTROLS=
  HJ03 mismatched session identity (runtime negative witness) — rejected, no commit.
  OP04 wrong-identity settlement (runtime negative witness) — cleared nothing.
  OP04 receipt-without-settlement (runtime negative witness) — observation remained outstanding.
  OP04b invalid terminal state (authority negative witness) — `no_marker` with `terminal_state_rejected:unknown_terminal_state`; corrected positive restored (`drained`).
  F01 nonterminal positive control — nonterminal accepted, terminal refused.
  OP03 hold-before-settlement transition control — 0 commits before settlement, 1 after.

T_CP_M_G_PARENT_ROSTERS=
  T01-T08: C3 model preserved; C4 adds NO new model proof. T01-T08 remain conditional on the freeze premise above.
  CP01-CP03, CP05-CP07, CP10-CP12: PARTIAL/EXECUTED at the real composed seam per C4 cases (HJ01/02/03, OP01-04, F01-03).
  CP04 (stale/wrong oracle/subject), CP08, CP09: NOT_EXECUTED / UNESTABLISHED in C4.
  M01/M03/M04/M06-M08: PARTIAL — real-ingress correlation negative (HJ03), wrong-identity settlement (OP04), freeze refusal with positive control (F01/F02). M02/M05: NOT_EXECUTED.
  G01/G02 (hygiene, extension check-types): PASS on the committed subject (logs below).
  G08/G09 (canonical qualifier registration): NOT_ESTABLISHED.

MANDATORY_EXECUTABLE_REGISTRATION/RECEIPTS=
  hygiene: repository-root hygiene gate PASS (19277 tracked paths, 0 ephemeral root fixtures) log logs/g01-repository-hygiene.log exit 0.
  extension check-types: `bun run check-types` (protos + tsc + compat + webview) exit 0, log logs/g02-extension-check-types.log.
  witness suite: vitest 11/11 PASS, log logs/c4-w1-w2-w3-authentic-handoff-witness.log.
  C3 component witness re-run: 3/3 PASS, log logs/c3-component-witness-preserved.log.
  Generic hygiene + typecheck do NOT by themselves authorize qualified closure — the semantic correspondence evidence is the C4 witness plus these logs.

MANDATORY_OUTSTANDING=root and the C4 semantic evidence items (see task_work_ledger projection at closure).
ROOT_ATTESTATION=semantic attestation per item (see task_work_ledger projection at closure).
PRODUCTION_SOURCE_DELTA=0 (only added apps/vscode/src/sdk/__tests__/vtk08c4.authentic-handoff.production-authority.witness.test.ts and this evidence directory)
PRODUCTION_SEMANTIC_DELTA=0
EVIDENCE_MANIFEST=.factory/evidence/ACT-CLINEMM-VTK-08-C4-AUTHENTIC-HANDOFF-AND-PRODUCTION-AUTHORITY-CORRESPONDENCE/manifest.sha256
PROTECTED_STASHES=stash@{0} SEP01-baseline-vscode verified present; untouched
WORKTREE=clean after the evidence closure commit
GLOBAL_CARDINALITY=NOT_ESTABLISHED_BY_THIS_ACT
LIVE_QUALIFICATION=NOT_EXECUTED
DOGFOOD=INDEPENDENT
FIRST_UNESTABLISHED_BOUNDARY=perJobOutstandingNotifyWork runtime witness; CP04/CP08/CP09; canonical qualifier registration (G08/G09); V3 parent closure
REOPEN_CONDITION=a genuine runtime witness for perJobOutstandingNotifyWork, a re-stated freeze premise proof, or completion of the parent T/CP/M/G roster
