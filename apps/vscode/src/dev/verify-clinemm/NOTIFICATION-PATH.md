# The production background-notification continuation path

ACT-CLINEMM-APPLICATION-VERIFICATION-03 — W0 recon.

Short answer to "where is the production background-notification continuation
path in THIS repository": the actual symbols and file paths that were read,
the authority/identity contract they implement, and the smallest executable
seam that reaches the notification boundary.

It is NOT a notification-system architecture document.

## 1. The path, in production order

| # | Responsibility | Actual symbol | File |
|---|---|---|---|
| 1 | Model opts into notify-on-terminal | `notifyOnCompletion` tool parameter | `sdk/packages/core/src/extensions/tools/schemas.ts:150-197` |
| 2 | Flag carried into the tool context | `run_commands` tool definition sets `context.metadata.notifyOnCompletion = true` | `sdk/packages/core/src/extensions/tools/definitions.ts:883-902` |
| 3 | Tool reads the request | `const notifyRequested = context.metadata?.notifyOnCompletion === true` | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1169` |

## 2. What constitutes legitimate background waiting

- The job is a REAL `CommandJobManager` job that returned `state === "running"`.
- A notify marker exists for that `jobId` under the LAUNCH-TIME owner triple
  (`registerMarker` at launch).
- The owner's outstanding-notification count is therefore > 0:
  `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)`
  (`apps/vscode/src/sdk/background-notify-coordinator.ts:2574`).
- The application completion barrier consults exactly that predicate
  (`activeNotifyCountForOwner` / `unconsumedTerminalCountForOwner` are wired
  into `SdkController` at `:3323-3358`), so the task is legitimately parked
  rather than falsely completed.

## 3. Authority and identity contract

- **Admission authority**: `BackgroundNotifyCoordinator.consumeTerminal`. The
  marker read/delete is SYNCHRONOUS (the marker moves to `reservedMarkers` and
  leaves `notificationMarkers`), so a second terminal event for the same
  `jobId` observes `no_marker` — exactly-once admission.
- **Continuation requester**: `dispatchAndTrackWake` — only reachable from the
  `drained` verdict of the Elm policy, only for the ACTIVE owner.
- **Ownership key**: `ownerKey(sessionId, taskId)` — session id + task id,
  with **no epoch field** (asserted by the existing production witness
  `BCNT-U01`). A marker registered under a different owner triple yields
  `owner_mismatch`: the marker is RESTORED and NO wake is dispatched.
- **Correlation identity**: the `jobId` is the correlation token across the
  whole chain — it is the marker's key, the receipt's key, the wake's
  `jobId`, and it is forwarded onto `SendSessionInput.jobId` so the wake's
  origin is attributable (`SdkController.ts:894-905`).
- **Duplicates**: the same job's settlement cannot grant a second
  continuation: the marker is gone after the first admission, and
  `wakeDispatchRequestedJobIds` / `wakeAuthoritySettledJobIds` track the
  dispatch state (`:3541-3548`).
- **Cancellation / stale owner**: `enqueueTerminalWake` returns
  `session_gone` when the active session no longer matches the wake's
  session id (`SdkController.ts:876-884`); the wake is LOST, the terminal
  fact stays recoverable through `command_status`, and the obligation's
  capacity is NOT released (a lost wake does not authorize a release).
- **Continuation does not assume a stable runtime run id.** The wake is a
  queued prompt onto the SAME session; the next turn is a new runtime turn.
  The ACT therefore correlates on `jobId` + owner triple, not on a run id.

## 4. Smallest executable production seam

The notification boundary is reachable WITHOUT the VS Code extension host and
WITHOUT a second framework:

- real seam: `BackgroundNotifyCoordinator.consumeTerminal(...)` (real class,
  real Elm policy, real `enqueueTerminalWake` callback).
- the `enqueueTerminalWake` callback is the injectable delivery boundary:
  `BackgroundNotifyCoordinatorOptions.enqueueTerminalWake`
  (`background-notify-coordinator.ts:1057-1189`).

The existing qualified production suite that already exercises this seam is:

`apps/vscode/src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01.test.ts`
(24 tests; it drives the real `run_commands` tool against the real
`CommandJobManager` and asserts the wake count, the owner-mismatch drop, the
duplicate-terminal exactly-once invariant and the containment no-wake rule).

The existing qualified bridge that exercises the REAL host callback is:

`apps/vscode/src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01-wire-03-real-callback.c24-c-bridge.test.ts`
(it calls `buildSdkControllerEnqueueTerminalWake` itself).

## 5. Executed probe (W0 acceptance)

Command executed on this subject:

```
cd apps/vscode
./node_modules/.bin/vitest run --config vitest.config.ts \
  src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01.test.ts
