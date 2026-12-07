# ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 — W1 Decision-Boundary Inspection

**Purpose.** A source-derived inventory of the ACTUAL production decision
boundary, and of which required discriminators are **already observable**
without new telemetry infrastructure.

**Nothing in this document changes production behaviour.** It is a read-only
account of the incumbent source, and it is the input to the W2 capture design.

---

## 1. The decision boundary — exact production call chain

The loop detector's classification of a repeated tool call is decided across
three production seams. Each is read below in the order the runtime executes
them.

### 1.1 Seam A — the adjudicator (`sdk/packages/core`)

`SessionRuntimeOrchestrator.inspectLoopForToolCall(toolName, input)`
(`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts:2546-2626`).

| # | Step | Source | Behaviour |
|---|---|---|---|
| A1 | abort-in-flight / detector-disabled guard | `:2547-2549` | returns early; **no** eligibility evaluation, **no** tracker call |
| A2 | eligibility predicate present? | `:2576` | `this.isAuthorizedBoundedObservation !== undefined` |
| A3 | predicate call, wrapped in try/catch | `:2577-2585` | `eligible = predicate({name, input}) === true`; **a throw ⇒ `eligible = false`** (fail-closed) |
| A4 | eligible ⇒ early return | `:2586-2591` | the call is **never fed to the tracker**; **no verdict is computed and none is observed** |
| A5 | tracker inspect | `:2593` | `this.loopTracker.inspect({name, input})` — the only tracker call site in the codebase |
| A6 | observe the verdict | `:2598` | `this.observeLoopVerdict(verdict, toolName)` → trace sink `onLoopVerdict` |
| A7 | verdict dispatch | `:2599-2610` | `ok` ⇒ return; `soft` ⇒ append message, return |
| A8 | hard escalation | `:2611-2625` | `trackerAbortInFlight = true`; append message; `this.activeRuntime?.abort(message, "loop_detector_escalation")` |

**Consequence for capture.** The reason a call was counted by the detector is
decided by A2–A4. If the predicate is *absent* (A2 false), the reason is
"no authority predicate was supplied" — a distinct condition from "the
predicate refused". If the predicate *threw* (A3), the reason is "the
authority predicate threw". If the predicate returned `false`, the reason lies
**inside the host predicate** and is decided in Seam C. All three are
currently indistinguishable from the outside: the trace sink only ever sees
the *verdict* (`ok` / `soft` / `hard`) plus the tool name, and an eligible
call produces **no trace record at all** (A4 returns before A6).

### 1.2 Seam B — the host-supplied predicate (`apps/vscode`)

`createAuthorizedBoundedObservationEligibility({commandJobManager, sessionId})`
(`apps/vscode/src/sdk/observation-eligibility.ts:68-120`), returning
`isAuthorizedBoundedObservation(call)`.

| # | Step | Source | Behaviour |
|---|---|---|---|
| B1 | tool-name check | `:75-77` | `call.name !== "command_status"` ⇒ `false` (non-observation operation) |
| B2 | production input validation | `:107-114` | `readStatusInput(call.input).jobId`, wrapped in try/catch; **a throw ⇒ `false`** (invalid/unsupported observation arguments) |
| B3 | delegate to the job authority | `:117` | `commandJobManager.isAuthorizedBoundedObservationTarget(observedJobId, sessionId)` |

**`readStatusInput` is the single production input-validation authority**
(`apps/vscode/src/sdk/command-status-tool.ts:180-189`): it throws when the
input is not an object, when `jobId` is missing / not a string / empty, or
when `waitMs` is present but not a finite number.

### 1.3 Seam C — the job lifecycle authority (`apps/vscode`)

`CommandJobManager.isAuthorizedBoundedObservationTarget(jobId, ownerSessionId)`
(`apps/vscode/src/sdk/command-job-manager.ts:3685-3711`).

| # | Check | Source | Refusal reason |
|---|---|---|---|
| C1 | `jobId` is a non-empty string | `:3686-3688` | invalid job id (unreachable via B2, which already validated it) |
| C2 | job present in `this.active` | `:3690-3693` | **unknown / evicted / reclaimed target** |
| C3 | `job.state === "running"` | `:3695-3697` | **terminal target** (or any non-running lifecycle state) |
| C4 | `ownerSessionId` is a non-empty string | `:3700-3702` | **absent caller identity** |
| C5 | `job.ownerSessionId === ownerSessionId` | `:3703-3705` | **owner mismatch** |
| C6 | `job.deadlineAtMs - Date.now() > 0` | `:3707-3709` | **deadline expired** |
| C7 | all checks passed | `:3710` | **authorized bounded observation** |

