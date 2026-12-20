# Actual selected source / test / artifact map (SUBJECT_HEAD `8025b537…`)

Production route under witness (no production edit; `PRODUCTION_DELTA=NONE`):

| Step | File | Role |
| --- | --- | --- |
| 1 | `apps/vscode/src/sdk/code-intelligence-tool.ts` | `createCodeIntelligenceTool` — strict input (`operation, path, line, column`), authority checks, 1-based line / 1-based UTF-16 column → 0-based `Position` conversion, provider dispatch, bounded normalization (`readProviderLocation` prefers `targetSelectionRange ?? targetRange`; `readProviderRange` converts 0-based → 1-based) |
| 2 | `apps/vscode/src/sdk/code-intelligence-vscode-host.ts` | `createVscodeCodeIntelligenceHost` — production host adapter over the REAL `vscode` module (`Uri.file`, `Position`, `workspace.textDocuments`/`openTextDocument`, `commands.executeCommand`), realpath containment, incumbent-policy composition |
| 3 | `apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts` | `dispatchCodeIntelligenceProviderCommand` — the host boundary; fixed command allowlist (`vscode.executeDefinitionProvider`) |
| 4 | `apps/vscode/src/sdk/code-intelligence-session-authority.ts` | `createSessionCodeIntelligenceReadAuthority(cwd)` — REAL production session read authority (incumbent `.clineignore` `ClineIgnoreController.validateAccess`, initialized, live identity) |
| — | `apps/vscode/src/sdk/vscode-runtime-builder.ts` (≈line 467–480) | Production composition: `resolveCodeIntelligenceEnabled()` → `createCodeIntelligenceTool({ host: createVscodeCodeIntelligenceHost({ workspaceRoot: cwd, resolveWorkspaceTrust, resolveReadAuthority, resolveAuthorityRevision, loadVscodeModule }) })`. `resolveCodeIntelligenceEnabled()` is fail-closed when the dogfood activation seam has not spoken; the witness therefore composes the SAME two production factories directly with explicit host inputs (no registration/profile change, no production bridge) |
| — | `apps/vscode/src/sdk/vscode-session-host.ts` (≈line 949–970) | Production session wiring of `codeIntelligenceReadAuthority` / `codeIntelligenceAuthorityRevision` from the session read authority (mirrored by the witness) |
| — | `apps/vscode/src/sdk/SdkController.ts` `resolveEditorWorkspaceTrust()` | Production trust read = `vscode.workspace.isTrusted` (the witness reads the same editor fact directly) |

Test harness route (existing, unchanged):

| Artifact | Fact |
| --- | --- |
| `apps/vscode/.vscode-test.mjs` | `@vscode/test-cli` config: mocha BDD, `timeout 20000`, `require ./test-setup.js`, `workspaceFolder: test-workspace`, `files: out/src/{core,test,utils,shared,integrations,hosts,services}/**/*.test.js` (+ `src/...`, excluding `**/__tests__/**` and `src/test/services/**`) |
| `apps/vscode/package.json` | `test:integration` = `bun run compile-tests && vscode-test`; `compile-tests` = `node ./scripts/build-tests.js` |
| `apps/vscode/scripts/build-tests.js` | generates `tsconfig.test.generated.json` excluding `bun:test`/`vitest` importers, runs `tsc -p … --outDir out` |
| `apps/vscode/tsconfig.test.json` | CommonJS test compile; excludes `src/sdk/**/*.test.ts` (vitest-native) — the new mocha witness lives under `src/hosts/vscode/` and is compiled |
| `@vscode/test-electron` `runTest.js` | launch args include `--disable-workspace-trust`, `--disable-extensions`, `--no-sandbox`, `--disable-gpu-sandbox`, `--disable-updates`, `--skip-welcome`, `--skip-release-notes`, `--no-cached-data`; the host is therefore trusted (`vscode.workspace.isTrusted === true`) |
| `apps/vscode/test-setup.js` | tsconfig-paths alias registration (`@/*` → `out/src/*`), mocha shim, `@cline/shared` stub (`createTool: identity`) |

New test-only files (committed as SUBJECT_HEAD `8025b537f9894139fbb629769b083ae982331048`):

| File | Purpose |
| --- | --- |
| `apps/vscode/src/hosts/vscode/code-intelligence-extension-host-witness.test.ts` | MOCHA witness for scenario `LQA01-C1-SC01` v1 (real tool → adapter → editor-host boundary → built-in TS/JS provider; emits `[LQA01-C1-OBSERVATION]` JSON + file) |
| `apps/vscode/src/test/lqa01c1/witness-evidence-assessment.ts` | TEST-ONLY deterministic assessment of an observation record (frozen facts re-checked; local semantics only) |
| `apps/vscode/src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts` | `bun:test` SYNTHETIC controls (11) for that assessment; excluded from the mocha compile by `build-tests.js` |

## Provider range-granularity basis (read, not inferred from a response)

Installed editor inspected passively (read-only): `/Applications/Visual Studio Code.app`
version **1.117.0**, built-in extension `typescript-language-features` **10.0.0**
(`dist/extension.js`):

- `provideDefinition` → tsserver `definitionAndBoundSpan`; when `contextStart && contextEnd`
  are present it returns `{ originSelectionRange, targetRange: contextSpan, targetUri,
  targetSelectionRange: <FileSpan range> }`, else `{ targetRange: <FileSpan range>, … }`.
- tsserver `typescript.js` `createDefinitionInfoFromName`: when no explicit `textSpan`,
  `const name = getNameOfDeclaration(declaration) || declaration; textSpan =
  createTextSpanFromNode(name, sourceFile)` → the declared-name span; context span is
  `toContextSpan(textSpan, sourceFile, getContextNode(declaration))`.
- Production `readProviderLocation` reads `targetSelectionRange ?? targetRange` and
  `readProviderRange` converts 0-based → 1-based.

Therefore the frozen oracle for `export function witnessTarget(…)` is the declared-name
span: **startLine 2, startColumn 17, endLine 2, endColumn 30** (1-based, end-exclusive).