```

Observed: the suite reached the notification boundary — the real
`run_commands` tool ran against the real `CommandJobManager`, the BCB
admission verdicts were evaluated, and the wake sink was observed.

Observed result: **13 of 24 tests failed** on this substrate, including the
core `BCNT-01 notify=true natural terminal -> exactly one queued wake`
(`expected 1, received 0`) and `BCNT-NATURAL-01`, `BCNT-04`, `BCNT-05`,
`BCNT-06`, `BCNT-09`, `BCNT-11`, `BCNT-FAST-01`, `BCNT-WIRE-02`,
`BCNT-DEADLINE-01/02/03`. The failures include a tool-result parse error
(`JSON Parse error: Unexpected EOF` at `bcnt01.test.ts:386`), i.e. the
`run_commands` tool did not return the JSON payload the harness expects on
this substrate.

The passing tests are the ones that assert NO wake (`BCNT-02`, `BCNT-03`,
`BCNT-08`, `BCNT-12`, `BCNT-U01..U03`, `BCNT-07`) — consistent with the
command never reaching a terminal observation at all.

**Substrate fact**: this machine has NO `node` binary on `PATH`; only `bun`
is installed. The suite was therefore executed with
`bun ./node_modules/vitest/vitest.mjs`, i.e. Vitest under the Bun runtime
instead of its supported Node runtime. Whether the failures are a genuine
production defect or an artifact of the unsupported runtime is NOT yet
established, and W1 must establish it before any defect claim is made.

## 6. Boundaries that are NOT the notification path

- `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`
  (`SdkController.ts:7537-7570`) is the DEFERRED-RESPONSIBILITY re-drive.
  It re-evaluates the completion barrier; it does NOT dispatch a wake and is
  not a notification admission.
- `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier` is the
  completion-barrier authority, not the notification authority.
- `recordTerminalReceiptFromLifecycle` is a RECEIPT recorder (so a later
  `command_status` can drain an evicted snapshot), not a wake dispatcher.

| 4 | Admission (fail-closed) | `backgroundNotifyCoordinator.tryReserveObservationCapacity(...)`; a notify launch without BCB + `resolveActiveOwner` THROWS | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1169-1200` |
| 5 | Real background job starts | `manager.start()` → `state === "running"` (real `CommandJobManager`) | `apps/vscode/src/sdk/vscode-run-commands-tool.ts` (RUNNING branch ~1300) |
| 6 | Notification marker ARMED (launch-time owner triple) | `attachReservationToJob({permitId, jobId, owner})` then `registerMarker({jobId, sessionId, taskId, permitId})` | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1886-1921` |
| 7 | Authoritative terminal settlement (tool side) | `start.terminalPromise.then(...)` → `manager.status({jobId, waitMs: 0})` → `backgroundNotifyCoordinator.consumeTerminal({jobId, terminalState, exitCode, reason, isContainmentFailed, outputTail})` | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1941-2016` |
| 8 | Authoritative terminal settlement (manager side) | `command_job_terminal_committed` lifecycle event → `SdkController.handleCommandJobLifecycle` → `recordTerminalReceiptFromLifecycle(...)` + `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement(event, this.sessionEvents)` | `apps/vscode/src/sdk/SdkController.ts:7645-7682` |
| 9 | NOTIFICATION ADMISSION | `BackgroundNotifyCoordinator.consumeTerminal(...)` — synchronous marker read/delete (exactly-once), `recordTerminalReceipt(...)`, owner snapshot via `options.resolveActiveOwner()`, then the Elm policy decision | `apps/vscode/src/sdk/background-notify-coordinator.ts:3708-3800` |
| 10 | Policy decision authority | `consumeTerminalAuthority` → `invokeElmForConsumeDecision` (Elm kernel `apps/vscode/elm/background-notify-authority`) | `apps/vscode/src/sdk/background-notify-authority-elm.ts:700`, coordinator `:3782+` |
| 11 | CONTINUATION DECISION | verdict `drained` → `dispatchAndTrackWake({sessionId, taskId, jobId, terminalState, reason, exitCode, outputTail})`; verdict `held` → parked; `owner_mismatch` / `containment_no_wake` / `no_marker` → no wake | `apps/vscode/src/sdk/background-notify-coordinator.ts:3861-4004` |
| 12 | WAKE DISPATCH | `options.enqueueTerminalWake({sessionId, prompt: formatTerminalWakePrompt(...), jobId})` | `apps/vscode/src/sdk/background-notify-coordinator.ts:3500-3568` |
| 13 | Wake transport (host-owned) | `buildSdkControllerEnqueueTerminalWake(...)` → `active.sdkHost.send({sessionId, prompt, delivery: "queue", jobId})` | `apps/vscode/src/sdk/SdkController.ts:857-925` |
| 14 | Runtime wake-up / next model request | `LocalRuntimeHost.runTurn({delivery: "queue"})` → `PendingPromptsController.enqueue` → next turn | `sdk/packages/core/src/runtime/host/local-runtime-host.ts:584, 1997-2130` |
| 15 | Acknowledgement authority | `delivered` → `markWakeDelivered` + `runAcknowledgedSettlement`; `rejected` / `session_gone` → `markWakeDispatchFailed` (wake LOST; fact stays recoverable through `command_status`) | `apps/vscode/src/sdk/background-notify-coordinator.ts:3586-3625`, `:3642` |
| 16 | Terminal-result consumption by the model | the wake prompt tells the model to inspect the canonical result; the model then calls `command_status`, which drains the obligation through `resolveObligation` (Path B) | `apps/vscode/src/sdk/command-status-tool.ts:448`, coordinator `resolveObligation` `:4024` |