Every predicate fails closed. No check ever throws in the incumbent source.

### 1.4 Where the predicate is wired

`apps/vscode/src/sdk/vscode-session-host.ts:502` builds it via
`createAuthorizedBoundedObservationEligibility({commandJobManager, sessionId})`;
the SDK consumes it at
`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts:743-744`
(`config.execution?.isAuthorizedBoundedObservation`) and calls it at `:2580`.
A **second** consumer of the same authority exists at
`apps/vscode/src/sdk/task-work-ledger/runtime-evidence-authority.ts:106`.

---


## 2. Actual `command_status` argument variants (production schema)

From `apps/vscode/src/sdk/command-status-tool.ts:290-314` (the tool's
`inputSchema`) and `:318-376` (the executor):

| Variant | Shape | Production handling | Loop-eligibility handling (Seam B) |
|---|---|---|---|
| **Single-job read** | `{ jobId: string }` | `waitMs` absent ⇒ `requestedWaitMs = 0` ⇒ immediate snapshot | B1 passes (name), B2 passes, B3 delegates |
| **Single-job bounded wait** | `{ jobId: string, waitMs: number }` | `waitMs` clamped to `[0, MAX_STATUS_WAIT_MS]` (30 000 ms) | B1 + B2 pass (`waitMs` must be a **finite** number or `readStatusInput` throws) |
| **All-outstanding batch drain** | `{ allOutstanding: true }` — **`jobId` not required** | executor branches at `:326` **before** `readStatusInput`; resolves outstanding owned terminal identities from the coordinator and observes each | **B2 THROWS**: `readStatusInput` requires a non-empty `jobId` ⇒ `false` ⇒ the batch call is **not** an authorized bounded observation and is adjudicated **ordinarily** |
| **Malformed / unsupported** | non-object input; `jobId` missing, empty or non-string; `waitMs` present but non-finite | executor catches and returns `{ok:false, error}` (`:370-375`) | **B2 THROWS** ⇒ `false` ⇒ ordinary adjudication |

**The `allOutstanding` variant is the multi-job / all-outstanding observation
path named by the ACT.** It is source-supported and it is reachable in
production. Critically, it is **not** an eligible bounded observation even
when the batch would observe live owned jobs, because the production
input-validation authority requires a `jobId` — a shape the batch variant does
not carry. This is a **source-derived refusal condition**, not an invented one.

---

## 3. Existing telemetry — what is already observable

### 3.1 Model-behavior trace (the primary reuse target)

`sdk/packages/shared/src/runtime/model-behavior-trace.ts` is a **default-OFF**,
bounded, privacy-preserving, memory-only ring (8 192 records / 4 MiB) with an
existing dump path, existing normalizer, existing retention and existing
failure isolation.

The sink already has a `loop_verdict` channel
(`onLoopVerdict`, `sdk/packages/shared/src/runtime/model-behavior-trace.ts:2690`),
wired in production at `apps/vscode/src/sdk/model-behavior-trace-runtime.ts:468-470`
(`recordModelBehaviorTrace("loop_verdict", observation)`), and also referenced
by `apps/vscode/src/sdk/roundc-latency-trace-runtime.ts:788` and
`apps/vscode/src/dev/preflight/live-preflight-model-behavior-trace.ts:167`.

**What the existing `loop_verdict` payload carries** (from
`observeLoopVerdict`, `session-runtime-orchestrator.ts:2636-2668`):

```ts
payload: {
    verdict: verdict.kind,        // "ok" | "soft" | "hard"
    toolName,                     // the tool name string
    hasMessage: verdict.message !== undefined,
}
```

plus the identity fields `sessionId`, `taskId`, `runId`, `providerId`,
`modelId` (each **absent** when unknown — never synthesized).

**What it does NOT carry, and this is the gap:**

* **no eligibility decision** — an eligible observation produces **no record
  at all** (A4 returns before A6), so "eligible" is currently *invisible*;
* **no refusal reason** — a refused call is indistinguishable from an ordinary
  repeated action: both produce a `loop_verdict` record with the same shape;
