# ACT-CLINEMM-HAA-03-02 — Artifact freshness

## 1. Selected route and how its runtime artifact resolves

- Selected subject: `sdk/packages/core/src/extensions/tools/executors/editor.ts`
  (`createEditorExecutor`), blob
  `6b0e9040b68e6f157105a2e54c04114a0ab15199` at ENTRY_HEAD and SUBJECT_HEAD.
- The new and incumbent witnesses are **source-direct**: the SDK core vitest
  config (`sdk/packages/core/vitest.config.ts`) aliases every `@cline/*` import
  to `../*/src`, and `editor.ts` imports only `node:*` and local source modules
  (`./edit-observation`, `./edit-target-resolution`, `./line-endings`). No
  `dist/` bundle is loaded by these tests.
- Runner resolved live (`raw/02-artifact-freshness.txt`):
  - `bun` 1.4.4 (`$HOME/.bun/bin/bun`)
  - `node` v26.0.0 (`/opt/homebrew/bin/node`)
  - `vitest` 4.1.10 (darwin-arm64, node-v26.0.0)
- `sdk/packages/core/dist/index.js` exists (dated Dec 17 12:31, older than the
  selected source) but is **not** on the selected source-direct load path, so its
  staleness does not affect these witnesses.

## 2. Invocation correspondence (narrow, verified)

- Command actually executed for every new/incumbent core witness:
  `cd sdk/packages/core && bun x vitest run --config vitest.config.ts <file>`.
- `raw/03-executed-tests.txt` and `raw/07-subject-correspondence.txt` record the
  actual commands, per-file pass counts and exit codes at clean SUBJECT_HEAD.
- The VS Code coordinator witness ran under
  `cd apps/vscode && bun x vitest run --config vitest.config.ts
  src/sdk/sdk-diff-edit-coordinator.test.ts` (`raw/06-coordinator-test.txt`); the
  base config aliases `@cline/core` to the vitest stub there and the coordinator
  test injects a fake `fallbackEditorExecutor`, so it does **not** independently
  load the real `createEditorExecutor` — it is a coercion check only, not
  revision evidence.

## 3. Incumbent AFV prerequisite

- No delivered SDK-AFV-01 reusable artifact-freshness receipt was found under
  `.factory/evidence/` (search for `AFV` / `artifact-freshness` returned only
  unrelated HAA-02-01 notes and this ACT's own raw files).
- Accordingly, correspondence is established by the narrow invocation above
  (actual runner resolution + source-direct aliasing + re-run at clean
  SUBJECT_HEAD), not by a separate AFV framework (none created — forbidden).

## 4. What this freshness claim does NOT establish

- No claim about `dist/` builds, packaged VSIX runtime, or any compiled consumer.
- No claim that the executor tests exercise model-visible read provenance,
  occurrence-bound approval, or SDK coordinator ingress (those layers do not
  participate in `createEditorExecutor` invocation here).
- A Git-clean tree, package `version` 0.2.0, mtime, or a passing typecheck alone
  is NOT treated as freshness proof; the decisive evidence is the source-direct
  resolution plus the recorded re-run at the committed subject.
