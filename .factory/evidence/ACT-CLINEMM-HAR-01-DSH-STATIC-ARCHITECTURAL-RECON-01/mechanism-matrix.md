# Mechanism Matrix — ACT-CLINEMM-HAR-01-DSH-STATIC-ARCHITECTURAL-RECON-01

Rendered deterministically from the canonical `mechanism-matrix.json` (source of truth). Runtime execution: **NOT_EXECUTED**. Formal verification execution: **NOT_EXECUTED**. Live qualification: **NOT_EXECUTED**.

Subjects: DSH `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` (tree `50ec9a28326696d59225d524c65c8470f795f14d`); ClineMM `a4149a3e7a27fe4a0e812b52a6b414bb4f17c15b` (tree `b8cde1828ed9e86bc7c344a064a3b01ee9b83e62`).

Source references are indexed in `source-index.json`. Evidence labels: REAL_SOURCE, STRUCTURAL, DOCUMENTED, INFERRED, NOT_ESTABLISHED, NOT_EXECUTED. Dispositions: ALREADY_IMPLEMENTED, REUSE_AS_IS, REUSE_WITH_ADAPTATION, REJECT_WEAKER_GUARANTEE, DEFER, NOT_ESTABLISHED.

## Summary

| Field | Value |
| --- | --- |
| rows | 12 |
| dispositions | ALREADY_IMPLEMENTED=4, NOT_ESTABLISHED=1, REJECT_WEAKER_GUARANTEE=1, REUSE_WITH_ADAPTATION=6 |
| evidence classes | NOT_ESTABLISHED=1, REAL_SOURCE=4, STRUCTURAL=7 |

## Row index

| ID | Mechanism (short) | Disposition | Evidence | Confidence | Target epic |
| --- | --- | --- | --- | --- | --- |
| H01 | Event vocabulary: immutable identity, turn/step/attempt/request series, causal p | REUSE_WITH_ADAPTATION | REAL_SOURCE | medium | VTK-09 / EAC |
| H02 | Input admission, claim/ack, queue vs steering vs synthetic/injected input | REUSE_WITH_ADAPTATION | REAL_SOURCE | medium | VCC / TOCA |
| H03 | Foreground/turn ownership, closing admission barriers, terminal cardinality and  | ALREADY_IMPLEMENTED | STRUCTURAL | medium | VTK-08 / VCC |
| H04 | Provider request preparation/freeze | REUSE_WITH_ADAPTATION | STRUCTURAL | medium | VTK-09 / provider protocol |
| H05 | Streaming settlement: success, empty response, truncation, error, retry, cancell | REUSE_WITH_ADAPTATION | REAL_SOURCE | medium | TOCA / EAC |
| H06 | Tool authorization and exact effect/result identity | REUSE_WITH_ADAPTATION | STRUCTURAL | medium | HEP / VTK-AA / VTK-07 |
| H07 | Continuation and background jobs: owner, pending obligations, wakeups, successor | ALREADY_IMPLEMENTED | STRUCTURAL | medium | VCC / BWA / containment liveness |
| H08 | Persistence, flush/checkpoint, append ordering, interrupted writer, restart/repl | REUSE_WITH_ADAPTATION | REAL_SOURCE | high | VTK-RID / EAC / durable jobs |
| H09 | Compaction, context overflow, pruning and recovery progress | ALREADY_IMPLEMENTED | STRUCTURAL | medium | CPB / context engineering |
| H10 | Cordis service/plugin composition, lifetime, scoped registrations, middleware au | REJECT_WEAKER_GUARANTEE | STRUCTURAL | medium | EAC / Elm / HEP |
| H11 | DeepSeek provider-specific semantics: tool calls and reasoning representation, S | NOT_ESTABLISHED | NOT_ESTABLISHED | low | Provider protocol / economics |
| H12 | Test architecture and verification oracle: production-seam tests, adversarial in | ALREADY_IMPLEMENTED | STRUCTURAL | high | VTK / Factory |

## H01 — Event vocabulary: immutable identity, turn/step/attempt/request series, causal parents and actual ordering; live notifications vs replayable facts

