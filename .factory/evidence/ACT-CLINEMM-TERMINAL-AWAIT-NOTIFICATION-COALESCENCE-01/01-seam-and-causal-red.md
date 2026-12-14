# TANC-01 — 01. Seam and causal RED

ACT: `ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01`
ENTRY_HEAD = `35b835f2f0f9f939c1ecb79100eae08d1716ec6d` (= `INCIDENT_SOURCE_HEAD`)
BRANCH = `main`
ENTRY_WORKTREE_STATE = clean (`git status --porcelain=v1` empty at entry)
PROTECTED_STASHES = `stash@{0} daf01-wip`, `stash@{1}` — preserved, never touched
INCIDENT_ARCHIVE = not available in this execution environment; the frozen
observations in the ACT were used as the incident record.

## Seam map (actual production symbols)

| ID | Symbol | File |
| --- | --- | --- |
| S01 | `CommandJobManager` terminal publication / record update | `apps/vscode/src/sdk/command-job-manager.ts` |
| S02 | `BackgroundNotifyCoordinator.registerMarker` | `apps/vscode/src/sdk/background-notify-coordinator.ts` |
| S03 | `BackgroundNotifyCoordinator.dispatchAndTrackWake` (wake creation + enqueue) | same |
| S04 | `createCommandStatusTool` `awaitTerminal` result construction | `apps/vscode/src/sdk/command-status-tool.ts` |
| S05 | `resolveObligation` (Path B/C/C′ canonical observation settlement) | coordinator |
| S06 | tool-result delivery (runtime tool boundary) | `AgentRuntime` |
| S07/S08 | pending-prompt enqueue / drain (`pendingPrompts`, `consumePendingUserMessage`) | coordinator + runtime |
| S09 | wake eligibility → `buildSdkControllerEnqueueTerminalWake` | `SdkController.ts` |
| S10/S11 | completion barrier / completion authority | runtime task lifecycle |
| S12 | owner resolution (`resolveActiveOwner`) | coordinator |

## Answers to the ACT's seam questions

1. Terminal awaiting does NOT consume the notification receipt: `awaitTerminal`
   observes the command record and then calls `resolveObligation` (Path B). The
   wake is a separate object living in the host pending-prompt queue.
2. Yes — the wake is created at terminal publication, which can precede the
   await's settlement by milliseconds (the incident: 01:27:51.543 wake created,
   01:27:51.544 await finished).
3. Yes. The wake remained enqueued after the equivalent observation had been
   delivered; nothing removed it.
4. The host pending-prompt queue owns it, reachable only through the
   identity-exact discard adapter.
5. Yes — the incumbent `discardQueuedWake` adapter already exists (TWSR-01
   dual-delivery), but `resolveObligation` only offered the wake to it when the
   coordinator's *in-memory* trackers still looked live.
6. The adapter can: it matches `BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX` plus a
   whole-line `Job: <jobId>`, so unrelated prompts are untouched.
7. At the tool-result boundary (dispatch of the tool result to the provider).
8. Yes — exactly the defect under qualification.
9. Eligibility was re-checked in-memory only; those trackers are transient and
   were already clean while the wake was still queued.
10. The barrier held because of the stale wake's still-live ownership marker,
    i.e. a notification prerequisite that the equivalent delivery had already
    satisfied.

## Causal classification (executed)

`D2 → D3`. `resolveObligation` was called once with an owner match, but
`discardCalls` was empty: the arbitration block was never entered because
`wakeEnqueuedJobIds` had already been cleaned while the wake object was still
queued. A probe at the decision instant showed every coordinator tracker clean
(`activeNotify` / `dispatchRequested` / `delivered` / `dispatchFailed` /
`authoritySettled` all false).

Pre-repair executed witness (preserved before production modification):

```
COMMAND_LAUNCH_COUNT=1
TERMINAL_AWAIT_INVOCATION_COUNT=1
AUTHORITATIVE_TERMINAL_RESULT_DELIVERED=true
EQUIVALENT_BACKGROUND_WAKE_EXISTS=true
REDUNDANT_NOTIFICATION_CONTINUATION_COUNT=1
REDUNDANT_PROVIDER_DISPATCH_COUNT=1
discardCalls=[]          # arbitration not entered
```

Matched control without the await: 2 dispatches, 1 genuine notification
continuation, 0 redundant → the extra dispatch is causally attributable to the
await, not to elapsed time or the command itself.
