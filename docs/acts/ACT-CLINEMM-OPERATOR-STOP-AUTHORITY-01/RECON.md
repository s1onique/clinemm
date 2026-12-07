# ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01 — RECON

**Terminal disposition target:** `INCUMBENT_OPERATOR_STOP_AUTHORITY_QUALIFIED`

> **Correction notice (C1 bounded correction cycle).** An earlier draft of this
> recon ended with a narrowed defect on the durable ledger's continuation
> authority. **That defect was not reproduced and the claim is retracted**
> (§12). The speculative production delta was removed and the three production
> files are restored byte-for-byte.

**Scope:** qualify whether the INCUMBENT host cancellation path already provides
unconditional host-controlled execution termination, independently of TWL
completion authority. Then narrow the repair to the demonstrated gap only.

**Boundary note (must not be conflated):** the incident establishes that a
natural-language STOP directive issued by the operator in conversation prose was
NOT honoured. It does **not** establish that the physical Cancel path failed.
This recon separates the two.

---

## 1. UI cancellation dispatch

| Concern | Site |
| --- | --- |
| Webview Cancel affordance dispatch | `apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts:718` — `await TaskServiceClient.cancelTask(EmptyRequest.create({}))` |
| In-flight background command cancellation (precedes the task cancel) | `apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts:713` — `TaskServiceClient.cancelBackgroundCommand(StringRequest.create({ value: "" }))` (empty value = session-wide fallback) |
| gRPC handler | `apps/vscode/src/core/controller/task/cancelTask.ts:10` — `cancelTask(controller, _request)` → `await controller.cancelTask()` |
| Background-command cancel handler | `apps/vscode/src/sdk/SdkController.ts:5575` — `cancelBackgroundCommand(jobId?)` → `host.cancelBackgroundCommand(jobId)` |

The Cancel affordance is a **host RPC**, not conversation prose. There is no
code path in which model-generated text dispatches `cancelTask`.

---

## 2. Host cancellation authority

`apps/vscode/src/sdk/SdkController.ts:5521` — `SdkController.cancelTask()`:

1. `turnStateTracker.setWithWriter("resumable", undefined, writerIdentity("controller-cancel-task"))`
   — the authoritative turn phase becomes `resumable` **before** the abort.
2. `sessionAutoApproval.clearActiveOverride()` — the session-scoped
   auto-approval override is destroyed (only the ACTIVE override; a
   deliberately pre-armed follow-up intent survives).
3. `taskTelemetry.endTask()` — the elapsed clock is frozen at cancellation.
4. `emitTaskCancelled(...)` — the host-initiated cancellation is projected into
   the task-state shadow.
5. `await this.taskControl.cancelTask()` — delegates to the coordinator below.

`apps/vscode/src/sdk/sdk-task-control-coordinator.ts:150` —
`SdkTaskControlCoordinator.cancelTask()`:

1. `recordCancelLivenessRequest(...)` — the **first** observable sub-boundary.
2. `interactions.clearPending("Task cancelled")` — pending tool-approval /
   ask-question / mistake-limit promises are settled. This resolves the
   interaction coordinator, NOT the session lifecycle.
3. **No-active-session recovery branch** (`:199-224`) — instead of the old
   no-op, it raises the cancel fence, publishes `resumable` (never clobbering an
   already-committed terminal phase — LCV-09), and publishes state. It
   deliberately does **not** force `completed` (that would be completion
   authority) and does **not** dispatch an extra user prompt (LCV-12).
4. `recordCancelLivenessAccepted(...)`.
5. **FENCE FIRST** (`:239`): `raiseCancelFence?.()` — the epoch is bumped
   **synchronously, before** `await sdkHost.abort(sessionId)`. Order matters:
   aborting first would leave a window in which a straggler carries the NEW
   epoch.
6. `recordCancelLivenessAbortInvoked(...)` → `await sdkHost.abort(sessionId)`
   (try/catch, abort errors swallowed) → `recordCancelLivenessAbortCompleted(...)`.
