# ACT-CLINEMM-HAA-02-02 — Seam map (S1–S6) at ENTRY_HEAD `a9e8d6e88`

All paths are repository-relative; line ranges are inclusive and were read on the entry
subject. `@cline/core` source is consumed source-direct through the base-route stub; the
closure packages (`@cline/shared`, `@cline/llms`, `@cline/agents`) are consumed as
compiled dist verified by the SDK-AFV-01 prerequisite.

## S1 — persisted representation (SELECTED)
- Persisted transcript file: per-session `messages.json`, written by the production writer
  as `{ messages: MessageWithMetadata[], ... }` (array form also accepted by the reader).
- Session status: persisted on the session row (`SessionRow.status`) and in the session
  manifest (`SessionManifest.status`); status vocabulary from
  `sdk/packages/shared/src/session/records.ts:1-24` — `idle|running|pending|completed|failed|cancelled`.
- Occurrence linkage: assistant `tool_use` block `{ type: "tool_use", id, name, input }`;
  user `tool_result` block `{ type: "tool_result", tool_use_id, content, is_error? }`;
  linkage is by `tool_use_id` == `tool_use.id`. Error representation is the `is_error`
  boolean on the result block. These are the exact shapes written in the witness fixtures
  and observed verbatim in the persisted file.

## S2 — storage writer (SELECTED, real, exercised)
- `FileSessionService extends UnifiedSessionPersistenceService`
  (`sdk/packages/core/src/session/services/file-session-service.ts:278`, ctor `:279-287`,
  sessions dir injected).
- `createRootSessionWithArtifacts` (`sdk/packages/core/src/session/services/persistence-service.ts:107-185`)
  — writes session row, manifest, initial messages artifact; accepts `status`.
- `persistSessionMessages` (`sdk/packages/core/src/session/stores/session-manifest-store.ts:231-266`)
  → `buildMessagesFilePayload` → JSON written to `row.messagesPath`.
- `updateSessionStatus` (`persistence-service.ts:190-225`) — available; the witness sets
  status at create time via the same production writer.
- Witness instantiates `new FileSessionService(isolatedSessionsDir)` and calls the real
  writer; the persisted bytes are asserted on disk before readback. No fixture helper or
  custom adapter seeds the file.

## S3 — storage reader (SELECTED, real, exercised)
- `LocalRuntimeHost` (`sdk/packages/core/src/runtime/host/local-runtime-host.ts`),
  constructed with `{ distinctId, sessionService }` (source-direct via stub), no active
  in-memory sessions.
- `readSessionMessages` (`local-runtime-host.ts:3549-3560`) → `getRow` (`:4934`) →
  `listRows` → persisted rows → `row.messagesPath` → `readPersistedMessagesFile`
  (`sdk/packages/core/src/runtime/host/runtime-host-support.ts:53-74`) — disk read;
  returns persisted messages verbatim.
- `getSession` (`local-runtime-host.ts:3006-3016`) → `getRow` → `toSessionRecord` (status source).
- `listSessions` (`local-runtime-host.ts:3200`) and storage `listSessions`
  (`persistence-service.ts:520-533`) runs `reconcileDeadSessions` (`:577`), which reads
  `isPidAlive` (`:434`, `:454`). Fixtures are created with `pid: process.pid` so a
  non-terminal status is not reconciled to `failed`.
- Decisive storage-backed control in the witness: deleting `messagesPath` on disk removes
  the projected transcript rows while the session status remains readable.

## S4 — history consumer (SELECTED, real)
- `SdkTaskHistory.getClineMessages` (`apps/vscode/src/sdk/sdk-task-history.ts:614-649`):
  `getSdkRecord` (`:610-612`, `host.get`) → `host.readMessages` → `sdkMessagesToClineMessages`
  with `finalTurnCompleted: sdkRecord?.status === "completed"` (`:640`) and `cwd` (`:642`).
- `SdkTaskHistory.getSessionStatus` (`sdk-task-history.ts:685-691`) returns
  `sdkRecord?.status`.
- Host selection: `getActiveHistoryHost` (`sdk-task-history.ts:310-317`) takes
  `options.sessions.getActiveSession()?.sdkHost` when it has `listHistory` and is not cloud.
  The witness bridge delegates `get` → `LocalRuntimeHost.getSession` and `readMessages` →
  `LocalRuntimeHost.readSessionMessages`; `listHistory` exists only for the presence guard
  and is asserted never called (`listHistoryCalls === 0`).

## S5 — projection (SELECTED, real)
- `sdkMessagesToClineMessages` (`apps/vscode/src/sdk/message-translator.ts:3423-4054`),
  `MessageTranslatorState` (`:228-319`, ctor `:301`).
- `run_commands`/`execute_command` projection: `finalizePersistedToolUse` →
  `agentEventToMessages` content_start/content_end; say:`command` row text is
  `<commandText>\nOutput:\n<output>` when a result is present, or just `<commandText>`
  when no matching result exists; an error result becomes `Error: <text>` inside the
  output section (`extractCommandText` `:1629-1645`; command branch `:1778`).
- Generic tools: say:`tool` row with ClineSayTool JSON; an `is_error` result pushes an
  additional say:`error` row whose text is the result text.
- `finalTurnCompleted !== false` gates `endFinalTurn()` (`:3818`, call site `:4033`);
  `endFinalTurn` emits the `done` event, whose `completed` branch emits no rows. The
  trailing `ask:"completion_result"` row is emitted whenever `!wasErrorSeen()`
  (`:4043-4050`), independent of session status and of tool-result presence.
- Survives: tool input text, result payload text, error text, row ordering, `partial`,
  `commandCompleted`. Does NOT survive: `toolCallId`/`tool_use_id` (ClineMessage carries
  no such field), `is_error` as a structured boolean (only as text), and session status on
  the row projection (status is observable via `getSessionStatus` only).

## S6 — restoration distinction (NOT_ESTABLISHED / out of scope)
- `SdkSessionHistoryLoader.loadInitialMessages` reads `readCurrentMessages`
  (`readLiveMessages ?? readMessages`) — a distinct restoration path preferring in-memory
  live messages. This witness does not exercise it and makes no process-restart or
  crash-durability claim.

## Substitutions (peripheral, inert)
- `../legacy-state-reader` mocked to answer empty (no legacy task, no real user data dir).
- `@/shared/services/Logger` mocked to silence logs.
- No decisive writer/reader/translator is mocked. No live provider or tool executor runs.

