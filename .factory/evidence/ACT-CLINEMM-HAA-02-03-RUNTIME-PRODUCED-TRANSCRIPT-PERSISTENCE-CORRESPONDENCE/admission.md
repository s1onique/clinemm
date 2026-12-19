# ACT-CLINEMM-HAA-02-03 — Admission and custody (W0)

## Repository identity
- Checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` (Git root = same)
- Branch: `main`
- Origin: `git@github.com:s1onique/clinemm.git` (sanitized: `s1onique/clinemm`)
- ENTRY_HEAD: `93142c7998e8a8ab670dc93cbc27f047d58855fc`
- ENTRY_TREE: `f05c39b91aa2008699c4e477b8d2103040cd5775`
- Entry working tree: clean tracked tree (no staged or unstaged tracked dirt); an untracked exempt file was NOT present before the witness; only the ACT-owned test file was added by this ACT.
- Active Git operation: none. Foreign worktrees: none at entry (single worktree). Protected stashes: none (`git stash list` empty). Left untouched.

## Predecessor custody
- HAA-02-02 evidence root `.factory/evidence/ACT-CLINEMM-HAA-02-02-PERSISTED-TRANSCRIPT-READBACK-CORRESPONDENCE/` was verified at W0 as intact (13 files + `SHA256SUMS`) and was treated read-only. See `raw/06-predecessor-custody.txt` for the post-run verification.
- No historical objects were fetched, recreated or backfilled. HAA-02-02 delivery identities are comparison anchors only.

## Authorization / scope constraints
- One inert, isolated production-seam witness; test-only. No production code, persisted schema, configuration, default, public API/protocol, telemetry, formal kernel or dependency changed. No deployment, release, VSIX, push, paid model call, or real operation.
- The witness must not execute a shell command, dispatch a tool, contact a provider, perform real file modification, or enable execution/continuation/retry. It uses a scripted inert model (`AgentModel`) and disposable isolated temp storage.

## Artifact freshness prerequisites (SDK-AFV)
- The selected route is the `sdk/packages/core` unit-test suite. `sdk/packages/core/vitest.config.ts` aliases `@cline/agents`, `@cline/llms`, `@cline/shared` to their **source** entrypoints (`../{agents,llms,shared}/src/...`). The witness therefore consumed **no compiled `dist` artifacts**; the route is source-direct.
- Consequently SDK-AFV compiled-artifact freshness is **not applicable / not consumed** on this route; no freshness receipt was produced or required. No AFV production change was made.
- The parent `apps/vscode` route (which consumes compiled `@cline/core`/SDK `dist`) was **not executed** in this session; compiled-artifact provenance for that route was not established, so its results are not claimed as source-qualified here. Parent HAA-02-02 evidence remains the authoritative readback/projection witness.

## Test-route selection rationale
- `FileSessionService`, `LocalRuntimeHost`, `SessionRuntime` and `createAgentRuntime` are all resolved source-direct in `sdk/packages/core`, so the decisive producer/trigger/writer/reader boundaries are exercised against current source without compiled-artifact provenance risk.
- Peripheral substitution (explicit): the `AgentModel` transport is a scripted inert model; `@cline/llms` `createGateway` construction is stubbed (same pattern as the incumbent `model-behavior-live-event-coverage01.chain.test.ts`) because the production runtime imports it at module scope. The decisive producer (`SessionRuntime`/`AgentRuntime`), persistence trigger (`LocalRuntimeHost`), writer (`FileSessionService`) and reader (`LocalRuntimeHost.readSessionMessages`) are all REAL.
