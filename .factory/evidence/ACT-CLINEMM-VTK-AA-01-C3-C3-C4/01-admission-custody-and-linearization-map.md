# ACT-CLINEMM-VTK-AA-01-C3-C3-C4 — W0 Admission Custody and Source-to-Event Map

Date: 2026-12-18
Authorization: GO
Evidence class: REAL_PRODUCTION_SEAM (declared substitutions below); NOT_LIVE.

## 1. Custody (W0)

| Fact | Observed value |
| --- | --- |
| ENTRY_HEAD | `1a7ee51bf0dc7b67972f177404f4898970f29295` |
| ENTRY_TREE | `063e3e53e202a644a33102d48901fe0cb7e29a9d` |
| Branch | `main` |
| Entry worktree | clean tracked tree, no active git operation |
| Protected stashes | `stash@{0}` `daf01-wip`; `stash@{1}` `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` (preserved, never popped/reset) |
| Predecessor subject | `5c7aba76fd626c3e5538cb78416bc11208e8abf7` / tree `548ed39325967a9f7848d44bc53bfb8a10837e29`; verified byte-identical for `apps/vscode/src` + `apps/vscode/scripts` via local commit `5b046b492` (0-line diff; only HAR-01 evidence directory differs) |
| Predecessor evidence | `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1/SHA-256SUMS` 15/15 OK; `.factory/evidence/.../ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2/SHA-256SUMS` OK (re-verified at write time) |
| Frozen formal model | `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged, never edited) |
| Qualification subject | `318c5b54ff0b11a1e96a9253e02d03292eb732c4` / tree `a2046447a3b06fea387ac21fe619e1d82b26ba23` (tracked clean at paired run) |

C3-C3-C1's P09 re-admission repair and R11-P4b stale-owner repair are conserved because no production source file changed in this ACT (see 03).

## 2. Concise source-to-event / identity map (actual production composition)

| Seam | Production source (path:line at subject) | What was actually exercised |
| --- | --- | --- |
| Background tool creation | `apps/vscode/src/sdk/vscode-runtime-builder.ts#createVscodeExtraTools` | production `run_commands` + `command_status` tools built with a real `CommandJobManager` + real `BackgroundNotifyCoordinator` |
| Job admission / launch | `apps/vscode/src/sdk/command-job-manager.ts#start/onCommandJobLifecycle` | real manager start under controlled supervisor; `jobId` in manager; launch-time `ownerSessionId` captured by the tool |
| Terminal publication to host | `apps/vscode/src/sdk/vscode-run-commands-tool.ts#onBackgroundStateChange`; `SdkController.prototype.updateBackgroundCommandState` (~8168) | real per-job projection map + owner attribution (`backgroundCommandJobStates`, `backgroundCommandJobOwners`) |
| Terminal receipt consumption | `SdkController.handleCommandJobLifecycle` (~8630) → exported `recordTerminalReceiptFromLifecycle` (~8153) + `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement` (8526) | fixture wrapper calls the exact exported production consumer; state `exited` observed; one `command_job_terminal_committed` receipt per terminal event |
| Coordinator authority | `apps/vscode/src/sdk/background-notify-coordinator.ts` | real coordinator with **no `consumeTerminalAuthority` override** — compiled Elm default decision authority; marker registration, `consumeTerminal`, `drained` decision, `delivery=queue` wake enqueue |
| Wake send path | `apps/vscode/src/sdk/SdkController.ts#buildSdkControllerEnqueueTerminalWake` (~1117) | real closure; `sdkHost.send` transport recorder captures queued wake with correlated `jobId`; ack observed; ack ≠ provider dispatch |
| Ordinary tool admission | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts#handleRequestToolApproval` + production approval callback (`evaluateCommandToolApproval`) | actual scoped-ALL allow (`source: host_mode_all`) vs manual ASK (`source: host_mode_manual`); counted executor records one SDK invocation per admitted occurrence |
| Mode ingress | real `setSessionAutoApprovalOverride` ingress via fixture `driveSessionAutoApprovalOverride` | ACTUAL mode ingress for `all`/`none` used to withdraw/re-arm ALL (B12-4) |
| Pending identity | `SdkController`/interaction coordinator pending slot | `approvalRequestId` (immutable occurrence identity), `messageTs`, actionability anchor; bound YES/NO answer routing |

## 3. Declared substitutions (all bounded; no real process, no live provider)

- Scripted model provider (`ScriptedModel`) instead of a live model.
- Counted OS executor / fixture read result instead of a real shell process (no OS execution claimed).
- Controlled supervisor in the real `CommandJobManager` plus a declared `terminalPostconditionProbe` override for the containment-failure row (B13-5).
- Fixture `this` bound to real `SdkController.prototype.updateBackgroundCommandState` and real `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement` (wrapper declared and bound to the production callback composition).
- `sdkHost.send` transport recorder instead of the gRPC webview transport (queued delivery + ack still real closure output).
- Fixture `onCommandJobLifecycle` wrapper calling the exact exported production consumer `recordTerminalReceiptFromLifecycle`.

No synthesized job epoch, no task ownership inferred from timestamps, no equivalence assumed between manager terminal count and approval pending count. Background job identity is the real `jobId` from `CommandJobManager` plus its launch-time owner session/task from `resolveActiveOwner`.
