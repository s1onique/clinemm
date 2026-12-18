# Falsification Register — ACT-CLINEMM-HAR-02 (Sakana Code, static)

F01–F10 reused from ACT-CLINEMM-HAR-01 so results can be compared. Every row: **RUNTIME_STATUS=NOT_EXECUTED**. Outcomes are bounded by the pinned source at Sakana `84c4dc6e45ea554a964c7d989930cd5f312f6bdd` and ClineMM `1e858c3f9c3fd7c638049c331bfbe1866ceadc46`. DSH correspondence is quoted from the HAR-01 dossier by reference only.

## F01 — Submit arrives while a turn is closing; ownership changes before publication

- **Controlling invariant**: the foreground slot is held until the terminal is published and released only by the single submission loop.
- **First decisive boundary**: `Session::set_busy` installs a `CancellationToken` (SK-18); `unset_busy` is called by `builtin::handle_submission` on `Op::TurnEnd` (SK-09), which the loop receives after `TurnEndGuard` Drop has published the terminal and synced (SK-24).
- **Sakana refs**: SK-09, SK-18, SK-19, SK-21, SK-23, SK-24. **ClineMM refs**: CM-02, CM-03, CM-04, CM-20. **DSH correspondence**: HAR-01 F01 INFERRED wake-latch microtask window.
- **Missing link**: the event envelope has no epoch/attempt identity (SK-02), so a late event is not distinguishable after the fact; the safety here is single-loop serialisation, not fencing.
- **Minimal future executable witness**: submit a user input in the window between terminal publication and loop-side `unset_busy`; assert it is queued/steered and that exactly one turn owns the slot.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH.

## F02 — Provider abort/error after partial stream or compaction failure

- **Controlling invariant**: failed attempts leave evidence without fabricating a model-visible message; usage precedes the terminal; the terminal is singular.
- **First decisive boundary**: `call_llm` error mapping and `run_turn` early return (SK-25, SK-11); `emit_turn_failed` emits TokenUsage, appends `Record::turn_failed`, then Error (SK-16, SK-17); compaction failure emits the same terminal and ends the turn (SK-68).
- **Sakana refs**: SK-10, SK-11, SK-16, SK-17, SK-25, SK-68, SK-70, SK-71, SK-73. **ClineMM refs**: CM-16, CM-17. **DSH correspondence**: HAR-01 F02 SUPPORTED_BY_SOURCE_PATH; candidate C2.
- **Missing link**: partial deltas are emitted only as transient events (SK-70) and the failing attempt's own token usage is not shown to be folded into the emitted counters (record_usage runs only on a successful reply, SK-25); so "metered failed attempt" is only partly established despite the test comment at SK-73.
- **Minimal future executable witness**: fail a provider call after streaming text; assert no assistant message, one TokenUsage before one Error, one durable turn_failed record, and observe whether the failed attempt's tokens appear.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH.

## F03 — Retry/refresh after context compaction; input and tool definitions bound to the intended request occurrence

- **Controlling invariant**: a retry reuses the exact prepared request; a request after a surface change is a new series.
- **First decisive boundary**: `call_llm` snapshots messages and tool specs (SK-25); `Retryable` runs `run_with_retry` which re-invokes the same body closure (SK-60, SK-61); compaction replaces history before the next `call_llm` (SK-10, SK-68, SK-28).
- **Sakana refs**: SK-10, SK-25, SK-28, SK-60, SK-61, SK-68. **ClineMM refs**: CM-04, CM-06. **DSH correspondence**: HAR-01 F03 SOURCE_COUNTEREXAMPLE_CANDIDATE (DSH context append); candidate C4.
- **Missing link**: no request-series or occurrence identity exists in Sakana source (H04), so the series distinction cannot be established; only the per-call snapshot binding is source-supported.
- **Minimal future executable witness**: force one retry and one post-compaction request; assert the retry reuses the same snapshot and that no series marker exists to distinguish the fresh request.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (snapshot binding only; series identity NOT_ESTABLISHED).

## F04 — Late event from an obsolete turn/engine/attempt; duplicate terminal publication (issue #17 discriminator)

