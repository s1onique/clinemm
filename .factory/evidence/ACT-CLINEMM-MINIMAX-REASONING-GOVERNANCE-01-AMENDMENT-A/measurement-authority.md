# W2 — Measurement authority correction

**Work item:** `W2-MEASUREMENT-AUTHORITY`
**Additional live provider requests:** **ZERO**
**Production source delta:** **NONE**
**Frozen receipts:** read-only, byte-for-byte preserved.

## 1. The measurement defect

The predecessor harness's `captureFetch` consumed `response.clone().text()`
**before** it returned the original response:

```ts
const response = await fetch(input, init);
const clone = response.clone();
const text = await clone.text();   // <-- drains the provider's body FIRST
raw.push(inspectRawAnthropicStream(text));
return response;
```

Consuming the clone drains the underlying body source, so by the time the
consumer iterated the response, **every byte was already buffered**. The
recorded `firstReasoningEventMs` and `firstValidToolCallMs` offsets were
therefore **not** incremental stream latency: they were the offsets at which
a fully buffered body was drained.

### The reclassification

| Observation | Predecessor presentation | Corrected class |
|---|---|---|
| `firstReasoningEventMs` | "time to first reasoning event" (implied incremental latency) | **BUFFERED_STREAM_OBSERVATION** |
| `firstValidToolCallMs` | "time to first valid tool call" (implied incremental latency) | **BUFFERED_STREAM_OBSERVATION** |
| `durationMs` (per invocation) | elapsed wall time | **VALID** — independently valid aggregate observation |
| `providerThinkingTokens` / `providerThinkingBytes` | provider-reported usage | **VALID** — independently valid aggregate observation |
| `reasoningBytes` | observed reasoning bytes | **VALID** — independently valid aggregate observation |
| `outputTokens` / `inputTokens` | provider-reported usage | **VALID** — independently valid aggregate observation |
| `providerRequests` | request count | **VALID** — independently valid aggregate observation |

**The aggregate observations are RETAINED.** Only the two stream-timing
observations are reclassified, because only they were corrupted by the
pre-drain. Nothing is discarded; the timestamps keep their numeric values
and their per-run association — they are simply no longer presented as
genuine incremental stream latency.

## 2. The F2 acceptance reclassification

F2's acceptance verdict is produced by `f2ConservationCheck`, a **REGEX
conservation checker** over the source text the model wrote:

```ts
const publishCalls = (source.match(/\bpublish\s*\(/g) ?? []).length;
const syncCalls   = (source.match(/\b(syncProgress|publishState|persistState)\b/g) ?? []).length;
const derives     = (source.match(/\bderiveProgress\s*\(/g) ?? []).length;
const directMutations = (source.match(/\bstate\.\w+\s*=/g) ?? []).length;
```

The written source is **never compiled and never executed**. The checker
establishes that the produced text matches an architectural shape; it does
**not** establish compiled behavioural correctness.

| Fixture | Acceptance mechanism | Corrected class |
|---|---|---|
| F1 | the tool call that was **actually executed** and the answer that was **actually produced** | `EXECUTABLE_FIXTURE_ACCEPTANCE` |
| F2 | a **regex conservation checker** over the written source | **STRUCTURAL_FIXTURE_ACCEPTANCE** |

Every F2 acceptance claim in the predecessor evidence is therefore reclassified
as **STRUCTURAL_FIXTURE_ACCEPTANCE**. The harness now carries the class
explicitly (`Fixture.acceptanceClass`, persisted per invocation as
`acceptanceClass`), so a future run cannot silently re-label it.

## 3. Live-harness reuse limitations (recorded)

The predecessor harness is NOT fit for reuse in a timing-sensitive live
experiment without the boundary corrections of §4. The limitations were:

