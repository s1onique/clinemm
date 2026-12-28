# W1 — CONNECTED OWNED-RESULT RED AND DISCRIMINATOR

ACT: `ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01`
Work item: `W1-connected-owned-result-red`
Evidence class: **REAL_PRODUCTION_SEAM** (real job ownership + real compiled E3.1 kernel + real receiving decision; the accepted-non-success classification is driven through the real translator on a controlled terminal event — not a full AgentRuntime run).

## 1. Witness source and invocation

New production-seam witness file:

    apps/vscode/src/sdk/__tests__/task-work-ledger.marker-independent-owned-result-entitlement01.c5.w1.test.ts

Canonical invocation (single command):

    ~/.bun/bin/bun --cwd=apps/vscode x vitest run --config vitest.config.stq01c3.ts \
      src/sdk/__tests__/task-work-ledger.marker-independent-owned-result-entitlement01.c5.w1.test.ts

Result on ENTRY (pre-repair candidate): **6 tests / 6 passed**.
Terminal command observation: `command-job:cmd_my73q424m44k0wpe`.

## 2. What is REAL (not fabricated)

- `CommandJobManager` (real subprocess): `printf 'C5-OWNED-RESULT-<tag>\n'` → real terminal snapshot with
  distinctive stdout, `state = exited`, `exitCode = 0`.
  Environment: `CLINEMM_EXPERIMENTAL_SANDBOX = "off"` (the incumbent real-subprocess suites' pattern, so the
  classic spawned child is used).
- `BackgroundNotifyCoordinator` ownership: `recordNonNotifyTerminalObservation({jobId, sessionId, taskId})`
  (`kind = "recorded"`) + `recordTerminalReceipt(...)`, owner triple = the real session/task.
- The coordinator's providers delegate owner-scoped to that REAL coordinator:
  `getUnconsumedOwnedTerminalResultCount` / `getUnconsumedOwnedTerminalJobIds`.
  No count/ID is fabricated; no pending count is assigned to zero.
- The REAL compiled E3.1 kernel (`vendor/deferred-completion-barrier.js`, default loader) consulted by the
  REAL `SdkSessionEventCoordinator` (`enqueueCompletionContinuationIfHeld` / `reevaluateDeferredCompletionBarrier`).
- Accepted controlled non-success driven through the REAL translator:
  `translateSessionEvent({type:"agent_event", payload:{sessionId, event:{type:"done", reason:"aborted", runId}}})`
  ⇒ `MessageTranslatorState.wasTurnInterrupted() === true`.

## 3. Stable keys and observed evidence (representative ENTRY run)

Common keys: sessionId/taskId = `session-c5-w1-owned-result`; epoch = 0; job identity per observation below.

| ID | jobId | outcomeKind | enqueues | retainedCount | completedWrites |
|---|---|---|---:|---:|---:|
| R1 (marker absent, real owned result, accepted non-success) | `cmd_my73qaeaa79okesn` | `request_superseded` | 0 | 1 | 0 |
| R2 (marker cleared by real reevaluate; FRESH settlement) | `cmd_my73qaf8tyz9awj3` | `request_superseded` | 0 | 1 | 0 |
| R2b (old marker-bound request racing the clear) | `cmd_my73qafoygi52p2x` | `request_superseded` | 0 | 1 | 0 |
| R3 (positive control: valid incumbent marker) | `cmd_my73qafy23cyk44a` | `delivered` | 1 | — | 0 |
| R4 foreign owner (ownership gate) | — | `not_held` | 0 | — | 0 |
| R4 valid owner + marker absent | `cmd_my73qages92ogm7f` | `request_superseded` | 0 | 1 | 0 |

### R1 — connected RED reproduced
- `distinctiveOutput = true`; `jobState = exited`; `jobExitCode = 0`.
- `ownedIds = [jobId]`, `ownedCount = 1` (real ownership, real coordinator).
- `acceptedNonSuccess = true`; `markerAbsent = true`.
- `outcomeKind = request_superseded`, `enqueues = 0`, `retainedCount = 1`, `retainedIds = [jobId]`,
  `completedWrites = 0`, `currentPhase = idle`.

### R2 / R2b — marker cleared, fresh vs old request distinguished
- Real `reevaluateDeferredCompletionBarrier()` after accepted non-success discarded the held marker with no
  completed write (`markerCleared = true`, `completedWrites = 0`).
- A FRESH settlement request with the same real ownership → `request_superseded`, no enqueue, result retained.
- R2b: an OLD marker-bound request whose marker is cleared while the consult is in flight →
  `request_superseded` (liveStateDrifted), never fallback-granted.

### R3 — positive control (valid incumbent marker)
- Marker matched session/task/epoch; no accepted non-success.
- E3.1 consult facts: `liveMarkerPresent = true`, `markerEpoch = 0`, `heldJobCount = 1`.
- `outcomeKind = delivered`, `enqueues = 1`, `enqueued heldJobIds = [jobId]` (real job identity).

### R4 — authority discriminator
- Foreign owner: `unconsumedTerminalCountForOwner("session-foreign", TASK_ID) = 0`,
  `ownedIds = []` ⇒ `outcomeKind = not_held` at the ownership gate. **E3.1 was never consulted.**
- Valid owner, marker absent: E3.1 WAS consulted exactly once with
  `sessionId` matched, `heldJobCount = 1`, `liveMarkerPresent = false`, `markerEpoch = -1`
  ⇒ `outcomeKind = request_superseded`. **The E3.1 rejection is the first blocking seam.**

## 4. Necessity discriminator (test-execution only, no production bytes modified)

`R1-NECESSITY`: same connected wiring as R1 (real job, real ownership, accepted non-success, marker absent).
The test injects an `invokeForProduction` wrapper that FIRST consults the REAL compiled kernel on the SAME
facts, then substitutes ONLY the kernel's `reject_stale_identity` directive (for `liveMarkerPresent = false`)
with a hypothetical `permit_enqueue`. No production source, compiled asset or validator is touched.

Observed:
- REAL kernel directive: `reject_stale_identity`, **reason = `session_mismatch`** (P1 compares
  `facts.sessionId` against the empty `markerSessionId` sentinel of the absent marker — precedence P1 before
  P2 `marker_absent`).
- After substituting ONLY that rejection: `outcomeKind = delivered`, `enqueues = 1`,
  `enqueuedHeldJobIds = [cmd_my73qagnjghee709]`, `completedWrites = 0`.

⇒ The E3.1 rejection is the sole load-bearing blocker between the really-owned unconsumed terminal result
and the bounded continuation enqueue. No completion is granted by the discriminator.

## 5. W1 exit

- R1 RED reproduced with real ownership (REAL_PRODUCTION_SEAM), not controlled-input facts.
- R2/R2b marker clearing and fresh-vs-old request distinction captured.
- R3 positive control: valid incumbent marker is admitted (`delivered`, enqueued the real jobId).
- R4 authority discriminator: foreign owner denied at the ownership gate BEFORE E3.1; valid owner + marker
  absent denied BY E3.1 (first blocking seam).
- Necessity isolated by the smallest reversible discriminator; production bytes unchanged.

W1 EXIT: satisfied. Follow-on obligation: W2 (narrowly authorized E3.1 entitlement repair + connected GREEN).


