# W2 — Classification of the original incident

Subject: task/session `1796287654167_zp9tu`
(`ACT-CLINEMM-TWL-HEADER-PROGRESS-01`, 2026-12-03T08:47:34.324Z → 09:54:54.102Z).
All figures are derived from the receipts in `incident-receipts.json`, which are
themselves derived only from pre-existing production diagnostics.

## 2.0 The measurement that drives the classification

| Measure | Value |
|---|---|
| Provider invocations | **209** (iterations 1..209, one `modelRequestId` each) |
| Retries / multi-attempt invocations | **0** (all `observedAttemptCount = 1`, `usageScope = physical-attempt`) |
| Provider-reported reasoning tokens | **162,956** over the 186 invocations that report them |
| Provider-reported output tokens | **214,316** (all 209 invocations) |
| **Reasoning share of all output tokens** | **76.0 %** (79.3 % within the 186 comparable invocations) |
| Reasoning-to-output ratio | mean 0.606, median 0.653, p90 0.949 |
| Invocations with ratio > 0.5 / > 0.8 | 116 / 70 (of 186) |
| Largest single-invocation reasoning | 4,856 tokens = **2.98 %** of all reasoning |
| Largest single-invocation output | **4,982** tokens |
| Invocations reaching an 8192 or 32768 output ceiling | **0** |
| Median per-invocation reasoning | 294 tokens |
| Mean per-invocation reasoning | 876 tokens |
| Session wall clock | 3,911 s (65.2 min) |
| Valid tool calls | **209** (one per assistant turn, none wasted) |
| Reasoning UTF-8 bytes | UNAVAILABLE (summary-mode captures carry no reasoning text) |

## 2.1 Per-hypothesis dispositions

### C1 — One invocation consumed excessive reasoning: **REFUTED**

The largest single invocation produced 4,856 reasoning tokens, which is
**2.98 %** of the session's total. The top 5 invocations together are 13.3 % and
the top 20 are 42.8 %. There is no dominant invocation; the cost is
**distributed across 209 ordinary invocations**. A watchdog scoped to "one
runaway invocation" would have fired on at most 4,856 tokens while the real
cost — 162,956 tokens — was spread thin.

### C2 — Several ordinary invocations produced cumulative repetitive reasoning: **SUPPORTED (primary)**

This is the classification that the evidence establishes.

- 209 invocations, **zero** retries: the repetition is not retry amplification.
- Reasoning is **76 %** of all billed output: the model's thinking, not its
  delivered work, dominated the token spend.
- The repetition is *topical*, not verbatim: no two of the 186 reasoning blocks
  exceed a 4-gram Jaccard similarity of 0.5 (0 pairs above threshold), so this
  is **not** a degenerate loop repeating identical text. It is 186 distinct
  deliberations that keep re-litigating the same four subjects —
  `progress` 1,570 occurrences / 164 messages, `getStateToPostToWebview` 233 /
  61, `postStateToWebview` 102 / 34, `publishTaskWorkLedgerProjection` 72 / 37.
- The per-invocation reasoning is *individually ordinary* (median 294 tokens)
  but **systematically elevated**: MM-RG-01's qualified LOW-effort arm on the
  same provider reported **39–74** provider reasoning tokens with a median
  streamed reasoning volume of 193–494 bytes. The incident's median is **4.0×**
  the top of that band and its maximum is **65.6×** it.

### C3 — Provider prefill or queue latency dominated: **NOT SUPPORTED**

- 99.27 % of the input was `cache_read_input_tokens` (62,929,152 of 63,391,056
  input tokens), so there is no large uncached prefill to wait on.
- The inter-invocation gap correlates **0.943** with the invocation's own output
  token count: wall time scales with how much the model generated, not with a
  fixed queue delay.
- The gap correlates only **−0.376** with accumulated context, i.e. the long
  pauses are not context-size prefill.

### C4 — Streaming or rendering delays distorted the apparent duration: **NOT SUPPORTED, BUT NOT EXCLUDED**

The gaps are explained by generation volume (correlation 0.943), and every one
of the 209 assistant turns carried exactly one valid tool call, so the UI was
consuming real work. However the capture surface records only the **usage
observation** timestamp, not first-event / actionable-output / terminal-event
sub-timings, so rendering-side distortion **cannot be measured** and is
recorded as *unverified*, not as absent.

### C5 — Retry or output exhaustion amplified the work: **REFUTED**

- Retries: **0**. 209 distinct iterations, 209 distinct `modelRequestId`s, all
  `observedAttemptCount = 1`.
