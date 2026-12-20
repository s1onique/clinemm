# ACT-CLINEMM-CHP-02-C4 — operator decision summary

Scope: static, pin-bound source comparison of provider/model and inference-control contracts.
No product change, no provider request, no login, no paid trial. All claims are source-bound
(STATIC_PRODUCTION_PATH). A configured setting is never evidence of a cache hit, a cost or a quality difference.

## Common inference functionality (both harnesses)

1. Catalogue derived from models.dev metadata merged with harness facts; provider/model id resolution
   into limits, capabilities and protocol family (provider.catalog).
2. First-class custom endpoints/gateways: base URL, headers, model id, per-provider/model settings and
   request overlays consumed by the request builder (provider.custom).
3. Local/self-hosted routes that attach to an already-running server; neither harness provisions an engine (provider.local).
4. Credential stores with API-key and OAuth shapes and a refresh path, scoped per provider (provider.auth).
5. Session-level provider/model selection with an explicit in-flight change policy (provider.switch).
6. Reasoning controls validated against model-declared capability and mapped into the request shape (provider.reasoning).
7. Prompt-cache policy that distinguishes inline breakpoints from request-level TTL, with cache usage read back (provider.cache).
8. Usage normalization with reasoning separated from visible output and a per-model pricing source (provider.usage).
9. Endpoint model-list discovery for configured gateways (provider.discovery — new ID).

## Material differences (what an operator would notice)

- provider.warming: OpenCode has a working keep-alive warming plugin (top-level `warming`, per
  provider/model `settings.cache.warming`, interval auto = 90% of cache.ttl else 4 min, duration
  default 30 min, stop on cache miss, skips child sessions, defers while a request is in flight,
  disabled by default). ClineMM has no warming service in the declared scope. => OPENCODE_ONLY/ADOPT.
- provider.catalog: OpenCode refreshes models.dev at runtime into a KV cache over a bundled snapshot
  with a configurable provider activation (auto/enabled/disabled); ClineMM generates its catalogue at
  build time (version-stamped) with a live fetch path and a provider-key mapping layer plus explicit
  image-output filtering and alias canonicalization.
- provider.reasoning: OpenCode models reasoning as named variants per model (effort list / toggle /
  budget) and keeps the prompt cache stable by lowering per-message effort markers; ClineMM maps a
  single effort/budget/thinking config into the gateway shape, snapping unsupported efforts and
  distinguishing an explicit `None` from a derived disable.
- provider.usage: OpenCode enforces usage invariants on a typed Usage class and estimates cost from
  models.dev v2 prices with conditional overrides/multipliers; ClineMM records availability classes
  (CAPTURE_DISABLED / NO_EVENTS / PROVIDER_UNAVAILABLE / PARTIAL / AVAILABLE) for cache evidence with
  a DEFAULT-OFF numeric capture and a per-provider usage-cost display flag.
- provider.auth: OpenCode's credential store is SQLite-backed with a cross-process single-flight
  refresh; ClineMM's is a file-backed settings store with an OAuth handler registry and a legacy migration.
- provider.local: ClineMM ships explicit local-server entries (ollama family, lmstudio modelsSourceUrl)
  and live local model-source fetching; OpenCode reaches a local server as a configured provider with
  baseURL + discovery (no dedicated native local-engine module located — UNKNOWN, not absent).

## Adoption leads (source-bound; NOT implemented in this ACT)

1. provider.warming — ADOPT: a keep-alive warming service gated by config, with interval auto derived
   from the model's cache TTL, a duration window, a cache-miss stop and an in-flight deferral.
   Integration seam: provider/session request lifecycle around the compile/serialize boundary +
   a config field on the provider/model settings (ClineMM: sdk/packages/llms/src/providers/config.ts
   Reasoning/Endpoint config family plus the session request path). Operator benefit: a paused session
   does not pay a cold prompt cache. Cost boundary: each ping is a real request.
2. provider.discovery — ADAPT/ADOPT for heterogeneous gateways: format-aware model discovery
   (openai/openrouter/litellm) is partially present in ClineMM via modelsSourceUrl; OpenCode's explicit
   per-provider discovery declaration closes the manual-config gap. Applicable to custom/self-hosted routes.
3. provider.reasoning — ADAPT: named per-model reasoning variants (effort/toggle/budget) as a selectable
   contract, instead of a free-form effort field, would reduce misconfiguration on heterogeneous models.

## Restrictions and honest limits on local/custom/hosted routes

- Protocol compatibility is NOT model-specific correctness: tool-call parsing, reasoning field handling,
  streaming and multimodal support were not exercised on any endpoint.
- Hosted services, connected accounts, reachable endpoints and quotas are NOT established by code.
- No live qualification occurred; no credential was read; no inference was performed.
- Local routes attach to a running server in both harnesses; neither starts or supervises a model engine.
