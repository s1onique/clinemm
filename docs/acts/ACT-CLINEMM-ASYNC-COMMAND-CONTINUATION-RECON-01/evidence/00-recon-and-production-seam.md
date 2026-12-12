# ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01 (EAW-01)

## 00 — Reconnaissance and production seam

**Mode:** RECON_AND_CAUSAL_REPRODUCTION
**Subject:** ClineMM asynchronous command continuation
**ENTRY_HEAD:** `a348cf904f80472d236221570b0ac0580942909d`
**INCIDENT_SOURCE_HEAD:** `497eb56204f58101177d9955a90255273ad3f1ef`

---

## 1. Repository identity (W0)

```text
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
BRANCH=main
ENTRY_HEAD=a348cf904f80472d236221570b0ac0580942909d
WORKTREE_STATUS=CLEAN (no tracked or untracked changes at entry)
PROTECTED_STASHES=PRESERVED (stash@{0}: "On main: SEP01-baseline-vscode" — untouched)
INCIDENT_SOURCE_HEAD=497eb56204f58101177d9955a90255273ad3f1ef
INCIDENT_SOURCE_RELATIONSHIP=ANCESTOR (git merge-base --is-ancestor 497eb5620 HEAD => TRUE)
```

The incident source head is **two commits behind** the entry head:

```text
a348cf904  test(clinemm): ACT-CLINEMM-VERIFICATION-RECEIPT-AVAILABILITY-RECON-01 (EQI-01) — focused production-seam characterization witnesses
497eb5620  ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1)   <-- INCIDENT SOURCE HEAD
017ba8aea  ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01)
```

**No unexpected tracked dirt existed.** The worktree was clean at entry and no
`HALT_UNEXPECTED_TRACKED_DIRT` condition applies. The protected stash was not
popped, applied or mutated.

## 2. Incident evidence availability

```text
INCIDENT_ARCHIVE=AVAILABLE
  ~/Downloads/clinemm-incident-manual-incident-mxjqp61u-1-adbhcf.zip
  (88528 bytes; extracted for this ACT to /tmp/eaw01/incident)
EXECUTION_WINDOW_TRANSCRIPT=AVAILABLE
  ~/Downloads/Pasted text(20261212-013650).txt
```

The archive's `build-identity.json` is self-consistent with the operator's
anchor and its provenance is `VERIFIED`:

```json
{
  "provenanceVerification": "VERIFIED",
  "build": {
    "sourceHead": "497eb56204f58101177d9955a90255273ad3f1ef",
    "extensionVersion": "4.1.26-497eb5620",
    "sourceTree": "5cdef846d299cd4977736865c4ba3dacb09c33c9"
  }
}
```

**Independent archive reinspection was performed** — this is not a reliance
on operator-supplied prose.

### 2.1 What the archive does and does not establish

