# ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — W0 Reconnaissance

- ENTRY_HEAD: `31c1b59a614464e8951fe3f48c8f05a29cb791a1`
- Branch: `main`
- Worktree: single (`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-third`)
- `git status --porcelain=v1`: EMPTY (clean tree; no HALT_UNEXPECTED_TRACKED_DIRT)
- `git stash list`: EMPTY. Protected stashes/worktrees: none present to preserve.
- Installed dogfood extension version: `4.1.26-2128a66ac` (commit `2128a66ac`, an ANCESTOR of ENTRY_HEAD).

## W0.2 — Actual dogfood route

Source of truth: the Codium dogfood profile `~/.vscodium-clinemm3/cline-data/`
(`settings/providers.json`, `globalState.json`).

| Property | Observed value |
|---|---|
| Provider id | `minimax` |
| Model id | `MiniMax-M3.1-Flash` (official capitalized spelling) |
| Endpoint | `https://api.minimax.io/anthropic/v1` (Anthropic Messages protocol) |
| Direct vs gateway | DIRECT provider endpoint (not a relay/gateway) |
| Persisted reasoning | `reasoning: { enabled: true, effort: "low" }` |
| Persisted mode effort | `planModeReasoningEffort = "low"`, `actModeReasoningEffort = "low"` |
| Model capabilities | effort-only ladder `low, medium, high, xhigh, max` (no off value) |
| Configured output limit | not persisted at provider level (`maxTokens` absent) |
| Provider SDK | `@ai-sdk/anthropic` via `createAnthropic` (Anthropic-compatible transport) |

Credentials were read only as presence/absence and were never copied, printed, or
persisted into this evidence set.

Prior wire captures exist at
`~/.vscodium-clinemm3/cline-data/provider-request-captures/` — but they are
`captureStage: "ai_sdk_prompt"`, `mode: "summary"` (PRE-serialization). They
do NOT establish the final wire representation and are therefore NOT evidence
for W1.

## W0.3 — The real production seam (UI → wire)

| # | Boundary | File / symbol | Input → Output |
|---|---|---|---|
| 1 | UI selection persisted | `settings/providers.json` `providers.minimax.settings.reasoning`; `globalState.json` `actModeReasoningEffort` | user choice → `effort: "low"` |
| 2 | persisted → effective ProviderConfig | `sdk/packages/core/src/services/llms/provider-settings.ts:238-242` (`persistedEffort` → `reasoningEffort`), `:317` | `effort:"low"` → `ProviderConfig.reasoningEffort="low"`, `reasoningNoneSelected=false` |
| 3 | ProviderConfig → AgentConfig | `sdk/packages/core/src/services/llms/handler-factory.ts:213` | `config.reasoningEffort` → agent config |
| 4 | AgentConfig → gateway request | `sdk/packages/llms/src/providers/gateway.ts` `GatewayModelAdapter.stream` (`mergeReasoningOptions`) | → `GatewayStreamRequest.reasoning = { enabled: true, effort: "low" }` |
| 5 | capability resolution | `sdk/packages/llms/src/providers/routing/portable-reasoning.ts` `requiresNativeReasoningOption` → TRUE for `minimax`; `resolvePortableLevel` returns `undefined` | native path retained (portable top-level `reasoning` suppressed) |
| 6 | provider-option construction | `sdk/packages/llms/src/providers/routing/minimax-thinking.ts` `buildMiniMaxThinkingProviderOptionsPatch` | → `providerOptions.anthropic = { effort: "low" }` |
| 7 | SDK serialization | `sdk/packages/llms/src/providers/vendors/anthropic.ts` `createAnthropicProviderModule` → `@ai-sdk/anthropic` | `providerOptions.anthropic.effort` → `output_config.effort` |
| 8 | FINAL WIRE boundary | `sdk/packages/llms/src/providers/provider-request-capture.ts` `wrapFetchForProviderRequestCapture` → `summarizeWireReasoning` / `notifyWireReasoningObservers` | serialized HTTP body → `wireOutputConfigEffort` |

