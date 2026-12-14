# TANC-01-C1 — W1. Canonical observation delivery authority

## Required answer

```
CANONICAL_OBSERVATION_COMMITTED_DELIVERY_EQUIVALENCE=REFUTED
```

`resolveObligation()` is **not** protected by an incumbent committed-delivery
guarantee. It is invoked strictly *before* the observation it is treated as
evidence of even exists.

## The chain, traced at the production seam

```
resolveObligation                      command-status-tool.ts:948   (coordinator records "delivered")
  -> tool result construction           command-status-tool.ts:1042-1062
  -> tool return value
  -> runtime tool-result acceptance     (not observed by the decision)
  -> session/task ownership validation  (already done by resolveActiveOwner)
  -> model-visible result delivery      (not observed by the decision)
  -> continuation admission             (not observed by the decision)
```

`canonicalObservationDeliveredJobIds.add(input.jobId)`
(`background-notify-coordinator.ts:6291`) therefore fires before the runtime has
received the tool's return value at all. Every step after line 948 is
unobserved by the coalescence decision.

The incumbent comment at `command-status-tool.ts:919-923` (AAW-01) asserts the
same equivalence ("the originating turn now owns the terminal result"). That is
an assumption recorded at the same boundary, not a proven commitment, and it is
subject to the same objection.

## Executed evidence

Witness: `apps/vscode/src/sdk/__tests__/terminal-await-notification-coalescence01-c1.tanc01c1.test.ts`
(`~/.bun/bin/bun x vitest run --root apps/vscode …`).

Two facts are established by execution, not by reading:

| Witness | Result |
| --- | --- |
| `TANC01C1-ORDERING` | **PASS** — `resolveObligation` fired while the tool result did not yet exist |
| `TANC01C1-FAILED-DELIVERY` | **RED** — `equivalentNotificationSuppressed=true`, `terminalInformationDelivered=false` |

Recorded outcome for the failed-delivery arm:

```
TERMINAL_OBSERVATION_AVAILABLE=true
ALTERNATE_DELIVERY_COMMITTED=false
EQUIVALENT_NOTIFICATION_SUPPRESSED=true      <-- REQUIRED false
TERMINAL_INFORMATION_LOST=true               <-- REQUIRED NOT_LOST
PUBLICATION_DECISIONS=[{"decision":"no_marker"}]
```

`no_marker` is the decisive observable: the canonical observation had already
drained the notification marker, so when the terminal publication arrived the
coordinator could find nothing to notify. With no committed delivery either,
**both routes are gone and the authoritative terminal fact is lost.** The
review's adversarial ordering (F02 steps 1-6) is therefore not merely
unexcluded — it is reproduced.

Pre-repair status of the delivered arm, for contrast (`TANC01C1-ORDERING`):

```
ALTERNATE_DELIVERY_COMMITTED=true
EQUIVALENT_NOTIFICATION_SUPPRESSED=true
TERMINAL_INFORMATION_DELIVERED=true
```

The repair therefore does remove the duplicate notification **content**, and W0's
reclassification stands. What it does not do is establish that removing it is
safe.

## Honest limitations of this capture

- **Wake-creation non-vacuity is NOT established.** With the marker intact and
  no canonical observation, this composition's `consumeTerminal` recorded **no
  decision at all** and dispatched no wake (`TANC01C1-CONTROL-LIMITATION`,
  recorded rather than asserted away). The incumbent Elm `consumeTerminal`
  policy did not reach its `drained` arm in this harness. The `no_marker`
  observation above is therefore evidence about **marker draining**, which is
  exactly the mechanism under test, but the *wake-creation* leg of the ordering
  matrix is not exercised here — that is W3's obligation.
- The delivery failure is a declared substitution: a lost tool result is only
  observable by substituting the consumer of the tool's return value.
- No production change was made in W1. Per the review, production is modified
  only after the unsafe boundary is established — it now is.

## The incumbent boundary that DOES commit delivery

The runtime already has an explicit, documented delivery boundary that is
deliberately distinct from the executor's return:

```
const toolMessages = await this.executeToolCalls(toolCalls)
for (const toolMessage of toolMessages) {
    this.state.messages.push(toolMessage)      // <- COMMIT into the conversation
    this.observeToolResultDelivered(toolMessage)
    await this.emit({ type: "message-added", ... })
}
```
`sdk/packages/agents/src/agent-runtime.ts:7372-7390`

Its own comment states the distinction in the same terms this review uses:
"report the TOOL RESULT DELIVERY boundary at the REAL seam — the moment the
result becomes part of the CONVERSATION. This is deliberately NOT the executor's
return: a result can be produced and never delivered."

So the incumbent runtime DOES provide a committed, ownership-safe handoff — but
it happens **after** `executeToolCalls` returns, i.e. strictly after
`resolveObligation` at `command-status-tool.ts:948`. The coalescence decision is
taken on the wrong side of the only committed boundary in the system.

Consequences:

- `CANONICAL_OBSERVATION_COMMITTED_DELIVERY_EQUIVALENCE` is **REFUTED at the
  `resolveObligation` boundary**, and there IS an incumbent boundary
  (`agent-runtime.ts:7374`) that would guarantee equivalent authorized delivery.
  That is the boundary the review's "move or defer destructive reconciliation"
  instruction points at. No new completion authority is needed to reach it.
- Once committed at 7374 the result is retained in `state.messages` and is
  re-dispatched on retry, so a failed *provider request* does not lose it. The
  residual exposure is an abort (or an executor throw) between 948 and 7374,
  which the witness below models by construction.

## Consequence for the repair

The loss window is created by **draining the notification marker at observation
time**, not by the new `canonicalObservationDeliveredJobIds` branch alone:

1. `resolveObligation` runs `settleObligationCredit`, which removes the marker.
2. A later `consumeTerminal` then sees `no_marker`, so no wake is ever created.
3. Between the drain and the runtime commit at `agent-runtime.ts:7374` nothing
   delivers the terminal fact.

`canonicalObservationDeliveredJobIds` must be **eliminated**, not bounded: once
the marker is drained the creation-time branch it feeds
(`background-notify-coordinator.ts:5586`) is unreachable-by-design, so it buys
nothing and it is the unbounded process-local registry F04 identified.

The remaining obligation — making the destructive settlement conditional on an
actual committed handoff — is a **settlement-boundary decision, not a bounded
edit**. Deferring the marker drain until the runtime conversation commit would
also change when the completion barrier may commit, which is precisely the
"new completion authority" the review forbids introducing unilaterally. It is
therefore reported as a blocker rather than improvised here.

`TERMINAL_AWAIT_NOTIFICATION_COALESCENCE_SOURCE_QUALIFIED` is **not** claimed.
