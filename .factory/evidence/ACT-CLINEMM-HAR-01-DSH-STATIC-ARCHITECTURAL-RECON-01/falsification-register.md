# Static Adversarial Falsification Register — ACT-CLINEMM-HAR-01

Static source reasoning only. No scenario was executed and no synthetic trace or formal model was created. `RUNTIME_STATUS=NOT_EXECUTED` for every F row.

Allowed conclusions: SUPPORTED_BY_SOURCE_PATH, SOURCE_COUNTEREXAMPLE_CANDIDATE, NOT_ESTABLISHED, NOT_APPLICABLE (reason required). Reference IDs resolve in `source-index.json`. DSH commit `9e7a0955`; ClineMM commit `a4149a3e`.

| ID | Scenario (short) | DSH | ClineMM | Overall |
| --- | --- | --- | --- | --- |
| F01 | Input admitted during terminal close window | SOURCE_COUNTEREXAMPLE_CANDIDATE | NOT_ESTABLISHED | SOURCE_COUNTEREXAMPLE_CANDIDATE |
| F02 | Attempt aborted after streaming, before commitment | SUPPORTED_BY_SOURCE_PATH | NOT_ESTABLISHED | SUPPORTED_BY_SOURCE_PATH |
| F03 | Same request retried; input admitted twice | SOURCE_COUNTEREXAMPLE_CANDIDATE | NOT_ESTABLISHED | SOURCE_COUNTEREXAMPLE_CANDIDATE |
| F04 | Late event from superseded attempt | SUPPORTED_BY_SOURCE_PATH | SUPPORTED_BY_SOURCE_PATH | SUPPORTED_BY_SOURCE_PATH |
| F05 | Tool result after turn completion / during admission | SUPPORTED_BY_SOURCE_PATH | NOT_ESTABLISHED | SUPPORTED_BY_SOURCE_PATH |
| F06 | Cancellation requested, task/child still alive | NOT_ESTABLISHED | SUPPORTED_BY_SOURCE_PATH | SUPPORTED_BY_SOURCE_PATH |
| F07 | Crash between logical append, durable write, publish, resume | SOURCE_COUNTEREXAMPLE_CANDIDATE | NOT_ESTABLISHED | SOURCE_COUNTEREXAMPLE_CANDIDATE |
| F08 | Middleware changes tool request after authorization | SUPPORTED_BY_SOURCE_PATH | NOT_ESTABLISHED | SUPPORTED_BY_SOURCE_PATH |
| F09 | Reconnect/replay sees incomplete tool calls or duplicates | NOT_ESTABLISHED | NOT_ESTABLISHED | NOT_ESTABLISHED |
| F10 | Plugin fails / removed / races with active scope | SUPPORTED_BY_SOURCE_PATH | SUPPORTED_BY_SOURCE_PATH | SUPPORTED_BY_SOURCE_PATH |

Overall counts: SUPPORTED_BY_SOURCE_PATH = 6 (F02, F04, F05, F06, F08, F10); SOURCE_COUNTEREXAMPLE_CANDIDATE = 3 (F01, F03, F07); NOT_ESTABLISHED = 1 (F09); NOT_APPLICABLE = 0.

## F01 — User input admitted during the terminal decision / admission close window