- **Disposition**: `REUSE_WITH_ADAPTATION`
- **Evidence class**: `REAL_SOURCE` (confidence: medium — Both sides read at pinned blobs for the cited ranges; ClineMM persistence transcript format was not inspected, so absence of a seq-identified log is 'not established in inspected surfaces', not proven absent.)
- **Target epic**: VTK-09 / EAC
- **DSH refs**: DSH-01, DSH-02, DSH-03, DSH-04, DSH-16, DSH-18
- **ClineMM refs**: CM-05, CM-06, CM-18, CM-19
- **DSH observation**: One typed append-only log is the source of truth: immutable SessionEvent with monotonic seq, type, time, data and ignorable marker; turn/start|end, step/start|end, user/message, assistant/message (embeds the compact timed stream), assistant/attempt (log-only settlement without a model-visible message), tool/call, tool/result, request/header (reason initial|resume|change|series + startsSeries) and request/context; surface placement via surfaceOp with sourceEventSeqs causal parents; live assistant-stream frames are transient and not replayable.
- **ClineMM observation**: ClineMM carries a wire-level CoreSessionEvent vocabulary (chunk, ended, tool hook events with optional iteration/toolName), an AgentRuntimeEvent runtime union (turn-started, tool-started/updated/finished, turn-finished{iteration,toolCallCount}, run-finished, run-failed) carrying state snapshots, and a message-translator presentation projection (partial=true/false rows) built on a monotonic message minter. The inspected surfaces do not show per-event immutable identity/seq, explicit attempt-vs-message settlement kinds, or a request-series marker.
- **Concrete delta**: DSH separates three levels by durable identity: replayable facts (log events with seq), logical-attempt settlement (assistant/attempt without surface placement), and live transient frames. ClineMM's inspected surfaces are a runtime event stream plus a presentation projection; streaming content is projected into ClineMessage rows rather than settled as a distinct durable attempt.
- **Search notes**: DSH: read packages/core/session/src/types.ts, known-event-types.ts, session.ts and assistant-stream.ts at pinned blobs. ClineMM: bounded search over sdk/packages/core/src/types/events.ts, sdk/packages/shared/src/agent.ts and apps/vscode/src/sdk/message-translator.ts for turn/step/attempt/request-series vocabulary; no single append-only replayable event log with per-event seq was located in the inspected ClineMM surfaces.
- **Invariant or risk**: Risk: without an explicit attempt settlement kind, a failed/retried/cancelled provider attempt has no durable record distinct from a model-visible message, and a request-series id cannot distinguish a fresh series from a retry. Invariant to conserve: presentation rows must never become the authority for what was durably settled.
- **Next witness**: Production-seam test: provider errors after streaming chunks; assert the durable record contains an attempt settlement and no model-visible assistant message, and that a retry keeps the same request-series identity while a post-compaction request opens a new series. RED: partial streamed text is persisted as a committed assistant message.

## H02 — Input admission, claim/ack, queue vs steering vs synthetic/injected input; cancellation between claim and commit; conservation across retry and restart

- **Disposition**: `REUSE_WITH_ADAPTATION`
- **Evidence class**: `REAL_SOURCE` (confidence: medium — DSH inbox read in full; ClineMM pending-prompt wire type and host facade read, but PendingPromptsController claim internals not inspected.)
- **Target epic**: VCC / TOCA
- **DSH refs**: DSH-06, DSH-07, DSH-12, DSH-13, DSH-14, DSH-15, DSH-01
- **ClineMM refs**: CM-05, CM-06, CM-04, CM-13, CM-20
- **DSH observation**: Input is a durable session projection over agent/inbox/spliced events. followup/steer/inject target next-turn or next-step with or without wakeup; claim(target, turn) removes the whole next-step batch plus one next-turn message and emits agent/inbox/claimed; returnClaims/returnClaim restore claims on failure BEFORE turn/end, skipping already-queued identities; clear() records canceled splices and sets claimDiscarded; turn/end moves pending claims to interrupted only when the turn ended as interrupted; a fork's inherited seed clears claims.
- **ClineMM observation**: Queued input is a first-class wire object: SessionPendingPrompt with id, delivery 'queue'|'steer', optional runtimeControlKind (structural origin discriminator) and optional jobId correlation token that explicitly confers no authority. The host exposes pendingPrompts list/update/delete and a discriminated-union count accessor backed by the canonical ClineCore.pendingPrompts service; discardQueuedWake deletes a superseded job wake before the turn consumes it.
- **Concrete delta**: DSH models claims as durable, replayable inbox events with explicit claim/return/canceled transitions and interrupted-claim survival. ClineMM's inspected seam shows a queue with queue|steer delivery, origin discriminators and a count authority, and a discard-before-consume path; durable claim/ack state and its conservation across a crash between claim and step/start were NOT established in the inspected ClineMM source.
- **Search notes**: DSH: read packages/core/agent-loop/src/inbox.ts and agent.ts send/cancel/preStep/turn. ClineMM: read SessionPendingPrompt wire type, SdkSessionHost pendingPrompts API, SdkController pendingPrompts count comment anchor and discardQueuedWake construction; the PendingPromptsController implementation itself was NOT inspected (bounded search only).
- **Invariant or risk**: Invariant: an admitted prompt must appear exactly once as consumed - not lost on failure/restart and not delivered twice across retry. Risk: a claim held only in memory is lost or duplicated when a turn fails or the process restarts between claim and commit.
- **Next witness**: Production-seam test: enqueue one prompt, claim it for a turn, fail the turn before step/start (and separately restart the host); assert the prompt is returned once to the queue and re-claimable, never lost or duplicated. RED: prompt disappears or is re-delivered twice.

