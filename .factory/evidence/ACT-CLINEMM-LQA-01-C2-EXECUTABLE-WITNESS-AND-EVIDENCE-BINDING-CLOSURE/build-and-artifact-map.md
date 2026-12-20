# W2 — Selected build, emitted artifact and selection map (subject 75d2b1c4)

## Canonical route (unchanged incumbent harness)

```
apps/vscode/package.json       "compile-tests": "node ./scripts/build-tests.js"
                                "test:integration": "bun run compile-tests && vscode-test"
apps/vscode/scripts/build-tests.js
  1. rm -rf out/src out/packages
  2. esbuild bundle src/packages/**/*.ts -> out/packages (format cjs, platform node, external vscode)
  3. generate tsconfig.test.generated.json from tsconfig.test.json + dynamic excludes of any
     *.test.ts importing bun:test / vitest
  4. execSync(`tsc -p tsconfig.test.generated.json --outDir out`)   <-- bare `tsc`: needs
     node_modules/.bin on PATH (package-manager script context) and a Node runtime for the shebang
```

Compiler options actually in force (tsconfig.test.json extends tsconfig.json):
`module: commonjs`, `moduleResolution: node`, `baseUrl: .`, `isolatedModules: true`, `strict: true`,
`target: es2022`, `skipLibCheck: true`, `types: [node, bun, mocha, should, vscode, chai]`,
`outDir: out`, `rootDir: .`.

SDK module resolution: `@cline/shared/*` -> `node_modules/@cline/shared/dist/*`;
`@cline/core/cloud` -> dist d.ts; **new in C2**: the four `@cline/core/internal/*` subpaths declared in
`@cline/core@0.2.0` `exports` -> their real dist `.d.ts`.

## Actual compile outcome at the committed subject

```
cd apps/vscode && bun run compile-tests
EXIT=1  (tsc status 2)
12 TS1343 lines = 6 distinct diagnostics (bun prints each twice) in 5 production modules:
  src/sdk/background-notify-authority-elm.ts:447
  src/sdk/completion-continuation-control-elm.ts:369
  src/sdk/task-header-elm-shadow.ts:329
  src/sdk/task-work-ledger/executable-qualification-predicate.ts:167,246
  src/sdk/task-work-ledger/kernel-path.ts:29
raw: raw/canonical-compile-tests.log
```

Emitted output (tsc emits despite diagnostics; `out/` is gitignored):

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js` | 14139 | `906178dac2a4ba5c8735a7e5530f5f7bd4ab52dfe2d01420be03cd0f55a5b675` |
| `out/src/sdk/code-intelligence-tool.js` | 46515 | `b70f9f10e70a86b93e9610044d528c14d09b310454c83a2ee0a53fba80b03020` |
| `out/src/sdk/code-intelligence-vscode-host.js` | 11953 | `d90b65b03be827be8920101ed569afb1bfe15544fd6edd2f181f8395a57cd4f8` |
| `out/src/sdk/code-intelligence-session-authority.js` | 5737 | `b637052ec6fbadc92338ffde053fc7bfd643dd5eecd213949dc8c29901dee355` |
| `out/src/hosts/vscode/code-intelligence-editor-host.js` | 2972 | `bb4a8ab3e47549550074cbbc5a3f24e677cf69e609d9f5a3d26daf4ed2bf7c8b` |

raw: `raw/emitted-artifact-digests.txt`. No stale-artifact substitution: the compile deleted
`out/src` first (build-tests.js step 1) and re-emitted from the reviewed subject.

## Emitted runtime require closure of the witness artifact (19 modules)

Measured from the emitted JS by following `require(...)` through the production alias map:

```
out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js
  -> @/sdk/code-intelligence-tool, @/sdk/code-intelligence-vscode-host,
     @/sdk/code-intelligence-session-authority
  -> @/core/ignore/ClineIgnoreController -> @utils/fs -> @/hosts/host-provider
  -> @/sdk/editor-path-authority, @/sdk/editor-auto-approval-policy, @/hosts/vscode/code-intelligence-editor-host
  -> @/core/workspace/*, @/utils/git, @/shared/services/Logger, @/shared/multi-root/types
```

The five TS1343 modules are **not** in this runtime closure. They are in the TypeScript *program*
(type-only and value import graph), which is why they block the canonical compile.

## Runner selection / discovery correspondence

`@vscode/test-cli` 0.0.12 selects files by globbing `config.files` (`out/cli/gatherFiles.mjs`).
Its CLI exposes `--grep`, `--fgrep`, `--ignore`, `--file`, `--dry-run`, `--list-configuration`; the
`--dry-run` mocha flag is only declared in `out/bin.d.mts` and is not wired anywhere in the shipped
`out/*.mjs`, so no non-launching runner dry-run exists in this version.

Discovery derivation over the real config with the runner's own `glob`/`minimatch` (`raw/runner-selection-derivation.txt`):

```
matched files after negations: 24
witness matches: ["out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js"]
witness exists on disk: true
```

Classification: STRUCTURAL/DERIVED. Actual runner execution selection cannot be observed without
launching the Extension Development Host, which the agent must not do; that gap is OPEN, not claimed.
`--grep "ACT-CLINEMM-LQA-01-C1"` remains the operator's narrowing flag for the single suite.
