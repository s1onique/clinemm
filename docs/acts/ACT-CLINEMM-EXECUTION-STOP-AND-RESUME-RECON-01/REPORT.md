# ACT-CLINEMM-EXECUTION-STOP-AND-RESUME-RECON-01 (ESR-01)

Runtime stop authority, resumable-state commitment and immediate Resume retermination.

**Mode:** BOUNDED_RECON_AND_CAUSAL_REPRODUCTION
**Correction:** `ESR-01-C1` — BOUNDED_CAUSAL_WITNESS_CORRECTION (see §6.2)
**Disposition:** `RESUME_STATE_LIFECYCLE_DEFECT_CAUSALLY_QUALIFIED`
**Production repair:** NOT AUTHORIZED by this ACT (successor contract frozen in §8).

---

## 1. Verdict

```text
ACT=ACT-CLINEMM-EXECUTION-STOP-AND-RESUME-RECON-01

VERDICT=RESUME_STATE_LIFECYCLE_DEFECT_CAUSALLY_QUALIFIED

DISPOSITION=RESUME_STATE_LIFECYCLE_DEFECT_CAUSALLY_QUALIFIED

HISTORICAL_STOP_AUTHORITY=loop detector (real LoopDetectionTracker hard escalation) — RECORDED IN THE ARCHIVE

HISTORICAL_STOP_REASON="Detected N consecutive identical calls to <tool>; stopping to
                       avoid a loop." at the INCUMBENT hardThreshold=5

CURRENT_STOP_RESUME_WITNESS=EXECUTED (10/10 pass, exit 0 — ESR-01-C1 corrected file)

IMMEDIATE_RETERMINATION_REPRODUCED=YES  (one post-Resume call, at iteration 1)

ACTUAL_INTERRUPTED_RESUME_RED=REPRODUCED
  (epoch 1 = a GENUINE hard escalation -> AgentResult.finishReason="aborted";
   Resume via the production continue() -> 1 model request, 1 tool start,
   terminal outcome "aborted" at iterations=1)

CAUSAL_DISCRIMINATOR=RESET-SPECIFIC: with the ACTUAL Resume entry point held CONSTANT,
                     the only changed variable is the implicated loop-tracker reset
                     (A appears / B disappears / A' returns, §6.2)

ENTRY_POINT_DEPENDENCE=ESTABLISHED SEPARATELY (run() vs continue(), W4.1/W4.2) —
                       entry-point dependence is NOT reset-specific necessity

NECESSITY_ESTABLISHED=YES (entry-point ablation + restore, §6; reset-specific
                            ablation + restore, §6.2)

PRODUCTION_REPAIR_AUTHORIZED=NO
LIVE_QUALIFICATION=NOT_EXECUTED
```

The emissions the earlier review recorded as `STOP_AUTHORITY_DETAIL=UNCLASSIFIED`
are only HALF the record. Each of the three interruptions is a **pair**: the
`loop_detector_escalation` record carries `stopAuthority: "unclassified"`
(the loop writer declares no authority), and the immediately following
`runtime_controlled_stop` record carries `stopAuthority: "runtime_hook"`.
The historical stop authority is therefore **identified**, not unclassified.

---

## 2. Identity

```text
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
BRANCH=main
ENTRY_HEAD=9bc1a8de1afed73d9075646a2219e71871e67aaa
SUBJECT_HEAD=<recorded in §10>
INCIDENT_SOURCE_HEAD=497eb56204f58101177d9955a90255273ad3f1ef

INCIDENT_ARCHIVE=/Volumes/UserData/Users/chistyakov/Downloads/
                 clinemm-incident-manual-incident-mxjqp61u-1-adbhcf.zip
INCIDENT_ARCHIVE_BYTES=88528
INCIDENT_ARCHIVE_SHA256=3e7fcab0b898aa5ce3e542ffaadb0e71524c80cd0e969f34dc248870c615587e
MANIFEST_INTEGRITY=selfExcluded=true, memberCount=32,
                   selfDigestPublishedOutOfBand=true  (archive NOT modified)
ARCHIVE_BUILD_PROVENANCE=provenanceVerification=VERIFIED
ARCHIVE_EXTENSION_VERSION=4.1.26-497eb5620

WORKTREE_STATUS=clean at entry (no unexpected tracked dirt)
PRODUCTION_SOURCE_DELTA=NONE
TEST_SOURCE_DELTA=+1 file (sdk/packages/core/src/runtime/orchestration/
                  session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts)
EVIDENCE_DELTA=this document
PROTECTED_STASH_STATUS=stash@{0} "On main: SEP01-baseline-vscode" — untouched
```