- **Controlling invariant**: exactly one terminal per turn, and only the owner of the turn may publish it.
- **First decisive boundary**: protocol invariant is documentation only (SK-01); settlement functions (SK-13..SK-16); builtin early return on `is_err` (SK-11, commit `73ca914`); `TurnEndGuard` Drop emits a failure terminal on panic (SK-24); wasm engine error arms emit `emit_turn_failed` (SK-06) after the guest may have called `notify_turn_completed` (SK-67).
- **Sakana refs**: SK-01, SK-06, SK-11, SK-13, SK-14, SK-15, SK-16, SK-24, SK-67, SK-71, SK-72. **ClineMM refs**: CM-02, CM-03, CM-04, CM-20. **DSH correspondence**: HAR-01 F04 SUPPORTED_BY_SOURCE_PATH; issue #17 has no DSH equivalent.
- **Missing link**: no per-turn "terminal already emitted" latch in `Session`; `Event.id` is a caller-chosen submission id with no epoch.
- **Issue #17 conclusion**: **SOURCE_PATH_EXCLUDES_REPORTED_DUPLICATION** — `bd51ed1` is an ancestor of HEAD, `73ca914` (#24) is an ancestor of HEAD and its early return plus the asserting test (SK-71) exclude the reported second TokenUsage + TurnAborted after Error on the builtin LLM-call and compaction-failure routes.
- **Minimal future executable witness**: (a) panic a turn task after its terminal and count terminals; (b) drive a wasm engine that calls `notify_turn_completed` then returns an error and count terminals.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SOURCE_COUNTEREXAMPLE_CANDIDATE (residual paths, not the reported route).

## F05 — Tool result arrives after terminal decision or after admission of a successor turn

- **Controlling invariant**: every admitted tool call's result is recorded before the turn settles and before any successor turn is admitted.
- **First decisive boundary**: `run_turn` awaits `join_all` over the batch (SK-10, SK-12) before the next loop iteration and before any settlement; `call_tool` records the result (SK-26); a batch created after cancel records an aborted result for each call (SK-10); a successor turn can start only from `Op::TurnEnd` (SK-09, SK-24).
- **Sakana refs**: SK-09, SK-10, SK-12, SK-24, SK-26, SK-30. **ClineMM refs**: CM-05, CM-11, CM-20. **DSH correspondence**: HAR-01 F05 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: a tool that panics unwinds the batch; the turn then fails via the guard with no per-call result, and an interrupted effect is later reported as an unknown outcome on restore (SK-30).
- **Minimal future executable witness**: two concurrent calls in one reply, one slow; cancel mid-batch and assert every call has a recorded result before the terminal.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH.

## F06 — Cancellation while a child process, async task or plugin remains active

- **Controlling invariant**: cancellation must be separated from containment proof; a parent cancel is not proof that an effect stopped.
- **First decisive boundary**: shell tool `kill_on_drop`, process-tree kill and `cancel.cancelled()` select (SK-59); confined sandbox `command` with `setsid` (SK-58) proven by a no-op run (SK-57); `wait_task` grace then abort (SK-19); `abort_sub_tasks` in the guard (SK-24); middleware/wasm invocation bounded by `timeout_ms`/`memory_mb` (SK-74) and engine epoch deadline (SK-51, SK-52).
- **Sakana refs**: SK-19, SK-24, SK-51, SK-52, SK-57, SK-58, SK-59, SK-74. **ClineMM refs**: CM-07, CM-12, CM-19. **DSH correspondence**: HAR-01 F06 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: `reduce_tool_before`/`reduce_tool_after`/`invoke_one` take no cancellation token — a plugin invocation is bounded only by its manifest deadline, so a turn cancel does not stop an in-flight plugin effect.
- **Minimal future executable witness**: cancel a turn while a wasm middleware/tool invocation sleeps; assert containment is via deadline only and record that the effect may outlive the cancel.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SOURCE_COUNTEREXAMPLE_CANDIDATE (plugin invocation is not cancel-aware).

## F07 — Checkpoint/write failure or process interruption between intent, effect, append, acknowledgement, publication and resume

