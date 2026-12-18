# Lifecycle and Authority Maps — ACT-CLINEMM-HAR-01

Static source-backed reconstruction at pinned commits. No runtime was executed (RUNTIME_EXECUTION=NOT_EXECUTED).

- DSH: `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` (tree `50ec9a28326696d59225d524c65c8470f795f14d`)
- ClineMM: `a4149a3e7a27fe4a812b52a6b414bb4f17c15b` (tree `b8cde1828ed9e86bc7c344a064a3b01ee9b83e62`)

Reference IDs (e.g. `DSH-08`, `CM-11`) resolve in `source-index.json`.

## 1. DSH: authoritative execution lifecycle vs live projection vs storage/flush boundaries

```
input admission (DSH-06, DSH-14, DSH-15)
  followup -> next-turn ; steer/inject -> next-step ; all appended as durable `agent/inbox/spliced`
      |
      v
driver (single owner, Phase idle|maintenance|running : DSH-05)
  wakeDriver -> turn()  [DSH-08]
      turn/start appended
      preStep  [DSH-07]
        inbox.claim(target, turn)  (next-step batch + one next-turn)  [DSH-14]
        snapshot model selection; ToolStep.capture  [DSH-20]
        systemPrompt.assemble
        agent/pre-step waterfall  --- checkpoint policy flushes session here [DSH-17]
         -> enter {messages, startsRequestSeries?} | reject
      step()  [DSH-09]
        prepareRequest: frozen seed config; agent/request; reject selection drift; llm.prepareCall [DSH-10]
        systemUpdates(!firstAttempt) -> system/message
        user/message admission ONLY on firstAttempt
        buildRequest: canonical header; request/header(reason, startsSeries); request/context;
                      deepFreeze header + boundary messages; deriveMessages() from log [DSH-11]
        [DURABILITY BOUNDARY] llm/stream checkpoint flushes BEFORE first chunk -> adapter dispatch [DSH-17]
        live frames: agent/assistant-stream start/chunk  (transient, not replayable) [DSH-16]
        settlement (durable append BEFORE committed end frame) [DSH-16]:
            success     -> assistant/message (embeds compact stream; surfaceOp append)
            aborted+txt -> assistant/message {interrupted:true}
            error/abort/retry -> assistant/attempt (log-only, NO surface placement)
        finish error|aborted -> agent/request-error waterfall
            llm-retry: durable llm/retry BEFORE delay -> llm/retry-started -> {kind:'retry'} -> loop [DSH-23]
        toolCalls -> tools.execute(...)  [DSH-22]
            [DURABILITY BOUNDARY] tools/execute checkpoint flushes BEFORE top-level tool body [DSH-17]
            tools/pre-execute -> tools/execute -> tools/post-execute ; ToolStep declares [DSH-20,DSH-21]
            additionalContexts -> inbox next-step (spliced after durable append)
            step failure -> ToolCallRecovery appends missing tool/result events [DSH-08]
        step/end (finally)
      closing barrier [DSH-08]
        if !owed && nextStep empty -> serial agent/turn-stopping -> re-check nextStep empty -> break
        if pending next-step -> next step
        on throw -> error/aborted ; inbox.returnClaims() runs BEFORE turn/end
      turn/end appended exactly once (finally)
      return inbox.hasPending  (another turn opens if pending)
```

Authoritative owner: the single `ReactLoopAgent` driver; the session log is the durable authority. Live projection: `agent/assistant-stream` frames and `agent/*` events. Storage/flush boundary: append is a **synchronous logical commit** (DSH-25) while persistence plugins buffer asynchronously, so an appended event need not have crossed a durability checkpoint; durability is enforced at the model-dispatch and tool-effect boundaries by `session-checkpoint-policy` (DSH-17), plus an exclusive per-session kernel write lease (DSH-24). Missing link: the Web session-follow adapter (live remote consumer) was not inspected; the Cordis fiber/lifetime internals were not inspected (documentation-only, DSH-27).

### Notes where actual ordering differs from a naive expectation
- `assistant/message` (durable) is appended BEFORE tool execution; the tool call list is derived from the committed message (DSH-09).
- The committed end frame is published only AFTER the durable append succeeds; an append failure publishes an `abandoned` end frame (DSH-16).
- `inbox.returnClaims()` is invoked before `turn/end` on the failure path so the claim is restored before the turn settles (DSH-08, DSH-14).
- Retry reuses the step's assembly and `ToolStep`; only a fresh step re-assembles (DSH-09, DSH-11).

## 2. ClineMM: corresponding boundaries (similarities, meaningful differences, unknowns)