- **Expected invariant**: input admitted while a turn is making its terminal decision is conserved — either claimed by a continued step or left queued exactly once for the next turn; a terminal commit is never duplicated or lost.
- **DSH static path**: `ReactLoopAgent.turn()` (DSH-08) sets `turnEnds`, then `if (turnEnds && this.inbox.nextStep.length === 0) break` after `agent/turn-stopping`, re-checking `nextStep` emptiness before break. `send()` (DSH-06) classifies `wakingAfterAbort` before the inbox insertion and calls `wakeDriver`. `kick()` finally sets idle and replays `wakeRequested && hasPending`. `inbox.hasPending` is checked after `turn/end` (DSH-08) to decide whether to open another turn.
- **Missing link / counterexample candidate**: `turn()` is `async` and the driver awaits it in `while (await this.turn())`. After the post-`turn/end` `if (!this.inbox.hasPending) return false`, control yields at the `await` boundary before `kick()`'s `finally` sets `phase` to `idle`. A `send(..., wakeup=true)` landing in that microtask window observes `phase.kind === 'running'` (not aborted, not maintenance), so `wakeDriver` returns without latching `wakeRequested`; then `finally` sets idle with `wakeRequested === false` and does not re-wake. The message is queued with no driver. Reasoned static interleaving (INFERRED), not executed.
- **ClineMM static path**: pending-prompt queue (`delivery: queue|steer`, CM-06), host `pendingPrompts` facade and authoritative count (CM-04, CM-20), deferred completion barrier and straggler guard (CM-03, CM-10), terminal commit (CM-12). The exact admission-close-window ordering in the coordinator/reducer was not traced -> NOT_ESTABLISHED.
- **Most economical future executable witness**: single-process unit test with a controlled scheduler; enqueue a waking prompt at the microtask after `turn/end` and before the driver becomes idle; assert the queue drains (a new turn starts). RED: prompt remains queued with driver idle.
- **Conclusion**: SOURCE_COUNTEREXAMPLE_CANDIDATE (DSH). Runtime status: NOT_EXECUTED.

## F02 — Provider attempt aborted after streaming output but before message/attempt commitment

- **Expected invariant**: an aborted attempt never fabricates model history; a visible streamed prefix is committed as an interrupted message with undispatched tool calls absent, and an attempt with no visible prefix is recorded as a log-only attempt.
- **DSH static path**: `step()` catch branch (DSH-09): if `signal.aborted` and `live.interruptedBlocks().length > 0` -> settle `assistant/message` with `interrupted: true`; else settle `assistant/attempt`. `AssistantStreamAttempt.settle` (DSH-16) appends durably then publishes the committed end frame; `abandon()` publishes an abandoned end frame when no durable commit occurs. `assistant/message` doc states the interrupted prefix has undispatched tool calls absent (DSH-01).
- **Missing link**: a settlement-append throw becomes an `AggregateError` (DSH-09); resume recovery for a half-published attempt was not traced. Core path is source-supported.
- **ClineMM static path**: presentation partial rows and stranded-partial recovery (CM-19); a durable attempt-only settlement kind was not located -> NOT_ESTABLISHED.
- **Most economical witness**: abort a mocked provider stream after one text chunk; assert durable state has an `interrupted:true` message or an attempt record and no committed full message. RED: streamed partial text is persisted as a committed assistant message.
- **Conclusion**: SUPPORTED_BY_SOURCE_PATH (DSH). Runtime status: NOT_EXECUTED.

## F03 — Same request retried after compaction, provider failure, or generation change; input must not be admitted twice

- **Expected invariant**: a retry of the same step must not re-admit operator messages, must keep model/tool snapshot identity, and must not start a new request series; a post-compaction request must start a new series.
- **DSH static path**: `step()` (DSH-09): `user/message` admission is guarded by `if (firstAttempt)`; `startsRequestSeries = firstAttempt && decision.startsRequestSeries === true`; `systemUpdates(!firstAttempt)` skips non-rebuild writes on retry; retry continues the while loop. `buildRequest` (DSH-11) sets `startsSeries` from the explicit flag or a surface-generation change.
- **Missing link / counterexample candidate**: the runtime-context append `if (context !== undefined && !contextAdmitted)` sits OUTSIDE the `if (firstAttempt)` guard (DSH-09), and `contextAdmitted` is a per-attempt local. If `runtimeContext.project(sections)` returns a message again on a retry, each retry appends another `user/message` runtime-context projection. Whether `project()` is idempotent / returns undefined on an unchanged context was not verified (`runtime-context.ts` not inspected). Reasoned static candidate (INFERRED).
- **ClineMM static path**: the before-model checkpoint tracks `deliveredMilestone` and `deliveredIteration` to avoid duplicating its synthetic request-local message across same-iteration re-prepare vs later iteration (CM-08), which is source support for that specific injection. General retry-duplication semantics were not traced -> NOT_ESTABLISHED for the general question.
- **Most economical witness**: run a step with a runtime-context projection, force a retry, and assert exactly one runtime-context `user/message` for the step. RED: two runtime-context messages after one retry.
- **Conclusion**: SOURCE_COUNTEREXAMPLE_CANDIDATE (DSH). Runtime status: NOT_EXECUTED.

