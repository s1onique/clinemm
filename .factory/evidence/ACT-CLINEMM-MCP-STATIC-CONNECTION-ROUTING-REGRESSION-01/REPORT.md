# ACT-CLINEMM-MCP-STATIC-CONNECTION-ROUTING-REGRESSION-01

## Disposition
D2 — isolated source repair and focused qualification complete; canonical checkout delivery/ledger settlement and live Hindsight observation remain open. No install or VSIX build was performed.

## Exact subject
- Repository: git@github.com:s1onique/clinemm.git
- Canonical root: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
- Branch: main
- ENTRY_HEAD: 5b153d716c034178742103bf7fbf65e8565efeb3
- ENTRY_TREE: a676783597ec58ca37f262732256b0d15b43a5a1
- Historical anchor also inspected: 2767b0f3797b2278df961dd3edd9eeefcbe8f62c; identical defective branch in Git source. Installed bytes were not independently examined.
- ENTRY/FINAL canonical checkout: clean; no commit, push, stash, worktree or ledger mutation. Canonical checkout is read-only in this execution environment.
- Test subject: isolated source archive of ENTRY_HEAD, with COW copies of already-installed dependencies, generated sources and SDK dist from that checkout. No dependency installation or rebuild.
- Delivered patch SHA-256: f205a6a24cfefb358ba671a1234313f8144662461e29ec2a9a5f995d890f6bba
- Canonical git apply --check: PASS. Independent patch replay against exact historical file bytes: all four delivered files byte-identical to qualified staging sources.

## Causality and conservation
1. RED against unmodified McpHub: 3 failed, 5 passed. Real production createVscodeExtraTools -> McpHubToolProvider -> McpHub.ensureSessionConnection. Streamable HTTP and SSE with a session ID lose discovery; static STDIO with a session ID wrongly calls a real newly spawned fixture child. All no-session controls and actual session-bound child isolation pass.
2. Minimal routing correction: return the registered static connection if either no session ID or no session-bound template; preserve A2A-14 exact deferral guard. Unknown registration stays absent. Only session-bound STDIO with session ID reaches child acquisition.
3. New safety discriminator after routing-only GREEN: successful discovery of an app-only tool with model visibility excluded, because the live mapping dropped _meta. Exact RED: 1 failed, 8 skipped. Preserve _meta in the live mapping, matching existing cached mapping. No change to visibility policy itself.
4. Final GREEN: 34/34 tests across five suites. All six static transport/session combinations, session-bound deferral, real A/B child identity/reuse/isolated teardown, unknown server, app-only visibility, existing host bootstrap/autostart/timeout/provider tests pass. Static preconnected wire I/O is stubbed at the Client boundary; SDK tools, production routing and wrapper execution are real. Session-bound STDIO uses real fixture subprocesses. No external Hindsight or transport handshake is claimed.
5. Formal model: exhaustive routing partition, static transport session independence, no remote acquisition, bound deferral/acquisition, legacy counterexamples. Dafny 4.11.0 verify: 5 verified, 0 errors; audit: 0 findings. This is a verified decision model, corroborated by production-seam tests; not a proof of arbitrary TypeScript/SDK/network execution or concurrency.
6. Final Biome check of three TS files: PASS; extension tsc --noEmit --pretty false: exit 0, no diagnostics. Repository-wide suites and formal registry activation not executed; no new runtime capability or feature flag introduced.

## Commands
Run from apps/vscode:
- bun run test:vitest src/sdk/__tests__/mcp-static-connection-routing.test.ts src/services/mcp/__tests__/sessionIdEcho.productionShape.test.ts src/services/mcp/__tests__/mcpSessionAutostart01.test.ts src/services/mcp/__tests__/finalizationRunBootstrapStall01.test.ts src/sdk/vscode-runtime-builder.test.ts --reporter=verbose
- ./node_modules/.bin/biome check --config-path ./biome.jsonc src/sdk/vscode-runtime-builder.ts src/sdk/__tests__/mcp-static-connection-routing.test.ts src/services/mcp/McpHub.ts --diagnostic-level=error
- ./node_modules/.bin/tsc --noEmit --pretty false

Run from repository root:
- dafny verify tools/formal-verification/verification/mcp-static-connection-routing.dfy
- dafny audit tools/formal-verification/verification/mcp-static-connection-routing.dfy

## Exact file digests
- 4a1944187d575a4a3f8d0cbaf36e0bc18ee5f914d4dae8cc0196b63f2ec19229  apps/vscode/src/services/mcp/McpHub.ts
- 96a9ab7860f6faba4701f5c3be4a637a74c1244011e70723348d529e620910be  apps/vscode/src/sdk/vscode-runtime-builder.ts
- 14e22355ab00ba33592875c1e9350a2deb53b793eee0ccd4c818e178d529a777  apps/vscode/src/sdk/__tests__/mcp-static-connection-routing.test.ts
- fb3e60811ee1fa3dea0aaf2566cffac1fb934f94761e6b2286de7c8a172fe1d3  tools/formal-verification/verification/mcp-static-connection-routing.dfy

## Operator handoff
1. Check clean custody and the expected source revision; run git apply --check and then git apply with the delivered patch. If HEAD drifted, review the changed seams and rerun the gates before committing. Register evidence/settle the assigned ACT via the canonical ledger; do not edit the ledger by hand.
2. Commit source/test/model together according to repository policy. Build and install the VSIX manually, binding exact committed HEAD, version, path, byte size and SHA-256.
3. In codium-indeep start a fresh agent session with the existing Hindsight server configured. Confirm native Hindsight tool names in the delivered agent tool inventory, then invoke a read-only Hindsight tool such as get_bank or recall using native tool delivery. Capture result success and installed/source identities without credentials or sensitive memory contents.
4. If native discovery/invocation still fails, report exact seam and result; do not alter Hindsight, credentials, Kubernetes, GitOps or databases to work around routing.
