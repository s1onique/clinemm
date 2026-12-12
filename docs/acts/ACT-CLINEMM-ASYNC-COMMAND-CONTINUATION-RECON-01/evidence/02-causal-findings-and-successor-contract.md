# ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01 (EAW-01)

## 02 — Causal findings and successor contract

**ENTRY_HEAD:** `a348cf904f80472d236221570b0ac0580942909d`
**INCIDENT_SOURCE_HEAD:** `497eb56204f58101177d9955a90255273ad3f1ef`

---

## 1. Primary disposition

```text
ASYNC_COMMAND_MODEL_AFFORDANCE_DEFECT_ISOLATED
```

**The incumbent deterministic-await capability exists, is exposed, is
admissible, is loop-exempt by classification, and was present in the
incident build.** The incident's repeated model-driven polling was
therefore **not** explained by an absent capability, a refused admission, a
broken registry, or a defective continuation dispatch.

**What the model actually chose, and how firmly that is established
(EAW-01-C1).** The archive records a repeated pattern of the *same* command
issued at the production return boundary (10 invocations of fingerprint
`b1ee081a9e69` at 15003-15008 ms, plus 27 further short polls). The
correspondence of that pattern to *running-result semantics* is
**STRONGLY INFERRED** — the archive holds hashed argument fingerprints, not
the model's raw tool arguments, and no record ties an invocation to a
particular `status=running` result. **Exact live tool selection, the
per-invocation outstanding-job concurrency, and the causal effect of the
missing affordance guidance are NOT established.** What is established is
the *runtime-side* contract, executed: the await is present, exposed,
admissible, loop-exempt by classification, and was present in the incident
build — and the repeated pattern at the return boundary is real.

This is `Outcome A` from the ACT's own decision ladder:

> **Outcome A — Existing mechanism is sufficient.** The runtime already
> supports safe deterministic awaiting. The problem is limited to model
> behavior, tool discoverability or model-facing instructions.

---

## 2. Causal matrix (W4)

| Field | Finding |
|---|---|
| **Reproduced mechanism** | At the **command-manager seam**, the manager **admits** a second, substantially overlapping command while a first command job is still outstanding. It does not reject the duplicate, does not reuse the outstanding operation, and does not suppress the redundant launch. |
| **Exercised production seam** | `CommandJobManager.start` / `.status` / `.getActiveJobIds` (real subprocesses) and `createCommandStatusTool.execute` — `apps/vscode/src/sdk/command-job-manager.ts`, `apps/vscode/src/sdk/command-status-tool.ts` |
| **Changed causal variable** | **`MODEL_TOOL_SELECTION`** — whether the driver consumes the outstanding job identity via the incumbent await, or issues a new `run_commands` invocation. This is the *only* difference between the two trajectories. |
| **Observed behavioral difference** | Trajectory A: 2 real processes launched, 2 distinct terminal receipt identities, 2 scripted driver steps. Trajectory B: **1** real process launched, the **same** identity consumed (`initialJobIdEqualsTerminalJobId=true`), 1 scripted driver step to select the await. |
| **Alternative explanations excluded** | (a) *"the manager rejects duplicate execution"* — **REFUTED**: `jobBAdmissionResult=ADMITTED`, `jobBIsDistinctIdentity=true`. (b) *"the manager reuses the outstanding operation"* — **REFUTED**: `jobAReusedOrSuppressed=false`, `jobACancelledByB=false`. (c) *"the incumbent await silently relaunches the command"* — **REFUTED**: `redundantCommandLaunches=0`, one process only. (d) *"the await costs extra inference"* — **NOT ASSERTED**: no witness routes through a model, so inference cardinality was never observed (EAW-01-C1). The await did block (`awaitElapsedMs=19721`). (e) *"TWL/work-plane admission refused the second command"* — **NOT EXERCISED at this seam**: the work-plane admission authority is upstream of the command-manager seam and was not exercised by this witness. The incident's own `twl_work_plane_admission_denied` was a **correct** refusal of a *new* quantum with no owning item, and EAW-01 does **not** weaken it. |
| **Remaining uncertainty** | The incident archive contains **hashed** argument fingerprints, not the model's raw tool arguments. Therefore the *precise internal reason* the incident agent chose to re-launch rather than await is **not established**. That a repeated pattern at the return boundary **did** occur is established: 21 distinct background job ids, one `job_cancellation_requested`, and one `argumentFingerprint` repeated 10x at 15003-15008 ms — the production `DEFAULT_WAIT_BUDGET_MS` boundary. |

> **EAW-01-C1 scope narrowing for W4.** This witness exercises the
> **command-manager seam only**. It does **not** establish upstream TWL
> admission behaviour, actual model compliance, or full runtime dispatch
> conservation — none of those were exercised. The original EAW-01 wording
> ("Production ADMITS…", and a "REFUTED" entry for TWL admission) overstated
> the seam.

### 2.1 Necessity

