# 06 — Production transitions (actual, not idealized)

Legend: `E` = execution authority (`CommandJobManager`), `C` = coordinator
ownership collections, `T` = tool layer (`command-status-tool.ts`), `D` =
non-notify delivery hook, `L` = TWL completion hold, `R` = agent runtime.

## Actual ordering discovered

```
launch (T/R) ──► E: running
                    │
                    ├─ job exits ──► E: terminal snapshot  (execution completed)
                    │                   │
                    │                   ├─► C: marker (notify-owned) | held queue | non-notify observation
                    │                   │        (terminal result PUBLISHED into ownership)
                    │                   │
                    │                   ├─► notify path: wake enqueue ──► R turn (interruption)
                    │                   └─► non-notify path: D claims at beforeModel
                    │                            ──► afterModel settles (delivered)
                    │
                    └─ model observation (T): status / awaitTerminal / allOutstanding
                             ├─ terminal snapshot returned  (observation DELIVERED)
                             └─ settlement attempt: Path B resolveObligation | Path C consumeNonNotify
                                        └─► identity must LEAVE C
```

`L` reads **C** (via `SdkController:2352`), never `T`'s returned payload. So
"the model saw it" and "the obligation is settled" are independent facts.

## Representative paths

| Path | Contract | Actual implementation | Status |
|---|---|---|---|
| P1 running → await → terminal | await resolves on the terminal transition with zero wait-induced inference | `manager.awaitTerminal` suspends on the exit transition; bounded `waitMs` is mutually exclusive with `awaitTerminal` (refused) | matches contract (hoba01 PASS) |
| P2 already terminal → await | return the available result without an execution wait | `manager.status`/`awaitTerminal` return immediately for a terminal job | matches contract (LIVE msgs 383/385; hoba01 PASS) |
| P3 running → terminal → notification → handoff | one logical completion, wake is the sole completion authority | coordinator marker + wake prompt; `discardQueuedWake` arbitrates a superseding Path B | NOT_EXECUTED in this ACT |
| P4 terminal → queued notification → explicit await | the await must conserve the canonical result and not create a second obligation | Path B `resolveObligation` drains the marker when the observation is terminal; the queued wake is discarded | NOT_EXECUTED (unit-level a2w0w1 PASS) |
| P5 await → terminal → notification arrival | a late notification must be suppressed/coalesced by valid settlement | **OBSERVED LIVE AS REDUNDANT**: notification for `cmd_mxoxbdte796fswu9` (msg 305) arrived after the model had already awaited that same job to `exited 0` (msg 95) | LIVE discrepancy (P1 class) |
| P6 terminal observation → completion attempt | a genuinely required unobserved result must bar completion; a settled one must not | `L` re-enumerates `C`; LIVE evidence shows the hold persisting across 6 terminal observations and 5 verified submits | **LIVE DEFECT CANDIDATE, cause unresolved** |
| P7 notification burst → admission → continuation | temporarily blocked delivery must progress once the blocker clears | not exercised | NOT_EXECUTED |
| P8 cancellation / epoch change → late terminal | late observation cannot settle another task's obligation | not exercised | NOT_EXECUTED |
| P9 restoration → previously terminal job | required results must not be lost on restore | not exercised | NOT_EXECUTED |

## Races that are real in this source (structural)

1. **Settlement vs completion read.** `L` reads `C` on every completion attempt;
   the drain in `T` settles `C` *after* returning the payload. Any settlement
   that does not remove the identity (wrong bucket, or a bucket the single-job
   path does not drain) is invisible to the model, which only sees `ok:true`.
2. **Delivery claim vs settlement.** `D` claims in `beforeModel` and settles in
   `afterModel`; a request that fails between construction and dispatch leaves
   facts pending (by design) — repeated inference over unchanged state is
   possible but bounded.
3. **Fail-open barrier.** A throwing/unavailable provider makes `L` answer
   "nothing outstanding", releasing completion for a genuinely unobserved
   required result (`session-host.ts:2501-2504`).
4. **Distributed representation.** Three collections + reserved markers can
   represent one logical terminal observation more than once; the accessor does
   not de-duplicate.