## F04 — Late event from a superseded attempt arrives after a new epoch or terminal state

- **Expected invariant**: a late/superseded attempt cannot publish a committed terminal result or overwrite a newer authoritative phase.
- **DSH static path**: a single driver owns the turn (`Phase`, DSH-05). Each attempt builds a fresh `AssistantStreamAttempt` with a new attempt counter and monotonic `revision` (DSH-09, DSH-16). Inside `for await`, `signal.throwIfAborted()` runs before each `live.push`, so a chunk observed after abort throws before publication; a settled attempt emits its end frame only after its durable append. There is no cross-epoch publication channel in the inspected single-loop design.
- **ClineMM static path**: approval identity includes an `epoch` fence and exact live-pending match (CM-07); the deferred barrier rejects `epoch_mismatch` and non-matching marker identity (CM-03); the straggler guard refuses late turn-complete when the committed phase is resumable|error|completed (CM-10). Source-supported.
- **Missing link**: the DSH Web session-follow remote consumer was not inspected; a remote late delivery path is not ruled out.
- **Most economical witness**: after aborting attempt A and starting attempt B, deliver a late chunk/end for A; assert it is rejected and cannot emit a committed end frame or overwrite B's state. RED: superseded attempt publishes a committed frame.
- **Conclusion**: SUPPORTED_BY_SOURCE_PATH (both). Runtime status: NOT_EXECUTED.

## F05 — Tool result arrives after turn completion or while a continuation is being admitted

- **Expected invariant**: a tool result is published exactly once, before the turn that owns it settles, and a continuation cannot be admitted out of order with respect to it.
- **DSH static path**: `tools.execute(...)` is awaited INSIDE `step()` (DSH-09); `step/end` is appended in `finally` (DSH-08); `turn/end` is appended after the step loop (DSH-08). On step failure `ToolCallRecovery` appends missing `tool/result` before rethrow (DSH-08). `additionalContexts` are spliced into the inbox after the durable append (DSH-15).
- **Missing link**: if a tool body ignores its abort signal, the awaited `tools.execute` promise can outlive cancellation, blocking the turn before `step/end`/`turn/end` — a liveness hazard rather than a late-result hazard; no timeout containment was inspected.
- **ClineMM static path**: background terminal wake and continuation paths exist (CM-13, CM-03, CM-10), but the exact ordering of a late tool result relative to continuation admission was not traced -> NOT_ESTABLISHED.
- **Most economical witness**: hold a tool-result promise, attempt to complete the turn / admit a continuation, then resolve the tool; assert the result is published before any terminal commit and once only. RED: turn completes with an unresolved tool call or a duplicate result.
- **Conclusion**: SUPPORTED_BY_SOURCE_PATH (DSH ordering). Runtime status: NOT_EXECUTED.

## F06 — Cancellation is requested but the foreground task or child process remains alive