`BUN_VERSION_OBSERVED=1.3.14` (`/opt/homebrew/bin/bun`). The repository contract
names Bun 1.4.2; the focused suite ran green on the installed binary, so the
variance did not block the witness. Recorded as an environment limitation.


---

## 3. The production stop path (W1, source-bound)

| Boundary | File / symbol | Input | Output | Authority owner | Correlation identity |
|---|---|---|---|---|---|
| Model response carrying a tool call | `AgentRuntime` iteration loop | model stream | `tool-started` event | AgentRuntime | `runId`, `iteration`, `toolCallId` |
| **Loop adjudication** | `SessionRuntime.handleRuntimeEvent` case `"tool-started"` → `inspectLoopForToolCall` (`session-runtime-orchestrator.ts:2263`, `:2792`) | `{toolName, input}` | `inspect()` verdict | `LoopDetectionTracker` (**session-scoped**) | `lastToolName`, `lastToolSignature`, `consecutiveIdenticalCount` |
| Detector decision | `loop-detection.ts` `checkRepeatedToolCall` | `(name, signature)` | `softWarning` / `hardEscalation` | `LoopDetectionConfig` (`soft=3`, `hard=5`) | `consecutiveIdenticalCount` |
| **Stop request** | `session-runtime-orchestrator.ts:2984` `this.activeRuntime?.abort(message, "loop_detector_escalation")` | hard verdict | abort + `run_abort_requested` (`abortOrigin=loop_detector_escalation`, `stopAuthority=unclassified`) | `SessionRuntime` | `runId` |
| Runtime stop acceptance | `AgentRuntime.abort()` → `beforeTool` hook returns `{skip, stop, reason}` → `applyStopControl(control, "runtime_hook")` (`agent-runtime.ts:9538`) | hook control | `ControlledStopError` + `run_abort_requested` (`abortOrigin=runtime_controlled_stop`, `stopAuthority=runtime_hook`) | `AgentRuntime` | `runId`, `modelRequestId`, `iteration` |
| Run terminal outcome | `AgentRuntime` run loop | `ControlledStopError` | `aborted` result | `AgentRuntime` | `runId` |
| Committed resumable phase | `sdk-task-control-coordinator.ts` / session-event coordinator | interrupted run | `turnPhase = resumable` (writer `session-event-turn-complete-interrupted-resumable`) | controller | `sessionId`, `taskId` |
| UI projection | webview task header | committed phase | Resume affordance | controller | `sessionId` |

### 3.1 Stop arbitration (W1.1)

1. **Owner of the stop decision:** the `LoopDetectionTracker` owns the repetition
   verdict; `SessionRuntime` owns the decision to act on a `hard` verdict.
2. **Multiple producers of the same stop:** yes — two records per interruption,
   because the orchestrator issues a DIRECT abort *and* the runtime's `beforeTool`
   hook returns a stop. They are ONE interruption, not two.
3. **Which reason is accepted when reasons coexist:** the loop reason is the only
   one present in the archive; the `runtime_hook` record's `stopReason` is
   `unclassified` because the hook's reason string is not one of the typed
   stagnation reasons.
4. **Where the original reason is retained:** in the `abortReason` string of the
   `run_abort_requested` observation. The current witness observed
   ``Detected 5 consecutive identical calls to `command_status`; stopping to avoid a loop.``
5. **Can the reason be replaced or lost:** the reason survives; the *authority*
   was previously lost for the loop writer (now recorded as `unclassified`,
   which is explicit rather than absent).
6. **Which reason reaches runtime completion:** the `abortReason` string.
7. **Which reason reaches the controller:** abort origin + reason projection.
8. **Which reason reaches the incident archive:** `abortOrigin`, `stopAuthority`,
   `stopReason` on `run_abort_requested`.
9. **Which component commits resumable state:** the session-event/controller
   boundary — not the runtime, and not the loop detector.
10. **Can a stop event from an earlier execution affect a newer one:** the
    *issued* abort does not cross executions. The **retained counter** does — §5.

---

## 4. Historical incident reconstruction (W2)

Archive facts only; identities are quoted, not inferred, unless marked.

### 4.1 Interruption correlation (W2.1)

| Epoch | Run identity | Iteration at escalation | `loop_detector_escalation` (seq / ts) | `runtime_controlled_stop` (seq / ts) | Stop authority | Stop reason | Tool starts | Tool finishes |
|---|---|---:|---|---|---|---|---:|---:|
| 19 | `run_rvjou7D9` | 83 | 8406 / 01:05:14.512 | 8410 / 01:05:16.523 | `unclassified` → `runtime_hook` | `unclassified` | 99 | 98 |
| **20** | **`run_vvmljKp-`** | **1** | **8419 / 01:16:43.292** | **8423 / 01:16:45.308** | `unclassified` → `runtime_hook` | `unclassified` | **1** | **0** |
| 21 | `run_0J0SrbqJ` | 56 | 8928 / 01:24:35.815 | 8931 / 01:24:35.828 | `unclassified` → `runtime_hook` | `unclassified` | 56 | 55 |