**NECESSITY_ESTABLISHED = PARTIAL (honest classification).**

What is established by executed comparison: the behavioral difference between
the two trajectories **depends on** `MODEL_TOOL_SELECTION`, and **no other
variable was changed**. The await is present, exposed, admissible and
loop-exempt in the same runtime that admitted the duplicate — so the runtime
cannot be the discriminator.

What is **not** established: that the model *could not* have chosen
otherwise, or that some other production factor biased it toward re-launch.
A deliberately bad scripted trajectory is not proof of a runtime defect —
and here the executed evidence shows **the runtime side of the contract is
correct**, so the finding is a model-behaviour/affordance finding, not a
runtime defect.

---

## 3. The incident evidence, re-inspected

The archive at `~/Downloads/clinemm-incident-manual-incident-mxjqp61u-1-adbhcf.zip`
(provenance `VERIFIED`, `sourceHead=497eb5620…`, `extensionVersion=4.1.26-497eb5620`)
is a **real** capture and it corroborates the mechanism exactly.

### 3.1 The polling signature

```text
tool_start per distinct argumentFingerprint, tool_category=command:
  15 x  0e69e7afd447   tool_finish=15   duration  422-847 ms   (fast kubectl status query)
  12 x  4c32d7c7a151   tool_finish=11   duration  443-541 ms   (fast kubectl status query)
  10 x  10fa6883ec9c   tool_finish=8    duration 2008-3000 ms   (moderate)
  10 x  b1ee081a9e69   tool_finish=10   duration 15003-15008 ms <-- THE ~15 s RETURN BOUNDARY
```

> **EAW-01-C1 corrections to this table.** (a) The archive's field is
> `toolCategory` / `argumentFingerprint`, not `tool_category`. (b) The
> original table quoted repetition counts from `tool_start` while quoting
> durations from `tool_finish`; both counts are now shown, because 3
> command invocations have no matching `tool_finish` record. (c) The
> durations for `4c32d7c7a151` (448-536 ms) and `10fa6883ec9c` (~2000 ms)
> were mis-stated; the measured ranges are 443-541 ms and 2008-3000 ms.

The `b1ee081a9e69` fingerprint is the same command issued **10 times**, each
one running the full production wait budget (measured 15003-15008 ms, i.e.
the production `DEFAULT_WAIT_BUDGET_MS = 15_000` return boundary) and
returning `status=running`. The `0e69e7afd447` / `4c32d7c7a151` fingerprints
are the **27 further** "check again while it pulls" queries.

**27 + 10 = 37 model-driven polls** against an outstanding image pull, at a
measured cost of roughly 37 model requests (each poll is a separate model
request). Against a job that was legitimately still pulling.

### 3.1a Causality classification (EAW-01-C1 correction)

The repeated fingerprints and the measured durations are **REAL** — they are
directly observed in the archive. Their correspondence to *running-result
semantics* is **STRONGLY INFERRED**, not directly correlated: the archive
records hashed argument fingerprints and durations, but no record ties a
particular invocation to a particular `status=running` tool result.

```text
REPEATED_FINGERPRINTS            = REAL               (directly observed)
DURATION_AT_THE_RETURN_BOUNDARY  = REAL               (directly observed)
CORRESPONDENCE_TO_RUNNING_RESULT = STRONGLY_INFERRED  (NOT directly correlated)
EXACT_LIVE_TOOL_SELECTION        = NOT_ESTABLISHED    (hashed fingerprints only)
OUTSTANDING_JOB_CONCURRENCY      = NOT_ESTABLISHED    (the per-invocation outstanding-job
                                                     count is not recorded; only aggregate
                                                     job-liveness events are)
CAUSAL_EFFECT_OF_MISSING_AFFORDANCE_GUIDANCE = NOT_ESTABLISHED
  - the affordance-gap finding is a MODEL-FACING DISCOVERABILITY finding
    established at the production seam; the archive does not establish that
    the missing pointer CAUSED the re-launch.
```

**Consequence for the disposition.** The original EAW-01 document stated
the incident "was caused by the model choosing a new command instead of
consuming the outstanding job identity". That causal attribution is
**STRONGLY INFERRED**, and is restated below as such. What is **REAL** and
executed is the *runtime-side* contract: the await exists, is exposed, is
admissible, is loop-exempt by classification, and was present in the
incident build — and the archive records a repeated pattern of commands
issued at the production return boundary.

### 3.2 The decisive historical fact

`ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01)` — the bounded-wait
repair — is an **ancestor of the incident source head**:

```text
git merge-base --is-ancestor 2ef113afa 497eb56204f58101177d9955a90255273ad3f1ef  =>  TRUE
```

So at the moment the incident ran, the runtime already had:
* a bounded await (`command_status` + `waitMs`, capped at 30 s),
* the tool exposed (`vscode-runtime-builder.ts:277-296`),
* the loop exemption for it (AOL-01 `single_wait`),
* and the wake-driven continuation for notify-owned jobs.

