# CFP04 — LOCAL TRANSITION CONTRACT (bounded, source-only)

ACT: ACT-CLINEMM-VTK-CFP-04 (Epic VTK-CFP; parent ACT-CLINEMM-VTK-CFP-03)
Connected local fixture: `sdk/packages/core/src/runtime/host/cfp04.local-concurrency-recovery.witness.test.ts`
Machine-readable scenarios: `CONCURRENCY-RECOVERY-WITNESSES.json`
Evidence class: `SYNTHETIC_REAL_PRODUCTION_SEAM` — real `LocalRuntimeHost`, real
`FileSessionService` over a REAL disposable directory, real production compaction
seam/queue/persistence/read/parse/projector/restore paths; deterministic
summarizer double and a test-only held-write gate + clock control. **NOT LIVE.**

## 1. Declared state components (contract)

| Component | Meaning | What the witness must show |
| --- | --- | --- |
| **T** — canonical transcript | independent persisted source; compaction-only activity must not rewrite it; explicit authorized appends may change it | persisted canonical transcript read back through the real store (`host.readSessionMessages`) before/after; `extractVerifiedToolOutcomes(canonicalSourceMessages(...))` identities |
| **A** — registered authority | the bounded fact domain compared by canonical source record identity, value and status; changes only through named legitimate events | independent expected records derived from the canonical fixture; carried records compared exactly (CFP-03 `compareExactFacts`) |
| **B** — compaction sidecar boundary | representation: scope (`conversation_id`), prefix binding (`source_prefix_hash` + `source_message_count`), cut-off ordering (`updated_at`) | parsed durable sidecar (`readSessionCompactionState` + `parseSessionCompactionState`) and on-disk bytes |
| **C** — deterministic carried projection | exact expected values for the supported fields inside scope/capacity | `projectSessionCompactionState(state, canonical)` → `factsOfProjection` compared exactly |
| **N** — narrative | untrusted, not authoritative | adversarial narrative accepted as prose while carried facts stay exact (W1-C03F) |
| **E** — authorized events | ordered identity/multiplicity/effect | the two canonical appends in the formal schedule witness; no event inferred from chronology |

## 2. Bounded fact domain (unchanged from CFP-03)

- Class `EvidenceAndVerification`, scope = conversation/session, verified
  tool-outcome records: alias order (`ev-N`, **publication-local**), published tool
  label (`run_commands`), verified status (`succeeded`), subject classifications
  (`echo`, `ls`, `pwd`, `cat` — a FINITE allowlist; a non-allowlisted command is
  carried with an EMPTY subject list and the fact still survives), command count.
- Canonical `toolUseId` / provenance is **deliberately NOT carried**; canonical
  identity is checked INDEPENDENTLY over the persisted canonical transcript.
  W1-C03F proves the carried line does NOT contain the canonical ids.
- Fixture outcomes stay BELOW `MAX_CARRIED_OUTCOMES = 12` (CFP-05 owns capacity /
  overflow / adversarial selection).

## 3. Production seam (verified source anchors)

| Step | Source |
| --- | --- |
| candidate created over the whole canonical transcript | `extensions/context/compaction.ts` `createSessionCompactionState` (state-aware `prepareTurn`) |
| `saveState` adapter -> `persistActiveSessionCompactionState(active, state, sourceMessages, abortSignal)` | `runtime/host/local-runtime-host.ts` L1584-1670 |
| admissibility BEFORE the queue: `canPersistCompactionState` (conversation scope + `projectSessionCompactionState !== undefined`) | L3363-3390, L3415-3444 |
| per-session write QUEUE `enqueueCompactionStateWrite` (`session.compactionStateWriteQueue`) | L3509-3527 |
| durable-commit abort check (`abortSignal?.aborted`) | L3465-3467 |
| stale guard `isIncomingCompactionStateStale` (count compare; else `updated_at` strict `<`) with unprojectable-current fallback to timestamp | L300-311, L3468-3498 |
| durable replacement `persistSessionCompactionState` -> `SessionManifestStore` -> `writeFileAtomic` (temp + rename) | `session/stores/session-manifest-store.ts` L316-324, `session/stores/atomic-file.ts` |
| in-memory install `session.compactionState = state` AFTER the durable write | L3504 |
| read: `readSessionCompactionState` drains the queue when resident | L3321-3340 |
| project: `projectSessionCompactionState` (prefix <= transcript length + prefix hash; canonical TAIL appended) | `session/models/session-compaction.ts` L229-259 |
| restore: continuation / read-only resume reads the persisted state and adopts it only when it projects | L977-1018 |
| canonical transcript persistence/read | `persistSessionMessages` -> `session-manifest-store` L231-266; `host.readSessionMessages` L3549-3560 |

**Observed source semantics (recorded, not invented):**
1. A canonical APPEND during compaction leaves the installed prefix VALID (`projectSessionCompactionState` accepts `source_message_count <= |transcript|`). The old cut-off is NOT stale; the candidate commits and the projection appends the canonical tail (Q02a).
2. Stale ordering: inside the queued action the guard compares the incoming candidate against the installed state ONLY when the installed state still projects over the candidate's own `sourceMessages` list. When the installed state covers a LONGER prefix than the candidate's source (`projectSessionCompactionState === undefined`), the guard falls back to `Date.parse(incoming.updated_at) < Date.parse(current.updated_at)`. Consequences (both observed):
   - SAME cut-off + EARLIER `updated_at` is refused `stale_state` (Q01a, seam with deterministic test-only clock);
   - SHORTER cut-off + LATER `updated_at` would be ADMITTED by that fallback — a **model-correspondence distinction** against the CFP-02 `IsStale`/`FreshBoundary` (count-dominant) predicate; NOT claimed as a stale refusal anywhere in this ACT.
3. Equal cut-off AND equal timestamp are ADMITTED (strict `<`), last-writer-wins; strictly older at equal cut-off is REFUSED `stale_state` (Q01c, public `updateSessionCompactionState`).
4. `saveState` failures: seam reports `installed:false` with a reason (`cancelled` | `persistence_failed` | `stale_state`) and publishes no `compacted` notice; a refusal returns no replacement transcript.

## 4. Phase/observation points used by the fixture

`constructed` (candidate created in the seam) -> `enqueued` (queue pointer identity changed: `Reflect.get(manager,"sessions").get(id).compactionStateWriteQueue`) -> `at-store` (held-write gate entered `persistSessionCompactionState`) -> `written` / `refused` (durable readback) -> `installed` (in-memory `session.compactionState`, observed via `readSessionCompactionState`) -> `acknowledged` (notice `compacted` / `compaction-skipped`) -> `projected` (named deterministic consumer `projectSessionCompactionState`) -> `recovered` (fresh host over the same files).

Controls: `createGate`/`drainMicrotasks` (deterministic promise gate, no sleeps), `rejectBeforeWrite` (throws BEFORE the real write), `failAfterWrite` (real write then throw — acknowledgment-failed window), `vi.useFakeTimers({ toFake: ["Date"] })` for the deterministic candidate stamp.

## 5. Failure model (what execution actually witnesses)

- **Q05 witnesses graceful in-process host recreation over the SAME persisted files** (fresh `FileSessionService` + fresh `LocalRuntimeHost`, session resumed read-only from the DISK transcript).
- NOT power-loss crash consistency, NOT fsync/rename atomicity across arbitrary files, NOT general durable linearizability, NOT independent-process restart.
  `PROCESS_ABRUPT_EXIT = NOT_EXECUTED` (no isolated harness available; no disruptive fault injection attempted).
