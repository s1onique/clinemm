# ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 — W1 / A1 Recon Report

**Status:** recon complete (no production code changed in W1).
**ENTRY_HEAD:** `045da5123205ec81b058cdb83daafc5fd884014d` (working tree clean).
**Incident source heads** (`46bd2ef2e…`) are **not present in this repository**
(`git cat-file -t 46bd2ef2e…` → *bad object*), so the incident build is an
external artefact; all findings below are anchored to the live production
seams in this checkout.

---

## 1. The two offending writers (exact production sites)

| Writer id | File:line | Commits |
|---|---|---|
| `session-event-turn-complete-resumable-straggler-preserve` | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:1830` | `awaiting_followup` (deferred Q5 **re-evaluation** path) |
| `session-event-turn-complete-resumable-straggler-preserve` | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:6204-6208` | `awaiting_followup` (session-**`done` handler**, "no committed terminal response") |
| `session-event-turn-complete-containment-failed-resumable` | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:1818` | `resumable` (deferred Q5 re-evaluation, unresolved containment) |

**FINDING R1 (writer-id ambiguity).** The id
`session-event-turn-complete-resumable-straggler-preserve` is used by **two
semantically different production branches**: the deferred re-evaluation
(`1830`) and the `done` handler (`6207`). The incident archive attributes the
`streaming → awaiting_followup` commit (seq 74537) to that id, so the
archive's writer attribution **cannot by itself discriminate** which branch
committed it. This is a diagnostic ambiguity in the *evidence*, not yet a
proven defect — but it is the first thing a witness must disambiguate.

**FINDING R2 (ordering discriminator).** In incident A the transition lands at
`08:28:24.602` and the vitest terminal *publication* at `08:28:24.603`
(1 ms later). The controller-side publication
(`SdkController.updateBackgroundCommandState` →
`captureBackgroundJobLivenessAuthorityRecord({event:"containment_terminal_state_published"})`,
`SdkController.ts:7384-7393`) is **downstream** of the manager's
`command_job_terminal_committed` event, and the manager event drives
`Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`
(`SdkController.ts:7537-7564`). Therefore the `.602` commit is **consistent
with** the deferred re-evaluation at `1830` firing off the manager's terminal
event, with the controller publication landing 1 ms later. Both hypotheses
(`1830` vs `6207`) remain live; the *continuation counters* discriminate
(see R3).

**FINDING R3 (WITHDRAWN as an A-versus-B discriminator — see
`causality-report.md` CORRECTION-01 §0.1/§0.2).** The incident counters are
`reevaluateEntered: 130, markerMissing: 130, markerPresent: 0,
enqueueCompletionContinuationInvoked: 0`.

**These counters do NOT observe the coordinator's Q5 deferred-continuation
marker.** `markerPresent` / `markerMissing` are incremented only inside
`reevaluateDeferredCompletionBarrier()` (`sdk-session-event-coordinator.ts:2566`),
against `this.deferredCompletionBarrier` — a DIFFERENT field from the Q5
`this.deferredContinuation` (`:998`), which is read only by
`reevaluateDeferredContinuation()` (`:1626-1627`). The counter family is also
default-OFF (dogfood-profile gated,
`completion-continuation-upstream-runtime.ts:277-281`), so a zero is
indistinguishable between "absent" and "not instrumented".

The original inference — "`markerPresent: 0` ⇒ no Q5 marker existed ⇒ the
commit came from the `done` handler at `6204-6208`" — is therefore **INVALID**
and is **withdrawn**. The historical site A versus site B attribution is
**UNRESOLVED**. What the counters DO establish, and what is retained, is the
BCB-family fact: no completion was ever attempted
(`enqueueCompletionContinuationInvoked: 0`).

**FINDING R4 (the stranded obligation — retained as a CANDIDATE cause, no
longer as an established one).** The `done` handler commits
`awaiting_followup` at `6207` **only** in the `else` branch of
`outstandingAutonomousWork` (`6200`). In the `if` branch it registers the
bounded deferred-continuation marker (`6194-6199`) and suppresses the handoff.
So *if* the commit was produced by site A, the `done` handler asserted, at
`08:28:24.602`, that **no owned autonomous work was outstanding** — while the
vitest job was still running and published its terminal state 1 ms later. The
false-negative of that predicate is a **candidate** cause of incident A: the
task would have been told "Your turn" because the ownership predicate said
"nothing is running", and because the suppressed branch was **not** taken, **no
marker existed to re-drive** the handoff when the job later settled. The
`markerMissing: 130` figure is **no longer cited** as the fingerprint of that
loss, because it does not observe the Q5 marker.

Candidate false-negative sources (all in the same predicate,
`sdk-session-event-coordinator.ts:6002-6105`):
* `ownerStillRunning` = `hasRunningBackgroundJobForOwner(activeSession.sessionId)`
  (`SdkController.ts:3190-3203` → `command-job-manager.ts`), an **exact-owner**
  match on `ownerSessionId` (`command-job-manager.ts:2566`, optional ⇒ may be
  `undefined`);
* `unattributableRunningJob` — guarded via
  `getActiveJobOwnershipSnapshot()` (`6047-6050`), fail-closed;
* `pendingPromptAuthorityUnknown` / `pendingPromptsKnown` / `activeNotifyCount`.

**FINDING R5 (the lost obligation is precise).** The obligation that was lost
is *not* "resume the model". It is the **bounded deferred-continuation
marker** (`this.deferredContinuation`, `sdk-session-event-coordinator.ts:984`)
whose only creator is the suppressed branch of the `done` handler
(`6194-6199`). The re-drive authority for it is
`Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`
(`SdkController.ts:7537`), which calls
`coordinator.reevaluateDeferredContinuation()`. With the marker never
created, that authority is structurally unable to act: **the task is
structurally stranded, not merely late.**

---

## 2. A1 answers (production-boundary questions)

**Q1 — What requested the runtime abort?**
The abort ORIGIN is classified at the *initiation* seam by the caller:
`AgentRuntime.abort(reason, origin)` (`sdk/packages/agents/src/agent-runtime.ts:2034-2057`,
origin vocabulary `agent-runtime.ts:1037-1052`:
`explicit_abort_request | runtime_controlled_stop | loop_detector_escalation |
session_disposal | provider_exception | unknown`), and is published as the
`run_abort_requested` trace event (`agent-runtime.ts:8224-8254`,
`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts:2431`,
`apps/vscode/src/sdk/model-behavior-trace-runtime.ts:487-489`). The extension's
operator cancel reaches it as `explicit_abort_request`
(`sdk-task-control-coordinator.ts:251` → `vscode-session-host.ts:769` →
`local-runtime-host.ts:2181-2211` → `session-runtime-orchestrator.ts:946-1010`,
whose default origin is `explicit_abort_request`). Runtime-internal stops use
`runtime_controlled_stop` (`agent-runtime.ts:7527`, `7545`, `10773`) and the
loop detector uses `loop_detector_escalation`
(`session-runtime-orchestrator.ts:2566`).
**The origin IS recorded** — the archive's "cause not included" is an
*export* gap, not a missing production signal.

**Q2 — Why a second abort ~30 s later?**
Two candidate production mechanisms, both real:
(a) **Deferred-abort forwarding.** `SessionRuntime.abort()` retains
`abortRequested` and forwards it at the next `run-started` boundary
(`session-runtime-orchestrator.ts:1501-1506`), producing a *second*
`run_abort_requested` for a *later* run;
(b) **A new run instance.** `AgentRuntime.abort()` short-circuits on an
already-aborted controller (`agent-runtime.ts:2038-2040`), so two
`run_abort_requested` records imply either two distinct runtimes/runs or the
deferred-forwarding path.
Discriminator to execute: correlate the two `run_abort_requested` records'
`runId` / `modelRequestId` / `abortOrigin` in the retained abort-cause
snapshot (`sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts`).

**Q3 — Which authority determines containment failure?**
`CommandJobManager` — the owner of the process — in
`runTerminationSequence` (`apps/vscode/src/sdk/command-job-manager.ts:3200-3290`).
The kernel probe's **postcondition** decides: `postcondition === "gone"` ⇒
clean terminal; anything else ⇒ `terminalState = "containment_failed"`
(`3224-3236`). It emits `containment_failure_classified`
(`3252-3267`, via `background-job-liveness-authority.ts:413`) and
`command_job_containment_failed` (`command-job-manager.ts:770`). The
**coordinator** then classifies it for the turn authority through the shared
owner-scoped helper `unresolvedContainmentFailuresForOwner`
(`sdk-session-event-coordinator.ts:1281-1342`), which **fails closed** for an
unknown owner.

**Q4 — Which containment predicate failed?**
The postcondition probe returned one of `alive` / `eperm` / `unknown`, or the
PGID was unset (`pgid_unset`) — `command-job-manager.ts:3206-3213`, `3228-3236`.
The structured reason is `substrate_alive | substrate_eperm |
substrate_unknown | pgid_unset`.

**Q5 — What does containment failure mean?**
**The process group was never proven reaped.** It does **not** mean
"surviving process" specifically: `alive` = proven alive, `eperm` = could not
signal (permission), `unknown` = **failed observation**. The distinction
matters: `unknown` is an *observation* failure and must not authorise
continuation either (fail closed).

**Q6 — Is the affected job's result consumed, retained, discarded?**
The job is **removed from the manager's active map on BOTH the clean and the
containment-failure path** (documented at
`sdk-session-event-coordinator.ts:1234-1238`, `1724-1740`). Observation
accounting is separate: `getUnconsumedOwnedTerminalResultCount` /
`getUnconsumedOwnedTerminalJobIds`
(`sdk-session-event-coordinator.ts:412-438`, wired at `SdkController.ts:3339-3360`)
track whether the agent consumed the terminal fact. The per-job state map keeps
`"containment_failed"` (`SdkController.ts:3223`).

**Q7 — Who owns progress after `resumable` is committed?**
**Nobody automatically — by design.** At `sdk-session-event-coordinator.ts:1813-1821`
the containment-failure branch **clears** `this.deferredContinuation` (`:1817`)
and commits `resumable` (`:1818`). `resumable` maps to the existing
"Resume Task" affordance (`resumable → BUTTON_CONFIGS.resume_task`). The
deliberate safety posture is: a failed containment must not release
autonomous work (mirrored in the notify path:
`containment_failed → containment_no_wake`).

**Q8 — Is manual resume safer than automatic recovery here?**
**Yes, and the code already says so.** Automatic continuation is authorised
only where existing authorities establish safety (clean containment proven
`gone` ⇒ `command_job_terminal_committed` ⇒ re-drive, `SdkController.ts:7541-7553`).
A containment-**unknown** result authorises neither assuming containment nor
re-running a previously failed command. The gap is not "auto vs manual" — it
is that a *resumable* stop must be **truthful about why** it stopped
(intentional pause vs internal recovery vs containment-blocked), and must not
be indistinguishable from an operator handoff.

**Q9 — One shared upstream seam for both incidents?**
**Yes for the writer, no for the trigger.** Both writers live in the same
production module and the same *turn-termination* authority
(`sdk-session-event-coordinator.ts`: the `done` handler at `4902`+ and the
deferred re-evaluation at `1612`+). But the two incidents differ in the
predicate that decided:
* incident A → `awaiting_followup` via the `done` handler (`6207`) after a
  **false-negative ownership predicate** (`6100-6105`) — *if* incident A was
  committed by the `done` handler. **CORRECTION-01: the historical
  attribution of incident A to the `done` handler (`6207`) versus the
  deferred re-evaluation (`1830`) is UNRESOLVED** (the counter discriminator
  is withdrawn — see R3 above), so this bullet states a CANDIDATE reading,
  not an established one;
* incident B → `resumable` via the deferred re-evaluation (`1818`) after a
  **proven containment failure**.
Shared root cause is therefore **not yet established**; A4 must not claim it
without an ablation showing one mechanism accounts for both.

---

## 3. Discriminators to execute next (W2/W3)

| id | Question | Expected observation if R3/R4 hold |
|---|---|---|
| D1 | Does the `done` handler establish a continuation obligation? | Only in the `outstandingAutonomousWork === true` branch (`6194`) |
| D2 | Is that obligation retained until settlement? | Marker is `deferredContinuation`; cleared at `1817`/`1829` on commit |
| D3 | Does terminal settlement reach the re-drive boundary? | `maybeReevaluateDeferredContinuationOnTerminalSettlement` (`7537`) fires only on `command_job_terminal_committed` |
| D4 | Does the re-drive find the right task/session/epoch? | Identity triple checked at `1620-1644` |
| D5 | Can a runtime abort bypass marker registration? | Yes — if the ownership predicate is false-negative at `6100`. **CORRECTION-01:** the historical A-versus-B attribution that this discriminator supported is UNRESOLVED (see R3); D5 remains valid as a statement about the *current* source, which the RED-A witness exercises for **both** sites (RED-A-01 = `done` handler; RED-A-03 = deferred release). |
| D6 | Does a real user cancellation suppress continuation? | Yes — cancel path writes `resumable` and the straggler guard preserves it (`4986-4987`) |

**W2 RED must therefore target the `done` handler at `6204-6208` with a
still-running owned job that the ownership predicate fails to see**, and must
assert that the task ends with either a valid successor or an explicit
classified failure — never a bare `awaiting_followup` with no marker.

## 4. Diagnostic note (W6)

The `run_abort_requested` origin, the containment predicate value and the
successor-dispatch decision are **already produced** by production seams
(`agent-runtime.ts:8224`, `command-job-manager.ts:3252`,
`SdkController.ts:7537`). No new recorder is required; W6 is limited to
reading those facts at the authority boundary.
