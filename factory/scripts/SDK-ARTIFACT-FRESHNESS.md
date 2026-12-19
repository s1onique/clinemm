# SDK artifact freshness prerequisite (ACT-CLINEMM-SDK-AFV-01)

A production-seam qualification witness that consumes **compiled** workspace SDK
packages must not silently qualify a stale or unbound artifact. On the VSCode
Vitest host route, `apps/vscode/vitest.config.ts` aliases `@cline/shared` and
`@cline/llms` to `dist`, and leaves `@cline/agents` to its workspace package
exports (`./dist/index.js`). Git HEAD/TREE and a clean tracked tree do **not**
establish which executable artifact the runner loads.

## Canonical invocation (proof gate)

Run production-seam witnesses that consume compiled SDK runtime through the
launcher, from the repo root:

```sh
bun run verify:sdk-qualified-witness -- --test <test-path-rel-to-apps/vscode> [--expect-passed N]
```

The launcher (`factory/scripts/run-sdk-qualified-witness.ts`) runs the freshness
prerequisite **before** the witness, launches the witness with the same route
config, and re-verifies the receipt **after** the run.

A raw `bunx vitest run --config vitest.config.ts <file>` does **not** run the
prerequisite and must not be presented as qualified.

### Selected-route qualification (ACT-CLINEMM-SDK-AFV-01-C2)

- `--expect-file <test-path-rel-to-apps/vscode>=<n>` requires a requested witness
  file to contain **exactly** `n` passing assertions, bound by canonical path
  (repeatable, one per witness).
- Qualification requires, per requested witness: runner exit 0, machine-readable
  JSON reporter output, the requested file executed by canonical identity with
  real passing assertions, and no failing assertions. Skip/todo are counted
  separately and never treated as passes.
- `--expect-file` and `--expect-passed` must both be positive; witness paths and
  counts are validated before any prerequisite build.
- The receipt binds the compiled closure **and** the required source-direct
  `@cline/core` stub realpath+sha; both are re-checked after the run.
- Module consumption is observed by a **qualification-only, default-off** Vite
  plugin in the route config (enabled only when the launcher sets
  `AFV_C2_MODULE_OBSERVATION_FILE`/`AFV_C2_MODULE_OBSERVATION_TARGETS`). It
  records RESOLVED/LOADED/TRANSFORMED; a RESOLVED-only or missing observation is
  not consumption. No ordinary test run or SDK runtime behavior changes.

## Freshness prerequisite (diagnostics)

```sh
bun run verify:sdk-artifact-freshness
```

Prints a typed-outcome JSON receipt. Covered default specifiers:
`@cline/agents,@cline/shared,@cline/llms` on `--config apps/vscode/vitest.config.ts`.

Outcomes: `FRESH_AFTER_REBUILD`, `FRESH_VERIFIED`, `SOURCE_DIRECT_VERIFIED`,
`STALE_OR_UNBOUND`, `RESOLUTION_MISMATCH`, `BUILD_FAILED`, `INPUT_CHANGED`,
`UNSUPPORTED_ROUTE`. Only the first three qualify. Exit is nonzero otherwise.

## Route and bounds

- Route A — verified prerequisite rebuild (fresh-only, no cache reuse): rebuild
  the resolved compiled closure dependency-first via each package's real
  `bun run build`, verify declared entrypoint bytes exist, and bind source-input
  and output sha256 digests into the receipt.
- Observed closure order for the base route: `@cline/shared -> @cline/llms ->
  @cline/agents`. `@cline/core` resolves to the source stub (source-direct).
- Supported scope: the listed `@cline/*` compiled packages on the VSCode Vitest
  base route. Other runners/packages are NOT covered; the prerequisite refuses
  foreign/unsupported artifacts (`UNSUPPORTED_ROUTE`).
- Concurrency: the receipt is re-verified after the witness run; a concurrent
  source/artifact change is reported as `INPUT_CHANGED`. No global lock or atomic
  exclusion is claimed.

## Tests

```sh
bun run verify:sdk-artifact-freshness:test
```

Exercises AFV-01..AFV-09 against isolated temp fixture workspaces (real builds).
