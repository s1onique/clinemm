# ACT-CLINEMM-HAA-02-04 — Seam map (W1, C1–C6)

All citations are repository-relative `path:lines` read at
ENTRY_HEAD `4f502dd84d8b290e484e2f49d0bb48fbebadfdeb` / ENTRY_TREE `e72d9423fc10f151daf2928202177297a2fedd06`.
Classes: **SELECTED** / **CONDITIONAL** / **ALTERNATE** / **TEST_ONLY** / **NOT_ESTABLISHED**.
Composed predecessor evidence is used only inside its own qualified scope; the composition is named per row.

## C1 — Available occurrence evidence (what distinguishes invoked / refused-before-admission / represented result / missing result)

| Fact | Source | Class | Scope / limit |
| --- | --- | --- | --- |
| Occurrence identity `toolCallId` | `sdk/packages/agents/src/agent-runtime.ts:13755-13762` (`tool.execute(prepared.input, {sessionId, agentId, conversationId, runId, iteration, toolCallId, signal, …})`) | SELECTED (REAL_SOURCE, blob `634872152…`) | Per-occurrence; `runId`/`iteration` are run context. Held in memory for the execution scope. |
| Invocation observed | `agent-runtime.ts:13754` `toolExecutionInvoked = true;` immediately before `await prepared.tool.execute(…)` (13755) | SELECTED (REAL_SOURCE) | In-memory boolean for one execution scope; also true when the executor throws. **Not persisted** (HAA-02-01 R2: NOT_PRESENT_BEFORE_EFFECT). |
| Disposition reported from it | `agent-runtime.ts:13883-14033` (`toolExecutionInvoked` drives disposition; reported as `executionInvoked` at 14010/14033) | SELECTED (REAL_SOURCE) | Report, not a receipt. |
| Refusal before admission | `agent-runtime.ts:13728-13749`: `prepared.admissionRevalidation && !prepared.admissionRevalidation()` → control-plane host-denied result with `code: "admission_authority_invalidated"` (13743); executor **not** invoked | SELECTED (REAL_SOURCE) | Refusal is produced as a **result** into the same conversation channel; the deciding guard is an in-memory closure (`13453-13454`, `13480`). No durable "never admitted" record. |
| Refusal coverage condition | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts:611-642` — only the automatic-ALLOW path composes `admissionRevalidation` | CONDITIONAL (composed from HAA-02-01 SI-08; file unchanged) | Manual ASK approval path composes no last-synchronous guard. |
| Represented result | `agent-runtime.ts:13939-13980` — message part `type: "tool-result"` (13970) associated by `toolCallId`, carrying output and `isError` | SELECTED (REAL_SOURCE) | Delivery into the conversation; durable settlement NOT established. |
| Missing result | No value; **absence** of the `tool-result` part | SELECTED (structural) | Absence is indistinguishable at this boundary from never-invoked, process death mid-flight, or a lost delivery. Not proof of no effect. |

Answer (C1): the *runtime* observes invocation (`toolExecutionInvoked`), pre-admission refusal (the
`admission_authority_invalidated` result), and a represented result (`tool-result` part keyed by `toolCallId`). These
are **process-local** observations. The persisted transcript keeps the represented result and its `toolCallId`; it
keeps **no** admission or invocation record, so "invoked with no result" and "never invoked" collapse after
persistence.

## C2 — Evidence through persistence

| Fact | Source | Class | Scope / limit |
| --- | --- | --- | --- |
| Persisted file | `sdk/packages/core/src/session/stores/session-manifest-store.ts:231-266` `persistSessionMessages` → `buildMessagesFilePayload` (241) → `writeFileSync(row.messagesPath, …)` | SELECTED (REAL_SOURCE) | `{ messages: MessageWithMetadata[], … }`; array form also accepted by the reader. |
| Reader | `sdk/packages/core/src/runtime/host/local-runtime-host.ts:3549-3560` `readSessionMessages` → `readPersistedMessagesFile(row.messagesPath)` | SELECTED (REAL_SOURCE) | Returns persisted messages verbatim. |
| Survives readback | runtime assistant `id`/payload, seeded `tool_use.id`, `tool_result.tool_use_id`, `is_error` boolean, ordering | SELECTED (HAA-02-03 P1–P3 executed; witness re-run exit 0 `raw/01`) | Tool-occurrence identity through the *runtime producer* remains NOT_ESTABLISHED (HAA-02-03). |
| Admission / invocation / approval facts | **absent** — no write precedes the executor call (HAA-02-01 R2) | NOT_ESTABLISHED / ABSENT | Not recoverable from the persisted file. |
| Process-local facts | approval owner session/epoch, guard closure, pending slot, cancel fence | NOT_ESTABLISHED after restart | Process-local only. |
| Stale or unqualified | edits between request and dispatch (HAA-03 owns), crash durability | NOT_ESTABLISHED | Not inferred. |

Answer (C2): a *represented result* and its structured linkage are demonstrably available on readback; **admission,
invocation, refusal reason and any "unknown outcome" fact are not**, and the persisted file never carries them.

## C3 — Status and representation (independence; presentation-only facts)

| Representation | Source | Class | Semantics established |
| --- | --- | --- | --- |
| Session status vocabulary | `sdk/packages/shared/src/session/records.ts:1-24` — `idle \| running \| pending \| completed \| failed \| cancelled` | SELECTED (REAL_SOURCE) | Lifecycle states of the **session**, each documented as a session/turn state (e.g. `completed` = "the session reached a normal terminal result"; `cancelled` = "intentionally stopped or aborted"). None is defined as an external-effect outcome. |
| Status read | `apps/vscode/src/sdk/sdk-task-history.ts:685-691` `getSessionStatus` returns `sdkRecord?.status` | SELECTED (REAL_SOURCE) | Status is read from the session record, **independently** of any transcript row. |
| Status → projection gate | `sdk-task-history.ts:614-649`; `finalTurnCompleted: sdkRecord?.status === "completed"` (640), with the inline invariant comment (630-641): "failed"/"cancelled" = dangling response, non-terminal at rest = process died without recording an outcome, "a missing record is likewise an unknown outcome" | SELECTED (REAL_SOURCE) | The only status-driven projection effect is whether the trailing assistant text may be **retagged** as completion. |
| Gate effect | `apps/vscode/src/sdk/message-translator.ts:4033-4034` `if (options?.finalTurnCompleted !== false && !state.wasErrorSeen()) endFinalTurn()` | SELECTED (REAL_SOURCE) | `endFinalTurn` (3818-3823) replays `done`/`completed`; whose completed branch emits no rows (HAA-02-02 S5). |
| `ask:"completion_result"` row | `message-translator.ts:4043-4050` — pushed whenever `!state.wasErrorSeen()`, with `text: ""`, `partial: false`, **last** | SELECTED (REAL_SOURCE) | Emitted **unconditionally on "no error row recorded"**; independent of session status and of tool-result presence. |
| Error flag | `message-translator.ts:680` `wasErrorSeen()`; error rows emitted at `~3826-3836` and per-tool `say:"error"` | SELECTED (REAL_SOURCE) | `is_error` survives only as **text/row kind**; not a structured boolean (HAA-02-02 composition). |
| Structured occurrence id | `ClineMessage` carries no `toolCallId`/`tool_use_id` | SELECTED (HAA-02-02 S5, composed) | Projection **loses** per-occurrence identity. |
| Partial / command completion fields | `ClineMessage.partial`; `commandCompleted` on command rows (HAA-02-02 S5) | SELECTED (REAL_SOURCE composed) | Presentation progress flags; neither is an effect receipt. |

Answer (C3): status, result presence, and error presence are **three independent things**. Status is a session
lifecycle value read from the session record; the `completion_result` ask row is a **webview anchor row**, not a
success verdict; a missing result yields no invented row and no error. All of these are **presentation facts**.

## C4 — Operator-visible consumer

| Consumer step | Source | Class | Established meaning |
| --- | --- | --- | --- |
| History/transcript projection | `SdkTaskHistory.getClineMessages` (`sdk-task-history.ts:614-649`) → `sdkMessagesToClineMessages` (`message-translator.ts:3409-4054`) | SELECTED (REAL_SOURCE) + **executed** for the ACT-02-02 witness re-run (9 passed, `raw/02`) | Rows are display only. |
| Row visibility filter | `apps/vscode/webview-ui/src/components/chat/chat-view/utils/messageUtils.ts:116-135` — `case "completion_result": if (message.text === "") return false` | SELECTED (REAL_SOURCE) | The empty completion_result ask row is **not rendered as a chat row**; it is a UI state anchor. |
| Button/footer config | `apps/vscode/webview-ui/src/components/chat/chat-view/shared/buttonConfig.ts:164-172` `BUTTON_CONFIGS.completion_result` = `{ primaryText: "Start New Task", primaryAction: "new_task" }`; reached for `ask:"completion_result"` (333-334) and for phase `"completed"` (432-433) | SELECTED (REAL_SOURCE) | The ask row's operator-visible meaning is the "Start New Task" affordance — an **enablement/UI state**, not a success statement and not authority to repeat a tool call. |
| History reopen affordance | `apps/vscode/src/sdk/sdk-task-control-coordinator.ts:597-606` — `getSessionStatus(taskId)` then `appendFreshResumeMessage(messages, sessionStatus)` (652) | SELECTED (REAL_SOURCE) | Status (not the transcript) decides Resume vs Start New Task. |
| Appearance of an **uncertain** outcome | — | **NOT_ESTABLISHED as an explicit label** | No selected consumer renders an "indeterminate"/"outcome unknown" marker. The only negative signal is *absence*: an unmatched tool_use projects command text without an `Output:` section and produces no error row; a non-completed / missing session record gets no completion retag (comment at 630-641). |

Answer (C4): the selected consumer is `SdkTaskHistory` → `sdkMessagesToClineMessages` → webview rows
(`messageUtils.filterVisibleMessages`, `buttonConfig`). It **does not invent** a result for a missing one, and it does
not style an unknown outcome as completion (source-established, 630-641) — but it has **no explicit indeterminate
representation**; the distinction is carried by what is *absent*, not by a label. The `completion_result` ask row is
read by the webview only as the "Start New Task" button state; it is **not** a success receipt.

## C5 — Incumbent containment ownership (stop / hold / review)

| Mechanism | Source | Class | Is it a real control, a display label, or proposed? |
| --- | --- | --- | --- |
| Operator stop of a running task | `apps/vscode/src/sdk/sdk-task-control-coordinator.ts:173-345` `cancelTask` — `clearPending('Task cancelled')` (190); no-active-session branch raises the cancel fence (228); active-session path raises the fence **before** `sdkHost.abort(sessionId)` (262) | SELECTED (REAL_SOURCE; composed from HAA-02-01 SI-09, blob unchanged `bdd49e40…`) | **Real control** for stopping *future* work. An acknowledgment/fence, **not** rollback: already-admitted work continues and settles (HAA-01-C2 R10b). |
| Approval / admission authority | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts:414-470`, `611-642`; `agent-runtime.ts:13728-13755` | SELECTED (composed HAA-02-01) | **Real enforcement** at dispatch time; owned by **HAA-01/VTK-AA**. Not re-derived or exercised here. |
| Stagnation / incident decision record | `apps/vscode/src/sdk/execution-stagnation-decision-capture.ts` (capture-time decision snapshot) + `local-runtime-host.stagnation-containment-provenance.spm01c1.test.ts` | ALTERNATE (not exercised here) | Diagnostic/provenance publication on terminal channels; **not** an uncertainty-to-action controller for the selected transcript route. |
| Background terminal settlement / held results | `docs/architecture/task-lifecycle/03-background-command-containment.md` (owner `CommandJobManager`, `apps/vscode/src/sdk/command-job-manager.ts`; `BackgroundNotifyCoordinator`, `apps/vscode/src/sdk/background-notify-coordinator.ts`) | ALTERNATE (BWA/TOCA/EAC owned; not exercised) | Real controls **for background jobs**, with their own terminal commit / held-unconsumed / wake states. Different authority and different lifecycle from the foreground transcript route. |
| `ask:"completion_result"` row | `message-translator.ts:4043-4050` + `messageUtils.ts:123-130` + `buttonConfig.ts:164-172` | SELECTED | **Display label / UI anchor only.** It is filtered out of the rendered rows and drives the "Start New Task" button. It is not a control boundary and not a receipt. |
| Stop/hold triggered by an *uncertain outcome* | — | **NOT_ESTABLISHED** | No incumbent mechanism converts an indeterminate/absent result into a hold, refusal to continue, or refusal to repeat. Nothing was designed or exercised in this ACT. |

