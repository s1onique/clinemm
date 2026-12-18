# ACT-CLINEMM-ALS-04-HOST-BRIDGE-PACKAGING-FIX-01 — bounded change and H01–H06 witness matrix

## Bounded source delta (qualification subject)

- Qualification subject commit: `45d8e5946ceaadf473bfec34c820da030eed44fe`
- Qualification subject tree: `94cea2cb2cf7c7f988d70473ed304ae139fbde9a`
- Delta: 3 files changed, 455 insertions(+), 7 deletions(-) (committed before
  frozen-subject gates; no unrelated tracked drift).
  1. `apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts` (new) —
     typed process-local editor-host adapter at the established
     `src/hosts/vscode/**` boundary.
  2. `apps/vscode/src/sdk/code-intelligence-vscode-host.ts` — routes the
     absent-open fallback and fixed provider dispatch through the adapter;
     caller-side fixed-command check before URI/position/module access; comment
     updated. Open-document preference, document snapshot logic, synchronous
     `peekSourceDocument`, authority/containment, lane and publication gates
     are otherwise unchanged.
  3. `apps/vscode/src/sdk/code-intelligence-host-bridge-packaging-fix01.test.ts`
     (new) — 7 focused witnesses exercising the real production seam.

## Substitutions and evidence classification

- **REAL_PRODUCTION_SEAM:** `createVscodeExtraTools` /
  `createVscodeCodeIntelligenceHost` -> repaired editor-host adapter ->
  `code_intelligence` tool; real `classifyEditTarget` path containment; real
  fixed `CODE_INTELLIGENCE_PROVIDER_COMMANDS`; real host admission lane and
  publication/freshness gates in the host/tool.
- **SYNTHETIC_REAL editor transport only:** fake `vscode` module (`Uri`,
  `Position`, `workspace.textDocuments`, `workspace.openTextDocument`,
  `commands.executeCommand`) injected at the existing `loadVscodeModule` /
  `codeIntelligenceEditorModule` seam; synthetic provider result locations.
  Focused tests use a simple `resolveReadAuthority: () => true` predicate; the
  incumbent `.clineignore` read policy is exercised by existing C1/C2/C3
  suites. Evidence class is never LIVE.

## H01–H06 correspondence

| ID | Required witness | Executed evidence on qualification subject |
| --- | --- | --- |
| H01 | Existing open, possibly dirty, document preferred; current version/buffer returned; no redundant open | New test `H01: existing open dirty file document is preferred...`: open dirty document version 7 with unsaved buffer lines -> `resolveSourceDocument` returns same version, dirty flag, line count and buffer line length; `opens` length 0. Full tool returns `unavailable` / `dirty_document_unsupported` with zero opens and zero dispatch. |
| H02 | Absent doc opens authorized operation once with correct file URI; snapshot fields preserved; open failure yields incumbent unavailable behavior | New test `H02: absent open document opens exactly once...`: absent doc opens once with `{ fsPath: sourcePath, scheme: "file" }`; snapshot version 4, clean, 2 lines and buffer line length; full request returns `ok`, version 4, and exactly one open total. New test `H02: document-open failure...`: open rejection returns undefined from `resolveSourceDocument`; tool returns `unavailable` / `source_document_unavailable` with zero dispatch. |
| H03 | Fixed provider operation uses authorized boundary once with command, URI, zero-based position; success and rejection propagate | New test `H03: dispatches exactly one fixed provider command...`: `references` input line 2/column 14 dispatches exactly one call `{ command: vscode.executeReferenceProvider, fsPath, line: 1, character: 13 }`, result `ok` with version 3 and zero opens. New test `H03: provider rejection...`: rejection yields `provider_error` / `provider_dispatch_error`, no locations, raw sentinel absent, exactly one `definition` dispatch. Existing tool/wiring suites also pass. |
| H04 | Unauthorized/untrusted/out-of-workspace/disallowed requests cannot reach provider dispatch; incumbent controls remain green | Existing C1/C2/C3 suites (real `createVscodeExtraTools`/host path + real read/ignore/trust/containment policy) all pass: 17 C1 + 7 C2 + 7 C3 + 3 C3-lifecycle tests. New H06 test additionally asserts a non-allowlisted command (`workbench.action.terminal.focus`) rejects with `unsupported code_intelligence provider command` and zero editor dispatches. |
| H05 | Final open-document peek remains synchronous, no open; missing/drift/authority stale controls fail closed | New test `H05: peekSourceDocument is synchronous...`: missing doc returns undefined; present doc returns non-Promise snapshot (version 5, fields, stable documentId); a replaced object with the same version yields a different documentId; zero opens. Existing C2 (7 tests) and C3 (7 + 3 tests) stale/drift/cancellation/authority tests pass fail-closed. |
| H06 | Live host admission lane/release/publication conserved; no arbitrary-command entry point; production constructor/factory selects repaired wiring | New test `H06: refuses any non-fixed command and production registration selects...`: arbitrary command rejected before dispatch; `createVscodeExtraTools` under dogfood profile selects `code_intelligence`, absent doc opens once, fixed `definition` dispatches once with correct URI/zero-based position, result `ok` version 6. Existing C1 lane/registration and C3 lifecycle suites pass (including registration 9 tests and c3-lifecycle 3 tests). |

## Executed affected suites (qualification subject)

Command (in `apps/vscode`):
`bun x vitest run src/sdk/code-intelligence-*.test.ts` -> exit 0.

- `src/sdk/code-intelligence-tool.test.ts` (21 tests)
- `src/sdk/code-intelligence-boundary-c3-lifecycle.test.ts` (3 tests)
- `src/sdk/code-intelligence-registration.test.ts` (9 tests)
- `src/sdk/code-intelligence-host-bridge-packaging-fix01.test.ts` (7 tests)
- `src/sdk/code-intelligence-boundary-c3.test.ts` (7 tests)
- `src/sdk/code-intelligence-boundary-c2.test.ts` (7 tests)
- `src/sdk/code-intelligence-boundary-c1.test.ts` (17 tests)
- **Total: 7 files passed, 71 tests passed.**
