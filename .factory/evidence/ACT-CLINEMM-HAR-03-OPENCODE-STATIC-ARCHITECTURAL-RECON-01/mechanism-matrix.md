# Mechanism Matrix — ACT-CLINEMM-HAR-03 (OpenCode, static)

Canonical JSON: `mechanism-matrix.json`. This file is a deterministic rendering of that JSON (same row order H01–H12; no independent content). STATIC_ONLY, `RUNTIME_EXECUTION=NOT_EXECUTED`. Subjects: OpenCode `285ae0a4e7d11efa8591fed211fa4183957a5802` (tree `1e736a218845be0a2055469d2a782be3919485fb`), ClineMM `0e0d1380ac3b6de5b60fe3e706e4eb400511e312` (tree `4fcf74e87a7005737e9a4c75c2ef9d9856df8cbd`).

## H01 — Event/log identity: session, turn, request, tool occurrence, sequence, causal parents; durable facts versus transient bus events; consumer replay cursors

- **opencode_refs**: OC-03, OC-14, OC-15, OC-16, OC-17, OC-18, OC-19, OC-21, OC-22, OC-33
- **clinemm_refs**: CM-04, CM-05, CM-14, CM-20, CM-21
- **har01_refs_or_limitation**: HAR-01 H01 (REUSE_WITH_ADAPTATION; DSH seq event map) reused by reference only; DSH not reopened.
- **har02_refs_or_limitation**: HAR-02 H01 REJECT_WEAKER_GUARANTEE (Sakana Event had only caller-chosen submission id).
- **search_notes**: git show + grep of packages/core/src/session/event.ts (re-export of schema/session-event), bus.ts publish/commitDurableEvent, projector.ts projections, session.ts log stream.
- **observed_mechanisms**: Durable event envelope carries id, aggregateID, seq, version; a per-aggregate sequence is derived as max over event sequence table, event rows, session message rows and inbox enqueued_seq, assigned inside one transaction; replay validates supplied seq/owner and dies on divergence; projection runs inside the same transaction with a commit hook; pubsub wake and route fire only after commit; projection watermarks (time_viewed) are monotone; Session.log streams bus.log after cursor with follow. No explicit turn/attempt/request causal-parent or epoch field was observed in the inspected envelope and replay paths.
- **concrete_delta**: OpenCode binds durable sequence assignment, projection and commit hook into one transaction and validates replay sequence/owner, which ClineMM identity needs as a fence; but it lacks an explicit turn/attempt epoch in the observed envelope, so late publication cannot be fenced by identity alone. Broader event-log adoption is not proposed.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — bus.ts transaction, sequence derivation and replay checks read directly at pinned lines; envelope absence is bounded to inspected files.
- **disposition**: DEFER
- **invariant_or_risk**: Per-aggregate sequence must never be reused by a concurrent projection, and replay must validate sequence/owner. Adopting a log without epoch fencing risks late stale publication; do not treat event-sourcing as a required rewrite.
- **target_epic**: VTK-09 / EAC
- **next_witness**: None proposed for rewrite. If revisited, replay a log after a crash and assert no sequence reuse and no divergent projection (static correspondence only here).

## H02 — Input acceptance, idempotency key, enqueue vs delivery vs steer/queue/cancel, serialized promotion, atomic claim/ack, interruption/resume conservation

