# ACT-CLINEMM-CHP-02-C4 — nine-row provider/model cohort and new-ID lineage

Admitted rows (existing provider.* IDs): provider.catalog, provider.custom, provider.local,
provider.auth, provider.switch, provider.reasoning, provider.cache, provider.usage, provider.warming.
All nine were compared at the pins (no pin advance). Evidence grade: STATIC_PRODUCTION_PATH on both
sides for every row; no execution, no live request, no paid trial, no credential read.

| ID | comparison | intent | ClineMM | OpenCode |
|---|---|---|---|---|
| provider.catalog | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (5 anchors) | REACHABLE_DEFAULT (3) |
| provider.custom | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (4) | REACHABLE_DEFAULT (4) |
| provider.local | PARTIAL_OVERLAP | KEEP | REACHABLE_GATED (3) | REACHABLE_GATED (4) |
| provider.auth | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (3) | REACHABLE_DEFAULT (3) |
| provider.switch | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (2) | REACHABLE_DEFAULT (3) |
| provider.reasoning | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (3) | REACHABLE_DEFAULT (3) |
| provider.cache | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (5) | REACHABLE_DEFAULT (3) |
| provider.usage | PARTIAL_OVERLAP | KEEP | REACHABLE_DEFAULT (4) | REACHABLE_DEFAULT (3) |
| provider.warming | OPENCODE_ONLY | ADOPT | ABSENT_WITHIN_DECLARED_SCOPE (1 negative anchor) | REACHABLE_GATED (3) |

## New in-domain ID (1)

- `provider.discovery` — "Endpoint model-list discovery". PARTIAL_OVERLAP / KEEP. Lineage: new in
  ACT-CLINEMM-CHP-02-C4 from the provider.* cohort's in-domain discovery pass; NOT a split, merge or
  rename of an existing id. Distinct operator/agent contract: a configured gateway or local server
  publishes its own model list and the harness materializes selectable models from it (as opposed to
  the shipped catalogue in provider.catalog). Bilateral implementation anchors: OpenCode
  plugin/provider/discovery.ts + litellm.ts + config/provider.ts Discovery; ClineMM provider-defaults
  modelsSourceUrl live fetch + shape-adapter LiteLLM shape + local-provider-service requirement.

## Mechanisms discovered but NOT promoted to new IDs (folded into existing rows)

- model variants (OpenCode variant.ts  + providerID/modelID#variant) -> sub-dimension of provider.reasoning
  and provider.switch; ClineMM expresses effort/budget per model rather than named variants.
- gateway model-list discovery -> promoted (provider.discovery) because it is a separate operator contract.
- reasoning/effort update markers preserving prompt cache (effort-updates.ts) -> provider.reasoning x provider.cache.
- ClineMM model-source prewarm of the hub daemon -> not prompt-cache warming; excluded from provider.warming.
- per-model pricing override/multiplier (cost.ts) -> provider.usage.

## Linked existing rows (NOT requalified here)

- cm.capture.provider (provider request capture), cm.resource.admission (operator resource limits),
  policy.provider (provider/config scoping), context compaction rows, economics.* rows. They are
  referenced as links only; their comparison state, intent and disposition were not changed by C4.

## Cross-cohort conservation

All 96 pre-existing IDs preserved with their prior comparison/intent except the nine admitted rows
plus zero unintended edits. Adds 1 ID -> 97 canonical IDs.
