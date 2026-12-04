# W1 — DEFERRED OWNERSHIP LIFECYCLE QUALIFICATION (CORRECTION-01)

ACT: `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01`
Witness: `apps/vscode/src/sdk/__tests__/execution-ownership-continuity02-c01.deferred-lifecycle.test.ts`
(SYNTHETIC_REAL — real `CommandJobManager`, real coordinator `done` handler, real
production bridge, real Site A).

---

## A. Why this witness exists

EOC02 proved a single decision (`done` + unattributable running job ⇒ no
`awaiting_followup`). A decision that only SUPPRESSES a handoff is indistinguishable
from a livelock until the retained responsibility is shown to reach a valid
disposition. This witness is that liveness proof.

## B. Production chain actually exercised

| Step | Production code |
|---|---|
| 1. Admission with unattributable owner | `CommandJobManager.start()` (`:2582`), `ownerSessionId: context?.sessionId` (`:2566`) |
| 2. Asynchronous running receipt | `StartCommandJobResult.state === "running"`, active map entry |
| 3. Real `done` event | `SdkSessionEventCoordinator.handleSessionEvent` → LHOWA01 boundary (`:5940-6168`) |
| 4. Deferred ownership admission | `this.deferredContinuation = { sessionId, taskId, epoch, deferredAt }` |
| 5. Controlled terminal settlement | `manager.cancel({ jobId })` + `start.terminalPromise` |
| 6. Notification / re-drive boundary | `SdkController.maybeReevaluateDeferredContinuation(previousRunning, running, taskId, coordinator)` (`:7471-7489`), entered through the production gate predicate |
| 7. Final disposition | `reevaluateDeferredContinuation()` (Site A, `:1612-1788`) |

No downstream callback is invoked by hand. The settlement truth is the manager's own
`cancel` + `terminalPromise`; the bridge is the production static method; the phase
commit is the production writer `session-event-turn-complete-resumable-straggler-preserve`.

## C. Lifecycle witness result — PASS (before any Correction-01 change to Site A)

`EOC02-C01-LIFECYCLE` asserts, in order:

- deferred responsibility IS established (`deferredContinuation` marker equals
  `{sessionId, taskId, epoch}` measured from the live minter) — retention is an
  admission, not silence;
- while deferred, the phase stays `streaming` and the writer has **0**
  `streaming → awaiting_followup` commits;
- the settlement reaches the existing lifecycle authority: after `cancel`, the active
  map is empty and `hasRunningBackgroundJobForOwner` is `false`;
- the production bridge then clears the marker and commits `awaiting_followup`
  **exactly once**;
- no actionable autonomous obligation remains at the accepted disposition (empty
  active map, empty ownership snapshot, false owner lookup);
- a repeated terminal-idle notification commits nothing further (no duplicate
  logical continuation / observation consumption);
- after the active session/task is superseded, a further notification commits nothing
  (no cross-task or cross-epoch mutation);
- `spawnCount === 1` (no command replay).

This is the answer to "does preventing premature release strand execution?" — **no**.
The deferred state drains through the pre-existing authority with no new timer, poll,
retry loop or second decision-maker.

## D. Adversarial witness — Site A premature release (EXECUTABLE RED, then repaired)

`EOC02-C01-ADVERSARIAL` drives the reachable ordering:

1. two REAL running jobs, both unattributable;
2. J2's start publication never reached the controller's per-job projection (the
   documented `HALT_MULTI_JOB_START_SIGNAL_DROPPED` class, `SdkController.ts:2343-2350`);
3. `done` ⇒ deferral admitted;
4. J1 settles — the manager's own cardinal signal still reports **not idle**
   (`becameIdle === false`, J2 alive) while the controller's projection derives
   `>0 -> 0` from itself;
5. the bridge fires; Site A must not release ownership.

**RED on the entry tree (executable, exit 1):**

```
AssertionError: awaiting_followup was committed while another UNATTRIBUTABLE managed
job was still running; Site A rule 3 consults only the exact-owner lookup, so the
unknown owner is read fail-OPEN at the discharge boundary (Site B already fails CLOSED
on exactly this fact).: expected 'awaiting_followup' not to be 'awaiting_followup'
 ❯ ...test.ts:488
```

**Measured cause.** Site A rule 3 asked only
`hasRunningBackgroundJobForOwner(activeSession.sessionId)`, an exact-owner match that is
unsatisfiable for `ownerSessionId === undefined`, so it returned `false` while a managed
process was still running. The `done` boundary had already been repaired to fail closed
on exactly this fact; the discharge boundary had not.

## E. Bounded repair (one authoritative boundary, one term)

`sdk-session-event-coordinator.ts`, Site A only, immediately after rule 3:

```ts
const unattributableRunningJob = (this.options.getActiveJobOwnershipSnapshot?.() ?? []).some(
    (job) => job.state === "running" && job.ownerSessionId == null,
)
if (unattributableRunningJob) {
    Logger.warn(
        `[SdkController] background job terminal idle NOT releasing deferred Q5 completion for session ${activeSession.sessionId}: an UNATTRIBUTABLE running job remains in the active map (EOC02-C01 owner-scope fail-closed)`,
    )
    return
}
```

Properties:

- reads the EXISTING authoritative active-map projection (`getActiveJobOwnershipSnapshot`),
  the same accessor the BOCOR capture and the EOC02 term already use — no new state,
  no new wire field, no poll, no timer, no competing registry;
- `== null` only, so a job provably owned by a DIFFERENT session is still excluded
  (cross-session isolation conserved);
- `state === "running"` only, so a settled job cannot defer the handoff;
- the deferred marker is **preserved** (`return`), exactly as rule 3 does, so the last
  relevant terminal event re-drives the same continuation — the obligation is not
  dropped, only the premature release is withheld.

Cumulative delta on the file (predecessor EOC02 `+49/−1` + this `+44/0`):
**`+93 / −1`** — `git diff --stat` verified.

## F. Post-repair results (executed)

| Gate | Command | Result (exit) |
|---|---|---|
| New witness (3) | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/execution-ownership-continuity02-c01.deferred-lifecycle.test.ts` | **3 passed (3)** (`0`) |
| Original EOC02 (4) | same config, `...execution-ownership-continuity02.eoc02-synthetic-real.test.ts` | **4 passed (4)** (`0`) |
| BTCONT01 terminal continuation (10) | same config, `...background-command-terminal-continuation01.btcont01.test.ts` | **10 passed (10)** (`0`) |

Nothing in the EOC02 or BTCONT01 families regressed; the new term is inert when no
unattributable job is running (proved by those suites and by the lifecycle witness
itself, whose accepted disposition observes an empty ownership snapshot).

## G. Deliberate scope limits

- The witness drives the bridge at the CONTROLLER's own projection boundary
  (`updateBackgroundCommandState` semantics). It does not instantiate the full
  `SdkController` (McpHub/AuthService/StateManager constructor weight); that is the same
  seam the BTCONT01 family qualifies.
- It does not qualify `notify=false` marker semantics (unchanged, and not consulted by
  Site A or Site B) nor host wiring that provides NEITHER ownership accessor (the known
  P1 `OC3` gap, unchanged and outside this ACT).
- Historical incident causality is unchanged and remains
  `ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN`.

## H. Disposition

`DEFERRED_OWNERSHIP_LIFECYCLE_QUALIFIED`, obtained by one bounded repair of the
previously-unqualified discharge boundary. The EOC02 `done`-boundary repair is
preserved unchanged.
