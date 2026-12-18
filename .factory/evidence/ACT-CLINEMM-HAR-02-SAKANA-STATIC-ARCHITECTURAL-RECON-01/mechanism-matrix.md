# Mechanism Matrix — ACT-CLINEMM-HAR-02 (Sakana Code, static)

Canonical JSON: `mechanism-matrix.json`. This Markdown is rendered deterministically from that JSON. RUNTIME_EXECUTION=NOT_EXECUTED for every row.

Subjects: Sakana `84c4dc6e45ea554a964c7d989930cd5f312f6bdd` (tree `f6fa3c986957482069c2a81c5b4834ff483c670f`); ClineMM `1e858c3f9c3fd7c638049c331bfbe1866ceadc46` (tree `622c6fb1a4a01fe660c4efe0c0f2b2efc2704be4`).

## H01 — Event envelope, session/turn/request/attempt identity, causal parents, sequence and correlation; frontend wire protocol vs authority

- **Sakana refs**: SK-01, SK-02, SK-03, SK-04, SK-05
- **ClineMM refs**: CM-01, CM-05, CM-20, CM-21
- **HAR-01 refs / limitation**: DSH-01, DSH-02, DSH-03 reused by reference (DSH seq'd event map). Limitation: DSH not reopened.
- **Search notes**: Searched Event/EventMsg/Submission/envelope and terminal vocabulary in core/src/protocol.rs; no sequence number, causal parent or attempt id field exists anywhere in Event.
- **Observed mechanisms**: Event{id (submission id chosen by the caller), sender_id (agent id), msg}; terminal invariant stated only in a doc comment; enums internally tagged snake_case; ts-rs TS bindings generated from the Rust types
- **Concrete delta**: Sakana correlation is a caller-chosen submission id plus agent id only: no sequence number, no causal parent, no attempt/request occurrence identity. It is weaker than ClineMM's epoch-fenced occurrence identity and than HAR-01's DSH seq'd-event observation.
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — protocol.rs envelope and enum declarations read whole; absence of identity fields is source-visible.
- **Disposition**: REJECT_WEAKER_GUARANTEE
- **Invariant / risk**: An envelope with only a submission id cannot fence a late or duplicate publication from an obsolete attempt; adopting it would weaken ClineMM occurrence-bound identity.
- **Target epic**: VTK-09 / EAC
- **Next witness**: None proposed; keep ClineMM identity. If revisited, compare ClineMM epoch-fenced event identity against this envelope statically.

## H02 — Input admission, submit/queue/steer/interruption, claim/return/retry/restart conservation

- **Sakana refs**: SK-03, SK-18, SK-20, SK-21, SK-22, SK-23, SK-29, SK-33, SK-34, SK-35
- **ClineMM refs**: CM-14, CM-18, CM-20
- **HAR-01 refs / limitation**: DSH-12..DSH-15 (inbox claim/return) reused; HAR-01 candidate C3 (durable input claim/return conservation); ClineMM PendingPromptsController internals were NOT inspected in HAR-01 (limitation carried).
- **Search notes**: Traced intake() screening, queue persistence, accepted-id dedupe, restore() and drain/close mailbox in session.rs; steering mailbox in agent.rs.
- **Observed mechanisms**: intake() drops a resent client_message_id using a bounded (1024) in-memory accepter persisted as Record::Accepted; queue snapshot persisted as Record::Queue on every push/pop; resume restores queue and accepted ids; busy input is steered into a mailbox or queued; interrupt cancels the turn and drops the accepted continuation but keeps user-queued input; Op::TurnEnd prefers user queue over continuation.
- **Concrete delta**: Sakana corroborates HAR-01 C3 in a narrowed form: durable admit-side dedupe of accepted ids plus a durable queue snapshot restored on resume, rather than a claim/return ledger. ClineMM correspondence was not inspected here beyond its event declarations.
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — intake, queue persistence and resume restore read at pinned lines.
- **Disposition**: REUSE_WITH_ADAPTATION
- **Invariant / risk**: An admitted prompt should be consumed exactly once across failure/restart. Risk: the accepted-id set is bounded at 1024, so an old id can be re-accepted after eviction (duplicate delivery after long sessions).
- **Target epic**: VCC / TOCA
- **Next witness**: Restart/resume witness: admit a prompt with a client id, restart, and assert neither loss nor duplication; separately overflow the accepted set to observe the eviction boundary.

## H03 — Session/engine terminal ownership, terminal cardinality, error-vs-abort ordering, close/admission race, token accounting; issue #17 discriminator

- **Sakana refs**: SK-01, SK-09, SK-10, SK-11, SK-13, SK-14, SK-15, SK-16, SK-17, SK-24, SK-67, SK-68, SK-71, SK-72, SK-73
- **ClineMM refs**: CM-02, CM-03, CM-04, CM-20, CM-21
- **HAR-01 refs / limitation**: HAR-01 H03 (ClineMM terminal authority stronger, ALREADY_IMPLEMENTED); DSH-01 turn/end; no DSH issue-#17 equivalent exists.
- **Search notes**: Read all four settlement functions (emit_turn_complete, finish_turn_aborted, finish_turn_completed, emit_turn_failed), emit_context_usage, TurnEndGuard Drop, engine.rs wasm error paths, run_turn, and the regression tests. Checked commit 73ca914 (#24) and bd51ed1 ancestry.
- **Observed mechanisms**: Terminal invariant documented only; emitted through four settlement functions each preceded by emit_context_usage; Error settlement appends Record::turn_failed then emits Error and never emits TurnAborted; run_turn returns early when is_err (guard added by 73ca914 #24) so the failing operation's usage+error is the single terminal; test failed_compaction_ends_the_turn asserts one Error, one TokenUsage and no TurnAborted/TurnComplete; TurnEndGuard Drop emits a failure terminal on panic; no per-turn terminal latch exists in Session.
- **Concrete delta**: Issue #17 path: reported at bd51ed1 (an ancestor of HEAD); pinned HEAD 84c4dc6e contains 73ca914 (#24) whose is_err early-return and regression test exclude the reported 'second TokenUsage + TurnAborted after Error' on the builtin LLM-call and compaction-failure routes => SOURCE_PATH_EXCLUDES_REPORTED_DUPLICATION for that route. Residual source candidates remain for panic-after-terminal (TurnEndGuard Drop) and for a wasm engine guest that calls notify_turn_completed and then returns an error (engine.rs emits turn_failed) because no session-level terminal latch exists. ClineMM's Elm completion authority is strictly stronger.
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — All terminal emitters, the guard, the fix commit and the asserting test were read at pinned lines; no execution performed.
- **Disposition**: ALREADY_IMPLEMENTED
- **Invariant / risk**: Exactly-one-terminal is enforced by call-site discipline and a local early return, not by a session latch; a second terminal remains source-possible on the panic and wasm-engine error paths.
- **Target epic**: VTK-08 / EAC
- **Next witness**: Bounded future witness (not this ACT): drive a wasm engine that calls notify_turn_completed then returns Err and count terminals; and panic a task after a terminal is emitted.

## H04 — Provider request preparation, immutable snapshots, retry vs fresh series, cancellation and stale-publication fencing (source-visible routing only)

- **Sakana refs**: SK-25, SK-37, SK-31, SK-60, SK-61, SK-68
- **ClineMM refs**: CM-04, CM-06
- **HAR-01 refs / limitation**: DSH-11, DSH-18 (request/header startsSeries) reused; HAR-01 candidate C4 (new request series on surface change). ClineMM provider request preparation was only structurally inspected in HAR-01.
- **Search notes**: Read call_llm snapshot lines, middleware reduce_model_request, client stream dispatch, retry loop and compaction trigger; searched for series/occurrence/attempt identity and found none.
- **Observed mechanisms**: call_llm snapshots messages and tool specs, lets middleware rewrite or short-circuit them, streams, records usage, then lets model.after_response rewrite the reply; retries live in the Retryable client wrapping run_with_retry which re-invokes the same body closure; cancellation is a CancellationToken; no request series, occurrence or attempt identity exists.
- **Concrete delta**: Sakana does not corroborate HAR-01 C4: there is no marker separating a retry from a fresh request after compaction. ClineMM already has an epoch-fenced approval occurrence identity and a deterministic request-local checkpoint id, which are different mechanisms.
- **Evidence class**: REAL_SOURCE
- **Confidence**: medium — call_llm and retry wrapper read; routing metadata in providers/model_catalog only skimmed.
- **Disposition**: NOT_ESTABLISHED
- **Invariant / risk**: Without series identity a consumer cannot tell a retry attempt from a new request series after compaction; nothing transferable.
- **Target epic**: VTK-09 / provider protocol
- **Next witness**: None offered by Sakana. If C4 is pursued later it stays a DSH-derived candidate.

## H05 — Streaming, partial response, attempt-only evidence vs model-visible messages, terminal settlement and late/chunk error handling

- **Sakana refs**: SK-10, SK-11, SK-14, SK-16, SK-19, SK-25, SK-62, SK-70, SK-73
- **ClineMM refs**: CM-16, CM-17
- **HAR-01 refs / limitation**: DSH-16 (AssistantStreamAttempt) reused; HAR-01 candidate C2 (attempt settlement distinct from committed history).
- **Search notes**: Read EventEmitter streaming handler, call_llm error mapping, emit_turn_failed, run_turn record order and the metering test.
- **Observed mechanisms**: Partial text is emitted only as AgentMessageDelta events and is never recorded; the assistant Message is recorded only after a successful call; on failure no assistant message is recorded and a durable Record::turn_failed plus TokenUsage precede Error; retries emit transient StreamRetry events only; a cancelled reply carries no usage.
- **Concrete delta**: Sakana partially corroborates HAR-01 C2: a failed turn leaves a durable turn_failed record and metered usage without fabricating a model-visible assistant message. It has no separate attempt record for individually retried attempts (only transient events).
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — Emitter, error mapping and settlement read at pinned lines.
- **Disposition**: REUSE_WITH_ADAPTATION
- **Invariant / risk**: Failed attempts must leave evidence without becoming model-visible history; here durable evidence exists per failed turn, not per retried attempt.
- **Target epic**: TOCA / EAC
- **Next witness**: Fail a model call after streaming text and assert no assistant message is recorded while TokenUsage + turn_failed are, and that a retried attempt leaves at most a transient event.

## H06 — Tool registry/dispatch, permissions after middleware rewrites, effect identity, scheduling, scoped FS, subprocess/sandbox enforcement and unknown outcomes

- **Sakana refs**: SK-12, SK-26, SK-30, SK-36, SK-40, SK-41, SK-44, SK-45, SK-46, SK-47, SK-56, SK-57, SK-58, SK-59, SK-75
- **ClineMM refs**: CM-05, CM-11, CM-12
- **HAR-01 refs / limitation**: DSH-22, DSH-20 reused; HAR-01 candidate C5 (exclusive scheduling, dispatch-time revalidation, missing-result recovery). ClineMM tool execution pipeline was NOT inspected in HAR-01 (limitation carried).
- **Search notes**: Read registry, dispatch_tool, call_tool, reduce_tool_before/apply_tool_before_actions/resolve_gate, wasm tool host write imports, policy confined_write, sandbox backend/prove/command, shell bash and repair_missing_tool_results.
- **Observed mechanisms**: Tool registration requires a declared capability set (never defaulted); dispatch re-resolves by name under the agent activation and parses args with cwd/policy/cancel bound; middleware may rewrite arguments and propose allow/ask/deny or short-circuit, with deny/ask winning; the host policy is enforced inside the effect (confined_write, proven kernel sandbox) rather than by the gate decision; plugin file writes are policy-gated with no-policy => deny and remove refuses the file the same call wrote; all tool calls of one reply run concurrently via join_all with conflict avoidance delegated to the prompt; missing tool results are restored as an unknown outcome rather than retried.
- **Concrete delta**: Sakana corroborates only the conservative missing-result component of C5; it contradicts exclusive-by-default scheduling (concurrent batch) and has no captured-definition identity check at dispatch. Concrete transferable pieces: mandatory capability declaration at registration, host-side policy for plugin file effects (no-policy denies, alias removal refused), and unknown-outcome repair of incomplete tool results.
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — Registry, dispatch, gate, policy, sandbox and repair paths read at pinned lines.
- **Disposition**: REUSE_WITH_ADAPTATION
- **Invariant / risk**: Authorization must bind the actual effect: Sakana re-enforces host policy inside the effect and records rewrite both sides; concurrency without exclusivity is a conflict risk it explicitly leaves to the prompt.
- **Target epic**: HEP / VTK-AA / VTK-07
- **Next witness**: Two-call-in-one-reply case asserting current ClineMM scheduling; plugin file-write host import without a policy must be denied; alias removal of a just-written file must be refused.

## H07 — Continuation, background work, task ownership, stop/cancel propagation, user precedence, idle vs final completion

- **Sakana refs**: SK-09, SK-10, SK-19, SK-20, SK-23, SK-24, SK-33, SK-35, SK-39, SK-51, SK-52
- **ClineMM refs**: CM-03, CM-04, CM-18
- **HAR-01 refs / limitation**: HAR-01 H07 ALREADY_IMPLEMENTED (ClineMM continuation authority substantially stronger).
- **Search notes**: Read continuation slot take/drop/close, turn.end continuation arbitration, Op::TurnEnd precedence, interrupt_turn, TurnEndGuard abort_sub_tasks, wait_task grace and wasm guest spawn refusal.
- **Observed mechanisms**: turn.end is the only effectful notify point and can propose session.continue or a session title; one accepted continuation slot with a closed flag; user queue takes priority over continuation and the continuation is dropped with an event; interrupt drops the continuation; sub-tasks abort at turn end; wait_task aborts after TASK_STOP_GRACE only when cancellation was requested; a wasm guest spawn is refused while busy.
- **Concrete delta**: Sakana covers the same ground structurally but with less authority: precedence and drop are local conventions and no obligation marker/epoch fencing exists. No transferable delta beyond HAR-01 H07.
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — All continuation and cancellation paths read at pinned lines.
- **Disposition**: ALREADY_IMPLEMENTED
- **Invariant / risk**: A continuation must not outlive its turn or override user input; Sakana relies on a slot flag closed at loop exit.
- **Target epic**: VCC / BWA
- **Next witness**: None; ClineMM already carries stronger continuation authority per HAR-01 H07.

## H08 — Persistence, flush/checkpoint, atomic write, restart/session resume, incomplete tools, transcript vs event projection

- **Sakana refs**: SK-16, SK-24, SK-27, SK-28, SK-29, SK-30, SK-48, SK-63, SK-71
- **ClineMM refs**: CM-06, CM-07, CM-13, CM-19
- **HAR-01 refs / limitation**: DSH-17, DSH-24, DSH-25 reused; HAR-01 candidate C1 (boundary-scoped checkpoint before provider/tool effect).
- **Search notes**: Read Transcript open/append/sync, Session::record/append, apply_compaction, restore, repair_missing_tool_results, SessionStore touch, TurnEndGuard sync call.
- **Observed mechanisms**: Append-only JSONL with an exclusive file lock (a second handle never writes); append is best-effort write_all without fsync and sync() is a separate fsync called at turn end from TurnEndGuard drop; record() appends and then pushes live history without checking the append result, while apply_compaction refuses to swap history when the compaction record did not persist; resume rebuilds live history (last compaction wins) and repairs missing tool results as unknown outcomes; the sqlite index is touched only after a successful append.
- **Concrete delta**: Sakana does NOT corroborate HAR-01 C1: there is no flush/checkpoint before provider dispatch or tool effect; durability arrives only at turn end and append failure for messages is silently ignored. It does provide one fail-closed ordering worth noting (compaction record persisted before live history swap).
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — Transcript, record, compaction and resume paths read at pinned lines.
- **Disposition**: REJECT_WEAKER_GUARANTEE
- **Invariant / risk**: A logical append is not a durable acknowledgement: a crash can lose records of effects already performed; appending then ignoring failure lets disk and memory diverge.
- **Target epic**: VTK-RID / EAC
- **Next witness**: Inject an append failure and interrupt mid-turn; assert divergence between recorded history and disk and that no pre-effect durability barrier exists.

## H09 — Context window management, compaction, truncation/recovery, context provenance/cache, request-generation change; prompt/tool discovery

- **Sakana refs**: SK-10, SK-17, SK-28, SK-31, SK-32, SK-49, SK-50, SK-68
- **ClineMM refs**: CM-06, CM-08
- **HAR-01 refs / limitation**: DSH-09, DSH-18 reused; HAR-01 candidate C4.
- **Search notes**: Read compaction_tokens/over_compact_limit, tool_output_max_bytes, call_tool cap application, run_compaction, spawn_compaction, compaction gate in run_turn.
- **Observed mechanisms**: Before every request the loop checks over_compact_limit (measured prompt plus estimate since) and compacts, with a compaction_helps latch so a pointless repeat is not attempted; a failed compaction ends the turn with a failure terminal; compaction replaces history with a system prefix, recent user messages and a summary and persists the record before the swap; a single tool result is hard-capped at a quarter of the active model context window and that cap is applied once before events, transcript and history; no request-generation/series marker exists.
- **Concrete delta**: Independent of DSH: a model-window-derived byte cap on one tool result applied once at the central result path, and a latch preventing repeated futile compaction. No series marker (C4 not corroborated); compaction replaces working history (ClineMM's sidecar preserves canonical transcript).
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — Compaction, cap and gate read at pinned lines.
- **Disposition**: REUSE_WITH_ADAPTATION
- **Invariant / risk**: Context savings must not become evidence reduction: the cap is a presentation/transport bound on one result; replacing history is acceptable only because the raw records stay in the log.
- **Target epic**: CPB / ALS / economics
- **Next witness**: Oversized tool result: assert the cap is applied once before events/transcript/history and that the truncated marker is recorded.

## H10 — Builtin vs alternate engine; WASM tool/middleware/engine contracts, capability/ABI versioning, host ownership, action validation, lifecycle and failure behaviour

- **Sakana refs**: SK-06, SK-07, SK-08, SK-36, SK-39, SK-41, SK-42, SK-43, SK-46, SK-47, SK-51, SK-52, SK-53, SK-54, SK-55, SK-64, SK-65, SK-67, SK-74
- **ClineMM refs**: CM-09, CM-10, CM-11, CM-12
- **HAR-01 refs / limitation**: HAR-01 H10 REJECT_WEAKER_GUARANTEE for DSH's replaceable-core Cordis microkernel; DSH-26 reused.
- **Search notes**: Read engine selection and main_loop, wasm engine host imports, middleware runtime and permission filter, apply.rs gate/rewrite budget, protocol README and check-contracts, manifest header/limits, wasm_runtime preopens, middleware wasm call.
- **Observed mechanisms**: Engine is builtin or wasm; checked_wasm validates and compiles now so build returns exactly those bytes; the guest engine can call host session functions including notify_turn_started/completed/aborted; middleware hooks return typed actions filtered by manifest.permits with rejected actions audited; wrong-hook and over-budget actions rejected; module output capped; invocation bounded by manifest timeout and memory; preopen roots read-only unless the manifest marks them writable; JSON Schema v0 contracts plus WIT with a stated compatibility policy.
- **Concrete delta**: The strongest novelty in this ACT: a language-neutral versioned plugin protocol with per-manifest action permissions and audited rejection, compiled-artifact pinning for the engine, and per-module limits. ClineMM hooks are typed in-process adapters with no per-module permission manifest; nothing here changes ClineMM's authority invariants.
- **Evidence class**: REAL_SOURCE
- **Confidence**: high — Engine selection, host imports, permission filter, manifest and preopens read at pinned lines.
- **Disposition**: REUSE_WITH_ADAPTATION
- **Invariant / risk**: Replaceability must never transfer authority: here the guest may request session effects but host validation, policy and audit stay host-side; the missing terminal latch (H03/F04) is the residual hole.
- **Target epic**: HEP / EAC / Elm
- **Next witness**: A manifest lacking a permission returns that action: assert the host rejects and audits it and no effect occurs; a manifest preopen not marked writable must be read-only.

## H11 — Source-visible model/provider transport, streaming parse, retry, usage, capability and route semantics

- **Sakana refs**: SK-25, SK-32, SK-60, SK-61, SK-62
- **ClineMM refs**: none
- **HAR-01 refs / limitation**: HAR-01 H11 NOT_ESTABLISHED; no ClineMM provider seam was inspected in HAR-01 either.
- **Search notes**: Skimmed LlmClient variants, stream/retry wrapper, SSE accumulator, model-catalog limits; did not inspect HTTP request assembly or providers.json routing.
- **Observed mechanisms**: LlmClient is Null/Http/Retryable/Mock; SSE accumulator assembles text deltas, reasoning deltas, web-search items, function calls and usage (including cached input tokens); retry loop honours retry_after and an optional attempt cap and cancels on the token; usage is recorded per completed call.
- **Concrete delta**: Bounded observation only; provider-specific semantics and route selection were not compared, so no correspondence is claimed.
- **Evidence class**: STRUCTURAL
- **Confidence**: medium — Client and accumulator read but request assembly and provider catalog not traced.
- **Disposition**: NOT_ESTABLISHED
- **Invariant / risk**: None claimed.
- **Target epic**: Provider protocol / economics
- **Next witness**: A separate provider-protocol recon would be required; not proposed here.

## H12 — Existing contract/adversarial tests, protocol/schema compatibility, deterministic oracle and structured telemetry/event receipts (no test execution)

- **Sakana refs**: SK-64, SK-65, SK-71, SK-72, SK-73, SK-75
- **ClineMM refs**: CM-04, CM-20
- **HAR-01 refs / limitation**: HAR-01 H12 ALREADY_IMPLEMENTED (ClineMM verification-oracle discipline stronger).
- **Search notes**: Read protocol README and check-contracts.sh header; located in-source tests by grep but executed none.
- **Observed mechanisms**: protocol/testdata holds valid and invalid JSON examples per API and version validated by check-contracts.sh (requires jsonschema-cli and jq); in-source tests assert terminal pairing, metered failures, panic terminal and concurrent tool batches; the v0 compatibility policy tolerates unknown properties and forbids changing required fields or discriminators.
- **Concrete delta**: Transferable idea limited to negative contract fixtures (invalid examples must fail) as a language-neutral compatibility gate; ClineMM already has a stronger evidence taxonomy and formal models.
- **Evidence class**: STRUCTURAL
- **Confidence**: medium — Fixtures and script read; script not executed and tests not run.
- **Disposition**: ALREADY_IMPLEMENTED
- **Invariant / risk**: A contract check is only as good as its negative examples; unexecuted here.
- **Target epic**: VTK / Factory
- **Next witness**: None; if ever needed, a negative-fixture contract check on ClineMM's protocol would be the witness.