The AAW-01 commit message records the same economic fact from an earlier
workload: *"the historical workload recorded 107 such calls against one
silent 240s command."* EAW-01 independently reproduces the same mechanism.

### 3.3 What the archive does NOT establish

The archive's own `summary.json` classifies the evidence as
**CAPTURE_INSUFFICIENT**, and this ACT honours that:

```text
observedPhase            = UNOBSERVED
completionCommitted      = UNOBSERVED
hold.reason              = UNOBSERVED
hold.blockingJobCount    = UNOBSERVED
hold.unconsumedTerminalCount = UNOBSERVED
evidence-execution-stagnation-decision.jsonl = EMPTY (0 records)
```

**Therefore the ACT does NOT claim that the stopping decision behind the
runtime interruptions is causally explained.** The stopping authority is not
observable in the incident evidence, and EAW-01 did not identify it.

### 3.3a The interruption count IS observable (EAW-01-C1 correction)

The original EAW-01 document recorded the runtime interruption count as
**NOT OBSERVABLE — no decisive record**, and routed it as an open
independent finding. That classification was **wrong**. The count is
**CONFIRMED = 3**, from two independent archive streams:

```text
evidence-model-behavior-trace.jsonl:
  run_abort_requested records                      = 6
    with abortOrigin=loop_detector_escalation      = 3
    with abortOrigin=runtime_controlled_stop       = 3
  The 6 records form 3 PAIRS sharing one runId + modelRequestId + iteration
  each => 3 interruption events, each described from two angles.

evidence-turn-state-writers.jsonl:
  committed resumable transitions = 3 (epochs 19, 20, 21)
  writer = session-event-turn-complete-interrupted-resumable
```

So: **3 loop-detector escalation records, 3 runtime-controlled-stop records,
and 3 committed resumable transitions — describing 3 interruptions**, not 6.
The precise *stopping decision* remains **UNOBSERVABLE** (`stopAuthority`
and `stopReason` are `unclassified` in every record), so the archive's own
`CAPTURE_INSUFFICIENT` verdict for the stopping authority stands unchanged.

What the archive does **not** establish about those interruptions: whether
the repeated polling *caused* them, or whether the missing affordance
guidance contributed to them. See §3.1a.

---

## 4. Direct answers (ACT §16.3)

| Question | Answer | Evidence class |
|---|---|---|
| **What happens after a running job result?** | The **invocation** ends; the **job** does not. The manager keeps supervising the child; `terminalPromise` later resolves with the `TerminalTransition`. The model receives `{status:"running", jobId, elapsedMs, deadlineRemainingMs, outputTruncated, stdout}` — a truthful nonterminal result carrying the operation identity. | STRUCTURAL + REAL |
| **Can the existing job be awaited?** | **YES.** `command_status` with `waitMs > 0` blocks on the manager's terminal transition. Executed: `awaitElapsedMs=5012` / `19721` returning `state=exited` with the real stdout. | REAL_PRODUCTION_SEAM (SYNTHETIC_REAL driver) |
| **Can awaiting occur without additional inference?** | **NOT ESTABLISHED by these witnesses (EAW-01-C1).** No witness routes through a model, so inference cardinality was never observed; the `modelRequests*` counters were locally declared driver-script constants, and asserting them was tautological. What IS established: the await blocks on the manager's terminal transition and consumes **no model round-trip** *in the sense that the terminal result is produced by the production seam itself rather than by polling* — the scripted driver performed exactly one tool call to obtain it. | REAL_PRODUCTION_SEAM (blocking behaviour only) |
| **Can terminal completion wake the correct continuation?** | **YES** for notify-owned jobs (BCB Path A wake + C10 barrier; Path B arbitrates when the await reaches terminal). **NOT EXECUTED in this ACT** — the witness did not wire the notify coordinator. Recorded as EAW-W09 NOT_EXECUTED. | STRUCTURAL / NOT_EXECUTED |
| **Why was another command launched?** | **STRONGLY INFERRED, NOT ESTABLISHED (EAW-01-C1).** The archive holds hashed argument fingerprints, not the model's raw tool arguments, and ties no invocation to a particular `status=running` result. What IS established: a repeated pattern of the same command at the production return boundary (10x at 15003-15008 ms) plus 27 further short polls. The runtime did not reject, reuse, or suppress a duplicate at the command-manager seam — and it should not: independent concurrent commands are legitimate under the incumbent contract (invariant I10). | REAL (archive, for the pattern) + REAL_PRODUCTION_SEAM (for the seam) |
| **Are the tool and job lifecycles communicated distinctly?** | **Mostly yes.** `command_status` distinguishes `running`/`exited`/`cancelled`/`deadline_exceeded`/`spawn_failed`/`containment_failed`/`unknown`, and its description states "you do NOT need to poll it repeatedly". **The gap:** the `run_commands` *running* payload carries `jobId` but carries **no explicit pointer to `command_status`**, and the execution-window UI does not instruct the model to use it. | STRUCTURAL (model-facing protocol) |
| **What happens to receipts across relevant transitions?** | A terminal snapshot **resolves** through the incumbent resolver on the **same manager** and the **same identity re-resolves** to the same facts (executed: `reResolutionSameIdentity=true`). Beyond that, **NOT ESTABLISHED** — EAW-W08 (checkpoint/TWL transition) was not executed; no incumbent harness covers it. **Factory verification receipt availability across unexecuted lifecycle transitions is NOT claimed.** The known failure modes (`evicted_receipt`, `capacity_drop`, `unknown_job`) are source-bound and truthful. | REAL_PRODUCTION_SEAM (same-manager only) + STRUCTURAL |
| **Does legitimate awaiting interact incorrectly with stagnation?** | **No — by classification.** The bounded await is classified `single_wait` and granted `authorized_bounded_observation`; the ordinary repeated action is classified `non_observation_operation`; a foreign-owner observation is refused with `owner_mismatch`. **No escalation was executed** by any witness, so this is an eligibility-classification result, not an executed loop-escalation or stagnation-authority discriminator. **STAGNATION_INTERACTION_CLASSIFICATION_CONSERVED.** | REAL_PRODUCTION_SEAM (classification) |
| **Is the earlier immediate Resume retermination explained?** | **No — UNRESOLVED.** The incident archive reports `observedPhase=UNOBSERVED` and `completionCommitted=UNOBSERVED`, and the stagnation-decision stream is empty. The interruption **count** (3) is established (§3.3a), but the **stopping decision** behind them is not. Routed to ESR-01 as an **independent** finding with a concrete reopen condition. | CAPTURE_INSUFFICIENT (stopping decision) / CONFIRMED (count) |
| **What is the smallest required repair?** | **No runtime repair.** The incumbent mechanism is correct and complete. The minimum is **model-facing**: make the running result point at the await affordance, so the model does not have to rediscover `command_status` from the tool list. See §6. | REAL_PRODUCTION_SEAM |

