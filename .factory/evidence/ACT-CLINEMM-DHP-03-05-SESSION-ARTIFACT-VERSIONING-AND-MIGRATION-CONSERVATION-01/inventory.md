# Format / compatibility inventory and source-refinement map

## Selected artifact family

| Item | Value | Source anchor |
| --- | --- | --- |
| Artifact | `<sessionId>.messages.json` | `sdk/packages/core/docs/messages-contract-v1.md` |
| Current version | `1` | `buildMessagesFilePayload` (`sdk/packages/core/src/services/session-data.ts:334-359`) emits `version: 1`; doc "version 1" |
| Current shape | `{ version:1, updated_at, agent, sessionId, taskType?, origin, messages[], system_prompt? }` | `buildMessagesFilePayload`, doc lines 18-33 |
| Writer | `buildMessagesFilePayload`, `writeEmptyMessagesFile` | `sdk/packages/core/src/services/session-data.ts:334-380` |
| Write publication boundary | `SessionManifestStore.persistSessionMessages` → `writeFileSync` | `sdk/packages/core/src/session/stores/session-manifest-store.ts:231-266` |
| Reader | `readPersistedMessagesFile` → `decodePersistedMessagesFile` | `sdk/packages/core/src/runtime/host/runtime-host-support.ts` |
| Legacy supported shape | bare JSON array of messages (pre-versioned) | `runtime-host-support.test.ts` writes a bare array; `history.test.ts` too |
| Historical migration | NOT_APPLICABLE | writer emits literal `version: 1` at every observed history point (`f4fe3d36e`..HEAD) |

## Version / shape classification (post-repair)

| Raw input | Classification | Disposition |
| --- | --- | --- |
| `{version:1, messages:[...]}` (+ unknown additional keys) | `current-v1` | supported |
| bare JSON array | `legacy-bare-array` | supported (no format advance) |
| `{version:n, ...}` n≠1 (e.g. 2, 3) | refused `unsupported-version` | refused |
| `{version:"1", ...}` (non-number) | refused `unsupported-version` | refused |
| `{messages:[...]}` (no version) | refused `unversioned-object` | refused |
| `{version:1}` (no messages array) / scalar / other | refused `unknown-shape` | refused |
| non-JSON / empty | refused `malformed` | refused |

## Related artifacts (not this family; unchanged)

- `SessionManifestSchema` (`sdk/packages/core/src/session/models/session-manifest.ts`) —
  `version: z.literal(1)`, already strict (returns undefined on mismatch).
- `SessionCompactionStateSchema` (`sdk/packages/core/src/session/models/session-compaction.ts`) —
  `version: z.literal(1)` (safeParse refusal).
- `sessions.index.json` (`file-session-service.ts`) and team store
  (`team-persistence-store.ts`) — `version === 1` check with refusal/fallback.
- Durable tool-result reference store (DHP-03-02/C1) and admitted/settlement
  store (DHP-03-04/C3) — disjoint families, untouched.

## Source-refinement map

| Obligation | Production seam | Model | Witness / oracle |
| --- | --- | --- | --- |
| F1 version/shape admission | `decodePersistedMessagesFile` | `Classify` | classification rows 10 |
| F2 deterministic dispatch / version relation {1} | `decodePersistedMessagesFile` | `AdmittedVersion`, `Classify` determinism | classification + current identity |
| F3 semantic/identity conservation | `readPersistedMessagesFile` (returns stored messages verbatim) | `ReadMessages` | R4 witness, read-only rows |
| F4 read/write & refusal separation | reader is read-only; writer `buildMessagesFilePayload` | `ApplyStep` (`StepRead`/`StepPrepare`/`StepPublish`) | read-only rows + publication rows |
| F5 reentry/retention conservation | repeated reads; version not bumped | `F5_*` lemmas | R5/R6 witness |
| F6 nonvacuity/composition | reachable states | `F6_*` lemmas | 21 oracle rows pass |

## Unobserved boundaries

Physical durability/fsync/power-loss/native-restart/interprocess atomicity are
not claimed; the write boundary is the incumbent `writeFileSync`/atomic-write
machinery, unchanged by this ACT.