- **opencode_refs**: OC-05, OC-06, OC-07, OC-08, OC-09, OC-10, OC-11, OC-12, OC-13, OC-14, OC-15, OC-20, OC-27, OC-28, OC-29, OC-83, OC-84
- **clinemm_refs**: CM-01, CM-05, CM-14, CM-15
- **har01_refs_or_limitation**: HAR-01 H02 REUSE_WITH_ADAPTATION (input claim/return conservation).
- **har02_refs_or_limitation**: HAR-02 H02 REUSE_WITH_ADAPTATION (Sakana bounded accepted-id dedupe plus queue snapshot; no claim/return ledger).
- **search_notes**: git show session/inbox.ts whole (706 lines), session/session.ts prompt/compact/inbox ops, projector.ts inbox cases, doorbell.ts.
- **observed_mechanisms**: Pending input lives in a pending-only SessionInboxTable. admit reconciles by (id, sessionID, type) first-admission-wins and publishes durable InboxEnqueued whose projector inserts the pending row and whose commit hook rings a durable doorbell in the same transaction. prompt is uninterruptible around admission, reconciles before preparing, commits a staged revert after preparation and before admission, admits with wake, pokes execution, then runs onAccepted. promote is serialized per Session via KeyedMutex and plans boundaries by reach: steered controls/compaction and steered prompts first, queued head only when reach allows input or control. InboxDelivered projector deletes the pending row and inserts the visible message in the same event transaction. cancel/steer/queue publish events under the session lock; projectCancelled deletes only queue/steer rows; projectDeliveryChanged only flips queue<->steer; LifecycleConflict maps to InboxConflictError.
- **concrete_delta**: OpenCode has a durable pending-only representation with atomic promotion (delete pending + insert message in one event transaction) and a durable doorbell column. Its idempotency is message-ID equality plus lifecycle conflict detection, not a content hash; promotion is serialized per session in-process. This directly corroborates/refines C3 and provides a concrete conservation design.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — Inbox admission, planning, projection, and promotion code read at pinned line ranges.
- **disposition**: REUSE_WITH_ADAPTATION
- **invariant_or_risk**: An admitted prompt must be consumed exactly once across promotion/cancel/interruption/restart: no visible message without removing the pending row, no lost pending input, idempotent re-admission by id, and cancel cannot silently delete an already promoted message.
- **target_epic**: VCC / TOCA / AA
- **next_witness**: Admit a prompt, interrupt between admission and promotion, restart and promote; assert exactly one visible message, no pending residue. Separately cancel after promotion and assert InboxConflictError. RED: duplicate or lost prompt, or cancel silently removing a visible message.

## H03 — Foreground ownership and closing admission boundary, terminal convergence/cardinality, error/abort/finalizers, UI/backend distinction; can idle coexist with unfinished obligations?

- **opencode_refs**: OC-04, OC-21, OC-23, OC-24, OC-25, OC-26, OC-31, OC-36, OC-37, OC-38, OC-74, OC-80, OC-81
- **clinemm_refs**: CM-01, CM-02, CM-03, CM-04
- **har01_refs_or_limitation**: HAR-01 H03 ALREADY_IMPLEMENTED.
- **har02_refs_or_limitation**: HAR-02 H03 ALREADY_IMPLEMENTED (Sakana terminal only a doc invariant).
- **search_notes**: git show execution.ts layer + claimOnCommit, doorbell.ts, run-coordinator.ts, runner/step.ts outcomes, background.ts blocking.
- **observed_mechanisms**: Execution ownership is a write-ahead claim recorded in the same transaction as Execution.Started with the doorbell moved into time_suspended; terminal classification is succeeded/interrupted(reason user or shutdown)/failed. interrupt resolves when accepted, not when cleanup settles; awaitIdle composes settlement. Runner positions Fresh/Continue/BetweenTurns with reach; user interaction triggers stopReason(user) then interrupt. blocking() explicitly lists unfinished obligations: unacknowledged background jobs, pending promotable inbox prompts, and active non-stopping descendants, so idle (no drain) can coexist with unfinished obligations. Session.remove interrupts, awaits idle, cancels jobs, closes transport and deletes parent before children.
- **concrete_delta**: OpenCode makes IDLE distinct from COMPLETE: operational idle is separate from the obligation list, and recovery is a database claim property. ClineMM already has turn-phase claim and deferred completion authority (CM-01..CM-04); no new authority is implied and ClineMM representation is not reopened.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — execution.ts, doorbell.ts, step.ts and background.ts read at pinned ranges.
- **disposition**: ALREADY_IMPLEMENTED
- **invariant_or_risk**: Idle must never be reported as completion while background jobs, pending inbox work or active descendants remain; terminal cardinality stays one; shutdown preserves the claim for recovery while user stop settles.
- **target_epic**: VTK-08 / EAC
- **next_witness**: Interrupt a running turn while a background job and a pending prompt exist; assert the session reports idle but remains blocking, and that exactly one terminal is emitted. RED: UI completion while obligations remain, or double terminal.

## H04 — Provider request preparation, immutable request/tool/model snapshots, retry vs fresh series, generation/epoch and late-publication fencing; stream transport lifetime