Capability/ladder authority:
`sdk/packages/llms/src/providers/routing/minimax-thinking.ts`
(`MINIMAX_THINKING_ROUTING_METADATA.modelReasoningOptions`) declares the exact
ids `minimax-m3.1-flash`, `minimax/minimax-m3.1-flash`, and
`MiniMax-M3.1-Flash` — the LAST being the spelling the dogfood profile
actually uses.


## Existing infrastructure inventory (to be reused, not rebuilt)

- Wire interception seam: `wrapFetchForProviderRequestCapture`
  (`sdk/packages/llms/src/providers/provider-request-capture.ts`) + the
  in-memory, disk-free observer registry
  `sdk/packages/shared/src/runtime/model-wire-reasoning.ts`
  (`registerModelBehaviorWireReasoningObserver`).
- Existing REAL-production-seam witness already in the tree:
  `sdk/packages/llms/src/providers/routing/minimax-m31-wire-reasoning-trace01.test.ts`
  (drives the REAL gateway + REAL `@ai-sdk/anthropic` transport, replacing
  fetch ONLY at the network boundary, and asserts
  `output_config.effort === "low"`).
- Existing MiniMax wire/effort test corpus (to be conserved, not modified):
  `minimax-m31-exact-id-wire01.test.ts`, `minimax-reasoning-wire01.test.ts`,
  `minimax-m31-unregistered01.test.ts`, `minimax-low-default-output01.test.ts`
  (core + routing), `reasoning-default-none-semantics01.test.ts`,
  `minimax-persisted-reasoning-none-provenance01.test.ts`,
  `recovery-output-override-wire.amendment01.test.ts`.
- Qwen reasoning-budget machinery (OUT of scope, must be conserved):
  `sdk/packages/core/src/extensions/context/precompaction-knowledge-checkpoint/`
  (`pck-qwen-inference-policy.*`, `inference-policy.ts`).
- Live harness: `sdk/packages/llms/src/tests/provider-live-*.test.ts`
  (`LLMS_LIVE_*` env gates), `provider-live-config.ts`, `provider-live-runner.ts`.

## W1.4 — Numeric reasoning-only budget (preliminary, source-level)

ClineMM does NOT emit an Anthropic-style
`thinking: { type: "enabled", budget_tokens: N }` for the MiniMax M3.1 route.
The MiniMax native path emits only `thinking: { type: ... }` (M3) and
`output_config.effort` (M3.1). `budgetTokens` is consumed by other codecs
(`reasoning-codecs.ts`, `provider-option-rules.ts`, `reasoning-options.ts`) and
is NOT part of the M3.1 effort path. To be confirmed empirically at the wire.

## HALT check

Production seam RESOLVED — the eight boundaries above identify the exact
production path from the persisted UI selection to the final serialized HTTP
body. No implementation change is authorized or made at this stage.

---

# W1 — Actual wire contract qualification

Primary classification: **NATIVE_EFFORT_SERIALIZED**

Evidence: `sdk/packages/llms/src/providers/routing/minimax-m31-reasoning-matrix-wire01.test.ts`
(real gateway + real `@ai-sdk/anthropic` transport; fetch replaced ONLY at the
external network boundary; the captured body is the FINAL serialized HTTP body).

## W1.1 — Capture boundary and receipt schema

Capture boundary: the serialized HTTP request body, immediately before network
transmission, observed through the EXISTING production interception seam
(`wrapFetchForProviderRequestCapture` → `summarizeWireReasoning`). No global
fetch monkey-patching was introduced into production code; no production
source was changed.

Allowlisted control-field projection actually retained (allowlist from W1.1):

```json
{
  "requestId": "<minted per-request correlation id>",
  "providerId": "minimax",
  "modelId": "MiniMax-M3.1-Flash",
  "httpMethod": "POST",
  "wireOutputConfigEffort": "<the native effort, when present>",
  "wireReasoningEffort": "<OpenAI-style effort, when present>",
  "wireThinkingMode": "<thinking.type, when present>",
  "wireOutputTokenLimit": "<max_tokens, when present>"
}
```

Endpoint authority: `https://api.minimax.io/anthropic/v1` — sanitized to
host + path only. Protocol: Anthropic Messages. Request category: primary
inference. Source identity: `@cline/llms` production gateway, HEAD
`31c1b59a614464e8951fe3f48c8f05a29cb791a1`.