7. `sessions.setRunning(false)`.
8. A `resume_task` ask row is appended with the **cancelled** terminal
   telemetry report attached (TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W1/F)).
   The footer is INCOMPLETE by construction — the ledger is almost always
   non-terminal for a cancelled run, and nothing is mutated to look terminal.
9. `await postStateToWebview()` → `recordCancelLivenessPublished(...)`.

**MCP control seam** (host-driven cancellation from an external supervisor):
`apps/vscode/src/sdk/SdkController.ts:5482` — `cancelSupervisionRun()` re-checks
(a) active-session ownership, (b) the current epoch, (c) the run identity, and
(d) the phase is not already terminal (`completed`/`error`/`resumable` →
`already_terminal`, the committed outcome stands). Ownership is **re-checked at
the dispatch boundary** so a late cancellation never stops a replacement task.
It then routes through the **same** `this.cancelTask()` — no independent abort
path, no PID kill.


---

## 3. Abort origin and task/epoch ownership

* `sdk/packages/agents/src/agent-runtime.ts:2091` — `abort(reason?, origin?)`.
  The origin is **declared by the caller**, never inferred from the terminal
  status. `AgentRuntimeAbortOrigin` (`:1035`) = `"explicit_abort_request" |
  "runtime_controlled_stop" | "loop_detector_escalation" | "session_disposal" |
  "provider_exception" | "unknown"`. An absent observation is never
  back-filled with a guess.
* `sdk/packages/agents/src/agent-runtime.ts:4740` — `this.abortController = new
  AbortController()` is created **per run**, so a new execution is not affected by
  a stale signal from a previous one (invariant 11).
* `sdk/packages/core/src/runtime/host/local-runtime-host.ts:2407` — `abort(sessionId, reason?)`:
  sets `session.aborting = true`; **conditionally** discards the pending-prompt
  queue **iff** `session.drainingPendingPrompts`; calls `session.agent.abort(reason)`.
* `sdk/packages/core/src/runtime/host/local-runtime-host.ts:3378` / `:3446` —
  `session.aborting = false` is reset at the turn boundary, so an abort that
  arrived between turns targets a run that already ended; only aborts issued
  from here on belong to the new turn.
* Epoch ownership: the conversation epoch is bumped by the cancel fence
  (`raiseCancelFence`). Straggler SDK events emitted after the abort request
  carry the OLD epoch and are dropped by the webview; the session-event
  coordinator suppresses their remaining DISPLAY output (usage is still
  accounted).

---

## 4. Inference request dispatch and cancellation

* `sdk/packages/agents/src/agent-runtime.ts:3973` and `:6672` — the model
  request is dispatched with `signal: this.abortController?.signal`; the
  provider transport merges it with its own timeout signal
  (`sdk/packages/llms/src/providers/http.ts:47`).
* `sdk/packages/agents/src/agent-runtime.ts:6733` — `beforeModel` hooks run
  **before** dispatch; `applyStopControl` (`:10890`) turns a `stop` control into
  a `ControlledStopError` **before** the provider is called.
* `sdk/packages/agents/src/agent-runtime.ts:5796-5803` — **CANCELLATION
  PRECEDENCE** in the bounded-recovery path: a cancelled run never dispatches
  another recovery attempt (`this.abortController?.signal.aborted` →
  `settleOutstandingMaxTokensRecoveryAttempt("cancelled")`).
* `sdk/packages/agents/src/agent-runtime.ts:6287` — `abortableDelay` rejects
  early on abort, so a retry backoff never blocks cancellation.
* `sdk/packages/agents/src/agent-runtime.ts:4907` / `:5255` — an aborted attempt
  settles as `cancelled`; the run status is `aborted`, never `completed`.

---

## 5. TWL completion withholding

* `apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts` — the
  completion gate HOLDS completion by delivering a runtime reminder and
  **continuing** the loop (`agent-runtime.ts:5012-5019` zero-tool success path,
  `:5123-5127` terminal completion-tool path). A hold is not a termination.
