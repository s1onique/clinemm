# ACT-CLINEMM-HAA-02-06 — Seam map (W1, frozen BEFORE test addition)

Entry commit identity for all source citations: `83e9307b9b09c329c5e5137c8e84aae1fdc1bbdd`
(ENTRY_TREE `295e5a8f29001055deaad2f3e8ba8c5c920f3b69`, branch `main`,
origin `git@github.com:s1onique/clinemm.git`).

## S1 — Admission decision boundary — SELECTED / REAL_PRODUCTION_SEAM
- Source: `sdk/packages/agents/src/agent-runtime.ts` (`executeToolCalls` /
  `prepareToolExecution`).
- Last-synchronous admission revalidation at `agent-runtime.ts:13728`:
  `else if (prepared.admissionRevalidation && !prepared.admissionRevalidation())`.
  Fail-closed: `runtimeControlPlaneOutcome = selectControlPlaneOutcome({ hostDenied: true })`,
  result `{ code: "admission_authority_invalidated", ... isError: true }`
  (`agent-runtime.ts:13738-13749`). The executor is NOT invoked.
- `admissionRevalidation` is an IN-MEMORY closure captured from the host
  approval callback: `if (approval.approved && typeof approval.admissionRevalidation === "function")`
  (`agent-runtime.ts:13453`), held in the per-call `let admissionRevalidation`
  declared at `agent-runtime.ts:13160`.
- `toolExecutionInvoked` is a per-call IN-MEMORY `let` (`agent-runtime.ts:13633`).
  It is set ONLY at `agent-runtime.ts:13754`, immediately before
  `await prepared.tool.execute(...)` (`agent-runtime.ts:13755`). It is the
  production "did the executor boundary run?" authority.
- Therefore: NO durable/admission fact exists at this boundary; admission is a
  transient in-memory decision.

## S2 — Post-hoc disposition (display only) — REAL_PRODUCTION_SEAM (in-memory, NOT persisted)
- `executionDisposition` ("executed" | "rejected_before_execution") is stamped
  onto IN-MEMORY `prepared.toolCall.metadata` at `agent-runtime.ts:13900-13903`,
  AFTER the result is produced (post-hoc; NOT at/before the effect boundary).
- It is read back from `event.toolCall.metadata` in
  `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts:405-427`
  into the legacy `content_end` event (a runtime display event), and consumed
  for display in `apps/vscode/src/sdk/message-translator.ts:2544-2547`.
- This flow is an in-memory event/display path. It is NOT written into the
  session messages file (the persisted message type is
  `StoredMessageWithMetadata = LlmsProviders.MessageWithMetadata`,
  `sdk/packages/core/src/types/session.ts:93`, which has no admission or
  executionDisposition field).

## S3 — Persistence trigger — SELECTED / REAL_PRODUCTION_SEAM
- Ordinary trigger: `sdk/packages/core/src/runtime/host/local-runtime-host.ts`
  `agentConfig.onEvent` (line 2114) guarded by `if (event.type !== "assistant-message") return;`
  (line 2116) → `invoke("persistSessionMessages", sessionId, liveSession.agent.getMessages(), systemPrompt)`
  (line 2122). Companion triggers: seeded-session persist (line 2292); abort
  flush (line 3966); turn completion (line 4183); error-path persist (line 4205).
- Persisted representation is the assistant/user/tool message transcript
  (content parts: `tool_use`, `tool_result`). There is no admission record part.

## S4 — Production writer — SELECTED / REAL_PRODUCTION_SEAM
- `sdk/packages/core/src/session/services/file-session-service.ts`
  (`FileSessionService`) → `UnifiedSessionPersistenceService.persistSessionMessages`
  → `sdk/packages/core/src/session/stores/session-manifest-store.ts`
  `persistSessionMessages` (lines 231-262): resolves row, `buildMessagesFilePayload(...)`,
  `JSON.stringify(payload, null, 2)`, `mkdirSync(dirname(path), {recursive:true})`,
  `writeFileSync(path, contents, "utf8")` (line 249) to `row.messagesPath`.
- Ordering/ack: `writeFileSync` is a SYNCHRONOUS ordinary file write; it returns
  after the kernel accepted the write; there is no `flush`/fsync option here and
  no atomic rename on this path. This is an ordinary write, NOT crash-safe
  storage commitment.

## S5 — Fresh reader and reconstruction — SELECTED / REAL_PRODUCTION_SEAM
- `sdk/packages/core/src/runtime/host/local-runtime-host.ts`
  `readSessionMessages` (lines 3549-3560): resolves `row.messagesPath` (or
  manifest `messages_path`) → `readPersistedMessagesFile` (imported line 214).
- `sdk/packages/core/src/runtime/host/runtime-host-support.ts`
  `readPersistedMessagesFile` (lines 53-75): returns `[]` when path missing /
  empty / malformed (catch → `[]`); otherwise parsed `messages` array as
  `LlmsProviders.MessageWithMetadata[]`.
- A reconstruction consumer may be a fresh `LocalRuntimeHost` instance over the
  same storage; the reader is storage-backed (reads the messages file), not the
  in-memory conversation.

## First unestablished edge
There is NO occurrence-correlated, persisted admission fact. A newly constructed
reader over the persisted transcript sees at most a `tool_use` part (an intent /
pending call) and an optional `tool_result` part (a recorded outcome). It CANNOT
distinguish "admitted, outcome unrecorded" from "never admitted": both present as
a persisted `tool_use` with no `tool_result`. The runtime's transient
`toolExecutionInvoked` / `executionDisposition` are in-memory/display-only and
never reach the messages file. This is a SOURCE_GAP_CANDIDATE at S1↔S3↔S4.
