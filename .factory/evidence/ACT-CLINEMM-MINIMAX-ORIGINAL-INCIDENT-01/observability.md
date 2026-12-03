# W3 — Conditional observability correction

**Disposition:** executed, bounded, **test-only**. Exactly **one** file changed.
**Production source delta: NONE.** No provider-adapter reasoning policy change,
no new permanent telemetry subsystem, no runtime/production mutation.

## 3.1 Why W3 was executed at all

W3 is conditional: *"Execute only if a concrete missing measurement prevents
incident classification or a bounded recurrence capture."* It was executed for
two concrete reasons:

1. **The incident's reasoning volume was only a lower bound.** 23 of the 209
   incident invocations carry no `thinking_tokens`, so the C8 row of the W1/W2
   tables said "unavailable". Whether that absence is *provider omission* or a
   *telemetry/extraction defect* changes the classification, so the seam had to
   be established.
2. **A bounded recurrence capture** (the successor recommended in W6) depends on
   the reasoning-metadata projection actually being exercisable. The four named
   witnesses that pin it were RED, so the boundary had no executable authority.

## 3.2 Reproduction at the ACTUAL failing seam (RED)

`sdk/packages/agents/src/agent-runtime.minimax-reasoning-trace01.test.ts` —
**4 of 4 failed** at ENTRY_HEAD:

| Witness | RED failure |
|---|---|
| D4 | `expected 0 to be greater than or equal to 1` — **zero** `finish` observations |
| D4c | `expected undefined to be true` (`reasoningContentPresent`) |
| D4b | `expected undefined to be false` (`reasoningContentPresent`) |
| D5 | `expected [] to deeply equal [ 'read_file:alpha' ]` — the tool never ran |

The D4 failure is decisive: it is **not** a wrong value, it is the **total
absence** of a `finish` observation. A projection that computes a field wrong
still emits the observation. So the fault is upstream of the projection.

## 3.3 Root cause — a STALE TEST STUB, not a production defect

A throwaway probe drove the real `AgentRuntime` with the same scripted model and
dumped every sink callback:

```
ERROR: null            KINDS: ["onModelRequestStart"]     STREAM_CALLS: 0
RESULT: { "status": "failed", "error": { "codeFrame": "vi.mock(import(\"@cline/llms\"), ..." } }
```

`model.stream()` was **never called** (0 calls). The run aborted while
*preparing* the model request, and the error pointed at the `vi.mock("@cline/llms")`
factory itself.

The runtime's import surface from `@cline/llms`
(`sdk/packages/agents/src/agent-runtime.ts:1-7`) is:

```ts
import {
	classifyProviderError,
	createGateway,
	type GatewayProviderSettings,
	isRetryableProviderError,
	recordPrefixForensicsRuntimeProjection,
} from "@cline/llms";
```

The stub provided **only** `createGateway`. The other three were `undefined`,
so the runtime threw at the request-preparation boundary and never reached the
provider. Every D4/D4b/D4c/D5 witness therefore failed for a **harness** reason
and **never exercised the reasoning-metadata projection it exists to pin**.

### The decisive cross-check

The sibling suite `agent-runtime.model-behavior-trace.test.ts` carries the
**identical** stale stub and failed **6 of 9**. With the same stub completed
(verified on a throwaway copy), it passed **9 of 9**. A defect that is fixed by
one stub edit, in a file that has nothing to do with MiniMax, cannot be a
provider-side or projection-side defect.

### With the stub completed, the production projection is already CORRECT

The probe, re-run against the completed stub, emitted:

```json
{"finishReason":"tool_use","requestDurationMs":4,"usageAvailable":true,
 "inputTokens":10,"outputTokens":20,
 "providerReportedReasoningTokens":7,
 "reasoningContentPresent":true,
 "reasoningContentBytes":6,"reasoningContentParts":1,
 "toolCallCount":1,"invalidToolCallCount":0}
```

`reasoningContentBytes: 6` for `"思考"` is exactly the UTF-8 byte count
(2 UTF-16 code units → 6 UTF-8 bytes) that D4c requires. The runtime's
reasoning-content tally (`agent-runtime.ts:1240-1256`) already uses
`TextEncoder`, and the D4b "absence, not a fabricated zero" contract is already
honoured (`agent-runtime.ts:7185` emits `providerReportedReasoningTokens` only
when the provider reported one).

