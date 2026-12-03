# ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01 — Exit Report

**Short ID:** `MM-INC-01`
**Predecessors:** `MM-RG-01`, `MM-RG-01A`
**Authorization:** `C1: GO`
**ENTRY_HEAD:** `c8923d8dee683e7a7b6b4a110312319384b855b7`
**Reasoning governor:** NOT_AUTHORIZED (unchanged — no governor was built)

## 1. Terminal classification

# `ORIGINAL_INCIDENT_CLASSIFIED`

The incident is classified from the **original task's own production
diagnostics**. No live replay was required or performed.

### The subject

| Field | Value |
|---|---|
| Task / session | `1796287654167_zp9tu` |
| Task title | `ACT-CLINEMM-TWL-HEADER-PROGRESS-01` — *AMENDMENT A — STRICT ELM ARCHITECTURE CONSERVATION* |
| Epoch | `2026-12-03T08:47:34.324Z` → `09:54:54.102Z` (65.2 min) |
| Agent / conversation / run | `agent_29f40e61…` / `conv_1796287654537_gd2t7d0` / `run_Ka_za2YK` |
| Model | `MiniMax-M3.1-Flash` (provider `minimax`) |
| Extension identity at incident time | `s1onique.clinemm` **4.1.26-2128a66ac** (`clineCoreVersion 0.2.0`) |
| Production source at incident | `31c1b59a614464e8951fe3f48c8f05a29cb791a1` (the checkpoint ref) |
| Persisted reasoning control | `enabled: true`, `effort: "low"` (written 48 s before the session started; `globalState` plan/act effort `low`) |
| Work items | `root`, `twl-header-progress-projection`, `twl-header-progress-publication`, `twl-header-progress-qualification` |
| Termination | `COMPLETED_WITH_SUBMIT_AND_EXIT`, exit code 0 |

### The measurement

| Measure | Value |
|---|---|
| Provider invocations | **209** (209 distinct `modelRequestId`s, iterations 1..209) |
| **Retries / multi-attempt invocations** | **0** (all `observedAttemptCount = 1`) |
| Provider-reported reasoning tokens | **162,956** (186 invocations that report them) |
| Observed reasoning UTF-8 bytes | **774,112** (186 turns; correlation **0.9989** with the token counts) |
| Provider-reported output tokens | **214,316** |
| **Reasoning share of all output tokens** | **76.0 %** (79.3 % within the comparable subset) |
| Reasoning-to-output ratio | mean 0.606 · median 0.653 · p90 0.949 |
| Largest single invocation | 4,856 reasoning tokens = **2.98 %** of all reasoning |
| Invocations reaching an 8192 / 32768 output ceiling | **0** (max output 4,982) |
| Valid tool calls | **209** — exactly one per assistant turn, none wasted |
| Context growth | 2 → 420 messages; max 623,421 estimated tokens; 20,017 reasoning blocks re-presented |
| Ledger control surface | **27 of 209** tool calls (11.0 %); **16 `select`s for 4 distinct items** (one re-selected 7×) |

### Per-hypothesis disposition

| ID | Hypothesis | Disposition |
|---|---|---|
| **C1** | One invocation consumed excessive reasoning | **REFUTED** — the largest invocation was 2.98 % of the total; top-5 = 13.3 %, top-20 = 42.8 % |
| **C2** | Several ordinary invocations produced cumulative repetitive reasoning | **SUPPORTED (primary)** — 209 ordinary invocations, zero retries, reasoning = 76 % of all output |
| **C3** | Provider prefill or queue latency dominated | **NOT SUPPORTED** — 99.27 % of input was cache-read; the gap correlates **0.943** with that invocation's own output tokens and only **−0.376** with context size |
| **C4** | Streaming / rendering delays distorted the duration | **NOT SUPPORTED, NOT EXCLUDED** — no first-event / actionable-output / terminal-event sub-timings exist |
| **C5** | Retry or output exhaustion amplified the work | **REFUTED** — 0 retries; 0 invocations reached 8192 output tokens |
| **C6** | Harness prompting / accumulated context induced repeated deliberation | **SUPPORTED (contributing)** — the same four subjects re-deliberated over a 420-message transcript |
| **C7** | TWL work selection / execution-control behaviour contributed to repeated work | **SUPPORTED (contributing)** — 16 `select`s for 4 items; phase reasoning ratio 0.94 (`root`), 0.76, 0.69, 0.60 |
| **C8** | Missing or incorrect telemetry prevents classification | **PARTIAL** — 23 of 209 invocations lack `thinking_tokens` (**provider omission**, recorded as UNAVAILABLE, never as zero); the raw wire body was not captured |

