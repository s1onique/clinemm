# ACT-CLINEMM-CCC-01-C3 — CUSTODY

ACT_ID: ACT-CLINEMM-CCC-01-C3-REAL-AGENT-AND-PROVIDER-WIRE-QUALIFICATION-01
Date: 2026-12-23

## Entry custody (observed)
- ENTRY_HEAD: `b10f14da5cd4580f21bfbf31927b9d627c0778bc`
- ENTRY_TREE: `4a7639c1698466d5f73ae54003f3c17d24276352`
- Branch: `main`; remote `origin git@github.com:s1onique/clinemm.git`
- `git status --short` at entry: clean (no tracked/staged dirt).
- Worktrees: main + 3 prunable detached temp worktrees (`/private/tmp/acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`). Not touched (preserved).
- Protected stash: `stash@{0}: On main: SEP01-baseline-vscode` — PRESERVED (not touched).
- No history rewrite, no push, no merge, no deploy, no other checkout.

## Tool versions (observed)
- bun `1.3.14` (`/opt/homebrew/bin/bun`)
- node `v26.0.0`
- git `2.54.0`

## Predecessor custody (observed in this checkout)
- C2 subject `aec3a88a75c7c280f6b1d96577a749ada6e55904` — commit present.
- C2 final `e9d6a91a919ec6f9f6b2d86b185002805fbc8ed7` — commit present.
- C1 local ancestry `f633cd15e → ed22b5371 → 65893ed1b` — all present as commits.
- C2 evidence manifest: `shasum -a 256 -c SHA256SUMS` → 9/9 OK.
- C1 evidence manifest: `shasum -a 256 -c SHA256SUMS` → 13/13 OK.
- Neither frozen evidence bundle was edited. (C3 writes only its own evidence dir.)

## Load-bearing source anchors (observed at ENTRY)
- Accepted C1 repair: `apps/vscode/src/sdk/initial-message-sanitizer.ts:190-200`
  (`spanIsValidInOrderPairing` guard) — PRESERVED, unmodified (PRODUCTION_DELTA=NONE).
- Provider transport injection seam: `config.providerConfig.fetch`, spread by
  `resolveConnectionProviderConfig` (`sdk/packages/core/src/services/llms/handler-factory.ts:188-201`)
  and forwarded as `createGateway({fetch})` + `providerConfigs[].fetch` (`handler-factory.ts:236-257`).
- Host → agent config forwarding of `providerConfig`: `sdk/packages/core/src/runtime/host/local-runtime-host.ts:1886`
  (agentConfig literal) → `createAgentInstance(agentConfig)` at `:2147`.
- Host default agent = real `SessionRuntime`: `local-runtime-host.ts:548` (`(config) => new SessionRuntime(config)`),
  imported from source at `local-runtime-host.ts:174`.
- Real model resolution: `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts:1933,2007,2050`
  (`createAgentModelFromConfig`, `createAgentRuntimeConfig`, real `createAgentRuntime`).
- Real resume loader: `apps/vscode/src/sdk/sdk-session-history-loader.ts` (calls
  `sanitizeInitialMessagesForSessionStart` — the C1 guard).