- **Controlling invariant**: no effect before its authorising state is durable; a logical append is not an acknowledgement.
- **First decisive boundary**: `Session::record` appends then pushes history, ignoring the append result (SK-27); `Transcript::append` is best-effort `write_all` with `sync()` as a separate fsync (SK-48); `TurnEndGuard` Drop calls sync (SK-24); `apply_compaction` is the one path that checks the append (SK-28, SK-49).
- **Sakana refs**: SK-24, SK-27, SK-28, SK-48, SK-49, SK-63. **ClineMM refs**: CM-06, CM-07, CM-13, CM-19. **DSH correspondence**: HAR-01 F07 SOURCE_COUNTEREXAMPLE_CANDIDATE (DSH append vs durability); candidate C1.
- **Missing link**: there is no flush before provider dispatch or tool effect (contrary to C1); durability arrives only at turn end.
- **Minimal future executable witness**: make the transcript append fail, run a tool effect, then resume; observe that the in-memory history contains a record the disk does not, and that no pre-effect checkpoint exists.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SOURCE_COUNTEREXAMPLE_CANDIDATE.

## F08 — Middleware rewrites or short-circuits tool arguments after prior authorization

- **Controlling invariant**: the authorisation must bind the actual effect identity and the policy applied at effect time.
- **First decisive boundary**: `reduce_tool_before` (SK-36) -> `apply_tool_before_actions` mutates the call and accumulates decisions (SK-40) -> `resolve_gate` after all handlers (SK-41) -> `dispatch_tool`/`call_tool` with host policy inside the effect (SK-45, SK-26, SK-46, SK-47, SK-56).
- **Sakana refs**: SK-26, SK-36, SK-40, SK-41, SK-45, SK-46, SK-47, SK-56. **ClineMM refs**: CM-05, CM-11. **DSH correspondence**: HAR-01 F08 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: a `tool.decision allow` is audited as applied but carries no argument identity; the binding is that policy is re-applied inside the effect, not that the decision is bound to the rewritten arguments. The declared capability set passed to middleware is static per tool, not per argument.
- **Minimal future executable witness**: a handler rewrites arguments and another records allow; assert the executed effect is policy-checked against the rewritten arguments and that the allow carries no identity.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH.

## F09 — Incomplete tool call/result, event reconnect/replay or partial provider response

- **Controlling invariant**: unknown outcomes are classified conservatively, never repaired by retry.
- **First decisive boundary**: `repair_missing_tool_results` on restore reports an unknown outcome rather than retrying (SK-30); `restore` replays the transcript with last compaction winning (SK-29); SSE accumulator assembles partial streams (SK-62).
- **Sakana refs**: SK-29, SK-30, SK-62. **ClineMM refs**: CM-16, CM-17. **DSH correspondence**: HAR-01 F09 NOT_ESTABLISHED.
- **Missing link**: stream reconnect/replay for live events was not found (events are live-only; transcript replay is a separate path); partial provider response terminal classification was not fully traced.
- **Minimal future executable witness**: interrupt a tool between effect and result recording, restore, and assert the repaired result says unknown rather than retrying.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (missing-result classification only).

## F10 — Alternate engine/plugin fails, times out, is removed or returns a malformed/unauthorized action

- **Controlling invariant**: host authority and cleanup must not silently disappear when a replaceable component misbehaves.
- **First decisive boundary**: engine error arms emit a failure terminal and break, then `close_continuation_slot` and `wait_task` (SK-06, SK-07, SK-08); guest spawn refuses while busy (SK-52); middleware `invoke_one` filters unpermitted actions and audits rejection, parse failure yields no actions (SK-42); output size bound (SK-43); limits and preopens (SK-53, SK-54, SK-55); `checked_wasm` pins the compiled artifact (SK-08).
- **Sakana refs**: SK-06, SK-07, SK-08, SK-42, SK-43, SK-51, SK-52, SK-53, SK-54, SK-55, SK-74. **ClineMM refs**: CM-09, CM-10, CM-11, CM-12. **DSH correspondence**: HAR-01 F10 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: removal of an already-loaded module is not handled (root registry and middleware registry are loaded once); the terminal latch gap (F04) is the residual.
- **Minimal future executable witness**: load a middleware that returns an action outside its manifest and a corrupt module; assert rejection is audited, no effect occurs and host cleanup completes.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH.