* The dead-end termination (`decideCompletionHoldDeadEndTermination`) is
  DEFAULT OFF (`CLINEMM_TWL_COMPLETION_HOLD_DEAD_END`), is bound to an **actual
  completion rejection** (the `afterModel` seam — CORRECTION-01 (W1)), and
  requires the policy enabled + the ledger really holds completion + a KNOWN
  dead-end observation + the ledger still owes work + **every** outstanding
  obligation BLOCKED.
* `apps/vscode/src/sdk/task-work-ledger/control-plane-bound.ts` /
  `before-model-composition.ts` — the control-plane bound refuses a request
  **before dispatch** through the EXISTING `AgentBeforeModelResult.stop`
  authority. It explicitly does not complete, verify, attest, withdraw, claim
  a user handoff, resume a run or dispatch a successor.

---


---

## 6. Continuation scheduling

* `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — the ledger's
  round-charge, scheduling-notice consumption and active-objective instruction
  are the model's per-round contributions.
* `apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts` — the renewal policy
  decides whether the **same item** may be re-allocated after its quantum
  expired. The budget is DERIVED from the durable allocation history
  (`item.renewalCount`) plus receipt credits; `renewalBudget` is bounded
  (ordinary / grace / bounded recovery renewal). Unknown coverage is NOT
  evidence of stagnation.
* `apps/vscode/src/sdk/task-work-ledger/coordinator.ts:871` — a
  `stagnation_exhausted` decision yields `"refused"`.
* `apps/vscode/src/sdk/canonical-event-subscription.ts:146` — repeated
  stagnation must not authorize unbounded continuation.


---

## 7. Stagnation recovery injection

* `sdk/packages/agents/src/agent-runtime.ts:3262` — the runtime-owned
  execution-stagnation recovery injects a recovery instruction
  (`kind: "execution_stagnation_recovery"`,
  `runtimeAuthority: "execution_stagnation_recovery"`).
* `sdk/packages/agents/src/agent-runtime.ts:3415` — when the allowance is
  exhausted the runtime escalates
  (`execution_stagnation_recovery_allowance_exhausted`).
* `sdk/packages/agents/src/agent-runtime.ts:4791` — the stagnation accounting is
  **RUN-SCOPED**: a fresh run starts with a clean streak.

---

## 8. Pending prompt and deferred notification processing

* `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts:521` —
  `discardQueue(session)`; it is **only** invoked from `abort` when
  `drainingPendingPrompts === true`.
* `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts:287` —
  `enqueue(...)`; the queue drains into the next turn, so a queued prompt is a
  **deferred** continuation.
* `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts` — the deferred
  completion barrier (BCB) carries an explicit `"epoch_mismatch"` reason
  (`:469`, `:565`), so a deferred completion whose epoch no longer matches is
  refused rather than applied.
* `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — the turn-complete
  straggler guard: a turn-complete arriving for a session that is no longer
  running does **not** overwrite the committed `resumable` phase.

---

## 9. Existing cancellation liveness tests and diagnostics

* `apps/vscode/src/sdk/cancel-liveness-diagnostic.ts` — the diagnostic with
  five observable sub-boundaries: `cancel_request`, `cancel_accepted`,
  `abort_invoked`, `abort_completed`, `cancel_published`. The H-A signature
  `(req=1, acc=0, inv=0, cmp=0, pub=0)` is "no active session"; the no-session
  recovery path now yields `(req=1, acc=0, inv=0, cmp=0, pub=1)`.
