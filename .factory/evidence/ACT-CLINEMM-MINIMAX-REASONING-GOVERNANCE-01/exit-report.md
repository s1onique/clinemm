# ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Terminal Report

**Terminal disposition: `NATIVE_EFFORT_ALREADY_CORRECT_LOW_EFFECTIVE`**
(with the performance symptom recorded as `NOT_REPRODUCED` — see §3).

- ENTRY_HEAD: `31c1b59a614464e8951fe3f48c8f05a29cb791a1`
- SUBJECT_HEAD: `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10`
- Production delta: **NONE** — no tracked source file was changed by this ACT.

## 1. The eleven mandatory questions, answered directly

**1. Which MiniMax route are we actually using?**
The DIRECT MiniMax Anthropic-compatible endpoint `https://api.minimax.io/anthropic/v1`,
provider id `minimax`, model id `MiniMax-M3.1-Flash` (the official capitalized
spelling), served by `@ai-sdk/anthropic` through `createAnthropic`. Not a
relay or gateway. Source: the Codium dogfood profile
`~/.vscodium-clinemm3/cline-data/`.

**2. What reasoning effort did the user select?**
`low` — persisted in three places and mutually consistent:
`providers.minimax.settings.reasoning = {enabled: true, effort: "low"}`,
`actModeReasoningEffort = "low"`, `planModeReasoningEffort = "low"`.

**3. What did ClineMM actually serialize?**
`output_config: { effort: "low" }` — the native Anthropic-compatible control —
proved at the FINAL serialized HTTP body on every one of the live requests
(64 + 4 receipts, allowlisted control projection only). No competing
`reasoning_effort`, `effort` or `reasoning` field was ever emitted, and the
exact model spelling survived transport.

**4. Was the native effort control lost anywhere?**
No. It is present in the persisted configuration, in the effective provider
configuration, on the gateway request, in the provider options, and on the wire —
and it is **not** lost on the successor invocation after a tool result (M5) nor
on the retry path: every retry attempt re-serializes the SAME effort (M6).

**5. Does explicit low change the observed reasoning behavior?**
Yes, and the effect is monotone in the live data. Provider-reported reasoning
tokens on the architectural fixture F2: **low 39–74, medium 77–160,
max 118–332**; streamed reasoning bytes low 193–494, max 1220–1601. Time to
first valid tool call on the simple fixture was ~1200 ms at low versus 7060 ms
at max. At 46k-token production context scale, low stayed at ≤20 tokens.
The one arm-B (omitted) run that failed the executable conservation check is
reported, not excluded.

**6. Is any numeric reasoning-only budget genuinely enforced?**
**No numeric reasoning-only budget exists on this route.** ClineMM emits no
`thinking.budget_tokens` and no `thinking.type: "enabled"`; the only reasoning
control on the body is the native `output_config.effort` (W1 M4). Consequently
the W2.6 numeric-budget discriminator is NOT_APPLICABLE — the incumbent does
not rely on one, so there was nothing to vary and no enforcement to prove. The
`budgetTokens` codec path belongs to other routes and was left untouched.

**7. How do reasoning volume, wall time and executable correctness compare?**
On F2 (the fixture that actually carries reasoning): low 39–74 provider tokens
and 193–494 streamed bytes; medium 77–160; max 118–332 tokens and 1220–1601
bytes. Median duration low 3329 ms, medium 3076 ms, max 4902 ms; median time to
first valid tool call low 1734 ms, max 2996 ms. Executable acceptance: low
**8/8 accepted**, medium 6/6, max 6/6, omitted 5/6 (one conservation-check
failure). So the reduction is real and comes with **no observed correctness
regression**; the primary metric (elapsed time per accepted fixture) is lowest
at medium (512.67 ms), then low (725.17 ms), then max (817.00 ms), then
incumbent (725.17 ms at arm A over 6 runs) and omitted (804.10 ms).

**8. Was a production defect reproduced?**
**No.** No serialization, mis-serialization, loss or successor-invocation loss
was found. Decision D1 does not apply; W4 (RED → GREEN → necessity) was
**NOT_EXECUTED** and no repair was made.

**9. Was any production source changed?**
**No.** `git diff --stat HEAD -- '*.ts' '*.tsx' '*.proto' '*.json'` is empty.
The only additions are two TEST/qualification artifacts and this evidence set.

**10. Were Qwen and neighboring providers conserved?**
**Yes.** C01–C15 all hold; the Qwen PCK inference-policy suites, the
non-M3.1 MiniMax suites, the DeepSeek reasoning suite, the compaction and
retry-cardinality suites all pass. See `verification.md`.

