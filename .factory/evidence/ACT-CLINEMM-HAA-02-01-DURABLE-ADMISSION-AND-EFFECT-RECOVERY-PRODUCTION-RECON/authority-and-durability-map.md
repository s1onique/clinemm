# ACT-CLINEMM-HAA-02-01 — authority and durability map (R1–R6)

Entry HEAD `e043f964631b438c2367ec2013f96f387b648aca`, tree `21dc9c9a60841fec73222233dcaad7d98abe1be7`.
All refs are `path:lines` at that tree; blobs in `source-index.json`. Classes: SELECTED / CONDITIONAL / ALTERNATE / TEST_ONLY / NOT_ESTABLISHED.

## Selected route (SELECTED)

model-issued tool-call batch
→ `AgentRuntime.executeToolCalls` (sdk/packages/agents/src/agent-runtime.ts:12939)
   · prepares ALL occurrences sequentially: `prepareToolExecution` (12945)
   · executes by executionMode: sequential, or `executeParallelGroup` (12974/12990)
→ `prepareToolExecution` (13114) → host approval callback
→ `SdkInteractionCoordinator.handleRequestToolApproval` (apps/vscode/src/sdk/sdk-interaction-coordinator.ts:414)
→ auto-ALLOW admission guard composition (631-635) | manual ASK pending
→ LAST-SYNCHRONOUS admission revalidation (agent-runtime.ts:13728) → `tool.execute` (13755)
→ `createVscodeRunCommandsTool` (apps/vscode/src/sdk/vscode-run-commands-tool.ts:967-968) → `createShellTool` (sdk/packages/core/src/extensions/tools/definitions.ts:895) → shell executor (effect)
→ `tool-result` message part (agent-runtime.ts:13970)
→ `SdkMessageCoordinator.appendMessages` (sdk-message-coordinator.ts:73) → `MessageStateHandler.addMessages` (task-proxy.ts:87)
→ cancel ingress: `SdkTaskControlCoordinator.cancelTask` (sdk-task-control-coordinator.ts:173)

ALTERNATE routes only constrained, not derived: `background-notify-coordinator.ts` permit/committed tool-result handoff (BWA/TOCA owned, SI-17); `sdk-session-event-coordinator.ts` completion-proposal/epoch dedupe (EAC/TOCA owned, SI-18).
TEST_ONLY: the HAA-01-C2 witness harness (scripted model transport, counted shell executor, fixture `this`, inert StateManager reader, mocked `@core/storage/disk.saveClineMessages`).

## R1 — Occurrence and admitted revision

| Fact | Where | Class | Note |
|---|---|---|---|
| occurrence identity | `toolCallId` at agent-runtime.ts:13761; `tool-result` part carries `toolCallId` (13970) | SELECTED | per-occurrence, not per-arguments |
| run/iteration identity | `sessionId`, `agentId`, `conversationId`, `runId`, `iteration` (13756-13760) | SELECTED | task/episode context of the call |
| approval request identity | `correlationId = newV2CorrelationId()`, `commandDigest = v2CommandDigest(request.input)` (sdk-interaction-coordinator.ts:435-436) | SELECTED | audit correlation only; equal arguments ⇒ equal digest ⇒ NOT an occurrence identity |
| authority owner fence | `approvalOwnerSessionId`, `approvalOwnerEpoch`, `getMinter().epoch` (631-635) | CONDITIONAL (auto-ALLOW path only) | epoch is process-local |
| effective argument revision | approved object = raw tool input; no source revision / file digest in the approval or shell-tool input | NOT_ESTABLISHED for command route | consistent with HAA-03-01 |

Answer: an occurrence is identified by `toolCallId` within (`sessionId`,`agentId`,`conversationId`,`runId`,`iteration`). No durable identity beyond the transcript `tool-result` part is written. Similar arguments do NOT identify the occurrence.

## R2 — Admission and persistence

- Last enforcing admission boundary: agent-runtime.ts:13728–13755. `prepared.admissionRevalidation` false ⇒ `admission_authority_invalidated`, control-plane host-denied, executor NOT invoked (13741-13749); otherwise `toolExecutionInvoked = true` (13754) then `tool.execute` (13755).
- Guard capture: only when `approval.approved` and the host provided a function (13453-13454, 13480). Auto-ALLOW composes it (631-642); the manual ASK path composes nothing → CONDITIONAL coverage.
- Persistence: NOT_PRESENT_BEFORE_EFFECT. `toolExecutionInvoked`, the approval result, the guard closure and the pending slot are in-memory. No write-ahead admission record precedes `tool.execute`.
- Intent/preparation vs admission: `prepareToolExecution` (13114) prepares every occurrence before any execute (12945) — preparation is NOT admission; admission is the guarded executor call.

## R3 — Effect and observation

- Effect begins inside the executor reached from `createShellTool(createVscodeShellExecutor(...))` (vscode-run-commands-tool.ts:968). Executor spawn internals NOT_ESTABLISHED in this bounded recon.
- Signals: `toolExecutionInvoked=true` (13754) establishes "invoked" (also on throw); `output`/`isError` establishes returned result; `signal: abortController?.signal` (13762) is the cancel channel.
- Unknown: whether the external effect occurred when no result returns (process death, mid-flight abort, lost notification). The runtime holds no durable started/effect record.

## R4 — Result ingress and ownership

