# ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — CORRECTION-01 (P1) terminal record

Scope: the bounded propagation correction only. The accepted output-budget
experiment is NOT reopened; no policy, parser, schema or shared-protocol change.

## The inspected production path

`provider terminal response → generateSummary → PCK generation adapter
(local-runtime-host) → runPckAttempt → compaction capture construction → JSONL`

## The defect found at the adapter boundary (P1)

`generateSummary` reports the provider's counters INSIDE `usage`
(`usage.outputTokens`, `usage.reasoningTokenCount`). `runPckAttempt` reads them
as TOP-LEVEL terminal observations (`response.outputTokens`,
`response.reasoningTokenCount`). The production adapter returned the summary
object unchanged, so **both counters were dropped**: the attempt observed them as
absent and the capture could only record UNKNOWN even when the provider had
reported them.

The predecessor W3.12 witness could not detect this, because it injected the
fields directly into `PckGenerate` and hand-built the capture record — it never
crossed the adapter boundary.

## The smallest forwarding correction

- `runtime.ts`: new exported pure mapping
  `forwardPckTerminalObservations(summary)` — copies `usage.outputTokens` →
  `outputTokens` and `usage.reasoningTokenCount` → `reasoningTokenCount`, by
  presence only. Nothing is derived, re-normalized or synthesized.
- `runtime/host/local-runtime-host.ts`: the PCK `generate` adapter now returns
  `forwardPckTerminalObservations(await generateSummary({ … }))`.

Both the production adapter and the witness run the SAME exported function, so
the witness qualifies production code rather than a re-implementation.

## The focused witness (real compaction fixture, actual JSONL read back)

`pck-capture-propagation.correction01.test.ts` — **4 tests, all passing**. It
drives `createContextCompactionPrepareTurn` → the real compaction pipeline →
`runPckAttempt` → `recordPckPrefixCapture`, with only `fetch` stubbed, and parses
the JSONL the production writer produced.

Synthetic provider terminal response used: content cut mid-JSON, `finish_reason:
"length"`, explicit usage
`{prompt_tokens: 87244, completion_tokens: 1024, total_tokens: 88268,
prompt_tokens_details: {cached_tokens: 77364}}`.

| Row | Result |
|---|---|
| P1.1 RED — adapter WITHOUT the mapping | capture has `normalizedFinishReason: "max-tokens"` and `publicTextByteSize`, but **`outputTokens` and `reasoningTokenCount` are ABSENT** — the counters really were dropped |
| P1.2 GREEN — the production mapping | capture has `normalizedFinishReason: "max-tokens"`, `outputTokens: 1024`, `publicTextByteSize: <measured>`, `inputTokens: 87244`, `cacheReadTokens: 77364`, `reasoningTokenCount: 0`; `extractionOutcome: "failed"`, `failureReason: "invalid_json"`, `committedRecordCount: 0`, physical attempt id and duration present |
| P1.3 — a REPORTED reasoning count | `completion_tokens_details.reasoning_tokens: 37` → capture `reasoningTokenCount: 37` and `outputTokens: 987`. The existing adapter SPLITS the reported 1024 completion tokens into 987 visible + 37 reasoning; that split is pre-existing adapter normalization, unchanged here |
| P1.4 — no provider usage report | `normalizedFinishReason` and `publicTextByteSize` remain observable; `outputTokens: 0` (the adapter's reported zero), `reasoningTokenCount` ABSENT |

## Retained limitation — recorded, not expanded

At this seam a **reported 0 and an unreported counter are not distinguishable**
for the output counter: the existing provider adapter can report `outputTokens:
0` for a request whose usage the provider never sent. Separating the two would
require a shared provider-adapter change, which this correction does not make.
Consequently the reasoning-token consumption of the live specimen
(`1795984083813_0xh1s`) remains **UNKNOWN** — a zero in a future capture is not
positive evidence of zero consumption.

## Verification

- Focused suites: `pck-capture-propagation.correction01` (4),
  `pck-output-budget-experiment.w1` (18), `pck-capture-publication` (5),
  `pck-real-transport` (5), `pck-prefix-preserving` (19) — **51 tests passed**.
- Touched-file typecheck (`tsc -p tsconfig.dev.json --noEmit`): zero diagnostics
  in `precompaction-knowledge-checkpoint/**`, `runtime/host/local-runtime-host.ts`,
  `extensions/context/compaction.ts`, `extensions/context/summary-generation.ts`.
- Hygiene: `biome check` clean on every touched file.
- No new diagnostic subsystem, no raw-content capture, no full-repository sweep,
  no additional ACT.

PCK_KNOWLEDGE_QUALITY remains NOT_EXECUTED. The budget is still not claimed to
repair extraction.
