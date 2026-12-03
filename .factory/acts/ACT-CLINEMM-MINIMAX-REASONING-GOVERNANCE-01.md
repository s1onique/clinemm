# ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01

**Short ID:** `MM-RG-01`
**Epic:** ClineMM Reasoning Governance
**Authorization:** `C1: GO.`
**Execution mode:** Reconnaissance → empirical qualification → conditional bounded repair
**Primary subject:** MiniMax M3.1 Flash (`MiniMax-M3.1-Flash`)

**Verdict:** `NATIVE_EFFORT_ALREADY_CORRECT_LOW_EFFECTIVE`
(the reported PERFORMANCE symptom is additionally recorded as `NOT_REPRODUCED`)

**Production delta:** **NONE.** No tracked source file was changed by this ACT.

---

## 0. Hard scope

Question under investigation:

> Does ClineMM correctly control the native provider reasoning effort on the
> MiniMax M3.1 Flash route — and is the reported excessive-reasoning symptom
> caused by the native control, by its loss, by the endpoint, by the model, by
> the context, or by output exhaustion?

The chain under investigation:

```
P0  UI reasoning selection (persisted provider settings)
 ↓
P1  effective ProviderConfig  (provider-settings.ts:238-242, :317)
 ↓
P2  AgentConfig                (handler-factory.ts:213)
 ↓
P3  GatewayStreamRequest       (gateway.ts GatewayModelAdapter.stream)
 ↓
P4  capability resolution      (portable-reasoning.ts requiresNativeReasoningOption)
 ↓
P5  provider-option composition (routing/minimax-thinking.ts)
 ↓
P6  SDK serialization          (vendors/anthropic.ts → @ai-sdk/anthropic)
 ↓
P7  FINAL serialized HTTP body (provider-request-capture.ts → summarizeWireReasoning)
 ↓
P8  provider stream → normalized reasoning events → runtime telemetry
```

Explicitly OUT of scope and NOT implemented: a reasoning governor, a
stream-aborting reasoning watchdog, repetition detection, new cancellation
machinery, a new retry policy, TWL lifecycle changes, PCK algorithm changes,
Qwen reasoning-budget redesign, DeepSeek policy changes, automatic provider
migration, a generic capability-framework redesign, global prompt optimization,
and new permanent telemetry infrastructure.

---

## 1. Findings

### 1.1 The actual route (W0)

Provider `minimax`, model `MiniMax-M3.1-Flash` (official capitalized spelling),
endpoint `https://api.minimax.io/anthropic/v1` — a **direct** Anthropic-Messages
endpoint, not a relay. The persisted user selection is
`reasoning: { enabled: true, effort: "low" }` (and `actModeReasoningEffort` /
`planModeReasoningEffort` = `low`).

The production seam was resolved end to end (the eight boundaries above), so no
implementation change was made before the seam was known.

### 1.2 The wire contract (W1) — `NATIVE_EFFORT_SERIALIZED`

| Configuration | Serialized native effort |
|---|---|
| Unspecified | **OMITTED** (provider default applies; NOT "disabled") |
| Enabled, no explicit effort | `medium` (a ladder value the model advertises) |
| Explicit `None` | **REJECTED before transport** (no HTTP request at all) |
| low / medium / high / xhigh / max | `output_config.effort` = the exact value |

No competing `reasoning_effort`, `effort` or `reasoning` field is ever emitted
alongside it. The effort survives the successor invocation after a tool result
and is re-serialized identically on every retry attempt.

**No numeric reasoning-only budget exists on this route** (no
`thinking.budget_tokens`, no `thinking.type: "enabled"`), so the W2.6
numeric-budget discriminator is NOT_APPLICABLE.

### 1.3 The live discriminator (W2)

68 live provider requests on the real endpoint with the authorized credential
(52 primary matrix + 12 context-scale probe + 4 exact-head confirmation) —
**68 of the 96 cap**.

Provider-reported reasoning tokens on the architectural fixture F2:
**low 39–74, medium 77–160, max 118–332** (monotone). Streamed reasoning bytes
at low 193–494 versus max 1220–1601. Executable acceptance: low **8/8**,
medium 6/6, max 6/6, omitted 5/6 (one conservation-check failure, reported
separately). At ~46k synthetic context tokens the symptom still did not appear
at low effort.

### 1.4 Causal classification

| Hypothesis | Outcome |
|---|---|
| H1 incorrect effort serialization | **REFUTED** |
| H2 loss of reasoning configuration | **REFUTED** |
| H3 unsupported / ineffective native controls | **REFUTED** |
| H4 intrinsic excessive reasoning despite correct controls | **NOT SUPPORTED** |
| H5 prompting / accumulated context | **REFUTED** |
| H6 output-budget exhaustion / recovery amplification | **NOT OBSERVED** |

Decision **D2** applies (correct serialization, effective native control);
decision **D1** does not, so W4 was **NOT_EXECUTED** and no repair was made;
decision **D5** applies to the performance symptom, which was not reproduced.

### 1.5 Conservation (W5)

C01–C15 all hold. ACT-owned diagnostic failures: **ZERO**.

---

## 2. Recommendation

The **verified low-effort configuration is recommended** — and it is already
the user's persisted setting. The persisted default was **NOT** changed (the ACT
forbids changing it without authorization, and none was sought).

**MM-RG-02 is NOT justified by this evidence.** At the incumbent's `low` effort
there is no material residual reasoning overhead on the qualified path
(0–93 streamed reasoning bytes, ≤20 provider reasoning tokens at production
context scale, 100% executable correctness), so a reasoning watchdog would add
machinery for a defect that does not exist there.

---

## 3. Evidence

Canonical location:
`.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/`

| File | Content |
|---|---|
| `recon.md` | W0 reconnaissance + the full W1 wire-contract qualification |
| `live-results.jsonl` / `-summary.json` | Primary matrix: 52 wire receipts + invocation metrics |
| `context-scale-live-results.jsonl` / `-summary.json` | The bounded H5 probe at ~46k context tokens |
| `exact-head-live-results.jsonl` / `-summary.json` | Exact-head confirmation at SUBJECT_HEAD |
| `comparison.json` | Computed arm comparison, primary metric, request accounting |
| `verification.md` | W5 conservation, the test/typecheck gates, pre-existing-failure classification |
| `exit-report.md` | The terminal report |
| `SHA256SUMS` | SHA-256 of every artifact |

ENTRY_HEAD `31c1b59a614464e8951fe3f48c8f05a29cb791a1`;
SUBJECT_HEAD `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10`.

Evidence labels: the reasoning-selection matrix is **REAL_PRODUCTION_SEAM**
(SYNTHETIC input); the arm matrix, the context-scale probe and the exact-head
confirmation are **LIVE** (SYNTHETIC input); reasoning tokens are
provider-reported usage and reasoning bytes are observed reasoning bytes.

---

## 4. Successor recommendations (recorded, NOT implemented)

1. **Bounded original-incident evidence continuation** — capture the real
   incident session's prompt and accumulated conversation and re-run the live
   comparison at the persisted `low` effort. MM-RG-02 should be reconsidered
   only if that continuation reproduces excessive reasoning at `low`.
2. **MiniMax reasoning-metadata telemetry** — the pre-existing
   `agent-runtime.minimax-reasoning-trace01.test.ts` D4/D4b/D4c/D5 failures
   (the AI SDK reports "unsupported reasoning metadata" for
   `MiniMax-M3.1-Flash`) concern reasoning-metadata OBSERVABILITY, not the
   native effort control, and qualify in a separate successor ACT.