* **no operation class** — only the raw tool name;
* **no job identity** — the observation's target job id is not recorded;
* **no request mode** — `waitMs` / `allOutstanding` are not recorded;
* **no lifecycle state** — the job's state at decision time is not recorded.

### 3.2 Flight Recorder (`completion-incident-flight-recorder.ts`)

`apps/vscode/src/shared/completion-incident-flight-recorder.ts` is a
**default-OFF**, bounded recorder with explicit enable/disable
(`isCompletionIncidentFlightRecorderEnabled` / `setCompletionIncidentFlightRecorderEnabled`,
`:381-392`), bounded retention (`setCompletionIncidentRecorderBounds`, `:406`),
capsule-per-task grouping, checkpoint/restore, and stats.

Its records are **stage**-shaped (`CompletionIncidentStage`, `:93`) — it records
the **completion-incident** lifecycle, not tool-call adjudication. There is
**no** loop-decision stage in it. Using it for the decision capture would
mean **adding a new stage vocabulary to a different-purpose recorder**, which
the ACT explicitly forbids ("no new telemetry infrastructure").

### 3.3 Job terminal-cause provenance (existing)

`CommandJobManager` already emits authoritative terminal events through its
existing telemetry channel
(`apps/vscode/src/sdk/command-job-manager.ts:470-475`):

* `command_job_primary_group_cleanup` — with the PGID `postcondition`
  classification (`gone` / `alive` / `eperm` / `unknown`);
* `command_job_terminal_committed` — emitted **only** on the `gone` path;
* `command_job_containment_failed` — post-delete, for the `containment_failed`
  terminal class.

`CommandJobState` (`:88-120`) is the authoritative terminal class vocabulary:
`running` → `exited` | `deadline_exceeded` | `cancelled` | `spawn_failed` |

## 4. Discriminator coverage matrix

Required discriminator (ACT W2) vs. what is observable **today**:

| Required discriminator | Observable today? | Where / how |
|---|---|---|
| Non-observation operation | **partially** — the tool name is on the `loop_verdict` record, but only for calls that reached the tracker | `observeLoopVerdict` payload `toolName` |
| Authorized bounded observation | **NO** — eligible calls emit **no** record (A4 short-circuits before A6) | — |
| Invalid or unsupported observation arguments | **NO** — indistinguishable from any other refusal | — |
| Unknown or stale target | **NO** — indistinguishable | — |
| Terminal target | **NO** — indistinguishable | — |
| Owner mismatch | **NO** — indistinguishable | — |
| Deadline expired | **NO** — indistinguishable | — |
| Missing authority predicate (A2 false) | **NO** — indistinguishable | — |
| Throwing authority predicate (A3) | **NO** — indistinguishable | — |
| Tool-call identity | **NO** — the trace carries no per-call tool-call id | — |
| Session / run identity | **YES** | `loop_verdict` identity fields |
| Safe operation identity / class | **partial** — raw tool name only, no class | `loop_verdict` payload `toolName` |
| Requested observation mode | **NO** | — |
| Privacy-safe job identity | **NO** | — |
| Authoritative lifecycle state | **NO** (at decision time); **YES** (per job, later) via `command_job_*` events | `CommandJobManager` telemetry |
| Loop verdict and escalation | **YES** | `loop_verdict` payload `verdict`; `run_abort_requested` with `abortOrigin: "loop_detector_escalation"` |
| Existing terminal-cause evidence | **YES** | `command_job_terminal_committed` / `command_job_containment_failed` / `command_job_primary_group_cleanup` |

**Conclusion.** The incumbent capture is sufficient for the **verdict** and for
the **identity**, and it is **entirely insufficient for the refusal reason** —

## 5. Consequences for the W2 capture design

