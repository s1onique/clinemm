# HOJO-01 — Delivery boundary + settlement path seam identification

ACT: `ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01`
Item: `delivery-boundary-inspection`
ENTRY_HEAD: `4b2574273d482b2450929dc7bc8929b69289dfc1`
Date: 2026-08-12

All line references are against ENTRY_HEAD. Every seam below is an INCUMBENT
production seam; no new job registry, delivery subsystem or persistence
authority is proposed.

## 1. Notify-enabled terminal result transport (the incumbent wake path)

| Seam | Location | Fact |
| --- | --- | --- |
| Prompt formatter | `apps/vscode/src/sdk/background-notify-coordinator.ts:456` (`formatTerminalWakePrompt`) | Builds the bounded wake prompt (`<bounded-output>` delimited). |
| Stable prompt identity | `background-notify-coordinator.ts:228` (`BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX`) | Runtime-generated fingerprint, not user text. |
| Coordinator → host callback | `background-notify-coordinator.ts:1268` (`enqueueTerminalWake` option), wired at `:2117` | The coordinator calls the host to deliver a wake. |
| Production callback | `apps/vscode/src/sdk/SdkController.ts:861` (`buildSdkControllerEnqueueTerminalWake`) | Single host-owned realization. |
| Transport | `SdkController.ts:907` → `active.sdkHost.send({ sessionId, prompt, delivery: "queue", jobId })` | Delivers via the pending-prompt queue, carrying the originating `jobId`. |

Consequence: notify-enabled delivery is a **new turn**. It is an interruption by
construction — correct for the notify preference, wrong for default non-notify
jobs.

## 2. Pending-prompt consumer

| Seam | Location |
| --- | --- |
| Host prompt surface | `sdk/packages/core/src/runtime/host/local-runtime-host.ts:455` (`public readonly pendingPrompts`) |
| Queue controller | `local-runtime-host.ts:600` (`new PendingPromptsController(...)`) |
| Turn entry | `local-runtime-host.ts:2223` (`async runTurn(input: SendSessionInput)`) |
| Enqueue | `local-runtime-host.ts:2273` (`pendingPromptsController.enqueue(...)`) |
| Self-drain | `local-runtime-host.ts:2372`, `:3527` (`void ...drain(sessionId)`) |

Consequence: the queue is the only channel that can *start* a turn. Using it for
a non-notify job reproduces the unnecessary interruption the ACT forbids.

## 3. Safe model request / context construction boundary (THE delivery seam)

| Seam | Location | Fact |
| --- | --- | --- |
| Request construction | `sdk/packages/agents/src/agent-runtime.ts:7265` (`prepareTurnForModelRequest`) | Compaction / context pipeline runs HERE first. |
| Host hook chain | `agent-runtime.ts:7274` (`for (const hook of this.hooks.beforeModel)`) | Each hook may REPLACE `request.messages` (`:7281-7283`), `tools`, or `options`. |
| Post-dispatch boundary | `sdk/packages/shared/src/agent.ts:1206` (`afterModel`) | Available anchor for evidence-completed settlement. |
| Incumbent append precedent | `apps/vscode/src/sdk/hooks-adapter.ts:571` (`async beforeModel(ctx)`) | Already appends host-authored context as exactly ONE trailing message (`:604-627`), preserving provider-cache shape. |
| Hook bag construction | `hooks-adapter.ts:173` (`buildAgentHooks`) | Production bag factory. |
| Production wiring | `apps/vscode/src/sdk/cline-session-factory.ts:1782` (`buildAgentHooks(StateManager.get())`) | The bag that reaches every session. |
| Effective bag → runtime | `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts:1727` (`createRuntimeHooks`) → `:1544` (`hooks: this.createRuntimeHooks()`) | The bag is installed on the real `AgentRuntime`. |

Consequence: this is the only incumbent boundary that is **per-request,
protocol-valid, model-facing and non-interrupting**, and it is also the accepted
precedent for host-authored appended context. A non-notify terminal fact can be
transported here at the next legitimate inference boundary with no new turn.
Construction is NOT proof of dispatch, so settlement must be tied to a point
at/after the request is actually dispatched (`afterModel`,
`agent.ts:1206`) — never to construction.


## 4. Non-notify observation retention (what is owed today)