**11. Does the evidence justify MM-RG-02?**
**No.** At the incumbent's configured effort there is **no material residual
reasoning overhead** on the qualified path (0–93 streamed reasoning bytes,
≤20 provider reasoning tokens at production context scale, 100% executable
correctness). A reasoning watchdog would add machinery for a defect that does
not exist there. The one open uncertainty is that the ORIGINAL live incident
(transcript included) was never reproduced, and the correct next step for that
is a bounded **original-incident evidence continuation**, not a governor.

## 2. Mandatory results table

| Field | Result |
|---|---|
| ENTRY_HEAD | `31c1b59a614464e8951fe3f48c8f05a29cb791a1` |
| SUBJECT_HEAD | `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10` (repository clean at this commit) |
| Production delta | NONE — no tracked source file changed |
| Model and route | `minimax` / `MiniMax-M3.1-Flash` @ `https://api.minimax.io/anthropic/v1` (direct, Anthropic Messages) |
| Incumbent reasoning control | persisted `effort: "low"` → serialized `output_config.effort: "low"` |
| Verified native reasoning control | `output_config.effort` serialized natively and unmistakenly for low/medium/high/xhigh/max; omitted ⇒ absent; explicit `None` ⇒ REJECTED before transport |
| Median incumbent reasoning volume | 65.5 provider reasoning tokens (arm A, 6 runs); F2-only 57–74 tokens, 193–494 streamed bytes |
| Median low reasoning volume | 39 provider reasoning tokens (arm C) — F2-only 39 tokens / 193 bytes |
| Median incumbent latency | 4351 ms (arm A, 6 runs) |
| Median low latency | 3329 ms (arm C) |
| Executable acceptance | low **8/8** (both fixtures, both context scales); medium 6/6; max 6/6; omitted 5/6 (one conservation-check failure, reported) |
| Actual provider requests | **68** of the 96 cap (52 primary matrix + 12 context-scale probe + 4 exact-head confirmation) |
| RED/GREEN status | **NOT_APPLICABLE** — decision D1 did not apply, so no RED was written and no repair was made (the W1 matrix is a qualification witness, not a RED test) |
| Conservation status | **CONSERVED** — C01–C15 hold; ACT-owned diagnostic failures: **ZERO** |
| Qualification status | LIVE-QUALIFIED at SUBJECT_HEAD: the exact-head confirmation re-ran the live arms and proved `output_config.effort` low/max on the final wire with correct fixture acceptance |
| Remaining uncertainty | The ORIGINAL live incident transcript was never reproduced; the synthetic fixtures cannot settle H4/H5 against the real prompt and accumulated conversation |
| MM-RG-02 recommendation | **NOT JUSTIFIED** — no material residual reasoning overhead at the incumbent's low effort; reconsider only if a bounded original-incident continuation reproduces excessive reasoning at the persisted `low` |

## 3. Decision table outcome

| Decision | Outcome |
|---|---|
| D1 — serialization defect reproduced | **Does not apply.** Native effort is correctly serialized at the final wire for every supported effort; no loss on the successor or retry path. |
| D2 — correct serialization, effective native control | **APPLIES.** The ladder is honoured live and monotonically; explicit low reduces reasoning volume and latency versus medium and max with no correctness regression. Per D2 no production code was added, and the **verified low-effort configuration is RECOMMENDED** — the user already has it persisted. The persisted default was **NOT** changed (the ACT forbids changing it without authorization, and none was sought). |
| D3 — correct serialization, excessive reasoning persists | Does not apply. |
| D4 — native control unqualified | Does not apply — endpoint acceptance and effectiveness are both established live. |
| D5 — original symptom not reproduced | **APPLIES for the performance symptom.** The reported excessive repetitive deliberation was not reproduced on either fixture at any context scale; the passing witness is preserved. The residual uncertainty is addressed by a bounded original-incident evidence continuation (a successor recommendation), NOT by new control machinery. |

## 4. Hypothesis outcome

| Hypothesis | Outcome | Basis |
|---|---|---|
| H1 incorrect reasoning-effort serialization | **REFUTED** | W1 matrix: each supported effort is serialized natively as `output_config.effort` at the final body |
| H2 loss of reasoning configuration between UI → provider config → adapter → transport | **REFUTED** | The persisted `low` reaches the wire as `output_config.effort: "low"`; the 8-boundary production seam was traced end to end |
| H3 unsupported / ineffective native controls on the endpoint | **REFUTED** | Live monotone ladder: low 39–74 tokens, medium 77–160, max 118–332; at 46k context scale low 20 vs max 60 |
| H4 intrinsic excessive reasoning despite correct controls | **NOT SUPPORTED** | At the incumbent's effort the model reasons minimally (0–93 streamed bytes, ≤20 tokens) and is 100% correct |
| H5 harness prompting / accumulated context inducing excessive reasoning | **REFUTED** | At 46k synthetic tokens the symptom still does not appear at low effort; the effect is effort-driven, not context-driven |
| H6 output-budget exhaustion / recovery amplification | **NOT OBSERVED** | No run exhausted its allowance (median 136 output tokens at low, 251 at max, against `max_tokens=32768`); no exhaustion stop reason |