## H03 — Foreground/turn ownership, closing admission barriers, terminal cardinality and linearization; what closes a turn with pending work?

- **Disposition**: `ALREADY_IMPLEMENTED`
- **Evidence class**: `STRUCTURAL` (confidence: medium — Coordinator regions and TS authority surfaces read at pinned blobs; Elm kernel semantics taken from the TS adapter and comments only, so the full decision space is not verified.)
- **Target epic**: VTK-08 / VCC
- **DSH refs**: DSH-05, DSH-08, DSH-03
- **ClineMM refs**: CM-01, CM-02, CM-03, CM-09, CM-10, CM-11, CM-12
- **DSH observation**: A single driver owns the turn (Phase idle|maintenance|running). turn/end is appended exactly once in a finally. The closing barrier is: if the step owes nothing and nextStep is empty, run serial agent/turn-stopping and re-check nextStep emptiness before break; a turn with pending next-step input continues with another step; after turn/end the driver returns only if the inbox is empty, otherwise a new turn opens (wakeRequested latched across maintenance/abort).
- **ClineMM observation**: Terminal ownership is distributed across an eight-phase TurnPhase vocabulary with a source-derived claim registry, and terminal commit is gated by an Elm completion authority with a closed authorize|hold|failure union and no TS fallback (failure suppresses the commit effect). A deferred-completion barrier decided by an Elm kernel (permit_enqueue|suppress_duplicate|preserve_barrier|reject_stale_identity with epoch mismatch rejection) plus a straggler guard preserves a committed resumable/error/completed phase against late turn-complete events.
- **Concrete delta**: ClineMM's inspected terminal authority is stronger in cardinality/fencing discipline: explicit claim-to-witness registry, mandatory Elm authority with fail-closed failure, epoch-fenced deferred barrier and straggler guard. DSH's terminating structure is simpler (single loop, turn/end in finally, turn-stopping serial then nextStep re-check) and has no separate epoch fence on terminal publication.
- **Search notes**: DSH: read Phase/PreparedStep, the turn() loop and turn-stopping. ClineMM: read turn-phase-contract.ts claims, completion-authority-elm-authority.ts, deferred-completion-barrier-elm.ts, and bounded regions of sdk-session-event-coordinator.ts (class head, straggler guard, checkElmCompletionAuthority, commit phase write). Elm kernel bodies (apps/vscode/elm/*) were inventoried by blob identity but not read in depth.
- **Invariant or risk**: Invariant: exactly one terminal commit per turn, linearized against pending work; a late terminal event must not overwrite a newer authoritative phase. DSH's weaker guarantee here is explicitly not adopted.
- **Next witness**: Existing ClineMM witnesses are source-only in this ACT (NOT_EXECUTED). Suggested bounded witness if revalidation is wanted: drive the real coordinator with an admitted prompt during the terminal decision window and assert the turn either continues or the prompt stays queued once. RED: prompt lost or terminal commit duplicated.

## H04 — Provider request preparation/freeze; model and tool snapshot binding; reuse vs fresh attempt; stale epoch/publication rejection

- **Disposition**: `REUSE_WITH_ADAPTATION`
- **Evidence class**: `STRUCTURAL` (confidence: medium — DSH request construction read in full; ClineMM identity artifacts read, but the provider request assembly path in @cline/core was not inspected.)
- **Target epic**: VTK-09 / provider protocol
- **DSH refs**: DSH-07, DSH-09, DSH-10, DSH-11, DSH-18, DSH-20
- **ClineMM refs**: CM-07, CM-08, CM-18
- **DSH observation**: Per step: model selection is snapshotted before prompt assembly; ToolStep.capture pins the declared tool definitions; prepareRequest deep-freezes and clones the seed config, runs agent/request, rejects provider/model/reasoningEffort changes after the selection was fixed, and binds the adapter via llm.prepareCall; buildRequest logs request/header with series semantics, deep-freezes the header and boundary messages, projects history from the log, and returns a frozen request object marked as a loop request. A retry loop reuses the same step assembly and ToolStep while re-preparing the request.
- **ClineMM observation**: ClineMM binds approval occurrences to (sessionId, epoch, messageTs, toolCallId) with monotonic minter identity and epoch fencing, and its before-model checkpoint deterministically keys one synthetic request-local message per (session, milestone) while distinguishing 'same iteration re-prepare' from 'later iteration'. A single immutable prepared-request identity object with a series marker was not located in the inspected surfaces.
- **Concrete delta**: DSH has an explicit frozen request identity with request-series marking tied to surface-generation change; ClineMM has fine-grained epoch-fenced occurrence identity for approvals and deterministic idempotence for an injected request-local message, but not a request-series identity that distinguishes retry from a fresh series.
- **Search notes**: DSH: read prepareRequest/buildRequest and ToolStep capture. ClineMM: searched for provider-request binding and identity; found occurrence-bound approval identity, request-local before-model checkpoint with deliveredIteration, and runtime agent events. A frozen per-attempt provider request object identity was NOT located in the inspected ClineMM surfaces.
- **Invariant or risk**: Invariant: a retry must not be able to mutate model/tool selection mid-attempt, and a fresh series after surface replacement must be distinguishable from a retry. Risk: without a series marker, cache-prefix churn is indistinguishable from retry and stale-epoch publications cannot be classified.
- **Next witness**: Production-seam test: force one provider retry and one post-compaction re-request; assert both requests carry the same model/tool snapshot identity and that only the post-compaction request carries a new series marker. RED: series marker reused across compaction or changed across a retry.

## H05 — Streaming settlement: success, empty response, truncation, error, retry, cancellation; attempt-only record vs model-visible message; replay and live projection

- **Disposition**: `REUSE_WITH_ADAPTATION`
- **Evidence class**: `REAL_SOURCE` (confidence: medium — DSH settlement branches read; ClineMM translator read only at header + grep anchors, and core streaming settlement code was not inspected.)
- **Target epic**: TOCA / EAC
- **DSH refs**: DSH-16, DSH-09, DSH-01, DSH-03, DSH-23
- **ClineMM refs**: CM-19, CM-18, CM-05
- **DSH observation**: Live streaming emits transient start/chunk frames on agent/assistant-stream; settlement is durable and ordered: success commits assistant/message embedding the compact stream; aborted-with-visible-prefix commits assistant/message with interrupted:true and undispatched tool calls absent; error/aborted/retry commits assistant/attempt (log-only, no surface placement); the committed end frame is published only after the durable append succeeds; append failure publishes an abandoned end frame. Retry uses agent/request-error waterfall with durable llm/retry records.
- **ClineMM observation**: Streaming is mapped by the message translator into ClineMessage rows with partial=true then partial=false, including api_req_failed ask rows and stranded-partial recovery, and runtime events report turn-finished/run-finished/run-failed with a state snapshot. Whether ClineMM durably settles an attempt that is not a model-visible message was NOT established in the inspected surfaces.
- **Concrete delta**: DSH keeps the live frame stream and the durable settlement separate and records failed/retried attempts without fabricating model history. ClineMM's inspected projection mixes streaming content with presentation rows and does not show an attempt-only durable settlement kind.
- **Search notes**: DSH: read AssistantStreamAttempt and the step() settlement branches. ClineMM: read message-translator header comments plus grep-anchored partial/stranded-partial and api_req_failed lines; read AgentRuntimeEvent union; streaming settlement as a durable attempt record was NOT located in the inspected surfaces.
- **Invariant or risk**: Invariant: a failed/cancelled attempt must leave evidence but must never become model-visible history; a cancelled message must keep its committed prefix. Risk: projecting partial rows as committed content or losing the record of a failed attempt.
- **Next witness**: Production-seam test: abort after streaming text but before commitment; assert an attempt-only record exists, no model-visible assistant message exists (or the interrupted prefix is marked), and replay reproduces the same projection. RED: streamed partial text is replayed as a committed message.

## H06 — Tool authorization and exact effect/result identity; post-rewrite authorization, parallel tool conflict, missing results, result publication and reinjection

- **Disposition**: `REUSE_WITH_ADAPTATION`
- **Evidence class**: `STRUCTURAL` (confidence: medium — DSH tool pipeline read directly; ClineMM evidence is bounded to approval identity, lifecycle option surface and containment vocabulary; tool execution pipeline not inspected.)
- **Target epic**: HEP / VTK-AA / VTK-07
- **DSH refs**: DSH-20, DSH-21, DSH-22, DSH-01, DSH-08, DSH-09, DSH-17
- **ClineMM refs**: CM-07, CM-13, CM-17, CM-15
- **DSH observation**: Static seam inventory: arguments snapshot to lossless JSON then deepFreeze before policy; the definition is captured before policy and re-resolved at dispatch start (ToolNotFoundError if it changed); tools/pre-execute waterfall allow|deny|cancel|ask with failure-closed approval absence; tools/execute wrappers may change only exec.signal and the registry re-fuses the caller signal before the body; tools/post-execute may accept/replace/enrich/block; scheduling is fail-closed exclusive unless isConcurrencySafe(arguments) === true; a step's calls execute only its captured ToolStep entries; on step failure ToolCallRecovery appends missing tool/result events before rethrow; tool additionalContexts are spliced into the next-step inbox.
- **ClineMM observation**: Approval settlement is occurrence-bound: an approval response must match the live pending (sessionId, epoch, messageTs, toolCallId) identity exactly; identity-less YES/NO routes are excluded from approval-decision semantics. The tool approval handler is a host lifecycle option, and background job containment is recorded as gone|substrate_alive|substrate_eperm|substrate_unknown|pgid_unset with 'unknown' never promoted to success. Post-rewrite argument immutability, missing-result reinjection and parallel-tool conflict rules were NOT established in the inspected ClineMM source.
- **Concrete delta**: ClineMM's approval identity discipline (epoch-fenced occurrence identity, no identity-less settlement) is at least equal and stricter than DSH's ask/approval handling in the inspected source. DSH contributes three concrete seams not located in ClineMM: fail-closed exclusive-by-default parallel scheduling, dispatch-time definition identity re-check, and missing-tool-result recovery on step failure.
- **Search notes**: DSH: read tools step.ts, events.ts, pipeline.ts and the tool execution region of step(). ClineMM: read occurrence-bound approval identity, session lifecycle tool approval handler surface, coordinator discardQueuedWake and durable containment verdicts; the ClineMM tool execution pipeline and session-auto-approval implementation were NOT read in depth (bounded search).
- **Invariant or risk**: Invariant: authorization must bind the exact effect (frozen arguments and tool definition) and must occur after any rewrite; a tool result must be published exactly once or explicitly recovered. Risk: a mid-step rewrite or parallel conflict producing an effect that was never authorized, or a lost tool result leaving the model unable to act.
- **Next witness**: Production-seam test: two tool calls in one assistant message where one tool does not declare concurrency safety -> assert serialized execution; and a tool re-registered mid-step -> assert the unstarted call fails as unknown rather than executing the new definition. RED: concurrent effect or silently substituted definition.

## H07 — Continuation and background jobs: owner, pending obligations, wakeups, successor identity, cancellation, user precedence, idle vs final completion

- **Disposition**: `ALREADY_IMPLEMENTED`
- **Evidence class**: `STRUCTURAL` (confidence: medium — ClineMM continuation/barrier seams read at pinned blobs; DSH jobs package not read, so DSH job ownership beyond the event vocabulary is not established.)
- **Target epic**: VCC / BWA / containment liveness
- **DSH refs**: DSH-06, DSH-08, DSH-14, DSH-01, DSH-09
- **ClineMM refs**: CM-03, CM-09, CM-10, CM-12, CM-13, CM-15, CM-06
- **DSH observation**: Continuation is driven by inbox input and the loop's own re-check: tool additionalContexts are injected into next-step, the driver continues while work is owed, wakes sent while aborted or in maintenance are latched and replayed at convergence, and job lifecycle appears as durable job/registered|job/settled session events. A tool body may declare concludeTurn. There is no separate continuation-obligation identity or user-precedence artefact in the inspected core sources.
- **ClineMM observation**: Continuation authority is explicit and multi-layered: a bounded single-entry deferredContinuation and deferredCompletionBarrier marker per coordinator; an Elm barrier kernel that compares marker epoch/identity, held job set and live marker to permit enqueue, suppress duplicates, preserve the barrier or reject stale identity; a straggler guard that refuses to release deferred completion when the authoritative phase is resumable|error|completed; and a background notify coordinator that enqueues terminal wakes through the canonical pending-prompt path and deletes a superseded wake before consumption.
- **Concrete delta**: ClineMM's inspected continuation authority is substantially stronger than DSH's: explicit obligation marker, epoch/presence fencing, duplicate suppression, superseded-wake deletion and guarded terminal release. DSH's mechanism is emergent from inbox re-checks and durable job events.
- **Search notes**: DSH: read inbox wakeup/inject semantics, the turn-loop continuation and job/registered|job/settled membership in the known-event allowlist; packages/jobs/* source was NOT read (inventory only). ClineMM: read the deferred-barrier facts, coordinator deferred markers/straggler guard/commit write, backgroundNotifyCoordinator construction and containment vocabulary.
- **Invariant or risk**: Invariant: a continuation must have exactly one owner and identity, must not be duplicated on replay, and must not outrank an operator cancel. DSH's weaker continuation model is not adopted.
- **Next witness**: Existing ClineMM witnesses are source-only here (NOT_EXECUTED). Suggested bounded witness if revalidation is wanted: complete a background job twice with the same correlation and assert one permit and one suppressed duplicate at the barrier. RED: two continuation enqueues.

## H08 — Persistence, flush/checkpoint, append ordering, interrupted writer, restart/replay, tombstones, deduplication and unknown execution; logical commit vs durable write

- **Disposition**: `REUSE_WITH_ADAPTATION`
- **Evidence class**: `REAL_SOURCE` (confidence: high — DSH append contract and checkpoint policy read directly at pinned blobs; ClineMM StateManager and lifecycle comments read directly; limitation is that ClineMM transcript persistence was not inspected.)
- **Target epic**: VTK-RID / EAC / durable jobs
- **DSH refs**: DSH-17, DSH-25, DSH-24, DSH-19, DSH-16, DSH-01, DSH-04
- **ClineMM refs**: CM-14, CM-04, CM-13, CM-15
- **DSH observation**: append is a synchronous logical commit; persistence plugins buffer asynchronously, so a logged event need not have crossed a durability checkpoint. Durability is enforced at two semantic boundaries by a policy plugin: before adapter dispatch (llm/stream) and before a top-level tool body (tools/execute), plus a flush at agent/pre-step; checkpoint rejection is fail-closed. A per-session exclusive kernel write lease prevents competing writers. Restore/replay reads validated current-format events; unknown required event types refuse reconstruction; interrupted turns are closed by an interrupted closer; an unpublished Session has explicit preparation ownership.
- **ClineMM observation**: StateManager is file-backed with immediate in-memory reads and debounced async persistence of global/task state; documentation states multiple instances do not observe each other's writes until restart. SdkSessionHost readLiveMessages prefers the live conversation so an in-flight turn is not lost to a transcript lagging behind persistence. The durable job lifecycle store is deliberately left UNBOUND in production (durable recovery deferred). Background containment is recorded as a verdict where 'unknown' is never promoted to success.
- **Concrete delta**: DSH's strongest transferable idea is boundary-scoped fail-closed durability: a flush at exactly the model-dispatch and tool-effect boundaries (with rejection preventing the side effect) rather than a general debounce. ClineMM's inspected StateManager is debounced and cache-first, and its durable-job store is unbound; whether ClineMM already enforces a pre-dispatch durability barrier in its transcript layer was NOT established.
- **Search notes**: DSH: read session.ts append contract, checkpoint-policy, lease, preparation, assistant-stream settlement and the format/ignorable/allowlist declarations. ClineMM: read StateManager class head, SdkSessionHost readLiveMessages comment, the durable-store-unbound comment and durable containment/outcome vocabulary; the ClineMM transcript persistence layer was NOT inspected.
- **Invariant or risk**: Invariant: a side effect must not occur before the decision/claim that authorized it is durable, and a logical append is not by itself durable. Risk: a crash after a logical append but before a durable write leaves an effect with no recoverable record, or a restarted process re-executes unknown work.
- **Next witness**: Production-seam test: inject a persistence-flush rejection at the provider-dispatch and top-level tool boundaries; assert neither the adapter nor the tool body is invoked. RED: side effect occurs while the flush rejects.

## H09 — Compaction, context overflow, pruning and recovery progress; new request series vs retry; cache-prefix stability and provenance

- **Disposition**: `ALREADY_IMPLEMENTED`
- **Evidence class**: `STRUCTURAL` (confidence: medium — DSH surface/series declarations read directly; ClineMM compaction contract read at header level only; compaction implementation bodies not inspected.)
- **Target epic**: CPB / context engineering
- **DSH refs**: DSH-01, DSH-11, DSH-02, DSH-04
- **ClineMM refs**: CM-16, CM-08, CM-18
- **DSH observation**: Compaction is represented in the same event vocabulary: a surface-replacing event cites the shadowed surface nodes through sourceEventSeqs, system/message source.reset rebuilds the initial system node, and a surface contentGeneration change forces startsSeries on the next request so the request log distinguishes a new series from a retry; retries keep the same assembly and ToolStep.
- **ClineMM observation**: ClineMM manual compaction builds a manual-mode prepareTurn and the coordinator persists a working-context sidecar without replacing the canonical transcript, so saved messages remain intact; a request-local before-model checkpoint is idempotent per (session, milestone, iteration); several dedicated compaction ACTs exist in the repository (inventory) but their resulting code was not read in depth. A request-series marker on compaction was not located in the inspected surfaces.
- **Concrete delta**: ClineMM's working-context sidecar preserves canonical transcript intact, which is a different and arguably safer model than surface replacement. DSH contributes the small explicit seam of marking a request series change when the context surface changes so retry and fresh-series requests are distinguishable for cache/prefix accounting.
- **Search notes**: DSH: read the compaction-related surface vocabulary (SurfaceOp replace, compaction/* event types in the generated allowlist, system/message source.reset, startsSeries on surface-generation change) and the request-series derivation in buildRequest. ClineMM: read sdk-compaction.ts header contract, before-model checkpoint state and runtime event vocabulary; the compaction implementation bodies (sdk-compaction-coordinator.ts, sdk/packages/core/src/extensions/context/compaction.ts) were inventoried by blob identity only.
- **Invariant or risk**: Invariant: compaction must not silently rewrite authoritative transcript history, and context savings must not be confused with evidence reduction. DSH's surface-replace model is not adopted; only the series-marker observation is retained as a candidate.
- **Next witness**: Production-seam test: invalidate the working context (compaction) and assert a new request series id is emitted while a provider retry keeps the prior series id and tool snapshot. RED: same series id across compaction.

## H10 — Cordis service/plugin composition, lifetime, scoped registrations, middleware authority and failure modes; host enforcement and finalizers

- **Disposition**: `REJECT_WEAKER_GUARANTEE`
- **Evidence class**: `STRUCTURAL` (confidence: medium — DSH extension contract and failure semantics read at pinned blobs; the Cordis runtime internals are documentation-only in this ACT; ClineMM Elm adapter surfaces read.)
- **Target epic**: EAC / Elm / HEP
- **DSH refs**: DSH-27, DSH-21, DSH-05, DSH-26
- **ClineMM refs**: CM-01, CM-02, CM-03
- **DSH observation**: DOCUMENTED: 'no privileged core' — model adapter, tool registry, session log and the agent loop are plugins replaceable from configuration; registrations are effects that unwind on unload. Source-anchored failure semantics: tools/change listener failures are rethrown as AggregateError, fail the contribution, undo it and re-emit (a removal is not undone); tools/pre-execute gates are not abandoned when they settle late but cancellation is rechecked; a loop's scope is unwound by the lifecycle owner after the driver exits; the loop factory refuses new work once teardown begins.
- **ClineMM observation**: The authority pattern is the opposite: a mandatory Elm kernel with a closed decision union (authorize|hold|failure) and an explicit statement that no TS fallback exists for completion commit; the deferred barrier adapter falls back to a TS predecessor only on non-directive consult outcomes; and the claim registry records the evidence level of each behaviour explicitly (including INJECTED_DECISION not being live Elm execution).
- **Concrete delta**: DSH makes every component, including the loop and the session log, replaceable by plugin and gives middleware free rein in waterfalls (a pre-step listener may reject/rewrite/suppress; post-execute may replace results). ClineMM deliberately concentrates authority in kernels whose failure is fail-closed. DSH's plugin-replaceable authority is a weaker guarantee for our invariants and is rejected as a design direction.
- **Search notes**: DSH: read docs/architecture.md (DOCUMENTED claims), the tools/* event contract's failure semantics, the Phase declaration and FactoryOwnership; the Cordis framework itself (vendor/cordis) and its fiber/lifetime implementation were NOT read. ClineMM: read the Elm authority seam and claim-registry evidence levels.
- **Invariant or risk**: Invariant: authority-bearing decisions must not be silently replaceable or suppressible by an extension; failure must be fail-closed, and evidence levels must be stated honestly. Risk: adopting replaceable-plugin authority would weaken terminal, approval and persistence guarantees.
- **Next witness**: No implementation witness proposed (this is a rejected direction). If ever re-examined, the bounded question is: can any extension bypass the Elm completion authority or replace the tool authorization pipeline? RED: an extension path that authorizes without the kernel.

## H11 — DeepSeek provider-specific semantics: tool calls and reasoning representation, SSE handling, cache/request identity, retry and capability discovery (only where relevant in source)

- **Disposition**: `NOT_ESTABLISHED`
- **Evidence class**: `NOT_ESTABLISHED` (confidence: low — Only package inventories and generic retry-policy code were inspected; no DeepSeek-specific or provider-protocol comparison was performed.)
- **Target epic**: Provider protocol / economics
- **DSH refs**: DSH-27, DSH-23
- **ClineMM refs**: CM-18
- **DSH observation**: NOT_ESTABLISHED beyond the generic seams: the architecture doc describes the model adapter as a plugin over ctx.llm and llm-retry as provider-routed (each provider owns retryPolicy with retryableCodes and backoff). DeepSeek-specific serialization, SSE handling, reasoning representation and cache identity were not inspected in the pinned source.
- **ClineMM observation**: NOT_ESTABLISHED in this ACT: ClineMM has provider-request capture/cache-economics and provider error classification files (inventory) but their semantics were not read. Both runtimes expose a generic provider adapter seam.
- **Concrete delta**: Not established at this scope. No provider-semantics adoption is proposed; a separate provider-protocol recon ACT would be required.
- **Search notes**: DSH: the llm-deepseek adapter package (packages/llm/llm-deepseek/src/*) was inventoried by path only and NOT read; only the architecture doc's adapter seam description and the generic retry policy were read. ClineMM: provider request capture/cache-economics files exist in inventory but were NOT read. Therefore no provider-level correspondence is claimed.
- **Invariant or risk**: No invariant conclusion may be drawn from this row; recording it honestly prevents a documentation-only claim from being treated as provider correspondence.
- **Next witness**: A bounded static read of packages/llm/llm-deepseek/src/{adapter,sse,serialize,translate}.ts in DSH and the ClineMM provider-request-capture/cache-economics seam, comparing cache/request identity and reasoning representation. RED not applicable (reconnaissance row).

## H12 — Test architecture and verification oracle: production-seam tests, adversarial interleavings, persistence fixtures and model/implementation correspondence

- **Disposition**: `ALREADY_IMPLEMENTED`
- **Evidence class**: `STRUCTURAL` (confidence: high — File inventories and the ClineMM claim registry were read directly; test bodies and proof results were not executed (NOT_EXECUTED by contract).)
- **Target epic**: VTK / Factory
- **DSH refs**: DSH-08, DSH-09, DSH-16, DSH-17
- **ClineMM refs**: CM-01, CM-02, CM-03
- **DSH observation**: DSH maintains named production-seam test suites around the loop and session store (adversarial interleavings such as inbox settlement, cancellation, request freeze, shutdown drain and property tests). Test names indicate intended coverage; their bodies and results were not inspected or executed in this ACT.
- **ClineMM observation**: ClineMM's turn-phase-contract.ts is a source-derived claim registry that binds each claim to a production symbol, an executable witness path and an explicit evidence level, with INJECTED_DECISION explicitly not counted as live Elm execution. Dafny proofs exist under tools/formal-verification/verification (including harness correspondence files and mutants) but were not executed; 946 SDK test files exist. Existing source-only items are labelled accordingly.
- **Concrete delta**: ClineMM already carries a stronger verification-oracle discipline (explicit evidence-level taxonomy plus formal models), while DSH's test suite is a comparable source-only architecture. The transferable DSH observation is the explicit named interleaving suite around inbox claim/settlement and request freeze.
- **Search notes**: DSH: the test files were inventoried by name under packages/core/agent-loop/tests (request-freeze, request-reconstruction, inbox-settlement, inbox-projection, cancel, shutdown-drain, properties, interception, resume, etc.) and session-store tests, but NO test was executed and no test body was read in depth. ClineMM: read the claim registry and its evidence-level taxonomy and the Elm authority surfaces; 946 test files exist under apps/vscode/src/sdk/__tests__ (inventory count), plus Dafny models under tools/formal-verification/verification (inventory). No test or proof was executed here.
- **Invariant or risk**: Invariant: verification claims must distinguish existing-source evidence from executed evidence; no test name or proof file may be reported as a passing result unless executed. Risk: treating test existence as execution evidence.
- **Next witness**: None required for adoption; if re-examined, run the named ClineMM production-seam tests and Dafny proofs under a separate qualification ACT. Runtime status here: NOT_EXECUTED.

---

This file is a rendering of `mechanism-matrix.json`. If the two disagree, the JSON is canonical and this file is defective.