- **opencode_refs**: OC-36, OC-54, OC-55, OC-82
- **clinemm_refs**: CM-06, CM-16, CM-17
- **har01_refs_or_limitation**: HAR-01 H04 REUSE_WITH_ADAPTATION (request-series/epoch).
- **har02_refs_or_limitation**: HAR-02 H04 NOT_ESTABLISHED (Sakana snapshots per call, no series marker).
- **search_notes**: git show model-request.ts prepare section, runner/step.ts retry branch, grep Outcome.Retry; model-transport.ts not fully inspected.
- **observed_mechanisms**: SessionModelRequest.prepare exposes a retry hook and executeTool with interaction recovery; step returns Outcome.Retry with freshAssistant only when llmError and there are no tool interactions and no interruption. Pinned transport lifetime and request-series/epoch fencing were not established in this pass.
- **concrete_delta**: Bounded: a freshAssistant retry outcome and interaction recovery were observed; immutable request/tool/model snapshots and request-series/epoch fencing relative to ClineMM CM-06 were not established.
- **evidence_class**: REAL_SOURCE
- **confidence**: low — Only the prepare/retry and interaction-recovery slices were inspected; transport and series identity were not read.
- **disposition**: NOT_ESTABLISHED
- **invariant_or_risk**: A retry must reuse the exact prepared request and cannot publish into a committed assistant occurrence; a request after context replacement must be a distinct series. Not established for OpenCode here.
- **target_epic**: VTK-09 / provider protocol
- **next_witness**: After an authorized implementation seam is identified, force one provider retry and assert a single occurrence scope plus no duplicate assistant terminal. RED: retry appends into the same visible assistant message.

## H05 — Stream reduction, partial/error/cancel settlement, failed attempt vs assistant history, usage accounting, incomplete tool-call phases

- **opencode_refs**: OC-32, OC-34, OC-36, OC-37, OC-38, OC-55, OC-68
- **clinemm_refs**: CM-02, CM-06, CM-16, CM-17
- **har01_refs_or_limitation**: HAR-01 H05 REUSE_WITH_ADAPTATION.
- **har02_refs_or_limitation**: HAR-02 H05 REUSE_WITH_ADAPTATION (Sakana partial text transient, failed-turn record).
- **search_notes**: git show runner/llm.ts settleAssistant and Compaction.Failed; step.ts interaction outcome and classifyToolExits; grep Outcome.Retry.
- **observed_mechanisms**: settleAssistant publishes Step.Failed aborted so an assistant whose step never published a terminal cannot stay open; user interaction triggers stopReason(user) then interrupt; classifyToolExits separates typed fail interaction reasons from die causes; manual compaction failure publishes Compaction.Failed with aborted vs compaction.failed; retry uses freshAssistant. Full stream-reduction and usage accounting paths were not inspected.
- **concrete_delta**: Narrow corroboration of C2: a failed/interrupted attempt is settled with an explicit aborted Step.Failed and retry creates a fresh assistant; no new mechanism beyond the corroboration.
- **evidence_class**: REAL_SOURCE
- **confidence**: medium — Only settlement and interaction paths were read; partial stream reduction and usage normalization not inspected.
- **disposition**: REUSE_WITH_ADAPTATION
- **invariant_or_risk**: A failed or aborted attempt must not fabricate committed assistant history and must not emit a second terminal; usage accounting must not double-count.
- **target_epic**: TOCA / EAC
- **next_witness**: Abort a step after partial assistant text and assert one aborted Step.Failed, no committed assistant message, and one terminal. RED: visible assistant message from the aborted attempt or duplicate terminal.

## H06 — Tool and nested effect authorization, occurrence binding after rewrite, permission rules, deny vs declined/cancelled, scoped decisions, dispatch-time validation, concurrency/conflicts, Code Mode bridge, result recovery