| # | Limitation | Consequence |
|---|---|---|
| L1 | **Blocking stream observer** | the body was drained before the consumer saw it, so every stream-timing offset was a buffer-drain offset |
| L2 | **Missing per-request timeout enforcement** | `REQUEST_TIMEOUT_MS` was declared but only used as the vitest test timeout; a hung provider request was not bounded by the harness itself |
| L3 | **Missing enforced provider-request ceiling** | the 96-request budget was a documented intention with no mechanism; a run could exceed it |
| L4 | **Incomplete reasoning-token accounting** | only the LAST raw response of a turn was read, so a turn whose final response carried no usage block lost its reported reasoning tokens entirely |
| L5 | **Limited tool-call validation** | an invalid tool call was silently ignored, so it was indistinguishable from an absent call |

## 4. The corrected boundaries (and their deterministic offline qualification)

Every boundary below is a pure, offline-testable unit in
`sdk/packages/llms/src/tests/minimax-live-harness-boundaries.ts`, qualified
by `sdk/packages/llms/src/tests/minimax-live-harness-boundaries.test.ts`
(16 deterministic tests: no provider request, no credential, no network).

| ID | Limitation | Correction | Offline qualification |
|---|---|---|---|
| B1 | L1 | `observeResponseStream` — a **non-blocking, pass-through** pull-based observer. The source is read exactly once per consumer pull, so the observer never pre-drains the provider's body and the recorded offsets are genuine arrival offsets. The classification is `INCREMENTAL_STREAM_OBSERVATION`. | forwards every byte unchanged; classifies as INCREMENTAL, not BUFFERED; records the first reasoning and first tool-call arrivals; does **not** pre-drain (the producer stays in step with the consumer); handles a chunk boundary that splits an SSE line |
| B2 | L3 | `createRequestBudget` — an **enforced** ceiling. The request that would cross the ceiling is refused. | admits up to the limit and refuses the one that crosses it; refuses the first request at limit 0 |
| B3 | L2 | `mergeRequestTimeout` — an **enforced** per-request timeout, composed with any caller-supplied signal. | aborts when the ceiling elapses; composes with a caller signal; propagates an already-aborted caller signal |
| B4 | L4 | `aggregateProviderUsage` — **complete** accounting across every response of a turn, distinguishing "not reported" from "reported as zero" and a complete total from a partial reported sum. | sums the reported observations; distinguishes not-reported from reported-zero; classifies a mixed turn as partial |
| B5 | L5 | `validateToolCall` — validation that **records why** a call was rejected. | accepts a valid call; records a missing required property; records a wrong property type |

The harness now uses all five boundaries, and its summary is computed by the
corrected aggregation of W1 (summed reasoning-token observations, preserved
missing usage, the corrected primary metric, per-arm — not pooled — F2-only
and context-scale summaries).

## 5. Production boundary

No production instrumentation was introduced under this amendment. Both new
source files are TEST/QUALIFICATION artifacts:

- `sdk/packages/llms/src/tests/minimax-live-harness-boundaries.ts`
- `sdk/packages/llms/src/tests/minimax-live-harness-boundaries.test.ts`

and the corrections to the live harness
(`sdk/packages/llms/src/tests/provider-live-minimax-reasoning-arms.test.ts`)
are confined to that TEST artifact. No file under a production runtime path
was touched.

## 6. Gates

| Gate | Result |
|---|---|
| `bun x vitest run src/tests/minimax-live-harness-boundaries.test.ts` | **16 passed / 16** |
| `bun x vitest run src/tests/minimax-reasoning-arms-aggregation.test.ts` | **17 passed / 17** |
| `bun x vitest run src/tests/provider-live-minimax-reasoning-arms.test.ts` | **skipped** (the live case is `it.skip` unless `LLMS_LIVE_MINIMAX_REASONING_ARMS=1`; it performs no provider request) |
| `bun x tsc -p tsconfig.dev.json --noEmit` (sdk/packages/llms) | **exit 0, clean** |
| Additional provider requests | **0** |
