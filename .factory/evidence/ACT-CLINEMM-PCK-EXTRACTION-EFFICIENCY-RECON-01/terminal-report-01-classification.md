# ACT-CLINEMM-PCK-EXTRACTION-EFFICIENCY-RECON-01 — terminal report

Bounded continuation of `EPIC-CLINEMM-IECR/CMP-04`. Read-only: no production
change, no VSIX build, no forced compaction, no output-budget increase, no test
suite, no Factory development.

## 1. Source-established properties (re-verified in the current tree)

| Property | Location |
|---|---|
| Extraction objective is a fixed runtime-owned string asking for established knowledge, supporting evidence, unresolved hypotheses and per-claim references | `prefix-preserving-route.ts:78` (`PCK_EXTRACTION_OBJECTIVE`) |
| The contract fixes a closed vocabulary but states **no maximum record count** and **no omission instruction** | `prefix-preserving-request.ts:73-105` |
| `renderBindingsSection` emits **one line per resolved binding**, verbose textual coordinates | `prefix-preserving-request.ts:248-267` |
| `renderObservationsSection` emits **one line per supplied observation** | `prefix-preserving-request.ts:276-291` |
| `buildExtractionSuffix` places the contract BEFORE objective, interval, bindings and observations | `prefix-preserving-request.ts:300-316` |
| Suffix renderers never copy tool-result bodies | same |
| `extractCheckpointJson` strips `<think>` blocks and one outer fence, then `JSON.parse` | `model-request.ts:258-274` |
| Terminal reason `invalid_json` is returned **only** when that parse fails | `runtime.ts:817-824` |
| `oversized_output` needs > 64 000 chars; the specimen is 11 919 bytes, so that branch did not fire | `runtime.ts:108,800` |
| `usedTools` rejection precedes parsing, so a tool-call continuation could not have been reported as `invalid_json` | `runtime.ts:786-792` |
| Zero admitted records is classified `gate_rejected` **only** after a successful parse | `runtime.ts:862-869` |
| `generateSummary` sends **either** `messages` **or** `request` — never both | `summary-generation.ts:473-476` |
| Vocabulary: 6 atoms, 6 arguments, 5 qualifications, 5 kinds, 3 statuses, 3 assurances; no free-text field, no value/identifier slot | `closed-vocabulary.ts` |

## 2. Recovered specimens (actual artifacts)

`~/.vscodium-roz/cline-data/pck-prefix-capture/pck-prefix-capture.jsonl` holds
three PCK records (identity + outcome only, **no request body, no response text**).

| # | Session | Decision | Route | Input | Cache read | Output | Finish | Outcome |
|---|---|---|---|---|---|---|---|---|
| 1 | 1795978918020_utepu | #49#48 | b_prime | — | — | — | — | provider_failure |
| 2 | 1795984083813_0xh1s | #70#69 | b_prime | 87 244 | 77 364 | 1 024 | (unreported) | invalid_json |
| 3 | 1795987011675_u29ni | #39#38 | b_prime | 97 409 | 82 434 | 4 096 | max-tokens | invalid_json |

The usage for specimen 3 was recovered from
`usage-observability/uo_openai-compatible_qwen3_8-flash-next-q2_0_nosession_noreq_0_20261129212841854.usage-observability.json`
(`prompt_tokens` 97 409, `cached_tokens` 82 434, `completion_tokens` 4 096).
The preceding ordinary request is `…model_request_k-7ba4lKjAxMuz0UctdCz_38…`
(`prompt_tokens` 82 293, `completion_tokens` 141, `cached_tokens` 80 520).

**Arithmetic that is established, not inferred**

- 97 409 − 82 293 = **15 116** tokens between the preceding ordinary request and PCK.
- 82 293 + 141 = **82 434** = the PCK's `cached_tokens`: the cache boundary is
  exactly the end of the parent conversation, so the uncached tail is
  **14 975** tokens.
- Therefore the *new conversation material* is 141 tokens and the **uncached new
  material is 14 975 tokens**. The 15 116 figure is not the suffix.

## 3. Reconstructed suffix (NOT a captured request)

Populations measured from the session artifacts: `compaction.json`
`source_message_count` = **80**; those 80 messages carry **38** `tool_use` and 38
`tool_result` blocks (37 `run_commands`, 1 `fetch_web_content`); tool-call ids are
29 chars; canonical message ids are `msg_` + 9 chars.

Fed to the **production** `buildExtractionSuffix` offline
(`/tmp/pck_measure.ts`, not committed):

| Section | Bytes | Lines |
|---|---|---|
| Fixed contract | 1 876 | 31 |
| Objective paragraph | 176 | 1 |
| Objective + authorized-interval block | 368 | 7 |
| **Bindings (115 resolved lines)** | **7 180** | **118** |
| **Observations (38 lines)** | **2 654** | **40** |
| **Complete suffix** | **12 080** | **195** |
| Compact lossless candidate (offline only) | 7 552 | 191 (−37.5 %) |

