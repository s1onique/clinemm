# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — W0 RECON REPORT

**ENTRY_HEAD:** `867d7682a878dd1e1afb1daaf7eb8490ddbd1a12`
**BRANCH:** `main`
**WORKING_TREE:** clean (no tracked dirt, no stashes, no protected stash to pop)

**Evidence class of this document:** STRUCTURAL (source reachability inspection).
No claim in this document is an executed witness.

---

## 0. Historical incident (as reported — HYPOTHESIS_ONLY until re-checked)

- Date: 2026-12-06. Installed runtime `4.1.26-d0ea5c701`.
- Task: `HEP-TWL — Final integration fix and dogfood authorization`.
- Observed: `Paused` + `Resume Task` after the agent requested operator approval but kept attempting work.
- Visible rejection: `twl_work_plane_admission_denied: no item owns the execution quantum, so "run_commands" was not admitted.`
- Reported abort origin `runtime_controlled_stop`; host transition `streaming → resumable`.

The historical archive bundle (`clinemm-incident-manual-incident-mxbzrjbj-1-u4zl0r.zip`) was not
retrieved in this ACT's W0 (it is not present in the repository tree); the incident's own
reported figures are therefore treated as reported claims, not as verified intermediates.

---

## 1. W0.1 — Implementation inventory (STRUCTURAL)