* `apps/vscode/src/sdk/__tests__/cancel-liveness-diagnostic.red.test.ts`
* `apps/vscode/src/sdk/__tests__/post-terminal-working-cancel-repro01.ptwcr01.test.ts`
* `apps/vscode/src/sdk/__tests__/post-terminal-working-cancel-b2po01-s4-cancel-fence.test.ts`
* `apps/vscode/src/sdk/__tests__/post-terminal-working-cancel-b2-prompt-origin01.b2po01.test.ts`
* `apps/vscode/src/sdk/__tests__/post-terminal-working-cancel-correction01.ptwcr01c01.test.ts`
* `apps/vscode/src/sdk/__tests__/task-control-liveness.tcl-reach01.test.ts`,
  `task-control-liveness.tcl-reach02.test.ts`,
  `task-control-liveness.tcl-parent.test.ts`,
  `task-control-liveness.tcl-parent.adversarial.test.ts`
* `apps/vscode/src/sdk/__tests__/background-cancellation-provenance01.bcp.test.ts`
* `sdk/packages/agents/src/agent-runtime.bounded-objective-recovery02.test.ts:1175`
  — "CONTROL 9: CANCELLATION prevents any further recovery dispatch".
* `apps/vscode/src/sdk/control-seam/control-seam.supervision-v2.test.ts`,
  `control-seam.supervision-route-pin.test.ts`.

## 10. FINDING

**The incumbent physical cancellation is ALREADY host-owned, unconditional and
epoch-fenced.** The evidence:

* The Cancel affordance is a **host RPC** (`TaskServiceClient.cancelTask`).
  No model-generated prose can reach it.
* The cancel **fence** (epoch bump) is raised **synchronously before** the
  abort, so every straggler — late provider response, deferred notification,
  queued-prompt drain, turn-complete — is dropped by epoch or by the
  `session.aborting` / `aborting` guard.
* The runtime's own bounded-recovery path has explicit **CANCELLATION
  PRECEDENCE** (`agent-runtime.ts:5796-5803`): a cancelled run never dispatches
  another recovery attempt. The stagnation-recovery injection is inside the run
  loop and therefore inside the abort scope.
* The TWL completion **withholding** is a hold, not a termination: it cannot
  *complete* anything, and the dead-end termination is default-off and bound to
  an actual completion rejection.
* Cancellation preserves the outstanding obligations and the evidence: it
  publishes a `resumable` ask with an explicitly INCOMPLETE terminal telemetry
  footer and never fabricates a successful completion.

**Therefore the demonstrated gap is NOT the physical Cancel path.** The gap is
the one the incident actually names: the operator's **natural-language STOP
directive** was not honoured, and the subsequent ledger operations and the
stagnation-recovery injection continued because nothing in the host treated the
directive as termination.

