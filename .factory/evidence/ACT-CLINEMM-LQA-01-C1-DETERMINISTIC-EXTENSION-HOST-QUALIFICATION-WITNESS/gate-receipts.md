# Gate receipts — exact commands and exit codes

All commands run from the checkout root unless stated. Toolchain: `~/.bun/bin/bun`
(bun 1.4.4 on this host; repository contract names 1.4.2). SUBJECT_HEAD
`acbf191c0ba3dd4827cfd510cb24239424530107`, SUBJECT_TREE
`95e4e3bb41b8e589fa8637be229b9fd7868d5110`. `node` is NOT on `PATH` in the agent shell.

## 1. Repository hygiene (mandatory)

```
cd $REPO
~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts
```

Result: `repository-root hygiene gate PASS: 22387 tracked paths, 0 ephemeral root fixtures`, EXIT=0 at the test-only source commit `8025b537` (raw/repository-hygiene.log), and `22402 tracked paths` at the evidence-bearing tree (raw/repository-hygiene-final.log); re-verified again at the final committed subject (raw/repository-hygiene-final2.log).

## 2. Extension typecheck (mandatory)

```
cd $REPO/apps/vscode
~/.bun/bin/bun x tsc --noEmit
```

Result: no output, EXIT=0 (covers the new mocha witness, the assessment module and the
bun:test controls under the main `tsconfig.json` which includes `./src/**/*`).
Raw: `raw/extension-typecheck.log`.

## 3. Focused test-only checks — SYNTHETIC evidence-assessment controls

```
cd $REPO/apps/vscode
~/.bun/bin/bun test src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts
```

Result: 11 pass / 0 fail, 40 expect() calls, EXIT=0. Classification: SYNTHETIC/STRUCTURAL.
Raw: `raw/lqa01c1-synthetic-controls.log`.

## 4. Lint (biome)

```
cd $REPO/apps/vscode
~/.bun/bin/bun x biome lint --config-path ./biome.jsonc \
  src/hosts/vscode/code-intelligence-extension-host-witness.test.ts \
  src/test/lqa01c1/witness-evidence-assessment.ts \
  src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts
```

Result: `Checked 3 files in 26ms. No fixes applied.` (EXIT=0; run before the final
formatting/commit; source unchanged afterwards).

## 5. Mocha test compile (`bun run compile-tests`) — NOT EXECUTABLE LOCALLY

```
cd $REPO/apps/vscode
PATH="$PWD/node_modules/.bin:$PATH" ~/.bun/bin/bun scripts/build-tests.js
```

Result: failed at `execSync("tsc -p …")` with `env: node: No such file or directory`,
EXIT=1 — the agent shell has no Node runtime (`scripts/build-tests.js` has a node
shebang and invokes `tsc`). Raw: `raw/extension-test-compile.log`.
Consequence: the mocha compiled-artifact closure was NOT produced in this session; the
operator run executes `bun run compile-tests` in the isolated environment (see
`operator-run-sheet.md`). This is a preparation limitation, not a test result.

## 6. Targeted commonjs mocha-config type probe — INFORMATIONAL ONLY

```
# temporary tsconfig.lqa01c1.prep.json extending tsconfig.test.json, include = the witness test; removed afterwards
~/.bun/bin/bun x tsc -p tsconfig.lqa01c1.prep.json --noEmit
```

Result: EXIT=2 with 10 pre-existing transitive import-graph errors (bridge-only
`@cline/core/internal/*` aliases and `import.meta` under commonjs) — NONE in the new
witness file (`grep -c 'witness\|lqa01c1'` in the log = 0). Raw:
`raw/extension-test-mocha-typecheck.log`. Informational only; it does not replace the
repository's own `compile-tests` route.

## Not executed here

- Real extension-host witness (`vscode-test` / Extension Development Host): NOT_EXECUTED
  (no operator-authorized isolated environment; Electron unavailable to this agent).
  No placeholder PASS was created.
- Incumbent ALS code-intelligence vitest suites: not re-run in this session (they are
  unchanged and covered by the committed subject's own gates); no claim is made from them
  about extension-host freshness.
- VSIX packaging/install: NOT_PERFORMED. Push: NOT_PERFORMED.