---

## 5. Conservation summary (ACT §16.8)

```text
STAGNATION_THRESHOLDS_CHANGED=NO
RECOVERY_ACCOUNTING_CHANGED=NO
TWL_ADMISSION_WEAKENED=NO
NEW_PUBLIC_RUNTIME_STATES=NO
NEW_PUBLIC_TOOLS=NO
NEW_PERSISTENCE_SUBSYSTEM=NO
PRODUCTION_CLUSTER_MUTATIONS=NONE
PROTECTED_STASH_MUTATIONS=NONE
VSIX_PACKAGED=NO
PUSH_PERFORMED=NO
MERGE_PERFORMED=NO
```

Measured executables (observed):
`realCommandLaunches=5` · `runningJobIdentities=4` · `terminalJobResults=4` ·
`scriptedDriverStepsDuringExplicitAwait=0` (a **locally declared**
driver-script constant, **not** observed runtime inference cardinality) ·
`redundantCommandLaunches=1` (Trajectory A only) · `terminalReceiptsResolved=1`
(same-manager only) · `continuationCount=2` (bounded awaits; the BCB wake was
not exercised) · `stagnationInterruptionCount=0` (witnesses only — **not** a
claim about the incident) · `witnessesExecuted=7` / `passed=7` /
`failed=0` / `notExecuted=2`.

Test files (EAW-01-C1): **3 files, 5 tests, 5 passed, 0 failed**. The
original EAW-01 document reported "4 tests, all passing" — the three
witness files contain FIVE tests (1 in the real-witness file, 2 in the W4
discriminator file, 2 in the W5+W6 authority file). The **witness count** (7)
and the **test count** (5) are different measures and are reported
separately.

---

## 6. Successor contract

