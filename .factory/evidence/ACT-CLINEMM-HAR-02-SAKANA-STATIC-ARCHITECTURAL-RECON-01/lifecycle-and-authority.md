# Lifecycle and Authority — ACT-CLINEMM-HAR-02

Subjects: Sakana `84c4dc6e45ea554a964c7d989930cd5f312f6bdd` (tree `f6fa3c986957482069c2a81c5b4834ff483c670f`); ClineMM `1e858c3f9c3fd7c638049c331bfbe1866ceadc46`. Static inspection of pinned Git objects only; `RUNTIME_EXECUTION=NOT_EXECUTED`. Reference IDs resolve in `source-index.json`.

## 1. Selected default composition (Sakana)

Default engine is `EngineImpl::Builtin` (SK-08 builds builtin, wasm(manifest) or checked_wasm); the submission loop is `EngineImpl::main_loop` (SK-06).

| Boundary | Owner / authority | Source |
| --- | --- | --- |
| Submission loop | `EngineImpl::main_loop` consumes `Submission{id, Op}`; calls `session.intake` to screen before the engine sees the submission; builtin router is `builtin::handle_submission`; after loop exit it calls `close_continuation_slot()` and `wait_task()` | SK-06, SK-09 |
| Session | `Session` owns the busy slot (`set_busy`/`unset_busy`), queue, steering mailbox, history, transcript, token counters, middleware host and the four terminal settlement functions | SK-18, SK-21..SK-24, SK-13..SK-17 |
| Turn task | Each turn task emits `TurnStarted`, runs `run_turn`, and carries a `TurnEndGuard` whose Drop aborts sub-tasks, requeues unread steering, syncs the transcript and submits `Op::TurnEnd` | SK-23, SK-24, SK-10 |
| Model client | `LlmClient` enum (Null/Http/Retryable/Mock); `call_llm` snapshots messages + tool specs, applies `model.before_call`, streams | SK-25, SK-61, SK-60 |
| Tool registry | Process-wide `LazyLock` `ToolRegistry`; per-agent activation/services filter; `AgentState::dispatch_tool` re-resolves by name at dispatch | SK-44, SK-45 |
| Middleware host | Host-owned `MiddlewareHost`; wasm modules are guests invoked per hook point; `invoke_one` filters actions by `manifest.permits` | SK-36..SK-39, SK-42, SK-74 |
| Plugin guest vs host | Guests: wasm engine (`notify_turn_*`, `call_llm`, `call_tool`, `spawn`, mailbox), wasm middleware (returns typed actions), wasm tools (host file imports policy-gated). Host: registry, policy, sandbox, transcript, settlement, audit | SK-51, SK-52, SK-46, SK-47 |
| Cancellation | `CancellationToken` stored in the busy slot; `interrupt_turn` cancels and drops the accepted continuation; tool cancel token; shell `kill_on_drop` + process tree; wait_task grace abort | SK-18, SK-20, SK-59, SK-19 |
| Transcript / disk | `Transcript` JSONL under `cwd/.sakana/sessions/`; exclusive file lock; best-effort `write_all`; explicit `sync()` fsync at turn end; sqlite `SessionStore` index | SK-48, SK-27, SK-63, SK-24 |
| Frontend / event consumer | `Event{id, sender_id, msg}` over an unbounded channel; CLI/TUI and bindings consume; transcript `history_events`/`rebuild` for replay | SK-02, SK-04, SK-29, SK-30 |

A non-bypassable authority in the inspected paths is the session settlement layer: every terminal event is emitted by `Session` (`emit_turn_complete`, `finish_turn_aborted`, `finish_turn_completed`, `emit_turn_failed`) and every terminal is preceded by `emit_context_usage` (SK-13..SK-17). Also host-owned: the policy/sandbox probe (SK-56..SK-58), and the middleware gate resolution (SK-41).

Replaceable components: engine (builtin vs wasm, SK-08), wasm middleware modules (SK-36..SK-39), wasm tools (SK-44, SK-46), and tool activation per agent (SK-44).

What an alternative (wasm) engine may own: the guest drives `call_llm`, `call_tool`, `spawn`, `spawn_builtin_compaction`, `drain_mailbox`, `try_close_mailbox`, `queue_input`, `start_steering`, `finish_active_task`, `cancel_active_session` and the guest decides when to invoke `notify_turn_started/completed/aborted` (SK-51, SK-67). Host functions remain the emitter and the policy enforcer, but there is no per-turn terminal latch: the guest can call `notify_turn_completed` and then return an error so the host also emits `emit_turn_failed` (SK-06 error arm). Not inspected: closed-source desktop/router internals — not speculated.

## 2. Hook authority table (H06/H10)

