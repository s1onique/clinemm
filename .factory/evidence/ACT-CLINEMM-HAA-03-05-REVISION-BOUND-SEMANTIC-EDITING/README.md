# ACT-CLINEMM-HAA-03-05 — Revision-Bound Semantic Editing

Terminal disposition: **D4 HAA03_05_READINESS_OR_EVIDENCE_BLOCKED**.

ENTRY_HEAD `e1a2bb1e9e4713dd0c42df490eb87b8cd3c7c39a` /
ENTRY_TREE `5f86e31d1f7d0ccb42e658415043cac35f1b2803`; origin
`git@github.com:s1onique/clinemm.git`; branch `main`; tracked/staged clean.
PRODUCTION_DELTA=NONE (SUBJECT_HEAD = ENTRY_HEAD, SUBJECT_TREE = ENTRY_TREE).

## 1. W0 outcome — Checkpoint A = BLOCKED

The selected real provider (the incumbent built-in TypeScript/JavaScript
language provider reachable only through `vscode.executeDefinitionProvider` —
i.e. a running VS Code extension host) **cannot be executed on the authorized
local route** in this sandbox. Every permitted local launch path crashes at
Electron startup:

| Probe | Result |
| --- | --- |
| `vscode-test` harness (`.vscode-test/vscode-darwin-arm64-1.103.0`, incumbent `@vscode/test-cli`) | `Exit code: SIGSEGV` — raw/vscode-test-real-provider-probe.log |
| Direct Electron `--version` (downloaded 1.103.0) | `rc=139` (SIGSEGV) |
| Direct Electron `--no-sandbox --disable-gpu` | `rc=139` (SIGSEGV) |
| `open -na "…/Visual Studio Code.app"` | `_LSOpenURLsWithCompletionHandler() failed … error -54` |
| `osascript … launch` (control: Calculator) | `File permission error. (-54)` |
| Installed `/Applications/Visual Studio Code.app/Contents/MacOS/Code --version` | `rc=139` (SIGSEGV) |
| Installed `…/bin/code --version` (CLI wrapper, `ELECTRON_RUN_AS_NODE=1`) | works (1.117.0) — Node CLI only, no extension host |

Crash report: `EXC_BAD_ACCESS / SIGSEGV` in Electron Framework at ElectronMain
startup (IOKit `IONotificationPortGetRunLoopSource`). Same environment-layer
blocker recorded in
`ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-LIVE-QUALIFICATION01/01-electron-sandbox-blocker.md`
and `ACT-CLINEMM-ELM-SEAM12-DCB-LIVE-QUALIFICATION01/live-captures/01-harness-launch-result.txt`.

Checkpoint A rule: *"BLOCKED: provider cannot be executed on the authorized
local route … use D4 with exact reopen condition. Do not silently substitute
synthetic provider success."* No stub, canned response or direct-engine
substitution was made. SB01–SB08 are therefore **NOT_EXECUTED** (see
`witness-matrix.json`); no D1/D2 claim is made.

## 2. Readiness / S08 disposition

- `ACT-CLINEMM-ALS-05/s08-not-executed.md` remains **NOT_EXECUTED**; no later
  accepted real built-in TS/JS provider witness exists in `.factory/evidence/`.
- Supported source scope frozen here: `code_intelligence` (`definition`/
  `references` only; `hover` refused before dispatch) over the incumbent
  `vscode.executeDefinitionProvider`/`executeReferenceProvider` commands.

## 3. Source map (what the incumbent route actually observes)

- **Tool**: `apps/vscode/src/sdk/code-intelligence-tool.ts` (`code_intelligence`).
  Closed operation union; workspace-relative path; 1-based line / 1-based
  UTF-16 code-unit column input. Provider command chosen internally from a
  fixed table (`CODE_INTELLIGENCE_PROVIDER_COMMANDS`); never model-supplied.
  Result cap `CODE_INTELLIGENCE_MAX_OUTPUT_BYTES = 8 KiB` (`fitResultToBudget`),
  deadline 5 s, `CODE_INTELLIGENCE_MAX_LOCATIONS = 50`.