NEVER retained: authorization headers, API keys, cookies, conversation
messages, system prompts, private repository contents, raw reasoning text.

## W1.2 — Mandatory reasoning selection matrix

| Configuration | Requested | Resolved | Serialized native effort | Body field |
|---|---|---|---|---|
| Unspecified (no reasoning at all) | — | — | **OMITTED** | none |
| Enabled, no explicit effort | enabled | `medium` (ladder default) | `medium` | `output_config.effort` |
| None (explicit) | none | — | **REJECTED before transport** (no HTTP call) | — |
| Low | low | low | `low` | `output_config.effort` |
| Medium | medium | medium | `medium` | `output_config.effort` |
| High | high | high | `high` | `output_config.effort` |
| XHigh | xhigh | xhigh | `xhigh` | `output_config.effort` |
| Max | max | max | `max` | `output_config.effort` |

Notes on the distinctions the ACT requires to be preserved:

- OMISSION IS NOT "DISABLED". An omitted effort means the provider applies
  its own documented default (MiniMax: `max`). No reasoning-disabled shape
  (`thinking: {type:"disabled"}`) was ever emitted on this route.
- An explicit `None` is REJECTED (unsupported-reasoning-configuration error)
  BEFORE any HTTP request is made. It is never silently downgraded to a
  substituted effort, and the endpoint is never contacted with a policy the
  user did not select. `fetchMock` is asserted NOT to have been called.
- `enabled: true` with NO explicit effort resolves to `medium` — a value the
  model actually advertises — rather than being omitted (which would let the
  provider default to `max`). This is the conservative direction.
- No unsupported value is translated into maximum reasoning.
- The exact official model spelling `MiniMax-M3.1-Flash` survives transport.

## W1.3 — Request-path conservation

| Path | Classification | Evidence |
|---|---|---|
| Initial inference | APPLICABLE | M1/M2/M2b/M3/M4 |
| Subsequent inference after a tool result | APPLICABLE | M5 — both the initial and the successor invocation carry `output_config.effort: "low"`; the successor transcript carries an assistant tool call and its tool result |
| Existing retry path | APPLICABLE | M6 — the all-empty-turn retry produces MORE THAN ONE HTTP attempt, and EVERY attempt re-serializes the SAME `output_config.effort: "low"` |
| Post-compaction inference | NOT_APPLICABLE at this seam | Compaction is implemented in `@cline/core` (`sdk/packages/core/src/extensions/context/compaction.ts`), not in the `@cline/llms` request path qualified here; the reasoning projection is re-established by the same `provider-settings.ts` → gateway boundary on every request, so it is not a separate serialization path. Recorded as NOT_APPLICABLE with concrete source evidence rather than assumed. |

## W1.4 — Numeric budget inspection

ClineMM does NOT emit `thinking: { type: "enabled", budget_tokens: N }` for
this route. M4 asserts on the REAL serialized body that `thinking.budget_tokens`
is absent and `thinking.type` is never `"enabled"`. The ONLY reasoning control
present is the native `output_config.effort`.

Consequently:

- There is NO numeric reasoning-only budget to vary, so the W2.6 numeric-budget
  discriminator is NOT_APPLICABLE (the incumbent does not rely on one).
- The `budgetTokens` codec path (`reasoning-codecs.ts`, `provider-option-rules.ts`,
  `reasoning-options.ts`) is a DIFFERENT route and is untouched.
- No legacy field was removed. The only observable legacy shape on this route
  is `thinking: {type:"adaptive"}` (M3 generation), which is unaffected.

## W1.5 — Additional finding (NOT a defect)

`enabled: true` with no explicit effort serializes `medium` rather than
omitting the control. This is deliberate (see `reasoning-options.ts:100-106`:
the effort is derived from the model's ADVERTISED ladder when the model has no
`default` affordance) and is the conservative direction: omission would let
the provider apply `max`. It is recorded here for completeness because the
ACT requires "requested / resolved / serialized" to be distinguished.

## Toolchain note

The workspace had NO installed dependencies at ENTRY_HEAD. `bun install` was
run with `--ignore-scripts` because native builds (`better-sqlite3`) fail on
this host (no Xcode CLT, unwritable `$HOME` build caches). The affected
native module is NOT on the MiniMax reasoning path.
