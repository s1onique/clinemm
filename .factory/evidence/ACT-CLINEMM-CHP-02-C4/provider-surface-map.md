# ACT-CLINEMM-CHP-02-C4 — W1 provider / inference production surface map

Pins: OpenCode v2.6.6 `bd15a6c20e7fc1af357e209f5627f184e644c40c` (tree `2ecf21f6f88ff20ee383e342f582af77cd90c9a2`),
ClineMM `clinemm-current` `20a7e05108e92839a271618815cb31de9ea8c14a` (tree `05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9`).
All object ids below are pinned blobs; every path was read with `git show <pin>:<path>` or `git grep <pin>`.

## Shared shape (both harnesses)

operator config -> provider/model registry -> model resolution -> request builder (serializer) -> transport -> usage/response normalization -> operator surface.

## OpenCode (pinned)

| Subject | File (blob) | Role |
|---|---|---|
| Catalogue fetch/cache | `packages/core/src/models-dev.ts` (8642915e6775806cbb49d4fa8c32976fd1a5846a) | models.dev api.json -> KV cache over bundled snapshot; refresh(force), ETag, exponential backoff, useKV/file toggle |
| Provider packages | `packages/core/src/provider.ts` (b81ee2915b0e0e314bd71d3e5aca3ef0ac30b65d) | loadPackage: builtin list -> node resolution -> npm; mergeHeaders/mergeOverlay |
| Package list | `packages/core/src/provider-packages.ts` (31a17eab7c9bde8c2492bd6f54b3a18f2eec9303) | builtin `@opencode/ai/providers/*` set |
| Provider/model schema | `packages/schema/src/provider.ts` (26655194eaa3b7eb013c56e52168492e09337ffb), `packages/schema/src/config/provider.ts` (92a2093bae308c8b7786d0a80f38993fc458b52a) | activation auto/enabled/disabled, settings (baseURL, timeout, tls, encoding, compaction, cache{ttl,warming}), overlays (settings/headers/body), Discovery{format,path}, per-model Reasoning/limits/cost |
| Model resolution / variants | `packages/core/src/model-resolver.ts` (5a95ca485dc6542c0af57f447892ff63ba6393e1), `packages/core/src/variant.ts` (f3cc2fe9e8e45d6c9513b14a250994371a068bf7) | resolveModel(model, variant); withVariant overlays; variants from capabilities.reasoning |
| Session selection | `packages/core/src/session/session.ts` (c35e29997b34cbd211c30a778575ea47b64f5ca5), `packages/core/src/session.ts` (acb0f3706e9185c0257e6235735f255380ad7fee) | switchModel/switchAgent; prompt/resume |
| Credentials | `packages/core/src/credential.ts` (c790e9a1d3c6683834b647bd5a81848fe2429fcc), `packages/core/src/credential/sql.ts` (f479a113aca4157c82840272f420f636b724d712) | SQLite store; OAuth/Key/External; expiring(); single-flight refresh (EffectFlock) |
| Reasoning in request | `packages/ai/src/effort-updates.ts` (2c722ce18c013b5a226f680a03cfcd6f359e7b45) | per-message effort markers when protocol supports effort updates; strip otherwise |
| Prompt cache policy | `packages/ai/src/cache-policy.ts` (8ca0ad0177f08079f827defbac5f32df869c169d), `packages/ai/src/protocols/utils/cache.ts` (18a4b8cd8b04cdeedbc2690d25bab7a7257aecb4) | auto/none/object policy; gatewayCache by upstream; requestTTL |
| Usage/cost | `packages/ai/src/schema/events.ts` (2ba932fe3f339b5bfcbc3fea47e3a807fed6c30d), `packages/ai/src/cost.ts` (8e7d5b7f4916b5b73167043015bd58eeb5e855b1) | Usage invariants + native payload; estimateCost from models.dev v2 pricing |
| Endpoint model discovery | `packages/core/src/plugin/provider/discovery.ts` (bd74338bf2a2098ca01c3256f7dd837e5bda956b), `packages/core/src/plugin/provider/litellm.ts` (e23dfe58e2752002c2018a6e508a6def29efe5c8) | paged model list (maxPages 50); openai/openrouter/litellm shapes |
| Warming | `packages/core/src/plugin/warming.ts` (25098c26c8390c23ca8f9b1b9cbe6c867349a6f8), registered `packages/core/src/plugin/internal.ts:141,277` (e044377565d1567e2a556a14c0d693607c24be1a), config `packages/schema/src/config/warming.ts` (a1ec8ba95b58653bf9ab7b45c865c521e09fbda2) | WarmingPlugin; disabled by default |
| Protocol families | `packages/ai-rs/crates/opencode-ai/src/protocols/` (anthropic_messages, gemini, cohere_chat, alibaba_*, bedrock_converse, gateway, composted media protocols ...) | serializer per family |

Doc leads only (not v2.6.6 authority): `services/site/src/docs/content/{models,providers,config,warming}.mdx`.

## ClineMM (pinned)

