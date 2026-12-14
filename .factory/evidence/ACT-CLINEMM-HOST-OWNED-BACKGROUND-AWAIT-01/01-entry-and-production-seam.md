# HOBA-01 — W0 entry identity and W1 production seam

ACT_ID: ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01
EVIDENCE_CLASS: SYNTHETIC_REAL (real production seam; scripted driver, no live model)
LIVE_QUALIFICATION: PENDING_OPERATOR

## W0 — Repository reconciliation

```
REPOSITORY        /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH            main
ENTRY_HEAD        74aeb405ff5de290a2a03df54c304227f14daf75
ENTRY_WORKTREE    clean (git status --porcelain=v1 empty)
PROTECTED_STASHES 2 (stash@{0} "daf01-wip", stash@{1} "WIP on main: b2bf0c6c1 ...")
                  both preserved, untouched
INCIDENT          clinemm-incident-manual-incident-mxmjgxgm-1-pp42ep.zip
```

No `HALT_UNEXPECTED_TRACKED_DIRT` condition arose.

## W1 — The real production seam (as found, not as designed)

| ID | Required seam | Actual production symbol |
| --- | --- | --- |
| S02/S04/S05 | Authoritative lifecycle, bounded wait, timeout ownership | `CommandJobManager.status()` — `apps/vscode/src/sdk/command-job-manager.ts` |
| S03 | Terminal result publication | `CommandJobManager.finalize()` (sets `job.finalized`/`job.state`, resolves the per-job deferred) |
| S06 | Tool invocation continuation | `createCommandStatusTool(...).execute` — `apps/vscode/src/sdk/command-status-tool.ts` |
| S07 | Subsequent inference admission | runtime admits the next request when the tool invocation RESOLVES |
| S10 | Ownership / cancellation / deadline | `cancel()`/`terminate()`, caller `AbortSignal` listener, deadline watchdog, `DEFAULT_EXECUTION_DEADLINE_MS = 600_000` |
| S12 | Result retention / eviction | bounded FIFO over `terminal`; eviction deletes `exitTransitions` + `terminalTransitions` |
| S09 | Terminal receipt delivery/consumption | `BackgroundNotifyCoordinator` Path A/B/C/C′ drains inside the tool |

### The defect as an actual causal chain

```
command_status tool execute
  -> manager.status({ jobId, waitMs })
  -> Promise.race([ exitTransitions.get(job.id), one-shot timer ])     // waitMs clamped to MAX_STATUS_WAIT_MS = 30_000
  -> budget elapses, job still running
  -> snapshot state = "running"                                        // tool invocation RESOLVES
  -> runtime admits the next inference request
  -> model re-issues command_status(...)                               // one request per elapsed interval
```

The bounded wait is not itself wrong. Its **composition with the inference
scheduler** is: a housekeeping expiry is what authorizes the next model request.

### Reconnaissance answers (source-backed)

1. Can the tool invocation stay pending beyond 30s? Only up to its declared
   `timeoutMs`, which was `MAX_STATUS_WAIT_MS + 5_000` (35s).
2. Outer tool timeout owner: the tool's own `timeoutMs` declaration.
3. Model continuation resumes because the invocation RESOLVED with `running`.
4. Canonical terminal result available before registration? Yes — the tool can
   read `status(waitMs: 0)`, and the per-job deferred is pre-created.
5. Completion racing registration cannot be lost: `job.terminalTransitionPromise`
   is created in `start()` BEFORE the active-map mutation and resolved exactly
   once by `finalize()`; awaiting an already-resolved deferred resolves
   immediately.
6. Cancellation can interrupt a wait without terminating the command (caller
   `AbortSignal` vs `manager.cancel`).
7. Eviction can drop `exitTransitions`, which is why the repair awaits
   `job.terminalTransitionPromise` (held on the job, not in an evictable map).
8. Session/epoch invalidation is upstream of this seam and unmodified.
9. The existing operator cancellation pathway is reused unmodified.
10. While one continuation is suspended, other tasks, agents and commands run
    normally (proved by AC27/AC28 in the acceptance suite).

**No new scheduler was designed.** The incumbent path already exposes an
awaitable terminal publication, so the repair is an extension of an existing
affordance.