- **Host adapter**: `apps/vscode/src/sdk/code-intelligence-vscode-host.ts`.
  `resolveSourceDocument` returns a `CodeIntelligenceDocumentSnapshot`
  (`documentId` WeakMap lifecycle token, `version`, `isDirty`, `lineCount`,
  `lineLength(line)` = UTF-16 length from `lineAt(line-1).text`); it calls
  `openTextDocument` only when no matching open document exists.
  `dispatchProviderCommand` forwards `new vscode.Position(line, character)`.
- **Editor-host adapter**:
  `apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts` — the only
  place `vscode.commands.executeCommand(command, uri, position)` is reached.
- **What a successful result carries**: `status`, `operation`, `documentVersion`,
  `locations[{path, range{startLine,startColumn,endLine,endColumn}}]`,
  counts/`truncated`. `readProviderRange` converts provider 0-based positions
  to 1-based (`+1`). **No source text excerpt, no raw-byte digest and no
  HAA-03 source-revision assertion** are produced or carried. A provider
  location alone is NOT proof of the source snapshot analysed.
- **HAA-03 producer/guard/carrier** (unchanged, conserved):
  `sdk/packages/core/src/extensions/tools/executors/source-revision.ts`
  (`cline-source-revision:1:<subjectDigest>:<contentDigest>`; strict UTF-8
  lossless validator), `executors/file-read.ts` (assertion minted only on a
  complete lossless read), `executors/editor.ts` (guard
  `verifyRequestedSourceRevision`), `definitions.ts` (result carries
  `sourceRevision`), `schemas.ts` (`expected_revision`), `message-builder.ts`
  (drops `sourceRevision` on truncation / stale-read rewrite).
- **Consequence for W1** (not implemented; W0 blocked): the incumbent ALS result
  would need a *bounded adaptation* to associate a semantic range with the
  complete supported read that minted the revision. That design work is not
  attempted because the real provider witness (SB01) cannot run.

## 4. Executed gates (at ENTRY_HEAD)

| Gate | Command | Result |
| --- | --- | --- |
| Repository hygiene | `bun run verify:repository-hygiene` | PASS, EXIT=0, `21698 tracked paths, 0 ephemeral root fixtures` — `raw/repository-hygiene.log` |
| Extension typecheck | `cd apps/vscode && bun x tsc --noEmit` | EXIT=0 — `raw/extension-typecheck.log` |
| ALS tool incumbent tests | `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts src/sdk/code-intelligence-tool.test.ts` | 21/21 PASS, EXIT=0 — `raw/als-code-intelligence-tool-tests.log` |
| HAA-03-03/04 incumbent core | `cd sdk/packages/core && ../../../node_modules/.bin/vitest run --config vitest.config.ts editor.revision-lossless-scope.haa0304.test.ts editor.revision-precondition.haa0303.test.ts read-result-source-revision-carrier.haa0304.test.ts` | 38/38 PASS, EXIT=0 — `raw/haah030304-incumbent-core-conservation.log` |

These are incumbent tests with inline host doubles — conservation evidence,
NOT SB01.

## 5. Mandatory terminal report