- **Expected invariant**: cancellation terminates the foreground task and its owned process group, or explicitly reports that containment was not proven; it must never report termination when it is unproven.
- **DSH static path**: `cancel()` clears the durable inbox then aborts the phase controller (DSH-06); `tools/execute` wrappers must observe `exec.signal` and the registry re-fuses the caller signal before the body (DSH-21, DSH-22); tool bodies that ignore the signal can keep the step awaiting (see F05). No process-containment or PGID conservation source for DSH was inspected (packages/subprocess, sandbox, shell not read) -> NOT_ESTABLISHED for DSH containment.
- **ClineMM static path**: containment verdict vocabulary `gone | substrate_alive | substrate_eperm | substrate_unknown | pgid_unset`, where `gone` is the only value proving termination and `unknown` is never promoted to success (CM-15); the foreground command coordinator and terminal manager are host lifecycle options (CM-17). Source-supported at the contract/vocabulary level.
- **Missing link**: the ClineMM code that computes the verdict and enforces process-group termination was not inspected; this row establishes the contract/vocabulary, not live behaviour.
- **Most economical witness**: request cancellation of a foreground/background child that traps SIGTERM; assert the verdict is not `gone` until the group is proven dead, and that `substrate_unknown` is surfaced rather than reported as success. RED: termination reported while the group is alive or unknown.
- **Conclusion**: SUPPORTED_BY_SOURCE_PATH (ClineMM contract; DSH NOT_ESTABLISHED). Runtime status: NOT_EXECUTED.

## F07 — Persistence/checkpoint fails or process dies between logical append, durable write, terminal publication and resume

- **Expected invariant**: a side effect must not occur before the authorizing record is durable, and a crash between a logical append and its durable write must be recoverable without fabricating or losing committed state.
- **DSH static path**: `append` is a synchronous logical commit while persistence plugins buffer asynchronously (DSH-25); the `turn/end` doc says the loop does not await a flush at turn boundaries (DSH-01). Durability is enforced by `session-checkpoint-policy` (DSH-17) at `llm/stream` (before adapter dispatch) and top-level `tools/execute` (before tool body) and at `agent/pre-step`; rejection is fail-closed. A per-session exclusive kernel write lease prevents competing writers (DSH-24).
- **Missing link / counterexample candidate**: because the loop does not await a flush at `turn/end` (DSH-01) and append is a logical commit (DSH-25), a logical append (including terminal publication / `assistant/attempt` settlement) need not have crossed a durability checkpoint; a hard process loss after a logical append but before a durable write can lose that record. The architecture doc itself says a hard process loss before settlement leaves no durable attempt stream (DSH-27, DOCUMENTED). Reasoned static candidate (INFERRED): a logically appended terminal fact is not necessarily durable.
- **ClineMM static path**: StateManager is cache-first with debounced async writes and multi-instance staleness until restart (CM-14); the durable job lifecycle store is deliberately unbound in production (CM-13). The ClineMM transcript persistence layer was not inspected -> NOT_ESTABLISHED for the transcript boundary.
- **Most economical witness**: inject a persistence write failure after a logical append but before flush, then restart; assert the process does not resume a state that claims a terminal fact it cannot reconstruct, and that any side effect was blocked by a pre-dispatch durability barrier. RED: restart resumes a side effect whose authorizing record was not durable.
- **Conclusion**: SOURCE_COUNTEREXAMPLE_CANDIDATE (DSH). Runtime status: NOT_EXECUTED.

## F08 — Middleware changes a tool request after an earlier authorization or short-circuit decision

- **Expected invariant**: authorization binds the exact effect; no rewrite after authorization may change what executes.
- **DSH static path**: `ToolExecutionPipeline.createExecution` snapshots arguments (`snapshotJsonValue` then `deepFreeze`) and captures `finalizeContent`/`projectContent` before policy; `capturedDefinition` re-resolves the source at dispatch start and throws `ToolNotFoundError` if the definition changed; `tools/pre-execute` is a waterfall (allow|deny|cancel|ask) whose async gates do not abandon the promise but cancellation is rechecked; `tools/execute` wrappers may change only `exec.signal` and call identity is immutable, and the registry re-fuses the original caller signal before the body (DSH-22, DSH-21). `tools/post-execute` may accept/replace/enrich/block a result but only after the effect ran.
- **Missing link**: the pre-execute listener receives an `exec` whose arguments are already deep-frozen, so argument mutation is structurally prevented; `tools/post-execute` result replacement is by design after effect.
- **ClineMM static path**: approval identity binds to the live pending occurrence and rejects identity-less settlement (CM-07); post-approval argument immutability and any rewrite seam in the ClineMM tool pipeline were not inspected -> NOT_ESTABLISHED.
- **Most economical witness**: approve a tool call, then have a middleware attempt to mutate the arguments before dispatch; assert the executed arguments equal the authorized frozen arguments. RED: executed arguments differ from authorized arguments.
- **Conclusion**: SUPPORTED_BY_SOURCE_PATH (DSH). Runtime status: NOT_EXECUTED.

