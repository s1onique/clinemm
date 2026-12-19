# ACT-CLINEMM-HAA-03-03 — Artifact / Runner Correspondence

Receipts: `raw/02-artifact-freshness.txt`, `raw/04-repository-hygiene-and-freshness.txt`,
`raw/03-executed-tests.txt`, `raw/06-coordinator-test.txt`.

## 1. Selected test runner: source-direct (no compiled artifact in the closure)

- Repository `sdk/packages/core/vitest.config.ts` aliases every `@cline/*`
  specifier to SOURCE:
  `@cline/agents` → `../agents/src/index.ts`, `@cline/llms` → `../llms/src/index.ts`,
  `@cline/shared` → `../shared/src/index.ts`.
- The selected production modules import ONLY `node:*`, local source, and the
  aliased `@cline/shared` type/value entry points:
  - `executors/source-revision.ts`: `node:crypto`, `@cline/shared` (type only),
    `../types`, `./edit-observation`.
  - `executors/editor.ts`: `node:fs/promises`, `node:crypto`, `node:path`,
    `@cline/shared` (type only), `../schemas` (type), `../types` (type),
    `./edit-observation`, `./edit-target-resolution`, `./line-endings`,
    `./source-revision`.
  - `executors/file-read.ts`: `node:crypto`, `node:fs`, `node:fs/promises`,
    `node:path`, `node:readline`, `node:stream`, `@cline/shared` (type),
    `@cline/shared/storage`, `../../../session/services/tool-result-cache`,
    `../schemas` (type), `../types` (type), `./observation-fact`,
    `./output-limits`, `./source-revision`.
- Therefore the ACT-owned and incumbent core suites resolve the edited source
  DIRECTLY. `sdk/packages/core/dist/` is ignored by git and is NOT loaded by
  these suites.

Runner identity observed: bun 1.4.4; vitest 4.1.10 (darwin-arm64, node v26.3.0
as reported by vitest); a `node` binary is not on PATH in this shell, bun runs
the vitest CLI.

## 2. Delivered SDK-AFV-01 gate (required for compiled consumers)

`bun run verify:sdk-artifact-freshness` was executed TWICE:

1. before the subject commit, on the dirty tree (receipt in
   `raw/02-sdk-artifact-freshness.txt`): `FRESH_AFTER_REBUILD`, rebuilt
   `@cline/shared`, `@cline/llms`, `@cline/agents` (status 0 each) — this
   rebuild covers the edited `sdk/packages/shared/src/runtime/model-behavior-trace.ts`;
2. AT `SUBJECT_HEAD` (`raw/04-repository-hygiene-and-freshness.txt`):
   `subjectHead=f9f889e9e51936e7f337467e6280f6f8afa2c465`,
   `outcome=FRESH_AFTER_REBUILD`, `FRESHNESS_EXIT=0`.

The rebuild writes only git-ignored `dist/` output (`sdk/.gitignore: dist`);
`git status --short` at SUBJECT_HEAD shows no tracked delta.

## 3. VS Code material dependency (source-mapped, actually executed)

- `apps/vscode/src/sdk/vscode-file-read-executor.ts` delegates to the SDK
  `readFile` executor and passes the tool context through unchanged, so the
  additive source-revision reporter channel reaches the read executor without a
  change (no edit made).
- `apps/vscode/src/sdk/sdk-diff-edit-coordinator.ts` forwards the parsed editor
  `input` unchanged to `createEditorExecutor()` (`executeEditorTool` →
  `fallbackEditorExecutor(input, cwd, context)`), so a supplied
  `expected_revision` reaches the guarded executor without a change (no edit made).
- The VS Code coordinator suite was executed at `SUBJECT_HEAD`:
  `src/sdk/sdk-diff-edit-coordinator.test.ts` → 43 tests passed, exit 0
  (`raw/06-coordinator-test.txt`). NOTE: this suite is executed through
  `apps/vscode/vitest.config.ts`, whose `@cline/core` alias is the vitest stub
  in the base config; it is reported here as the incumbent coordinator
  regression witness, NOT as evidence that the coordinator path itself enforces
  the guard.

## 4. Limits

- No compiled-artifact claim is made for `@cline/core` consumers: the selected
  core suites are source-direct, and the ACT does not build or exercise the
  extension bundle.
- The extension typecheck (`cd apps/vscode && bun run check-types`) at
  `SUBJECT_HEAD` is the compile-time correspondence witness for the edited
  shared/core/vscode TypeScript (`raw/05-extension-typecheck.txt`, exit 0).
- No live qualification, no VSIX, no release.