`TASK_ID = SESSION_ID = 1797037013512_94pqq`; `traceId = mbt_821ee6dbf1ee682e7eb3a24c`
for **all three** epochs — one session, three execution epochs. Exactly **six**
`run_abort_requested` records = **three pairs** = three interruptions.

`phase-writers.jsonl` contains exactly two rows:

```text
{"phaseWriter":"controller-epoch-transition-reseed","commitOrigin":"streaming"}
{"phaseWriter":"session-event-turn-complete-interrupted-resumable","commitOrigin":"resumable"}
```

### 4.2 Epoch 20 in full (W2.2) — only NINE records exist

```text
8414 01:16:38.854  effective_model_config   iter 1
8415 01:16:38.859  model_request_start       iter 1
8416 01:16:38.895  model_wire_reasoning      iter 1
8417 01:16:43.265  model_request_finish      iter 1  toolCallCount=1 inputTokens=169641
8419 01:16:43.292  run_abort_requested       iter 1  LOOP_DETECTOR_ESCALATION  <-- 27ms after the response
8420 01:16:43.295  tool_start                iter 1  command, fp=10fa6883…
8421 01:16:45.304  process_observation    (no iter)  REAL_PRODUCTION_SEAM
8422 01:16:45.307  process_observation    (no iter)  REAL_PRODUCTION_SEAM
8423 01:16:45.308  run_abort_requested       iter 1  runtime_controlled_stop / runtime_hook
```

There is **no `tool_finish`** for `call_2g7DRrOAwDdf9yo0EWVwu5N9`: exactly one
observation is dispatched and never completes. The escalation was requested
**before** the tool started.

### 4.3 The decisive identity (W2.2, archive-bound)

The single epoch-20 tool call has argument fingerprint
`10fa6883ec9cca22d3a622f61f39a43a13133f7d874215091acb1b57aecea64d`, category
`command`. In epoch 19 the SAME fingerprint appears **nine** times
(iterations 74,75,76,77, **79,80,81,82,83** — iteration 78 broke the run with an
`other`-category call).

Epoch 19 therefore escalated on the **fifth consecutive** identical call of its
second run of that fingerprint (79→83) — the incumbent `hardThreshold = 5`.
Epoch 20 escalated on its **first** call.

**A counter that starts at zero cannot reach five on one call.** The epoch-20
escalation is arithmetically impossible unless the repetition counter was
carried across the Resume boundary.

Epoch 21 corroborates the mechanism by contrast: its first call carried a
DIFFERENT fingerprint, so the counter restarted, and epoch 21 ran 56 iterations
before escalating on its own five-consecutive run (52→56).

### 4.4 Missing-decision-evidence classification (W2.3)

`evidence-execution-stagnation-decision.jsonl`:

```text
bytes                              = 0
manifest sources[]                 = { file: "evidence-execution-stagnation-decision.jsonl",
                                       status: "unavailable" }
recordCount                        = 0
captureCoverage.inventoryAvailable = true
captureCoverage.omissions          = ONLY bcb_observation_unavailable_capture
```

