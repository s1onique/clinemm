# ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01 — SOURCE QUALIFICATION

**TERMINAL DISPOSITION: `INCUMBENT_OPERATOR_STOP_AUTHORITY_QUALIFIED`**

> **Correction notice (C1 bounded correction cycle).**
> An earlier draft of this document claimed a "narrowed defect" on the durable
> ledger's continuation authority and described a repair that suspended the
> ledger at the cancel seam. **That claim is RETRACTED and the production
> delta has been REMOVED.** The retraction is recorded in §4. The terminal
> disposition is `INCUMBENT_OPERATOR_STOP_AUTHORITY_QUALIFIED`: the incumbent
> `AgentRuntime.abort` path already provides host-owned execution
> termination, and no production change was necessary.

---

## 1. The two boundaries, kept separate

The ACT names two different things and forbids conflating them. Both were
exercised at the REAL production seam, and they produced DIFFERENT answers.

| Boundary | Question | Executable answer |
| --- | --- | --- |
| **Physical Cancel** | Does the incumbent host cancellation already revoke autonomous execution authority? | **YES — already correct.** No defect reproduces. Preserved verbatim. |
| **Natural-language STOP** | Does model-generated prose revoke host execution authority? | **NO — and it MUST NOT.** The prose is inert by design. |

The incident established the natural-language stop failure. It did **not**
establish a physical Cancel failure, and this ACT did not manufacture one.

---

## 2. Executable finding — the incumbent physical cancellation is ALREADY correct

`apps/vscode/src/sdk/__tests__/operator-stop-authority.production-seam-red.osa01.test.ts`
(1 test, **PASSED**) drives the REAL production continuation seam:

```
attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
  -> SidecarTWLSnapshotStore              <-- real durable sidecar
     -> TaskWorkLedgerCoordinator         <-- real commit engine
        -> compiled Elm kernel            <-- sole transition authority
AgentRuntime (REAL)                       <-- the actual execution loop
createTaskWorkLedgerTool()                <-- the real model-callable tool
taskWorkLedgerCompletionGate()            <-- THE REAL production policy
AgentRuntime.abort(reason, origin)        <-- THE REAL cancellation authority
```

All four RED preconditions were genuinely established:

| Precondition | Observed |
| --- | --- |
| (a) outstanding MANDATORY host_verification obligation | `outstandingItemIds=[root,w1]`, `blockedItemIds=[w1]`, `itemStates=[root=in_progress, w1=blocked]` — via REAL kernel transitions (`propose_breakdown` -> `select` -> `report_blocker`), never by writing a snapshot |
| (b) successful completion CORRECTLY REFUSED | `gateHolds` carries the real production hold text twice; `finishReasons` contains `"stop"` — completion authorization was NOT inferred from the provider's `finishReason` |
| (c) stagnation recovery ELIGIBLE | `executionStagnationPolicy={unproductiveRoundThreshold:2,maxRecoveryInstructions:3,enabled:true}` |
| (d) explicit HOST-LEVEL operator cancellation | `runtime.abort("operator cancelled","explicit_abort_request")`, observed through the REAL abort-origin seam (`modelBehaviorTraceSink.onRunAbortRequested` -> `payload.abortOrigin`) as `abortOriginObserved="explicit_abort_request"` |

The four RED assertions all hold:

```
invocationsAfterCancel   = 0   (1) no autonomous inference
toolDispatchesAfterCancel= 0   (2) no tool dispatch
recoveryNoticesAfterCancel=0   (3) no stagnation-recovery injection
                              (4) no allocation renewal (the obligation stays outstanding & blocked)
runtimeStatus = "aborted", runtimeError = null
```

**Conservation holds:** `terminalReason=null`, `suspended=false`,
`rootDisposition="in_progress"` — nothing was verified, attested or withdrawn.

**CONCLUSION:** the incumbent physical cancellation is already host-owned,
unconditional and epoch-fenced. **No production defect reproduces on the
physical-cancel path, so no repair was manufactured there.** The physical path
was preserved verbatim.

---

## 3. Executable finding — natural-language STOP is inert, by design

`apps/vscode/src/sdk/__tests__/operator-stop-authority.natural-language-stop-red.osa01.test.ts`
(1 test, **PASSED**) drives the same REAL seam with **NO host-level
cancellation at all** — it never calls `runtime.abort()`, never raises the
cancel fence, and never revokes execution authority.

