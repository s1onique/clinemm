# VTK-08-C3 — W2 A05 composed cross-authority witness (executed)

ACT_ID=ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE
Subject: HEAD abdea57bef8b8e1bd8f3975eacd68e936ad3d2b7, tree
ebbaf457000f5e488510e04251818c478af96702

Harness (test-only, no production change):
`apps/vscode/src/sdk/__tests__/vtk08c3.cross-authority.composition.witness.test.ts`

Command (cwd apps/vscode):
`bun x vitest run --config vitest.config.ts src/sdk/__tests__/vtk08c3.cross-authority.composition.witness.test.ts`
Result: 1 file passed, **3 tests passed (3)**.
Raw log: `logs/a05-composed-witness.log`.

EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (offline; NOT LIVE).

REAL seams composed in ONE fixture sharing SESSION_ID / TASK_ID:
- real TWL binding: `attachTaskWorkLedgerForStartedSession` -> sidecar ->
  `TaskWorkLedgerCoordinator` -> compiled Elm TWL kernel;
- real `AgentRuntime` consuming `completionPolicy.completionGate =
  taskWorkLedgerCompletionGate` (`getCompletionGateHold` upstream);
- real `SdkSessionEventCoordinator` deferred barrier + real
  `BackgroundNotifyCoordinator` observation providers + real compiled Elm
  completion-authority kernel (`setElmAuthorityProvider(REAL_KERNEL)`) + real
  `setTurnPhase("completed", ...)` commit.

| Case | Operation sequence | Observed authoritative outcome |
| --- | --- | --- |
| A05-W | real mandatory child (`mandatory-child`, `exists:` artifact absent) + real observation (`job-a05w`) outstanding; attempt completion through the REAL runtime | runtime attempt HELD: hold text containing "TASK WORK LEDGER" delivered to the next request, run status not "completed" (upstream hold) |
| A05-W | qualify work: create artifact + real `verifyItem("mandatory-child")` + `verifyItem("root")` | mandatoryOutstanding no longer contains the child; runtime attempt now returns status "completed" (upstream RELEASED) |
| A05-W | downstream: `submit_and_exit` candidate while observation outstanding | completionCommits 0, phase not "completed" (downstream HELD on observation) |
| A05-W | real settlement `consumeNonNotifyTerminalObservation(job-a05w)` -> `notifyAgentTurnDone` | completionCommits 1, phase "completed" (eligible authoritative success) |
| A05-O | settle observation FIRST (`consumeNonNotifyTerminalObservation`) while mandatory child outstanding; runtime attempt | still HELD (upstream withholds) |
| A05-O | qualify work; runtime attempt; downstream submit + reevaluate | upstream releases (status "completed"); 1 commit, phase "completed" |
| A05-Autonomy | TWL released; inject each of `pendingPromptAuthorityUnknown`, `pendingPromptsKnown>0`, `activeNotifyCount>0` | each refuses downstream (0 commits, phase not "completed"); cleared matched control commits 1 |

NOTES:
- `perJobOutstandingNotifyWork` disjunct: the cleared control and the three
  reachable disjuncts were injected via the real coordinator option providers
  (`getPendingPromptCount` / `getActiveNotifyCount` / `hasActiveNotify` /
  `getLaunchedBackgroundJobIds`). The per-job disjunct requires a launched
  background job id from `messageTranslatorState.getLaunchedBackgroundJobIds()`;
  it is exercised by the model (T07_autonomous_per_job_holds) and classified as
  not separately injected at runtime in this ACT.
- Assertion detail: with `maxIterations:1` the held iteration ends before a
  second model request carries the reminder; the witness uses two iterations so
  the delivered hold text is observed in the next request.
