# ACT-CLINEMM-HAA-02-P1 — Seam map

Frozen before implementation. Source citations are against the selected boundary
observed at ENTRY_HEAD `602620e97520b9a13927590a0c7ca79ab1ad5ea9` /
ENTRY_TREE `70dd2cb49ccde0a35edf674b71416aa265946ed2`.

## S1 — Selected retrospective observation source — SELECTED / REAL_SOURCE

`apps/vscode/src/sdk/v2-capture.ts` — `emitV2Capture(args)`.

- One JSONL record per code point, appended with best-effort `appendFileSync`
  (`safeAppend`; returns `void`, write failures are swallowed).
- Effective sink path resolution (`resolveCapturePath`): operator
  `CLINEMM_CAPTURE_V2_PATH` wins; otherwise identity-gated dogfood auto path
  `<dataDir>/runtime-diag/<id>.jsonl`; otherwise disabled (`null`).
- Record shape emitted: `{ correlationId, commandDigest, codePoint, scope, data }`.
- `correlationId`: per-request short ULID tail (`newV2CorrelationId`, 10 chars).
- `commandDigest`: `sha256(toolInput)[0..12]` prefix (`shortDigest`), no raw input.
- Request-scope context propagated by `AsyncLocalStorage` (`withV2CaptureContext`).

This is the incumbent host-generated retrospective monitoring boundary: it lies
outside admission authority, tool dispatch, scheduling and execution control.

## S2 — Approval-decision observation chain (what the source actually observes)

| Code point | Emit site (entry source) | Observed fact |
| --- | --- | --- |
| `approval.entry.v2` | `sdk-interaction-coordinator.ts` `handleRequestToolApproval` | approval-request entry (`data: { toolName, isCommand }`) |
| `hostDecision.compose.v2` | `SdkController.ts` (`emitV2Capture` after `evaluateCommandToolApprovalWithPlan`) | composed host **policy** decision (`data: { finalDecision, finalSource }`) |
| `approval.terminal.v2` | `sdk-interaction-coordinator.ts` `handleRequestToolApproval` finally | request terminal marker (`data: {}`) |

`finalDecision` is `result.decision?.kind` (allow/ask/deny); `finalSource` is
`result.decision?.source` (bounded host policy source token). No raw command,
tool argument, provider payload, secret, credential or path is emitted on this
chain.

## S3 — What the chain does NOT observe (admission)

The runtime **admission** decision is in-memory only: `AgentRuntime`'s
`toolExecutionInvoked` / last-synchronous admission revalidation
(`sdk/packages/agents/src/agent-runtime.ts:13728-13755`; HAA-02-01 SI-04,
HAA-02-06/07/08/10). It is never emitted to any audit sink and never persisted.
`hostDecision.compose.v2` observes the composed host policy decision at the
approval-request boundary — **not** the admission decision, invocation, outcome
or external effect.

## S4 — Attribution identity actually carried

- `correlationId` (per-request short ULID tail) and `commandDigest` (sha256 prefix)
  only; both on the decision chain.
- **No `toolCallId`** on the decision chain (only some UI probes carry it), **no
  session id** on the decision chain, **no revision binding**.
- `commandDigest` is text-derived and collides on identical input; it is not an
  occurrence or revision identity.
- Consequently the observation restricts attribution to request-scope correlation
  (`correlationScope: "RequestScopeOnly"`); occurrence/session attribution is not
  establishable, revision correspondence is `RevisionUnknown`. A reused
  `correlationId` (multiple digests) or conflicting decisions is
  `AmbiguousIdentity`.

## S5 — Passive output / inspection route (NEW, isolated)

`apps/vscode/src/sdk/historical-admission-audit.ts` (production module, one import
`node:fs`):

- `readHaa02p1AuditArchiveFromText` / `readHaa02p1AuditArchiveFromFile` — passive
  archive read/validation (absent/unreadable/malformed/incompatible/readable).
- `observeHaa02p1HistoricalAudit` / `observeHaa02p1HistoricalAuditFromFile` —
  passive observation for one selected request-scope correlation identity.
- `serializeHaa02p1Observation` / `readHaa02p1ObservationFromText` — passive
  output/readback with strict validation and constant non-claim enforcement.
- `formatHaa02p1ObservationForHuman` — minimized deterministic operator readout.

**No operational consumer:** a source scan of `apps/vscode/src` and `sdk/packages`
finds the module referenced only by its focused test
(`raw/09-production-diff-review.txt`). Nothing in admission, approval, dispatch,
scheduling, controller, task continuation or recovery imports it.

## S6 — Substitutions and unavailable production observations (declared)

- **REAL_PRODUCTION_SEAM:** Q1 invokes the real `emitV2Capture` into a test-owned
  disposable path and reads it through the real passive reader; Q0 is a structural
  conservation check on the module source.
- **SOURCE_SUBSTITUTED:** the production `SdkController` call-site that emits
  `hostDecision.compose.v2` during a real approval is NOT executed (no real
  approval flow is run). Q1 supplies synthetic inert arguments to the real emitter;
  the other cases write JSONL text in the exact emitter record shape.
- **SYNTHETIC_INERT:** all identifiers/values are synthetic inert tokens
  (`SYNTHCORR01`, `a1b2c3d4e5f6`, `synthetic_probe`); no real task/session data,
  no real command, no provider/network, no credentials.
- **UNAVAILABLE:** the historical admission-decision fact is not observable from
  any incumbent passive source; the ACT does not claim it.

## First unestablished edge

`ADMISSION_DECISION_UNOBSERVABLE_FROM_SELECTED_SOURCE`: the composed host policy
decision observation cannot establish a historical **admission** fact, an
occurrence identity, a session identity, an argument-revision correspondence or a
record-specific write acknowledgment. This is the same edge carried from
HAA-02-09/HAA-02-10, now qualified as a narrower truthful passive observation
(D2) rather than a full admission qualification.