| Concern | Current production source |
|---|---|
| `runtime_controlled_stop` production | `sdk/packages/agents/src/agent-runtime.ts:10790` `AgentRuntime.applyStopControl` → `observeRunAbortRequested("runtime_controlled_stop", control.reason)` then `throw new ControlledStopError` |
| Runtime-controlled abort sites (6 callers) | `agent-runtime.ts:2690` (`getCompletionGateHold`), `:5337` (`callBeforeRunHooks`), `:6670` (`prepareModelRequest` — `beforeModel` seam), `:7454` (`streamPreparedRequest` — `afterModel` seam), `:9450` (`prepareToolExecution`), `:9935` (`executePreparedTool`) |
| Abort-reason translation | `sdk/packages/core/src/runtime/observability/turn-abort-origin-classification.ts` (`classifyAbortOrigin`, runtime-internal origins at `:73`) |
| Abort origin vocabulary | `sdk/packages/agents/src/agent-runtime.ts:1037-1049`; `sdk/packages/shared/src/runtime/model-behavior-trace.ts:761-767` |
| Run termination / abort observation | `agent-runtime.ts:7519-7737` `openTaskLifecycleStream` (publishes `runtime_controlled_stop` at `:7557`/`:7575`) |
| Run abort request API | `agent-runtime.ts:2034-2057` `AgentRuntime.abort(reason, origin)` → `explicit_abort_request` |
| TWL work-plane admission | `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` — `decideWorkPlaneAdmission` (`:159`), denial prefix (`:139`), composition `composeTaskWorkLedgerBeforeTool` (`:205`) |
| Admission policy gate | `CLINEMM_TWL_WORK_PLANE_ADMISSION`; **default OFF** (`resolveWorkPlaneAdmissionPolicy`, `:133`) |
| Execution ownership / quantum | `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — `binding.coordinator.model().activeItemId` |
| Quantum read at admission | `before-tool-admission.ts:179` |
| Model-visible ledger contributions | `apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts` — `composeTaskWorkLedgerBeforeModel` (`:66`) |
| Scheduling authority / continuation | `session-host.ts:2430` `ensureInitialSchedulingOwner`; grace `TWL_SCHEDULING_GRACE_TURNS = 3` (`:2309`) |
| Continuation target selection | `session-host.ts` `selectContinuationTarget` (`:2325`) — eligible = continuable state ∧ no blockers ∧ no `pendingRequestRevision` ∧ dependencies disposed |
| No-successor classification | `session-host.ts:2393` `classifyNoContinuationTarget` → `continuation_available` / `initialization_permitted` / `completion_authorized` / `owned_wait` / `no_admissible_successor` |
| Round charging / ownerless round | `session-host.ts:2572` `recordTaskWorkLedgerRound` — ownerless ⇒ `{charged:false, reason:"no_active_item"}` + `noteOwnerlessRuntimeRound` (telemetry only, NOT committed) |
| Ledger blocker record | `ledger-tool.ts:866` `report_blocker` → `coordinator.block(itemId, blockers)`; blockers are `string[]` (`ledger-tool.ts:51`) |
| Ledger blocker recovery | `ledger-tool.ts` `resolve_blocker` → `coordinator.unblock` |
| Completion-hold dead-end stop | `task-work-ledger/completion-hold-dead-end.ts` — prefix `twl_completion_hold_dead_end:`; gate `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END`; **default OFF**; bound to `afterModel` |
| Control-plane bound stop | `task-work-ledger/control-plane-bound.ts` via `before-model-composition.ts:94-118` — `stop: true` at `beforeModel` |
| Operator-input wait registration | **NOT FOUND as a TWL concept.** Canonical operator-input mechanism = host interaction tool pair `ask_question` / `ask_followup_question` (`apps/vscode/src/shared/tools.ts:9`), classified `host_interaction` / `independent_authority` at `before-tool-admission.ts:93-94` |
| Pending prompt registration | `sdk/packages/core/src/hub/runtime-host/hub-runtime-host.ts:820`; `pending_prompt_submitted` event (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts:3091` → phase `streaming`) |
| Host phase reduction | `apps/vscode/src/sdk/turn-state-tracker.ts` (`setWithWriter`); vocabulary `sdk/packages/agents/src/runtime/state/task-state/selectors.ts:31`; labels `apps/vscode/src/shared/task-header-state-label.ts:30` (`resumable → "Paused"`) |
| `streaming → resumable` | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` interrupted-resumable writer; `SdkController.cancelTask` (`apps/vscode/src/sdk/SdkController.ts:4297`) |
| UI projection | `apps/vscode/src/sdk/task-state-shadow-arbiter-mapper.ts`, `apps/vscode/src/sdk/control-seam/control-seam-proxy.ts:171` |
| Runtime inference scheduling | `agent-runtime.ts:6539` `prepareModelRequest` (contains the `beforeModel` seam) |
| Deferred completion barrier | `getCompletionGateHold`, `agent-runtime.ts:2668` |

---

## 2. W0.2 — Which approval mechanism did the historical agent use?

**Finding (STRUCTURAL):** the current source has **no TWL "external operator decision" concept**.

The TWL ledger's blocker vocabulary is `blockers: string[]` — an opaque list of prerequisite
names. There is no blocker *kind*, no "external input" blocker class, and no link between a
TWL blocker and the host's pending-prompt / operator-wait authority. `classifyNoContinuationTarget`
distinguishes `owned_wait` — but that class concerns a HOST **verification verdict**
(`pendingRequestRevision`), not an operator decision.

Therefore the historical incident's agent could not have used a "ledger blocker with registered
external-input ownership" (case **C**) — such a capability does not exist in the current source.
The two remaining candidates are:

- **Case A** — a real structured follow-up/approval request (`ask_followup_question`), or
- **Case B** — an ordinary assistant response that merely *asked in prose* for approval.

**Consequence for the ACT:** the "canonical external-input wait" that §2 of the ACT asks to be
honoured at the scheduling boundary does not exist as a first-class production concept. The
nearest incumbent authorities are (i) the host interaction tool pair, which is a
`beforeTool`/`independent_authority` exemption and (ii) the pending-prompt hub mechanism,
which is session/prompt-scoped, not ledger-item-scoped.

This is a **structural** observation; W1 must still establish what the runtime actually did.

---

## 3. W0.3 — The actual stop predicate

`runtime_controlled_stop` has **exactly one producer**: `AgentRuntime.applyStopControl`
(`agent-runtime.ts:10790`). It is not a predicate of its own — it is the *sink* for six call
sites, each of which supplies the `AgentStopControl` (`{stop, reason}`).

The six producers, by seam:

| # | Call site | Seam | Typical reason source |
|---|---|---|---|
| 1 | `getCompletionGateHold` `:2690` | completion-gate evaluation | TWL completion-hold dead end / completion authority termination |
| 2 | `callBeforeRunHooks` `:5337` | `beforeRun` hook | any hook-supplied stop |
| 3 | `prepareModelRequest` `:6670` | **`beforeModel`** | TWL control-plane bound (CPB01) |
| 4 | `streamPreparedRequest` `:7454` | **`afterModel`** | TWL completion-hold dead end (moved here by ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01) |
| 5 | `prepareToolExecution` `:9450` | `beforeTool` | any hook-supplied stop |
| 6 | `executePreparedTool` `:9935` | `afterTool` | any hook-supplied stop |

**Distinctions the ACT requires (established):**

- **Stop occurrence** = `applyStopControl` throws `ControlledStopError`.
- **Stop origin** = always `runtime_controlled_stop` for these six sites (contrast
  `explicit_abort_request` from `AgentRuntime.abort`).
- **Stop cause** = the `control.reason` string, which is the ONLY discriminator between
  the six producers.
- **Terminal translation** = `turn-abort-origin-classification.ts` maps the origin into a
  terminal class; `resumable` is committed by the session-event coordinator's
  interrupted-resumable writer.
- **Recovery behaviour** = `resumable` ⇒ UI `Paused` + `Resume Task`
  (`task-header-state-label.ts:30`).

**Key negative finding (STRUCTURAL):** `applyStopControl` **cannot observe pending external
input** and **cannot observe authoritative runnable-work eligibility**. It only sees
`control.stop` and `control.reason`. All eligibility knowledge lives in the TWL coordinator
(`session-host.ts`), reachable only from the TWL hook modules — and none of the six call sites
consults "is an operator wait outstanding?".

**Key finding about the incident's denial:** the TWL work-plane admission denial is a
**NONTERMINAL per-tool denial** — `before-tool-admission.ts:225` returns `{skip:true, reason}`
and the module header states explicitly that `stop`/`applyStopControl` is *deliberately NOT
used* ("this repair denies ONE tool call, never terminates a run").
**Therefore the admission denial alone cannot have produced the `runtime_controlled_stop`.**
The denial is a co-occurring symptom; the producer must be one of the six sites.

---

## 4. W0.4 — Production-seam map

| Boundary | Source authority | Producer | Consumer | Existing witness |
|---|---|---|---|---|
| Operator input | `apps/vscode/src/shared/tools.ts:9` (`ask_followup_question`); hub pending prompts `hub-runtime-host.ts:820` | model tool call / host prompt | `SdkController` ask executor; `sdk-session-event-coordinator.ts:3091` | `sdk-interaction-coordinator.test.ts`; `hub-runtime-host.test.ts` |
| Blocker | `ledger-tool.ts:866` `report_blocker` → `coordinator.block(itemId, blockers: string[])` | model tool call | `selectContinuationTarget` (`session-host.ts:2329`); `coordinator.selectItem` | `task-work-ledger` progress/projection tests |
| Allocation (quantum) | `session-host.ts` `binding.coordinator.model().activeItemId`; `ensureInitialSchedulingOwner` (`:2430`) | `coordinator.selectItem` | `before-tool-admission.ts:179`; `recordTaskWorkLedgerRound` (`:2579`) | `execution-resume-liveness01.erl01.c24-c-bridge.test.ts`; `hub-runtime-host` tests |
| Admission | `before-tool-admission.ts:159` `decideWorkPlaneAdmission` | `beforeTool` hook composition (`:205`) | `AgentRuntime.executeToolCalls` → `skip` + `reason` | `before-tool-admission` unit tests; `apps/vscode/src/sdk/__tests__/` |
| Controlled stop | `agent-runtime.ts:10790` `applyStopControl` | 6 call sites (§3) | `observeRunAbortRequested` + `ControlledStopError` | `agent-runtime.abort-cause-retention.red01.test.ts`; `sdk-abort-cause-retention.green01.test.ts`; `turn-abort-origin-classification.boundary01.test.ts` |
| Host phase | `apps/vscode/src/sdk/turn-state-tracker.ts` `setWithWriter` | session-event coordinator writers | webview projection | `turn-phase-contract01.tpc01.test.ts`; `lifecycle-transition-contract-verifier.ts` |
| Continuation | `session-host.ts:2430` `ensureInitialSchedulingOwner` (grace 3 turns, one attempt per boundary) | host, on ownerless observation | `coordinator.selectItem(target, {runtimeOwnedScheduling:true})` | `allocation-advisory` / `session-host` tests; `execution-resume-liveness01.erl01.c24-c-bridge.test.ts` |

---

## 5. The smallest executable reproduction

**Chosen arrangement:** a Vitest test under `apps/vscode/src/sdk/__tests__/` driving the
**real** `AgentRuntime` with a **scripted provider** and the **real** TWL session binding
(so `beforeTool` admission, `beforeModel` composition, `recordTaskWorkLedgerRound` and the
`applyStopControl` sink are all production code). Only the provider transport is stubbed.

**Why this is the smallest:** the ACT's non-goals forbid rewriting TWL, execution ownership or
the abort-origin subsystem. The behaviour under investigation is entirely produced by
`AgentRuntime` + the TWL hook modules, all reachable without the VS Code host.

**Scripted-model scenario (incident-equivalent):**

1. Start a run; the scripted model calls `task_work_ledger` to propose work items.
2. `select` an item → the item owns the quantum.
3. The scripted model completes and attests that item (legitimate work executed).
4. The scripted model calls `report_blocker` on the remaining required item with an
   operator-decision prerequisite (external decision outstanding).
5. The scripted model then requests operator input — via the mechanism found in W1 —
   and, if the runtime schedules another inference, proposes an ownerless work call
   (the harmless equivalent of the historical `run_commands` evidence-directory probe).
6. Observe: model request count, work-proposal count, admission decision, underlying
   tool-invocation count, committed ledger revision, `activeItemId`, controlled-stop
   producer, abort reason, host phase, continuation events.

**Arm A** = step 5 uses `ask_followup_question` (canonical structured path).
**Arm B** = step 5 uses an ordinary assistant text turn asking for approval (historical path).

---

## 6. Open questions carried into W1

1. Which of the six `applyStopControl` call sites produced the historical
   `runtime_controlled_stop`? The incident's `runtime_controlled_stop` + `streaming → resumable`
   shape is consistent with #3 (CPB01) and #4 (dead-end), both TWL-owned and default-off;
   the historical runtime `4.1.26-d0ea5c701` predates the current HEAD, so the historical
   producer may not even exist in this source.
2. Does the runtime schedule another inference after `report_blocker` records an
   operator-decision prerequisite? This is the ACT's central RED question.
3. Does the runtime schedule another inference after a structured `ask_followup_question`?
4. Is the historical "approval request" a structured tool call or prose? (W0.2 narrows it to
   A or B; W1 must decide.)
5. Does the TWL `beforeModel` composition already refuse the next request when the ledger is
   all-blocked? `before-model-composition.ts` shows the dead-end termination was MOVED OFF
   `beforeModel` to `afterModel` — so `beforeModel` no longer stops on an all-blocked ledger.
   That is a strong candidate for the "runtime nevertheless continues inference" step.

---

## 7. Configuration inventory (existing gates only)

| Gate | Default | Effect |
|---|---|---|
| `CLINEMM_TWL_WORK_PLANE_ADMISSION` | OFF | work-plane admission enforcement (the incident's visible denial) |
| `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END` | OFF | truthfulness-terminating completion-hold dead end |
| control-plane bound policy | OFF | `beforeModel` request refusal |
| `CLINEMM_TASK_WORK_LEDGER` | — | TWL attachment itself |
| `CLINEMM_TWL_SEMANTIC_ATTESTATION` | — | semantic attestation authority |
| `CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL` | — | renewal policy |

The incident-relevant configuration is therefore the **enabled** set of the TWL switches plus
work-plane admission. No new flag is introduced by this ACT.

---

## 8. Evidence limitations

- The incident bundle zip is not in the repository; the incident's intermediate values
  (99 tool calls, 63 charged rounds, 77 iterations, ~13 ms denial→abort gap) are
  **UNAVAILABLE_FROM_TRACE** for this ACT and are treated as reported claims only.
- `runtime_controlled_stop` is produced at ONE sink with SIX possible causes; without the
  historical runtime's source, the historical producer cannot be identified with certainty.
  This is a genuine limit, not an inference.
- This report is entirely STRUCTURAL. It establishes WHERE the boundaries are, not what the
  historical runtime did.