Host validation for all points: `invoke_lock` serialises invocation; per-module `manifest.permitted` action filter with rejected actions audited (SK-42); wrong-hook actions rejected; rewrite/result budgets enforced (SK-40, SK-41); unparseable module output yields no actions (SK-42); invocation bounded by manifest `timeout_ms`/`memory_mb` and preopens (SK-53, SK-54, SK-74).

| Hook / phase | Inputs and permitted mutations | Host validation | Effect authority | Failure behaviour | Can prior authorization become stale? | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `turn.start` | turn context, input text, message count; notify-only — returned actions rejected | `notify` rejects every returned action | None (`HostState` calls take effect during invocation) | Module error => no audit, no action | n/a | SK-69, SK-36 (runtime `notify`), SK-39 |
| `turn.end` | last assistant message, count, context tokens, usage; may propose `session.continue` and `session.title.set` | continuation ceiling + arbitration + over-budget rejection; wrong-hook rejected | Host queues the accepted continuation submission (slot closed at loop exit) | Parse failure => no actions; a rejected proposal is audited | Accepted continuation is dropped on interrupt or when user input takes priority | SK-39, SK-33, SK-09 |
| `turn.cancel` | last assistant message, count, context, usage; notify-only | returned actions rejected | None | Module error => no action | n/a | SK-14, SK-36 |
| `model.before.call` | message list, tool summaries; may rewrite system/user/tools, short-circuit with an assistant message | short-circuit must be role `assistant` and under budget; first wins, later proposals audited rejected; wrong-hook rejected | Host uses the rewritten messages/tool specs for this request only; short-circuit skips the model call | Parse failure => no actions | No token/occurrence identity: a rewrite applies to the next request regardless of what was previously authorised | SK-37, SK-25 |
| `model.after.response` | assistant reply; may rewrite it | rewrite under budget; response id preserved; replaced reply stored whole in audit | Host records the rewritten reply as the assistant message | Parse failure => no actions | Reply rewrite after the model call has no link to the requested occurrence | SK-25, SK-38 |
| `tool.before.execute` | tool name, arguments, declared capability set, provider call id; may rewrite arguments, short-circuit result, or decide allow/ask/deny | deny/ask wins over short-circuit; short-circuit superseding audited; rewrite budget | Either blocked output (no dispatch) or the mutated call is dispatched host-side | Deny/ask blocks the effect; module error => no actions | A rewrite mutates the call before dispatch; the gate decision is resolved after all handlers in one pass, so a decision cannot outlive a later rewrite within the pass; host policy is re-applied inside the effect (SK-46, SK-47, SK-56) | SK-36, SK-40, SK-41, SK-26 |
| `tool.after.execute` | tool call, output, media, success, capabilities; result-changing handlers then host edit/cap then observers | result-change permission partitioned by `may_change_tool_result`; rewrite budget; audit stores replaced output | Host records the rewritten result as the tool result and emits `ToolCallEnd` | Parse failure => no actions | The result recorded is the post-rewrite one; a rewrite is not re-authorised against the original effect | SK-38, SK-26 |

Guest-controlled requests vs host effects: the guest returns *proposals*; the host decides (continuation slot, gate, message recording, tool dispatch, transcript). The guest engine additionally gets host *effect* calls (`call_llm`, `call_tool`, `spawn`) — those are host-implemented but guest-initiated; `spawn_impl` refuses while busy (SK-52), and the guest engine can notify terminals directly through host settlement functions.

## 3. Issue #17 discriminator (H03/F04)

Public report (navigation clue only, not fetched): SakanaAI/SakanaCode issue #17, reported at `bd51ed1`, "Failed LLM call or compaction emits a second TokenUsage and TurnAborted after Error".

Pinned checkout facts:
- `bd51ed1` is an ancestor of HEAD (`gh merge-base --is-ancestor` true; dated 2026-12-15).
- Commit `73ca914` ("core: avoid duplicate terminals after turn errors (#24)", 2026-12-17) is also an ancestor of HEAD and changed `core/src/engine/builtin.rs`: the post-loop `if is_err || cancel.is_cancelled()` became `if is_err { return; }`, with a regression test asserting exactly one Error, one TokenUsage and no TurnAborted/TurnComplete.
- In HEAD the failing LLM call (`call_llm` map_err -> `emit_turn_failed`, SK-25) and failed compaction (SK-68 -> `emit_turn_failed`, `is_err = true`) both return before the abort/complete settlement.

Conclusion: **SOURCE_PATH_EXCLUDES_REPORTED_DUPLICATION** at the pinned HEAD for the reported builtin LLM-call and compaction-failure route. Residual risk, not the reported path: no session-level terminal latch exists, so a panic after a terminal (SK-24) or a wasm guest that calls `notify_turn_completed` and then returns an error (SK-06, SK-67) can still publish a second terminal. Not executed; source-visible only.