- Foreground selected route: single awaited promise → `tool-result` part keyed by `toolCallId` (13970). No asynchronous redelivery ingress for this route (no permit/job id).
- Correlation ⇒ settlement: NO. `MessageStateHandler.addMessages` keys by `message.ts` (task-proxy.ts:89) — a repeated observation with a new `ts` appends a second row.
- Duplicate identity handling exists in adjacent, differently-scoped mechanisms: permit attach `already_attached` (background-notify-coordinator.ts:225-244), duplicate resolution idempotency signal (526-527), `observeCompletionProposal` per toolCallId (sdk-session-event-coordinator.ts:1414-1422), dedupe sets keyed by (sessionId, epoch) (~3587). None is a per-toolCall result dedupe/settlement for the selected route.

## R5 — Terminal persistence

- In-memory accumulation: `MessageStateHandler` (task-proxy.ts:78-121) — no disk write.
- `SdkMessageCoordinator` holds a `saveClineMessagesTimer` field but contains NO production call of `@core/storage/disk.saveClineMessages` (grep; only tests mock it) → the HAA-01-C2 fixture mock is not a readback.
- Actual readback route: `SdkTaskHistory.getClineMessages` (sdk-task-history.ts:614) → `host.readMessages(taskId)` (625) → `sdkMessagesToClineMessages` (626). `finalTurnCompleted` is true only when `sdkRecord.status === "completed"` (640); the comment (630-641) treats idle/running/pending/missing as UNKNOWN outcome.
- Durability scope: successful storage API call and restart readback NOT_ESTABLISHED for the selected route; crash/power-loss durability NOT_CLAIMED. `session-host.ts:51,206-208` notes the persisted transcript may lag the live conversation; `readCurrentMessages` prefers live memory (214-218).

## R6 — Restoration and reconciliation

- `SdkSessionHistoryLoader.loadInitialMessages` (sdk-session-history-loader.ts:6-44): readCurrentMessages → sanitize → return; fallback `getSavedApiConversationHistory` (27).
- Surviving facts: status (`completed|cancelled|failed|idle|running|pending|missing`), persisted messages, `tool-result` parts and `toolCallId`s for display.
- NOT_PRESENT: no selected continuation/reconciliation decision keyed on admission or effect state; nothing records "admitted but outcome unknown"; no stale-authority check in the restore path. Approval is never reconstructed from the transcript (VTK-AA/VTK-AA-01 retain that authority).
- Honest-status boundary that DOES exist: unknown outcome is not styled as completion (640 + comment 630-641).

## Existing focused test inventory (R1–R6)

| File | Role | Executed this ACT |
|---|---|---|
| apps/vscode/src/sdk/__tests__/act-clinemm-haa-01-c2.composite-decline-stop-result-correlation.host.test.ts | C2-CHECKPOINT, R09a/b/c, R10a/b/c, R11a/b/c, R11c (duplicate approval response), C2-AUDIT | YES 11/11 PASS (`raw/02`) |
| apps/vscode/src/sdk/__tests__/act-clinemm-haa-01-c1.approval-revision-dispatch-correspondence.host.test.ts | C1 approval revision/dispatch correspondence | NO |
| apps/vscode/src/sdk/__tests__/act-clinemm-haa-01.tool-call-authority-c10.host.test.ts | C10 rows on the same harness | NO |
| apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.approval-lifecycle.host.test.ts, …response-ownership.host.test.ts, …c3-c3-c3.host-authority-revocation.host.test.ts | VTK-AA approval/revocation ownership | NO |
| apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts, host-owned-terminal-settlement01.*, terminal-wake-settlement-race01.twsr01.test.ts | committed tool-result handoff / host terminal settlement (BWA/TOCA/EAC owned) | NO |
| apps/vscode/src/sdk/__tests__/structured-command-join01.bwa02c*.test.ts | structured command join (BWA owned) | NO |
| apps/vscode/src/sdk/__tests__/completion-observation-authority-convergence01.eac10.w1-w3.test.ts, execution-authority-convergence03.eac03.persistence-roundtrip.test.ts | EAC completion/persistence | NO |
| apps/vscode/src/sdk/__tests__/task-work-ledger.fvor01.observation-identity.test.ts, task-work-ledger.dependency-settlement-recovery01.*.test.ts | work-ledger identity/settlement recovery | NO |
| apps/vscode/src/sdk/sdk-cloud-session-coordinator.test.ts (constructs `SdkTaskHistory` with injected options) | existing dependency-injection seam usable for an isolated readback fixture | NO |

No witness in the list — executed or not — is a durable effect receipt; none closes A2/A4 as classified in `discriminator-register.md`.

## Transition/observation table (incumbent names only)

| State | Established by | Durable? |
|---|---|---|
| requested/prepared | `prepareToolExecution` result in `executeToolCalls` (12945) | no |
| authorized (auto-ALLOW) | `commandEval.approved` + composed guard (631-642) | no |
| admitted | `toolExecutionInvoked=true` + `tool.execute` (13754-13755) | no |
| effect observed completed | executor returned; `tool-result` part (13970) | transcript only (write durability NOT_ESTABLISHED) |
| cancellation accepted pre-admission | `clearPending` (190) + epoch fence (228/262); occurrence denied (HAA-01-C2 R10c) | no |
| cancellation accepted post-admission | fence raised; already-admitted work continues/settles (HAA-01-C2 R10b) | acknowledgment ≠ rollback |
| result delivered | `tool-result` part | no |
| result persisted | SDK session host messages (read via 625) | scope not established here |
| terminal outcome reconstructed | status + `sdkMessagesToClineMessages` (626) | status is the only terminal discriminator |
| effect unknown / partial | no incumbent representation on the selected route | — |