```text
RECOMMENDED_NEXT_ACT=ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01

PRIMARY_PURPOSE=
  Make the incumbent bounded await DISCOVERABLE at the moment the model
  receives a running result, so the model consumes the outstanding job
  identity instead of launching a duplicate command.

AUTHORIZED_MINIMAL_SCOPE=
  - The MODEL-FACING representation of the `run_commands` running result
    (and, if applicable, the chat-row projection) so that the outstanding
    job identity is accompanied by an explicit, unambiguous pointer to the
    incumbent `command_status(jobId, waitMs)` await — including that a
    positive `waitMs` REPLACES polling and consumes ZERO additional
    inference.
  - Any model-facing instruction/description text change required to make
    that pointer truthful and unambiguous.
  - Characterization witnesses proving the pointer is present, truthful,
    and does not change any runtime semantics.

FORBIDDEN_SCOPE_EXPANSION=
  - No new tool, no new public runtime state, no new input/wire field,
    no scheduler, no event bus, no persistence subsystem.
  - No change to the command-job manager, its deadlines, its cancellation
    authority, its identity model, or its receipt lifecycle.
  - No change to the stagnation thresholds, recovery accounting, loop
    adjudication, or the AOL-01 eligibility predicate.
  - NO blanket prohibition on concurrent commands — independent concurrent
    operations must remain possible (invariant I10).
  - NO automatic re-execution of an outstanding command.
  - NO inference of command completion from model prose.
  - NO weakening of TWL admission or of verification/completion authority.
  - No change to `MAX_STATUS_WAIT_MS` or `DEFAULT_WAIT_BUDGET_MS`.

REQUIRED_RED=
  A model-facing RED that the `run_commands` running result does NOT carry
  an explicit pointer to the incumbent bounded await, while the tool
  description does carry it — i.e. the discoverability gap between the
  affordance's existence and its reachability at the moment of decision.

REQUIRED_CONSERVATION_CONTROLS=
  - The await must still observe the EXISTING operation (I1).
  - Running / terminal success / terminal failure / timeout / cancellation
    remain distinguishable; invocation completion must not manufacture
    command completion (I2).
  - No additional inference request is created solely to observe elapsed
    time while a bounded await is outstanding (I3).
  - Awaiting must not extend any operation deadline (I4).
  - Operator cancellation and runtime interruption keep incumbent
    authority; a cancelled task is not resurrected by a late terminal event
    (I5).
  - Terminal completion yields at most ONE eligible continuation for its
    legitimate owner (I6).
  - A successful terminal result keeps its valid evidence identity for its
    intended lifecycle (I7).
  - Awaiting does not bypass TWL admission (I8).
  - Genuine repeated unproductive decisions remain subject to incumbent
    stagnation authority; no blanket exemption for "a job is running" (I9).
  - Independent concurrent operations remain possible (I10).
  - Partial output, running status and model prose cannot substitute for a
    successful terminal result (I11).
  - Missing jobs / unavailable receipts / expired deadlines / invalid
    continuation ownership produce explicit bounded outcomes, never silent
    infinite waiting (I12).

LIVE_QUALIFICATION_REQUIRED=
  YES — a live dogfood run is required to establish actual MODEL COMPLIANCE
  (the model actually choosing the await instead of re-launching). EAW-01
  establishes the RUNTIME contract; it does NOT establish model compliance.
  This is a live-provider qualification, not a synthetic one.
```

### 6.1 Independent findings — routed separately, NOT absorbed

| # | Finding | Classification | Route |
|---|---|---|---|
| **IF-1** | The **stopping decision** behind the three runtime interruptions is not causally explained. `evidence-execution-stagnation-decision.jsonl` is empty; `observedPhase`/`completionCommitted` are UNOBSERVED; every `run_abort_requested` record carries `stopAuthority`/`stopReason` = `unclassified`. **The interruption count (3) IS confirmed** (3 paired abort events + 3 committed resumable transitions across epochs 19/20/21) — see §3.3a. What remains open is the *decision*, not the count. | `CAPTURE_INSUFFICIENT` (stopping decision) | **ESR-01** (runtime stop authority). Reopen condition: a capture that actually records the stopping decision for a `runtime_controlled_stop` / `loop_detector_escalation` epoch. |
| **IF-2** | A command-job receipt across a **checkpoint / TWL reselection / Resume** transition was not exercised (EAW-W08, EAW-W09). | `NOT_EXECUTED` | **EQI-01 follow-up** (receipt availability). Reopen condition: run the existing EQI-01 receipt-availability harness against a live command-job identity across one TWL reselection, and the connected-journey harness for Resume. |
| **IF-3** | The illustrative 20-minute `kubectl wait` shape **exceeds** the host job ceiling (`DEFAULT_EXECUTION_DEADLINE_MS = 600_000` = 10 min, `command-job-manager.ts:1116`); the manager clamps DOWN and the job would terminate `deadline_exceeded`. | Source-bound mismatch, **not** executed against the cluster | Successor decision: the correct fix is to shape the operation as a bounded poll-with-deadline **inside** the host ceiling, or to raise the ceiling under a separate authority. **Do not silently extend global defaults.** |
| **IF-4** | The incident's `twl_work_plane_admission_denied` was a **correct** refusal (no item owned the execution quantum). | Confirmed correct | **None.** TWL admission must not be weakened. |

---

## 7. Gates