Classification: **`UNAVAILABLE_FROM_TRACE`** — the archive reports the source as
`unavailable` and explicitly does not present it as an empty-but-complete capture
(README: "A source that could not be observed is reported as unavailable. It is
never presented as an empty-but-complete capture.").

This is NOT the same as `NO_EVENT_PRODUCED`, and ESR-01 does **not** claim the
stagnation authority was silent. It does establish, from source, that the
loop-detector path writes **no** stagnation decision record — so a zero-record
stagnation stream is consistent with a loop-detector stop and is not evidence of
a stagnation adjudication.

### 4.5 W2 dispositions

```text
HISTORICAL_INTERRUPTION_OBSERVED     = YES (archive, 3 pairs)
HISTORICAL_STOP_AUTHORITY_IDENTIFIED = YES (loop detector -> runtime_hook; both recorded)
HISTORICAL_STOP_REASON_IDENTIFIED    = YES at the classification level (loop hard escalation
                                       at threshold 5); the exact pre-Resume counter value is
                                       DEDUCED from the threshold contract
HISTORICAL_RESUME_CAUSE_IDENTIFIED   = STRONGLY_INFERRED from the archive AND REPRODUCED by
                                       execution against the current source
HISTORICAL_CAUSAL_EXPLANATION        = NOT CAPTURE_INSUFFICIENT — the archive was sufficient
```

---

## 5. State-lifetime findings

| State or authority | Owner | Intended lifetime | Actual Resume behavior | Verdict |
|---|---|---|---|---|
| `LoopDetectionTracker.state.consecutiveIdenticalCount` (`lastToolName`, `lastToolSignature`) | `SessionRuntime` — ONE instance per session (`session-runtime-orchestrator.ts:565`, constructed `:894`) | **EXECUTION EPOCH** — it counts *consecutive* repetition within a continuous execution. The incumbent suite already states the intended invariant: "a repetition that spans two runs must be counted from scratch in the second run" (`session-runtime-orchestrator.loop-observation-liveness.ldol01.test.ts` W4-b) | **SURVIVES** `continue()` (the production Resume path) and is **RESET** by `run()` | **DEFECT** — it survives because the boundary fails to replace it, not because it must |
| `trackerAbortInFlight` | `SessionRuntime` | runtime instance / run | reset at the start of every run (`:1519`) | correct |
| `LoopDetectionConfig` (`soft=3`, `hard=5`) | configuration | task-global policy | unchanged across Resume | correct — RESTRAINT MAINTAINED |
| Operator Stop (`abort(reason, "explicit_abort_request")`) | operator | task-global | unaffected, not reset by Resume | correct |
| Committed turn phase (`resumable`) | controller | task-global lifecycle | Resume reads it as the continuation affordance | correct |

**`SessionRuntime.run()`** calls `conversation.resetForRun()` **and**
`resetConversationBoundaryTrackers()` → `loopTracker.reset()` (`:1247-1248`).
**`SessionRuntime.continue()`** deliberately does NOT (`:1257-1279`); its own
comment names the gap for a DIFFERENT field only: "`run()` already calls
`resetConversationBoundaryTrackers`, but `continue()` does not".

The production Resume entry point is `continue()`:
`local-runtime-host.ts:3738` computes
`shouldContinue = session.started || session.agent.getMessages().length > 0`
and then calls `session.agent.continue(...)` (`:3831`). **The ordinary operator
Resume therefore takes the one path that does not reset the counter.**

### 5.1 Why this is a lifecycle defect and not legitimate enforcement

The counter is a **consecutive**-repetition heuristic, not a task-global safety
budget. An operator Resume is an explicit intervention: the resumed epoch's first
call is not the fifth member of a consecutive run — it is the first call of a new
execution epoch. Treating it as the fifth charges the resumed epoch for
repetitions that happened in the epoch the OPERATOR stopped.

The incumbent suite already asserts the opposite intended invariant (W4-b:
"the counter never survives an epoch/turn boundary"). That assertion is currently
vacuous with respect to the Resume path, because it builds a **fresh
`SessionRuntime`** for each "epoch" (`makeRuntime` in both cases) — so it never
exercises `continue()` on one session. The production Resume path was therefore
UNWITNESSED before ESR-01.

---

## 6. Executed witnesses (W3 / W4 / W5)

Command (process exit status **0**):

```bash
cd sdk/packages/core && \
  /opt/homebrew/bin/bun x vitest run \
    src/runtime/orchestration/session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts \
    --config vitest.config.ts
```

```text
Test Files  1 passed (1)
     Tests  10 passed (10)
```

| Witness | Actual seam | Executed result | Evidence class |
|---|---|---|---|
| ESR-W01 / ESR-W02 / C01 | real `SessionRuntime` + real `LoopDetectionTracker` + real `abort(…, "loop_detector_escalation")` + real `AgentRuntime`, incumbent thresholds | 5 consecutive identical calls ⇒ exactly **1** `loop_detector_escalation` with `stopAuthority=unclassified`, `stopReason=unclassified`; run cut at the 5th | `REAL_PRODUCTION_SEAM` / `SYNTHETIC_REAL` |
| ESR-W03 / ESR-W04 — **NORMAL-COMPLETION CONTINUATION CHARACTERIZATION** (§6.2) | real `SessionRuntime.continue()` — the production Resume method | epoch 1 = 4 identical calls then a **clean finish**, **0** escalations; Resume ⇒ **1** escalation after exactly **1** post-Resume call. **Not** the historical trajectory: no execution terminated abnormally | `REAL_PRODUCTION_SEAM` |
| ESR-W05 / ESR-W06 — **ENTRY-POINT DISCRIMINATOR** | identical script, boundary changed to `run()` | **0** escalations, **5** executions — the behaviour DISAPPEARS | `REAL_PRODUCTION_SEAM` |
| ESR-W06 restore | boundary returned to `continue()` | **1** escalation RETURNS | `REAL_PRODUCTION_SEAM` |
| ESR-W10 / C02 | Resume with a genuinely different observation | **0** escalations, productive call executed — Resume continues when authorized | `REAL_PRODUCTION_SEAM` |
| ESR-W08 (Operator Stop) | `agent-runtime.runtime-controlled-stop-probe.probe01.test.ts` (incumbent) | **re-executed for ESR-01-C1: 13/13 pass** | `REAL_PRODUCTION_SEAM` (incumbent witness) |
| C06 / C07 (ACA-01 / TWL) | no change made to either authority | structural conservation | `STRUCTURAL` / `NOT_EXECUTED` |
| **ESR-C1-W01…W04** (`W1.1`) | real runtime + real tracker + real `continue()` after a GENUINE interruption | **1** pre-Resume escalation (`aborted`), then **1** post-Resume request / **1** tool start and `aborted` at **iteration 1** | `REAL_PRODUCTION_SEAM` |
| **ESR-C1-W05 / W06** (`W2`) | `continue()` held constant; only `loopTracker.reset()` toggled | A=1 / B=0 / A′=1 escalations | `REAL_PRODUCTION_SEAM` |
| **C01b / C02b / C03b** | incumbent authority producers | fresh execution still escalates; different post-Resume observation does not; repeated Resume replenishes nothing | `REAL_PRODUCTION_SEAM` |

Honesty boundary: the MODEL is scripted; the `AgentRuntime`, the session
orchestrator, the loop tracker, the abort writer and the Resume entry point are
production objects. This is production-seam behaviour, **not** a live-provider
reproduction.

### 6.1 Result classification (W3.4)

```text
CURRENT_IMMEDIATE_RETERMINATION_REPRODUCED
```

The epoch-20 shape reproduced exactly: **1** post-Resume model request, **1** tool
start, escalation at **iteration 1**.

### 6.2 ESR-01-C1 — actual interrupted Resume and reset-specific necessity

**What the pre-correction W3.2 was.** It issued four identical calls, let the epoch
finish **normally** (`null` in the turn script) and only then resumed. It is
retained as a **normal-completion continuation characterization** — counter
survival across the Resume boundary with *no stop in the picture* (necessary, not
sufficient). It is no longer described as the incident's reproduction.

**What the actual trajectory is (`W1.1`).** One session, one real
`LoopDetectionTracker`, the incumbent thresholds, the real runtime, the real
production Resume entry point:

| Step | Observable (production) |
|---|---|
| epoch 1 adjudication | 5 consecutive identical `command_status` calls ⇒ **1** `loop_detector_escalation`, `abortReason` = "Detected 5 consecutive identical calls" |
| epoch 1 terminal outcome | `AgentResult.finishReason = "aborted"` — **not** a normal finish |
| epoch 1 cardinality | 5 model requests, 5 tool starts |
| Resume | `SessionRuntime.continue()` — the production entry point |
| post-Resume cardinality | **1** model request, **1** tool start, 0 tool finishes |
| post-Resume authority decision | `loop_detector_escalation` (hard) at **iteration 1**, `abortReason` = "Detected 6 consecutive identical calls" |
| post-Resume terminal outcome | `AgentResult.finishReason = "aborted"`, `iterations = 1` |

The counter value at the post-Resume adjudication (**6** = retained 5 + its own
call) is **read out of production**, not seeded: nothing in the witness writes
`lastToolName`, `lastToolSignature` or `consecutiveIdenticalCount`.

**Committed resumable state and authorized Resume — composition only.** The runtime
half is `W1.1` (interrupted terminal outcome with
`abortOrigin = loop_detector_escalation`). The controller half is the incumbent
connected fixture
`apps/vscode/src/sdk/__tests__/abort-origin-boundary-classification.aboc01.test.ts`
(**executed for this correction: 2/2 pass**): an interrupted run (`done` reason
`aborted`) commits `turnPhase = "resumable"` through the writer
`session-event-turn-complete-interrupted-resumable`, and the retained-origin
classification (loop-detector ⇒ runtime-initiated) authorizes **no** successor —
Resume stays an explicit operator act. No new infrastructure.

**Reset-specific necessity (A/B/A′).** The Resume entry point (`continue()`) and
every unrelated authority input are held constant; **only** the implicated tracker
reset changes.

| Cell | Changed variable | Post-Resume escalations | Terminal outcome |
|---|---|---:|---|
| A | incumbent (reset omitted) | 1 | `aborted`, iterations 1 |
| B | `loopTracker.reset()` only | 0 | `completed`, all 3 remaining observations executed |
| A′ | omission restored | 1 | `aborted`, iterations 1 |

Appears ⇒ disappears ⇒ returns. `run()` vs `continue()` (W4.1/W4.2) established
**entry-point dependence only**, and is now reported as such.

**`resetConversationBoundaryTrackers()` effect inventory (every effect).**

| Effect | State it touches | Lifetime class | Relation to the implicated state |
|---|---|---|---|
| `toolResultCache.clear()` | cached tool-result content, `referencesByToolCall`, `bytes` (the `uriFor` projection) | **conversation projection** — deliberately preserved by `continue()` | unrelated to repetition |
| `messageBuilder.resetConversationState()` | build indexes + `committedOutdatedRewrites` (sticky stale-read rewrite decisions) | **conversation projection** | unrelated to repetition |
| `mistakeTracker.reset()` | `consecutiveMistakes` | separate repeated-**failure** heuristic (own inline reset at `:2339`) | not implicated by this witness |
| `loopTracker.reset()` | `lastToolName`, `lastToolSignature`, `consecutiveIdenticalCount` | **execution epoch** | **THE implicated state** |
| `runtimeTrustedContinuationInstruction = undefined` | per-run transient privileged instruction | per-run transient (already cleared explicitly by `continue()` at `:1271`) | unrelated |

**Correct repair surface: the NARROWER `loopTracker.reset()`.** Applying the WHOLE
helper at a Resume would also drop conversation-projection state that `continue()`
intentionally preserves — the cached tool-result references and the committed
stale-read rewrite decisions — i.e. it would change the resumed prompt rather than
only the decision state. No unrelated task-global or episode-local authority is
reset.

**Conservation controls (all executed).**

| Control | Result |
|---|---|
| C01b — five genuinely consecutive identical calls in a FRESH execution | escalates once at 5, `aborted` |
| C02b — a DIFFERENT post-Resume observation after a GENUINE interruption | no escalation, `completed` — the retained heuristic is signature-scoped, not a blanket next-call stop |
| C03b — THREE consecutive Resumes | `aborted` every time; retained counts strictly increase 6 → 7 → 8 — Resume replenishes no allowance |
| Operator Stop — incumbent `agent-runtime.runtime-controlled-stop-probe.probe01.test.ts` | **13/13 pass** (operator cancellation keeps its own origin, fabricates no runtime authority) |
| ACA-01 / IWA-01 / TWL | no production change; structural conservation |

**Terminal values (ESR-01-C1).**

```text
ACTUAL_INTERRUPTED_RESUME_RED=REPRODUCED
FIRST_POST_RESUME_AUTHORITY_DECISION=loop_detector_escalation (hard) at iteration 1; abortReason "Detected 6 consecutive identical calls"
POST_RESUME_TERMINAL_OUTCOME=aborted (iterations=1)
RESET_SPECIFIC_ABLATION=ESCALATION_DISAPPEARS (0 post-Resume escalations, completed)
RESET_SPECIFIC_RESTORE=ESCALATION_RETURNS (1 post-Resume escalation, aborted at iteration 1)
RESET_HELPER_EFFECTS=5 effects: 1 implicated (loopTracker), 2 conversation-projection, 1 separate failure heuristic, 1 per-run transient
TASK_GLOBAL_AUTHORITY_CONSERVATION=CONSERVED (no task-global allowance created, reset or replenished; allowances at this seam are RUN-SCOPED by contract, execution-stagnation.ts:406-407)
OPERATOR_STOP_CONSERVATION=CONSERVED_EXECUTED (13/13 incumbent probe)
PRODUCTION_SOURCE_DELTA=NONE
RECOMMENDED_MINIMAL_REPAIR=call the NARROWER loopTracker.reset() at the operator-Resume boundary; NOT the whole resetConversationBoundaryTrackers()
PRODUCTION_REPAIR_AUTHORIZED=NO
DISPOSITION=RESUME_STATE_LIFECYCLE_DEFECT_CAUSALLY_QUALIFIED
```

---

## 7. Hypothesis classification (W4.3)

| ID | Hypothesis | Classification |
|---|---|---|
| H1 | Legitimate loop-detector enforcement | **SUPPORTED for epoch 19 and epoch 21** (genuine five-consecutive runs); **not** the explanation of epoch 20's one-call stop |
| H2 | Legitimate task-global budget / recovery exhaustion | **REFUTED_BY_SOURCE_CONTRACT** — the stop is a consecutive-repetition counter, not a budget; no allowance was consulted |
| H3 | Incorrect retention of episode-local stagnation state | **SUPPORTED — the reproduced mechanism** (loop-repetition counter retained across Resume) |
| H4 | Incorrect recovery-context reconstruction on Resume | **UNTESTED** — not required to explain the observed stop |
| H5 | Aborted execution context reused by the resumed runtime | **REFUTED_BY_SOURCE_CONTRACT** — a new `AgentRuntime` is constructed per run; `trackerAbortInFlight` resets per run; the post-Resume run issued a fresh model request |
| H6 | Delayed stop callback from a superseded execution | **REFUTED_BY_EXECUTION** — the epoch-20 abort matches a decision computed from the resumed run's own first adjudication |
| H7 | Stop arbitration selects an incorrect authority | **REFUTED_BY_SOURCE_CONTRACT** — the two records are one interruption seen at two boundaries of the same decision |
| H8 | Legitimate tool admission failure misclassified as stagnation | **REFUTED_FOR_EPOCH_20** — the single call did start (`tool_start` present) and produced process observations; the escalation was requested *before* the tool ran |
| H9 | Async completion / notification affects Resume | **NOT_SUPPORTED** — no notification or job-completion event appears in epoch 20 |
| H10 | Correct runtime behaviour, misleading projection | **REFUTED** — the retermination is real runtime termination, not a UI artefact |
| H11 | Historical mechanism already repaired | **PARTIALLY** — the *attribution* gap was already repaired (`ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01` now records the typed origin); the *state-lifetime* mechanism was NOT repaired and still reproduces |

```text
PRIMARY_MECHANISM=a session-scoped loop-repetition counter deciding a NEW execution epoch's
                  fate because the operator-Resume boundary does not reset it

CHANGED_CAUSAL_VARIABLE=RESET-SPECIFIC (ESR-01-C1, §6.2): the ACTUAL Resume entry point
                       `continue()` is held CONSTANT and only the implicated tracker reset
                       is toggled — A (omitted) 1 escalation / B (introduced) 0 / A′
                       (restored) 1. The earlier continue()-vs-run() comparison is the
                       SEPARATE ENTRY-POINT DISCRIMINATOR, not reset-specific necessity.

NECESSITY_ESTABLISHED=YES — reset-specific: removing the omitted reset removes the
                       behaviour (W2-B), restoring the omission restores it (W2-A/A′);
                       entry-point: W4.1/W4.2

ALTERNATIVE_EXPLANATIONS_EXCLUDED=H2, H5, H6, H7, H8, H10 (see table);
                                  H1 refuted for epoch 20 only; H4/H9 left UNTESTED, not refuted

HISTORICAL_EQUIVALENCE=REPRODUCED at the production seam (scripted model).
                       Not a live-provider reproduction.

REMAINING_UNCERTAINTY=the exact historical counter value at the Resume boundary is deduced,
                     not recorded; the witness's model is scripted.
```

---

## 8. Successor contract (frozen — NOT authorized by this ACT)

```text
RECOMMENDED_NEXT_ACT=ACT-CLINEMM-EXECUTION-STOP-AND-RESUME-REPAIR-01

PRIMARY_PURPOSE=stop a session-scoped loop-repetition counter from deciding the fate of a NEW
                execution epoch entered through the operator Resume path

AUTHORIZED_MINIMAL_SCOPE=apply the EXISTING conversation-boundary reset
                         (resetConversationBoundaryTrackers -> loopTracker.reset()) at the
                         operator-Resume entry point when the resume terminates a stopped
                         execution. ONE lifecycle boundary. No new state, no new authority.

FORBIDDEN_SCOPE_EXPANSION=do NOT reset task-global authority (budgets, recovery allowances,
                         logical-request admissions); do NOT raise softThreshold/hardThreshold;
                         do NOT disable the loop detector; do NOT add a running-command or
                         polling exemption; do NOT auto-allocate work items or weaken TWL
                         admission; do NOT change ACA-01 observation semantics; do NOT add a
                         second cancellation, stop or recovery authority

REQUIRED_RED=the ESR-01 W3.2 witness inverted — after the fix, a Resume that repeats the
             immediately previous observation must NOT escalate on its first call

REQUIRED_NECESSITY_CONTROL=the ESR-01 W4.1 ablation must keep passing unchanged (the same
                           repetition through run() still does not escalate), and W4.2 must be
                           retargeted to the repaired boundary so necessity is re-demonstrated
                           rather than assumed

REQUIRED_CONSERVATION_CONTROLS=C01 (five consecutive identical calls in ONE epoch still
                              escalate), C02 (productive Resume continues), C03 (no task-global
                              allowance created or restored), C04 (operator Stop keeps its
                              origin and priority), C07 (TWL admission still fails closed),
                              C09 (stop decision, terminal outcome and committed phase stay
                              distinct)

LIVE_QUALIFICATION_REQUIRED=YES for the successor; NOT PERFORMED by ESR-01

EXACT_REOPEN_CONDITION=reopen ESR-01 only if
                       (a) resetConversationBoundaryTrackers is applied to the Resume path and
                           the immediate retermination still reproduces, or
                       (b) an authoritative execution-episode identity is introduced and the
                           counter's intended lifetime is redefined, or
                       (c) a live incident shows a post-Resume stop whose stopAuthority is
                           something other than the loop detector
```

### 8.1 Independent findings NOT folded into the successor

- **L3 failed-runtime observation** (objective §3.5: `runtime outcome: failed`,
  `ledger revision 1`, `charged rounds 0`, later recovered) — **NOT investigated**
  here. It does not reach the same production boundary: an admission refusal does
  not pass through the loop detector. Preserved as an independent successor
  candidate. ESR-01 makes **no** claim about its cause.
- The incumbent `ldol01` **W4-b** assertion is **vacuously true** with respect to
  the Resume path (it constructs a fresh `SessionRuntime` for each "epoch"). That
  is a test-seam observation, not a production defect, recorded so the successor
  does not mistake it for coverage.

---

## 9. Conservation

```text
PRODUCTION_SOURCE_DELTA=NONE
PRODUCTION_EXECUTION_SEMANTICS_CHANGED=NO
STAGNATION_THRESHOLDS_CHANGED=NO
LOOP_DETECTOR_DISABLED=NO
TASK_GLOBAL_BUDGET_RESET_ADDED=NO
RECOVERY_ALLOWANCE_CHANGED=NO
OPERATOR_STOP_WEAKENED=NO
AUTOMATIC_RESUME_ADDED=NO
TWL_ADMISSION_WEAKENED=NO
ACA01_SEMANTICS_CHANGED=NO
IWA01_SEMANTICS_CHANGED=NO
NEW_PUBLIC_RUNTIME_STATES=NO
NEW_PUBLIC_PROTOCOL_FIELDS=NO
NEW_PERMANENT_TELEMETRY_SUBSYSTEM=NO
TEMPORARY_INSTRUMENTATION_ADDED=NONE
TEMPORARY_INSTRUMENTATION_REMAINING=NONE
PROTECTED_STASH_MUTATIONS=NONE
PRODUCTION_CLUSTER_MUTATIONS=NONE
VSIX_PACKAGED=NO
PUSH_PERFORMED=NO
MERGE_PERFORMED=NO
```

## 10. Evidence limitations and closure

Limitations:

1. **Historical counter value — NOT established.** The archive records identities
   and the three interruption pairs, but **not** the loop tracker's internal
   counter value at the Resume boundary. What IS established is (a) the
   *classification* — epoch 20 stopped on its first call through a
   consecutive-repetition detector whose threshold is five, which is arithmetically
   impossible from a zero counter (a **counter-retention inference**, not a
   measurement), and (b) the **current source's** observable values: the interrupted
   epoch's counter reaches 5, and the post-Resume adjudication reads 6 (§6.2). The
   historical pre-Resume value remains an inference; the earlier "(4)" belonged to
   the normal-completion characterization, not to the historical trajectory.
2. **Evidence-class separation (ESR-01-C1).** These are distinct and are not
   conflated: *historical stop-origin classification* (`REAL_PRODUCTION_SEAM` from
   the archive's typed pair, `loop_detector_escalation` → `runtime_controlled_stop`);
   *historical counter-retention inference* (archival arithmetic — deduced);
   *exact historical counter value* (**not** established); *normal-completion
   continuation witness* (`W3.2`, executed — counter survival with no stop);
   *actual interrupted-Resume witness* (`W1.1`, executed — abnormal termination);
   *entry-point discriminator* (`W4.1`/`W4.2`, executed); *reset-specific necessity*
   (`W2`, executed, A/B/A′).
3. The witness's model is **scripted**; no live provider was exercised. The
   result is production-seam behaviour, not a live reproduction.
4. `BUN_VERSION_OBSERVED=1.3.14` vs the repository's declared Bun 1.4.2.
5. The full SDK suite has a known non-green baseline; ESR-01 ran **only** the
   focused witness file and did **not** absorb suite-health recovery. The corrected
   file itself typechecks clean (0 errors attributable to it); the package
   `typecheck` still reports **57** pre-existing errors in OTHER test files, which
   this correction does not absorb.

Closure classes:

```text
ENGINEERING_RECON_CLOSURE   = complete for the scope above
FACTORY_LEDGER_CLOSURE      = host-authoritative; recorded separately, not asserted here
HISTORICAL_CAUSAL_EXPLANATION = ESTABLISHED at the authority/reason level; the exact
                               pre-Resume counter value is deduced (see limitation 1)
CURRENT_SOURCE_QUALIFICATION = REPRODUCED at the production seam (5/5 witnesses)
LIVE_QUALIFICATION           = NOT_EXECUTED
```

`SUBJECT_HEAD` is the commit that adds this report and the witness file; see the
terminal report / ledger record for the exact source identity.



