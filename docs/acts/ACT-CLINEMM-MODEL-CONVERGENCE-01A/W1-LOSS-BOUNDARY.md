# ACT-CLINEMM-MODEL-CONVERGENCE-01A — W1: the metadata-loss boundary

> **Historical record — read with the correction.**
> This document records the boundary **as observed at the incident's source
> head** (`6cac6db75…`). Its line references point at the code as it stood
> then and are **not** current. Both loss mechanisms it identifies have
> since been corrected: the record projection now lives in
> `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts` and exports the
> record-level invocation identity alongside the operational metadata. See
> `W3-W4-EVIDENCE-CONTRACT.md` for the correction and its proof, and
> `W2-CONVERGENCE-TRAJECTORY.md` for the corrected classification of the
> evidence this boundary produced.

**Subject:** incident `manual-incident-mxa2l3z0-1-3cux01`, task `1796452877387_95ljn`, epoch 2.
**Observed incident source HEAD:** `6cac6db7567994a63369004fbc9666b1009131a3`.
**Actual session ENTRY_HEAD:** `46bd2ef2eb2b4e5c4cfe590780b97bd64c306b55` (6 commits ahead).

## The production path

Capture → normalization → retention → incident selection → privacy projection → ZIP export.

| Stage | Production seam | Verdict |
|---|---|---|
| Capture | `sdk/packages/agents/src/agent-runtime.ts` (tool/request/edit), `sdk/packages/core/src/extensions/tools/executors/{edit-observation,command-process-observation}.ts`, `sdk/packages/core/src/extensions/context/compaction.ts` | **POPULATED** — payloads are built here |
| Normalization | `sdk/packages/shared/src/runtime/model-behavior-trace.ts` → `sanitizePayload` / `sanitizePayloadValue` | **PRESERVING** — keeps short opaque ids, numbers, booleans; redacts content-bearing keys |
| Retention | `sdk/packages/shared/src/runtime/model-behavior-trace.ts` (ring) → `apps/vscode/src/sdk/model-behavior-trace-runtime.ts` | **PRESERVING** — the ring holds the payload |
| Incident selection | `apps/vscode/src/sdk/incident-evidence-inventory.ts` → `matchesSubjectBySession` | **PRESERVING** — 992 of 1136 records selected; `loss:false` |
| Privacy projection | `apps/vscode/src/sdk/incident-evidence-inventory.ts:1632` — `pick(r, MBT_KEYS)` + `numericFacts(r.payload, MBT_NUMERIC_FACT_KEYS)` | **LOSING (primary)** |
| ZIP export | `apps/vscode/src/sdk/automatic-incident-export.ts` | **PRESERVING** — writes the projected records verbatim |

**The exporter is NOT responsible.** The ZIP writer serializes what the inventory projected.

## Proof (executable)

`apps/vscode/src/sdk/__tests__/mc01a-w1-loss-boundary-probe.test.ts` drives the REAL seam:
the REAL producer API (`recordModelBehaviorTrace`) → the REAL recorder (`getModelBehaviorTraceRecords`)
→ the REAL export projection (`collectEvidenceInventory`). Observed:

| Event | raw recorder payload | exported payload |
|---|---|---|
| `tool_start` | `{toolName, toolCallId, origin}` | `{}` |
| `edit_attempt` | `{toolCallId, toolName, operation, fileIdentity, targetCount, requestedChars, approvalOutcome}` | `{}` |
| `model_request_start` | `{messageCount, totalChars, toolSchemaCount}` | `{}` |
| `edit_failure` | `{failureCategory, toolName}` | `{}` |
| `compaction_completed` | `{compactionReason, removedMessages}` | `{}` |

Top-level keys lost in the same projection: `iteration`, `modelRequestId`, `providerId`, `modelId`, `traceId`.

Two independent loss mechanisms, both in `apps/vscode/src/sdk/incident-evidence-inventory.ts`:

1. **Top-level allowlist** (`MBT_KEYS`, line 1047) = `seq, timestamp, event, evidenceBoundary, sessionId, taskId, runId`.
   The producer also stamps `iteration`, `modelRequestId`, `providerId`, `modelId` — all dropped.
   `modelRequestId` is the exact causal join key to the provider usage observations.