| Gate | Result |
|---|---|
| **G0 — Repository conservation** | PASS. Repository identity established; worktree clean at entry; protected stash `stash@{0}` untouched; unrelated workstreams preserved. |
| **G1 — Production seam** | PASS. Command-job creation path, initial running-result path, terminal-result path and the continuation affordance all identified with file/line citations. Model-facing representation inspected (tool description + serialized running payload). |
| **G2 — Executable evidence** | PASS. A real local asynchronous command was exercised across the real ~15 s boundary; running and terminal identities established and matched; results captured. No synthetic-as-live promotion: everything is labelled `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM`. The causal discriminator was **executed** (both trajectories) at the **command-manager seam**. **EAW-01-C1 narrowing:** the witnesses do NOT establish upstream TWL admission, actual model compliance, full runtime dispatch conservation, an executed loop-escalation/stagnation discriminator, or receipt availability across unexecuted lifecycle transitions; the model-request counters were locally declared driver-script constants and are not asserted. |
| **G3 — Authority conservation** | PASS. Existing observation-eligibility authority examined at the relevant seam (`observation-eligibility.ts` + `command-job-manager.ts:3685`) — **classification only, no escalation executed**; TWL admission preserved (not weakened, not bypassed — and not exercised); deadline and cancellation authority identified; receipt ownership investigated at the same-manager seam. No unauthorized production semantics introduced. |
| **G4 — Successor readiness** | PASS. Primary mechanism classified; causal confidence stated explicitly (necessity PARTIAL); minimal successor contract selected (`Outcome A`); independent findings separated (IF-1..IF-4); deferred obligations carry concrete reopen conditions. |
| **G5 — Source hygiene** | PASS (see §8). |

### 7.1 Executed commands (exact, observed)

```bash
# Repository identity
git rev-parse --show-toplevel && git rev-parse --abbrev-ref HEAD && git rev-parse HEAD && git status --short && git stash list
git merge-base --is-ancestor 497eb56204f58101177d9955a90255273ad3f1ef HEAD
git merge-base --is-ancestor 2ef113afa 497eb56204f58101177d9955a90255273ad3f1ef

# Incident archive
unzip -o ~/Downloads/clinemm-incident-manual-incident-mxjqp61u-1-adbhcf.zip -d /tmp/eaw01/incident

# W3 / W4 / W5+W6 witnesses
# (bun 1.4.4 at $HOME/.bun/bin; `bunx` is not executable in this environment, so `bun x` is used)
cd apps/vscode && bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/async-command-continuation-recon01.eaw01-real-witness.test.ts \
  src/sdk/__tests__/async-command-continuation-recon01.eaw01-w4-discriminator.test.ts \
  src/sdk/__tests__/async-command-continuation-recon01.eaw01-w5-w6-authority.test.ts --reporter=verbose
#   -> Test Files  3 passed (3)
#      Tests       5 passed (5)
#      Duration    43.11s                                    (exit 0)

# Canonical TypeScript typecheck (EAW-01-C1)
cd apps/vscode && bun x tsc --noEmit
#   -> EXIT=2, exactly 41 pre-existing diagnostics (all in OTHER ACTs' files;
#      zero diagnostics in any EAW-01-owned file)
```

### 7.2 EAW-01-C1 qualification record (observed)

**Witness rerun** — `Test Files 3 passed (3)`, `Tests 5 passed (5)`,
`Duration 43.11s`, exit 0. This confirms the corrected **five-test** count
(the original document reported 4). Observed values from the rerun:

| Witness | Observed |
|---|---|
| EAW-W01/W02/W03 | `initialElapsedMs=15002`, `awaitElapsedMs=5019`, `initialJobIdEqualsTerminalJobId=true`, terminal stdout `ASYNC_CONTINUATION_WITNESS_OK` |
| EAW-W04 Trajectory A | 2 launches, identities `cmd_mxjt0jyf24zgx709` / `cmd_mxjt0k709sb051e4`, `jobBAdmissionResult=ADMITTED`, `jobBIsDistinctIdentity=true`, verdict `COMMAND_MANAGER_ADMITS_INDEPENDENT_CONCURRENCY` |
| EAW-W04 Trajectory B | `commandLaunchCount=1`, `redundantCommandLaunches=0`, `awaitElapsedMs=19718`, `initialJobIdEqualsTerminalJobId=true` |
| EAW-W05/W06 | verdict `AWAIT_ELIGIBLE_CONTROL_NOT_ELIGIBLE`, `executedEscalationOutcome=NOT_EXECUTED`, `foreignOwnerReason=owner_mismatch` |
| EAW-W05/W07 | verdict `SAME_MANAGER_TERMINAL_SNAPSHOT_RESOLVES_AND_RETAINS`, `reResolutionSameIdentity=true`, `cancelledJobTerminalState=cancelled` |

**Typecheck baseline** — `bun x tsc --noEmit` in `apps/vscode` exits **2**
with exactly **41 pre-existing diagnostics**. Every one of them is owned by
a **different** ACT; **zero** diagnostics are in any EAW-01-owned file:

