# ACT-CLINEMM-DHP-02-C3 — shared source-chain map (cohort C)

Pins (frozen; no advance):

| Side | Commit | Tree |
|---|---|---|
| DSH | 9e7a0955611d0ce6ad198b8b750cbb90ee1d120b | 50ec9a28326696d59225d524c65c8470f795f14d |
| ClineMM | f53b976a1c92ebdb8b5c46627863230267dfefa2 | 106c808d43845e331a75b7d0e705dd6e63db909b |

DSH profile scope: component-level at the shipped headless composition (base + headless).
web-app-only components (file/session references, ui surfaces) are scoped to `web-app`
explicitly in the row that needs them (`context.references`). The experimental
`session-search` layer is opt-in and is recorded with profile null and a limitation.

## Chain 1 — provider registry -> route selection -> request preparation (cohort C1)

DSH:
  bundle base containment (bundle/base/cordis.patch.yml, llm + llm-deepseek-api-key + llm-pi-ai)
    -> LlmRuntime adapter registry (packages/llm/llm/src/index.ts: registerAdapter/listProviders/listModels/resolveModelInfo/prepareCall)
    -> native Messages adapter (packages/llm/llm-deepseek: config baseURL/thinking/reasoningEffort, models advisory catalogue, listing GET {origin}/models, auth-headers)
    -> credential-gated key provider (packages/llm/llm-deepseek-api-key, packages/credentials/credentials: reference-based credential resolution per operation, authorize by destination)
    -> configurable pi-ai routes (packages/llm/llm-pi-ai: config apiKeyEnv/credentialRef, registry registration, catalog CACHE_CONTROL_FORMATS / PROMPT_CACHE_KEY_MODES / THINKING_LEVELS, discovery LISTABLE_PROTOCOLS + 4 MiB cap, prefix-binding for signed thinking)
    -> selection and route binding (packages/core/agent/src/model-selection.ts, agent/src/types.ts requestHeader/switchedHeader, agent-default-model, llm/src/call-config.ts)