| Subject | File (blob) | Role |
|---|---|---|
| Builtin catalogue | `sdk/packages/llms/src/catalog/catalog.generated.ts` (bd4ad627e1f8b4a8cfaa6542f2692676ed13a804), `.../scripts/models/generate-models-dev.ts` | build-time models.dev generation; version 1793274225969 |
| Live catalogue | `sdk/packages/llms/src/catalog/catalog-live.ts` (ebfe37236bf8c3e3cc25e628dce82a7f84efeda50) | runtime models.dev fetch/normalize |
| Provider key mapping | `sdk/packages/llms/src/providers/provider-keys.ts` (9a7405d97c64e057d53f3bf52b19a75bff0dc3a8) | modelsDevKey -> generatedProviderId -> runtimeProviderId |
| Aliases / filters | `.../catalog/model-id-aliases.ts` (0f82ade242ccf4c224342f80c98c20c2f1d94f87), `.../catalog/model-filters.ts` (4cb7a001801c661e4b34d6faa0b6ceca3c5d72b2) | z-ai/ -> zai/; image-output filter |
| Registry / selection | `sdk/packages/llms/src/providers/model-registry.ts` (638a450c3d055b47ba5b8123ff670b67fbe214ed), `.../builtins.ts` (bc2dc4b332e190c795a31b082124f48d238d4a02) | builtin collections + custom providers/models; chat filter; ollama/lmstudio entries |
| Provider config | `sdk/packages/llms/src/providers/config.ts` (9eae50332ba39be982ef53922a40dc996b08406c) | AuthConfig / EndpointConfig(baseUrl,headers) / TokenConfig / ReasoningConfig / protocol families |
| Factory / handlers | `sdk/packages/llms/src/providers/factory-registry.ts` (bfd7b045327d3f8cbbe202cfa44a5347a7aabfa2), `.../compat.ts` (3a4565377772df053184976c2f3c69b3f1b25ef7) | registerHandler/registerAsyncHandler; createGatewayApiHandler; reasoning mapping |
| Local/custom store | `sdk/packages/core/src/services/providers/local-provider-registry.ts` (d020fdf943d29c48ac25ecefac7fd2c8bcd769c7), `.../local-provider-service.ts` (d4fbc63ae83b277230fa3bbb35d9205f973104cd) | file-backed custom providers/models; modelsSourceUrl requirement |
| Local model sources | `sdk/packages/core/src/services/llms/provider-defaults.ts` (402c3d39c8a40f7db84628849f19618a8b06dc27), `apps/vscode/src/sdk/model-catalog/shape-adapter.ts` (dd48f29cd4abd90c161bd4820692d9433a2e842b) | live Ollama/LM Studio/LiteLLM model lists; /model/info normalization |
| Auth | `sdk/packages/core/src/auth/provider-auth-registry.ts` (eb90ffec9e9b0e2d213a6c445b646d2efdc7a23e), `sdk/packages/core/src/services/storage/provider-settings-manager.ts` (e201c5145a2e67720db8ba4123d8f0c7e1e0c83a) | OAuth handlers (cline/codex/oca) + api key; file-backed settings; legacy migration |
| Provider switch | `apps/vscode/src/sdk/sdk-provider-change-coordinator.ts` (6ca195a2eea3a1e93abb16acedb54b2fcc52eb48) | idle-gated instance apply; session reconstruction; spelling-only no-op |
| Reasoning | `.../providers/model-facts.ts` (26b1678cbb0437900ebdb9200b06d2484d75a335), `.../providers/gateway.ts` (9e6acd3694ce929a5f64cc99660f5dda93227270) | normalizeReasoningEffort snapping; legacy/none effort semantics |
| Cache markers | `.../routing/anthropic-compatible.ts` (9a097133239d968f70c78533df19a21e250234a4), `.../routing/bedrock-cache-point.ts` (e2a1087e12037bffdf51559fe747b46228446430), `.../providers/model-capabilities.ts` (2108be06e766e15549e33ea1acf3d1612c383c1b) | cache_control ephemeral; Bedrock cachePoint; prompt-cache capability |
| Usage | `.../providers/ai-sdk.ts` (2b9699f0d2177c2cf58dbb2dde9b115ba6bfc177), `.../providers/usage-observability-capture.ts` (61aeaf5537d37cef9f2875909475ec08f02cf304), `.../providers/billing.ts` (7e058e8b0db12b2d5ca257213180bf006d6292d4) | SDK usage normalization; DEFAULT-OFF numeric capture; usageCostDisplay |
| Cache evidence | `apps/vscode/src/sdk/cache-usage-evidence-source.ts` (763fb5b15442eebb25eca4a78814af7981a1b53f), `apps/vscode/src/sdk/cache-economics-export.ts` (5594dd9641bec63489ebff5eb17ba01071188145) | retained per-attempt records; availability classes |
| Warming | absent within declared scope (see negative-searches.txt) | no warming service located |

## Protocol / profile boundaries recorded

- OpenCode carries protocol families in `packages/ai-rs` (Rust) and `packages/ai/src/providers/*` (TS); ClineMM carries `ProviderProtocol` = anthropic | gemini | openai-chat | openai-responses | openai-r1 | ai-sdk in `catalog/types.ts` (aa587ce8c95c3b6fe0c5a9c83adef6c05411a6c0) and `ProviderClient` = anthropic | ai-sdk | ai-sdk-community | openai | openai-compatible | openai-r1 | gemini | bedrock | custom | fetch | vertex.
- Hosted-service accounts, quotas and reachable endpoints are NOT established by code in either harness.
- ClineMM `ProviderSource` = system | file | discovery is declared in `catalog/types.ts`; no consumer of `file`/`discovery` was located in the inspected production paths (no claim made).