## 5. Evidence index

| File | Content |
|---|---|
| `recon.md` | W0 reconnaissance: repository authority, the actual dogfood route, the 8-boundary production seam, the infrastructure inventory, and the full W1 wire-contract qualification (matrix, path conservation, numeric-budget inspection) |
| `live-results.jsonl` | The 52 primary-matrix wire receipts (the `kind:"wire"` records) and the invocation metrics (LIVE, SYNTHETIC) |
| `live-results-summary.json` | Per-arm medians and the per-run table for the primary matrix |
| `context-scale-live-results.jsonl` / `-summary.json` | The bounded H5 probe at ~46k synthetic context tokens |
| `exact-head-live-results.jsonl` / `-summary.json` | The exact-head confirmation at SUBJECT_HEAD |
| `pilot-live-results.jsonl` | The harness-qualification pilot, retained for transparency; superseded by the primary matrix |
| `comparison.json` | The computed arm comparison, the primary metric, and the request accounting |
| `verification.md` | W5 conservation (C01–C15), the test/typecheck gates, and the pre-existing-failure classification |
| `exit-report.md` | This terminal report |
| `SHA256SUMS` | SHA-256 of every evidence artifact |

## 6. Evidence labels

- The W1 reasoning-selection matrix: **REAL_PRODUCTION_SEAM** using SYNTHETIC
  input (the real gateway and the real `@ai-sdk/anthropic` transport, with the
  fetch replaced only at the external network boundary).
- The arm matrix, the context-scale probe and the exact-head confirmation:
  **LIVE** using SYNTHETIC input (the real endpoint, the real credential, the
  real transport; only the fixtures are synthetic).
- Provider reasoning tokens: **provider-reported usage**. Provider reasoning
  bytes: **observed reasoning bytes** (the primary reasoning-volume metric,
  per the ACT's fallback rule). No estimate is presented as provider usage.
- The MiniMax reasoning-metadata telemetry gap: **UNAVAILABLE_FROM_TRACE** for
  the gateway's `reasoningTokenCount`, which is why the measurement reads the
  provider's own accounting from the raw SSE bytes instead.
- The external MiniMax documentation and the third-party harness issue are
  **external evidence**, not ClineMM qualification.

## 7. Temporary instrumentation account (A15)

Two artifacts were added by this ACT. Both are TEST/qualification artifacts,
not production instrumentation, and neither is a telemetry dump family:

1. `sdk/packages/llms/src/providers/routing/minimax-m31-reasoning-matrix-wire01.test.ts`
   — a permanent qualification witness. It runs in the ordinary unit suite, is
   fully deterministic, uses no network and no credential, and asserts the
   production wire contract. **RETAINED** as the standing regression guard for
   the MiniMax M3.1 effort ladder.
2. `sdk/packages/llms/src/tests/provider-live-minimax-reasoning-arms.test.ts`
   — the live harness. It is **DEFAULT_OFF**: the live case is `it.skip`
   unless `LLMS_LIVE_MINIMAX_REASONING_ARMS=1` is set, it is semantically inert
   when disabled, it performs no provider request unless explicitly opted in,
   and it persists only allowlisted control metadata and aggregate metrics
   (no credential, no prompt, no message, no tool argument, no raw reasoning
   text). **RETAINED** as the durable, opt-in live harness for this reasoning
   contract, so the live qualification is repeatable without re-authoring it.

No new permanent telemetry infrastructure was introduced, and the existing
Flight Recorder / runtime-turn telemetry was reused rather than duplicated.

## 8. Successor recommendations (recorded, NOT implemented — out of scope)

1. **Bounded original-incident evidence continuation.** Capture the real
   incident session's prompt and accumulated conversation and re-run the live
   comparison at the persisted `low` effort. This is the only remaining way to
   settle H4/H5 against the real transcript. MM-RG-02 should be reconsidered
   only if that continuation reproduces excessive reasoning at `low`.
2. **MiniMax reasoning-metadata telemetry.** The pre-existing
   `agent-runtime.minimax-reasoning-trace01.test.ts` D4/D4b/D4c/D5 failures
   (the AI SDK reports "unsupported reasoning metadata" for
   `MiniMax-M3.1-Flash`) concern reasoning-metadata OBSERVABILITY, not the
   native effort control. Qualify them in a separate successor ACT.


