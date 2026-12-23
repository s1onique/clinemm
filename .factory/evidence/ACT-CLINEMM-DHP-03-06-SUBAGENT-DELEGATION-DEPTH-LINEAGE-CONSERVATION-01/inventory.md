# Bounded restriction / lineage inventory (W0.4–W0.5)

Source anchors use `path:line` at ClineMM comparison pin
`f53b976a1c92ebdb8b5c46627863230267dfefa2` (read-only; never advanced).

## 1. Lineage representation (authoritative shape)

| Fact | Anchor |
| --- | --- |
| `SessionLineage` = `{ parentSessionId?, agentId?, parentAgentId?, conversationId?, isSubagent: boolean }` — **no depth field** | `sdk/packages/shared/src/session/records.ts:26-32` |
| `SessionRow` persists the same lineage fields — **no depth** | `sdk/packages/core/src/session/models/session-row.ts:6-34` |
| `SessionManifestSchema` (`metadata: z.record(z.string(), z.unknown())`) — **no depth** | `sdk/packages/core/src/session/models/session-manifest.ts:6-28` |
| `SESSION_SELECT_COLUMNS` projects `parent_session_id`, `parent_agent_id`, `agent_id`, `conversation_id`, `is_subagent` — **no depth column** | `sdk/packages/core/src/session/models/session-row.ts:103-130` |
| `toSessionRecord` copies the lineage fields to the record — **no depth** | `sdk/packages/core/src/services/session-data.ts:202-230` |
| `toActiveSessionRecord` derives lineage from `sessionMetadata` — **no depth** | `sdk/packages/core/src/runtime/host/local/session-record.ts:9-52` |

## 2. Root convention

| Fact | Anchor |
| --- | --- |
| `isRootSessionRecord(row) = row.isSubagent !== true && !asTrimmedString(row.parentSessionId)` | `sdk/packages/core/src/runtime/host/history.ts:84-90` |
| `listSessions` `rootOnly` = `!row.isSubagent && !row.parentSessionId` | `sdk/packages/core/src/session/services/file-session-service.ts:124-144` |
| `manifestToSessionRecord` sets `isSubagent: false` (manifest carries no subagent identity) | `sdk/packages/core/src/runtime/host/history.ts:107-133` |
| `sessionRowFromManifest` sets `isSubagent: false, parentSessionId: null` | `sdk/packages/core/src/session/stores/session-manifest-store.ts:55-88` |

## 3. Spawn / delegation seams (no depth accounting, no cap)

| Fact | Anchor |
| --- | --- |
| `spawn_agent` tool input schema `{ systemPrompt, task }` — no depth | `sdk/packages/core/src/extensions/tools/team/spawn-agent-tool.ts:30-35,117-204` |
| `createSessionSpawnTool` — no depth | `sdk/packages/core/src/runtime/host/local/spawn-tool.ts:121-193` |
| `buildDelegatedAgentConfig` — no depth, no cap | `sdk/packages/core/src/extensions/tools/team/delegated-agent.ts:131-166` |
| `TeamChildSessionManager.buildSubsessionRow` sets `parentSessionId`, `parentAgentId`, `agentId`, `isSubagent: true` — **no depth** | `sdk/packages/core/src/session/team/team-child-session-manager.ts:74-124` |
| `makeSubSessionId` encodes `<root>__<agent>` — no depth segment | `sdk/packages/core/src/session/models/session-graph.ts:9-17` |
| `sessionHistoryOrigin` metadata `{ mode, version?, trigger? }` — no depth | `sdk/packages/core/src/session/history-origin.ts:7-18` |

## 4. Effective configured ceiling (MPORTANT — ABSENT)

**No effective maximum-depth cap exists in ClineMM production source.** No
ceiling owner, no numeric bound, no depth arithmetic, no decision boundary that
rejects an over-depth spawn.

## 5. Negative-search receipts (bounded, not a universal absence claim)

| Query | Result |
| --- | --- |
| `delegationDepth` (production TS) | 0 occurrences |
| `subagentDepth` (production TS) | 0 occurrences |
| `delegation_depth` (production TS) | 0 occurrences |
| `depth` in `sdk/packages/core/src/session/`, `.../extensions/tools/team/`, `sdk/packages/shared/src/session/`, `.../runtime/host/` | 0 occurrences |
| `maxDepth` (repo-wide TS) | only unrelated: `extensions/tools/executors/search.ts` (file walk), `OpenTelemetryAdapter.ts` (telemetry flatten), `apps/vscode/src/sdk/tdp04/profile.ts` (graph profiler), `task-state.explorer.test.ts`, `structured-data-inspection.ts` — none delegation-related |

## 6. Factory/TWL work-item hierarchy vs session lineage

Factory work-ledger / TWL item hierarchy (parent/child ledger items) is a
**separate** work-management structure. Its naming coincidence with session
lineage is **not** evidence of the other. No depth field in the session lineage
is inferred from any Factory/TWL structure.

## 7. Marked-absent evidence (explicit)

- No persisted delegation-depth field.
- No maximum-depth check / cap.
- No depth-restriction owner.
- No numeric depth domain.
- No decision boundary enforcing a depth ceiling.
- No restoration path re-establishing a depth ceiling.

These absences are the basis for `DEFER_UNESTABLISHED_RESTRICTION` → D2.
