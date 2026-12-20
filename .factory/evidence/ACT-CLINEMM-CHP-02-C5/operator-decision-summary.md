# Operator decision summary — C5 Tools, editing and context

Evidence class for every claim below: STATIC_PRODUCTION_PATH at the pinned commits. No live tool
execution, no upstream execution, no benchmark, no economic measurement.

## 1. W0 C4 corrections (already applied in the catalogue)

- **P0-C4** `provider.discovery`: the claim that both harnesses keep endpoint-unreported capabilities
  UNKNOWN was contradicted. OpenCode `discovery.ts` defaults `tools` to `true` (`item.tools ?? known ??
  true`) and modalities to `["text"]`; ClineMM `provider-defaults.ts` seeds `["streaming","tools"]`
  unconditionally and `shape-adapter.ts` falls back to `openAiModelInfoSafeDefaults` (maxTokens -1,
  contextWindow 128000, supportsImages true, supportsPromptCache false, prices 0). Disposition
  corrected to `CHP02C5_CORRECTED_DISCOVERY_DEFAULTS_NOT_PRESERVED_UNKNOWN`.
- **P1-C4** `provider.local`: OpenCode ships native local-provider modules
  (`provider/{local,ollama,lmstudio,vllm}.ts`, registered via `provider.ts` → `internal.ts`) that poll
  a running server (30s, per-endpoint semaphore, 15s timeout, last-good inventory retained, reload on
  config/model switch) with `tools = reported ?? false`. ClineMM has equivalent ollama/lmstudio
  `modelsSourceUrl` builtins and `local-provider-service.ts` requires manual model or modelsSourceUrl.
  Neither provisions or supervises the engine. Stale reopen removed; disposition
  `CHP02C5_CORRECTED_NATIVE_LOCAL_PROVIDER_MODULES_REGISTERED_IN_OPENCODE`.
- **Warming** `provider.warming.observableResult` narrowed to a config-gated retention attempt; warming
  requests may themselves cost resources; no economic result measured.

## 2. ClineMM advantages / distinct semantics (keep)

- `cm.semantic.navigation` — LSP-backed `code_intelligence` host tool (definition/references/hover)
  registered by `vscode-runtime-builder.ts`; OpenCode has no model-facing semantic tool.
- `cm.policy.shadow` — HEP compaction-policy shadow observer (DEFAULT-OFF, observational, non-enforcing);
  no genuine OpenCode equivalent in the perimeter.
- ClineMM `ask_question` + explicit `submit_and_exit` split for human interaction.
- `editor` optional `expected_revision` revision guard (narrow, not universal).

## 3. OpenCode advantages / adoption candidates (ADOPT / ADAPT)

- **tool.glob** (ADOPT) — first-class model-facing glob with `bounded()` limit+1 truncation signal;
  ClineMM only has content search (`search_codebase`).
- **tool.formatters** (ADAPT) — configured/builtin post-write formatter registry
  (`formatter.ts` + `config/plugin/formatter.ts` + `formatter/builtins.ts`); ClineMM has no harness-owned
  formatter registry (only VS Code host auto-format).
- **tool.browser** (ADAPT) — `opencode.browser` plugin with session-scoped browser tools; ClineMM has no
  model-facing browser tool (Playwright only in dev debug-harness).
- **tool.codemode** (ADAPT) — typed composable tool interface (`durable`/`idempotent` descriptors,
  permission authority stays on underlying tools); no ClineMM equivalent.
- **context.compaction.background** (ADAPT) — OpenCode has an in-session background summarizer arm and
  promote path (RESERVED reserve); ClineMM has no background compaction summary in the perimeter.

## 4. Honest limits

- `retrieval quality`, `safety effectiveness` and `economic outcome` are NOT claimed anywhere.
- 16 rows remain PARTIAL_OVERLAP with explicit reopens (see counts-and-unknowns.md); no forced parity
  and no ClineMM-superiority quota.
- Negative searches bound ONLY the roots actually searched at the pins; UNKNOWN never means ABSENT.
