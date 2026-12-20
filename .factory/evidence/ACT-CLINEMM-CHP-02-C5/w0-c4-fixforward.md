# W0 — C4 bounded fix-forward receipt (successor correction, not a C4 reconstruction)

C4 predecessor evidence is preserved untouched. This receipt records what C5 corrected in the shared
catalogue at the same pins; the C4 report itself is not edited.

## P0-C4 — discovered metadata vs effective capability assumptions (`provider.discovery`)

C4 wording (before): "both normalize an endpoint payload into model entries and keep unreported fields
unknown"; "the configured provider gains models that were not in the shipped catalogue, with reported
metadata; entries the endpoint does not describe stay unknown"; action "(unset means unknown, not false)".

Verified against committed objects at the pins — the end-to-end claim is FALSE:

OpenCode v2.6.6, `packages/core/src/plugin/provider/discovery.ts`
blob bd74338bf2a2098ca01c3256f7dd837e5bda956b, L340–388 (offset 300–400 inspected):
- `model.capabilities = { tools: item.tools ?? known?.capabilities.tools ?? true, ... }`
- applied input modalities: `item.modalities ? ["text", ...reported] : inputs`, where `inputs` falls back to
  `["text"]` when no models.dev `known` row exists (and to the known row's inputs for an openai-compatible
  package);
- `model.limit` / `model.time` / `model.status` seeded from the models.dev `known` row, overridden only by
  reported `item.context` / `item.input` / `item.output`;
- reasoning/variants: `const effort = item.efforts ?? (known?.variants.length ? known.variants.map(...) : undefined)`,
  `const reasoning = item.reasoning ?? effort !== undefined`;
- `model.cost = item.cost ? [item.cost] : []`.
So an omitted capability is NOT preserved as unknown at the point of use — tools default to true and
modalities default to text. Provider/config overrides can change the result.

ClineMM clinemm-current, `sdk/packages/core/src/services/llms/provider-defaults.ts`
blob 402c3d39c8a40f7db84628849f19618a8b06dc27, L302–340 (`buildModelFromPrivateSource`):
- `capabilities` starts as `["streaming","tools"]` unconditionally;
- `includeCapability(...)` adds images / prompt-cache / reasoning only when the source boolean is true.

ClineMM clinemm-current, `apps/vscode/src/sdk/model-catalog/shape-adapter.ts`
blob dd48f29cd4abd90c161bd4820692d9433a2e842b, L261–300:
- falls back to `openAiModelInfoSafeDefaults` for contextWindow / maxTokens / supportsPromptCache /
  supportsImages / inputPrice / outputPrice.
That defaults object is `apps/vscode/src/shared/api.ts` L197–205:
`{ maxTokens: -1, contextWindow: 128_000, supportsImages: true, supportsPromptCache: false, inputPrice: 0,
outputPrice: 0, temperature: 0 }`.

Three layers now kept distinct in the catalogue text:
1. raw endpoint-provided information (genuinely unreported where the endpoint omits a field);
2. catalogue/normalization and inferred/default capability fields;
3. effective model-selection/request behaviour that reads the defaulted value.

After: contract action / observableResult / failureAuthority / commonDimensions / differingDimensions
rewritten; `disposition` -> `CHP02C5_CORRECTED_DISCOVERY_DEFAULTS_NOT_PRESERVED_UNKNOWN`.
Exit gate: no statement anywhere in the catalogue now asserts that both harnesses preserve unreported
capabilities as UNKNOWN.

## P1-C4 — native OpenCode local-provider integration was overlooked (`provider.local`)

C4 said: "this pass did not locate a dedicated native local-engine vendor module in packages/ai/src/providers
(UNKNOWN, not claimed absent)".

Verified positive at opencode v2.6.6:
- `packages/core/src/plugin/provider/ollama.ts` blob 815edcecd7da47253bca7627bd341954cb75b496
  (origin http://127.0.0.1:11434, `/api/tags` + per-model `/api/show` with a digest-keyed show cache)
- `packages/core/src/plugin/provider/lmstudio.ts` blob e65943ee4bbd285d8720b947f809989ecefb56bd
  (origin http://127.0.0.1:1234, `/api/v1/models`, capabilities.trained_for_tool_use / vision /
  has_vision_adapter, context from loaded_instances or max_context_length)
- `packages/core/src/plugin/provider/vllm.ts` blob 75a5ccfd941c4383ef86e72bc99966fa492876c1
  (origin http://127.0.0.1:8000, `/health` then `/v1/models` filtered to owned_by === vllm; tools left
  unreported because tool calling depends on server flags discovery cannot see)
- `packages/core/src/plugin/provider/local.ts` blob 066fcdb9aa598515d8940d6b32bc5ade7745dcdc
  (createLocalProviderPlugin: 30s polling, per-endpoint Semaphore lock, 15s request timeout, discovery cache
  keyed on root+apiKey, last good inventory kept through outages, reload on config.updated and model switch)
- `packages/core/src/plugin/provider.ts` blob 8c064c67f09b686dde951419bc7f220b258357c0 imports LMStudioPlugin
  (L24), OllamaPlugin (L27), VLLMPlugin (L37) and registers them in `ProviderPlugins` (L59/L63/L74)
- `packages/core/src/plugin/internal.ts` blob e044377565d1567e2a556a14c0d693607c24be1a consumes
  `...ProviderPlugins` (L242)

ClineMM counterpart verified: `sdk/packages/llms/src/providers/builtins.ts` blob
bc2dc4b332e190c795a31b082124f48d238d4a02 L1098–1125 (ollama with modelsSourceUrl
http://localhost:11434/api/tags and OLLAMA_DEFAULT_CONTEXT_WINDOW 32768 at L102; lmstudio with
modelsSourceUrl http://localhost:1234/v1/models); `sdk/packages/core/src/services/providers/local-provider-service.ts`
blob d4fbc63ae83b277230fa3bbb35d9205f973104cd L401 rejects a provider with neither a manual model nor a
modelsSourceUrl ("at least one model is required (manual or via modelsSourceUrl)").

After: `provider.local` differingDimensions rewritten; 6 OpenCode anchors added (local.ts, ollama.ts,
lmstudio.ts, vllm.ts, provider.ts REGISTRATION, internal.ts REGISTRATION); stale reopen removed;
`disposition` -> `CHP02C5_CORRECTED_NATIVE_LOCAL_PROVIDER_MODULES_REGISTERED_IN_OPENCODE`.
Both sides connect to an already-running inference server; neither provisions, launches or supervises the
engine. No endpoint request was made.

## Warming wording narrowing (`provider.warming`)

C4 `observableResult` read as a beneficial outcome from warming. Narrowed to a config-gated retention
attempt, noting warming requests are themselves model requests that may consume resources and that no
avoided cold-cache charge was measured.