ClineMM:
  settings/controller surface (apps/vscode/src/core/controller/models/*)
    -> ConfiguredProviderRegistry (sdk/packages/core/src/services/llms/configured-provider-registry.ts)
    -> provider settings schema (provider-settings.ts: client types, auth fields, reasoning settings with default sentinel)
    -> built-in manifests (provider-defaults.ts, seeded from bundled model collections)
    -> runtime construction (handler-factory.ts, runtime-registry.ts)
    -> selection commit and slot normalization (commitModelSelection.ts, providerSwitchNormalization.ts)
    -> discovery handlers (refreshOpenAiModels.ts GET {baseUrl}/models, getOllamaModels.ts GET {baseUrl}/api/tags, getLmStudioModels.ts)

## Chain 2 — request construction -> usage receipt -> accounting/diagnostics (cohort C2)

DSH:
  adapter request construction (llm-pi-ai prefix-binding; llm-deepseek auth-headers)
    -> provider attempt / response
    -> token-meter (usage-projection disjoint buckets uncachedInput/output/cacheRead/cacheWrite, pressure = input+cacheRead+cacheWrite)
    -> ContextPressureProjection (reported last prompt vs projected next prompt, heuristic delta, non-atomic last-wins)
    -> estimate (fixed CHARS_PER_TOKEN=4) and measurement baseline none|estimated|usage
    -> no provider-request capture/export contract located (bounded negative, nearest: experimental inspector network observation store)

ClineMM:
  provider request capture writer (sdk/packages/llms/src/providers/provider-request-capture.ts)
    -> capture export (apps/vscode/src/sdk/provider-request-capture-export.ts: allowlisted metadata, raw payload excluded, session/task identity match, MAX_RECORDS 500, AG-04 provenance carrier validation)
    -> cache-economics export (availability classes AVAILABLE|CAPTURE_DISABLED|NO_EVENTS|PROVIDER_UNAVAILABLE|LIVE_UNOBSERVABLE|PARTIAL)
    -> cache usage evidence source (receipt identity, duplicate conservation)
    -> request-shape fingerprint (apps/vscode/src/sdk/model-catalog/fingerprint.ts)
    -> usage accounting (sdk/packages/core/src/services/usage.ts session accumulator; getCurrentContextSize normalises input as prompt size incl. cache)
    -> token accounting probe (observability/pck-cache-latency/token-accounting.ts)

## Chain 3 — context admission -> projection -> compaction/spill -> request (cohort C3)

DSH:
  instructions (packages/context/agent-instructions: baseline before first request + digest for change detection)
  attachments (packages/attachment/attachment: validate-then-commit; attachment-local normalise/compress composed in base; projection for text-only routes)
  references (packages/context/file-reference grammar, file-reference-local search, session-reference dsh-session: URI + spill promotion) [web-app]
  committed source surface (Session log / provider-visible messages)
  -> token-meter pressure (chain 2)
  -> compaction (packages/compaction/compaction service; compaction-basic thresholdRatio/headroomTokens/retainRatio, per-provider/model policy, region selection with durable compaction/start..end, summarizer COMPACTION_INSTRUCTION)
  -> compaction triggers: agent loop step boundary (packages/core/agent-loop/src/agent.ts) and idle maintenance task (runMaintenance) for manual /compact; NOT background/concurrent
  -> compaction-image-offload placeholder policy
  -> spill (packages/spill: spill store saveText full + opaque locator + retrievalHint; spill-local private 0700/0600 with cleanupPeriodDays sweep; spill-policy maxInlineTokens, head/tail retain, GAP, notice, keeps inline on save failure)
  -> replay-safe tool-result pruner
  -> search (base session-query-sqlite; optional experimental session-search tool-session-query, workspace-scoped) [opt-in layer]

ClineMM:
  instructions (sdk/packages/core/src/extensions/config/user-instruction-service.ts + instruction-document-provenance.ts consumed-content digest, workspace-relative identity)
  mentions/references (services/workspace/mention-enricher.ts, apps/vscode/src/shared/context-mentions.ts: bounded inline enrichment with maxFiles/maxFileBytes/maxTotalBytes)
  media (session/services/message-builder.ts media split + attached-image placeholder; persisted-tool-result-content.ts)
  -> canonical transcript + compaction sidecar (session/models/session-compaction.ts) — manual /compact (sdk-compaction-coordinator.ts refuses during running turn, runs in session rebuild mutex; sdk-compaction.ts prepare turn)
  -> automatic compaction strategies (extensions/context/basic-compaction.ts, agentic-compaction.ts)
  -> HEP shadow observation (apps/vscode/src/sdk/hep-compaction-shadow.ts: default-off env flag, observe-only, no adopt capability)
  -> pre-compaction checkpoint (precompaction-knowledge-checkpoint/{runtime,publication-gate,closed-vocabulary}, knowledge-checkpoint-probe/checkpoint-projection) + frozen fact-authority contract (.factory/acts/ACT-CLINEMM-VTK-CFP-01/CFP-FORMAL-CONTRACT.md, FACT-AUTHORITY-INVENTORY.json)
  -> tool result representation (session/services/tool-result-cache.ts: session-owned volatile cache, cline:// URI, 16 MiB, idle LRU eviction; message-builder recovery notice; retrieval via read_files only)
  -> session history search (session/search/session-history-search.ts: FTS5, bm25, bounded indexed length)

## Facts that stay authoritative vs model-visible (summary)

- DSH: the session log is authoritative; compaction replaces a selected region under a durable
  boundary; the spill store keeps the full text durably while the inline context keeps a preview
  plus locator; pressure display and billing are distinct projections.
- ClineMM: the canonical transcript and compaction sidecar are separate authorities; the manual
  compaction path does not replace the canonical transcript; the tool-result cache is volatile
  (lost on session end/eviction), so a cline:// recovery address is not durable evidence; the
  fact-authority contract covers mechanism-retained fact classes while narrative summary prose is
  explicitly unregistered.
