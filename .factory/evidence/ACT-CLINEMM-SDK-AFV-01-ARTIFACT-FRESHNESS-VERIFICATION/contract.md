# ACT-CLINEMM-SDK-AFV-01 — Chosen route, scope, receipt and limits

## Actual selected qualification route (base VSCode Vitest)
- Runner: `vitest` 4.1.10 via `apps/vscode/vitest.config.ts` (the route used by the HAA
  fixtures; C2 evidence ran `bunx vitest run --config vitest.config.ts <file>`).
- Actual runtime resolution (raw/01-resolution-probe.txt), from apps/vscode:
  - @cline/agents => sdk/packages/agents/dist/index.js (COMPILED; unaliased in base config, so
    resolves through workspace symlink apps/vscode/node_modules/@cline/agents -> sdk/packages/agents,
    package exports.import -> ./dist/index.js)
  - @cline/shared => sdk/packages/shared/dist/index.js (COMPILED; explicit alias to n_m/@cline/shared/dist/index.js)
  - @cline/shared/storage, @cline/shared/db => sdk/packages/shared/dist/{storage,db}/index.js (COMPILED)
  - @cline/llms => sdk/packages/llms/dist/index.js (COMPILED; explicit alias)
  - @cline/core => apps/vscode/src/test/cline-core-vitest-stub.ts (SOURCE-DIRECT stub; it re-exports
    real sdk/packages/core/src source and imports @cline/llms dist + @cline/shared types)
- Compiled package closure for the covered specifiers: {shared, llms, agents}. Dependency order
  (from each package's `dependencies` @cline/*): shared -> llms -> agents.

## Source-direct vs dist routes
- source-direct is proven applicable for @cline/core (stub -> sdk/packages/core/src).
- dist-resolved (compiled) for @cline/agents, @cline/shared, @cline/llms -> these require the
  freshness prerequisite.
- Other vitest configs (e.g. vitest.config.aa01-agents-source.ts aliases @cline/agents to
  sdk/packages/agents/src/index.ts = source-direct; vitest.config.c2-4-c-bridge.ts leaves
  @cline/agents compiled) are NOT declared covered routes here. Only the base route is
  source-qualified in this ACT. Unsupported/foreign resolved artifacts are refused
  (UNSUPPORTED_ROUTE).

## Chosen minimum prerequisite: Route A — verified prerequisite rebuild (fresh-only)
Rationale: the closure is small and the real builders are cheap and straight-line:
- shared: `BUILD_MODE=package bun bun.mts` (~1.6s)
- llms:   `bun run bun.mts && bun tsc -p tsconfig.build.json`
- agents: `bun run bun.mts && bun tsc -p tsconfig.build.json` (~1.0–1.2s)
No cache reuse is claimed (fresh-only). Route B (content-bound receipt with reuse) was not
chosen because verified rebuild is simpler and correct for first delivery.

Prerequisite semantics (factory/scripts/sdk-artifact-freshness.ts):
1. Load the actual route config (dynamic import) to read its alias table.
2. Resolve each covered specifier (alias first, then Bun.resolveSync) and classify the resolved
   realpath: compiled-dist / source-direct / foreign (path containment + package identity).
3. Compute the @cline/* dependency-ordered closure from workspace package.json dependencies.
4. Recompute source/build INPUT identity (all package files except dist/node_modules, sha256 tree
   digest) BEFORE building.
5. Rebuild each closure package in order via its real `bun run build`; require exit 0 and that
   the declared `main` entrypoint exists and is non-empty (build returning 0 without producing
   the artifact is insufficient).
6. Recompute INPUT identity AFTER building; if any input digest changed during the window ->
   INPUT_CHANGED. (Output dist digest is expected to change and is NOT treated as input change.)
7. Emit a receipt binding: subject HEAD/TREE, bun version, config + alias count, resolved
   artifacts (raw + real path + kind), closure order, per-package input + dist sha256 digests,
   build log (name/status/duration), diagnostics.

Canonical launcher (factory/scripts/run-sdk-qualified-witness.ts):
- Runs the prerequisite; on refusal prints prerequisite_refused and does NOT launch the witness.
- Launches each witness with the SAME route config (`bun x vitest run --config <cfg> <test>`).
- Re-verifies the receipt against live state AFTER the run (reverifyReceipt): any changed
  input digest or resolved realpath => INPUT_CHANGED => not qualified, nonzero exit.

## Receipt binding & tokens
- receiptDigest = sha256 of the summarized receipt is embedded in the qualification output so a
  witness PASS is bound to the exact artifact set that was verified.
- receipt.receiptHead/Tree record the contextual source identity.

## Typed outcomes
FRESH_VERIFIED, FRESH_AFTER_REBUILD, SOURCE_DIRECT_VERIFIED (qualify) |
STALE_OR_UNBOUND, RESOLUTION_MISMATCH, BUILD_FAILED, INPUT_CHANGED, UNSUPPORTED_ROUTE (refuse,
nonzero). No override turns an unsupported artifact into a qualified result.

## Supported scope / explicit limits
- Supported: base apps/vscode Vitest route, compiled packages @cline/agents, @cline/shared,
  @cline/llms.
- Concurrency: NOT an atomic lock guarantee. The receipt is re-verified after the witness run;
  a concurrent source/artifact change is reported (INPUT_CHANGED) but no global file lock or
  TOCTOU exclusion is claimed. Assumption: no concurrent builder edits these packages during the
  prerequisite+witness window.
- Fresh-only: repeated unchanged runs rebuild (no measured savings claim); observed durations
  are recorded.