Answer (C5): the incumbent containment owners are the **operator cancel path** (SdkTaskControlCoordinator, an
acknowledgment not rollback), the **approval/admission authority** (HAA-01/VTK-AA), and the **background
settlement/wake machinery** (BWA/TOCA/EAC) — none of which is an uncertainty-driven control. This ACT introduces no
containment, exercises no execution/continuation path, and claims no automatic containment, retry refusal or
continuation safety.

## C6 — Limits and handoff

| Boundary | State | Owner |
| --- | --- | --- |
| Foreground transcript evidence (this route) | Established: represented result + structured linkage survive writer→reader; projection preserves payload text, drops `toolCallId` / `is_error` structure | HAA-02 (this contract) |
| Admission / invocation knowledge | **Process-local only**; absent from persistence | HAA-02 (A1 gap remains) |
| Result-delivery gap / partial effect | No incumbent representation | HAA-02 (A2/A3 remain) |
| Background terminal settlement, wake, held results | Separate authority and lifecycle | BWA/TOCA/EAC |
| Restoration (`SdkSessionHistoryLoader.loadInitialMessages`, prefers live memory) | **NOT_EXERCISED** | Restoration ACT (out of scope) |
| Actual external effects | **NOT_ESTABLISHED** — no executor ran and none can be observed from the transcript | Effect owner / execution authority |
| Revision-safe editing between request and dispatch | Separate authority | HAA-03 |
| Artifact freshness of qualified SDK artifacts | Separate gate | SDK-AFV |

**First unestablished boundary:** the transition from "tool-call occurrence was admitted and invoked" to "a durable,
attributable record of that admission/effect exists" — it is invisible after persistence and has no incumbent
representation on the selected route. The incumbent owner for that gap is **HAA-02** (durable admission / effect
recovery), and the adjacent continuation/settlement owners remain BWA/TOCA/EAC.

## Coverage and limitations of composed source evidence
- Executed at this ACT: HAA-02-03 focused suite (4 passed, twice) and the parent HAA-02-02 readback/projection witness
  through the SDK-AFV launcher (9 passed, `FRESH_AFTER_REBUILD`). No new test file was added.
- Composed (not re-executed): HAA-02-01 admission/refusal source index (its `agent-runtime.ts` blob is identical to the
  current blob, so the citations hold verbatim); HAA-02-02 projection loss findings (message-translator/sdk-task-history
  blobs unchanged); EAC/TOCA/BWA background settlement material (referenced only as ownership, not as evidence).
- No breadth claim is made by search absence: every negative in C4/C5 is a *positive* source finding (the absence of a
  producer) backed by the cited code paths that would have carried it.


