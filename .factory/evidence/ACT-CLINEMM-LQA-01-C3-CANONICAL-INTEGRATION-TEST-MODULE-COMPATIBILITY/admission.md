# W0 — Admission, custody and exact current baseline

ACT: `ACT-CLINEMM-LQA-01-C3` — Canonical Integration Test Module Compatibility
Classification: `BOUNDED_BUILD_INFRASTRUCTURE_REPAIR`

## 1. Assigned repository and custody

| Fact | Observed value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Remotes | `origin` = `git@github.com:s1onique/clinemm.git` (fetch, push) |
| ENTRY_HEAD | `3d80e6c65d7daeb39ef37216a4e8b08ad52afc78` |
| ENTRY_TREE | `bbc804aacff1e5566731acb11530c2ca93dfdf6f` |
| Tracked/staged status at entry | clean (`git status --short` empty) |
| Active Git operation | none (`.git/MERGE_HEAD`, `rebase-merge`, `rebase-apply`, `CHERRY_PICK_HEAD` all absent; `AUTO_MERGE` present from a historical merge, no operation in progress) |
| Protected stashes | none (`git stash list` empty) |
| Worktrees | exactly one: this checkout (`main` at `3d80e6c65`) |
| Push | NOT_PERFORMED |

## 2. Predecessor custody (preserved unchanged)

| Predecessor | Location | Status |
| --- | --- | --- |
| LQA-01-C1 | `.factory/evidence/ACT-CLINEMM-LQA-01-C1-DETERMINISTIC-EXTENSION-HOST-QUALIFICATION-WITNESS/` | present, untouched |
| LQA-01-C2 | `.factory/evidence/ACT-CLINEMM-LQA-01-C2-EXECUTABLE-WITNESS-AND-EVIDENCE-BINDING-CLOSURE/` | present, untouched (its 16/16 manifest not modified) |
| HAA-03-05 / ALS-05 | unchanged | NOT_REOPENED / NOT_REUSED |

The C2 dossier's `build-and-artifact-map.md`, `defect-disposition.md`,
`operator-review-run-sheet.md` and `reviewed-expectation.json` were read as the historical
causal anchor only. The C2 sheet and expectation are **superseded in this new evidence root**
(§`operator-review-run-sheet.md`, §`reviewed-expectation.json`); the C2 files themselves were
not edited.

## 3. Toolchain actually present (discovered, not predicted)

| Tool | Version | Path |
| --- | --- | --- |
| node | `v26.0.0` | `/opt/homebrew/bin/node` |
| bun | `1.3.14` | `/opt/homebrew/bin/bun` |
| tsc | `5.9.3` | `apps/vscode/node_modules/.bin/tsc` |

Neither `node` nor `bun` is on the default non-interactive `PATH` of this session; every command
below was run with `/opt/homebrew/bin` prefixed to `PATH`. `bun run compile-tests` therefore
resolves `node` (the script shebang) and `tsc` (package-manager script context adds
`node_modules/.bin`).

## 4. Canonical route inspected

```
apps/vscode/package.json
  "compile-tests": "node ./scripts/build-tests.js"
  "test:integration": "bun run compile-tests && vscode-test"
apps/vscode/scripts/build-tests.js
  1. rm -rf out/src out/packages
  2. esbuild bundle src/packages/**/*.ts -> out/packages  (format cjs, platform node, external vscode)
  3. generate tsconfig.test.generated.json from tsconfig.test.json + dynamic excludes of every
     *.test.ts importing bun:test / vitest / @vitest/*
  4. execSync(`tsc -p <generated> --outDir out`)            <-- the canonical test compiler
apps/vscode/tsconfig.test.json (extends tsconfig.json)
  module: commonjs, moduleResolution: node, baseUrl: ., isolatedModules: true, strict: true,
  target: es2022, skipLibCheck: true, types: [node, bun, mocha, should, vscode, chai],
  outDir: out, rootDir: .
apps/vscode/.vscode-test.mjs
  files: out/src/{core,test,utils,shared,integrations,hosts,services}/**/*.test.js
  mocha.require: ["./test-setup.js"]
  launchArgs: --disable-extensions (+ darwin temp --user-data-dir)
```

Test program at the baseline: **3127 files**, of which **24** are mocha-owned `*.test.ts` roots
(unchanged from C2's 24-file discovery derivation).

## 5. CM01 — current canonical baseline (EXECUTED, reproduced)

```
cd apps/vscode
PATH=/opt/homebrew/bin:$PATH bun run compile-tests
WRAPPER_EXIT=1   (tsc status 2)
6 distinct TS1343 diagnostics in the 5 historical modules:
  src/sdk/background-notify-authority-elm.ts(447,101)
  src/sdk/completion-continuation-control-elm.ts(369,109)
  src/sdk/task-header-elm-shadow.ts(329,97)
  src/sdk/task-work-ledger/executable-qualification-predicate.ts(167,41) and (246,80)
  src/sdk/task-work-ledger/kernel-path.ts(29,91)
```

Raw: `raw/CM01-canonical-compile-tests.log`. The historical RED is reproduced verbatim at the
admitted ENTRY_HEAD with the actually installed toolchain, so no environment/source change has
already resolved the defect.

## 6. Baseline custodies and facts carried into the repair decision

- All five TS1343 modules are inside the **actual runtime require closure** of the 24 mocha test
  roots (781 emitted modules) — they are not merely type-only program members.
- `tsc --module commonjs` emits a literal `import.meta` token into the CJS artifacts; under Node
  v26, `require()` of that emitted module returned **empty exports** (silent behavioural break),
  i.e. the C2-emitted artifacts were not valid runner output either.
- `tsc` emitted 815 files despite the failure; with no failed-emission control, a failing compile
  left a partially refreshed `out/` tree. See `raw/CM01-canonical-compile-tests.log`.
- Pre-existing, unrelated baseline red: `background-notify-authority-cutover04.bnacut04.test.ts`
  → `BNACUT04-C8 > SEQ-6` (`diagnosticMarkerCount()` 1 vs 0), reproduced in isolation before any
  edit (`raw/CM06-baseline-bnacut04-isolated.log`).
