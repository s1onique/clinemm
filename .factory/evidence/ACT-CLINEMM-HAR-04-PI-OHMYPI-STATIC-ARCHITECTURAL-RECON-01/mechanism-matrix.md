# Mechanism Matrix — ACT-CLINEMM-HAR-04 (Pi + Oh-my-pi, static)

Deterministic rendering of `mechanism-matrix.json` (12 rows H01–H12). `RUNTIME_EXECUTION=NOT_EXECUTED`; `PI_MUTATION=NONE`; `OMP_MUTATION=NONE`; `PRODUCTION_DELTA=NONE`. Reference IDs resolve in `source-index.json`.

Lineage labels: SHARED_IDENTICAL / SHARED_ADAPTED / PI_ONLY_AT_SUBJECT / OMP_ONLY_AT_SUBJECT / DIFFERENT_MECHANISM / LINEAGE_NOT_ESTABLISHED. No local common ancestor exists in either repository; paired labels rest on semantic comparison plus observed divergent blobs.

## H01 — Message/turn/request/tool identity and event ordering; stable session tree identity, correlation, sequence, live vs persisted records

| Field | Value |
| --- | --- |
| Pi refs | PI-09, PI-16, PI-25, PI-33 |
| OMP refs | OMP-01, OMP-02, OMP-20, OMP-22 |
| ClineMM refs | CM-04, CM-16, CM-21 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Both descend semantically from the pi-mono agent core (same toolCallId-keyed execution events, same message lifecycle names) but pinned blobs differ and no local common ancestor exists; OMP adds pre-dispatch id repair and held result publication. Label rests on semantic comparison only. |
| HAR-01 | HAR-01 H01 (DSH event identity); historical anchor only, not re-derived |
| HAR-02 | HAR-02 H01 not inspected (bounded limitation) |
| HAR-03 | HAR-03 H01: event envelope carries no turn/attempt epoch; corroborated here, neither PI-33 nor OMP events carry an epoch |
| Search notes | grep message_end/tool_execution_end/message_start/ensureUniqueToolCallIds/parentId in both subjects |
| Observed mechanisms | Pi keys tool execution by provider toolCall.id and emits message_start/update/end; OMP repairs duplicate or missing tool-call ids at pre-dispatch (PI/OMP agent-loop) and pairs tool-result publication in call order. |
| Concrete delta | OMP mints/repairs unique tool-call ids pre-dispatch and holds result-message publication until earlier calls have settled; Pi emits tool_execution_end at completion and result messages in source order. Neither carries a turn/attempt epoch in agent events. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH - both pinned source paths read with line anchors |
| Disposition | REUSE_WITH_ADAPTATION |
| Invariant or risk | Unique stable tool-call identity and one history pairing; risk: completion-order end events vs source-order history may mislead a consumer assuming a single order. |
| Target epic | VTK-09 / EAC |
| Next witness | Two-call assistant message with different completion times; assert event order and persisted pairing against contract |

## H02 — User admission, steering vs follow-up, one/all/grouped queue behaviour, cancellation, fork/resume and claim/return conservation

| Field | Value |
| --- | --- |
| Pi refs | PI-01, PI-13, PI-14, PI-15, PI-22 |
| OMP refs | OMP-21 |
| ClineMM refs | CM-14, CM-15 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Both carry in-memory steering/follow-up queues with queue modes; OMP reworks queue claim/restore paths; blobs differ. |
| HAR-01 | HAR-01 C3/H02 durable admission evidence (historical) |
| HAR-02 | HAR-02 C3 narrow queue evidence (historical) |
| HAR-03 | HAR-03 OC inbox: durable pending row, single-transaction promotion; subjects here are weaker |
| Search notes | grep steer/followUp/getSteeringMessages/getFollowUpMessages/QueueMode/dequeue in both |
| Observed mechanisms | Pi drains steering before requests and follow-up when the loop would stop; queue default one-at-a-time; queues are in-memory only. OMP adds queue claim/restore and dequeue modes. |
| Concrete delta | Neither subject records queued user input durably; no cross-restart admission idempotency observed. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH for observed in-memory queues; MEDIUM for OMP claim/restore (partially read) |
| Disposition | REJECT_WEAKER_GUARANTEE |
| Invariant or risk | Admitted prompt conserved exactly once; in-memory queues lose admission on crash. |
| Target epic | VCC / TOCA |
| Next witness | Enqueue steering then kill the process before drain; assert conservation on restart |