## F09 — Reconnect/replay encounters incomplete tool calls, duplicated notifications or incomplete provider streams

- **Expected invariant**: replay/reconnect reconstructs committed state without duplicating notifications and without treating an incomplete stream as a committed message; incomplete tool calls are recovered deterministically.
- **DSH static path**: durable settlements are the replay source (assistant/message embeds its compact stream; assistant/attempt is log-only) and live assistant-stream frames are transient (DSH-16, DSH-01); on step failure `ToolCallRecovery` appends missing tool results (DSH-08); unknown required event types refuse reconstruction and an interrupted turn is closed by an `interrupted` closer (DSH-04, DSH-03).
- **Missing link**: the Web session-follow remote consumer (documented as the only remote consumer) was not inspected, so remote reconnect/deduplication is NOT_ESTABLISHED; DSH's live frames are explicitly process-local and not replayable.
- **ClineMM static path**: `readLiveMessages` prefers the live conversation over a lagging persisted transcript (CM-04); the message translator has stranded-partial recovery (CM-19). Duplicated-notification suppression on replay was not inspected -> NOT_ESTABLISHED.
- **Most economical witness**: cut a provider stream mid-tool-call and reconnect/replay; assert no duplicate notifications, incomplete tool calls are recovered once, and no partial message is treated as committed. RED: duplicate tool result or partially streamed message treated as committed.
- **Conclusion**: NOT_ESTABLISHED (both). Runtime status: NOT_EXECUTED.

## F10 — Plugin fails, is removed, or races with an active scope; cleanup / fail-open / fail-closed behaviour

- **Expected invariant**: an authority-bearing extension failing or racing must not silently grant authority; failures are contained or fail closed; cleanup is deterministic.
- **DSH static path**: `tools/change` listener failures are rethrown as `AggregateError`, fail the contribution, undo it and re-emit (a removal is not undone) (DSH-21); `tools/result` listener failures are contained (DSH-21); `tools/pre-execute` async gates are not abandoned if they settle late, but cancellation is rechecked (DSH-21); a loop's scope is unwound by the lifecycle owner after the driver exits and the loop factory refuses new work once teardown begins (DSH-05, DSH-26). Cordis fiber/lifetime internals were not read, so deeper plugin-race semantics are NOT_ESTABLISHED.
- **ClineMM static path**: completion authority failure (flush throw / decision-provider throw / Elm failure) suppresses the commit effect with an explicit "no silent TS fallback" (CM-11, CM-02); the deferred barrier treats non-directive consult outcomes as the TS predecessor path (CM-03). ClineMM therefore has an explicit fail-closed path (completion authority) and a fail-open-to-predecessor path (barrier kernel unavailability).
- **Missing link**: the ClineMM Elm kernel bodies were not read, so the unavailable-case semantics rest on the TS adapter comments.
- **Most economical witness**: make the Elm authority unavailable during a completion and assert the commit effect is suppressed (fail-closed); make the barrier kernel unavailable and assert the documented predecessor path applies. RED: completion commits while the authority is unavailable.
- **Conclusion**: SUPPORTED_BY_SOURCE_PATH (both). Runtime status: NOT_EXECUTED.

