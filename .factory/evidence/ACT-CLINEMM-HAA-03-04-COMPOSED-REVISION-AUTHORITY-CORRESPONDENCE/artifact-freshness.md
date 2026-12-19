# ACT-CLINEMM-HAA-03-04 — Artifact / Runner Correspondence

Receipts: `raw/01-identity-and-repository-hygiene.txt`,
`raw/02-act-owned-tests.txt`, `raw/03-incumbent-core-tests.txt`,
`raw/04-composed-witness.txt`, `raw/06-coordinator-test.txt`,
`raw/07-sdk-artifact-freshness.txt`.

## 1. Runner and resolution (observed)

- Runner: bun 1.4.4 (`bun` on PATH from `~/.bun/bin`), vitest 4.1.10
  (darwin-arm64), node v26.x runtime. The vitest CLI was invoked as
  `<repo>/node_modules/.bin/vitest run --config vitest.config.ts <files>`.
- Core suites (`sdk/packages/core`) run SOURCE-DIRECT: the repository
  `sdk/packages/core/vitest.config.ts` aliases every `@cline/*` specifier to
  source (`@cline/agents` → `../agents/src/index.ts`, `@cline/llms` →
  `../llms/src/index.ts`, `@cline/shared` → `../shared/src/index.ts`). The
  edited production modules import only `node:*`, local source, and the
  aliased `@cline/shared` entry points. `sdk/packages/core/dist/` is NOT loaded
  by these suites.
- Host witness suite (`apps/vscode`) runs under `apps/vscode/vitest.config.ts`.
  Its `@cline/core` alias resolves to the incumbent
  `src/test/cline-core-vitest-stub.ts`, which this ACT extended (additive
  re-exports only) to expose the REAL SDK source factories the witness drives:
  `createDefaultTools`, `createReadFilesTool`, `createEditorTool`,
  `createFileReadExecutor`, `createEditorExecutor`, and the source-revision
  helpers `formatSourceRevision` / `sourceContentDigest` /
  `sourceSubjectDigest` (the last three are NOT used by the final witness —
  it uses an independent real `read_files` probe instead).
- `@cline/core` TYPE resolution for the extension typecheck is the real
  `@cline/core` barrel (`sdk/packages/core/dist/index.d.ts`); that is why the
  witness imports only symbols the real barrel exports.

## 2. Delivered SDK-AFV gate (required for compiled consumers)

`bun factory/scripts/sdk-artifact-freshness.ts` was executed AT
`SUBJECT_HEAD` (`raw/07-sdk-artifact-freshness.txt`):

- `subjectHead = 190ff4f808305cbf628d5f04b45db1742bab9f5d`,
  `subjectTree = 52a5c1ca040d5fa5cb715dfc5fcaac7467bd5f80`;
- `outcome = FRESH_AFTER_REBUILD`, `ok = true`, `FRESHNESS_EXIT = 0`;
- the gate re-built the compiled SDK outputs it owns so the loaded artifact
  closure is bound to the committed subject.

No competing freshness framework was created. Rebuild output is git-ignored
`dist/`; `git status --short --untracked-files=no` at SUBJECT_HEAD showed no
tracked delta.

## 3. Gates executed AT SUBJECT_HEAD

| Gate | Command | Result |
| --- | --- | --- |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS 21628 tracked paths, 0 ephemeral root fixtures, exit 0 (`raw/01`) |
| extension typecheck | `cd apps/vscode && bun run check-types` (`bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview`) | exit 0, 0 `error TS` (`raw/05`) |
| SDK artifact freshness | `bun factory/scripts/sdk-artifact-freshness.ts` | FRESH_AFTER_REBUILD exit 0 (`raw/07`) |
| ACT-owned core tests | vitest (core config) on the 3 ACT-owned core files | 38 passed / 38, exit 0 (`raw/02`) |
| incumbent affected core tests | vitest (core config) on 8 incumbent files | 211 passed / 211, exit 0 (`raw/03`) |
| composed host witness | vitest (apps/vscode config) on the HAA-03-04 host test | 3 passed / 3, exit 0 (`raw/04`) |
| vscode diff-edit coordinator | vitest (apps/vscode config) on `sdk-diff-edit-coordinator.test.ts` | 43 passed / 43, exit 0 (`raw/06`) |

## 4. Limits

- No compiled-artifact claim for `@cline/core` consumers beyond the AFV
  gate's own receipt: the asserted core suites are source-direct, and the host
  witness resolves the SDK modules through the vitest source stub alias.
- The extension typecheck is the compile-time correspondence witness for the
  edited TypeScript at SUBJECT_HEAD.
- No live qualification, no VSIX, no release, no push.