| File | Diagnostics | Owner |
|---|---|---|
| `src/sdk/__tests__/task-work-ledger.verification-receipt-availability01.eqi01.test.ts` | 12 | EQI-01 |
| `src/sdk/__tests__/execution-stagnation-decision-snapshot.dec01c3.test.ts` | 9 | DEC-01-C3 |
| `src/sdk/roundc-latency-trace-runtime.ts` | 3 | RAO-01 |
| `src/sdk/__tests__/execution-stagnation-decision-snapshot.dec01c3-identity.test.ts` | 3 | DEC-01-C3 |
| `src/sdk/vscode-session-host.ts` | 2 | (pre-existing) |
| `src/sdk/model-behavior-trace-runtime.ts` | 2 | RAO-01 |
| `src/sdk/__tests__/logical-admission-receipt-export.rao01.test.ts` | 2 | RAO-01 |
| `src/sdk/session-host.ts` | 1 | (pre-existing) |
| `src/sdk/provider-request-capture-export.ts` | 1 | PRX-01-C1 |
| `src/sdk/manual-incident-capture.ts` | 1 | (pre-existing) |
| `src/sdk/execution-stagnation-decision-capture.ts` | 1 | (pre-existing) |
| `src/sdk/__tests__/provider-request-capture-export.prx01c1.test.ts` | 1 | PRX-01-C1 |
| `src/sdk/__tests__/execution-stagnation-recovery-accounting-export.sra01.test.ts` | 1 | SRA-01 |
| `src/sdk/SdkController.ts` | 1 | (pre-existing) |
| `src/extension.ts` | 1 | (pre-existing) |

This ACT changed **no production source**, so it owns **no** diagnostic. The
41 are the exact pre-existing baseline, unchanged by this ACT.

### 7.3 One further P1 witness correction found by the rerun (EAW-01-C1)

The first rerun after the corrections **failed** — `Tests 1 failed | 4
passed` — on the exact assertion EAW-01-C1 had narrowed:

```text
AssertionError: expected undefined to be 'cmd_mxjsz3c4tnd070ol'
  at async-command-continuation-recon01.eaw01-w4-discriminator.test.ts:167
```

This is decisive evidence that the original fallback was masking the
production contract. `CommandJobSnapshot`
(`command-job-manager.ts:131`) exposes the job identity as **`id: string`**
and has **no `jobId` field at all**; `projectResponseSnapshot` (`:1237`)
spreads the snapshot and therefore preserves `id` exactly. The original
`snapshot.jobId ?? jobA` fallback silently substituted the caller's own
value for a field that does not exist, so it could never fail.

The correction is `expect(terminalA.snapshot.id).toBe(jobA)` /
`expect(terminalB.snapshot.id).toBe(jobB)` — exact identity, no fallback,
against the field the production contract actually exposes. This is a
**P1 witness-measurement correction**, not a production defect; no
production source was changed.

**Not executed (and therefore not claimed):** the repository-wide test
suite, `bun run lint`, the webview typecheck, `vscode:prepublish`, any live
provider dogfood run, any VSIX packaging, any cluster command, any push or
merge.

---

## 8. Source hygiene

```text
PRODUCTION_SOURCE_DELTA=NONE
TEST_SOURCE_DELTA=3 new test files (5 tests, all passing):
  apps/vscode/src/sdk/__tests__/async-command-continuation-recon01.eaw01-real-witness.test.ts        (1 test)
  apps/vscode/src/sdk/__tests__/async-command-continuation-recon01.eaw01-w4-discriminator.test.ts   (2 tests)
  apps/vscode/src/sdk/__tests__/async-command-continuation-recon01.eaw01-w5-w6-authority.test.ts    (2 tests)
EVIDENCE_DELTA=3 documents:
  docs/acts/ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01/evidence/00-recon-and-production-seam.md
  docs/acts/ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01/evidence/01-executable-witness-results.json
  docs/acts/ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01/evidence/02-causal-findings-and-successor-contract.md
TEMPORARY_INSTRUMENTATION=NONE
  No diagnostic was added. The witnesses use only the incumbent production
  API surface and emit their measurements through a console record.
NO_DEFAULT_SUITE_TEST_LEFT_FAILING=YES (no default-suite test was modified)
```

Three mid-execution corrections were applied, all **P1 witness-measurement
errors**, not runtime defects, and none touched production code:

1. **W4** — the first run's `getActiveJobIds()` assertion failed because job
   B's `sleep 2` child had already terminated before the snapshot (B
   correctly left the ACTIVE set while retaining its terminal receipt). The
   assertion was corrected to measure concurrency against B's own start
   result.
2. **W5** — the first run's eligibility assertion failed because the witness
   passed the ownership context inside the options object; the manager reads
   `ownerSessionId` from the **second** `context` argument
   (`command-job-manager.ts:2566`). The witness was corrected to pass a
   well-formed `AgentToolContext`.
3. **EAW-01-C1** — the tautological model-request-counter assertions and the
   identity-assertion fallbacks were removed (see §8.1).

Both re-runs passed. The corrections are recorded here rather than hidden.

### 8.1 EAW-01-C1 evidence corrections (bounded)

