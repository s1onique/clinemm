# ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 — W0 Admission Custody and Authentic Host/Queue/Runtime Map

Date: 2026-12-18
Authorization: GO — bounded correspondence correction
Evidence class: REAL_PRODUCTION_SEAM (declared substitutions below); NOT_LIVE.

## 1. Custody (W0)

| Fact | Observed value |
| --- | --- |
| ENTRY_HEAD | `453ee391630bb4fd980a198dc3df2ddfbb77f2f6` |
| ENTRY_TREE | `5488b555abe12cc7d2f25a32bc22b7086b6f01cb` |
| Branch | `main` |
| Entry worktree | clean tracked tree (`git status --short` empty); no in-progress git operation (no MERGE_HEAD/REBASE_HEAD/CHERRY_PICK_HEAD/REVERT_HEAD/BISECT_LOG; only a residue `.git/AUTO_MERGE` file) |
| Protected stashes | `stash@{0}` `daf01-wip`; `stash@{1}` `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` (preserved, never popped/reset) |
| Predecessor C3-C3-C4 subject | `318c5b54ff0b11a1e96a9253e02d03292eb732c4` / tree `a2046447a3b06fea387ac21fe619e1d82b26ba23` — lives on a parallel (rebased) lineage; HEAD carries the rebased equivalents (`0cbaed304`, `ae1e373e8`, `f54f45544`, `9adbf2fe4`, `453ee3916`). `git diff 318c5b54..ENTRY_HEAD -- apps/vscode/src sdk/packages` is only the VTK-09 `published-task-state.ts` + its test (C4 bytes conserved). |
| Predecessor evidence | `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C4/SHA-256SUMS` verified 16/16 OK against actual bytes at ENTRY_HEAD |
| Frozen formal model | `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged, never edited) |
| Qualification subject | source/test commit `e4d92d0d51a072cf22fb4d826a93c81fbc4c8802` / tree `f29a043e24fae2c7c51061d40810840ffb3b90bd` (tracked clean at the paired run and at the gates) |

No tracked dirt at entry; no cleanup of historical external tmp clones performed; no push/reset/pop.

## 2. Actual production host/queue/owner/runtime path (source map at subject)

| Seam | Production source (path:line) | What was actually exercised |
| --- | --- | --- |
| Background job | `apps/vscode/src/sdk/vscode-runtime-builder.ts#createVscodeExtraTools` | production `run_commands`/`command_status` built with a real `CommandJobManager` + real `BackgroundNotifyCoordinator` |
| Terminal authority | `apps/vscode/src/sdk/background-notify-coordinator.ts` | compiled-Elm default consumption authority (no `consumeTerminalAuthority` override); `registerMarker`, `consumeTerminal`, `drained` decision, `delivery=queue` wake |
| Terminal receipt | `SdkController.recordTerminalReceiptFromLifecycle` (exact exported consumer) + `SdkController.maybeReevaluateDeferredContinuationOnTerminalSettlement` (~8526) | actual exported production consumer driven by the manager lifecycle sink |
| Wake closure | `SdkController.buildSdkControllerEnqueueTerminalWake` (~1117) | real closure publishes `active.sdkHost.send({sessionId,prompt,delivery:"queue",jobId})` |
| Session host transport (witness-added forward) | fixture `attachAuthenticHostTransport` → real `LocalRuntimeHost.runTurn` | the recorder still observes the input; the REAL host receives it (no record-only send) |
| Host queue insertion | `sdk/packages/core/src/runtime/host/local-runtime-host.ts#runTurn` queue branch (~2584-2600) | REAL `PendingPromptsController.enqueue` with `jobId` lineage |
| Queue hold/claim/dispatch | `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts#scheduleDrain` (712) / `#drain` (726-872) | guard `pendingPrompts.length / aborting / drainingPendingPrompts / agent.canStartRun()`; `shiftCoalescedTerminalWakes` claim; `deps.send` (= `LocalRuntimeHost.runTurn`) dispatch |
| Executed turn | `local-runtime-host.ts#runTurn` immediate path (~2613 `onRunTurnStarted`, `executeTurn`) | REAL `AgentRuntime` + scripted provider transport |
| Queue count/list | `local-runtime-host.ts#pendingPrompts` (~671-701) | synchronous `{available:true,count}` and authoritative `list` |
| Ordinary admission | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts#handleRequestToolApproval` + production `buildSdkControllerEvaluateCommandToolApproval` | real policy `allow` under scoped ALL / genuine manual ASK; counted executor admission |

## 3. Declared substitutions (bounded; no real process, no live provider)

- Scripted model provider (`ScriptedModel` in the shared AA fixture); counted in-process executor instead of a real shell process (no OS execution claimed).
- Controlled supervisor + `terminalPostconditionProbe` override in the real `CommandJobManager` (no real subprocess).
- Session-service / runtime-builder stubs for the `LocalRuntimeHost` bootstrap; the REAL `AgentRuntime` is injected through `createAgent` (the incumbent `twqc01` / `committed-handoff-c5c3c1` seam pattern). `makeHostAgent` only completes the `AgentResult` projection (every defined runtime field wins); `canStartRun()` reflects the real in-flight runtime.
- Fixture `this` bound to real `SdkController.prototype.updateBackgroundCommandState` / `getStateToPostToWebview` and the exact prototype helpers; the fixture `onCommandJobLifecycle` wrapper calls the exact exported production consumers.
- `sessionEvents` seam is an OBSERVER counter (see Q12-4 scope): the real `SdkSessionEventCoordinator` completion-barrier DECISION is NOT executed by this fixture; the production re-evaluation TRIGGERS were observed firing.
- Test-side adapter: `attachAuthenticHostTransport` and the `sessionEventsCalls` observer were added to the shared fixture; when no authentic transport is attached the C3-C3-C4 recorder-only behaviour is byte-unchanged (C4 witness still 11/11).
