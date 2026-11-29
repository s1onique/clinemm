# ACT-CLINEMM-PCK-EXTRACTION-EFFICIENCY-RECON-01 — correction 01

Bounded **correction** of the attribution claims in
`terminal-report-01-classification.md`. The predecessor artifact is preserved
byte-exactly (sha256 `88ad4bcdda3b400f7a0ef0e28e4b6272f3bfba6fe34ac20b59bdadc7192577e8`,
9 029 bytes); this document narrows three of its claims. **No reconnaissance is
reopened** — the measured populations are unchanged; only the status of the
conclusions drawn from them is corrected.

## 1. Cache attribution — corrected

| Status | Value | Meaning |
|---|---|---|
| `CACHE_READ_COUNT_MATCH` | **EXACT** | 82 293 (prompt of the preceding ordinary request `k-7ba4lKjAxMuz0UctdCz`) + 141 (its completion) = **82 434** = the PCK specimen's `cached_tokens`. A count-level identity, and nothing more. |
| `PARENT_CACHE_DONOR` | **INFERRED** | That the preceding ordinary request supplied the cached prefix follows from arithmetic and chronology. It is not measured; no request-body capture names the donor. |
| `RENDERED_PREFIX_IDENTITY` | **NOT_ESTABLISHED** | Nothing establishes that the physically rendered provider prefix equals the reconstructable parent conversation, so the reconstructable material is not proven contiguous with, or equal to, the cached prefix. |
| `NEW_CONVERSATION_TOKEN_COUNT` | **NOT_ESTABLISHED** | The **remaining input tokens** number **14 975** (97 409 − 82 434). That number cannot be decomposed into conversation, suffix, visible tool schema and transport framing. |

The predecessor's phrasing "the cache boundary is exactly the end of the parent
conversation" therefore overstated an exact **count match** as an exact
**identity**. The count match is exact; the identity is inferred; the rendered
prefix identity is not established; and the new-conversation token count is not
established.

## 2. Suffix accounting — corrected

| Claim | Corrected status |
|---|---|
| **12 080 bytes** / 195 lines | **Reconstructed suffix measurement.** Produced by feeding the measured populations (80 canonical `source_message_count` messages, 38 `tool_use` / 38 `tool_result` in the interval) to the **production** renderers offline. It measures the **reconstruction**, not a captured request. Section split unchanged: contract 1 876 (31 lines), objective 176, objective + interval 368 (7), bindings 7 180 (118 lines, 115 resolved), observations 2 654 (40 lines, 38 observations). |
| **7 552 bytes** | **Offline compact-rendering measurement.** |
| **37.5 % reduction** | A reduction of **BYTES, not tokens** (12 080 → 7 552 bytes). It carries no token claim and must not be converted into one. |
| **≈ 4 100 suffix tokens** | **Heuristic estimate**, derived from this specimen's own 2.91 bytes-per-token public-text ratio (11 919 B / 4 096 output tokens). Not a tokenizer measurement. |
| **≈ 10 800 remaining unattributed tokens** | **Estimated residual**, obtained by subtracting the heuristic estimate from 14 975. Not a measured decomposition. |
| **Actual suffix token contribution** | **UNKNOWN.** |
| **`SUFFIX_NOT_DOMINANT`** | **NOT_ESTABLISHED.** The predecessor claim that the suffix is not the dominant input term is withdrawn: it rested on converting a byte measurement into a token claim (the "0.81 bytes/token" argument). No candidate term — suffix, visible tool schema, transport framing, wider parent projection — is established as dominant **or** subordinate. |

Consequently the ordinary-vs-PCK difference of 15 116 prompt tokens must not be
attributed to the suffix in **either** direction. `provider-request-captures/`
holds nothing for 2026-11-29 21:27–21:29 and no artifact under the data
directory contains the extraction objective text, so the decomposition remains
unavailable rather than merely unperformed.

## 3. Representability — corrected

The §4 result of the predecessor report — **1 of 7 materially representable** —
is a **sample-level qualitative assessment** of these seven findings in this one
session. It is **not** a general knowledge-quality metric and it is **not** a
measured property of the closed vocabulary. Generic-record fan-out under the
closed vocabulary therefore remains a **HYPOTHESIS**: it is consistent with the
observed fan-out and predicted by the vocabulary's shape, but it is not
established as the mechanism.

## 4. What the correction does NOT change

- The measured populations (80 / 38 / 38, byte and line counts) are unchanged.
- The failure classification is unchanged: `CAPTURE_INSUFFICIENT` for the
  response content, `NOT_ESTABLISHED` for truncation, with `usedTools`,
  `oversized_output`, `no_public_response`, `timeout`, `cancelled`,
  `provider_failure` and `gate_rejected` excluded by source.
- The selection of experiment **A** (explicitly selective prompt-only objective)
  is unchanged, but it no longer rests on a suffix-dominance claim; it rests on
  (i) the established generation failure at the 4096 ceiling and (ii) the
  objective being the only source-established driver of unbounded fan-out.
- `PCK_KNOWLEDGE_QUALITY` remains **NOT_EXECUTED**.