2. **Payload allowlist** (`MBT_NUMERIC_FACT_KEYS`, line 1057) = `toolCount, thinkingEnabled, maxOutputTokens,
   attempt, wireReasoningEnabled, wireReasoningExcluded, wireOutputTokenLimit`.
   `numericFacts` (line 596) keeps only number/boolean values AND only allowlisted names.
   Every string fact (`toolName`, `operation`, `failureCategory`, `origin`, `approvalOutcome`,
   `argumentFingerprint`, `fileIdentity`) is dropped; every non-allowlisted number
   (`targetCount`, `requestedChars`, `messageCount`, `totalChars`, `durationMs`, `exitCode`,
   `commandIndex`, `mutatedFileCount`) is dropped.
   This is exactly why `effective_model_config` and `model_wire_reasoning` keep a payload
   (their keys are allowlisted) while every other event exports `{}`.

## Why request / tool / edit / compaction payloads are empty

**Not** a capture gap, **not** a provider gap, **not** a retention gap, **not** the exporter:
the privacy projection keeps a seven-name numeric allowlist and discards every other payload
fact, including the strings that carry tool/edit identity.

## Per-field classification

| Field | Class | Reason |
|---|---|---|
| `providerId`, `modelId` (per request) | AVAILABLE_NOT_EXPORTED | held by the recorder and by the usage observations; dropped by `MBT_KEYS` |
| `modelRequestId` (invocation identity) | AVAILABLE_NOT_EXPORTED | held upstream; dropped by `MBT_KEYS`; this is the exact causal join key |
| `iteration` | AVAILABLE_NOT_EXPORTED | held upstream; dropped by `MBT_KEYS` |
| reasoning effort | PROVIDER_UNAVAILABLE | absent from all 137 `effective_model_config` payloads; the provider warns "unsupported reasoning metadata" (minimax / MiniMax-M3.1-Flash) |
| per-request provider usage (in/out/cache/thinking tokens) | AVAILABLE_NOT_EXPORTED | 137 `usage-observability` files exist on disk; the source is not in `CANONICAL_SOURCE_CATALOGUE`, so it has no ZIP member |
| tool identity (`toolName`, `toolCallId`, `origin`) | AVAILABLE_NOT_EXPORTED | upstream payload, dropped by `numericFacts` (strings) |
| tool outcome (`durationMs`, `outcome`, `executionInvoked`) | AVAILABLE_NOT_EXPORTED | `durationMs` is a number but not allowlisted; `outcome` is a string |
| edit structure (`operation`, `targetCount`, `requestedChars`, `approvalOutcome`, `fileIdentity`) | AVAILABLE_NOT_EXPORTED | upstream payload, dropped by `numericFacts` |
| edit failure category | AVAILABLE_NOT_EXPORTED | upstream payload (`failureCategory`), dropped by `numericFacts` |
| compaction diagnostics/completed payload | AVAILABLE_NOT_EXPORTED | upstream payload, dropped by `numericFacts` |
| process observation (`terminalState`, `exitCode`) | AVAILABLE_NOT_EXPORTED | upstream payload, dropped by `numericFacts` |
| raw prompt / model response | REDACTED_BY_POLICY | `provider_request_capture` is `membership:"excluded"` by the privacy contract |
| provider request summary (bytes, token estimate, digests) | AVAILABLE_NOT_EXPORTED | one on-disk capture exists in `mode:"summary"` (digest-only, no raw content); the whole source is excluded from the ZIP |
| epoch on trace records | NOT_CAPTURED | the trace carries no epoch; the source is `TASK_SCOPED`, never incident-exact |
| TWL allocation telemetry | AVAILABLE_AND_EXPORTED | `evidence-twl-allocation.jsonl` |
| MBT event sequence / timestamps / session / run | AVAILABLE_AND_EXPORTED | `evidence-model-behavior-trace.jsonl` |
| task-header selector input | AVAILABLE_AND_EXPORTED | `evidence-task-header-selector-input.jsonl` (64 records, `IDENTITY_UNBOUND`) |

## Boundary conclusion

**The loss boundary is the privacy projection at `apps/vscode/src/sdk/incident-evidence-inventory.ts:1632`**
(and its two allowlists at lines 1047 and 1057). The useful metadata — invocation identity, provider/model
identity, per-request usage, tool/edit/compaction facts — exists upstream and is discarded at the
export projection. A bounded correction at this seam is therefore in scope for W3.