### The repetition is topical, not degenerate

No two of the 186 reasoning blocks exceed a 4-gram Jaccard similarity of **0.5**
(**0 pairs** above threshold). This is not a loop repeating identical text; it
is 186 *distinct* deliberations re-litigating the same subjects:

| Subject | Occurrences | Assistant messages |
|---|---|---|
| `progress` | 1,570 | 164 |
| `getStateToPostToWebview` | 233 | 61 |
| `postStateToWebview` | 102 | 34 |
| `publishTaskWorkLedgerProjection` | 72 | 37 |

Every one of the 209 assistant turns produced exactly one valid tool call, so
the model was making real progress throughout — it was re-deriving, not
looping.

## 2. W6 — The successor decision

**`MM-RG-02` is NOT recommended by this evidence, and the reason is decisive.**

W6 authorises recommending `MM-RG-02` only if the evidence establishes **all**
of: material reasoning overhead; verified native low effort; correct invocation
attribution; a sufficiently observable enforcement boundary; a plausible benefit
from limiting that reasoning; and a path to preserve executable correctness.

| Required condition | Met? | Evidence |
|---|---|---|
| Material reasoning overhead | **PARTIAL** | 162,956 reasoning tokens = 76 % of output is material in aggregate, but it is **distributed** across 209 ordinary invocations, not concentrated. |
| Verified native low effort | **NO** | The persisted control was `low` and MM-RG-01 qualified the serialization, but the incident's own **serialized** wire effort is **UNAVAILABLE** (summary-mode captures carry no raw body). The incident therefore does **not** independently verify low effort *at the incident*. |
| Correct invocation attribution | **YES** | 209 distinct `modelRequestId`s, 1:1 join, zero unjoined rows. |
| Sufficiently observable enforcement boundary | **NO** | The raw wire body was not captured, so no wire-level enforcement point is evidenced for this incident. |
| Plausible benefit from limiting that reasoning | **NO** | C1 is **refuted**: no single invocation exceeded 4,856 reasoning tokens, so a per-invocation cap would have fired on at most 2.98 % of the cost. A cap that fires on the *aggregate* would be a budget, not a governor, and the evidence points at **re-entry amplification**, not at excess per call. |
| Path to preserve executable correctness | **NO** | All 209 turns produced a valid tool call. There is no evidence that constraining reasoning would preserve — or improve — executable correctness, and no observation shows reasoning was *excess* relative to the work performed. |

**Six of the six conditions are unmet or only partially met, and the decisive
one is the causal finding itself:** W6 states plainly that *"if repeated
ordinary invocations dominate, investigate TWL or harness prompting instead"* —
and they do dominate here (C2 primary, C6 and C7 contributing). *"If provider
latency dominates, a reasoning-token watchdog is not the appropriate repair"*
— latency does not dominate either (C3 not supported). A reasoning-token
watchdog is therefore **not** the repair this incident calls for.

### What the successor should be

The evidence points at the **execution-control surface**, not at the model:

1. **TWL work-selection re-entry (C7).** 16 `select` operations for 4 distinct
   work items, one of them re-selected **7 times**, consuming **11.0 %** of all
   tool calls, and the `root` phase carried the session's highest reasoning
   ratio (**0.94**, 58,112 reasoning tokens over 24 turns). Each re-entry
   re-primes the model on the entire accumulated transcript — a concrete
   mechanism for the re-deliberation the report describes. This is the
   successor's primary target.
2. **Transcript growth / re-derivation (C6).** The context grew to 420 messages
   and 20,017 re-presented reasoning blocks with **no compaction event**; the
   reasoning ratio falls from 0.96 to 0.55 across the session's deciles, which
   is the signature of re-deliberation over a growing transcript.

### Exactly what to capture during the next natural recurrence

The incident is classified, so no replay is needed. But two measurements were
genuinely unavailable and would settle the remaining uncertainty at near-zero
cost, using **existing** surfaces:

