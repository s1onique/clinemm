# TANC-01-C1 — W3. Ordering and state lifetime

## Preferred disjunct TESTED and REFUTED

W3 requires `canonicalObservationDeliveredJobIds` to be **either eliminated** in
favour of an incumbent lifecycle-bound representation **or** explicitly
qualified and bounded. The preferred disjunct (elimination) was attempted on the
real source and refuted by execution.

Change applied to `apps/vscode/src/sdk/background-notify-coordinator.ts`,
confined to four removals:

| Removed | Site |
| --- | --- |
| field declaration | `canonicalObservationDeliveredJobIds` |
| `add(input.jobId)` | `resolveObligation` |
| wake-creation `has`/`delete`/`recordDecision`/`runAcknowledgedSettlement`/`return` block | `dispatchAndTrackWake` |
| `clear()` | `dispose` |

Zero references to the identifier remained afterwards.

Executed (`bun x vitest run --root apps/vscode …tanc01.red.test.ts`):
**2 failed | 3 passed (5)**

```
TANC-GREEN-01            FAIL  redundant continuations expected 0, got 1
TANC-CONSERVATION-02     FAIL  expected 0, got 1
TANC-CONSERVATION-01     PASS
TANC-ABLATION-01         PASS
TANC-CONSERVATION-03     PASS
```

## This corrects W1's inference

W1 reasoned that draining the marker at observation time would make a later
`consumeTerminal` return `no_marker`, leaving the wake-creation branch
"unreachable-by-design" and therefore free to delete. **The RED result disproves
that.** In the parent composition the wake is still admitted, and the
creation-time branch is precisely what stops the duplicate continuation. The
state is **load-bearing**, not redundant.

## Regression not left in the tree

`git checkout -- apps/vscode/src/sdk/background-notify-coordinator.ts` restored
the production file; `git status --short` no longer lists it as modified and the
identifier count is back to 5. Re-verified after restoration:

```
…tanc01.red.test.ts          5 passed (5)     (all five parent witnesses GREEN again)
vitest.config.tanc01c1-w2.ts 1 passed (1)     (W2 measurement reproduces:
                                               incumbent dispatches 2 / notification-caused 1,
                                               repaired dispatches 1 / notification-caused 0)
```

## Therefore the second disjunct governs

`canonicalObservationDeliveredJobIds` must be **retained and qualified**, on the
five attributes W3 names:

| Attribute | State of qualification |
| --- | --- |
| `RECIPIENT_IDENTITY_SCOPE` | **UNQUALIFIED.** Keyed on `jobId` alone. `resolveObligation` is owner-checked at its own gate, but the recorded identity carries no `(sessionId, taskId)`, so the set cannot itself distinguish recipients. |
| `JOB_ID_REUSE_GUARANTEE` | **UNQUALIFIED.** Whether `CommandJobManager` guarantees job-identity uniqueness across a coordinator lifetime has not been established. `confirmDiscard` clears a stale `wakeDeliveredJobIds` claim but nothing clears this set on reuse. |
| `LIFETIME_BOUND` | **UNQUALIFIED.** No TTL and no capacity bound. Entries are removed only on a subsequent wake creation for the same identity, on `dispose`, and on no other path. |
| `CLEANUP_AUTHORITY` | **PARTIAL.** `dispatchAndTrackWake` (delete) and `dispose` (clear). No cleanup on an ordinary observation that never produces a wake. |
| `MAXIMUM_RETENTION_CARDINALITY` | **UNMEASURED.** Bounded only by the number of distinct job identities observed per coordinator lifetime. |

## Why this waits rather than proceeds

Every remaining item is downstream of one unresolved decision: **when may the
observation be treated as delivered**, and therefore when may the notification
marker be destroyed and this identity released. That is the same prerequisite
W1 reported, and it is not a bounded edit:

- Deferring the marker drain until the runtime conversation commit
  (`sdk/packages/agents/src/agent-runtime.ts:7374`) changes when the completion
  barrier may commit — the "new completion authority" the review forbids
  introducing unilaterally.
- A `LIFETIME_BOUND` or `CLEANUP_AUTHORITY` invented before that decision would
  be TTL-based or arbitrary-window correctness, which W3 explicitly forbids.

The ordering-matrix rows that additionally require a queued-wake host adapter
(`wake fully queued first`, `enqueue in flight`, `wake already dispatched`) also
need a composition carrying a real `discardQueuedWake` adapter; the W2 harness
deliberately has none (`not_found`), so those rows are not reachable there.

No `TERMINAL_AWAIT_NOTIFICATION_COALESCENCE_SOURCE_QUALIFIED` is claimed.