| Seam | Location | Fact |
| --- | --- | --- |
| Obligation established | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:2188` (`recordNonNotifyTerminalObservation`) | Registered at the RUNNING handoff for `notifyOnCompletion !== true` (`:1261`, `:2148-2153`). |
| Coordinator registration | `background-notify-coordinator.ts:2980` | Keyed by `jobId`; owner triple stored as value; idempotent (`Map.set`). |
| Compact receipt | `background-notify-coordinator.ts:3172` (`recordTerminalReceipt`) | Records state / exitCode / reason / containment; `outputRetained: false` (`:317`, `:3249`, `:3279`, `:3418`) — NO output retained. |
| Receipt seam | `background-notify-coordinator.ts:5663` (`recordTerminalReceiptFromLifecycle`) | Called by `SdkController.handleCommandJobLifecycle` (`SdkController.ts:7732` → `:7761`). |
| Bounded stores | `background-notify-coordinator.ts:77` (`MAX_TERMINAL_RECEIPTS = 128`), `:129` (`MAX_OBSERVATION_CAPACITY`) | Backing is bounded; capacity pressure is a real, reachable condition. |
| Outstanding count | `background-notify-coordinator.ts:2903` (`unconsumedTerminalCountForOwner`) | Union: live markers + held terminal results + non-notify observations. |
| Outstanding ids | `background-notify-coordinator.ts:2942` (`unconsumedOwnedTerminalJobIdsForOwner`) | Same union with stable order — directly usable for batching. |

Critically: bounded OUTPUT for a non-notify job is NOT retained. The only place
the terminal stdout is in hand is the notify path's `consumeTerminal` input
(`vscode-run-commands-tool.ts:2107`, `outputTail: snapshot.stdout?.slice(-1024)`)
plus the manager's bounded terminal snapshot, which its FIFO reclaims. Any
delivery repair must retain the required bounded evidence BEFORE that reclaim,
or state truthfully that only identity + exit status were delivered.

## 5. HCE-01 batch-drain mechanism (existing, model-originated)

| Seam | Location | Fact |
| --- | --- | --- |
| Batch input | `apps/vscode/src/sdk/command-status-tool.ts:326` (`allOutstanding === true`) | ONE model-facing call observes MANY identities. |
| Batch result | `command-status-tool.ts:368` | One entry per identity; no inaccessible tail. |
| Settlement calls | `command-status-tool.ts:799`, `:839` | Both call `consumeNonNotifyTerminalObservation`. |

Consequence: multi-identity batching already exists and is reusable as the SHAPE
of a host-authored delivery (one message naming N identities). It remains

## 6. Settlement path (existing, exactly-once)

| Seam | Location | Fact |
| --- | --- | --- |
| Non-notify settlement | `background-notify-coordinator.ts:3040` (`consumeNonNotifyTerminalObservation`) | Owner-mismatch guarded; no-op when the obligation is absent/already consumed. |
| Single credit release | `background-notify-coordinator.ts:2469` (`settleObligationCredit`) | Releases every capacity-bearing representation of that obligation and advances the progress revision ONCE. |
| Causal drain notification | `background-notify-coordinator.ts:3076` (`notifyOwnedTerminalSetDrained`) | Re-enters the incumbent completion-barrier re-evaluation; no polling, no timer. |
| Barrier reads | `SdkController.ts:3411` (`getUnconsumedOwnedTerminalResultCount`), `:3421` (`getUnconsumedOwnedTerminalJobIds`), `:3445` (`getIrrecoverableOwnedTerminalJobIds`) | The BCB01 §0.1 admission inputs. |

Today the ONLY callers of non-notify settlement are the model-driven
`command_status` paths (`command-status-tool.ts:799`, `:839`). That is exactly
the mandatory-polling dependency this ACT removes.

## 7. Completion continuation authority (the completion-first path)

| Seam | Location | Fact |
| --- | --- | --- |
| Prompt formatter | `background-notify-coordinator.ts:672` (`formatCompletionContinuationPrompt`), prefix at `:519` | The current footer INSTRUCTS the model to poll `command_status` per held id. |
| Production callback | `SdkController.ts:967` (`buildSdkControllerEnqueueCompletionContinuation`) | Builds the prompt (`:1092`) and sends it. |
| Transport | `SdkController.ts:1110` (`active.sdkHost.send({ ..., runtimeControlKind: "completion_continuation_control" })`) | Incumbent trusted continuation channel (`recordSdkHostSendEntered()` at `:1108`). |
| Trigger | `sdk-session-event-coordinator.ts:3681` (`enqueueCompletionContinuationIfHeld`) | Driven by `reevaluateDeferredCompletionBarrier` (`:2630`, `:3031`). |
| Held-set reads | `sdk-session-event-coordinator.ts:2933` (count), `:2966` / `:3548` (ids) | Wired from `SdkController.ts:3411` / `:3421`. |

Consequence: the completion-first path already owns an incumbent, protocol-valid,
trusted continuation that names the held identities. Replacing its poll
INSTRUCTION with the actual retained terminal facts is an EXTENSION of this
mechanism, not a new delivery subsystem.

## 8. Conclusion — the smallest incumbent-compatible delivery seam

1. **Transport (non-notify)** — extend the incumbent `beforeModel` hook chain
   (`agent-runtime.ts:7274`; bag from `hooks-adapter.ts:173` / `:571`, wired at
   `cline-session-factory.ts:1782`) to append ONE bounded host-authored message
   naming all available terminal identities (batched, mirroring the HCE-01 batch
   shape). Non-interrupting, per-request, cache-shape preserving.
2. **Settlement** — after the request is actually dispatched (`afterModel`,
   `agent.ts:1206`), settle exactly once via
   `consumeNonNotifyTerminalObservation` → `settleObligationCredit`
   (`background-notify-coordinator.ts:3040` / `:2469`). Settlement on
   construction alone is forbidden.
3. **Completion-first** — replace the poll instruction in
   `formatCompletionContinuationPrompt` (`background-notify-coordinator.ts:672`)
   with the actual retained terminal facts, keeping the existing
   `buildSdkControllerEnqueueCompletionContinuation` /
   `sdkHost.send(runtimeControlKind: "completion_continuation_control")` channel
   (`SdkController.ts:967` / `:1110`).
4. **Evidence retention** — the compact receipt carries no output
   (`outputRetained: false`). The repair must retain required bounded stdout at
   the terminalization seam before the manager's FIFO reclaims it, or deliver
   identity + exit status only without implying output was delivered.
5. **Preserved unchanged** — the pending-prompt queue
   (`local-runtime-host.ts:455` / `:2273`) stays the notify-enabled interrupt
   channel ONLY; `command_status` (`command-status-tool.ts:326` / `:368`) stays
   an optional explicit inspection operation, including races with automatic
   settlement; `durableJobLifecycle` stays unbound in production.

available as the optional explicit inspection operation.
