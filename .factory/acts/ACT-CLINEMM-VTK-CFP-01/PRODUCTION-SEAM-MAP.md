# ACT-CLINEMM-VTK-CFP-01 — Production Seam Map (W1)

Date: 2026-12-19
ENTRY_HEAD: 32f3acf2b263a75bb47719053c37eac92ef41292
ENTRY_TREE: eea138a90fb73100c8caed122a057820cf674032
Branch: main · origin git@github.com:s1onique/clinemm.git
Execution class: source-only reconnaissance (no production behavioral change).

All `path:line` references are anchored to ENTRY_HEAD above.

## 1. Call graph — production compaction paths

Two reachable classes of compaction exist in this checkout. Both converge on
`createContextCompactionPrepareTurn` (`sdk/packages/core/src/extensions/context/compaction.ts:1119`)
and both install their result as a **`SessionCompactionState` sidecar**
(`sdk/packages/core/src/session/models/session-compaction.ts:25`) via a host
`saveState` / `updateSessionCompactionState` call. The canonical transcript is
NOT replaced; the sidecar is the projection input that is prepended to later
provider requests.

### 1a. Automatic (per-prepareTurn) compaction — core SDK

```
agent loop prepareTurn
  -> createCompactionStateAwarePrepareTurn(...)          core/.../compaction.ts:2670
       const existingState = input.getState?.()          :2879   (read existing sidecar)
       projectSessionCompactionState(existingState, msgs) :2881  (project if still valid)
       ...
       -> createContextCompactionPrepareTurn(...)         :1119   (decision + summarizer)
            decision arithmetic (maxInputTokens / usedTokens)      ~:1400-1520
            diagnostics observation                                 :1520
            captureCompactionDecisionCandidate (private opt-in)    :1560
            publishCompactionShadowObservation(sink, observation)  :1586   <-- HEP SHADOW SEAM
            decline branch (auto && !shouldCompact) -> return undef :1608
            PCK checkpoint generation (opt-in seam)                 :1660+
            strategy: basic | agentic (runAgenticCompaction)        ...
            build nextState = createSessionCompactionState(...)     :3138 / :3630
            if (!isInstallationCancelled(abortSignal))              :3152
              installed = normalizeInstallationOutcome(
                await input.saveState?.(nextState, msgs, abortSignal) )  :3154  <-- COMMIT CALL
              if (!installed.installed) -> return original msgs      :3161-3218
              else -> publishWorkingContextEstimate(contractedMessages) :3220
       ...
  -> provider request built from projection (sidecar.messages ++ canonical tail)
```

