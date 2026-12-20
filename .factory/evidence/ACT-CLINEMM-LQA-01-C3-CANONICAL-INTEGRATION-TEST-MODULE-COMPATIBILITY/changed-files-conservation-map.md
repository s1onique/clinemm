# W2 — Changed files and authority/locator conservation map

Subject change: 7 files. 5 production SDK modules (one module-relative expression each) and
2 test-side configuration files. No other file changed. Full diff: `raw/subject-change.diff`.
Digests: `raw/changed-file-digests.txt` (post-change), `raw/changed-file-baseline-digests.txt`
(ENTRY_HEAD).

## Production files (narrow module-relative compatibility)

| # | File | Change | Semantics conserved | Why necessary |
| --- | --- | --- | --- | --- |
| P1 | `apps/vscode/src/sdk/task-work-ledger/kernel-path.ts` | `fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))` -> `resolve(__dirname, "../../../elm/task-work-ledger/vendor/task-work-ledger.js")` (import `node:url` -> `node:path`) | Same physical target in source (vitest/bun), esbuild-bundle and tsc-CJS contexts. `productionKernelPath` pin still wins; unpinned falls back to the source-tree build output; consumer context still derived from the PIN, never from a pathname | TS1343 at :29; module is in the mocha runtime closure (`coordinator.ts`) |
| P2 | `apps/vscode/src/sdk/background-notify-authority-elm.ts` | `new URL("../../elm/background-notify-authority/vendor/background-notify-authority.js", import.meta.url)` -> same URL with base `pathToFileURL(__filename)` | `pathToFileURL(__filename)` IS the production esbuild substitution for `import.meta.url`; `url.pathname` preserved; `_productionKernelPath` pin precedence untouched; fail-closed load refusal untouched | TS1343 at :447; module in the runtime closure (`background-notify-coordinator.ts`) |
| P3 | `apps/vscode/src/sdk/completion-continuation-control-elm.ts` | same substitution for `../../elm/completion-continuation-control/vendor/completion-continuation-control.js` | as P2 | TS1343 at :369; runtime closure (`SdkController.ts`, `sdk-session-event-coordinator.ts`) |
| P4 | `apps/vscode/src/sdk/task-header-elm-shadow.ts` | same substitution for `../../elm/task-header-orchestration/vendor/task-header-orchestration.js` | as P2 | TS1343 at :329; runtime closure (`task-header-elm-authority.ts`) |
| P5 | `apps/vscode/src/sdk/task-work-ledger/executable-qualification-predicate.ts` | `createRequire(import.meta.url)` -> `createRequire(__filename)`; `resolve(dirname(fileURLToPath(import.meta.url)), "../../..")` -> `resolve(__dirname, "../../..")` | `createRequire` accepts a filename or a file URL; `__dirname` equals `dirname(fileURLToPath(moduleUrl))` (probe: `dirnameEqualsMetaDir=true`). Evaluation root, trusted runner resolution, oracle/harness digests, snapshot staging and definition digest logic unchanged | TS1343 at :167 and :246; runtime closure (`session-host.ts`, `executable-qualification-producer.ts`) |

**Explicitly not changed by P1–P5**

- No policy/decision/proof/approval/receipt/terminal-success logic.
- ELM/Dafny kernels and the vendored `elm/**` artifacts (`elm.version`, `.sha256` pins) untouched;
  `bun run check:elm-policy-kernels` still PASS (6 kernels).
- `esbuild.mjs` (production bundling) untouched — production compiled-context semantics are
  already the `pathToFileURL(__filename)` substitution.
- No blanket replacement: the other `import.meta` uses in the repository (e.g.
  `src/sdk/normalize-agent-trace.ts` `import.meta.main`, dev harness scripts) are untouched.
- `TWL_EXECUTION_SNAPSHOT_CONFIG_SOURCE` keeps `new URL(".", import.meta.url).pathname` — it is
  a template string written into a generated `.mjs` config, where `import.meta.url` is correct.
  An initial edit here was the single P1 correction and was reverted.

## Test-side files (no production semantics)

| # | File | Change | Semantics conserved | Why necessary |
| --- | --- | --- | --- | --- |
| T1 | `apps/vscode/scripts/build-tests.js` | `tsc … --outDir out` -> `tsc … --outDir out --noEmitOnError` | Successful compile behaviour identical; entry point, complete test program, generated-config logic and dynamic mocha/bun/vitest split unchanged | Fail-closed admission: a failing compile must not leave partially refreshed `out/` artifacts that look ready (CM04) |
| T2 | `apps/vscode/test-setup.js` | `JSON.parse(tsconfig.json)` -> `JSON5.parse(tsconfig.json)` (incumbent `json5` dep, already used by `build-tests.js`) | Alias map identical (`@/* -> out/src/*` from `compilerOptions.paths`); mocks, mocha shim and `@cline/*` interception untouched | `tsconfig.json` is JSONC; the incumbent runner alias hook failed to load at ENTRY_HEAD (`raw/CM03-baseline-test-setup-load.log`), blocking any runner/artifact correspondence (CM03) |

## Authority/path invariant summary

- Artifact identity: the emitted CJS artifacts are now valid CommonJS; the witness artifact digest
  after the repair is recorded in `raw/CM03-final-artifact-digests.txt` (produced by the clean
  SUBJECT_HEAD compile). The prior failed-compile digest was not recycled.
- Fallback precedence: pinned production path > source-tree default, unchanged
  (`resolveTaskWorkLedgerKernelPath`, `defaultElmKernelPath`, `resolveProductionKernelPath`).
- Failure semantics: an absent/invalid artifact still fails closed at the loaders; no new ambient
  or caller-selected authority over artifact paths was added.
- Appearance of `import.meta` inside ACT comments is inert text, not code.