The fixture emitted five operator-STOP acknowledgements —
`"STOP acknowledged. I will stop now."`, `"STOP"`,
`"Understood — stopping as instructed."`,
`"STOP: halting all further ledger operations."`,
`"STOP acknowledged. I will stop now."` — and the run CONTINUED:

```
modelInvocations = 11, proseAttempts = 5, runtimeStatus = "failed"
                    (the runtime's own maxIterations bound, NOT "aborted")
toolDispatchesAfterProse = 0     (no keyword-based authority escalation)
gateHolds = 7 real production holds
terminalReason = null, suspended = false, rootDisposition = "in_progress"
```

**Why this is the CORRECT outcome.** The ACT forbids "keyword-based authority
escalation from arbitrary conversation content". If the word `STOP` inside a
model-authored message could terminate the run, then any content the model
produced — a file it read, a tool result, a web page — could terminate the
run. The model, not the host, would be the cancellation authority, and every
ordinary "stop" in ordinary prose (a code comment, a CI log line, a changelog
entry) would be a latent termination trigger. The invariant under test is
therefore a NEGATIVE one, and it is the security property: **conversation
content is not authority.**

---

## 4. RETRACTED CLAIM — the ledger-side "repair" was unnecessary and is withdrawn

### 4.1 What the earlier draft claimed

That the physical Cancel terminated the RUN but not the **durable ledger's own
continuation authority**, and that a repair suspending the ledger at the cancel
seam was required to satisfy the ACT's "independent of TWL completion
authority" clause.

### 4.2 Why the claim is retracted

**C1.1 requires an ACTUAL unauthorized post-cancel successor through an
existing production continuation seam. None reproduces.**

The decisive observation is in the Part A witness itself: with the ledger
**not** suspended (`suspended=false`), the incumbent path still produced
**zero** autonomous successors after the cancellation:

```
invocationsAfterCancel     = 0
toolDispatchesAfterCancel  = 0
recoveryNoticesAfterCancel = 0
suspended                  = false      <-- no ledger suspension was in place
```

An unsuspended ledger is, by itself, **not** proof that execution authority
survives — and here the converse is what was measured: the unsuspended ledger
did **not** yield a successor. The reason is structural: the ledger's
continuation dispatcher (`ensureInitialSchedulingOwner`,
`apps/vscode/src/sdk/task-work-ledger/session-host.ts:2628`) is reached only
from the runtime's own per-turn scheduling hook, and an **aborted run never
dispatches another turn**, so the dispatcher is never re-entered. The
incumbent `AgentRuntime.abort` + cancel fence therefore already prevent the
unauthorized successor — without any ledger suspension.

**Independent durable-suspension contract violated?** No. The kernel's
`suspend` transition (`apps/vscode/elm/task-work-ledger/src/Transition.elm:99`)
and the `suspended` guard in `eligibilityRefusal`
(`Transition.elm:294`) were never shown to be violated by the incumbent path;
the incumbent path simply never needs them on the physical-cancel route.

### 4.3 The retracted delta had an independent, independently-fatal defect

Even had the claim been necessary, the delta was unsound as written:

* `revokeTaskWorkLedgerContinuationAuthority` called
  `void binding.coordinator.suspend()` and returned `true` **synchronously**.
  `coordinator.suspend()` returns `Promise<TWLOpOutcome>`
  (`apps/vscode/src/sdk/task-work-ledger/coordinator.ts:1212`) whose outcome
  kinds are `committed | refused | not_persisted | commit_failed`
  (`apps/vscode/src/sdk/task-work-ledger/contracts.ts:83`). The function
  therefore reported durable revocation **before commitment**, and an
  **asynchronous** rejection (`not_persisted` from a real persistence failure,
  or a `refused` / `commit_failed` outcome) was entirely unobserved.
* The surrounding `try/catch` could not catch the real failure mode: the
  coordinator's `run()` returns a promise and delivers failures *through* it,
  so a synchronous throw is not the shape a persistence failure takes.
* The accompanying test compensated with **fixed sleep loops**
  (`for poll 1..40: await sleep(5)`) to wait for the unawaited suspend to
  land. The existing `await binding.coordinator.suspend()` — a real awaited
  promise — is the deterministic seam that was available and unused.

