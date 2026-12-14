# TANC-01 — 02. Repair and ablation

## Changed files

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/background-notify-coordinator.ts` | +108/−3: two-half coalescence, no new registry, no timer, no new authority |
| `apps/vscode/src/sdk/__tests__/terminal-await-notification-coalescence01.tanc01.red.test.ts` | new production-seam witness (5 cases) |

## Incumbent authority reused

`discardQueuedWakeForJobIdOnHost` — the identity-exact dual-delivery adapter
already present and qualified by TWSR-01. It matches
`BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX` and a whole-line `Job: <jobId>`, so it
cannot touch unrelated prompts. No new deduplication registry, database,
scheduler, completion authority or task-ledger transition was introduced.

## Reconciliation point

1. `resolveObligation` (the authoritative canonical-observation settlement)
   now records the delivered terminal identity in
   `canonicalObservationDeliveredJobIds` and **always offers** the equivalent
   wake to the discard adapter. The offer is no longer gated on the transient
   in-memory trackers — `not_found` is a no-op, so a second call is idempotent.
2. `dispatchAndTrackWake` coalesces **at wake creation** when the canonical
   observation already delivered for that job identity: the obligation is
   settled through `runAcknowledgedSettlement`, the decision
   `wake_coalesced_canonical_observation_delivered` is recorded, and no wake is
   authorized.
3. `confirmDiscard` also deletes the stale `wakeDeliveredJobIds` claim on a
   confirmed removal, so a reused identity cannot inherit a stale claim.

Both halves are required because `canonicalObservationDeliveredJobIds` is
process-ephemeral (`dispose` clears it) and the orderings differ: observation
first (half 2 fires) and wake first (half 1 fires).

## Ablation

The ablation changes exactly one thing: the canonical observation is not offered
to the arbitration (the status tool is composed without the coordinator, which
production itself permits). Command, await, wake, transport, runtime, model and
accounting are identical.

```
ABLATION (arbitration omitted): redundant_notification_continuations=1
GREEN    (arbitration wired):   redundant_notification_continuations=0
```

`REPAIRED` therefore removes the effect and the ablation restores it — the
difference is attributable to the repair, not to the harness.

No permanent production ablation switch was added.