| To capture | Existing seam | Why it matters |
|---|---|---|
| The **serialized** wire effort and effective output cap | The provider-request capture's `summarizeWireReasoning` (`sdk/packages/llms/src/providers/provider-request-capture.ts:258`) and the `model_wire_reasoning` observer registry (`sdk/packages/shared/src/runtime/model-wire-reasoning.ts:286`) — both already exist; the incident capture was simply in `summary` mode | Closes the one condition that failed on both "verified native low effort" and "observable enforcement boundary". It would confirm whether the incident really ran at `low` on the wire. |
| Per-invocation **first-event / actionable-output / terminal-event** timings | The model-behavior-trace boundary already reports `requestDurationMs` and, with the W3 repair, the reasoning-metadata projection (D4/D4b/D4c/D5 are now GREEN) | Turns the currently unmeasurable C4 into a decidable hypothesis and completes the "sufficiently observable enforcement boundary" condition. |

Neither requires a new permanent telemetry subsystem, a new capture path, or
any production instrumentation beyond enabling what already exists.

## 3. The W3 observability correction (bounded, test-only)

The four named MiniMax reasoning-metadata witnesses were reproduced **RED** at
their actual failing seam and diagnosed to a **stale test stub**, not a
production defect:

- The `vi.mock("@cline/llms")` stub supplied only `createGateway`, while the
  runtime imports `createGateway`, `classifyProviderError`,
  `isRetryableProviderError` and `recordPrefixForensicsRuntimeProjection`.
  The runtime therefore threw during request preparation and **never called
  `model.stream()`** (probe: `STREAM_CALLS: 0`), so D4 saw **zero** `finish`
  observations and the witnesses never exercised their subject.
- **Cross-check:** the unrelated sibling suite `agent-runtime.model-behavior-trace.test.ts`
  carries the identical stub and failed 6/9; with the same stub completed it
  passed **9/9**. A defect fixed by one stub edit, in a file with nothing to do
  with MiniMax, cannot be a provider-side or projection-side defect.
- With the stub completed, the **production projection is already correct**:
  it emits `providerReportedReasoningTokens`, `reasoningContentPresent` and
  `reasoningContentBytes` in **UTF-8 bytes** (6 for `"思考"`), and honours the
  "absence, not a fabricated zero" contract.

**Correction:** one test file changed (12 added lines). **Production source
delta: NONE.** No provider-adapter reasoning policy change. No new telemetry
subsystem. **RED (4 failed) → GREEN (4 passed).** Package conservation: 9 failed
files / 43 failed tests → **8 failed files / 39 failed tests**, with **+4
passed** and **no other test status change**; the 39 remaining failures were
measured as pre-existing at ENTRY_HEAD by stashing the change and re-running
the whole package, and are out of scope (recorded as a successor baseline).

W3 also **corrected a W1/W2 measurement error**: the incident's reasoning
UTF-8 bytes ARE observable — they live in the session transcript's assistant
`thinking` blocks (774,112 bytes, correlation **0.9989** with the
provider-reported tokens), not only in the summary capture. `incident-receipts.json`
was updated additively; the frozen predecessor evidence is untouched.

## 4. Terminal properties

| Property | Value |
|---|---|
| Terminal disposition | **`ORIGINAL_INCIDENT_CLASSIFIED`** |
| Production source delta | **NONE** |
| Files changed | **1** (a test file — the W3 stub repair) |
| Outbound provider requests | **ZERO** |
| Live replay | **NOT EXECUTED** (evidence sufficient) |
| Private incident content retransmitted | **NONE** |
| MM-RG-01 / MM-RG-01A evidence | **PRESERVED byte-for-byte** (12/12 and 10/10 manifest checks OK) |
| Predecessor dispositions | native-effort qualification **ACCEPTED**; original symptom **NOT_REPRODUCED** under synthetic arms |
| `MM-RG-02` | **NOT RECOMMENDED** — a reasoning governor is not the repair this incident calls for |
| Successor direction | **TWL execution-control / work-selection re-entry + transcript-growth re-derivation**, with the two named capture gaps closed using existing seams |
| Incident causality | resolved by historical evidence; W3 did not change the classification |

## 5. Evidence index

| File | Content |
|---|---|
| `recon.md` | W0 — authority, predecessor preservation, incident discovery, the unavailable fields |
| `incident-receipts.json` | W1 — 209 per-invocation receipts with usage, context, timing, tool-call and work-item data, plus the field-availability map |
| `classification.md` | W2 — the C1–C8 dispositions with the evidence and remaining uncertainty for each |
| `observability.md` | W3 — the RED→GREEN→conservation correction and the root-cause determination |
| `replay.md` | W4 — why the conditional live replay was NOT executed |
| `exit-report.md` | W5/W6 — this terminal report and the successor decision |
