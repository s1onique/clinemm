# CHP claim cards (generated)

**GENERATED — do not edit.** One card per qualified comparison in
`factory/inventories/harness-parity/capabilities.json`.

Evidence type is source-level (STATIC_PRODUCTION_PATH at the pinned trees).
It is NOT executed-test, real-production-seam or live evidence; executable
witnesses for consequential claims are CHP-03 work.

## `provider.catalog` — Model and provider catalogue

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a resolved model carries context/output limits, capabilities and protocol family; entries the harness filters or aliases are excluded from or rewritten in selection
- Common contract dimensions: both derive a built-in model catalogue from models.dev metadata and merge harness-specific facts (limits, capabilities, prices); both resolve providerID/modelID to model info that the request path consumes; both apply a selection filter and accept local/user model overrides; both relate upstream models.dev provider keys to harness-internal provider identifiers
- Differing contract dimensions: OpenCode: models-dev.ts fetches models.dev api.json at runtime into a KV cache over a bundled snapshot (refresh(force), ETag, exponential backoff, useKV/file toggle); provider activation is config (auto|enabled|disabled) and provider packages resolve from the builtin list, node resolution or npm (provider.ts loadPackage); ClineMM: catalog.generated.ts is a build-time generated models.dev catalogue (scripts/models/generate-models-dev.ts; version stamp 1793274225969); catalog-live.ts is the runtime models.dev fetch/normalize path; PROVIDER_IDS_MAP maps models.dev key -> generated provider id -> runtime provider id; filterImageOutputModels drops image-output models in both the bundled and merged paths; preferCanonicalModelIds rewrites the z-ai/ alias to zai/; model-registry keeps the builtin collections plus process-local custom providers/models
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/models-dev.ts` (EFFECT, 8642915e6775); `opencode-v2.6.6:packages/core/src/provider.ts` (ENTRYPOINT, b81ee2915b0e); `opencode-v2.6.6:packages/schema/src/provider.ts` (CONFIG_DEFAULT, 26655194eaa3)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/builtins.ts` (CONFIG_DEFAULT, bc2dc4b332e1); `clinemm-current:sdk/packages/llms/src/providers/model-registry.ts` (CONSUMER, 638a450c3d05); `clinemm-current:sdk/packages/llms/src/catalog/catalog-live.ts` (EFFECT, ebfe37236bf8); `clinemm-current:sdk/packages/llms/src/catalog/model-id-aliases.ts` (POLICY_DECISION, 0f82ade242cc); `clinemm-current:sdk/packages/llms/src/catalog/model-filters.ts` (POLICY_DECISION, 4cb7a001801c)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.custom` — Custom gateway/endpoint

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: requests for that provider reach the declared endpoint with the declared model identifier and overlays, and the override is consumed by the factory/serializer rather than ignored
- Common contract dimensions: both accept a user-declared provider with a base URL, headers and model identifier through configuration, not by editing source; both select a compatible-API protocol family for the endpoint; both let per-provider/per-model settings and request overlays reach the request builder
- Differing contract dimensions: OpenCode: a provider entry carries package plus settings (baseURL, timeout, headerTimeout, chunkTimeout, tls, encoding, compaction, cache) and request overlays (headers, body) with per-model overlays; provider packages resolve from the builtin package list, node resolution or an npm install (provider.ts loadPackage); a configured provider can declare model discovery (format openai|openrouter|litellm, path); ClineMM: ProviderConfig carries EndpointConfig.baseUrl/headers, timeoutMs, an injected fetch and a protocol family (anthropic|gemini|openai-chat|openai-responses|openai-r1|ai-sdk); factory-registry registerHandler/registerAsyncHandler is the custom-provider extension seam; local-provider-registry stores user-defined providers/models (StoredModelEntrySchema incl. apiFormat) and provider-defaults consumes them
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/schema/src/config/provider.ts` (CONFIG_DEFAULT, 92a2093bae30); `opencode-v2.6.6:packages/core/src/provider.ts` (ENTRYPOINT, b81ee2915b0e); `opencode-v2.6.6:packages/core/src/model-resolver.ts` (CONSUMER, 5a95ca485dc6); `opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts` (EFFECT, bd74338bf2a2)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/config.ts` (CONFIG_DEFAULT, 9eae50332ba3); `clinemm-current:sdk/packages/llms/src/providers/factory-registry.ts` (REGISTRATION, bfd7b045327d); `clinemm-current:sdk/packages/llms/src/providers/compat.ts` (EFFECT, 3a4565377772); `clinemm-current:sdk/packages/core/src/services/providers/local-provider-registry.ts` (STATE_PERSISTENCE, d020fdf943d2)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.local` — Local model deployment support

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: requests reach the local endpoint with a model identity and limits, without a mandatory hosted credential; server unavailability fails the request rather than starting an engine
- Common contract dimensions: both address a local/self-hosted endpoint over a compatible HTTP protocol with a user-supplied base URL and no mandatory hosted credential; both accept a model identity and context/limit metadata supplied or discovered for the local server; both connect to an already-running server and do not provision or supervise the model engine
- Differing contract dimensions: ClineMM: ships builtin local-server entries - ollama (id "ollama", family "ollama", routed to the native Ollama API vendor, OLLAMA_DEFAULT_CONTEXT_WINDOW 32768, modelsSourceUrl http://localhost:11434/api/tags) and lmstudio (modelsSourceUrl http://localhost:1234/v1/models) - plus a live model-source fetch path in provider-defaults (Ollama /api/tags, LM Studio /v1/models, LiteLLM /v1/model/info); local-provider-service rejects a provider with neither a manual model nor a modelsSourceUrl; OpenCode: ships first-class native local-provider modules created by createLocalProviderPlugin in packages/core/src/plugin/provider/local.ts and registered through ProviderPlugins in plugin/provider.ts into plugin/internal.ts - ollama (origin http://127.0.0.1:11434, /api/tags plus a per-model /api/show call with a digest-keyed show cache), lmstudio (origin http://127.0.0.1:1234, /api/v1/models with capabilities.trained_for_tool_use, capabilities.vision/has_vision_adapter and a context from loaded_instances or max_context_length) and vllm (origin http://127.0.0.1:8000, /health then /v1/models filtered to owned_by === vllm, tools deliberately left unreported because tool calling depends on server flags discovery cannot see); discovery polls every 30 seconds per configured endpoint behind a per-endpoint Semaphore lock with a 15-second per-request timeout, caches the inventory per endpoint root+apiKey, keeps the last successful inventory through a transient outage, reloads on config.updated and on a model switch, and writes the discovered models into the provider with package @opencode/ai/providers/openai-compatible and a baseURL from the provider's config settings; a discovered model maps tools = reported ?? false and input = [text, ...(vision ? image : [])]; Both sides' local integration stops at connecting to and enumerating an already-running inference server: neither pinned tree provisions, launches or supervises the engine, and no endpoint request was made in this comparison
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/schema/src/config/provider.ts` (CONFIG_DEFAULT, 92a2093bae30); `opencode-v2.6.6:packages/core/src/provider.ts` (ENTRYPOINT, b81ee2915b0e); `opencode-v2.6.6:packages/core/src/model-resolver.ts` (CONSUMER, 5a95ca485dc6); `opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts` (EFFECT, bd74338bf2a2); `opencode-v2.6.6:packages/core/src/plugin/provider/local.ts` (EFFECT, 066fcdb9aa59); `opencode-v2.6.6:packages/core/src/plugin/provider/ollama.ts` (EFFECT, 815edcecd7da); `opencode-v2.6.6:packages/core/src/plugin/provider/lmstudio.ts` (EFFECT, e65943ee4bbd); `opencode-v2.6.6:packages/core/src/plugin/provider/vllm.ts` (EFFECT, 75a5ccfd941c); `opencode-v2.6.6:packages/core/src/plugin/provider.ts` (REGISTRATION, 8c064c67f09b); `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/builtins.ts` (CONFIG_DEFAULT, bc2dc4b332e1); `clinemm-current:sdk/packages/core/src/services/llms/provider-defaults.ts` (EFFECT, 402c3d39c8a4); `clinemm-current:sdk/packages/core/src/services/providers/local-provider-registry.ts` (STATE_PERSISTENCE, d020fdf943d2)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.auth` — Provider authentication

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: requests carry a current credential; an expiring or expired credential is refreshed or reported; the stored credential stays scoped to its provider/account
- Common contract dimensions: both store provider credentials outside the model request and resolve them per provider at request time; both define API-key and OAuth credential shapes and a refresh path; both bind a credential to a provider/identity rather than to an unscoped global
- Differing contract dimensions: OpenCode: Credential service over a SQLite CredentialTable with a Value union (OAuth | Key | External); expiring() treats expires 0 as no declared lifetime and refreshes within a 5-minute margin; refresh() is single-flight across processes (EffectFlock) and rereads the row under the lock; a provider carries an optional integrationID; ClineMM: provider-auth-registry maps providerId to a handler (Cline, OpenAI Codex and OCA OAuth logins plus getApiKey); provider-settings-manager persists settings to a file (resolveProviderSettingsPath) with tokenSource and a legacy migration path; AuthConfig carries apiKey/accessToken/refreshToken/accountId/oauthPath and ProviderCapability includes oauth
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/credential.ts` (STATE_PERSISTENCE, c790e9a1d3c6); `opencode-v2.6.6:packages/core/src/credential/sql.ts` (STATE_PERSISTENCE, f479a113aca4); `opencode-v2.6.6:packages/schema/src/provider.ts` (CONFIG_DEFAULT, 26655194eaa3)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/auth/provider-auth-registry.ts` (ENTRYPOINT, eb90ffec9e9b); `clinemm-current:sdk/packages/core/src/services/storage/provider-settings-manager.ts` (STATE_PERSISTENCE, e201c5145a2e); `clinemm-current:sdk/packages/llms/src/providers/config.ts` (CONFIG_DEFAULT, 9eae50332ba3)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.switch` — Model selection and switching

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: subsequent requests use the new provider/model; the change is applied to the live session or refused/deferred while a turn runs, and remains attributed to the session
- Common contract dimensions: both carry a session-level provider/model selection and resolve identifiers (including aliases or variants) before use; both define what happens when the selection changes while a turn is in flight
- Differing contract dimensions: OpenCode: session model/agent selection is switched through the session service (sessions.switchModel/switchAgent, used by the subagent tool when continuing an existing child); model-resolver.withVariant resolves a named variant into request-local overlays without changing the committed model snapshot; a child session's model is resolved as override ?? agent.model ?? inherited; ClineMM: SdkProviderChangeCoordinator gates explicit provider-instance apply on idle state (returns applied:false reason session_running), reconstructs the session with the instance-bound config, and treats a spelling-only provider difference as no switch; model-only changes go through the SdkSessionLifecycle.updateActiveSessionModel path
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/model-resolver.ts` (POLICY_DECISION, 5a95ca485dc6); `opencode-v2.6.6:packages/core/src/session/session.ts` (EFFECT, c35e29997b34); `opencode-v2.6.6:packages/schema/src/config/provider.ts` (CONFIG_DEFAULT, 92a2093bae30)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-provider-change-coordinator.ts` (ENTRYPOINT, 6ca195a2eea3); `clinemm-current:apps/vscode/src/sdk/sdk-provider-change-coordinator.ts` (EFFECT, 6ca195a2eea3)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.reasoning` — Reasoning effort/configuration

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the request carries the reasoning control only where the model/protocol supports it; an unsupported selection is clamped or rejected per the harness rule; reasoning output is separable from visible text
- Common contract dimensions: both validate a requested reasoning control against model-declared capability before the request; both map the control into the provider request shape and keep reasoning separable from visible output; both expose a named per-model enumeration of available reasoning settings
- Differing contract dimensions: OpenCode: variant.ts derives named variants from capabilities.reasoning (toggle / effort list / budget_tokens min-max); effort-updates.ts preserves the prompt cache by lowering per-message efforts into Message.effort markers where the protocol supports effort updates and stripping them otherwise; resolveEffortUpdates drops a stale trailing marker after revert/fork; ClineMM: ProviderConfig ReasoningConfig (reasoningEffort, thinkingBudgetTokens, thinking, reasoningNoneSelected) is mapped in compat.ts into gateway reasoning { enabled, effort, budgetTokens, disableReason: none|unknown }; model-facts normalizeReasoningEffort snaps an unsupported effort to the nearest supported one (tie keeps more capability); an explicit None selection is distinguished from a derived disable
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/variant.ts` (POLICY_DECISION, f3cc2fe9e8e4); `opencode-v2.6.6:packages/ai/src/effort-updates.ts` (EFFECT, 2c722ce18c01); `opencode-v2.6.6:packages/schema/src/config/provider.ts` (CONFIG_DEFAULT, 92a2093bae30)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/config.ts` (CONFIG_DEFAULT, 9eae50332ba3); `clinemm-current:sdk/packages/llms/src/providers/compat.ts` (EFFECT, 3a4565377772); `clinemm-current:sdk/packages/llms/src/providers/model-facts.ts` (POLICY_DECISION, 26b1678cbb04)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.cache` — Prompt caching and cache options

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: cache markers appear at policy-designated positions (or the request-level TTL option is sent) only on compatible routes; cache usage is read back and retained for attribution
- Common contract dimensions: both apply prompt-cache markers at request-build time from a policy rather than from ad-hoc call sites; both distinguish routes that take inline breakpoints from routes that take a request-level TTL; both read back provider cache usage for later attribution
- Differing contract dimensions: OpenCode: cache-policy.ts defaults to placements at the last tool definition, the first and last system parts and the conversation tail ("auto"), "none" disables auto placement while manual CacheHint placements remain, the object form overrides individual placements; gatewayCache selects inline markers by upstream (anthropic breakpoints, qwen system+messages only, Gemini single-breakpoint caution); requestTTL() sends a request-level TTL; per provider/model settings.cache.ttl; ClineMM: routing/anthropic-compatible.ts emits ephemeral cache_control per content part for compatible/OpenRouter routes; routing/bedrock-cache-point.ts emits Bedrock cachePoint blocks because the Bedrock SDK drops the Anthropic cache_control dialect; prompt-cache is a model capability mapped to the gateway prompt-cache capability; cache usage is retained by cache-usage-evidence-source.ts and exported by cache-economics-export.ts with explicit availability classifications
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/ai/src/cache-policy.ts` (POLICY_DECISION, 8ca0ad0177f0); `opencode-v2.6.6:packages/ai/src/protocols/utils/cache.ts` (EFFECT, 18a4b8cd8b04); `opencode-v2.6.6:packages/schema/src/provider.ts` (CONFIG_DEFAULT, 26655194eaa3)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/config.ts` (CONFIG_DEFAULT, 9eae50332ba3); `clinemm-current:sdk/packages/llms/src/providers/routing/anthropic-compatible.ts` (EFFECT, 9a097133239d); `clinemm-current:sdk/packages/llms/src/providers/routing/bedrock-cache-point.ts` (EFFECT, e2a1087e1203); `clinemm-current:sdk/packages/llms/src/providers/model-capabilities.ts` (POLICY_DECISION, 2108be06e766); `clinemm-current:apps/vscode/src/sdk/cache-economics-export.ts` (CONSUMER, 5594dd9641be)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.usage` — Usage and cost accounting

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: normalized usage with explicitly absent fields rather than zeros; a reported or derived cost with provenance; an operator/export view that distinguishes missing usage from zero usage
- Common contract dimensions: both normalize provider-reported usage into input/output/cache/thinking quantities and treat reasoning tokens as a subset of output; both carry a per-model pricing source and keep a reported quantity distinct from an estimate
- Differing contract dimensions: OpenCode: packages/ai/src/schema/events.ts Usage fixes the invariants (nonCachedInputTokens + cacheReadInputTokens + cacheWriteInputTokens = inputTokens; reasoningTokens <= outputTokens; visibleOutputTokens clamped) and keeps the provider native payload; cost.ts estimateCost applies models.dev v2 prices with conditional overrides, multipliers, per-modality units and web-search pricing; ClineMM: providers/ai-sdk.ts normalizes SDK usage (inputTokens/outputTokens/cacheReadTokens/reasoningTokenCount, outputTokenDetails.reasoningTokens) across the retry middleware; usage-observability-capture.ts records numeric usage observations behind a DEFAULT-OFF capture; billing.ts decides whether a provider shows usage cost (metadata usageCostDisplay, default show); cache-economics-export.ts writes an availability classification per member (CAPTURE_DISABLED/NO_EVENTS/PROVIDER_UNAVAILABLE/PARTIAL/AVAILABLE)
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/ai/src/schema/events.ts` (POLICY_DECISION, 2ba932fe3f33); `opencode-v2.6.6:packages/ai/src/cost.ts` (EFFECT, 8e7d5b7f4916); `opencode-v2.6.6:packages/core/src/models-dev.ts` (CONFIG_DEFAULT, 8642915e6775)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/ai-sdk.ts` (EFFECT, 2b9699f0d217); `clinemm-current:sdk/packages/llms/src/providers/usage-observability-capture.ts` (STATE_PERSISTENCE, 61aeaf5537d3); `clinemm-current:sdk/packages/llms/src/providers/billing.ts` (CONFIG_DEFAULT, 7e058e8b0db1); `clinemm-current:apps/vscode/src/sdk/cache-usage-evidence-source.ts` (STATE_PERSISTENCE, 763fb5b15442)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.warming` — Model cache warming

- Comparison: **OPENCODE_ONLY** · Intent: **ADOPT**
- Operator value: a config-gated retention attempt: while warming is enabled, keep-alive requests fire at the configured or auto interval within the duration window; a cache miss stops warming; nothing is warmed while the setting is off. Warming requests are themselves model requests and may consume resources; no avoided cold-cache charge was measured in this comparison
- Differing contract dimensions: OpenCode: WarmingPlugin (id opencode.warming, registered in plugin/internal.ts) hooks the session context/compaction/generate events; decide() returns Warm | Off | CacheOutlivesWindow | InvalidInterval; interval auto = 90% of the model cache.ttl else 4 minutes; duration default 30 minutes; a provider/model settings.cache.warming overrides the top-level warming; a ping whose cache read < write stops warming; child sessions (parentID) are skipped; an in-flight model request defers the ping; the keep-alive prompt defaults to a no-work reply-OK instruction; ClineMM: no warming service was located within the declared pinned scope (git grep -nEi 'warming|warmup|warm_up|keep-?alive' over sdk/packages, apps/vscode/src and apps/cli/src at clinemm-current 20a7e051 exits 0 with only unrelated matches: a test-server Connection keep-alive header, HTTP keep-alive socket tests in auth/server.test.ts and shared/src/vcr.ts, test-only warmup helpers in two agent-runtime tests, and daemon-prewarm test names). This is a source-qualified absence in the declared scope, not an inference from a missing provider name
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/warming.ts` (EFFECT, 25098c26c839); `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/schema/src/provider.ts` (CONFIG_DEFAULT, 26655194eaa3)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/config.ts` (NEGATIVE_SEARCH, 9eae50332ba3)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `agent.subagent` — Subagent lifecycle

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the child has an independent session identity and context, its report reaches the parent, and cancelling the job stops the child (and its descendants)
- Common contract dimensions: a registered spawn path creates a child session with its own context window; the child's report is routed back to the parent session; the child is cancellable and cancellation reaches its descendants
- Differing contract dimensions: OpenCode: SubagentJob.start creates a background job keyed on childSessionID with the recovery record (agent, description, parentSessionID, afterSeq) and holds the job open across idle turns until its report is acknowledged or it is cancelled (jobs.awaitHeld); rehydrate restores an unclaimed running subagent row after restart as a held job with its existing notification id; the cancel hook settles a cancelled report only for a real caller cancel (quiet/teardown leave none); ClineMM: subagents are a team/host surface - team-child-session-manager.ts reacts to the spawn_agent tool_call hook and upserts a subagent session row (parentSessionId/parentAgentId, is_subagent) while team-session-coordinator.ts tracks run state and dispatches updates; the shipped product documentation states subagents are available in Cline CLI and Cline Desktop and that the VS Code and JetBrains extensions do not use them, that a subagent gets its own context, returns its final reply to the parent, and that approving spawn_agent approves everything the subagent does
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/subagent-job.ts` (EFFECT, 79b78de50629); `opencode-v2.6.6:packages/core/src/session/subagent-job.ts` (ACTIVATION, 79b78de50629); `opencode-v2.6.6:packages/core/src/session/subagent-completion.ts` (CONSUMER, 9e17daf3f8ef); `opencode-v2.6.6:packages/core/src/tool/plugin/subagent.ts` (ENTRYPOINT, b8053e002e6d)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/session/team/team-child-session-manager.ts` (EFFECT, 67332ab313b5); `clinemm-current:sdk/packages/core/src/session/team/team-session-coordinator.ts` (CONSUMER, 5bd295fd57ab); `clinemm-current:sdk/packages/core/src/extensions/tools/team/spawn-agent-tool.ts` (ENTRYPOINT, 5fac9d884f0d); `clinemm-current:docs/features/subagents.mdx` (DOC_READ_HEADING_INDEX, 2469b7ef119b)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `agent.subagent.depth` — Subagent depth limits

- Comparison: **OPENCODE_ONLY** · Intent: **ADOPT**
- Operator value: the spawn is refused with a limit-reached message naming the setting, instead of creating an unbounded chain
- Differing contract dimensions: OpenCode: SubagentDepth.reached walks the parentID chain and treats the configured experimental.subagent_depth (default 2) as a ceiling; the tool/plugin/subagent.ts spawn path refuses with 'Subagent depth limit reached (<limit>)' and codemode-agents.ts refuses agent() at the same boundary; config normalize.ts preserves experimental.subagent_depth through v1 migration; ClineMM: no depth or nesting limit was located in the declared search perimeter; the shipped subagent documentation states a subagent can start subagents of its own without stating a ceiling. This is a source-qualified absence within a declared scope, not an absence inferred from missing names
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/subagent-depth.ts` (POLICY_DECISION, 5112dfdbbf68); `opencode-v2.6.6:packages/core/src/tool/plugin/subagent.ts` (EFFECT, b8053e002e6d); `opencode-v2.6.6:packages/core/src/config/normalize.ts` (CONFIG_DEFAULT, 59391d856374)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/session/team/team-child-session-manager.ts` (NEGATIVE_SEARCH, 67332ab313b5)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `agent.parallel.sessions` — Multiple concurrent sessions

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: each session keeps its own identity, active state and results; concurrent work does not merge result streams
- Common contract dimensions: multiple independent sessions can be active at once with per-session ownership; each session has its own identity and result stream
- Differing contract dimensions: OpenCode: Session is the multi-session authority - list/create/fork per location, and SessionRunCoordinator keys ownership per session so one key's active/draining state is independent; a session carries its own location/project and parentID, and children are tracked as a subtree; ClineMM: the host tracks ActiveSession records in the runtime host (including pendingPrompts per session) and the team surface models child sessions per parent session; sessions share the workspace, so concurrent sessions editing the same tree is a shared-workspace risk rather than an isolation guarantee; Neither side's source claims a throughput property; no race or lock safety is claimed here
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session.ts` (POLICY_DECISION, acb0f3706e91); `opencode-v2.6.6:packages/core/src/session.ts` (ACTIVATION, acb0f3706e91); `opencode-v2.6.6:packages/core/src/session/run-coordinator.ts` (CONSUMER, f6cc4f028171)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/runtime/host/runtime-host.ts` (POLICY_DECISION, a58ccbf4edf9); `clinemm-current:sdk/packages/core/src/runtime/host/local-runtime-host.ts` (EFFECT, 6e384ec40c06); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `agent.instructions` — Instruction discovery and precedence

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the model's context carries the composed instructions; CLAUDE.md stands in for a missing AGENTS.md; provenance of the composition is recorded
- Common contract dimensions: both discover instruction files from the workspace and inject them into the model-facing context; both support a directory/ancestor discovery shape rather than a single hard-coded file
- Differing contract dimensions: OpenCode: InstructionDiscovery.Service (packages/core/src/instruction-discovery.ts) exposes layer()/configured()/render(files) and Options, with CLAUDE.md standing in for AGENTS.md where none exists and ~/.claude/CLAUDE.md when the global AGENTS.md is missing; session/instructions.ts consumes the discovery for the session; the read tool resolves instructions through the same service; ClineMM: .clinerules/user-instruction discovery lives in apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts with rule-helpers.ts; the agent runtime carries instruction-composition PROVENANCE (sdk/packages/agents/src/agent-runtime.ts INSTRUCTION_PROVENANCE_METADATA_KEY, isCorrectiveInstructionAvailable) so the instruction documents behind a request are recorded separately from other request metadata; Configuration versus real prompt injection: both sides' discovery is scored by its downstream injection into the model context, not by the presence of a config field
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/instruction-discovery.ts` (EFFECT, ea384f200027); `opencode-v2.6.6:packages/core/src/session/instructions.ts` (CONSUMER, 8d4293779a01)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/config/user-instruction-plugin.ts` (REGISTRATION, d581bfdc5b98); `clinemm-current:apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts` (EFFECT, 4be888687d6c); `clinemm-current:sdk/packages/agents/src/agent-runtime.ts` (CONSUMER, 634872152c58)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.attachments` — Prompt attachments

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the attachment reaches the model request as a typed content block; its representation survives compaction only where the harness keeps it
- Common contract dimensions: both represent attachments as typed content blocks in the model request rather than as inline text; both constrain which attachments survive a compaction
- Differing contract dimensions: OpenCode: session/asset.ts stores session assets; the read tool attaches media bytes BESIDE the reference (a `Media` type carrying bytes so the tool can attach them without storing them in its output) and media-limit.ts bounds how much media a resolved model window accepts; ClineMM: attachments are typed prompt content blocks that compaction treats explicitly — basic-compaction.ts keeps attachments only on the latest typed prompt (`keepAttachments`, with the note that they survive only on the latest prompt) and compaction-shared.ts renders an image block as `[image:<mediaType>]` / `[User image]: <mediaType>`; file-read.ts produces an image block from IMAGE_MEDIA_TYPES; UNRESOLVED: the operator-facing attachment ingress surface and per-provider dispatch differences were not fully traced on either side in this pass
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/session/asset.ts` (EFFECT, 00a531108a9d); `opencode-v2.6.6:packages/core/src/session/media-limit.ts` (POLICY_DECISION, fa455a980d02)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/context/basic-compaction.ts` (EFFECT, 31050c3c59db); `clinemm-current:sdk/packages/core/src/extensions/context/compaction-shared.ts` (EFFECT, b27fbbe6e3a0); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/file-read.ts` (EFFECT, 1808ae712f92)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.references` — Named local/Git references

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the referenced content reaches the model context; the reference has an identity and a lifecycle rather than being a visible UI link only
- Common contract dimensions: both resolve named references in the operator prompt into real content included in the model context; both are distinct from ordinary file reading: the reference is a named selection with its own resolution
- Differing contract dimensions: OpenCode: reference.ts plus config/plugin/reference.ts resolve named references for the session (the plugin registers reference config); see also packages/core/src/reference/instructions.ts; ClineMM: apps/vscode/src/core/mentions/index.ts `parseMentions` inlines file content (`@/path`) and URL content, invoked from apps/vscode/src/sdk/SdkController.ts (line ~5245) before the prompt is sent; the SDK also has sdk/packages/core/src/services/workspace/mention-enricher.ts with extractMentionTokens over the input string; UNRESOLVED: whether either side's resolved reference contributes an explicit provenance marker into the model context beyond the inlined content is not established here
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/config/plugin/reference.ts` (REGISTRATION, 4c8c35032fb3); `opencode-v2.6.6:packages/core/src/reference.ts` (EFFECT, e436ddb971a8)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (CONSUMER, 2ad389887040); `clinemm-current:apps/vscode/src/core/mentions/index.ts` (ENTRYPOINT, c5b29dc2e977); `clinemm-current:sdk/packages/core/src/services/workspace/mention-enricher.ts` (EFFECT, 9172c8ab7211)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.compaction` — Automatic and manual context compaction

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the next model request is built from the compacted working context; the canonical transcript is retained separately so the summary is a derived view, not a rewrite of history
- Common contract dimensions: both treat the compacted context as a derived working view distinct from the canonical transcript; both keep a recent tail verbatim beside the summary; both expose a manual and an automatic trigger path
- Differing contract dimensions: OpenCode: SessionCompaction (packages/core/src/session/compaction.ts) — Settings{auto, keep, background}; Trigger is one of manual, or {reason: 'auto' | 'overflow', context, estimate}; Outcome distinguishes 'only auto skips'; a summary fills `text` and references the messages it keeps verbatim via metadata.keepID; RESERVE_MIN is the least of the window kept free for the last reply and the summary, and a margin above it absorbs a large step past the trigger so the whole conversation still goes out unchanged and reuses the cache; ClineMM: compaction is strategy-driven at the prepare-turn seam (sdk/packages/core/src/extensions/context/compaction.ts ContextPipelinePrepareTurn with manualTargetRatio and a strategy that can decline, reporting task.compaction_skipped); apps/vscode/src/sdk/sdk-compaction.ts runs manual compaction for the VS Code adapter over the same seam and returns the post-compaction working-context estimate; basic-compaction.ts is the deterministic basic strategy; UNRESOLVED: summarizer-model selection on the ClineMM side was only partially traced (compactSessionMessages builds a compaction model info); no claim is made beyond what the prepare-turn seam shows
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/session/compaction.ts` (EFFECT, d9f068fc122b); `opencode-v2.6.6:packages/core/src/session/context.ts` (CONSUMER, 97e16f908155)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/index.ts` (ENTRYPOINT, 43da2a2ad548); `clinemm-current:sdk/packages/core/src/extensions/context/compaction.ts` (EFFECT, e89bd07681df); `clinemm-current:sdk/packages/core/src/extensions/context/basic-compaction.ts` (EFFECT, 31050c3c59db); `clinemm-current:apps/vscode/src/sdk/sdk-compaction.ts` (CONSUMER, 816d96449b33)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.compaction.background` — Background compaction

- Comparison: **OPENCODE_ONLY** · Intent: **ADAPT**
- Operator value: a prepared summary is held with the identity of the messages it replaces, promoted only when the compaction trigger fires; a stale or mismatched summary is not promoted
- Common contract dimensions: OpenCode prepares compaction summaries off the critical path; no equivalent schedulable background-summary mechanism was located on the ClineMM side
- Differing contract dimensions: OpenCode: SessionCompaction's `background` setting arms a summary 'as the context nears the threshold, so automatic compaction can swap it in'; the arm path never waits — it loads `context` only when background summaries are on, and only the final response of a turn can arm the idle timer; a held background summary is 'everything before keepID', carries 'the longest tail since keepID that compaction still accepts beside this summary', and counts 'background summaries that failed since the last compaction, this one included once it has'; session/compaction-background.ts bounds it (MAX 20 command chars context objects, MAX_COMMAND_CHARS 200); ClineMM: no schedulable/held background-compaction-summary mechanism located in the declared perimeter (sdk/packages/core/src/extensions/context, sdk/packages/agents/src, apps/vscode/src/sdk at clinemm-current 20a7e051, exit 1). ClineMM's compaction surface is the prepare-turn seam plus a manual VS Code-path compaction; apps/vscode/src/sdk/sdk-compaction-coordinator.ts serializes compaction per task with a mutex and cancels when the target changed, which is concurrency control around compaction, not a background summary arm/promote cycle; Distinction: coordination/cancellation around an in-flight compaction is not the same contract as arming a background summary and holding it until due
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/session/compaction.ts` (EFFECT, d9f068fc122b); `opencode-v2.6.6:packages/core/src/session/compaction-background.ts` (EFFECT, 511d58d91809)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-compaction-coordinator.ts` (NEGATIVE_SEARCH, ea2c7bcf1b60)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.compaction.objective` — Objective/next-move preservation in compaction

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: compaction produces a derived working context while the canonical transcript is preserved; the compaction-policy shadow observer is DEFAULT-OFF and observational only, and required-fact availability at the eventual consumer is NOT established at this pin (UNKNOWN, no consumer witness)
- Common contract dimensions: compaction produces a derived working context rather than rewriting the canonical transcript; a background/automatic path exists alongside the manual path; the consumer of the working context is a separate seam from the summariser
- Differing contract dimensions: ClineMM: the VS Code SdkCompactionCoordinator persists the compacted sidecar without replacing the canonical transcript; hep-compaction-shadow observes the production compaction decision seam and NEVER decides anything (armed only by CLINEMM_EXPERIMENTAL_HEP_SHADOW=1); a Dafny model of compaction fact conservation exists as FORMAL_MODEL only, with no runtime-correspondence, enforcement or live-efficacy claim here; ClineMM claim boundary (CHP-02-C2 P0-A11): the shadow observer is observational, not an enforcement authority; the formal model does not imply runtime enforcement; the required-fact AVAILABILITY AT THE CONSUMER dimension is UNKNOWN at this pin (the CFP-06 D4 consumer-authority result is a caution, not proof of absence); OpenCode: SessionCompaction/SessionContext layer nodes and a background compaction module implement automatic and manual compaction with its own context assembly; the same required-fact-availability dimension is likewise UNKNOWN
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/compaction.ts` (ACTIVATION, d9f068fc122b); `opencode-v2.6.6:packages/core/src/session/compaction-background.ts` (CONSUMER, 511d58d91809); `opencode-v2.6.6:packages/core/src/session/context.ts` (ACTIVATION, 97e16f908155)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-compaction-coordinator.ts` (ACTIVATION, ea2c7bcf1b60); `clinemm-current:apps/vscode/src/sdk/sdk-compaction.ts` (CONSUMER, 816d96449b33); `clinemm-current:apps/vscode/src/sdk/hep-compaction-shadow.ts` (STRUCTURAL, 76424291510c); `clinemm-current:tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy` (FORMAL_MODEL, b647e1d5a60b)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.media` — Images and media in model context

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the media reaches the request only within the model's accepted bounds; an over-limit ingest is refused rather than silently truncated
- Common contract dimensions: both normalize media and bound what a resolved model window will accept; both refuse over-limit media rather than silently truncating it
- Differing contract dimensions: OpenCode: session/media-limit.ts — KINDS image/pdf/video/audio, a per-session/per-resolved-model Bounds, and parseMediaCountLimit which extracts the media kind(s) and numeric cap from a provider media-limit error; tool/read-filesystem.ts MEDIA_MIMES {image/png, image/jpeg, image/gif, image/webp, application/pdf} with MAX_MEDIA_INGEST_BYTES 20MB (raising ReadTool.MediaIngestLimitError); ClineMM: media enters as typed content blocks — executors/file-read.ts maps an image extension through IMAGE_MEDIA_TYPES to a media block; compaction-shared.ts renders media blocks as `[image:<mediaType>]` / `[Bot generated <modality>]: <mediaType>`; UNRESOLVED: ClineMM's exact numeric media size/resolution/count bounds were not located in the pinned perimeter; the C4 provider/model compatibility row remains the canonical place for per-provider modality support and is not duplicated here
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/session/media-limit.ts` (POLICY_DECISION, fa455a980d02); `opencode-v2.6.6:packages/core/src/tool/read-filesystem.ts` (EFFECT, b8e02d2bfbd3)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/file-read.ts` (EFFECT, 1808ae712f92); `clinemm-current:sdk/packages/core/src/extensions/context/compaction-shared.ts` (EFFECT, b27fbbe6e3a0)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `context.search` — Session search and history index

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a bounded list of session/message hits with the indexed scope reported; the index is derived from the canonical store and refreshed as that store changes
- Common contract dimensions: both maintain a derived full-text index over persisted session text rather than scanning the canonical store per query; both bound the query result set and truncate the indexed text per record
- Differing contract dimensions: OpenCode: packages/core/src/session/search-index.ts — a SQLite-maintained full-text index over session titles and message text, with triggers on the source tables reindexing changed rows from the session_search_source view so extraction rules live in one place; Version 1 with a layout of 'compact' or 'text' (older SQLite needs the text layout); MaxText 64KiB per column; MaxChunkBytes 1MiB and ChunkLimit 50 per build chunk; an index from a newer version is left alone; ClineMM: sdk/packages/core/src/session/search/session-history-search.ts — MAX_INDEXED_TEXT_LENGTH 128KiB, MAX_SESSIONS 100 000, MAX_SEARCH_CANDIDATES 2 000, an FTS query builder (ftsQuery), an indexed_sessions table with an index_version column and a title column added by an in-place ALTER when absent; the query limit is clamped to 50 by default and 200 at most; No retrieval-quality claim is made: neither index was executed, and relevance was not measured
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/session/search-index.ts` (EFFECT, 6b2327f4ce80)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/hub/server/handlers/context.ts` (CONSUMER, c8783d2b9fc4); `clinemm-current:sdk/packages/core/src/hub/server/hub-server-transport.ts` (ENTRYPOINT, 500d9a68e845); `clinemm-current:sdk/packages/core/src/session/search/session-history-search.ts` (EFFECT, a2096a8491b1)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.read` — File/directory read

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: line-numbered or range-scoped text; media returned as an attachment reference rather than inlined text; a page boundary or truncation is reported
- Common contract dimensions: both expose a model-facing read tool that returns bounded text rather than an unbounded file dump; both separate ordinary text reading from media attachment handling; both report a failure the model can act on when the request exceeds the tool's own limit
- Differing contract dimensions: OpenCode: one path per call (file or directory); offset/limit page input with an explicit `next` continuation cursor; MAX_READ_LINES 2000 and MAX_READ_BYTES 50KB per page; text lines prefixed `<line>: <content>`; a directory returns entries one per line with a `next` entry cursor; binary files fail with ReadTool.BinaryFileError; media mimes png/jpeg/gif/webp/pdf under a 20MB MAX_MEDIA_INGEST_BYTES ingest cap; a skill:// virtual URI resolves through the skill store; ClineMM: one `read_files` call takes an ARRAY of per-file requests (path plus optional inclusive one-based start_line/end_line on the same object) with a tolerant alias union accepting file_path/filePath/file_paths/paths and bare strings; caps come from executors/output-limits (MAX_READ_LINES, MAX_LINE_CHARS, MAX_READ_OUTPUT_CHARS) with MAX_UNRANGED_LINE_SCAN 50 000, a 10MB default maxFileSizeBytes and a 100MB MAX_TEXT_STREAM_BYTES streaming guard; an image extension maps through IMAGE_MEDIA_TYPES to a media block; long lines are clipped with an explicit `[line truncated]` marker; UNRESOLVED: whether ClineMM read_files accepts a directory path is not established by this pass (its schema describes a file request)
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/read.ts` (EFFECT, 9c8d8e8c7546); `opencode-v2.6.6:packages/core/src/tool/read-filesystem.ts` (EFFECT, b8e02d2bfbd3)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/file-read.ts` (EFFECT, 1808ae712f92); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/output-limits.ts` (CONFIG_DEFAULT, 2168661b005a)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.glob` — File glob

- Comparison: **OPENCODE_ONLY** · Intent: **ADOPT**
- Operator value: a bounded, ordered list of matching paths plus an explicit truncation signal when the limit was hit
- Common contract dimensions: OpenCode ships a first-class model-facing glob tool; no equivalent first-class tool was located on the ClineMM side
- Differing contract dimensions: OpenCode: ToolGlob (packages/core/src/tool/plugin/glob.ts) wraps the bounded search helper (tool/search.ts `bounded`, which fetches limit+1 so truncation is reported without a second search); the search path must be a directory; an invalid glob fails as `Invalid glob in pattern <message>`; the default limit comes from FileSystem.DEFAULT_SEARCH_LIMIT and the model may pass `limit`; ClineMM: no first-class glob/path-pattern enumeration tool exists in the declared perimeter (sdk/packages/core/src/extensions/tools and sdk/packages/core/src/runtime/tools at clinemm-current 20a7e051, exit 1). ClineMM's file discovery tool is content search (`search_codebase`), a different contract; Reopen boundary: a shell capability could list files, which is not a first-class glob tool and is not claimed here
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/glob.ts` (EFFECT, 55e4ba1e71f8); `opencode-v2.6.6:packages/core/src/tool/search.ts` (EFFECT, f634a19b39c4)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (NEGATIVE_SEARCH, 12317d03606c)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.grep` — Content search

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: matched path/line/result entries bounded by an explicit limit, with a truncation notice
- Common contract dimensions: both expose a model-facing content-search tool that runs a real search backend over the workspace; both bound the result count and report truncation rather than silently returning a short list; both reject an invalid pattern as a distinguishable tool failure
- Differing contract dimensions: OpenCode: ToolGrep (tool/plugin/grep.ts) exposes pattern + include-glob + limit over the Ripgrep backend (ripgrep.ts, MAX_LINE_CHARS 2000, MAX_SUBMATCHES 100); a long line is previewed as a window around its first match with a `(n matches, showing the first)` note; rendering truncates to ToolOutput.MAX_BYTES with room reserved for the notice; the backend is a resolved ripgrep binary; ClineMM: `search_codebase` (definitions.ts; executors/search.ts) advertises a `queries` ARRAY of regex search strings (SearchCodebaseInputSchema) with a tolerant union accepting a bare string or array; the result bound does not come from the OpenCode ToolOutput/MAX_BYTES pair; Search backend versus model-visible contract: this pass compared the model-facing contract only; neither backend was executed
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/grep.ts` (EFFECT, e6339f49783b); `opencode-v2.6.6:packages/core/src/ripgrep.ts` (EFFECT, 7ccd36b09966)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/search.ts` (EFFECT, 475b5f4b0cc2)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.edit` — File edit

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the mutation is applied only when the old text matches the required number of times; otherwise the tool fails without writing
- Common contract dimensions: unique old-text applicability with an explicit ambiguity rejection (multiple matches fail unless the side has a replace-all mode); absence of the old text fails the operation without writing; line-ending handling is normalized against the file rather than the input
- Differing contract dimensions: ClineMM (sdk/packages/core/src/extensions/tools/executors/editor.ts): one editor tool with create / replace / insert; exact old_text match counted with countOccurrences, 0 -> text_not_found, >1 -> multiple_matches (NO replace-all and NO fuzzy tier); an OPTIONAL identity-bound expected_revision is verified against the actual source bytes BEFORE the write (revision_mismatch / revision_invalid_assertion / revision_unsupported_scope) and is supported ONLY for an ordinary replacement on an existing lossless-UTF-8 regular file - insert and create explicitly refuse a revision (revision_unsupported_scope); without expected_revision the legacy route reads and writes with no revision precondition; the write is fs.writeFile, with no temp+rename atomicity and no rollback; OpenCode (packages/core/src/tool/plugin/edit.ts): exact oldString match first, then an explicitly documented fallback tier that ignores typographic quote/dash/space variants and per-line trailing whitespace; unique match required unless replaceAll=true, otherwise it FAILS listing the match count; empty oldString and oldString===newString are rejected; there is NO revision/hash precondition - it re-reads the current content at edit time, so a concurrent change that still contains the old text is overwritten; it serializes per path (fileMutation.withLock) and authorizes the write before commit; Neither side offers a universal preimage/hash protection: ClineMM's revision guard is an opt-in narrow branch and OpenCode's guard is text matching only; a later HAA-03 report or a single narrow branch is not evidence of universal protection
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (ACTIVATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/edit.ts` (CONSUMER, 390acaeef506); `opencode-v2.6.6:packages/core/src/tool/plugin/patch.ts` (CONSUMER, 963b691b2d50)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (ACTIVATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/editor.ts` (CONSUMER, 53f60ff57342); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/source-revision.ts` (POLICY_DECISION, 98019985d29d); `clinemm-current:apps/vscode/src/sdk/editor-path-authority.ts` (POLICY_DECISION, c4655719aa27); `clinemm-current:apps/vscode/src/sdk/editor-auto-approval-policy.ts` (CONSUMER, fe8b9a58dcd7)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.write` — File write

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the target file carries the requested content and the model receives the mutation outcome
- Common contract dimensions: both expose a model-facing whole-file mutation path with a distinguishable failure result
- Differing contract dimensions: OpenCode: a dedicated `write` tool (tool/plugin/write.ts) whose failure message is `Unable to write <path>`; sibling mutation tools `edit` and `patch` are separate contracts; ClineMM: whole-file creation/replacement is expressed through the `editor` tool's create/insert operations (definitions.ts registers `editor`; executors/editor.ts implements create/insert/replace with an OPTIONAL expected_revision guard — an explicitly requested revision on an insert/create is refused with revision_unsupported_scope rather than silently dropped) plus `apply_patch` for patch-shaped changes; there is no separate `write` tool name; CLAIM BOUNDARY: no universal revision protection is claimed for ClineMM writes — expected_revision is optional and applies only to an ordinary replacement edit; this row does not make a race-safety or atomicity claim
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/write.ts` (EFFECT, 09c3c474feb6)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/editor.ts` (EFFECT, 53f60ff57342); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/source-revision.ts` (POLICY_DECISION, 98019985d29d)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.patch` — Patch application

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the target file(s) carry the patched content and the model receives an apply outcome
- Common contract dimensions: both parse a patch-shaped payload and apply it to at least one target file; both refuse a patch that cannot be parsed or applied rather than silently succeeding
- Differing contract dimensions: OpenCode: `patch` tool (tool/plugin/patch.ts) driven by a documented patch grammar (tool/patch-grammar.txt 5aa41b0a); patchText is required, an empty patch is rejected (`patch rejected: empty patch`) and verification failure surfaces as `patch verification failed: <message>`; ClineMM: `apply_patch` (definitions.ts; executors/apply-patch.ts with executors/apply-patch-parser.ts) is the patch-shaped mutation owner; the sibling single-file `editor` tool (exact-match replacement with an optional revision guard) is a different contract and is not merged into this row; UNRESOLVED: multi-file atomicity/all-or-nothing semantics are not established by this pass for either side
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/patch.ts` (EFFECT, 963b691b2d50); `opencode-v2.6.6:packages/core/src/tool/patch-grammar.txt` (CONFIG_DEFAULT, 5aa41b0af797)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/apply-patch.ts` (EFFECT, feacaae4ec3b); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/apply-patch-parser.ts` (EFFECT, e81ac4d7e096)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.shell` — Shell command execution

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: command output plus a status; a long-running command moves to the background with a notification rather than being killed
- Common contract dimensions: both expose a model-facing command-execution tool with bounded timeouts and output handling; both route execution through a host approval/guard boundary; this row adds no new safety guarantee
- Differing contract dimensions: OpenCode: `shell` tool (tool/plugin/shell.ts) with MAX_TIMEOUT_MS 10 minutes for the foreground wait — after that the command moves to the background and the model is notified — `background: true` for an explicit background start, and CODEMODE_MAX_TIMEOUT_MS 2 hours inside Code Mode; an explicit timeout stops the command; a persistent shell cannot be started inside an automation; user interruption before start is reported as `Command interrupted by the user before it started`; ClineMM: `run_commands` (definitions.ts; executors/bash.ts plus run-command-execution-controller.ts, tool-approval.ts in runtime/tools) — structured and string command inputs with an INPUT_ARG_CHAR_LIMIT-derived length bound in the schema; approval authority lives in the host tool-approval path; This row links the existing authority rows and makes no new safety or sandbox guarantee
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/shell.ts` (EFFECT, 73d251978ec4)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/bash.ts` (EFFECT, 03a531dd091f); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/run-command-execution-controller.ts` (EFFECT, 7e0adee51f13); `clinemm-current:sdk/packages/core/src/runtime/tools/tool-approval.ts` (POLICY_DECISION, 1867dd0126de)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.webfetch` — Web fetch

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a size-bounded, timeout-bounded representation of the response (OpenCode converts HTML to markdown) with a classified failure when it cannot be retrieved
- Common contract dimensions: both expose a model-facing URL fetch tool distinct from a search tool; both bound response size, timeout and redirects rather than returning an unbounded body
- Differing contract dimensions: OpenCode: `webfetch` tool (tool/plugin/webfetch.ts) — MAX_TIMEOUT_SECONDS 120, MAX_REDIRECTS 10 (`Too many redirects (more than 10)`), MAX_RESPONSE_BYTES tied to MAX_MARKDOWN_BYTES, HTML converted through html-markdown.ts, failure surfaces as `Unable to fetch <url>`; tool/http-body.ts carries the shared body handling; ClineMM: `fetch_web_content` (definitions.ts; executors/web-fetch.ts) is the host fetch implementation; the fetch is host-side in both cases rather than provider-native; STATIC SCOPE ONLY: no URL was fetched and no live availability or content claim is made
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/webfetch.ts` (EFFECT, 74faaab1a91d)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/executors/web-fetch.ts` (EFFECT, f75e0b21c68d)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.websearch` — Web search

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a result list the model receives, with a classified failure for a rate-limited or unavailable search
- Common contract dimensions: both make a web search route reachable to the model
- Differing contract dimensions: OpenCode: a first-class host `websearch` tool (tool/plugin/websearch.ts, registered in plugin/internal.ts) with its own provider adapter, HTTP-status classification (e.g. 429 mapped to `Web search rate limited (HTTP 429)`) and a ToolFailure fallback; ClineMM: web_search is a PROVIDER-NATIVE model-tool capability, not a host-registered search tool — sdk/packages/llms/src/providers/builtins.ts declares NATIVE_WEB_SEARCH_MODEL_TOOL_CAPABILITIES = [{ name: "web_search" }] and attaches it to specific gateway provider specs; the tool name is then translated for presentation (apps/vscode/src/sdk/message-translator.ts: case "web_search" -> tool webSearch) and listed in a policy set (apps/vscode/src/sdk/sdk-tool-policies.ts). No host-registered websearch tool implementation was located in the declared perimeter; UNRESOLVED: whether the ClineMM provider-native route exposes citation metadata to the model is not established by this pass; no live service or quality claim is made
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/websearch.ts` (EFFECT, 76ba937c1778)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/builtins.ts` (CONFIG_DEFAULT, bc2dc4b332e1); `clinemm-current:apps/vscode/src/sdk/message-translator.ts` (CONSUMER, b8ae42f227a0); `clinemm-current:apps/vscode/src/sdk/sdk-tool-policies.ts` (POLICY_DECISION, 9f7da73b04d5)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.browser` — Interactive browser tool

- Comparison: **OPENCODE_ONLY** · Intent: **ADAPT**
- Operator value: a session-scoped browser result; a policy-denied or out-of-workspace request is refused before reading tabs or server files
- Common contract dimensions: OpenCode ships a browser plugin that registers session-scoped browser tools; no model-facing browser tool was located on the ClineMM side
- Differing contract dimensions: OpenCode: packages/plugin-browser is a plugin (id opencode.browser, packages/plugin-browser/src/index.ts) that registers tools through ctx.tool (src/tools.ts `BrowserTools.register`, editor.namespace); actions are addressed per session (`connection.target(tool.sessionID, action)`), an element is named by ref or selector, `tabs.list` returns a remote server's file as workspace://<session>/<path>, and a path outside this session's workspace is refused with `outside_workspace`; authorization is checked before reading the session's tabs or the server's files; an experimental browser tunnel gateway (packages/core/src/experimental/browser-tunnel.ts, DEFAULT_TTL 30s, MAX_PENDING_TICKETS 2048) exists alongside it; ClineMM: no model-facing browser interaction tool located in the declared perimeter; the only browser automation found is the developer debug harness (apps/vscode/src/dev/debug-harness, Playwright UI automation used for testing the extension), which is development tooling, not a model-facing tool; Host prerequisites and user authorization: OpenCode's browser tools require an attached browser engine; no live browser action was taken in this comparison
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/plugin-browser/src/index.ts` (REGISTRATION, 3ef7c6b8779e); `opencode-v2.6.6:packages/plugin-browser/src/tools.ts` (EFFECT, d9de4d740ad3)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (NEGATIVE_SEARCH, 12317d03606c)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.question` — User questions

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the operator's answer is correlated back to the asking call; a denied or cancelled question is reported as such
- Common contract dimensions: both expose a model-facing user-question boundary distinct from ordinary text output; both gate the question behind a host permission/consent check
- Differing contract dimensions: OpenCode: `question` tool (tool/plugin/question.ts) with schema'd structured input, a permission assertion whose failure surfaces as `Permission denied: question`, and a ToolFailure carrying a state message; the question plugin is registered in plugin/internal.ts; ClineMM: `ask_question` and a separate `submit_and_exit` tool are both defined in definitions.ts (AskQuestionInputSchema, SubmitInputSchema in schemas.ts) — the structured question and the explicit turn-ending submission are two distinct model-facing tools; UNRESOLVED: exact cancellation/timeout and response-correlation semantics on both sides were not traced to a resumed consumer in this pass
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/plugin/question.ts` (EFFECT, fc8491a7a0fa)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (CONSUMER, 2ad389887040); `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (REGISTRATION, 12317d03606c); `clinemm-current:sdk/packages/core/src/extensions/tools/schemas.ts` (CONTRACT, 6b6f4270eb18)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.codemode` — Code-mode execution/catalog

- Comparison: **OPENCODE_ONLY** · Intent: **ADAPT**
- Operator value: the program's result is checked against the tool's Code Mode output schema; an undeclared output or a schema mismatch is a tool error
- Common contract dimensions: OpenCode ships a source-defined typed/composable tool interface (Code Mode); no Code Mode equivalent was located on the ClineMM side
- Differing contract dimensions: OpenCode: tool/runtime.ts derives a Code Mode descriptor per tool (`codemodeOverrides` -> description/input/output), and `definition`/`decode`/`settle` take a `codemode` flag so the same tool has a direct and a Code Mode contract; packages/codemode/src/codemode/tool.ts defines the Tool type (execute / idempotent / durable, with `durable` re-run-on-resume and `idempotent` interrupt-on-suspend); codemode-agents.ts registers an output-return tool for agent() children, seen only by those children, and fails an answer that did not call it; the read tool pins `codemode: { pinned: true, idempotent: true }` when flags.current().full_codemode.enabled; ClineMM: no Code Mode facility located in the declared perimeter (sdk/packages at clinemm-current 20a7e051, exit 1); the model calls each registered tool directly (definitions.ts); Comparison is of the interface and semantics only; no multi-tool automation or external-target workflow was run
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/plugin/internal.ts` (REGISTRATION, e044377565d1); `opencode-v2.6.6:packages/core/src/tool/runtime.ts` (EFFECT, 7e3920a80639); `opencode-v2.6.6:packages/codemode/src/codemode/tool.ts` (EFFECT, 0e1b596eb10c); `opencode-v2.6.6:packages/core/src/tool/plugin/codemode-agents.ts` (EFFECT, 9ba52e6cddf5)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/extensions/tools/definitions.ts` (NEGATIVE_SEARCH, 12317d03606c)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `tool.formatters` — Automatic file formatting

- Comparison: **OPENCODE_ONLY** · Intent: **ADAPT**
- Operator value: the file on disk carries the formatter's output; the model's edit result is not replaced and a failing formatter is logged rather than failing the write
- Common contract dimensions: OpenCode runs configured/builtin formatters as a post-write step over an extension-matched file; no harness-invoked formatter of this shape was located on the ClineMM side
- Differing contract dimensions: OpenCode: Formatter.Service (packages/core/src/formatter.ts) drives a registered set; config/plugin/formatter.ts resolves config `formatter` entries and installs builtin formatters (formatter/builtins.ts); per-file selection is `formatter.extensions.includes(extension)`; the command replaces `$FILE` with the file path; the formatter runs as the server's own child process; a non-zero exit is logged (`formatter exited unsuccessfully`) and failures do not fail the mutation; enablement is cached per formatter; ClineMM: no harness-invoked post-write formatter registry/service was located in the declared perimeter (sdk/packages/core/src/extensions/tools at clinemm-current 20a7e051, exit 1). Adjacent but DIFFERENT: the VS Code editor's own auto-formatting is reported into the tool response (apps/vscode/src/core/prompts/responses.ts passes autoFormattingEdits and tells the model to treat the final content as authoritative) — host-editor formatting, not a harness-owned configured formatter registry; Presence of a formatter as a development dependency is not auto-format functionality and is deliberately not counted
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/config/plugin/formatter.ts` (REGISTRATION, 95abb16709f2); `opencode-v2.6.6:packages/core/src/formatter.ts` (EFFECT, a03ac7c1a959); `opencode-v2.6.6:packages/core/src/formatter/builtins.ts` (CONFIG_DEFAULT, c74c5434bb5c)
- ClineMM evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/core/prompts/responses.ts` (NEGATIVE_SEARCH, fe0857ca8115)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `workspace.worktree` — Git worktree management

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: an isolated checkout at a chosen path/branch exists and can be listed and removed; a non-repository or multi-root workspace is refused with an explicit result
- Common contract dimensions: first-class create/list/remove of git worktrees (not a generic shell capability); branch selection at creation; explicit force/dirty handling on removal
- Differing contract dimensions: OpenCode: a core Worktree service (list/create/remove/refresh) backed by a WorktreeTable row per worktree, pluggable strategies (worktree/strategies.ts, StrategyID, StrategyUnavailableError) and project association; removal checks the repository for changes and only deletes a dirty folder on force; an Event is published on change; ClineMM: worktree management is an editor-host surface - core controller handlers createWorktree/deleteWorktree/listWorktrees over git-worktree utils and protobuf CreateWorktreeRequest/WorktreeResult; create reports telemetry, delete can also delete the branch, and listWorktrees refuses a multi-root workspace and is not session-associated; the command guard blocks git worktree add from the model shell path
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/worktree.ts` (EFFECT, 6c5813844785); `opencode-v2.6.6:packages/core/src/worktree.ts` (ACTIVATION, 6c5813844785); `opencode-v2.6.6:packages/core/src/worktree/strategies.ts` (POLICY_DECISION, ce686e882c2b)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/core/controller/worktree/createWorktree.ts` (ENTRYPOINT, f4be9116495c); `clinemm-current:apps/vscode/src/core/controller/worktree/deleteWorktree.ts` (ENTRYPOINT, 5679926b78c9); `clinemm-current:apps/vscode/src/core/controller/worktree/listWorktrees.ts` (ENTRYPOINT, 132c9b139b22); `clinemm-current:apps/vscode/src/utils/git-worktree.ts` (EFFECT, 248a2251dc20)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `workspace.snapshot` — Filesystem snapshots / undo and redo

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: file contents are returned to the captured tree; a capture failure yields no snapshot rather than a false one, and a restore that would discard unrelated commits is refused
- Common contract dimensions: a git-backed filesystem capture at a boundary, restorable later; capture is explicit about the failure mode (no snapshot rather than a wrong snapshot); a restore is scoped to the boundary it was captured for
- Differing contract dimensions: OpenCode: Snapshot is a location-scoped service over a private git snapshot repository inside the project git dir - capture/files/diff/restore with a tagged Error{operation: capture|files|diff|restore}; capture logs a warning and returns undefined rather than failing the run; Snapshot is gated on location.vcs?.type === git and state.enabled; ClineMM: checkpoint restore is a worktree transaction - beginWorktreeRestoreTransaction captures the current worktree under a private ref refs/cline/restore-transactions/<uuid> with commit/rollback, and applyCheckpointToWorktree counts commits between the current HEAD and the restore base and REFUSES when the current branch has moved ahead (Restore the chat only, or move the branch back ... before restoring the workspace), also handling untracked files via a subtree merge/stash-apply path
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/snapshot.ts` (EFFECT, 93af4cefe9ca); `opencode-v2.6.6:packages/core/src/snapshot.ts` (ACTIVATION, 93af4cefe9ca); `opencode-v2.6.6:packages/core/src/session/revert.ts` (CONSUMER, 39aaa7933351)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/session/checkpoint-restore.ts` (EFFECT, 574acd5c1025); `clinemm-current:sdk/packages/core/src/session/session-versioning-service.ts` (CONSUMER, 15f8a9da4d7a); `clinemm-current:apps/cli/src/runtime/interactive/session-runtime.ts` (ENTRYPOINT, a282249a177f)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `workspace.diff` — Session change/diff review

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a list of changed paths plus structured per-file diffs between two captured trees, with the base tree identified
- Common contract dimensions: changed paths and structured per-file diffs are computed between two identified trees; the comparison is between captured boundaries, not an unconditioned working-tree diff
- Differing contract dimensions: OpenCode: Session.diff is session-keyed (sessionID plus boundary) and Snapshot.diff produces FileDiff.Info[] with a caller-controlled unified-diff context; the base tree is an explicit snapshot ID (from/to), and Snapshot.files lists changed project-relative paths; ClineMM: diff is checkpoint-keyed (checkpoint-diff.ts over checkpoint metadata) and is requested per checkpoint run rather than per explicit snapshot pair; sdk-checkpoints.ts only selects which user message a checkpoint run corresponds to (isCheckpointRunUserMessage / getCheckpointRunCountForMessage / findVisibleCheckpointUserMessageByRun)
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/diff.ts` (EFFECT, 7945023f7cbb); `opencode-v2.6.6:packages/core/src/snapshot.ts` (CONSUMER, 93af4cefe9ca); `opencode-v2.6.6:packages/core/src/session.ts` (ENTRYPOINT, acb0f3706e91)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/session/checkpoint-diff.ts` (EFFECT, 9c2d77ab6b61); `clinemm-current:apps/vscode/src/sdk/sdk-checkpoints.ts` (EFFECT, e5dd9b6d0539); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.persistence` — Persistent sessions

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the session, its messages and its lifecycle state can be listed and loaded again in a new process
- Common contract dimensions: a durable session record exists in a process-independent store (not only a runtime object); messages are stored entities with session-scoped identity and ordering; a readback path can list sessions and load one session's messages after restart
- Differing contract dimensions: OpenCode: one SQLite (drizzle) SessionStore is the transcript authority (SessionTable / SessionMessageTable plus SessionHistory decoders) and also carries the durable execution claim - claim/release/listSuspended/countResume - so a turn that never completed is identifiable after boot; ClineMM: the transcript object (ConversationStore) is an in-memory per-session structure with resetForRun/clearHistory/restore; durable persistence is a separate seam - UnifiedSessionPersistenceService plus LocalSessionPersistenceAdapter over SqliteSessionStore (status, provider, model, cwd, workspace_root, parent_session_id, conversation_id, is_subagent, metadata_json, transcript_path, messages_path) with a status_lock optimistic update; OpenCode exposes a durable abandoned-subtree sweep (abandonSubtrees) as part of the store; ClineMM session rows carry an interruptible status_lock rather than subtree abandonment
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/store.ts` (STATE_PERSISTENCE, 7d4984dc842e); `opencode-v2.6.6:packages/core/src/session/store.ts` (ACTIVATION, 7d4984dc842e); `opencode-v2.6.6:packages/core/src/session/sql.ts` (STATE_PERSISTENCE, 0f9a86ade2c8); `opencode-v2.6.6:packages/core/src/session.ts` (CONSUMER, acb0f3706e91)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/session/services/persistence-service.ts` (STATE_PERSISTENCE, a94f33a45530); `clinemm-current:sdk/packages/core/src/session/services/session-service.ts` (ENTRYPOINT, d82b58e028d5); `clinemm-current:sdk/packages/core/src/services/storage/sqlite-session-store.ts` (STATE_PERSISTENCE, 3cc7496a6f49); `clinemm-current:sdk/packages/core/src/session/stores/conversation-store.ts` (STATE_PERSISTENCE, 7e38ece7fd8a); `clinemm-current:sdk/packages/core/src/session/services/file-session-service.ts` (CONSUMER, 6928965f1afc)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.admission` — Run and prompt admission

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the input is promoted into visible messages on a step boundary, parked behind a control item, or refused by an explicit conflict
- Common contract dimensions: two delivery classes exist: park for later (queue) and interleave (steer); admission is ordered and the queue is drained on a boundary, not immediately; an illegal promotion is refused with an explicit conflict rather than silently reordered
- Differing contract dimensions: OpenCode: admission is a durable database backlog - SessionInbox writes SessionInboxTable rows with an enqueued_seq and rings a doorbell atomically with admission; promote() has explicit scopes (Promotable input|steer, Reach control) and steered compaction takes priority over pending prompts without crossing a move; LifecycleConflict is raised for an illegal type; coalescing exists for compaction requests; ClineMM: the pending-prompt queue is runtime state (PendingPromptService.pendingPrompts: PendingPromptEntry[]) held by the pending-prompts controller in the runtime host, with delivery queue|steer, coalescing of terminal wakes under COALESCED_TERMINAL_WAKE_MAX_BYTES, and a QueueStatus available/count fast path; durable admission is a separate qualified capability (cm.admission.durable), so this row must not be read as implying durability of the in-memory queue
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/inbox.ts` (POLICY_DECISION, aac327795388); `opencode-v2.6.6:packages/core/src/session/inbox.ts` (ACTIVATION, aac327795388); `opencode-v2.6.6:packages/core/src/session/sql.ts` (STATE_PERSISTENCE, 0f9a86ade2c8); `opencode-v2.6.6:packages/core/src/session.ts` (CONSUMER, acb0f3706e91)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts` (EFFECT, 1357fc1bd21a); `clinemm-current:sdk/packages/core/src/runtime/host/local-runtime-host.ts` (ENTRYPOINT, 6e384ec40c06); `clinemm-current:apps/vscode/src/sdk/sdk-session-lifecycle.ts` (CONSUMER, 28e33be0bfa7)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.lifecycle` — Run coordination and stop handling

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: an interrupted execution resolves as interrupted without re-entering on the same doorbell; a stop cancels pending inbox items, jobs and child sessions and joins them
- Common contract dimensions: per-key ownership of an active execution with an explicit interrupt path; a doorbell/wake signal consumed exactly once by whichever execution takes it; cancellation propagates beyond the single turn to queued work and children
- Differing contract dimensions: OpenCode: SessionRunCoordinator exposes active/draining/activeNonStopping/isActive, run/wake/poke, interrupt(key, reason) returning whether an active execution was interrupted and interruption(key) for the reason; an interrupt that lands before the first drain is handled by interruptEpoch; SessionStopTree.stopTree loops cancelling pending inbox, jobs.cancelSession(quiet), sessions.interrupt and wait, then recurses into children until no inbox/active/new child remains, marking children stopping first so a late settlement does not report to a parent; ClineMM: the VS Code host owns the session lifecycle (sdk-session-lifecycle.ts) with toolPolicies built at session start; completion authority is a separate qualified capability (cm.completion.elm) and continuation cardinality another (cm.continuation.cardinality) - this row is the run start/stop surface only and does not re-qualify either
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/run-coordinator.ts` (POLICY_DECISION, f6cc4f028171); `opencode-v2.6.6:packages/core/src/session/stop-tree.ts` (EFFECT, 5ec5f76fb6dc); `opencode-v2.6.6:packages/core/src/session/execution.ts` (CONSUMER, c01fcfb2ae69); `opencode-v2.6.6:packages/core/src/session.ts` (ENTRYPOINT, acb0f3706e91)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-session-lifecycle.ts` (EFFECT, 28e33be0bfa7); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040); `clinemm-current:sdk/packages/core/src/runtime/host/local-runtime-host.ts` (CONSUMER, 6e384ec40c06)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.recovery` — Session recovery contract

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a previously in-flight turn is identifiable as never-completed, unfinished children/jobs are either resumed or abandoned explicitly, and an uncertain external effect is not reported as success
- Common contract dimensions: recovery is driven from persisted state, not from memory of the dead process; in-flight work that never completed is distinguishable from completed work; recovery distinguishes resume/reconcile from abandonment
- Differing contract dimensions: OpenCode: the durable claim in SessionStore is the write-ahead intent (claim on start, release on terminal commit); listSuspended returns sessions holding a claim; countResume counts resumes of an orphaned claim; abandonSubtrees abandons sessions nobody will drain again with their whole subtree and deletes still-running Job rows so no Job resume revives them; job/recovery.ts defines the Recovery/OutstandingItem union (shell, image, video, codemode, subagent with parentSessionID and afterSeq report cursor) that restart rehydrates; ClineMM: recovery is split - durable-job-lifecycle-store holds lifecycle accounting and terminal-result reconciliation with an OPTIONAL persist/restore pair (recovery is supported exactly as far as the host persists it, and no more), an idempotent settlement on job identity, and an explicit distinction between settlement and delivery; agent-runtime.ts owns the session-side recovery path; the durable store record is NOT itself a reconciled outcome (see cm.admission.durable claim boundary)
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/store.ts` (STATE_PERSISTENCE, 7d4984dc842e); `opencode-v2.6.6:packages/core/src/session/store.ts` (ACTIVATION, 7d4984dc842e); `opencode-v2.6.6:packages/core/src/job/recovery.ts` (STATE_PERSISTENCE, 973d75bb0246); `opencode-v2.6.6:packages/core/src/session/execution/restart.ts` (EFFECT, 82d5ba5ce8a3)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/durable-job-lifecycle-store.ts` (STATE_PERSISTENCE, 9643b75dc12f); `clinemm-current:sdk/packages/agents/src/agent-runtime.ts` (EFFECT, 634872152c58); `clinemm-current:apps/vscode/src/sdk/background-notify-coordinator.ts` (CONSUMER, 6a1e69468b9d); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.background` — Asynchronous jobs and background results

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the job has an owner and a lifetime independent of the step, the parent can see outstanding background work, and stopping the owner stops the work
- Common contract dimensions: asynchronous work has an owner, a job identity and a lifetime beyond the spawning step; outstanding background work is observable for a session; background work can be cancelled, including recursively through descendants
- Differing contract dimensions: OpenCode: Job is the generic background unit and job/recovery.ts enumerates the actual asynchronous types - shell (persistent), image, video, codemode, and subagent (with parentSessionID/childSessionID/afterSeq); SessionBackground.outstanding lists jobs still running for a session or any of its descendants (a child's background shell counts even after the child reported), pendingInbox reports queued input, and BlockingItem models job|inbox|active as what blocks a session; jobs.cancelSession(id, {quiet:true}) is used on teardown so a notifier sends nothing; ClineMM: the async surface is host-owned - command-job-manager.ts owns command jobs (CommandJobState) and durable-job-lifecycle-store.ts the durable lifecycle/terminal reconciliation, with an optional persist/restore pair; background-notify-coordinator.ts consumes terminal events. The ClineMM background surface is qualified here as the command-job lifecycle; a model-run or subagent session is NOT claimed equivalent to a shell job
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/job.ts` (STATE_PERSISTENCE, a53f89edfb60); `opencode-v2.6.6:packages/core/src/job.ts` (ACTIVATION, a53f89edfb60); `opencode-v2.6.6:packages/core/src/session/background.ts` (CONSUMER, 06aeaba6e163); `opencode-v2.6.6:packages/core/src/job/recovery.ts` (POLICY_DECISION, 973d75bb0246)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/command-job-manager.ts` (EFFECT, cfb3d6fb9164); `clinemm-current:apps/vscode/src/sdk/durable-job-lifecycle-store.ts` (STATE_PERSISTENCE, 9643b75dc12f); `clinemm-current:apps/vscode/src/sdk/background-notify-coordinator.ts` (CONSUMER, 6a1e69468b9d); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.background.result` — Background result delivery

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the owner receives the terminal result exactly once per terminal fact, a duplicate terminal notification does not create a second obligation, and a settled-but-undelivered result remains owed
- Common contract dimensions: a terminal result is correlated to the owning job/session; settlement of the outcome and delivery of the notice are distinguishable; a duplicate terminal notification must not manufacture a second result
- Differing contract dimensions: OpenCode: delivery rides the same inbox/doorbell machinery as admission - background-result.ts is only a 197-byte render helper producing a <background-result ...> block, while the actual delivery is done by restart.ts (deliverSubagentSafe / jobs.completeBackground with background.notificationID) and by SessionInbox rows plus doorbell for the owner to drain; the result is an inbox item, not a separate authority; ClineMM: delivery is a host coordinator with an explicit authority seam - background-notify-coordinator.ts consumes terminal events and durable-job-lifecycle-store.ts states that a fact can be SETTLED but NOT YET DELIVERED and that delivery is independent of settlement, with idempotent settlement on the job identity and an OLDEST-unsettled reclaim rule; the Elm decision for this seam is separately reviewed as cm.background.elm
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/background-result.ts` (EFFECT, e86b9d93cb4c); `opencode-v2.6.6:packages/core/src/session/execution/restart.ts` (CONSUMER, 82d5ba5ce8a3); `opencode-v2.6.6:packages/core/src/session/inbox.ts` (ENTRYPOINT, aac327795388); `opencode-v2.6.6:packages/core/src/session/subagent-completion.ts` (EFFECT, 9e17daf3f8ef)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/background-notify-coordinator.ts` (EFFECT, 6a1e69468b9d); `clinemm-current:apps/vscode/src/sdk/durable-job-lifecycle-store.ts` (STATE_PERSISTENCE, 9643b75dc12f); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.history` — History/fork/transfer

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a new session lineage is created from a prefix, or the existing session is truncated to a chosen boundary, and the operator can find the session again
- Common contract dimensions: session history can be listed, searched and loaded; forking creates an independent session identity with lineage back to the source; rewind targets a message/user-run boundary rather than an arbitrary offset
- Differing contract dimensions: OpenCode: Session.fork is a first-class session operation (session.ts fork plus a session.fork hook and a fork affinity key that reuses the parent provider cache routing) that copies messages/blobs into the child; SessionRevert has stage/clear/commit and can restore filesystem snapshots in the same operation via the files flag (plan() collects snapshot.start per assistant message above the boundary); SessionTransfer provides export/import with ImportConflictError/MessageConflictError; SessionMove relocates a session directory; archive/unarchive exist; ClineMM: fork is carried as lineage metadata (createForkSessionMetadata: forkedFromSessionId, forkedAt, source, optional beforeRunCount; it deliberately strips handoff/cloudHandoff fields) rather than a core session operation; rewind is a checkpoint restore (SessionVersioningService.restoreCheckpoint -> createCheckpointRestorePlan + trimMessagesToCheckpoint + applyCheckpointToWorktree); history search is a dedicated module (session-history-search.ts) and origin is recorded as sessionHistoryOrigin metadata; no export/import session transfer and no session directory move were located on this seam
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session.ts` (ENTRYPOINT, acb0f3706e91); `opencode-v2.6.6:packages/core/src/session/history.ts` (CONSUMER, d466fefad81a); `opencode-v2.6.6:packages/core/src/session/revert.ts` (EFFECT, 39aaa7933351); `opencode-v2.6.6:packages/core/src/session/transfer.ts` (EFFECT, ddd132b1246e); `opencode-v2.6.6:packages/core/src/session/move.ts` (EFFECT, f0771c3abc18)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/session/session-versioning-service.ts` (EFFECT, 15f8a9da4d7a); `clinemm-current:sdk/packages/core/src/session/checkpoint-restore.ts` (EFFECT, 574acd5c1025); `clinemm-current:sdk/packages/core/src/session/fork-metadata.ts` (EFFECT, f72c0145e15b); `clinemm-current:sdk/packages/core/src/session/search/session-history-search.ts` (EFFECT, a2096a8491b1); `clinemm-current:sdk/packages/core/src/hub/server/handlers/session-handlers.ts` (ENTRYPOINT, 2a59f9919997); `clinemm-current:apps/cli/src/runtime/interactive/session-runtime.ts` (CONSUMER, a282249a177f)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.automation` — Scheduled/workflow automation

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a schedule exists with a next-due time and lifecycle, fires once per due time, and records its last outcome; a paused schedule does not fire
- Common contract dimensions: a persisted schedule definition with pause/resume and removal; a scheduler dispatches due runs and records an outcome; the schedule lifecycle is separate from the runs it produces
- Differing contract dimensions: OpenCode: Automation is a full core service - create/update/list/get/pause/resume/runNow/remove/enabled/tick/run over cron and event triggers; a SQLite lease elects one scheduler per database and limits how many scheduled runs one process works on at once; a run cut short by a trigger edit is recorded as skipped; runNow runs an active timer automation once leaving the schedule unchanged and event watches cannot run now; DisabledError/InvalidError/NotFoundError are explicit; ClineMM: the operator surface is a CLI schedule command (Create and manage scheduled runs) built by createScheduleCommand/registerScheduleCommands with an HTTP client (schedule/client.ts), delivery-input parsing and import/export helpers (schedule/import-export.ts, model-selection.ts); dispatch semantics are delegated to that client/server path rather than implemented as a core service in this repository, so the local persistence and lease semantics are not established here
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/automation.ts` (EFFECT, fe67a4106ef3); `opencode-v2.6.6:packages/core/src/automation.ts` (ACTIVATION, fe67a4106ef3)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/cli/src/commands/schedule.ts` (ENTRYPOINT, 643fb7b533eb); `clinemm-current:apps/cli/src/commands/schedule/handlers.ts` (EFFECT, b500d02748ed); `clinemm-current:apps/cli/src/main.ts` (ACTIVATION, c69719d29dcc)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `session.remote` — Remote server access

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a remote client can reach the configured server/remote environment, or the request is refused with an explicit status when a policy denies it
- Common contract dimensions: a documented configuration surface for reaching a harness from another machine; an explicit access decision exists at the transport boundary
- Differing contract dimensions: OpenCode: packages/server exposes an HTTP server with ServerAuth and a remote-access middleware; the middleware refuses a request whose peer is not loopback (or a paired device) when managed policy experimental.server.pair has effect deny, returning 403 ForbiddenError and not starting the tunnel; tunnel traffic arrives over loopback and is stopped by its paired session instead; ClineMM: sdk/packages/core/src/remote is an SSH-based remote-ENVIRONMENT service - RemoteEnvironmentService stores named profiles in <cline data>/settings/remote-environments.json, runs a remote helper under .cline/remote, tracks connection state disconnected/connecting/connected, and exposes remoteCommand/remoteTunnel with an sshPath (CLINE_SSH_PATH) and connect timeout; that is a remote-execution environment, not the same contract as a local HTTP server with a paired-device access policy; The two are only partially comparable: OpenCode's contract is inbound HTTP session access control, ClineMM's is outbound SSH environment provisioning. No live network probing and no security-effectiveness claim is made
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/server/src/remote-access.ts` (POLICY_DECISION, af685fe55ff0); `opencode-v2.6.6:packages/server/src/remote-access.ts` (ACTIVATION, af685fe55ff0)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/core/src/remote/remote-environments.ts` (EFFECT, a632a03c10b0); `clinemm-current:sdk/packages/core/src/remote/remote-environments.ts` (ENTRYPOINT, a632a03c10b0)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `policy.permissions` — Allow/ask/deny tool permissions

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the governed tool call proceeds, prompts the operator for approval, or is refused
- Common contract dimensions: a host-owned permission decision gates a governed tool invocation before its effect; allow / ask / deny outcome classes, with deny authoritative; rules are evaluated by the harness, not by the model; the gate sits on the wired default path at the pinned trees (OpenCode: tool leaves call permission.assert and Permission.node is in the instance layer graph; ClineMM: SdkController.startNewSession builds toolPolicies from AutoApprovalSettings when no host override is supplied)
- Differing contract dimensions: OpenCode: a declarative composable Policy (rules / override / fallback) over Ruleset{action,resource,effect} with Wildcard matching; evaluate() falls back to effect ask when no rule matches and evaluateAll combines resources under the deny>ask>allow lattice; an Unattended ruleset settles asks nobody is present to answer; a ManagedPolicy overlay and a V1-config permission migration path feed the effective ruleset (packages/core/src/config/normalize.ts); ClineMM (VS Code extension host): an adapter maps AutoApprovalSettings onto SDK toolPolicies, forcing requestToolApproval for governed tools and routing command tools through the canonical host evaluateCommandPolicy (per-command resolution plus lattice aggregation; the model requires_approval hint is advisory escalation only); edit auto-approval goes through classifyEditTarget / evaluateEditAutoApprovalForRequest (editor-path-authority.ts)
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/permission/policy.ts` (POLICY_DECISION, 5f837d2bcf22); `opencode-v2.6.6:packages/core/src/permission.ts` (CONSUMER, 97925518efec); `opencode-v2.6.6:packages/core/src/tool/plugin/read.ts` (CONSUMER, 9c8d8e8c7546); `opencode-v2.6.6:packages/core/src/config/normalize.ts` (CONFIG_DEFAULT, 59391d856374); `opencode-v2.6.6:packages/core/src/instance.ts` (ACTIVATION, 2dfe424b6039)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/sdk-tool-policies.ts` (REGISTRATION, 9f7da73b04d5); `clinemm-current:apps/vscode/src/sdk/sdk-session-lifecycle.ts` (CONSUMER, 28e33be0bfa7); `clinemm-current:apps/vscode/src/sdk/editor-path-authority.ts` (POLICY_DECISION, c4655719aa27); `clinemm-current:sdk/packages/core/src/runtime/command-policy/command-policy.ts` (POLICY_DECISION, 082a249a41e6); `clinemm-current:apps/vscode/src/shared/AutoApprovalSettings.ts` (CONFIG_DEFAULT, 9a8a2b7517ac)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.completion.elm` — Mandatory Elm completion decision on selected VS Code path

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: completion is authorized only when computeHoldReasons is empty; otherwise a HoldCompletion effect is raised and TaskCompletionCommitted is rejected with TaskCompletionCommittedWhileHeld. A missing or undecodable kernel asset leaves the runtime armed fail-closed, so every consult returns a failure decision
- Differing contract dimensions: ClineMM: an executable Elm kernel separates completion authority (before commit) from presentation authority (after commit), carries an explicit Violation/HoldReason vocabulary and unconsumedOwnedTerminalCount accounting; the runtime is armed unconditionally at extension activation with no environment opt-out (the legacy CLINEMM_COMPLETION_AUTHORITY_ELM switch is removed); OpenCode: no completion-qualification gate exists in the declared perimeter - a turn ends when the model and its tools end; CLAIM BOUNDARY (CHP-02-C2 P0-A1): this candidate is the COMPLETION AUTHORITY only. It is NOT the Verified Execution qualification requirement (mapped separately to cm.verification.verifiedexecution), and completion-authority-elm-authority-runtime-host.ts is a diagnostic counter-dump adapter, not activation evidence
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/interaction-settlement.ts` (NEGATIVE_SEARCH, be3748bcea2d)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/elm/completion-authority/src/Authority.elm` (POLICY_DECISION, 9f5d5229c265); `clinemm-current:apps/vscode/elm/completion-authority/src/Domain.elm` (STRUCTURAL, b907a49a721b); `clinemm-current:apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts` (CONSUMER, edc0f06c2ace); `clinemm-current:apps/vscode/src/extension.ts` (ACTIVATION, 6c64d429c6ae); `clinemm-current:apps/vscode/src/sdk/dogfood-diagnostic-profile.ts` (ACTIVATION, 93cefb112cc3); `clinemm-current:apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (CONSUMER, ccd43a58a91c); `clinemm-current:apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts` (STRUCTURAL, 7baaa2ff0965)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.verification.twl` — Task work-ledger with host-owned qualification

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: obligations that are open constrain tool admission, model composition or completion; settled obligations no longer do
- Common contract dimensions: outstanding work is persisted with an identity and a lifecycle rather than held only in model context; restart/recovery reads the persisted records back; consumers consult the persisted state before admitting further work
- Differing contract dimensions: ClineMM: an Elm task-work-ledger (Transition/Codec) plus host modules (activation-policy, before-tool-admission, before-model-composition, committed-subject-qualification) treat obligations as completion-affecting and qualification-bearing; ClineMM default boundary (CHP-02-C2 W3 review): TWL enablement is NOT default-on for every task. activation-policy.ts resolves it per session and per model identity — explicit env override (CLINEMM_TASK_WORK_LEDGER) > model-profile preference > built-in model configuration default (exact identity: MODEL_EXECUTION_DEFAULTS grants taskWorkLedger only to MiniMax-M3.1-Flash across the four minimax routings) > disabled fallback; the dogfood feature task-work-ledger-enablement is EXPLICIT_OPT_IN with dogfoodDefault false and needs the separate DECA-01 twl-dogfood-engineering-carrier composition; OpenCode: SessionInbox (durable drizzle-backed inbox queue) and Job/recovery outstanding items persist pending inputs and background jobs for delivery and restart, not host-qualified completion obligations
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/inbox.ts` (ACTIVATION, aac327795388); `opencode-v2.6.6:packages/core/src/job.ts` (ACTIVATION, a53f89edfb60); `opencode-v2.6.6:packages/core/src/job/recovery.ts` (STATE_PERSISTENCE, 973d75bb0246); `opencode-v2.6.6:packages/core/src/session/background.ts` (CONSUMER, 06aeaba6e163)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/elm/task-work-ledger/src/Transition.elm` (POLICY_DECISION, 6d5e79fbc083); `clinemm-current:apps/vscode/elm/task-work-ledger/src/Codec.elm` (STATE_PERSISTENCE, f369357dd1bb); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` (ACTIVATION, d08a3a63057a); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` (CONSUMER, af8ed036cfaf); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts` (CONSUMER, a33778c9a7e9)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.verification.formal` — Dafny models and executable correspondence/adversarial packaging gate

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: a route is qualified only when the model, the correspondence binding and the mutant/coverage obligations are satisfied; otherwise the gate withholds qualification
- Differing contract dimensions: ClineMM: Dafny models (for example tools/formal-verification/verification/aa01.auto-approval-authority.dfy) plus an executable correspondence/mutant packaging gate (aa01c3c4.correspondence.ts, gate/vtk-qualify.ts, gate/kernels.ts) bind a model to a selected production route; the gate withholds qualification unless the obligation is satisfied; ClineMM scope boundary (CHP-02-C2 W3): this is a Factory qualification gate reachable through its own entrypoint under the gate's preconditions — not a product-runtime default behaviour; a Dafny file or model-level proof never establishes runtime enforcement; OpenCode: no formal model and no correspondence gate were found in the declared perimeter
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/ai/test/fixtures/recordings/meta-video/generates-a-video.json` (NEGATIVE_SEARCH, 6e7baa61d1f8)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:tools/formal-verification/gate/vtk-qualify.ts` (ENTRYPOINT, 8972a657af7d); `clinemm-current:tools/formal-verification/gate/kernels.ts` (POLICY_DECISION, d63d92957af2); `clinemm-current:tools/formal-verification/verification/aa01.auto-approval-authority.dfy` (FORMAL_MODEL, 4c2561382c90); `clinemm-current:tools/formal-verification/verification/aa01c3c4.correspondence.ts` (CONSUMER, 005a44e393c9)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.approval.revision` — Revision-bound tool approval identity

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: only a response bound to the still-live occurrence settles it; decline, stop and stale identities leave the invocation refused or unresolved
- Common contract dimensions: an approval is bound to a specific tool-invocation identity, not to the tool name; the host validates the response against live pending state before any settlement; decline and stop semantics are host-owned and distinct from approval
- Differing contract dimensions: ClineMM: an opaque occurrence-bound identity composed of sessionId, epoch, messageTs and toolCallId is minted by the host and validated before ANY settlement; messageTs comes from a monotonic minter so a settled occurrence can never be re-issued the same identity, and the pending record is cleared on settlement/teardown so a stale identity is inert; OpenCode: a permission request is identified by sessionID/agent plus a tool source {messageID, id}; replies carry allow/ask/deny/reject and a location close cancels outstanding requests
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/permission.ts` (POLICY_DECISION, 97925518efec); `opencode-v2.6.6:packages/core/src/tool/plugin/read.ts` (CONSUMER, 9c8d8e8c7546); `opencode-v2.6.6:packages/core/src/instance.ts` (ACTIVATION, 2dfe424b6039)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/approval-request-identity.ts` (POLICY_DECISION, ffea12a46748); `clinemm-current:apps/vscode/src/sdk/tool-approval-denial.ts` (CONSUMER, 6ce950ae6018); `clinemm-current:apps/vscode/src/sdk/session-auto-approval.ts` (CONSUMER, 2251c3ca4c4a); `clinemm-current:apps/vscode/src/sdk/sdk-tool-policies.ts` (REGISTRATION, 9f7da73b04d5)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.admission.durable` — Durable job lifecycle persistence boundary

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the host can tell which work was admitted, which reached a terminal state and which terminal results remain unconsumed after restart
- Common contract dimensions: admitted work is persisted with an identity and a lifecycle, and read back on restart; terminal outcome and its consumption obligation are tracked separately from the running state; external effect uncertainty is not collapsed into success
- Differing contract dimensions: ClineMM: a host-owned durable job lifecycle store reconciles job lifecycle accounting with the observation obligation (the defect repaired was a FIFO reclaim that could destroy a terminal job whose observation obligation was still open) and folds consumed terminals out of the running count; the store is consulted at the terminalization seam by the background notify coordinator (settleDurableReceipt); ClineMM claim boundary (CHP-02-C2 P0-A9): the durable store record is NOT an admission receipt and NOT a reconciled outcome by itself; reconciliation of admission and terminal outcome remains the host's. completion-authority-elm-authority-runtime-host.ts is a diagnostic counter-dump adapter, not the activation of this store; OpenCode: a durable drizzle-backed session inbox (with migrations including inbox_wake_on_restart) and job recovery outstanding items persist pending inputs and background jobs for delivery and restart
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/inbox.ts` (ACTIVATION, aac327795388); `opencode-v2.6.6:packages/core/src/job/recovery.ts` (STATE_PERSISTENCE, 973d75bb0246); `opencode-v2.6.6:packages/core/src/job.ts` (STATE_PERSISTENCE, a53f89edfb60); `opencode-v2.6.6:packages/core/src/session/background.ts` (CONSUMER, 06aeaba6e163)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/durable-job-lifecycle-store.ts` (STATE_PERSISTENCE, 9643b75dc12f); `clinemm-current:apps/vscode/elm/background-notify-authority/src/Policy.elm` (POLICY_DECISION, c0f50d0a1deb); `clinemm-current:apps/vscode/src/sdk/background-notify-coordinator.ts` (CONSUMER, 6a1e69468b9d); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ACTIVATION, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.background.elm` — Elm-backed background notification consumption

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: a typed ConsumeDecision (or a fail-closed no-decision audit classification) is returned; a decode error, an offline kernel, a timeout or a response mismatch leaves the authority unarmed rather than defaulting to notify
- Differing contract dimensions: ClineMM: background-notify-authority-elm.ts is an explicit TypeScript adapter for an Elm kernel (apps/vscode/elm/background-notify-authority) that maps CommandJobState to the Elm terminal-state vocabulary, builds a Facts record 1:1 with the Elm Domain.elm, and returns a typed decision or one of the fail-closed audit classifications (decode_error, kernel_offline, no_decision, response_timeout, response_mismatch); the ELM vocabulary deliberately excludes 'never started' from a terminal state; OpenCode: no Elm (or equivalent separate pure decision kernel) exists anywhere in the pinned tree - git grep -lniE '\belm\b' packages and git grep -lniE '\.elm\b|Dependency\.elm|Platform\.worker' packages apps return no matches; delivery is done by the ordinary inbox/doorbell path plus jobs.completeBackground with a notificationID, and background-result.ts is only a render helper
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/background-result.ts` (NEGATIVE_SEARCH, e86b9d93cb4c)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/background-notify-authority-elm.ts` (POLICY_DECISION, 6df6e35ff084); `clinemm-current:apps/vscode/src/sdk/background-notify-coordinator.ts` (CONSUMER, 6a1e69468b9d); `clinemm-current:apps/vscode/src/sdk/durable-job-lifecycle-store.ts` (STATE_PERSISTENCE, 9643b75dc12f); `clinemm-current:apps/vscode/src/sdk/SdkController.ts` (ENTRYPOINT, 2ad389887040)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.continuation.cardinality` — Continuation-cardinality authority

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: exactly one settlement is accepted for an episode and any owed continuation is scheduled or refused
- Common contract dimensions: a single owner serializes execution per task/session key; settlement of an episode is an explicit, once-only host decision; stop/interrupt semantics are distinct from settlement
- Differing contract dimensions: ClineMM: an Elm completion-continuation-control kernel (Policy.elm: pure Facts -> Directive with frozen precedence P0..P8, including AlreadyCommitted and StalledNoProgress fail-closed outcomes) plus the Elm completion-authority kernel compute the completion/continuation decision before commit; completion-continuation-control-elm.ts is the TS adapter that invokes the kernel, and extension.ts:888 pins its production kernel path at activation; ClineMM claim boundary (CHP-02-C2 P0-A2): continuation-cardinality-authority.ts is a DEFAULT-OFF bounded DIAGNOSTIC CAPTURE ring (observational; it never decides) and completion-authority-elm-authority-runtime-host.ts is a diagnostic counter-dump adapter; neither is the continuation authority; OpenCode: an Effect SessionRunCoordinator serializes runs per key with doorbell/peek/poke, interrupt/awaitIdle and draining settlement windows; InteractionSettlement cancels pending forms/permissions on session delete or move
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/run-coordinator.ts` (POLICY_DECISION, f6cc4f028171); `opencode-v2.6.6:packages/core/src/session/execution.ts` (ACTIVATION, c01fcfb2ae69); `opencode-v2.6.6:packages/core/src/session/interaction-settlement.ts` (CONSUMER, be3748bcea2d)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/elm/completion-continuation-control/src/Policy.elm` (POLICY_DECISION, 73023ae90a4a); `clinemm-current:apps/vscode/elm/completion-authority/src/Authority.elm` (POLICY_DECISION, 9f5d5229c265); `clinemm-current:apps/vscode/src/sdk/completion-continuation-control-elm.ts` (CONSUMER, ca45fcd29216); `clinemm-current:apps/vscode/src/extension.ts` (ACTIVATION, 6c64d429c6ae); `clinemm-current:apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (CONSUMER, ccd43a58a91c); `clinemm-current:apps/vscode/src/sdk/continuation-cardinality-authority.ts` (STRUCTURAL, 5d5e8c5698b1)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.qualification.cq` — Continuous qualification substrate

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: stale evidence is reported as not-fresh and only the affected routes are selected for requalification
- Common contract dimensions: a change selects only the affected work for re-validation instead of re-running everything; dependency/source identity is tracked so an unchanged input can reuse a prior result
- Differing contract dimensions: ClineMM: registrations plus a freshness-status computation, an accepted-receipt index and a selective requalification selector bind evidence freshness to source identity (Factory qualification route); OpenCode: turbo.json task graph hashing (`transit` folds every workspace dependency into the hash; globalDependencies covers toolchain/CI inputs) and .github/workflows/check-test.yml SCM-affected test selection (AFFECTED, TURBO_SCM_BASE/TURBO_SCM_HEAD) select and reuse builds/tests; this is build/test-runner orchestration, not a qualification-evidence receipt bound to a selected production route; Reclassification (CHP-02-C2 W3): the C1 negative-search perimeter for this row was runtime-only (packages/core/src, hitting provider-discovery freshness); the comparable developer/CI perimeter contains a genuine partial counterpart, so the row is PARTIAL_OVERLAP rather than CLINEMM_ONLY
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:turbo.json` (POLICY_DECISION, ba7104156bb1); `opencode-v2.6.6:.github/workflows/check-test.yml` (ENTRYPOINT, f714eb076fef)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:tools/formal-verification/status/freshness-status.ts` (POLICY_DECISION, dad363eee70a); `clinemm-current:tools/formal-verification/status/selective-requalify.ts` (POLICY_DECISION, a178672ce51c); `clinemm-current:tools/formal-verification/status/registrations.ts` (REGISTRATION, 9ae99cf53520); `clinemm-current:tools/formal-verification/status/ci-qualification.ts` (ENTRYPOINT, c323c6ecd9fa); `clinemm-current:tools/formal-verification/status/accepted-receipts.index.json` (STATE_PERSISTENCE, dd433b78e593)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.sdk.freshness` — SDK artifact freshness verification

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: a witness run is qualified only when the pre-witness rebuild is fresh and the post-witness receipt still matches; otherwise the launcher refuses (STALE_OR_UNBOUND, RESOLUTION_MISMATCH, BUILD_FAILED, INPUT_CHANGED, UNSUPPORTED_ROUTE), and a raw `bun x vitest run` can never report qualified:true for the route
- Common contract dimensions: a change to source or to a workspace dependency must invalidate the reused build/test result instead of replaying a stale one; the validation step is a developer/CI entrypoint, not model- or task-controlled
- Differing contract dimensions: ClineMM: factory/scripts/sdk-artifact-freshness.ts owns the single supported route profile and produces a source-input + output identity receipt that factory/scripts/run-sdk-qualified-witness.ts re-verifies after the witness; stale/unbound artifacts are refused rather than reused; OpenCode: turbo.json folds every workspace dependency into the task hash (`transit`: a change in a dependency re-checks its dependents instead of replaying their cached result) with globalDependencies for toolchain/CI inputs, and .github/workflows/check-test.yml selects affected tests by SCM diff (TURBO_SCM_BASE/TURBO_SCM_HEAD) and runs a compiled-build job; workspace packages export their sources so tests do not wait for a dependency build; No OpenCode counterpart was found for a gate-owned qualification witness that binds source-input and output identity into a receipt and re-verifies it after the witness; its control is build/test-runner cache invalidation, not qualification-evidence identity
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:turbo.json` (POLICY_DECISION, ba7104156bb1); `opencode-v2.6.6:.github/workflows/check-test.yml` (ENTRYPOINT, f714eb076fef)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:factory/scripts/sdk-artifact-freshness.ts` (POLICY_DECISION, 40c2b5f06e74); `clinemm-current:factory/scripts/run-sdk-qualified-witness.ts` (ENTRYPOINT, a9807a795dbe)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.policy.shadow` — HEP compaction policy observation / shadow

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: observations and receipts are produced; the host observe entry point never adopts the shadow's decision, so the shadow never decides anything in production
- Common contract dimensions: ClineMM ships a DEFAULT-OFF observational compaction-policy shadow that never decides; no equivalent observational shadow of compaction policy was located on the OpenCode side
- Differing contract dimensions: ClineMM: apps/vscode/src/sdk/hep-compaction-shadow.ts (ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01) — 'observes the decision seam and NEVER decides anything'; DEFAULT OFF: the runtime is only constructed when the operator armed it, via HEP_COMPACTION_SHADOW_ENV_VAR = CLINEMM_EXPERIMENTAL_HEP_SHADOW which must be exactly '1' (resolveHepCompactionShadowMode); bounded concurrency and queue capacity (DEFAULT_HEP_COMPACTION_SHADOW_LIMITS); a disposition vocabulary and an observation identity bound to a receipt and never re-read at publication time; the feature is registered in the dogfood registry (dogfood-feature-profile.ts id 'hep-compaction-shadow', dogfood-feature-activation.ts HEP_COMPACTION_SHADOW_FEATURE_ID) and is DEFAULT-OFF there; OpenCode: no observational compaction-policy shadow / observe-only enforcement boundary located in the declared perimeter (packages/core/src/session/compaction.ts and compaction-background.ts at v2.6.6, exit 1); CLAIM BOUNDARY (carried from C2): this is observational/shadow versus enforcement separation. The availability of REQUIRED FACTS at a downstream consumer is UNKNOWN and is not promoted by the existence of a formal model; no enforcement claim is made
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/compaction.ts` (NEGATIVE_SEARCH, d9f068fc122b)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/hep-compaction-shadow.ts` (EFFECT, 76424291510c); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-profile.ts` (CONFIG_DEFAULT, fb952694d3ad); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-activation.ts` (ACTIVATION, 2f9ce83ac57d)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.semantic.navigation` — Editor-backed semantic navigation

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: a bounded, deadline-limited list of semantic locations; a denied/unavailable provider lane is a distinct status, not an empty result
- Common contract dimensions: ClineMM exposes an editor/LSP-backed semantic navigation tool; no LSP/semantic-navigation tool was located on the OpenCode side
- Differing contract dimensions: ClineMM: `code_intelligence` (apps/vscode/src/sdk/code-intelligence-tool.ts) runs definition/references/hover through VS Code provider commands (vscode.executeDefinitionProvider / executeReferenceProvider) under CODE_INTELLIGENCE_DEADLINE_MS 5 000, CODE_INTELLIGENCE_MAX_LOCATIONS 50, CODE_INTELLIGENCE_MAX_OUTPUT_BYTES 8 KiB and CODE_INTELLIGENCE_MAX_HOVER_CHARS 2 048; the read decision is allowed/denied/unavailable with a containment branch; it is registered into the runtime by apps/vscode/src/sdk/vscode-runtime-builder.ts (createCodeIntelligenceTool), so it is a HOST tool rather than an SDK-default tool; OpenCode: no LSP client or semantic symbol/definition tool located in the declared perimeter. OpenCode carries an LSP CONFIG schema (packages/schema/src/config/lsp.ts consumed from packages/core/src/config/normalize.ts) and an lsp-event schema, but no model-facing semantic-navigation tool was located in packages/core/src, and no packages/lsp package exists at v2.6.6; Scope honesty: source-qualified absence in the declared perimeter (the packages/core/src tool + config surface); uninspected LSP wiring elsewhere is not claimed absent
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/tool/runtime.ts` (NEGATIVE_SEARCH, 7e3920a80639)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/vscode-runtime-builder.ts` (REGISTRATION, 43381b55bc2a); `clinemm-current:apps/vscode/src/sdk/code-intelligence-tool.ts` (EFFECT, 4c5b2ea074ad)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.resource.admission` — Resource admission control

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: work beyond the envelope is refused; model/provider requests, cache usage and cost are reported separately from useful work
- Common contract dimensions: admission of model work is bounded by a host-owned limit, not by the model; token/cache usage and cost accounting are separated from the admission decision; operator configuration governs the bound rather than in-task input
- Differing contract dimensions: ClineMM: operator resource limits are read only from the operator process environment (nothing in a task, prompt or model response can supply or raise them); the DEFAULT RESOURCE POLICY AMENDMENT (PRAA-01) makes the logical-request dimension DEFAULT ON with a canonical production-wide default (DEFAULT_MAX_LOGICAL_REQUESTS, 512 logical requests per task) at the VS Code host policy boundary, and an explicit override including zero still wins; the physical-attempt and elapsed-time dimensions remain OPTIONAL and operator-declared; ClineMM scope boundary (CHP-02-C2 W3): the additive delegated grant (autonomous-execution-resource-grant, AER-02) is a dogfood-profile default (DOGFOOD_DEFAULT_ON_QUALIFIED) and grants nothing at all without operator-declared limits — a profile never supplies or raises a ceiling; OpenCode: a UsageLimits layer node plus packages/ai cost and cache-policy modules account for provider usage and caching; their admission bound is not the same operator-owned task envelope
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/instance.ts` (ACTIVATION, 2dfe424b6039); `opencode-v2.6.6:packages/ai/src/cost.ts` (CONSUMER, 8e7d5b7f4916); `opencode-v2.6.6:packages/ai/src/cache-policy.ts` (POLICY_DECISION, 8ca0ad0177f0)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/operator-resource-limits.ts` (POLICY_DECISION, 9cd8b28ebf93); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-activation.ts` (ACTIVATION, 2f9ce83ac57d); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-profile.ts` (REGISTRATION, fb952694d3ad)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `cm.verification.verifiedexecution` — Verified Execution: host-verifiable engineering qualification requirement

- Comparison: **CLINEMM_ONLY** · Intent: **KEEP**
- Operator value: a mandatory obligation is qualified only by a host-verified executable check result recorded as qualification evidence; enabling the requirement never authorizes a model attestation, and a mandatory obligation that cannot be provisioned refuses activation instead of silently downgrading mandatory work into no work
- Differing contract dimensions: ClineMM: TWL activation-policy.ts resolves the executable-qualification mandate (TWL_QUALIFICATION_EXECUTABLE_REQUIRED vs NONE, provenance operator_requirement / host_task_authorization / legacy_default) with an explicit operator override (CLINEMM_TWL_EXECUTABLE_QUALIFICATION) winning over the profile default; the dogfood feature registry classifies twl-executable-qualification DOGFOOD_DEFAULT_ON_QUALIFIED (dogfoodDefault true, stableDefault false); executable-qualification-predicate.ts and executable-qualification-consumer.ts provision and consume the check; committed-subject-qualification.ts remains the absolute validator; OpenCode: no host-verifiable engineering qualification requirement and no model-attestation/executable-evidence split were found in the declared perimeter - a turn ends when the model and its tools end
- OpenCode evidence: ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/session/execution.ts` (NEGATIVE_SEARCH, c01fcfb2ae69)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` (POLICY_DECISION, d08a3a63057a); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/executable-qualification-predicate.ts` (CONSUMER, ec726a02faf1); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/executable-qualification-consumer.ts` (CONSUMER, a1f8bf6389da); `clinemm-current:apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts` (POLICY_DECISION, 2022958ca65a); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-profile.ts` (REGISTRATION, fb952694d3ad); `clinemm-current:apps/vscode/src/sdk/dogfood-feature-activation.ts` (ACTIVATION, 2f9ce83ac57d)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

## `provider.discovery` — Endpoint model-list discovery

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the configured provider gains selectable models that were not in the shipped catalogue; an omitted capability or limit field is not carried through as unknown - it becomes an inferred default (or a catalogue value) that the model-selection and request path then reads, so an omitted field is a default assumption rather than a detected capability
- Common contract dimensions: both let a configured provider publish its model list from the endpoint instead of relying only on a shipped catalogue; both keep three layers distinct: the raw endpoint payload (genuinely unreported where the endpoint omits a field), a catalogue/normalization layer that infers or defaults capability fields, and the effective model-selection/request behaviour that reads the defaulted value; both must have at least one model (manual or discovered) before the provider is usable
- Differing contract dimensions: OpenCode: a configured provider declares discovery (format openai|openrouter|litellm and an optional path under the host of settings.baseURL); plugin/provider/discovery.ts pages the list (maxPages 50) and maps gateway-reported limits, modalities, tools, reasoning, efforts and cost; the effective model editor then applies fallbacks per field - capabilities.tools = item.tools ?? known catalogue value ?? true, applied input modalities = [text, ...reported non-text] else (known catalogue inputs for an openai-compatible package, else [text]), limit/time/status seeded from the known catalogue entry (models.dev) and overridden only by reported context/input/output, reasoning/variants resolved from item.reasoning ?? item.efforts ?? known variants; provider and config overrides can change the outcome, so the effective entry is a composed default rather than a strict reflection of what the endpoint reported; plugins/provider/litellm.ts owns LiteLLM's /v1/model/info shape; owned gateways (bifrost, kong, litellm, portkey) discover in their own plugins; ClineMM: a provider collection carries modelsSourceUrl; provider-defaults fetches it live (Ollama /api/tags, LM Studio /v1/models, LiteLLM /v1/model/info) and buildModelFromPrivateSource constructs each private-source model with capabilities streaming+tools unconditionally included and images/prompt-cache/reasoning included only when the corresponding source boolean is true (an explicit boolean capability projection, not an unreported-equals-unknown pass); apps/vscode/src/sdk/model-catalog/shape-adapter.ts normalizes the LiteLLM /model/info shape and falls back to openAiModelInfoSafeDefaults (contextWindow 128000, maxTokens -1, supportsImages true, supportsPromptCache false, inputPrice 0, outputPrice 0) for missing prices/limits/support fields and capability/modality projections, so a zero price or a defaulted limit is a placeholder and not a measured or detected fact; local-provider-service rejects a provider with neither a manual model nor a modelsSourceUrl
- OpenCode evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/schema/src/config/provider.ts` (CONFIG_DEFAULT, 92a2093bae30); `opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts` (EFFECT, bd74338bf2a2); `opencode-v2.6.6:packages/core/src/plugin/provider/litellm.ts` (EFFECT, e23dfe58e275)
- ClineMM evidence: REACHABLE_GATED / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm-current:sdk/packages/llms/src/providers/builtins.ts` (CONFIG_DEFAULT, bc2dc4b332e1); `clinemm-current:sdk/packages/core/src/services/llms/provider-defaults.ts` (EFFECT, 402c3d39c8a4); `clinemm-current:sdk/packages/core/src/services/providers/local-provider-service.ts` (POLICY_DECISION, d4fbc63ae83b); `clinemm-current:apps/vscode/src/sdk/model-catalog/shape-adapter.ts` (CONSUMER, dd48f29cd4ab)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