```
ACT_ID=ACT-CLINEMM-HAA-03-05
TERMINAL_DISPOSITION=D4 HAA03_05_READINESS_OR_EVIDENCE_BLOCKED
CLASSIFICATION=NEW_CORRECTNESS_CAPABILITY
ENTRY_HEAD=e1a2bb1e9e4713dd0c42df490eb87b8cd3c7c39a
ENTRY_TREE=5f86e31d1f7d0ccb42e658415043cac35f1b2803
PARENT_CUSTODY=HAA-03-04 evidence present, SHA256SUMS 13/13 verified OK at ENTRY_HEAD; unchanged
ALS_READINESS_AND_S08_DISPOSITION=S08 NOT_EXECUTED; real built-in TS/JS provider CANNOT execute here (Electron SIGSEGV)
SELECTED_REAL_PROVIDER_AND_OPERATION=NOT_EXECUTED (would be built-in TS/JS provider via vscode.executeDefinitionProvider, definition)
SELECTED_PRODUCTION_SEAMS=code-intelligence-tool.ts; code-intelligence-vscode-host.ts; code-intelligence-editor-host.ts; source-revision.ts; file-read.ts; editor.ts; definitions.ts; schemas.ts; message-builder.ts
SUPPORTED_SOURCE_AND_COORDINATE_SCOPE=code_intelligence definition/references only (hover refused); workspace-relative path; 1-based line / 1-based UTF-16 column; provider 0-based -> 1-based via readProviderRange
SEMANTIC_OBSERVATION_SOURCE_CORRESPONDENCE=NOT_ESTABLISHED — incumbent result carries only locations + documentVersion, no source excerpt / content digest / revision assertion
SOURCE_REVISION_AND_PREIMAGE_CORRESPONDENCE=NOT_EXECUTED for ALS (producer/guard mapped, not composed with ALS)
MODEL_FACING_CARRIER_AND_SHAPING_CORRESPONDENCE=NOT_EXECUTED (mapped only: 8 KiB fitResultToBudget; message-builder drops sourceRevision on truncation/stale)
OCCURRENCE_BOUND_ADMISSION_AND_DISPATCH=NOT_EXECUTED
GUARDED_EFFECT_AND_RESULT_CORRELATION=NOT_EXECUTED
UNQUALIFIED_AND_LEGACY_CONSERVATION=PARTIAL — incumbent HAA-03-03/04 tests 38/38 and ALS tool tests 21/21 PASS at ENTRY_HEAD (host doubles, not real provider)
SB01_SB08_RESULTS=SB01..SB08 all NOT_EXECUTED (real provider unavailable; see witness-matrix.json)
SUBSTITUTIONS_AND_EVIDENCE_CLASSIFICATION=NO provider substitution; no synthetic success claimed; probes are environment-layer observations only
PRODUCTION_DELTA=NONE
TEST_EXECUTION=repository-hygiene PASS; extension typecheck EXIT=0; ALS tool 21/21; HAA-03-03/04 core 38/38
SUBJECT_HEAD=e1a2bb1e9e4713dd0c42df490eb87b8cd3c7c39a
SUBJECT_TREE=5f86e31d1f7d0ccb42e658415043cac35f1b2803
RUNTIME_ARTIFACT_CORRESPONDENCE=SOURCE_ONLY (no packaged artifact; no rebuild claimed)
REPOSITORY_HYGIENE=PASS EXIT=0 (21698 tracked paths, 0 ephemeral root fixtures)
EXTENSION_TYPECHECK=PASS EXIT=0 (bun x tsc --noEmit)
OTHER_AFFECTED_GATES=ALS tool 21/21 PASS; HAA-03-03/04 38/38 PASS
WORK_LEDGER=see section 7
EXTERNAL_WRITER_ATOMICITY=NOT_ESTABLISHED
SEMANTIC_CORRECTNESS_OR_RENAME_COMPLETENESS=NOT_ESTABLISHED
MODEL_ATTENTION_OR_LIVE_ADOPTION=NOT_ESTABLISHED
FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED
DEFAULT_STRICT_MODE_PROMOTION=NOT_AUTHORIZED
FINAL_HEAD=recorded in the terminal report after the evidence commit (this evidence commit is FINAL_HEAD; SUBJECT_HEAD remains ENTRY_HEAD)
FINAL_TREE=recorded in the terminal report after the evidence commit
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-HAA-03-05-REVISION-BOUND-SEMANTIC-EDITING/
EVIDENCE_MANIFEST_STATUS=see SHA256SUMS
PUSH=NOT_PERFORMED
SUCCESSOR_OR_REOPEN_CONDITION=An operator session on this source subject with kernel permission to spawn Chromium/Electron (or an operator-launched isolated Extension Development Host) that can invoke code_intelligence definition on a disposable TS/JS fixture; then re-run W0/SB01.
```

## 6. Bullets

- **Provider/seam**: the ALS route is `code_intelligence` → host adapter →
  `vscode.commands.executeCommand(vscode.executeDefinitionProvider, …)`; it
  returns 1-based UTF-16 ranges + `documentVersion` only.
- **Minimum integration**: none performed; PRODUCTION_DELTA=NONE.
- **Strongest established invariant**: incumbent HAA-03-03/04 revision/guard/
  carrier tests (38/38) and ALS tool tests (21/21) pass at ENTRY_HEAD; the
  first unestablished obligation is SB01 (real provider execution).
- **Gates/custody**: repository-hygiene PASS, extension typecheck EXIT=0,
  entry tree clean, protected stashes preserved, predecessor manifest 13/13 OK.
- **Next step**: one bounded successor — re-open W0/SB01 in an Electron-capable
  operator session; do not build W1 adaptation before SB01 runs.
