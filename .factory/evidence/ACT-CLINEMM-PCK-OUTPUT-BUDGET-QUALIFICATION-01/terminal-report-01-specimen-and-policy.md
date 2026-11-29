# ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — terminal report

C1: GO. Ledger authority: `LEDGER_AUTHORITATIVE`. Continuing `EPIC-CLINEMM-IECR/CMP-04`.
The accepted protocol-closure and provider-compatibility repairs were NOT reopened.

## W0 — the actual live specimen (observed, not inferred)

| Observation | Value |
|---|---|
| Extension | 4.1.26-3e088dd0c |
| Session | `1795984083813_0xh1s` |
| Decision | `1795984083813_0xh1s#70#69` |
| Preparation request | `req_BmAnJf_V` |
| Physical attempt | `gw_mKfLXDzRFD` |
| Provider / model | `openai-compatible` / `qwen3.8-flash-next-q2_0` |
| Route / policy | `b_prime` / `qwen-strata-v1` (predecessor parameter set) |
| Input / cache-read / remaining tokens | 87 244 / 77 364 / 9 880 (reported reuse 88.68 %) |
| Physical duration | 48 587 ms (engine Monitor: 48.5 s) |
| Output tokens | 1 024 (engine Monitor: termination `Max tokens`, prefill 331 tok/s, decode 55.2 tok/s) |
| Extraction outcome | `invalid_json` |
| Committed records | 0 |

Disposition recorded by this ACT, and NOT extended:

- **OUTPUT_BUDGET_EXHAUSTION: ESTABLISHED.** The engine terminated at the
  requested 1 024-token cap.
- **TRUNCATION_AS_SOLE_CAUSE_OF_INVALID_JSON: NOT_ESTABLISHED.** The invalid
  JSON is correlated with truncation but not proved to be caused by it alone.
- **REASONING_TOKEN_CONSUMPTION: UNKNOWN.** The provider reported no reasoning
  counter for that request, so the value stays absent — it is not zero.

## W1 — the bounded policy experiment

Exactly one parameter was changed:

| Parameter | Predecessor | Experimental |
|---|---|---|
| `reasoning_effort` | `none` | `none` (conserved) |
| `temperature` | `0.1` | `0.1` (conserved) |
| `response_format` | `{type: json_object}` | conserved (and still omitted for tool-bearing B′ requests) |
| `max_tokens` | **1024** | **4096** |

Source identity (recorded as constants, not prose):

- `PCK_PREDECESSOR_OUTPUT_BUDGET_TOKENS = 1024`
- `PCK_EXPERIMENT_OUTPUT_BUDGET_TOKENS = 4096`
- `PCK_OUTPUT_BUDGET_EXPERIMENT_ID = "ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01/output-budget-1024->4096"`
- file: `sdk/packages/core/src/extensions/context/precompaction-knowledge-checkpoint/inference-policy.ts`

Unchanged by this ACT: the exact model allowlist (`qwen3.8-flash-next-q2_0`), the
provider compatibility gate (`openai-compatible`), the request-purpose scope, the
operator opt-in (`CLINEMM_PCK_INFERENCE_POLICY=qwen-strata-v1`), the feature flag,
the accepted `response_format` compatibility guard, ordinary inference, the
parent's tools, the extraction instructions, the parser, the closed knowledge
schema, the publication gate and the 180-second deadline. No new policy framework
and no independently tunable environment knob: the budget stays a frozen constant.

**The predecessor's historical qualification does NOT transfer to the new budget.**
The new budget is UNQUALIFIED. This ACT does not claim that a larger budget
repairs extraction — no live evidence for that exists.

## W2 — capture metadata: what the existing seam exposes

| Observation | Status | Where |
|---|---|---|
| Normalized finish reason | AVAILABLE | `generateSummary` → `finishReason` (`AgentModelFinishReason`) |
| Raw finish reason | **UNAVAILABLE** | the transport normalizes and does not publish the raw provider string; exposing it would need a shared-adapter/protocol change this ACT does not make |
| Output-token count | AVAILABLE | `usage.outputTokens` |
| Reasoning-token count | AVAILABLE when reported | `usage.reasoningTokenCount` (presence-carried; a reported 0 stays 0) |
| Public-text token count | **UNAVAILABLE** | no seam reports it; it is not derived from a character count |
| Public-text byte size | AVAILABLE (measured) | `Buffer.byteLength(text, "utf8")` at the attempt boundary |

The available scalars are persisted in the EXISTING opt-in PCK capture
(`normalizedFinishReason`, `incompleteReason`, `outputTokens`,
`reasoningTokenCount`, `publicTextByteSize`), carried by presence. Missing values
are absent — never fabricated as zero. The extraction outcome remains
independent of generation termination. No raw response capture, no private
reasoning capture, no new diagnostic subsystem; the capture stays DEFAULT_OFF.

(continued in `terminal-report-02-qualification.md`)
