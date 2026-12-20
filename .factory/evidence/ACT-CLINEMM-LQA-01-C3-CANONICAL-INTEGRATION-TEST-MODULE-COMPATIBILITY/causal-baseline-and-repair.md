# W1 — Causal map, choice matrix and the selected minimum repair

## 1. Accepted cause, confirmed at ENTRY_HEAD

The canonical integration-test compiler is `tsc -p tsconfig.test.generated.json --outDir out`
driven by `scripts/build-tests.js`. `tsconfig.test.json` sets `module: commonjs` and
`moduleResolution: node`, because the `@vscode/test-cli` mocha runner loads `out/**/*.test.js` as
CommonJS inside the extension host.

Five production SDK modules reachable from the mocha test program use `import.meta.url` for
module-relative resource resolution. Under `module: commonjs` TypeScript reports **TS1343** at
each use. This is a syntax/emit check, not a resolvable diagnostic:

- no tsconfig option permits `import.meta` while emitting CommonJS;
- `node16`/`nodenext` classify these `.ts` files as CommonJS in a package without
  `"type": "module"` and reject `import.meta` as well;
- `es2022`/`esnext` emit ESM, which the CommonJS runner cannot load from a `.js` file in a
  CommonJS package (no global module-format migration is authorized);
- even where a runtime tolerates a literal `import.meta` token inside CJS (Node v26 parsed it),
  the emitted artifact is **not** the intended program: `require()` of the emitted
  `out/src/sdk/task-work-ledger/kernel-path.js` returned **empty exports**, and its
  module-relative resolution points into the `out/` mirror rather than at the module's own
  semantics.

Measured discriminator: all five modules are in the real runtime require closure
(24 mocha roots -> 781 emitted modules).
Raw: `raw/CM01-canonical-compile-tests.log`,
`raw/CM03-emitted-artifact-load-and-correspondence.log`.

## 2. What the production compiled context already does

`apps/vscode/esbuild.mjs` (the production bundler) already defines:

```js
define: { "import.meta.url": "_importMetaUrl" }
banner: { js: "const _importMetaUrl=require('url').pathToFileURL(__filename)" }
```

So in the shipped/packaged CJS bundle the *existing* semantic of `import.meta.url` is exactly
`pathToFileURL(__filename)`. A module-relative locator written from `__filename` / `__dirname`
is therefore **behaviour-identical** in the production bundle, and it is the only CJS-native
expression available to a `tsc --module commonjs` compile.

Runtime-context probe (executed):

| Context | `__filename` | `__dirname` | relation to `import.meta.url` |
| --- | --- | --- | --- |
| vitest (vite-node ESM) | defined (string) | defined | `filenameEqualsMeta=true`, `dirnameEqualsMetaDir=true` |
| bun (`bun file.ts`) | defined | defined | `filenameEqualsMeta=true`, `dirnameEqualsMetaDir=true` |
| node CJS (tsc emit, esbuild bundle) | native | native | n/a (native CJS) |

## 3. Choice matrix

| Candidate | Decision rule | Outcome |
| --- | --- | --- |
| Compatible existing test build/emission route | Preferred if it compiles the complete intended program, preserves runner ownership, changes no production behaviour | **Not available**: no tsconfig option emits CJS while permitting `import.meta`; ESM emit is unloadable by the CJS mocha runner |
| Narrow test-build adaptation using incumbent tooling | Allowed if emitted semantics and runner compatibility can be demonstrated | **Partially adopted (test-side, no semantics change):** `--noEmitOnError` fail-closed admission in `scripts/build-tests.js`; `json5` JSONC parse in `test-setup.js` so the incumbent alias hook can load |
| Narrow production module-relative compatibility adaptation | Last resort only under W2 conservation requirements | **Selected for the 5 diagnostic modules only** (see §4) |
| Excluding failing modules / ignoring diagnostics / accepting partial emit | Rejected as canonical repair | Rejected |
| Reduced witness-only compile | May be a diagnostic, cannot satisfy the canonical build obligation | Not used |
| Global package/module-format migration or new runtime framework | Deferred; separate design and operator authorization | Not attempted |

## 4. Selected repair (bounded)

### A. Narrow production module-relative compatibility — 5 files, one expression each

Each TS1343 site becomes the CJS-native equivalent of "this module's own location". Full
before/after and conservation notes: `changed-files-conservation-map.md`.

- `kernel-path.ts`: `fileURLToPath(new URL("../../../elm/...", import.meta.url))` ->
  `resolve(__dirname, "../../../elm/...")`
- three ELM loaders: `new URL("../../elm/...", import.meta.url)` ->
  `new URL("../../elm/...", pathToFileURL(__filename))`
- `executable-qualification-predicate.ts`: `createRequire(import.meta.url)` ->
  `createRequire(__filename)`; `resolve(dirname(fileURLToPath(import.meta.url)), "../../..")` ->
  `resolve(__dirname, "../../..")`

Not changed: policy/decision/proof/approval/receipt/terminal-success logic, ELM/Dafny kernels,
vendored `elm/**` artifacts, `esbuild.mjs`, any other `import.meta` use (no blanket replacement).

**P1 correction (one bounded cycle).** `TWL_EXECUTION_SNAPSHOT_CONFIG_SOURCE` is a template
string written into a generated `vitest.config.mjs` executed by the spawned predicate runner.
An initial edit of that string to `pathToFileURL(__filename)` made the spawned runner fail
(`__filename` is undefined in an `.mjs` file), so the positive predicate control reported
`outcome: "fail"` (suites 16/22). The line was reverted to its original
`new URL(".", import.meta.url).pathname`; suites returned to 22/22 and the canonical compile
still exits 0 (the token is inert string text in a template literal, never compiled).

### B. Test-build fail-closed admission — `scripts/build-tests.js`

`tsc ... --outDir out --noEmitOnError`. `tsc` otherwise emits JavaScript despite diagnostics; the
script already cleared `out/src` first, so a failing compile could leave a partially refreshed
`out/` tree that looks like ready artifacts. With the flag, a compile with any diagnostic emits
nothing and still exits non-zero (CM04).

### C. Runner preparation — `test-setup.js`

`tsconfig.json` is JSONC (520 comment lines); `JSON.parse` throws `Unexpected token '/'`, so the
incumbent mocha alias hook (`tsconfig-paths`, `@/* -> out/src/*`) failed to load before the first
test was required (`raw/CM03-baseline-test-setup-load.log`). Fixed with the incumbent JSONC
reader (`json5`, already used by `build-tests.js`). No alias, mock or resolution rule changed.

## 5. Necessity statement

1. The production-side change is the only route that makes the **real canonical compiler** emit
   CJS artifacts whose module-relative resolution is semantically identical to the source and
   bundle contexts; the test side alone cannot express "this module's own location" without the
   `import.meta` token that `module: commonjs` rejects, and a tolerating runtime still returns an
   artifact with wrong/empty exports.
2. The two test-side changes are fail-closed and runner-preparation corrections with no
   production behaviour and no alias/mock changes.
3. No production authority, policy or artifact identity was altered; the resolved locations are
   the same expressions the production bundle already substitutes.