```
operator prompt / terminal wake
  -> canonical pending-prompt queue (PendingPromptsController.enqueue via sdkHost.send) [CM-13]
     SessionPendingPrompt { id, delivery queue|steer, runtimeControlKind?, jobId? } [CM-06]
     authoritative count via ClineCore.pendingPrompts("count")  (discriminated union) [CM-04, CM-20]
     superseded job wake -> discardQueuedWake deletes before consumption [CM-13]
        |
        v
host session boundary SdkSessionHost: start/send/abort/stop/restore/readMessages/readLiveMessages [CM-04]
  readLiveMessages prefers live conversation so an in-flight turn is not lost to lagging persistence [CM-04]
        |
        v
runtime event stream: AgentRuntimeEvent { turn-started, tool-started/updated/finished,
  turn-finished{iteration,toolCallCount}, run-finished, run-failed{errorClass} } [CM-18]
CoreSessionEvent wire: chunk / ended / tool hook events [CM-05]
  -> message-translator projection: ClineMessage rows partial=true/false; api_req_failed; stranded-partial [CM-19]
     (presentation projection, NOT a durable attempt settlement kind — not located in inspected surfaces)
        |
        v
turn-phase authority: eight-phase vocabulary + source-derived claim registry T-01..T-14 [CM-01]
  claims bind (ledger row -> production symbol -> executable witness -> evidence level)
        |
        v
completion authority: Elm kernel mandatory, closed union authorize|hold|failure,
  NO TS fallback; failure suppresses commit effect [CM-02]
  coordinator.checkElmCompletionAuthority: flush authority queue; throw/failure -> suppress [CM-11]
        |
        v
deferred completion barrier: Elm kernel facts (marker identity, markerEpoch vs currentEpoch,
  held job set/count, live marker) -> permit_enqueue | suppress_duplicate | preserve_barrier |
  reject_stale_identity(epoch_mismatch|...) [CM-03]
  coordinator owns single deferredContinuation / deferredCompletionBarrier markers [CM-09]
  straggler guard: late turn-complete while phase resumable|error|completed -> not released [CM-10]
        |
        v
terminal commit: setTurnPhase("completed","session-event-turn-complete-completed") [CM-12]
        |
        v
persistence: StateManager file-backed, cache-first, debounced async writes [CM-14]
  durable job lifecycle store deliberately UNBOUND in production (durable recovery deferred) [CM-13]
  containment verdicts gone|substrate_alive|substrate_eperm|substrate_unknown|pgid_unset;
  'unknown' never promoted to success [CM-15]
approval: occurrence-bound identity apv1.<sessionId>.<epoch>.<messageTs>.<toolCallId> [CM-07]
context: compaction working-context sidecar, canonical transcript intact [CM-16]
  before-model checkpoint: one synthetic request-local message per (session, milestone, iteration) [CM-08]
```

### Similarities
- Both separate live streaming from committed state (DSH durable `assistant/message` vs transient frames; ClineMM runtime event stream vs committed phase/transcript).
- Both have a queue of pending input with delivery modes (DSH next-turn/next-step; ClineMM `delivery: queue|steer`).
- Both maintain epoch/generation or monotonic identity to fence stale publications (DSH `startsSeries`/session seq; ClineMM approval `epoch` + deferred-barrier epoch rejection + message minter).
- Both guard terminal completion against late events (DSH single-driver finally; ClineMM straggler guard + Elm completion authority).

### Meaningful differences
- Authority locus: DSH authority is a single replaceable loop over a replaceable session log (plugin-replaceable core, DSH-27); ClineMM authority is concentrated in mandatory Elm kernels with fail-closed failure (CM-02, CM-03) and an explicit claim-to-witness registry (CM-01).
- Durability model: DSH enforces boundary-scoped fail-closed flush before model dispatch and top-level tool bodies (DSH-17) over a synchronous logical append (DSH-25); ClineMM's inspected StateManager is cache-first debounced (CM-14) and its durable-job store is unbound (CM-13).
- Attempt settlement: DSH has an explicit log-only `assistant/attempt` settlement for failed/retried/cancelled attempts (DSH-01, DSH-09, DSH-16); ClineMM's inspected streaming projection does not show an attempt-only durable settlement kind (CM-19).
- Tool pipeline: DSH has fail-closed exclusive-by-default scheduling, dispatch-time definition identity re-check and missing-result recovery (DSH-20..DSH-22, DSH-08); ClineMM's approval identity is stricter (epoch-fenced, CM-07) but these three seams were not located in the inspected ClineMM source.

### Unknowns (not established in this ACT)
- ClineMM transcript persistence layer and whether it already enforces a pre-dispatch durability barrier.
- ClineMM `PendingPromptsController` claim/return/restart conservation internals.
- ClineMM tool execution pipeline (post-rewrite argument immutability, parallel conflict, missing-result reinjection, result publication).
- ClineMM provider request assembly identity and any request-series marker; provider-protocol semantics generally (H11).
- DSH `packages/jobs/*` ownership beyond the durable `job/registered|job/settled` vocabulary.
- DSH Cordis fiber/lifetime internals and the Web session-follow remote consumer.

Cross-cutting opportunity assessment: the source comparison suggests **bounded, seam-level changes only**, not a rewrite. The most transferable DSH ideas are narrow (boundary-scoped fail-closed durability, attempt-vs-message settlement, durable inbox claim/return, request-series marker, fail-closed tool scheduling/definition re-check). DSH's event-sourced log and Cordis plugin microkernel are NOT proposed as a ClineMM rewrite; ClineMM's Elm/Dafny authority concentration is stronger for our invariants.

