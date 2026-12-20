# ACT-CLINEMM-OPD-01 — W1 RECON (source map)

ENTRY_HEAD = 5c71c0ca775c669484e22d50e102a70d7dca0b1d
ENTRY_TREE = 39fccd0fda84a6b2aea3ca81718f181cef47f419
Branch = main, repository = /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
Custody: clean tree at entry; 2 protected stashes preserved; no active git operation.

## The actual execution path

terminal outcome / accepted interruption
  -> runtime abort observation (`run_abort_requested` / `run_terminated`), retained by
     `sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts`
     (`observeSdkAbortCauseRecord`, snapshot only on ABNORMAL terminal status)
  -> host adapter `apps/vscode/src/sdk/turn-abort-origin.ts`
     (`getRetainedAbortOriginClass` — existing; `getRetainedAppliedStopEvidence` / `resolvePauseCauseForWriter` — NEW)
  -> session-event coordinator `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
     (`setTurnPhase("resumable", ..., writerId)`)
  -> authoritative tracker `apps/vscode/src/sdk/turn-state-tracker.ts`
     (`setWithWriter` — phase, seq, writerId, epoch; NEW: `pauseReason` in the SAME mutation)
  -> state transport `apps/vscode/src/sdk/SdkController.ts`
     (`getStateToPostToWebview` -> `turnState: this.turnStateTracker.get()`)
  -> wire type `apps/vscode/src/shared/ExtensionMessage.ts` (`TurnState`, NEW optional `pauseReason`)
  -> webview selectors
       TaskHeader: `apps/vscode/webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers.ts`
                   (`taskHeaderPresentationStateLabel`) -> `TaskHeaderTelemetry.tsx`
       Resume panel: `apps/vscode/webview-ui/src/components/chat/chat-view/components/layout/ActionButtons.tsx`
                   (`pauseReasonPresentation`, then the unchanged `resume_task` button)

## Pause-writer inventory (resumable producers) and their authoritative input

| Writer id | Site | Authority for a pause CAUSE |
| --- | --- | --- |
| `controller-cancel-task` | `SdkController` cancel path | ACCEPTED operator interruption (committed before the abort is awaited) |
| `task-control-cancel-no-active-session` | `sdk-task-control-coordinator.ts` | ACCEPTED operator interruption |
| `task-control-resumable-ask` | `sdk-task-control-coordinator.ts` | none retained -> `unavailable` |
| `mode-coordinator-mode-switch-resumable` | mode coordinator | none retained -> `unavailable` |
| `session-event-turn-complete-containment-failed-resumable` | coordinator | none retained -> `unavailable` |
| `session-event-bcb-hold-resumable` | coordinator | none retained -> `unavailable` |
| `session-event-turn-complete-interrupted-resumable` | coordinator | APPLIED stop evidence of the session: stagnation only when `abortOrigin=runtime_controlled_stop` AND `stopAuthority=terminal_authority` AND `stopReason=execution_stagnation_recovery_exhausted` |

## Where the reason was lost

`TurnState` was `{ phase, anchorTs, seq }` and `TaskHeaderPresentationProjection` was
`{ phase, source, seq }`: neither carried a cause, and no selector derived one. The
runtime retained the applied stop; the host read it only as a COARSE origin class and
never projected it. Both surfaces therefore rendered "Paused" / "Resume Task".

## Identity boundaries that already existed and were reused

- `seq` — the shared minter's monotonic transition sequence (webview keeps highest seq).
- `epoch` — the existing conversation/replica fence (`MessageIdMinter.epoch`).
- `taskId` — stamped by `SdkController.writerIdentity`.
- writer identity — the committed writer id (already travelling with the phase).
- sessionId — the join key of the retained abort-cause snapshot.

## Historical evidence vs live snapshot

The incident export path (`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`,
`apps/vscode/src/sdk/model-behavior-trace-runtime.ts`) ALREADY exports the historical
`run_abort_requested` facts (`abortOrigin`, `stopAuthority`, `stopReason`) through the
model-behavior trace, and existing DEC-01 export suites assert them. That retained
history is source-qualified and is not discarded when the live runtime is absent. The
live stagnation snapshot remains `LIVE_UNOBSERVABLE` (no live run was performed here).
No exporter architecture change is part of this ACT; the exporter scope is unchanged
and partial by construction (targeted scope, not incident-exact).
