# CHRP-01 — W2 causal discriminator: the first violated invariant

**Item:** `chrp01-w2-discriminate`
**Probe:** `apps/vscode/src/sdk/__tests__/completion-held-result-progress01.chrp01.test.ts`
(CHRP-01-C — the discriminator probe; it PASSES because it asserts the
discriminating observations, not a repaired behaviour).

## Observed evidence (CHRP-01-C, verbatim)

```
[CHRP01-C] representations before observation: {"notificationMarkers":0,"reservedMarkers":1,"heldTerminalResults":1,"nonNotifyObservations":0,"primaryReceipts":1,"secondaryReceipts":0}
[CHRP01-C] hasActiveNotify(j1): false
[CHRP01-C] command_status: {"ok":true,"jobId":"cmd_mxaoix3mcztwfg6e","state":"exited",...}
[CHRP01-C] resolveObligation(j1) AFTER observation: {"kind":"no_marker","jobId":"cmd_mxaoix3mcztwfg6e"}
[CHRP01-C] representations after observation: {"notificationMarkers":0,"reservedMarkers":1,"heldTerminalResults":1,"nonNotifyObservations":0,"primaryReceipts":1,"secondaryReceipts":0}
[CHRP01-C] count after observation: 1
[CHRP01-C] consumeTerminalReceipt(j1): {"kind":"resolved","receipt":{...}}
[CHRP01-C] representations after receipt path: {"notificationMarkers":0,"reservedMarkers":0,"heldTerminalResults":0,"nonNotifyObservations":0,"primaryReceipts":0,"secondaryReceipts":0}
[CHRP01-C] count after receipt path: 0
```

Four facts are observed, not inferred:

1. The obligation for `j1` occupies THREE representations — a reserved
   marker, a parked held notification, and a compact receipt — and NO live
   notification marker (`notificationMarkers: 0`, `hasActiveNotify(j1) === false`).
   This is the state a `held` consume-terminal verdict leaves behind
   (`Policy.elm` P4: `remainingNotify > 0 -> Held`).
2. The canonical observation EXECUTED and returned the terminal fact
   (`command_status` → `ok: true`, `state: "exited"`).
3. The observation did NOT settle the obligation: every representation is
   unchanged and the count is still `1`; `resolveObligation(j1)` returns
   `no_marker`.
4. Routing the SAME observation for the SAME jobId through a path that calls
   the coordinator's single authoritative settlement path
   (`settleObligationCredit`, reached from `consumeTerminalReceipt`) releases
   EVERY representation (`reservedMarkers 1→0`, `heldTerminalResults 1→0`,
   `primaryReceipts 1→0`) and the count goes `1→0`.
## The first violated invariant

> **INV-1 — the canonical observation of a terminal fact SETTLES the
> obligation for the observed jobId, in every representation that obligation
> can occupy.**

This is not an invented contract. It is the codebase's OWN contract, stated
in `releaseSettledHeldNotification`
(`apps/vscode/src/sdk/background-notify-coordinator.ts:2111-2124`):

> "A `held` terminal verdict parks the terminal notification in
> `heldTerminalResults` until the owner's next drain flushes the batch. **If
> the obligation was already SETTLED (the owner observed the terminal fact
> through the canonical `command_status` path), that parked notification is
> stale** …"

and in `command-status-tool.ts` (the canonical consumer):

> "The act of returning the terminal snapshot to the agent IS the consumption
> event …"

INV-1 is violated for the reserved-marker/held-notification representation
class. The observation drains are gated on the LIVE marker:

- Path B (`command-status-tool.ts:481`) calls `resolveObligation`, whose
  settlement branch is `if (marker)` where
  `marker = this.notificationMarkers.get(input.jobId)`
  (`background-notify-coordinator.ts:4007`, `:4020-4022`). A Path-A-consumed
  marker lives in `reservedMarkers`, so `marker` is `undefined`, the
  `settleObligationCredit` branch is skipped, and the outcome is
  `no_marker` (observed).
- Path C (`command-status-tool.ts:523`) calls
  `consumeNonNotifyTerminalObservation`, which early-returns unless a
  `nonNotifyTerminalObservations` entry exists
  (`background-notify-coordinator.ts:2689-2690`). A notify-owned result has
  none, so it is a no-op (observed: `nonNotifyObservations: 0` throughout).

Both observation drains were attempted and neither settled the obligation.

## Why the release mechanism is NOT the defect

`settleObligationCredit` (`background-notify-coordinator.ts:2160`) is the
SINGLE authoritative settlement path and already releases every
representation — it deletes the live marker, the non-notify observation, and
calls BOTH `releaseSettledObligationRepresentations` (reserved marker,
primary/secondary receipt, attached permit) and
`releaseSettledHeldNotification` (the parked held notification). Fact 4 above
proves it works on exactly this obligation: routing the observation through a
path that calls it released all three representations and dropped the count
to 0.

## Contracts inspected and found NOT violated

- **Continuation-progress contract** —
  `apps/vscode/elm/completion-continuation-control/src/Policy.elm`
  (`classifyHeldSetProgress`, P2: `NoProgress`/`PassiveAccumulation` →
  `FailClosed StalledNoProgress`). With an unchanged held set the kernel
  correctly returns the stalled verdict. This contract behaved CORRECTLY:
  the historical `stalledNoProgress: 4` is the *downstream consequence* of
  the unchanged held set, not the first violation. Once the obligation is
  settled the held set contracts, which the same kernel classifies as
  `ContractionOrMembershipShift` and releases.
- **Result-consumption contracts** — `settleObligationCredit`,
  `releaseSettledObligationRepresentations`, `releaseSettledHeldNotification`,
  `resolveObligation`, `consumeNonNotifyTerminalObservation`,
  `consumeTerminalReceipt`: all behave as documented; the release machinery
  is correct and complete (fact 4).
- **No new infrastructure is proposed.** The repair must route the existing
  canonical observation into the existing authoritative settlement path for
  the reserved-marker/held-notification representation class.

## Causal chain (now complete)

1. A notify-owned job reaches terminal while another notify marker is live →
   the consume-terminal verdict is `Held` → the obligation is parked
   (reserved marker + held notification + receipt).
2. The barrier holds the completion on
   `unconsumedOwnedTerminalResultsForC10 > 0`; a coalesced continuation is
   DELIVERED, instructing the model to `command_status` the held jobId.
3. The model DOES observe the terminal fact, but the observation does not
   settle the obligation (INV-1 violated) → the held set is unchanged.
4. The next continuation attempt is classified `NoProgress` by the (correct)
   Elm kernel → fail closed → no second continuation → the barrier holds
   forever with no running owner and no outstanding autonomous work.

This reproduces the historical witness exactly: `unconsumedOwnedTerminalResultsForC10: 1`
at BOTH completion attempts, `heldJobIdsCountLast: 1`,
`enqueueCompletionContinuationInvoked: 1`, `delivered: 1`, `stalledNoProgress: 4`,
`ownerStillRunningForC10: false`, `outstandingAutonomousWork: false`,
`canObserveHeldResults: true`.

**Necessity of the missing link:** the ONLY difference between the failing
observation (fact 3) and the succeeding one (fact 4) is whether
`settleObligationCredit(jobId)` is reached. No new infrastructure is needed;
the existing authoritative settlement path is simply not reachable from the
ordinary observation for this representation class.