Explicit **estimate** (basis: this specimen's own `publicTextByteSize`
11 919 B / 4 096 output tokens = 2.91 B/token — not an inference from bytes
alone): suffix ≈ **4.1 k tokens**; compact candidate ≈ 2.6 k tokens.

Consequence, stated as a measurement rather than a theory: the reconstructed
suffix **cannot be** the 14 975 uncached tokens (implied 0.81 bytes/token, which
no tokenizer produces). **≈ 10.8 k uncached tokens are not the suffix**, and the
retained artifacts do not contain the physical request body that would identify
them. Candidates that remain unestablished: the visible tool-schema block
(12 795 B / 9 tools in an unrelated Nov-26 `wire_request` capture), transport
framing, or a parent projection wider than the reconstructable material.
`provider-request-captures/` has no capture for 2026-11-29 21:27–21:29, and no
file under the data directory contains `EXTRACTION OBJECTIVE`.

## 4. Representability of the actual findings (K4-style)

Session content: adversarial falsification of ten Keycloak R1–R10 production
risk findings. Representative consequential findings and their fate:

| Finding | Expressible as | Material information retained |
|---|---|---|
| `startup.sh` runs `kc.sh build` at start | `OPERATION_INVOKED` + argument `build` | yes (the one argument the enum covers) |
| per-pod pool max set manually | `CONFIGURATION_VALUE_SET` | **no** — there is no value slot |
| `revisionHistoryLimit` 10 vs 3 | `CONFIGURATION_VALUE_SET` | **no** |
| in-cluster registry absent from image reference | `IMPLEMENTATION_INSPECTED` | **no** |
| no circuit breakers in MtsOmni / NotificationService | `SEARCH_RETURNED_NO_MATCH` + `BOUNDED_TO_SEARCH_SCOPE` | partial (bounded, unnamed) |
| preStop 5 s trades rollout latency for safety | `hypothesis` + `OBSERVATION_ONLY_NO_CAUSATION` | **no** — no statement field |
| hardcoded OTP timeouts in two senders | `CONFIGURATION_VALUE_SET` | **no** |

**Result:** 1 of 7 is materially representable; 100 % are *syntactically*
admissible. The vocabulary is deliberately closed (that is its virtue), but the
consequence for this session is that a faithful extraction degenerates into many
near-identical generic records — exactly the shape that maximises output length
while carrying almost no knowledge. This is the first mechanism that predicts the
observed fan-out, and it is independent of truncation.


## 5. Failure classification

- **Not captured:** the failed public text. The artifacts retain only
  `publicTextByteSize` = 11 919. → `CAPTURE_INSUFFICIENT` for the *content*.
- **Excluded by source (not speculation):** `usedTools` (would have been
  `tool_call_attempted`), `oversized_output` (64 000 cap), `no_public_response`
  (11 919 B), `timeout` / `cancelled` / `provider_failure` (finish = max-tokens).
- **Established:** the response was **plain public text of 11 919 bytes that did
  not parse**, generated to the `max-tokens` ceiling.
- **Consistent and preferred, not established:** truncated JSON — a JSON array cut
  mid-object at the ceiling. **Also consistent:** non-JSON prose, repetition, or
  excessive enumeration of generic records (§4).
- Truncation as the sole cause remains **NOT_ESTABLISHED**.

Smallest one-shot discriminator (not performed; needs separate operator
authorisation): retain the first and last 512 bytes plus a record count of the
public text of the single existing attempt (one attempt, same ceiling, no new
instrumentation), or a bounded local replay of one composed request against the
same endpoint. Either distinguishes truncation from prose / repetition /
enumeration without enabling global provider-request capture.

## 6. Recommended successor experiment

**A — explicitly selective extraction objective (prompt-only, first).**
Rationale: the failure is generation, and the objective is the only
source-established driver of unbounded fan-out (§1, §4); §3 shows the suffix is
*not* the dominant input term, so compacting it cannot be the first lever.
Contents: at most three high-value representable records; explicit omission of
unrepresentable findings; minimal necessary references; an empty collection
permitted; keep the 4096 ceiling and the same grammar.

Then, independently: **B — compact lossless rendering** (measured −37.5 % of
suffix bytes, 12 080 → 7 552), then **C** (terminal directive after metadata) and
**D** (distinguish an intentional empty collection from `gate_rejected`).

`PCK_KNOWLEDGE_QUALITY` remains **NOT_EXECUTED**. The additional-input-token
investigation (§3 remainder) and the post-compaction cache-recovery investigation
stay separate.