- Output exhaustion: **0** invocations reached 8192 output tokens; the largest
  was 4,982 and only 5 invocations exceeded 4,000. No truncation, no
  output-exhaustion recovery, and no second attempt anywhere in the session.

### C6 — Harness prompting or accumulated context induced repeated deliberation: **SUPPORTED (contributing)**

The transcript shows the model repeatedly re-deriving the same architectural
conclusions about the state-projection / publication path (233 +
`getStateToPostToWebview`, 102 + `postStateToWebview`, 72 +
`publishTaskWorkLedgerProjection` mentions), and the accumulated context grew
from 2 to 420 messages (max 623,421 estimated tokens, 20,017 reasoning blocks
re-presented in requests). The reasoning ratio rises with context early
(decile 1 mean ratio 0.96) and falls later (decile 9 mean 0.55), consistent
with re-deliberation over a large, growing transcript rather than with any
single pathological step.

### C7 — TWL work selection or execution-control behavior contributed to repeated work: **SUPPORTED (contributing, quantified)**

The task-work-ledger control surface consumed **27 of 209 tool calls (11.0 %)**
and **16 `select` operations** for only **4 distinct work items**:

| Selected item | `select` count | Assistant turns | Reasoning tokens | Output tokens | Reasoning ratio |
|---|---|---|---|---|---|
| `root` | 1 | 24 | 58,112 | 61,578 | **0.94** |
| `twl-header-progress-projection` | 4 | 53 | 51,531 | 68,207 | 0.76 |
| `twl-header-progress-qualification` | 4 | 70 | 29,703 | 49,199 | 0.60 |
| `twl-header-progress-publication` | **7** | 52 | 22,462 | 32,755 | 0.69 |
| (pre-select) | — | 10 | 1,148 | 2,577 | 0.45 |

`twl-header-progress-publication` was re-selected **7 times** for a single work
item, and the `root` phase carried the session's highest reasoning ratio
(0.94) with 58,112 reasoning tokens. Re-selecting an item re-enters the
execution quantum and re-primes the model on the whole accumulated transcript,
which is a concrete mechanism for the repeated re-deliberation recorded in C6.

### C8 — Missing or incorrect telemetry prevents classification: **PARTIAL**

The causal classification **is** possible, because the decisive measurements
(per-invocation provider-reported reasoning tokens, output tokens, attempt
identity, tool-call validity, work-item transitions) were already being
recorded. Gaps that remain, and that bound the *strength* of the claims:

| Gap | Count | Effect on this classification |
|---|---|---|
| `thinking_tokens` absent from the provider usage record | **23 of 209** invocations | Reasoning volume is a **lower bound**; the true total is ≥ 162,956. These 23 are exactly the low-output invocations (median output 109 vs 623 for the rest), consistent with a provider that omits the field when there is little or no thinking — i.e. **provider omission**, not a zero. Classified as UNAVAILABLE, never as zero. |
| Raw wire body (`output_config.effort`, `max_tokens`) | 209/209 | The **serialized** effort and the **effective output ceiling** at incident time are UNAVAILABLE; the captures are `mode: summary`. The persisted control was `effort: low` (requested and resolved) but the serialized value is unverified. |
| Reasoning UTF-8 bytes | 209/209 | **AVAILABLE** (W3 correction) — the session transcript's assistant `thinking` blocks carry the reasoning text: **774,112** total UTF-8 bytes over 186 turns, median 1,335.5 / max 23,102 per turn, correlation **0.9989** with the provider-reported token counts. Only the provider-request *summary* capture lacks reasoning text. |
| Per-invocation first-event / actionable-output / terminal-event timings | 209/209 | UNAVAILABLE; only the usage-observation timestamp exists. |
| Compaction boundary | — | UNAVAILABLE: no compaction event appears in the transcript or the captures. Context grew to 420 messages without compaction. |

## 2.2 Terminal classification

**`ORIGINAL_INCIDENT_CLASSIFIED`** — the historical evidence is sufficient and
no replay is required.

The incident is **not** a single runaway invocation (C1 refuted), **not** retry
or output exhaustion (C5 refuted), and **not** provider queue latency (C3 not
supported). It is a **cumulative** phenomenon: 209 ordinary, non-retried
invocations at the persisted LOW effort in which reasoning consumed **76 %** of
all output tokens while the model repeatedly re-deliberated the same
state-projection subjects over a growing 420-message transcript (C2 + C6),
with the task-work-ledger selection surface materially amplifying the
re-entry cost (C7). 23 invocations lack provider reasoning usage and the wire
body was not captured, so the reasoning volume is a lower bound and the
serialized effort is unverified at incident time (C8, partial).