1. **Reuse the existing model-behavior trace**, not the Flight Recorder. The
   trace already has a `loop_verdict` channel, default-OFF semantics, bounded
   retention, an existing dump path and existing failure isolation. Adding a
   new event kind there reuses all of that (the precedent is explicit in
   `model-behavior-trace-runtime.ts:455-470`: "recorded as an ordinary trace
   event kind, so the EXISTING recorder, the EXISTING dump command and the
   EXISTING normalizer all carry it without any new protocol").

2. **The capture must sit INSIDE the eligibility evaluation, not beside it.**
   The reason is decided inside `isAuthorizedBoundedObservation` (Seam B) and
   `isAuthorizedBoundedObservationTarget` (Seam C). Observing only the
   adjudicator's boolean cannot recover the reason. This does **not** require
   a second evaluation: the capture must ride the **single** existing
   evaluation, which is why the host predicate's shape must widen to carry a
   reason (see §6).

3. **No second eligibility evaluation.** The design must not re-run
   `isAuthorizedBoundedObservationTarget` to discover the reason after the
   fact: a re-evaluation observes a *later* lifecycle state and would
   manufacture evidence that differs from the decision actually made.

4. **The capture needs the predicate's decision, so the predicate must report
   it.** The SDK-side adjudicator (§1.1) cannot derive the reason by itself —
   it only sees a boolean. Therefore the host predicate must expose the reason
   it reached. This is a **widening of an existing interface**, not new
   infrastructure, and it is the smallest change that makes the reason
   observable at the actual boundary.

5. **The reason vocabulary is source-derived.** The reasons below are read
   directly off the production branches in §1.1–§1.3. No condition is
   invented:

| Reason | Source branch |
|---|---|
| `non_observation_operation` | Seam B B1 (`:75-77`) |
| `invalid_observation_arguments` | Seam B B2 (`:107-114`) |
| `unknown_or_stale_target` | Seam C C2 (`:3690-3693`) |
| `terminal_target` | Seam C C3 (`:3695-3697`) |
| `absent_caller_identity` | Seam C C4 (`:3700-3702`) |
| `owner_mismatch` | Seam C C5 (`:3703-3705`) |
| `deadline_expired` | Seam C C6 (`:3707-3709`) |
| `authority_predicate_threw` | Seam A A3 (`:2582-2585`) |
| `authority_predicate_absent` | Seam A A2 (`:2576`) |
| `authorized_bounded_observation` | Seam C C7 (`:3710`) |

   Note `absent_caller_identity` is a distinct source-supported condition
   ("An absent caller identity can never authorize an observation") and is
   therefore **not** folded into `owner_mismatch`.

6. **Privacy.** The captured metadata is a reason token, a job id, an
   operation class, a request-mode token and a lifecycle-state token — all
   **privacy-safe identifiers and class labels**. No command body, no raw
   arguments, no stdout/stderr, no credentials, no model content. The
   `loop_verdict` channel already establishes the precedent of recording the
   tool *name* while withholding the verdict *message* prose
   (`session-runtime-orchestrator.ts:2658-2662`).

7. **Terminal-cause correlation** is available **without new instrumentation**:
   the `command_job_*` events already carry the job id, the terminal class and
   the PGID postcondition. The capture only has to carry the same job id.

---

## 6. The one production seam that must widen

`AuthorizedBoundedObservationAuthority.isAuthorizedBoundedObservationTarget`
returns `boolean` (`apps/vscode/src/sdk/observation-eligibility.ts:50`) and
`ObservationEligibility.isAuthorizedBoundedObservation` returns `boolean`
(`:55`). Both must be able to carry the **reason** alongside the decision, so
that:

* the host predicate can report *which* source branch refused, and
* the adjudicator can forward it to the existing `loop_verdict` trace channel
  **in the same evaluation**, with no second evaluation.

The `CommandJobManager` is the only production implementation of the authority
(`command-job-manager.ts:3685`), and `runtime-evidence-authority.ts:106` is
its only other caller — so the widening is confined to one interface, one
implementation and one extra caller.

The SDK-side adjudicator must also distinguish the two **predicate-level**
conditions it owns itself (A2 absent, A3 threw), which are decided in the SDK
and are not visible to the host predicate.

---

## 7. What W1 does NOT establish

* It does **not** establish what refused in the original incident. The
  incident archive carries no `toolName` and no reconstructible argument
  fingerprint (see CORRECTION01 §1), so the incident's refusal reason remains
  **unobserved**. This ACT can only make the reason observable **prospectively**.
* It does **not** establish that the `allOutstanding` batch variant is
  *observed* in the incident. It establishes only that the variant is
  source-supported and that it is **not** an authorized bounded observation
  under the incumbent production predicate.
* It does **not** change any behaviour, threshold or policy.

which is the exact question this ACT exists to answer. The gap is *one*
boundary: the eligibility decision inside `inspectLoopForToolCall` and the
predicate it calls.

---

`containment_failed`. `finalize()` (`:3097+`) assigns the state and the
`exitCode` / `signal` detail.

These are the **existing terminal-cause evidence** the ACT's correlation
requirement names. They are already observable **by job id** and need no new
instrumentation.

---