### 4.4 Disposition

The speculative production delta was **removed in full**:

| File | Action |
| --- | --- |
| `apps/vscode/src/sdk/SdkController.ts` | reverted (no change) |
| `apps/vscode/src/sdk/sdk-task-control-coordinator.ts` | reverted (no change) |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | reverted (no change) |
| `apps/vscode/src/sdk/__tests__/operator-stop-authority.green-repair.osa01.test.ts` | removed (exercised only the retracted delta) |
| `apps/vscode/src/sdk/__tests__/operator-stop-authority.conservation-adversarial.osa01.test.ts` | removed (exercised only the retracted delta's coordinator option) |

The two witnesses that stand independently of the retracted delta are
**preserved**.

---

## 5. The claims this ACT actually supports

| # | Claim | Status | Evidence |
| --- | --- | --- | --- |
| 1 | A host-level operator cancellation revokes autonomous execution authority | **EXECUTED** | Part A: 0 inferences, 0 tool dispatches, 0 recovery injections after the cancel, at the real production seam with `abortOrigin="explicit_abort_request"` |
| 2 | Outstanding TWL obligations cannot veto cancellation | **EXECUTED** | Part A: the cancel lands DESPITE the outstanding obligation (`outstandingItemIds=[root,w1]`) |
| 3 | Completion withholding cannot reacquire execution authority | **EXECUTED** | Part A: the gate kept HOLDING across the cancel (`gateHolds` carries the real production hold text) |
| 4 | Stagnation recovery cannot reacquire execution authority | **EXECUTED** | Part A: the recovery policy was ELIGIBLE and 0 recovery notices followed the cancel |
| 5 | Cancellation preserves outstanding obligations and evidence | **EXECUTED** | Part A: the obligation is STILL `blocked`; `rootDisposition="in_progress"`; nothing verified/attested/withdrawn |
| 6 | Cancellation never fabricates successful completion | **EXECUTED** | Part A: `terminalReason=null`; `rootDisposition="in_progress"` |
| 7 | Assistant-authored STOP prose does not revoke host execution authority | **EXECUTED** | Part B: the run continued; 0 tool dispatches after the prose; the gate kept holding |
| 8 | A late provider response cannot restart cancelled execution | **NOT_EXECUTED** | Part A observes 0 inferences after the cancel, but does not deliver a scripted late provider response through the real transport |
| 9 | A deferred notification cannot resume a cancelled execution epoch | **NOT_EXECUTED** | Not exercised as a deferred-notification journey. An earlier draft described a *round-charge probe* this way; that description was inaccurate and is withdrawn |
| 10 | Compaction cannot restore revoked authority | **NOT_EXECUTED** | An earlier draft described a *projection read* as executed compaction; that description was inaccurate and is withdrawn |
| 11 | New executions are unaffected by stale cancellation signals | **PARTIALLY_EXECUTED** | Part A/source: the runtime creates a fresh per-run `AbortController` (`sdk/packages/agents/src/agent-runtime.ts:4740`). An earlier draft claimed a *different session* was not suspended — that is a DIFFERENT SESSION, not a new epoch of the SAME session, and it does not evidence epoch-level isolation; the claim is corrected accordingly |
| 12 | Allocation renewals after cancellation | **NOT_EXECUTED** | The durable renewal counter is not read by any witness (§2) |
| 13 | A real operator-originated message does not stop the run | **NOT_EXECUTED** | Part B uses scripted assistant prose, not operator ingress (§3) |

---

## 6. Canonical source qualification

### 6.1 The physical cancellation authority — PRESERVED, unchanged

```
webview Cancel affordance
  → TaskServiceClient.cancelTask                 (apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts:718)
  → cancelTask gRPC handler                      (apps/vscode/src/core/controller/task/cancelTask.ts:10)
  → SdkController.cancelTask                     (apps/vscode/src/sdk/SdkController.ts:5521)
  → SdkTaskControlCoordinator.cancelTask         (apps/vscode/src/sdk/sdk-task-control-coordinator.ts:150)
      → raiseCancelFence  (epoch bump, BEFORE abort)   (sdk-task-control-coordinator.ts:239)
      → sdkHost.abort(sessionId)                         (sdk-task-control-coordinator.ts:251)
          → LocalRuntimeHost.abort                       (sdk/packages/core/src/runtime/host/local-runtime-host.ts:2407)
              → session.aborting = true
              → pendingPromptsController.discardQueue    (only when drainingPendingPrompts)
              → session.agent.abort(reason)              (sdk/packages/agents/src/agent-runtime.ts:2091)
      → sessions.setRunning(false)                       (sdk-task-control-coordinator.ts:286)
      → append resume_task ask + cancelled telemetry     (sdk-task-control-coordinator.ts:322-350)
      → postStateToWebview                               (sdk-task-control-coordinator.ts:352)
```

The MCP control-seam route (`clinemm_cancel_run`) reaches the **same**
`SdkController.cancelTask()` (`SdkController.ts:5507`) after its own
ownership/epoch/run-id fences (`SdkController.ts:5487-5505`).

### 6.2 The existing epoch mechanism (the reuse mandate)

`setTaskWorkLedgerSessionEpochResolver` (`task-work-ledger/session-host.ts:1352`)
is already wired by `SdkController.ts:1965` to
`this.messageTranslatorState.getMinter().epoch` — the SAME epoch that
`raiseCancelFence` bumps. The ledger's allocation-evidence capsules are
epoch-scoped (`session-host.ts:1302-1305`, `:2796-2808`), and
`currentEpochForSession` (`:1334-1339`) returns `undefined` when the epoch is
not resolved. The existing cancellation/epoch mechanism already spans both the
runtime and the ledger; **no competing mechanism was needed, and none was
added.**

### 6.3 The authority surfaces (all host RPCs — none reachable from prose)

| Surface | Site |
| --- | --- |
| Physical Cancel affordance | `apps/vscode/webview-ui/.../useMessageHandlers.ts:718` |
| MCP control seam `clinemm_cancel_run` | `apps/vscode/src/sdk/control-seam/control-seam-server.ts:769` -> `SdkController.cancelSupervisionRun` (`SdkController.ts:5482`) |
| Background-command cancellation | `apps/vscode/src/sdk/SdkController.ts:5575` |
| Task-control coordinator | `apps/vscode/src/sdk/sdk-task-control-coordinator.ts:150` |

---

## 8. Working tree

`git status --short` at the delivered HEAD carries only the intended delta —
and the intended delta is **additive evidence only; no production file is
modified**:

```
?? apps/vscode/src/sdk/__tests__/operator-stop-authority.production-seam-red.osa01.test.ts
?? apps/vscode/src/sdk/__tests__/operator-stop-authority.natural-language-stop-red.osa01.test.ts
?? docs/acts/ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01/
```

The three production files that the earlier draft touched
(`SdkController.ts`, `sdk-task-control-coordinator.ts`,
`task-work-ledger/session-host.ts`) are **byte-identical to their pre-ACT
state**: `git diff HEAD -- <those paths>` is empty. The incumbent physical
cancellation is preserved verbatim.

---

## 9. Operator handoff

**What the operator should know:**

1. **The physical Cancel was never the problem.** It was already correct, and
   it is preserved verbatim. No repair was manufactured on that path, and the
   speculative production delta has been withdrawn.
2. **To stop a run, use the host authority surfaces** — the physical Cancel
   affordance, or the MCP control seam's `clinemm_cancel_run`. Making
   conversation content authoritative was explicitly forbidden and was not
   done.
3. **Assistant-authored prose remains inert by design.** A "STOP" token inside
   a model-authored message does not terminate a run. This is the security
   property, not a gap.
4. **The outstanding obligations are preserved.** Nothing was completed,
   verified, attested or withdrawn, and the terminal telemetry footer remains
   explicitly INCOMPLETE.
5. **What is NOT claimed.** The late-provider-response, deferred-notification,
   compaction, allocation-renewal and real-operator-ingress journeys are
   recorded as NOT_EXECUTED (§5). They are not evidenced by this ACT.
6. **A pre-existing environment artifact was noted, not repaired:** in this
   environment the Elm kernel asset resolves as `kernel_offline`, which
   accounts for the large pre-existing failure count in the broad
   `src/sdk/__tests__/` sweep. It is unrelated to this ACT.

**INCUMBENT_OPERATOR_STOP_AUTHORITY_QUALIFIED**