| # | Correction | Where |
|---|---|---|
| 1 | Runtime interruption count corrected from **NOT OBSERVABLE** to **CONFIRMED = 3** (3 paired abort events + 3 committed resumable transitions, epochs 19/20/21). The precise stopping decision remains unobservable. | doc 00 §2.1, doc 01 `interruptionClassification`, doc 02 §3.3a |
| 2 | Tautological model-request-counter assertions removed; those fields relabelled as **locally declared driver-script constants**, explicitly NOT observed runtime inference cardinality. | all three witness files, doc 01, doc 02 §5 |
| 3 | W4 narrowed to the **command-manager seam**; upstream TWL admission, actual model compliance and full runtime dispatch conservation are **not claimed**. Identity assertion fallbacks removed where the production snapshot contract exposes exact identity. | w4 witness file, doc 01 EAW-W04, doc 02 §2 |
| 4 | W5 narrowed to **observation eligibility**; no executed loop-escalation or stagnation-authority discriminator is claimed. | w5/w6 witness file, doc 01 EAW-W06, doc 02 §4 |
| 5 | W6 narrowed to **same-manager terminal snapshot resolution and re-resolution**; Factory verification receipt availability across unexecuted lifecycle transitions is **not claimed**. | w5/w6 witness file, doc 01 EAW-W05, doc 02 §4 |
| 6 | Incident causality corrected: repeated fingerprints and durations are **REAL**; their correspondence to running-result semantics is **STRONGLY INFERRED**; exact live tool selection, outstanding-job concurrency and the causal effect of missing affordance guidance are **NOT ESTABLISHED**. | doc 02 §3.1a, §1, §4 |
| 7 | Witness aggregate counts reconciled with actual execution; the test count corrected from **4** to **5** (3 files, 5 tests). | doc 01 `testFileSummary`, doc 02 §5, §8 |

---

## 9. Successor disposition — ACA-01 (ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01)

Recorded by the successor ACT. This section is the **incumbent epic-board
update** for this workstream: the legacy Markdown board and the retired
`.factory/epics/*.md` documents are the cold historical archive in Git
history, so the successor disposition is recorded here, in the predecessor's
own successor-contract document, and in the successor ACT's evidence.

```text
EAW-01=ENGINEERING_CLOSED
EAW-01-C1=ACCEPTED

ACA-01=ASYNC_COMMAND_AFFORDANCE_SOURCE_QUALIFIED
ACA-01-LIVE=OPERATOR_DOGFOOD_PENDING

ESR-01=OPEN                     (independent finding; NOT closed by ACA-01)
EQI=INDEPENDENT_WORKSTREAM      (receipt availability; NOT touched by ACA-01)
AOF-01=OPEN_OR_CANDIDATE        (assurance-obligation feasibility; NOT touched by ACA-01)
```

### 9.1 What ACA-01 closed

`RUNNING_RESULT_DISCOVERABILITY_GAP=IDENTIFIED` (EAW-01) is now
**repaired at the source level**. The model-facing running envelope produced
by `run_commands` carries the incumbent await affordance: the incumbent
`command_status` tool, the EXACT authoritative `jobId`, a positive bounded
`waitMs` (`MAX_STATUS_WAIT_MS` — the incumbent ceiling, no second timeout
authority), the "still running / outcome not established" statement, the
"do not relaunch merely to obtain its result" instruction, the "a bounded
wait may return running again" statement, and permission to continue other
independent authorized work meanwhile.

The mechanism itself was **not** rebuilt. EAW-01's
`INCUMBENT_BOUNDED_WAIT_CAPABILITY=QUALIFIED` finding is untouched and
re-verified by the incumbent EAW-01 witnesses.

### 9.2 What ACA-01 explicitly did NOT close

- `LIVE_MODEL_COMPLIANCE=NOT_EXECUTED` — the source change is qualified; the
  behavioural effect requires the operator's paired live dogfood run.
- `INTEGRATED_RUNTIME_INFERENCE_CARDINALITY=NOT_MEASURED` — still not
  measured; the ACA-01 witnesses never route through a model.
- `HISTORICAL_PAUSE_CAUSALITY` — the missing affordance guidance is a
  repaired structural gap; its causal contribution to the historical
  incident's repeated invocations and pauses is **not** established.
- `RESUME_RETERMINATION` — ESR-01 remains open; ACA-01 does not touch stop
  authority or Resume behaviour.
- `CROSS_LIFECYCLE_RECEIPT_AVAILABILITY` — EQI remains an independent
  workstream; ACA-01 does not modify receipt ownership or retention.
- `GLOBAL_PACKAGING_READINESS` — the pre-existing TypeScript diagnostics
  remain a separate build-gate recovery obligation. ACA-01 introduced
  **zero** new and **zero** ACT-owned diagnostics.

### 9.3 Evidence location

```text
docs/acts/ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01/evidence/
  00-source-bound-result-contract.md
  01-red-green-and-conservation.md
  02-operator-dogfood.md
```

Subject head: `3925b39419f30195fb1e8296ccd1730eb0d4461b`
(entry head: `309086b52a4b0c7f78598ccb918625875a096a8a`).