| Claim | Archive status |
|---|---|
| Model requests completed = 140 | **CONFIRMED** — `model_request_start`=140, `model_request_finish`=140 |
| Tool starts = 156 | **CONFIRMED** — `tool_start`=156 (command=121, other=31, search=2, read=2) |
| Tool finishes = 153 | **CONFIRMED** — `tool_finish`=153 |
| Runtime interruption count = 3 | **CONFIRMED** (EAW-01-C1) — 6 `run_abort_requested` records form 3 paired interruption events; see §2.1 |
| The exact internal stopping decision | **NOT OBSERVABLE** — every record carries `stopReason: "unclassified"` and the loop-detector records carry `stopAuthority: "unclassified"`; `evidence-execution-stagnation-decision.jsonl` is **empty (0 records)** |
| Completion/hold phase | **UNOBSERVED** — `summary.json` reports `observedPhase: "UNOBSERVED"`, `completionCommitted: "UNOBSERVED"`, all `hold.*` fields `UNOBSERVED` |
| Overall evidence classification | **CAPTURE_INSUFFICIENT** (the archive's own `summary.json` verdict) |

> **EAW-01-C1 correction (interruption count).** The original EAW-01 document
> recorded the runtime interruption count as **NOT OBSERVABLE — no decisive
> record**. That was wrong: the count **is** observable. The precise
> *stopping decision* remains unobservable, so the archive's own
> `CAPTURE_INSUFFICIENT` verdict for the stopping authority stands
> unchanged. The two claims must not be conflated — see §2.1.

The archive's own `README.txt` states: *"A source that could not be observed is
reported as unavailable. It is never presented as an empty-but-complete
capture."* This ACT honours that discipline.

### 2.1 The interruption classification (EAW-01-C1 correction)

The original EAW-01 document classified the runtime interruption count as
**NOT OBSERVABLE — no decisive record**. That classification was **wrong**.
The count **is** observable; only the precise *stopping decision* is not.

`evidence-model-behavior-trace.jsonl` contains **6 `run_abort_requested`
records**. They are not 6 interruptions — they are **3 paired interruption
events**, each event carrying two abort-request records:

| Event | `loop_detector_escalation` record | `runtime_controlled_stop` record | `runId` | `iteration` | Separation |
|---|---|---|---|---|---|
| 1 | seq 8406 @ 01:05:14.512Z | seq 8410 @ 01:05:16.523Z | `run_rvjou7D9` | 83 | 13 ms |
| 2 | seq 8419 @ 01:16:43.292Z | seq 8423 @ 01:16:45.308Z | `run_vvmljKp-` | 1 | 2 016 ms |
| 3 | seq 8928 @ 01:24:35.815Z | seq 8931 @ 01:24:35.828Z | `run_0J0SrbqJ` | 56 | 13 ms |

Each pair shares one `runId`, one `modelRequestId` and one `iteration`, so
the pair is one interruption event described from two angles — the
loop-detector's escalation view and the runtime hook's controlled-stop
view of the same event.

`evidence-turn-state-writers.jsonl` (8 records) independently corroborates
the count: it contains **3 committed resumable transitions**, one per
epoch, written by `session-event-turn-complete-interrupted-resumable`:

| Epoch | Committed phase | `capturedAt` |
|---|---|---|
| 19 | `resumable` | 1797037584671 (01:06:24.671Z) |
| 20 | `resumable` | 1797038205312 (01:16:45.312Z) |
| 21 | `resumable` | 1797038776539 (01:26:16.539Z) |

The causal ordering is visible: event 2's `runtime_controlled_stop` record
(01:16:45.308Z) precedes the epoch-20 resumable commit (01:16:45.312Z) by
**4 ms**. `evidence-task-header-selector-input.jsonl` (64 records) shows
the phase selection reaching `selectedPhase: "resumable"` (seq 22479,
`selectedSource: "host"`) only at the final record, consistent with the
committed resumable transitions.

**Corrected classification:**

```text
RUNTIME_INTERRUPTION_COUNT       = 3        (OBSERVABLE — 3 paired abort events,
                                              corroborated by 3 committed resumable
                                              transitions across epochs 19/20/21)
LOOP_DETECTOR_ESCALATION_RECORDS  = 3        (OBSERVABLE)
RUNTIME_CONTROLLED_STOP_RECORDS   = 3        (OBSERVABLE)
COMMITTED_RESUMABLE_TRANSITIONS   = 3        (OBSERVABLE)
PRECISE_STOPPING_DECISION         = UNOBSERVABLE
  - every run_abort_requested record carries stopReason = "unclassified"
  - the loop-detector records carry stopAuthority = "unclassified"
  - evidence-execution-stagnation-decision.jsonl is empty (0 records)
ARCHIVE_EVIDENCE_CLASSIFICATION   = CAPTURE_INSUFFICIENT  (unchanged — this is the
                                              archive's own verdict for the stopping
                                              authority, not for the count)
```

**What this correction does NOT establish:** which authority decided each
interruption, and why. The archive records *that* a loop-detector
escalation preceded each runtime controlled stop, but every record's
`stopAuthority` / `stopReason` is `unclassified`, and the dedicated
stagnation-decision stream is empty. The count is established; the causal
attribution is not.

### 2.2 The polling signature IS observable

`evidence-model-behavior-trace.jsonl` (1224 records) and
`evidence-background-job-liveness.jsonl` (34 records) establish the
model-driven polling mechanism directly:

```text
job_active_inserted                        21 distinct background job ids
containment_terminal_state_published       12
job_cancellation_requested                  1
```

Distinct `argumentFingerprint` repetition counts for `tool_category=command`:

```text
15 x fingerprint 0e69e7afd447   (duration 422-847 ms     - fast kubectl status query)
12 x fingerprint 4c32d7c7a151   (duration 448-536 ms     - fast kubectl status query)
10 x fingerprint 10fa6883ec9c   (duration ~2000 ms       - moderate)
10 x fingerprint b1ee081a9e69   (duration 15003-15008 ms - the ~15 s RETURN BOUNDARY)
```

**This is the load-bearing incident observation.** The `b1ee081a9e69`
fingerprint fired **10 times, each consuming ~15 005 ms** — i.e. each
invocation ran to the production initial return boundary and returned
`status=running` without a terminal result. The model then re-issued the
*same* command rather than consuming the outstanding job identity. The
`0e69e7afd447` / `4c32d7c7a151` fingerprints (27 further calls at ~0.5 s)
are the "poll again while it is still pulling" queries.

**The ~15 005 ms duration is the production `DEFAULT_WAIT_BUDGET_MS`**
(`command-job-manager.ts:1108`), not an accident.

## 3. The production command-job seam (W1)

### 3.1 Call-chain table

| Boundary | File and symbol | Input | Output | Authority owner |
|---|---|---|---|---|
| Model tool request | `apps/vscode/src/sdk/vscode-run-commands-tool.ts` — `run_commands` tool | model-supplied command | tool result | Model request |
| Tool validation | `command-status-tool.ts:180` `readStatusInput` (single production input-validation authority for `command_status`) | raw input record | typed `{jobId, waitMs}` | Production validator |
| Work-plane admission | TWL admission (incident: `twl_work_plane_admission_denied` when no item owned the execution quantum) | allocation ownership | admit / deny | TWL authority — **not weakened by this ACT** |
| Command process creation | `command-job-manager.ts:2151` `CommandJobManager.start` | `StartCommandJobOptions` | `StartCommandJobResult` | `CommandJobManager` |
| Command-job registration | `command-job-manager.ts:2566` — `ownerSessionId: context?.sessionId`; `this.active.set` | started job | job id `cmd_*` | `CommandJobManager` |
| Bounded initial observation | `command-job-manager.ts:2157` `effectiveWaitBudgetMs = min(caller, maxWaitBudgetMs, effectiveDeadlineMs)`; `DEFAULT_WAIT_BUDGET_MS = 15_000` (`:1108`) | wait budget | `state: "running"` | `CommandJobManager` |
| Running-result serialization | `vscode-run-commands-tool.ts:2470-2477` — `runningPayload = {status:"running", jobId, elapsedMs, deadlineRemainingMs, outputTruncated, stdout}` | start result | JSON tool result | Tool seam |
| Model-facing tool result | same | running payload | `{status:"running", ...}` | Tool seam |
| Subsequent continuation | `command-status-tool.ts:269` `createCommandStatusTool` -> `:499` `manager.status({jobId, waitMs})` | `{jobId, waitMs}` | terminal or running snapshot | `CommandJobManager.status` |
| Terminal transition | `command-job-manager.ts:3616-3626` — `Promise.race([exitTransitions.get(job.id), timeout])` | wait budget | resolved snapshot | `CommandJobManager` |
| Terminal result ownership | `command-job-manager.ts` terminal map + bounded FIFO eviction | terminal job | retained snapshot | `CommandJobManager` |
| Output collection / receipt production | `command-status-tool.ts` Path B (`resolveObligation`) / Path C (`consumeNonNotifyTerminalObservation`); BCB compact receipt store for evicted heavy output | terminal identity | receipt | `BackgroundNotifyCoordinator` |
| Continuation notification | `background-notify-coordinator.ts` — `consumeTerminal` / `discardQueuedWake` / C10 barrier | terminal publication | wake-driven turn | `BackgroundNotifyCoordinator` |
| Evidence lookup | `command-status-tool.ts` -> manager snapshot, else BCB `consumeTerminalReceipt` | jobId + owner triple | receipt / `evicted_receipt` / `capacity_drop` / `unknown_job` | Coordinator + manager |
| Cleanup / eviction | `command-job-manager.ts:3540-3548` — bounded FIFO eviction of terminal jobs | terminal count > cap | evicted heavy output | `CommandJobManager` |

### 3.2 W1 mandatory questions — answered

| # | Question | Answer | Source |
|---|---|---|---|
| 1 | What component owns the command process? | `CommandJobManager` (supervised subprocess, own process tree) | `command-job-manager.ts:2151` |
| 2 | What component owns the command-job identity? | `CommandJobManager` (`active` map + terminal map); id minted at `start` | `command-job-manager.ts:2180` |
| 3 | What determines the initial tool-return boundary? | The wait budget, clamped DOWN to the manager ceiling and the effective deadline | `command-job-manager.ts:2157` |
| 4 | **Is the ~15 s boundary intentional?** | **YES.** `DEFAULT_WAIT_BUDGET_MS = 15_000` is a named production constant, documented as "Default wait budget for run_commands. The tool call returns control..." | `command-job-manager.ts:1108` |
| 5 | Does a running result terminate only the invocation or also its runtime continuation? | Only the **invocation**. The job keeps running under the manager; the runtime continuation is unaffected. `terminalPromise` resolves later and drives the terminal projection | `vscode-run-commands-tool.ts:1851-1855`; `command-job-manager.ts:1838-1856` |
| 6 | What existing tool/primitive observes an outstanding job? | **`command_status`** (observation-only, read-only by construction) | `command-status-tool.ts:269` |
| 7 | **Can a job be awaited without further inference?** | **YES.** `command_status` with a positive `waitMs` blocks on the manager's terminal transition. Verified executably (EAW-W03) | `command-status-tool.ts:497-499`; `command-job-manager.ts:3616-3626` |
| 8 | Can terminal completion wake a continuation automatically? | **YES** for notify-owned jobs: the BCB Path A wake + C10 barrier; Path B (the await) arbitrates when the wait reaches terminal | `background-notify-coordinator.ts`; `command-status-tool.ts:445-453` |
| 9 | Can the runtime suspend inference while preserving task liveness? | **YES** — the await consumes no model round and the wake-driven turn carries terminal authority | verified EAW-W03/W05 |
| 10 | Who owns command deadlines and cancellation? | `CommandJobManager` (host-authoritative ceiling `DEFAULT_EXECUTION_DEADLINE_MS = 600_000`); `cancel_command` is the mutating path | `command-job-manager.ts:1116`, `:2154` |
| 11 | Where are terminal results retained? | Manager terminal map (bounded FIFO) + BCB compact terminal-receipt store | `command-job-manager.ts:3540-3548` |
| 12 | How are evidence receipts resolved? | `command_status` Path B/C, else BCB `consumeTerminalReceipt` -> `evicted_receipt` / `capacity_drop` / `unknown_job` | `command-status-tool.ts:500-570` |
| 13 | What changes across checkpoint, Resume and TWL reselection? | **NOT FULLY OBSERVABLE from the incumbent seam** — see the deferred obligations in document 02. TWL reselection changes *admission*, not command-job identity; a job whose receipt was evicted becomes `unknown_job` / `evicted_receipt` | `command-status-tool.ts:500-570` |

## 4. The incumbent await primitive already exists (W2)

The `command_status` tool description at `command-status-tool.ts:272-289` is
the model-facing protocol evidence (not UI-rendered text):

> "Inspect or WAIT for the state of a long-running shell command previously
> launched via run_commands. Pass the jobId returned by run_commands. […]
> Optional waitMs (clamped to 30000 ms) makes this call WAIT: it blocks until
> the job reaches a terminal state or the budget elapses, **so you do NOT need
> to poll it repeatedly**. […] If the wait budget elapses while the job is
> still running, the response is state=running. If — and only if — the job was
> launched with notifyOnCompletion […] the response also carries
> notification=pending, meaning a background completion WILL notify you:
> continue with other work rather than re-waiting in a loop."

### 4.1 W2 required comparison

| Surface | Running job identity visible? | Terminal status explicit? | Next operation explained? |
|---|---|---|---|
| Model-facing tool schema | **YES** — `jobId` input documented; `waitMs` documented | **YES** — `state`, `exitCode`, `signal`, `observation`, `notification` are model-facing fields | **YES** — "you do NOT need to poll it repeatedly"; "continue with other work rather than re-waiting in a loop" |
| Model-facing tool result | **YES** — `jobId` on both the running and terminal payloads | **YES** — `state` distinguishes `running`/`exited`/`cancelled`/`deadline_exceeded`/`spawn_failed`/`containment_failed`/`unknown` | **YES** for `command_status`; **PARTIAL** for the `run_commands` running payload (it carries `jobId` but no explicit "use command_status" pointer) |
| Runtime internal representation | **YES** — `CommandJobSnapshot` with `state`, `ownerSessionId`, `deadlineAtMs` | **YES** — `TerminalTransition{becameIdle, jobId, terminalState}` | n/a (internal) |
| Execution-window UI | **YES** — chat row carries the job pill | **YES** — terminal reason pill (`CommandOutputRow.tsx:367`) | **NO** — the UI does not instruct "use command_status" |
| Verification receipt resolver | **YES** — `jobId` is the resolution key | **YES** — `evicted_receipt` / `capacity_drop` distinguish the truthful outcome | **YES** — the tool description states the model MUST re-run to recover evicted output |

### 4.2 W2 classification

```text
EXPLICIT_AWAIT_AVAILABLE                      - YES (command_status + waitMs)
AWAIT_AVAILABLE_BUT_NOT_EXPOSED              - NO (exposed whenever commandJobManager is present)
AWAIT_AVAILABLE_BUT_NOT_ADMISSIBLE           - NO (AOL-01 classifies single_wait as an authorized bounded observation)
RUNNING_RESULT_SEMANTICALLY_CLEAR            - YES for command_status; PARTIAL for the run_commands running payload
MODEL_NONCOMPLIANCE_OBSERVED                 - YES (10 identical ~15 005 ms polls)
CAPTURE_INSUFFICIENT                          - NO for the await capability
```

### 4.3 Tool exposure in the incident build

`vscode-runtime-builder.ts:277-296` exposes `command_status` and
`cancel_command` **whenever a `commandJobManager` is provided**. The gate
`executionMode === "backgroundExec"` was explicitly removed as a stale
filter. The incident's `effective_model_config` records report
`toolCount: 11` on every one of the 140 model requests — a stable tool
count, so the tool set did not change during the incident.

## 5. The decisive historical finding

`ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01)` already repaired exactly
the mechanism this ACT was chartered to evaluate:

```text
cc7e0a591  AAW-01: honor the authoritative bounded wait for notify-owned background jobs
a96b7e2a1  AAW-01: connected authoritative-wait witness (W5) with paired efficiency measurement
98779ba45  AAW-01: W7 independently executable source gates (evidence only, no packaging)
2ef113afa  AAW-01: bounded C1 correction — connected C10 discriminator + truthful records
```

All four are **ancestors of the entry head**, and — decisively — **all four
are ancestors of the incident source head**:

```text
git merge-base --is-ancestor 2ef113afa 497eb5620  =>  TRUE
```

**The bounded-wait repair was already present in the incident build.** The
incident therefore did **not** occur because the capability was missing. The
capability existed, was exposed, was admissible, and was loop-exempt — and
the model used `run_commands` 10 more times at the 15 s boundary instead.

The AAW-01 commit message records the same economic fact from an earlier
workload: *"the historical workload recorded 107 such calls against one
silent 240s command."* EAW-01 reproduces the same mechanism, independently,
against the incident's own archive.

## 6. Existing equivalent work identified (W0)

Equivalent asynchronous-execution work already exists in the repository and
was preserved (not reopened, not re-qualified):

| Work | Disposition |
|---|---|
| `ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01)` | The bounded-wait repair. Ancestor of HEAD and of the incident head. **Conserved.** |
| `ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01)` | The loop-adjudication eligibility authority. **Conserved.** |
| `ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01)` | The reason-reporting variant of the same authority. **Conserved.** |
| `ACT-CLINEMM-EXECUTION-STAGNATION-*` | Stagnation authority. **Not reopened.** |
| `ACT-CLINEMM-VERIFICATION-RECEIPT-AVAILABILITY-RECON-01 (EQI-01)` | Receipt availability. **Not reopened; not absorbed.** |

No new tool, scheduler, runtime state, persistence subsystem or execution
authority was introduced by this ACT.
