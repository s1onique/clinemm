# ACT-CLINEMM-CHP-02-C4 — canonical before/after counts, coverage delta, reopens

## Canonical catalogue counts (computed from factory/inventories/harness-parity/capabilities.json)

| state | CHP-02-C3 baseline | after CHP-02-C4 | delta |
|---|---|---|---|
| total IDs | 96 | 97 | +1 (provider.discovery) |
| comparison UNQUALIFIED | 67 | 58 | -9 |
| comparison PARTIAL_OVERLAP | 24 | 33 | +9 |
| comparison CLINEMM_ONLY | 4 | 4 | 0 |
| comparison OPENCODE_ONLY | 1 | 2 | +1 (provider.warming) |
| intent UNREVIEWED | 66 | 57 | -9 |
| intent KEEP | 29 | 38 | +9 |
| intent ADOPT | 1 | 2 | +1 (provider.warming) |

Note: the nine admitted provider.* rows moved from UNQUALIFIED/UNREVIEWED to PARTIAL_OVERLAP
(eight KEEP) and OPENCODE_ONLY/ADOPT (provider.warming). The new provider.discovery row enters
as PARTIAL_OVERLAP/KEEP. All other 87 rows are byte-unchanged.

## Coverage rows

providers.clinemm, providers.opencode, economics.clinemm, economics.opencode notes extended with
CHP-02-C4 examined surfaces; all four remain PARTIAL (content review incomplete: hosted services,
account/quota behaviour and per-model endpoint mapping are not established by code).
No coverage row changed status; no new row added.

## Unresolved dimensions and exact reopen

1. provider.local (OpenCode): a dedicated native local-engine vendor module was NOT located in
   packages/ai/src/providers; the bundled models.dev snapshot is not a provider integration.
   REOPEN: resolve whether an OpenCode local-server route beyond configured baseURL+discovery exists
   (search packages/ai-rs/crates/opencode-ai/src/providers for local engine entries) before any
   claim of local-engine parity.
2. provider.custom (ClineMM): ProviderSource "file"|"discovery" is declared in catalog/types.ts but
   no production consumer was located in this pass. REOPEN: locate the consumer or record DECLARED_ONLY.
3. provider.cache (both): configured cache policy is NOT a cache hit or a saving; actual hit rate
   and cost require CHP-03 measurement with an operator-approved live environment.
4. provider.usage (both): reported/derived/estimated cost provenance is source-qualified only;
   no invoiced cost observed. Missing-price handling beyond the inspected seams stays UNKNOWN.
5. provider.auth (both): live credential/refresh behaviour, error/disconnect paths and provider/session
   binding at runtime are NOT verified (no credential read, no provider login per ACT).
6. provider.warming (ClineMM): absence is bounded to sdk/packages, apps/vscode/src, apps/cli/src at
   clinemm-current only; other roots and other pins not searched.
7. C3 scoped reopens carried unchanged (not worked here): session.automation dispatch (ClineMM CLI
   schedule only), session.remote inbound session access (SSH environments only), exact VS Code
   subagent capability gate.