That gap must NOT be closed by keyword-matching conversation content (an
explicitly forbidden approach: "No keyword-based authority escalation from
arbitrary conversation content"). The correct closure is the one the ACT
already demands: an **unconditional host-controlled execution termination that
is independent of TWL completion authority** — i.e. the operator's STOP must
arrive through a host authority surface that terminates execution regardless
of what the ledger still owes.

The RED phase therefore has two separable parts:

* **Part A (production continuation seam):** prove whether, after a host-level
  operator cancellation, any subsequent autonomous inference, tool dispatch,
  recovery injection or allocation renewal remains possible. If the incumbent
  path already forbids all four, the finding is "physical cancellation is
  correct" and the repair is narrowed.
* **Part B (natural-language STOP):** prove that model-generated prose is NOT
  host cancellation authority — and that the run continues — without
  introducing keyword-based escalation.

---

## 12. C1 correction — the narrowed defect was NOT reproduced and is retracted

The C1 bounded correction re-opened the question the RED phase was supposed
to settle: **does an unauthorized post-cancel successor actually reproduce
through an existing production continuation seam?**

**It does not.** Part A measures the answer directly, and measures it with the
ledger **not** suspended (`suspended=false`): after the host-level
cancellation, `invocationsAfterCancel=0`, `toolDispatchesAfterCancel=0` and
`recoveryNoticesAfterCancel=0`. The structural reason is that the ledger's
continuation dispatcher (`ensureInitialSchedulingOwner`,
`apps/vscode/src/sdk/task-work-ledger/session-host.ts:2628`) is only reachable
from the runtime's per-turn scheduling hook, and an **aborted run never
dispatches another turn** — so the dispatcher is never re-entered.

An unsuspended ledger is therefore not evidence that execution authority
survives; it is, here, evidence that it does not.

No independent durable-suspension contract was violated either: the kernel's
`suspend` transition (`apps/vscode/elm/task-work-ledger/src/Transition.elm:99`)
and the `suspended` guard in `eligibilityRefusal` (`Transition.elm:294`) were
never shown to be broken by the incumbent path.

**Consequence:** the speculative ledger-side production delta is WITHDRAWN and
the three production files are restored byte-for-byte. The terminal disposition
is `INCUMBENT_OPERATOR_STOP_AUTHORITY_QUALIFIED`.

Two further corrections to this recon's own framing:

* §11's "Part A" wording listed "allocation renewal" as one of the four
  things to forbid. The allocation-renewal question is **NOT_EXECUTED**: the
  durable renewal counter is not read by any witness. What Part A observes is
  the item **disposition** (the obligation stays outstanding and blocked).
* §10's Part B framing describes "the operator's natural-language STOP
  directive". The executed witness uses **scripted assistant prose** emitted
  by the model; it never delivers an operator-originated turn through the real
  message-ingress seam. The property established is that an
  **assistant-authored** "STOP" does not revoke host execution authority.

The source-level facts in §§1–9 above remain accurate and are unchanged by
this correction; only the finding in §10 and the terminal disposition are
revised.

---

## 11. Canonical source qualification (for the terminal disposition)

The canonical cancellation authority is the chain:

```
webview Cancel affordance
  → TaskServiceClient.cancelTask                       (apps/vscode/webview-ui/.../useMessageHandlers.ts:718)
  → cancelTask gRPC handler                            (apps/vscode/src/core/controller/task/cancelTask.ts:10)
  → SdkController.cancelTask                           (apps/vscode/src/sdk/SdkController.ts:5521)
  → SdkTaskControlCoordinator.cancelTask               (apps/vscode/src/sdk/sdk-task-control-coordinator.ts:150)
      → raiseCancelFence  (epoch bump, BEFORE abort)   (sdk-task-control-coordinator.ts:239)
      → sdkHost.abort(sessionId)                       (sdk-task-control-coordinator.ts:251)
          → LocalRuntimeHost.abort                     (sdk/packages/core/src/runtime/host/local-runtime-host.ts:2407)
              → session.aborting = true
              → pendingPromptsController.discardQueue  (only when drainingPendingPrompts)
              → session.agent.abort(reason)            (sdk/packages/agents/src/agent-runtime.ts:2091)
      → sessions.setRunning(false)                     (sdk-task-control-coordinator.ts:272)
      → append resume_task ask + cancelled telemetry   (sdk-task-control-coordinator.ts:274-302)
      → postStateToWebview                             (sdk-task-control-coordinator.ts:304)
```

The MCP control-seam route reaches the **same** `SdkController.cancelTask()`
(`SdkController.ts:5507`) after its own ownership/epoch/run-id fences
(`SdkController.ts:5487-5505`).

**Reuse mandate:** a repair must reuse this chain and its epoch mechanism. A
competing cancellation subsystem is forbidden.

* `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — the ledger's
  round-charge, scheduling-notice consumption and active-objective instruction
  are the model's per-round contributions.
* `apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts` — the renewal policy
  decides whether the **same item** may be re-allocated after its quantum
  expired. The budget is DERIVED from the durable allocation history
  (`item.renewalCount`) plus receipt credits; `renewalBudget` is bounded
  (ordinary / grace / bounded recovery renewal). Unknown coverage is NOT
  evidence of stagnation.
* `apps/vscode/src/sdk/task-work-ledger/coordinator.ts:871` — a
  `stagnation_exhausted` decision yields `"refused"`.
* `apps/vscode/src/sdk/canonical-event-subscription.ts:146` — repeated
  stagnation must not authorize unbounded continuation.