## H03 — Agent versus turn owner, nested loop/termination, queue wakeup, abort/error/idle, host event serialization and terminal cardinality

| Field | Value |
| --- | --- |
| Pi refs | PI-01, PI-03, PI-04, PI-16, PI-17 |
| OMP refs | OMP-02, OMP-08, OMP-20 |
| ClineMM refs | CM-01, CM-02, CM-03, CM-04 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Same turn/agent event vocabulary; OMP reworked event emission to a synchronous non-awaited #emit and holds result-message publication; blobs differ. |
| HAR-01 | HAR-01 H03 terminal evidence historical |
| HAR-02 | HAR-02 H03 narrow |
| HAR-03 | HAR-03 H03 aborted Step.Failed settlement and terminal classification |
| Search notes | grep runLoop/terminate/finishTurn/processEvents/#emit/agent_end |
| Observed mechanisms | Pi loop: finishTurn decision end/continue; error or aborted turn hard-exits with turn_end then agent_end; idle only after awaited listeners settle; batch termination only when every finalized result sets terminate true. OMP: listeners called synchronously without awaiting returned promises; coordinator closed when an outer call is not dispatched. |
| Concrete delta | Pi awaits every listener before idle, OMP does not; Pi all-must-terminate predicate; OMP result-message hold in call order. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH - both paths anchored |
| Disposition | REUSE_WITH_ADAPTATION |
| Invariant or risk | Idle distinct from complete; listener settlement is part of run settlement; unawaited listeners weaken host consistency. |
| Target epic | VTK-08 / EAC |
| Next witness | Terminal listener that resolves after agent_end; assert idle only after it settles |

## H04 — Context/tool/model snapshot, request assembly and provider transformations, retries/cache/series identities, stale-publication fencing

| Field | Value |
| --- | --- |
| Pi refs | PI-08, PI-09, PI-11 |
| OMP refs | OMP-34, OMP-05 |
| ClineMM refs | CM-04, CM-06 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Both apply transformContext then convertToLlm per provider request; no request-series or epoch identity observed in either; blobs differ. |
| HAR-01 | HAR-01 C4/H04 series identity (historical) |
| HAR-02 | HAR-02 H04 not inspected |
| HAR-03 | HAR-03 H04/H11: no request-series identity observed in OpenCode |
| Search notes | grep transformContext/convertToLlm/prepareRequest/model snapshot in both |
| Observed mechanisms | Per-request context transform and LLM conversion exist in both; Pi prepareRequest may replace context/model/thinking level; OMP reconcileFinalCalls discards speculative plans whose planned args differ from final transformed args. |
| Concrete delta | No turn/attempt/series identity on the request or event envelope in either subject; speculative reconciliation is argument-equality only, not epoch fencing. |
| Evidence class | REAL_SOURCE |
| Confidence | MEDIUM - transformation read; retry/cache identity not inspected |
| Disposition | NOT_ESTABLISHED |
| Invariant or risk | Stale request or summary must not be silently accepted; equality-of-args is not epoch fencing. |
| Target epic | VTK-09 / provider protocol |
| Next witness | Change model/provider between turns and assert request identity and stale-publication rejection |

## H05 — Stream reduction, partial/retried/cancelled settlement, tool-call fragments, reasoning/usage, tool result projection vs transport

| Field | Value |
| --- | --- |
| Pi refs | PI-07, PI-09, PI-33 |
| OMP refs | OMP-02, OMP-04, OMP-06 |
| ClineMM refs | CM-16, CM-17 |
| Lineage classification | DIFFERENT_MECHANISM |
| Lineage rationale | Stream lifecycle vocabulary is shared (message_start/update/end, toolcall_start/delta/end), but OMP adds tool-owned stream sessions and held result publication not present in the sampled Pi. |
| HAR-01 | HAR-01 C2/H05 settlement historical |
| HAR-02 | HAR-02 C2 narrow |
| HAR-03 | HAR-03 H05 partial/aborted settlement |
| Search notes | grep message_update/toolcall_start/stopReason length/streamSession |
| Observed mechanisms | Pi fails every tool call from a stopReason=length message as unexecuted errors; partial assistant messages are replaced by the final message at message_end; OMP opens per-call stream speculation sessions discarded in finally if uncommitted. |
| Concrete delta | Pi truncation-to-error batch rule and source-ordered result projection; OMP stream sessions with explicit discard. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH for Pi truncation rule; MEDIUM for OMP stream sessions |
| Disposition | REUSE_WITH_ADAPTATION |
| Invariant or risk | Truncated arguments must never execute; speculative stream work must not survive outer call completion. |
| Target epic | TOCA / EAC |
| Next witness | stopReason=length message with parseable truncated call; assert no execution and error result |

