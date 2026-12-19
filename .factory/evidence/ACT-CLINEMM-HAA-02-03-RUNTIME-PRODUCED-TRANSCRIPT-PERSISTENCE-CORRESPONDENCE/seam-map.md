# ACT-CLINEMM-HAA-02-03 — Seam map (W1, B1–B6)

Entry commit identity for all source citations: `93142c7998e8a8ab670dc93cbc27f047d58855fc`.

## B1 — Observation producer — SELECTED / REAL_PRODUCTION_SEAM (SYNTHETIC_REAL)
- Source: `sdk/packages/agents/src/agent-runtime.ts`
- Real `AgentRuntime` consumes the model stream. It handles assistant text via `case "text-delta"` (line 9501) and builds an assistant `text` part; it produces an assistant-role message with a runtime-assigned id.
- Data shape: `MessageWithMetadata` — `{ id, role: "assistant", content: [{ type: "text", text }], ts, ... }`.
- Substitution (explicit, peripheral): the model transport is a scripted inert `AgentModel` emitting `{type:"text-delta", text}` then `{type:"finish", reason:"stop"}` (no tool call, no provider, no external contact). This required the ACT's one bounded P1 correction: an initial `{type:"text"}` event was ignored by `AgentRuntime` (yielding "Model returned empty response"); corrected to `text-delta`.
- Limit: a tool_use/tool_result occurrence identity cannot be produced by this producer without dispatching a tool or fabricating a result protocol (both forbidden); tool identity is covered only at the seeded/writer boundary (see B4, P2-error).

## B2 — Runtime transcript accumulation/ownership — SELECTED / REAL_PRODUCTION_SEAM
- Source: `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`
- `handleRuntimeEvent()` (line 2542) → `syncConversationFromRuntimeMessage()` (2548/2800) → `conversation.replaceMessages(...)` (2805/2821).
- `getMessages()` (lines 995–996) returns the orchestrator conversation (`MessageWithMetadata[]`), i.e. LIVE MEMORY, distinct from persisted storage.
- Identity visible at this boundary: runtime-assigned message `id` + `content` text + `ts`. `agent.getMessages()` is what the host reads on the ordinary persistence trigger.

## B3 — Persistence trigger/selection — SELECTED / REAL_PRODUCTION_SEAM
- Source: `sdk/packages/core/src/runtime/host/local-runtime-host.ts`
- Ordinary trigger (observed in witness): `agentConfig.hooks.onEvent` (line 2114) guarded by `event.type !== "assistant-message"` (2116) → `invoke("persistSessionMessages", sessionId, liveSession.agent.getMessages(), systemPrompt)` (2122).
- Companion ordinary triggers (source, not all separately asserted): seeded-session persist at start (2292); abort flush (3966); turn completion invoke (4183); error-path persist (4205). Also `AgentEventBridge.persistMessages` path: `services/agent-events.ts:312-313` (`iteration_end`) → `runtime/host/local/agent-event-bridge.ts:32/69/137` → host invoke at `local-runtime-host.ts:711`.
- Selected call named: host `invoke("persistSessionMessages", ...)` on the `assistant-message` hook (2122) and turn completion (4183), invoked through the real `FileSessionService` (not merely an interface or scheduling request).
- Observation condition: a call-through spy (`vi.spyOn(service, "persistSessionMessages")`) records the invocation and then performs the genuine write; it does not replace the write or supply payload. Test settlement uses `await startSession(...)` (host awaits its persistence writes), not sleeps/fake clocks.

## B4 — Production serialization/storage — SELECTED / REAL_PRODUCTION_SEAM
- Writer: `sdk/packages/core/src/session/services/file-session-service.ts` (`FileSessionService`) → `UnifiedSessionPersistenceService.persistSessionMessages` → `sdk/packages/core/src/session/stores/session-manifest-store.ts` `persistSessionMessages` (lines 231–262): resolves row, `buildMessagesFilePayload(...)`, `JSON.stringify`, `writeFileSync(path, contents)` (line 249) to `row.messagesPath`.
- Target: the host-selected session id and its isolated temp `messagesPath` (disposable storage dir, never a real user session).
- Representation mapping observed on disk:
  - runtime assistant message `id`/`content` preserved (`withLatestAssistantTurnMetadata`, `sdk/packages/core/src/services/session-data.ts:123-...`, spreads the original message preserving `id` and `content`);
  - seeded `tool_use.id` and `tool_result.tool_use_id` (`call-haa0203-error`) preserved; `is_error: true` preserved;
  - seeded incomplete `tool_use` (`call-haa0203-incomplete`) persisted with no invented `tool_result`.

## B5 — Persisted readback — SELECTED / REAL_PRODUCTION_SEAM (parent-qualified boundary reused)
- Reader: `LocalRuntimeHost.readSessionMessages` (`local-runtime-host.ts:3549-3559`) → `readPersistedMessagesFile(row.messagesPath)` (imported at line 214). Same storage-backed reader as HAA-02-02; current source correspondence holds.
- Observed: readback identity equals producer/disk identity; structured error fields preserved.

## B6 — Projection and scope — COMPOSED (parent HAA-02-02) / display-only
- `SdkTaskHistory.getClineMessages` / `getSessionStatus` in `apps/vscode` is a display-only projection; per HAA-02-02 it preserves selected attributable text but drops structured occurrence IDs and `is_error` flags, and completion status is independent of result presence.
- Not executed in this core witness (composed from parent HAA-02-02 evidence). Structured identity is read only at the persisted/readback boundary that carries it.
- Excluded alternative routes: legacy host save mocks, `SdkMessageCoordinator` display handling, and direct interface calls to the writer (parent's `WRITER_READER_ROUNDTRIP_ONLY` scope).