## 3.4 Defect classification against the ACT's candidate list

| Candidate | Verdict | Evidence |
|---|---|---|
| **Obsolete test expectations** | **CONFIRMED — the defect** | The stub is stale relative to the runtime's import surface; the four witnesses never reached their subject. |
| AI SDK normalization | REFUTED | The probe shows the runtime receives `reasoningTokenCount` and projects it verbatim (`providerReportedReasoningTokens: 7`). |
| Gateway usage extraction | REFUTED | `thinking_tokens` **and** the `output_tokens_details` parent are both on `RAW_NUMERIC_USAGE_ALLOWLIST` / `RAW_DETAIL_ALLOWLIST` (`usage-observability-capture.ts:74-108`). The 23 absent records lack the parent object entirely, so nothing was extractable. |
| Runtime telemetry projection | REFUTED | The projection emits all four fields correctly (§3.3). |
| Provider omission | CONFIRMED for the 23 records | Those records' raw usage carries `input_tokens` / `output_tokens` / `cache_read_input_tokens` and **no `output_tokens_details` parent at all** — the provider omitted the whole detail object. They are also exactly the low-output invocations (median output 109 vs 623). |
| Correlation failure | REFUTED | All 209 incident invocations carry a distinct `modelRequestId`, `iteration`, `sessionId` and `attempt`; the join is 1:1 with zero unjoined rows. |

**The genuinely unavailable field stays unavailable.** The 23 records are
provider omissions and are classified as **UNAVAILABLE, never as zero**.

## 3.5 The bounded correction (RED → GREEN → conservation)

**Changed file (1):** `sdk/packages/agents/src/agent-runtime.minimax-reasoning-trace01.test.ts` —
the `vi.mock("@cline/llms")` stub now also supplies `classifyProviderError`,
`isRetryableProviderError` and `recordPrefixForensicsRuntimeProjection`, with
a comment recording why. **No production file was touched.**

| Gate | Before | After |
|---|---|---|
| `agent-runtime.minimax-reasoning-trace01.test.ts` | **4 failed** | **4 passed** ✅ |
| `sdk/packages/agents` package | 9 failed files / **43 failed** tests / 708 passed | 8 failed files / **39 failed** tests / **712 passed** |

**Conservation:** the package delta is exactly **−4 failed files and −4 failed
tests**, and **+4 passed** — the four D4/D4b/D4c/D5 witnesses. **No other test
changed status**, so the correction introduced no collateral effect. The 39
remaining failures are **pre-existing at ENTRY_HEAD** (measured by stashing the
change and re-running the whole package) and are **out of this ACT's scope**:
they are the same stale-stub family in other files and unrelated RED
witnesses.

### Out of scope, recorded

The same stale-stub family exists in 9 other `sdk/packages/agents` test files.
They are **not** repaired here: this ACT authorizes **one** bounded correction,
and repairing unrelated pre-existing failures is out of scope. They are
recorded as a pre-existing baseline for a successor.

## 3.6 A correction to the W1/W2 measurement tables

While establishing the seam, the W3 investigation found that **the incident's
reasoning UTF-8 bytes ARE observable**, contradicting the `UNAVAILABLE` marking
in W1/W2. They live in the **session transcript** assistant `thinking` blocks
(not in the provider-request summary capture, which stores only
`reasoningBlockCount`).

| Measure | Value |
|---|---|
| Total observed reasoning UTF-8 bytes | **774,112** (over 186 turns; 0 turns redacted) |
| Median / max per turn | 1,335.5 / 23,102 bytes |
| Correlation with provider-reported `thinking_tokens` | **0.9989** |
| Median observed bytes per provider reasoning token | 4.637 |

The 0.9989 correlation independently corroborates the turn↔iteration join and
the provider-reported reasoning volume. `incident-receipts.json` has been
updated **additively** with the per-invocation byte counts and the corrected
`fieldAvailability` entry; the frozen predecessor evidence is untouched.

## 3.7 Terminal properties

| Property | Value |
|---|---|
| Production source delta | **NONE** |
| Files changed | **1** (a test file) |
| New telemetry subsystem | **NONE** |
| Provider-adapter reasoning policy change | **NONE** |
| D4 / D4b / D4c / D5 | **GREEN (4/4)** |
| Package delta | **−4 failed tests, +4 passed, no other status change** |
| Incident causality | resolved by W2 from historical evidence; **W3 did not change the classification** |