## H06 — Tool definition/argument preparation, schema validation, pre/post hooks, direct/nested permission and decline propagation, parallel/sequential scheduling, edit admission, result identity

| Field | Value |
| --- | --- |
| Pi refs | PI-02, PI-03, PI-04, PI-05, PI-06, PI-11, PI-12, PI-19, PI-20, PI-21 |
| OMP refs | OMP-01, OMP-02, OMP-07, OMP-22 |
| ClineMM refs | CM-05, CM-09, CM-11, CM-12 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Same hooks (beforeToolCall/afterToolCall), same prepare-validate-execute shape; OMP adds pre-dispatch prepare before message_end, args-revision revalidation and lenient-arg policy; blobs differ. |
| HAR-01 | HAR-01 C5/C9 scheduling and decline (historical) |
| HAR-02 | HAR-02 H06 not inspected |
| HAR-03 | HAR-03 C9 nested composite permission-decline control propagation (issue #69433 discriminator) |
| Search notes | grep beforeToolCall/afterToolCall/prepareArguments/executionMode/terminate/block/validateAgentToolArguments |
| Observed mechanisms | Pi: abort check, prepareArguments, schema validation, beforeToolCall (block/reason/terminate), execute, afterToolCall field override; sequential if config or any tool executionMode sequential; parallel effects concurrent with ordered result publication; nested tools via runToolCall with parentToolCallId; early termination only when every result sets terminate. OMP: pre-dispatch validation and beforeToolCall before message_start/end; hook args revision revalidated and baked into the message; lenient argument validation keeps unknown root keys but never for a provider parse error; result-message events held to call order. |
| Concrete delta | OMP makes the hook-revised argument the single authoritative version before message_end and revalidates it; Pi documents before-hook context but no args rewrite. Both separate effect prevention (block) from turn stop (terminate) with an all-must-terminate batch predicate. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH - paths read with pinned refs |
| Disposition | REUSE_WITH_ADAPTATION |
| Invariant or risk | Denied effect must never execute; hook revision is untrusted input and must be revalidated; parallel effects are not safe merely because publication is ordered. |
| Target epic | HEP / VTK-AA / VTK-07 |
| Next witness | Hook rewrites args and denies a second call in the same batch; assert revalidation, no effect, and terminate semantics |

## H07 — Structured subagents/tasks, speculative start, blocking vs background, join/result consumption, timeout/cancellation/cleanup, user priority

| Field | Value |
| --- | --- |
| Pi refs | PI-05 |
| OMP refs | OMP-03, OMP-04, OMP-05, OMP-06, OMP-09, OMP-10, OMP-11, OMP-12, OMP-13, OMP-14, OMP-15, OMP-16, OMP-17, OMP-18, OMP-19 |
| ClineMM refs | CM-07, CM-18, CM-19 |
| Lineage classification | OMP_ONLY_AT_SUBJECT |
| Lineage rationale | Speculative streamed task launch observed in OMP at the pinned commit; a bounded search of the sampled Pi packages/coding-agent/src found no task/subagent tool and no speculative-launch identifiers. OMP_ONLY_AT_SUBJECT means observed in OMP and not found/excluded in the sampled Pi, not necessarily invented by OMP. Different sampled revisions may account for the difference. |
| HAR-01 | HAR-01 H07/C5 job ownership (historical) |
| HAR-02 | HAR-02 H07 not inspected |
| HAR-03 | HAR-03 H07/C1 opencode job ownership ALREADY_SUBSUMED (BWA) |
| Search notes | git ls-tree coding-agent/src for task\|subagent; grep speculativeLaunch/SpeculativeLaunchAuthorizer/SpawnRun/stream.speculation; grep authorizeLaunch |
| Observed mechanisms | OMP task.speculativeLaunch default true; BatchArgsScanner extracts context and each closed tasks[] element while a batch task call streams; TaskLaunchSession schedules per-item launches behind a promise queue; authorizeLaunch gate (extension lifecycle handlers, approval not auto-allow, interceptor rules) veto; adopt only runs whose canonical spawn params equal planned; commit/discard abort unadopted runs; coordinator discards on provider failure or non-dispatch. |
| Concrete delta | OMP starts child runs (with provider cost and possible effects) before the full tool call validates and before final beforeToolCall/approval. Abort on invalid/changed call is after launch; abort does not revoke an already performed effect. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH for controlled code paths; runtime behavior NOT_EXECUTED |
| Disposition | REJECT_WEAKER_GUARANTEE |
| Invariant or risk | No pre-authorization side effect; no stale result admission; cancellation is not containment. Early provider dispatch is an observable cost. |
| Target epic | BWA / containment / VCC |
| Next witness | Streamed batch task whose first item closes then call becomes invalid; assert whether a child effect/provider dispatch occurred before final validation (no execution now) |

## H08 — Session JSONL/tree persistence, writer owner, append/checkpoint/ack, resume/branch/fork, incomplete effects, unknown outcome and recovery

| Field | Value |
| --- | --- |
| Pi refs | PI-25, PI-26, PI-27, PI-32 |
| OMP refs | OMP-23, OMP-24 |
| ClineMM refs | CM-06, CM-13, CM-15 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Both store append-only JSONL session trees with id/parentId entries and a leaf pointer; OMP adds a storage-writer interface with optimistic expected-size precondition; blobs differ. |
| HAR-01 | HAR-01 C1 durability / C5 missing-result recovery (historical) |
| HAR-02 | HAR-02 H08 not inspected |
| HAR-03 | HAR-03 C1 durable execution claim, C5 unknown-result recovery |
| Search notes | grep appendFileSync/fsync/flush/parentId/expectedSize/rewriteFile in session managers |
| Observed mechanisms | Pi session manager: append-only JSONL tree, first write open wx, later appendFileSync; no fsync; full rewrite helper; leaf pointer branch/fork. OMP session manager documents software-crash safe but not power-loss safe, entries handed synchronously to the OS and never fsync'd; storage writer append applies line before promise settles; SessionWriteConflictError on expectedSize mismatch. |
| Concrete delta | OMP explicit durability statement and optimistic write precondition for replacing a session file; neither subject has a pre-effect durable execution claim or per-effect checkpoint. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH for durability statements and append paths; NOT_ESTABLISHED for cross-process locking |
| Disposition | DEFER |
| Invariant or risk | append != physical durability; optimistic size check is not cross-process exclusion; no exactly-once external effects. |
| Target epic | VTK-RID / EAC |
| Next witness | Concurrent writers replacing a session file with expectedSize precondition; assert one conflict rejection and no lost entries |

## H09 — Context compilation/compaction, cache stability, tool-result budget/retention, hash-anchored edit and memory-context economics

| Field | Value |
| --- | --- |
| Pi refs | PI-23, PI-24, PI-28, PI-29 |
| OMP refs | OMP-25, OMP-26, OMP-27, OMP-33 |
| ClineMM refs | CM-08, CM-10 |
| Lineage classification | DIFFERENT_MECHANISM |
| Lineage rationale | Pi has projected-entry compaction with firstKeptEntryId; OMP adds whole-file content-hash read tags and session-scoped seen-line provenance for editing - not present in the sampled Pi; memory recall-as-session-entry is OMP-only at subject. |
| HAR-01 | HAR-01 H09 compaction (historical) |
| HAR-02 | HAR-02 C6 one-pass output cap / C8 compaction (historical) |
| HAR-03 | HAR-03 C8 held summary staleness predicate; H09 sidecar |
| Search notes | grep prepareCompaction/firstKeptEntryId/appendCompaction/hashline/EditStore/memory_recall |
| Observed mechanisms | Pi prepareCompaction selects a cut point over projected entries and emits firstKeptEntryId; compaction entry appended then projection refreshed; no held-summary staleness predicate observed. OMP edit store records whole-file content-hash tags and seen lines per conversation; read emits a hashline header only for whole-line windows; edit compares expected content against pre-write bytes after write. |
| Concrete delta | Neither gives a fenced persist-before-activation guarantee or a physical durability claim; OMP hash-anchored edit identity is a token-efficient model-facing representation not seen in Pi; post-write content compare is not a validation-to-write race guard. |
| Evidence class | REAL_SOURCE |
| Confidence | HIGH for observed paths; NOT_ESTABLISHED for race protection |
| Disposition | REUSE_WITH_ADAPTATION |
| Invariant or risk | Stale anchor must reject before write; validation-to-write race is not excluded; no compaction speedup/cost claim without execution. |
| Target epic | CPB / ALS / memory |
| Next witness | Edit anchored on a tag after the file changes between verification and write; assert rejection before any write |

## H10 — Minimal core/host layering, SDK/RPC/ACP, extension activation, hook capability/trust, configurable native or plugin services, failure behaviour

| Field | Value |
| --- | --- |
| Pi refs | PI-18, PI-19, PI-20, PI-30, PI-31 |
| OMP refs | OMP-16 |
| ClineMM refs | CM-09, CM-11 |
| Lineage classification | SHARED_ADAPTED |
| Lineage rationale | Extension hook model is shared in shape (tool_call/tool_result handlers wrapping the agent tool pipeline); OMP adds speculative launch veto on lifecycle handlers; blobs differ and no manifest-scoped capability validation observed in either. |
| HAR-01 | HAR-01 H10 not inspected |
| HAR-02 | HAR-02 C7 manifest-scoped capabilities (historical) |
| HAR-03 | HAR-03 C7/H10 host boundary observed, manifest capability NOT_ESTABLISHED |
| Search notes | grep emitToolCall/emitToolResult/snapshotEventHandlers/authorizeLaunch/hasLifecycleHandlers |
| Observed mechanisms | Pi installs before/after hooks that read the extension runner at execution time; extension tool_call handlers awaited in snapshot order, first block returns; handler error is logged for tool_result and rethrown for tool_call (blocking execution). OMP authorization for early launch vetoes when any extension lifecycle handler is active, approval is not auto-allow, or an interceptor rule applies. |
| Concrete delta | OMP composes extension lifecycle presence, approval policy and interceptor rules into a launch veto; Pi reports hook errors without typed decline propagation. |
| Evidence class | REAL_SOURCE |
| Confidence | MEDIUM - hook paths read; activation/trust not fully inspected |
| Disposition | REUSE_WITH_ADAPTATION |
| Invariant or risk | Hook failure must not become success; guidance-only trust is not host policy; manifest capability remains unproven. |
| Target epic | EAC / Elm / HEP |
| Next witness | Extension handler throws in tool_call; assert effect not executed and error surfaced |

## H11 — Provider adapters, model registry and normalized streaming, reasoning, auth/capabilities, request/cache semantics

| Field | Value |
| --- | --- |
| Pi refs | (none — bounded non-coverage) |
| OMP refs | (none — bounded non-coverage) |
| ClineMM refs | (none) |
| Lineage classification | LINEAGE_NOT_ESTABLISHED |
| Lineage rationale | Not inspected: only package directory listings (packages/ai provider families) were observed; no source lines were read or anchored in this pass, so no paired comparison is established. |
| HAR-01 | HAR-01 H11 not inspected |
| HAR-02 | HAR-02 H11 not inspected |
| HAR-03 | HAR-03 H11 provider transport lifetime not inspected |
| Search notes | bounded observation only: packages/ai exists in both with provider adapter families; no credential inspection performed |
| Observed mechanisms | No mechanism inspected beyond package existence. |
| Concrete delta | Not established. |
| Evidence class | NOT_ESTABLISHED |
| Confidence | LOW - deliberate bounded non-coverage |
| Disposition | NOT_ESTABLISHED |
| Invariant or risk | Provider request/cache identity and auth capability semantics unverified for both subjects. |
| Target epic | Provider protocol / economics |
| Next witness | Dedicated provider-protocol recon with pinned refs for request assembly, retries and cache keys |

## H12 — Existing oracle/test/harness design, deterministic fixtures/production paths, telemetry/accounting, regression tests and provenance

| Field | Value |
| --- | --- |
| Pi refs | (none — bounded non-coverage) |
| OMP refs | (none — bounded non-coverage) |
| ClineMM refs | (none) |
| Lineage classification | LINEAGE_NOT_ESTABLISHED |
| Lineage rationale | Not inspected: only test directory listings (packages/agent/test/*.test.ts) were observed; no test source was read or anchored. |
| HAR-01 | HAR-01 H12 not inspected |
| HAR-02 | HAR-02 H12 not inspected |
| HAR-03 | HAR-03 H12 not inspected |
| Search notes | bounded observation only: packages/agent/test contains agent-loop.test.ts and agent.test.ts in both subjects; no test execution |
| Observed mechanisms | No oracle/harness mechanism inspected. |
| Concrete delta | Not established. |
| Evidence class | NOT_ESTABLISHED |
| Confidence | LOW - deliberate bounded non-coverage |
| Disposition | NOT_ESTABLISHED |
| Invariant or risk | Fixture determinism, production-path coverage and telemetry accounting unverified; no tests were executed. |
| Target epic | Factory / VTK |
| Next witness | Read-only static test-harness recon; do not execute upstream tests |