A second in-path install sequence exists at `:3630-3684` (the same
`createSessionCompactionState` + `input.saveState?.(...)` sequence inside
`createCompactionStateAwarePrepareTurn`'s durable-commit handling).

### 1b. Manual compaction — VSCode adapter

```
SdkController.compactTask
  -> SdkCompactionCoordinator.runCompaction                     apps/vscode/src/sdk/sdk-compaction-coordinator.ts:351
       messages = await sdkHost.readMessages(sessionId)          :359
       config = sessionConfigBuilder.build(...)                  :367
       enterCompactingPhase() (canonical phase -> "compacting")  :381
       -> runCompactionInPhase(...)                             ...
            -> compactSessionMessages({...})                    apps/vscode/src/sdk/sdk-compaction.ts:111
                 -> createContextCompactionPrepareTurn(cfg,{mode:"manual"})  sdk-compaction.ts:129
                 -> compact({ messages, apiMessages, ... })   sdk-compaction.ts:158
                 -> result.messages / createSessionCompactionState(...)  sdk-compaction.ts:262
            -> input.updateSessionCompactionState(sessionId, result.compactionState)  coordinator:579  <-- COMMIT CALL
            -> emitCompactionRow(terminal) + postStateToWebview
       finally { restorePhase(); postStateToWebview() }
```

`SdkSessionHost.updateSessionCompactionState`
(`apps/vscode/src/sdk/vscode-session-host.ts:1633`) delegates to
`LocalRuntimeHost.updateSessionCompactionState`
(`sdk/packages/core/src/runtime/host/local-runtime-host.ts:3260`).

### 1c. Durable commit / linearization point — LocalRuntimeHost

```
LocalRuntimeHost.updateSessionCompactionState                     local-runtime-host.ts:3260
  activeSession branch:
    read persisted messages; hasPersistedSource                 :3276-3282
    canPersistCompactionState(...) (projection guard)           :3285
    activeSession.agent.restore(persistedMessages)              :3297
    persistActiveSessionCompactionState(activeSession, state, …) :3299
      -> enqueueCompactionStateWrite(session, async () => {       :3448
           if (abortSignal?.aborted) return {updated:false,reason:"cancelled"}  :3462  <-- durable refusal
           stale-state guard (isIncomingCompactionStateStale)      :3475-3492
           await invoke("persistSessionCompactionState", id, state)  :3496
           session.compactionState = state                         :3504   <-- in-memory install
           return { updated: true }                                :3505
         })
  non-active (history) branch:                                    :3302-3320
    canPersistCompactionState; isIncomingCompactionStateStale; invoke persistSessionCompactionState
```

`enqueueCompactionStateWrite` (`:3507`) serialises writes behind
`session.compactionStateWriteQueue` (promise chain). The **durable linearization
point** is the `persistSessionCompactionState` atomic file write performed inside
the queued action (`:3496`, documented at `:3452` and in the CMP06 test header).
The **in-memory commit** is `session.compactionState = state` (`:3504`).

LINEARIZATION: the durable replacement is `persistSessionCompactionState ->
writeFileAtomic`, reached only when the queued action runs and after the
cancellation/stale guards. This is proven for the local host by the CMP06
durable-commit witness. For non-local hosts (hub / remote runtime hosts) the
adapter is not in this seam and is **LINEARIZATION_UNPROVEN** here.

## 2. HEP compaction shadow — observational, NOT enforcing

Module: `apps/vscode/src/sdk/hep-compaction-shadow.ts`.

- Env gate: `HEP_COMPACTION_SHADOW_ENV_VAR = "CLINEMM_EXPERIMENTAL_HEP_SHADOW"`
  (`:58`), value `"1"` (`:61`), resolved by `resolveHepCompactionShadowMode`
  (`:68`). Default OFF; also registered in the dogfood feature profile.
- Sink contract: `CompactionShadowSink` (`@cline/shared`), consumed by core via
  `compactionShadowSink?: ...` (`sdk/packages/core/src/types/config.ts:475`).
- Observation publish: `publishCompactionShadowObservation(config.compactionShadowSink, {...})`
  at `compaction.ts:1586`, called AFTER the decision arithmetic and BEFORE the
  decline branch / compaction work. The sink is **synchronous and one-way**
  (`observeCompactionDecision(observation)` returns void, `compaction.ts:3986-3998`).
- Runtime: `HepCompactionShadowRuntime implements CompactionShadowSink`
  (`hep-compaction-shadow.ts:414`). `observeCompactionDecision` (`:556`) captures
  identity (taskId/sessionId/epoch via `epochProvider`) at observation time and
  enqueues shadow evaluation (`pump()` defers to a macrotask, `:648`).
- Shadow evaluation runs the approved CEL policy through the trusted policy host
  (`@cline/policy-host`; hook `compactionProduction`,
  `sdk/packages/policy-host/policies/compaction-shadow-v1.cel`, approved subject
  `compaction-shadow-v1.approved-subject.json`).
- **Effective decision is ALWAYS the incumbent** on every disposition
  (`effectiveDecision: input.incumbent`, `:712`; `evaluate()` never changes the
  production decision; failures contained at `:3994`). The shadow publishes
  receipts (`publishHepCompactionShadowReceipt`) and flight-recorder entries —
  telemetry only. **Observational/advisory, never an admission authority.**
  Historical shadow observations were NOT an admission authority and are not
  promoted to enforcement here.
- Attribution: `HepCompactionShadowAttribution =
  "FULLY_ATTRIBUTABLE" | "EPOCH_UNRESOLVED" | "UNATTRIBUTABLE"` (`:171`). An
  epoch-unresolved receipt is NOT filed under an epoch-scoped capsule (`:1671`).

## 3. Task / epoch / revision ownership & async boundaries

- `sessionId` / `conversationId` / `iteration` / `preparationRequestId` /
  `decisionId` / `decisionOrdinal` identity is owned by the core compaction seam
  (`compaction.ts` decision identity, per-session monotonic decision ordinal).
- The HEP shadow reads `epoch` from an authoritative `epochProvider` at
  observation time (`hep-compaction-shadow.ts:503,624`); never re-read later.
- Cancellation authority: the single seam `AbortSignal` (`context.abortSignal`).
  Consulted at the seam immediately before `saveState` (`isInstallationCancelled`,
  `compaction.ts:479`) and again at the durable commit boundary
  (`local-runtime-host.ts:3462`). No second cancellation authority.
- Events arriving during async compaction: the sidecar stores
  `source_message_count` + `source_prefix_hash` + `source_last_message_key`.
  `projectSessionCompactionState` (`session-compaction.ts:229`) only projects when
  the current canonical prefix still hashes to the stored `source_prefix_hash`;
  otherwise it returns `undefined` (invalidated sidecar -> drop projection, use
  previous install / fresh compaction). This is the incumbent mechanism keeping
  a stale sidecar from being applied to a changed transcript.
- Save/restore/restart: `parseSessionCompactionState` (zod
  `SessionCompactionStateSchema`, `session-compaction.ts:25,261`) is the
  persistence/parse boundary. Restore re-projects against the persisted
  transcript and validates the prefix hash.

## 4. First post-compaction provider request

After a committed compaction the prepareTurn returns
`publishWorkingContextEstimate(contractedMessages, systemPrompt, tools, ...)`
(`compaction.ts:3220`), and the next provider request is built from the
projected messages (`sidecar.messages ++ canonical tail`) via
`prepareApiMessages`. Deterministic decision authorities independent of the
narrative summary include: the task contract carry-forward, verified-outcome
carry-forward (source-bound, scoped to the sidecar boundary at
`compaction.ts:3258+`), the PCK checkpoint section, the adjudication
carry-forward, and the deterministic summary sections. The model still receives
the narrative; those deterministic sections are what remain independently checked.

## 5. Existing tests (reused, executable) and gaps

Reused incumbent witnesses executed in this ACT (classification: SYNTHETIC_REAL
over the real host + real file store; no external provider / no live task):

| Test | What it drives | Result |
| --- | --- | --- |
| `sdk/packages/core/src/runtime/host/local-runtime-host.cmp06-durable-commit-authority01.test.ts` | real write queue + real durable-commit cancellation guard | 6/6 PASS |
| `sdk/packages/core/src/extensions/context/compaction.summary-acceptance.durable-persistence.repair01.test.ts` | summary acceptance + durable persistence | 2/2 PASS |
| `sdk/packages/core/src/extensions/context/knowledge-loss-discriminator/factual-preservation.test.ts` | factual-contradiction scoring layer | 17/17 PASS |

Gaps / uncovered paths (explicit):
- Non-local runtime hosts: durable commit linearization **LINEARIZATION_UNPROVEN**.
- Full end-to-end `createCompactionStateAwarePrepareTurn` install+restore with a
  REAL summarizer provider is **LIVE_UNOBSERVABLE** at ACT 01 (no paid/live call).
- The HEP shadow is observational only; no enforcement path exists to witness.
- A full production READY R01–R10 witness matrix is partial (see WITNESS-RESULTS.json).
- Uncovered compaction bypass callers: any host that persists a
  `SessionCompactionState` without going through the guarded
  `LocalRuntimeHost.updateSessionCompactionState` (e.g. direct file write) is
  outside the traced seam.