- **opencode_refs**: OC-49, OC-50, OC-51, OC-52, OC-53, OC-54, OC-55, OC-56, OC-57, OC-58, OC-59, OC-60, OC-61, OC-62, OC-63, OC-64, OC-65, OC-66, OC-67
- **clinemm_refs**: CM-05, CM-09, CM-11, CM-12
- **har01_refs_or_limitation**: HAR-01 H06 REUSE_WITH_ADAPTATION.
- **har02_refs_or_limitation**: HAR-02 H06 REUSE_WITH_ADAPTATION (Sakana declared capability at registration, dispatch re-resolve; issue #17 doc invariant).
- **search_notes**: git show permission.ts whole, tool/runtime.ts execute, model-request.ts executeTool recovery, step.ts classifyInteraction/classifyToolExits, codemode tool.ts nested executeTool, codemode tool-runtime failure(), tool.ts codemode enablement.
- **observed_mechanisms**: evaluateInput precedence: configured agent/session rules deny first, managed policy, saved allow, permission.evaluate hook, unattended rules. assert denies with BlockedError; ask awaits a deferred; on reject the deferred fails DeclinedError (or CorrectedError with feedback); Declined/Cancelled are raised as Effect.die defects so leaf mapError cannot convert them; SessionModelRequest.executeTool recovers interaction from die/fail cause and re-fails typed; step maps DeclinedError to user stop and interrupts. Nested Code Mode calls register permission.nested(id, context.id) to show on the parent row; the Code Mode tool-runtime failure() converts every non-interrupt cause to an ordinary ToolError string; nested executeTool passes cancel: undefined and states a nested call never fails the execute call with its own error.
- **concrete_delta**: Direct dispatch preserves typed decline as turn-stop interaction and prevents the effect; the nested Code Mode path converts the decline defect to an ordinary script/tool error, so the denied effect is prevented but turn-stop propagation is not preserved (issue #69433 discriminator: STILL_SOURCE_CANDIDATE by pinned source; not reproduced). Precedence order and nested parent-row mapping are design mechanisms worth adapting; Code Mode declaration adoption is not proposed.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — permission, model-request, step, tool/runtime, codemode nested path and tool/AGENTS.md read at pinned lines; no runtime execution.
- **disposition**: REUSE_WITH_ADAPTATION
- **invariant_or_risk**: A denied/declined effect must never execute; decline must remain distinguishable from ordinary tool failure at every composite boundary and must preserve turn-stop propagation. Code Mode failure() currently erases that distinction (source candidate).
- **target_epic**: HEP / VTK-AA / VTK-07
- **next_witness**: Deny a permission inside a nested composite tool call; assert the denied effect did not execute and that the decline remains distinguishable from a normal tool failure (turn stops or is surfaced as a decline). RED: script catches the denial as an ordinary ToolError and continues as if the tool failed.

## H07 — Job/subagent ownership, blocking vs background semantics, structured wait/join, notification consumption, cancellation/teardown, user precedence, wakeup and successor admission

- **opencode_refs**: OC-39, OC-40, OC-41, OC-42, OC-43, OC-44, OC-45, OC-46, OC-47, OC-48, OC-74
- **clinemm_refs**: CM-07, CM-18, CM-19
- **har01_refs_or_limitation**: HAR-01 H07 ALREADY_IMPLEMENTED.
- **har02_refs_or_limitation**: HAR-02 H07 ALREADY_IMPLEMENTED.
- **search_notes**: git show job.ts whole (1112 lines), background.ts blocking, session.ts remove ordering.
- **observed_mechanisms**: A scoped process-local registry backed by a durable SQLite job table until completion notification admitted. Jobs fork a Scope and carry a generation counter; background job row is persisted before the run is forked; wait awaits done with optional timeout; block races done vs backgrounded deferred, consumes on finish; background/backgroundAll mark blocking jobs backgrounded; cancelInternal has caller/quiet/teardown modes and resolves acknowledged after scope close; cancelSession deletes job rows; rehydrate preserves notificationID and generation; settle maps interruptsOnly to cancelled and leaves a row running on teardown.
- **concrete_delta**: OpenCode structured wait/block/background and durable notification-id job rows corroborate ClineMM BWA structured-command join and durable job lifecycle; ClineMM already qualifies this (CM-07/18/19). No ClineMM behavior is reopened by a different representation.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — job.ts and background.ts read at pinned ranges.
- **disposition**: ALREADY_IMPLEMENTED
- **invariant_or_risk**: Background work must remain owned by a generation-scoped owner, with at most one completion notification admitted, explicit cancel modes, and teardown never fabricated as terminal. User stop precedence remains unchanged.
- **target_epic**: BWA / VCC / containment
- **next_witness**: Background a running job and let it complete while the session is idle; assert exactly one notification admission and no duplicate after cancel/teardown. RED: background notice duplicated or lost after restart.

## H08 — Database/event log/projection transactions, per-aggregate sequence, append/commit/ack/publish, pre-effect checkpoints, restart and unknown-execution recovery

- **opencode_refs**: OC-14, OC-15, OC-16, OC-17, OC-18, OC-19, OC-23, OC-26, OC-75, OC-76, OC-77
- **clinemm_refs**: CM-06, CM-07, CM-13, CM-19
- **har01_refs_or_limitation**: HAR-01 H08 REUSE_WITH_ADAPTATION.
- **har02_refs_or_limitation**: HAR-02 H08 REJECT_WEAKER_GUARANTEE (Sakana best-effort append; no pre-effect checkpoint).
- **search_notes**: git show bus.ts commitDurableEvent, database.ts PRAGMAs, execution.ts claimOnCommit, store.ts claim.
- **observed_mechanisms**: commitDurableEvent runs uninterruptible inside db.transaction with behavior immediate: sequence/owner checks, projector loop, optional commit hook, EventSequenceTable upsert, durable EventTable insert; route and pubsub wake fire only after commit. SQLite PRAGMAs: journal_mode=WAL, synchronous=NORMAL, busy_timeout=5000. Execution start writes a durable claim in the same transaction as Execution.Started; a surviving claim with no terminal is the process-death signature and recovery is described as a property of the database.
- **concrete_delta**: OpenCode provides logical atomicity of event, sequence, projection and commit hook in one transaction with replay validation and a durable execution claim. This is stronger than the Sakana append model but it is SQLite logical atomicity plus WAL/NORMAL, not a documented physical durability guarantee and not exactly-once external effects; HTTP effect boundary is outside the transaction.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — bus transaction body, PRAGMAs and claim paths read at pinned lines; no durability measurement.
- **disposition**: REUSE_WITH_ADAPTATION
- **invariant_or_risk**: Pre-effect intent must be persisted before the effect; transaction ack is logical atomicity, not a proven physical durability or external exactly-once guarantee; an unknown outcome after crash must not be blindly retried.
- **target_epic**: VTK-RID / EAC
- **next_witness**: Simulate a crash after commit before notify: assert one event row, one sequence, one projection and recovery from a surviving claim. RED: sequence reuse/projection divergence or lost committed event after restart.

## H09 — Tool size caps and provenance, prompt/cache economics, compaction/native/background summary lifecycle, identity of source prefix, stale summary rejection, activation and cancellation, overflow progress

- **opencode_refs**: OC-68, OC-69, OC-70, OC-71, OC-72, OC-73, OC-34, OC-35, OC-21
- **clinemm_refs**: CM-08, CM-10
- **har01_refs_or_limitation**: HAR-01 H09 ALREADY_IMPLEMENTED.
- **har02_refs_or_limitation**: HAR-02 H09 REUSE_WITH_ADAPTATION (Sakana compaction; candidate C8).
- **search_notes**: git show compaction.ts precomputed/usePrecomputed/due/summarize sections; grep compaction constants; compaction-background.ts; runner/llm.ts compaction failure.
- **observed_mechanisms**: A background summary is precomputed into a held record keyed per Session, carrying firstID, keepID, tailLimit, failures, usage and fiber. usePrecomputed discards for native compaction, history changed (heldIndex<0) or tail longer than tailLimit, interrupts the held fiber and records the discard reason; otherwise it waits for the summary, adds the held usage to spent, and returns a summary with metadata.keepID. due() suppresses when the last message is a completed compaction. Summary retains the normal request prefix so the summary request can reuse the prompt cache (design comment; no measured savings). Background compaction has bounded counts; a manual compaction failure publishes Compaction.Failed.
- **concrete_delta**: OpenCode holds a background summary with source-prefix identity (firstID/keepID) and a staleness/tail-length predicate applied at activation, plus cost accounting for held usage. This refines C8; it does not claim measured prompt-cache savings.
- **evidence_class**: REAL_SOURCE
- **confidence**: high — Precompute set, invalidation predicate, due and compaction failure paths read at pinned lines; no numbers transplanted.
- **disposition**: REUSE_WITH_ADAPTATION
- **invariant_or_risk**: A held summary must only apply while its source prefix and tail predicate hold; stale summaries are discarded and cancelled; unused held cost is accounted; canonical transcript is not mutated by a held summary. No savings claim from docs.
- **target_epic**: CPB / ALS / VTK-09
- **next_witness**: Hold a background summary, then change history or exceed the tail limit before activation; assert discard with reason, cancellation of the held fiber and no context swap. RED: stale summary applied.

## H10 — Extension and dependency composition, Effect scopes/layers/finalizers, optional plugins and Code Mode guest/host boundaries, typed action/capability enforcement, failure behavior

- **opencode_refs**: OC-40, OC-42, OC-56, OC-57, OC-60, OC-62, OC-66, OC-80
- **clinemm_refs**: CM-09, CM-12, CM-16
- **har01_refs_or_limitation**: HAR-01 H10 REJECT_WEAKER_GUARANTEE.
- **har02_refs_or_limitation**: HAR-02 H10 REUSE_WITH_ADAPTATION (Sakana manifest action filter + audited rejection).
- **search_notes**: git show job.ts Scope fork/close, permission close finalizer, codemode tool-runtime hooks and failure(); extension manifests not inspected.
- **observed_mechanisms**: Effect Layer/Scope composition; jobs fork and close scopes; a permission close finalizer rejects pending requests with CancelledError; Code Mode host boundary exposes tool.before/extension.before hooks and a key <runId>:<callId>; guest calls run through host-provided tools. No manifest-scoped action capability validation was observed in the inspected boundary.
- **concrete_delta**: Scoped finalizers and a host boundary exist; typed manifest-scoped action capability enforcement (C7) was not established. Do not propose Effect runtime migration or Code Mode adoption.
- **evidence_class**: REAL_SOURCE
- **confidence**: low — Boundary code read; plugin/extension manifest files were not inspected, so capability enforcement is NOT_ESTABLISHED.
- **disposition**: NOT_ESTABLISHED
- **invariant_or_risk**: A plugin/extension proposal must not become an effect without host validation; scope teardown/finalizers must not disappear silently; host enforcement must be independent of guest cooperation. Not established here.
- **target_epic**: EAC / Elm / HEP
- **next_witness**: If revisited, statically locate a manifest/capability check at the Code Mode host boundary and assert unpermitted actions are rejected and audited. RED: guest action executes without host validation.

## H11 — Provider-native request/transport/retry semantics and streaming tool/reasoning/usage normalization; source-visible routing only

- **opencode_refs**: OC-82
- **clinemm_refs**: CM-16, CM-17
- **har01_refs_or_limitation**: HAR-01 H11 NOT_ESTABLISHED.
- **har02_refs_or_limitation**: HAR-02 H11 NOT_ESTABLISHED.
- **search_notes**: Not inspected beyond SessionModelRequest.prepare slice; packages/ai and session/model-transport.ts were not read.
- **observed_mechanisms**: Not inspected at this pass.
- **concrete_delta**: Not established.
- **evidence_class**: NOT_ESTABLISHED
- **confidence**: low — Out of the prioritized W2-A/B/C/D scope and not read.
- **disposition**: NOT_ESTABLISHED
- **invariant_or_risk**: Provider normalization semantics must not be inferred from package names.
- **target_epic**: Provider protocol / economics
- **next_witness**: Dedicated provider-protocol recon with its own authority.

## H12 — Existing production-shaped tests, deterministic scheduler/fixture/oracle design, mutation/fault seams, source-bound telemetry and evidence contracts

- **opencode_refs**: (none)
- **clinemm_refs**: CM-04, CM-20
- **har01_refs_or_limitation**: HAR-01 H12 ALREADY_IMPLEMENTED.
- **har02_refs_or_limitation**: HAR-02 H12 ALREADY_IMPLEMENTED (Sakana protocol testdata per API/version).
- **search_notes**: No test, fixture, oracle or telemetry file was inspected in OpenCode for this recon.
- **observed_mechanisms**: Not inspected at this pass.
- **concrete_delta**: Not established; a test file presence alone is not evidence of an oracle contract.
- **evidence_class**: NOT_ESTABLISHED
- **confidence**: low — Not inspected; out of prioritized scope.
- **disposition**: NOT_ESTABLISHED
- **invariant_or_risk**: No claim about OpenCode test or telemetry quality is made.
- **target_epic**: VTK / Factory
- **next_witness**: Dedicated test/fixture correspondence recon if needed.
