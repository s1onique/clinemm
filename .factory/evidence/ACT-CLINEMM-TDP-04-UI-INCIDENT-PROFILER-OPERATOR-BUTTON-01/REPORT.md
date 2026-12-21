# ACT-CLINEMM-TDP-04-UI — Incident Profiler Operator Button

ACT_ID: `ACT-CLINEMM-TDP-04-UI-INCIDENT-PROFILER-OPERATOR-BUTTON-01`
Parent: `TDP-04-C2` (composed profiler, source-qualified, accepted D1)
Target disposition: **D1 `TDP04_UI_OPERATOR_PROFILER_SOURCE_QUALIFIED`**

| | |
| --- | --- |
| ENTRY_HEAD | `8a7a7ceca2d3e6c7125ab90eb3523966ae0a998e` |
| ENTRY_TREE | `fde474bb347621103ccb616b762189e39635b206` |
| SUBJECT_HEAD | `39b3511a6a8408521c88e288e040509b06167d4c` |
| SUBJECT_TREE | `aa66988d3f160af6f87e6cbf0bfe118e3c61656e` |
| C2 subject (custody hint) | `fec3f234b66b45fa1de37f9da1840fe9ee9d3879` / tree `63a3e9307074a01a34751b909ac4a9137544402d` |
| Evidence class | source qualification + executable adapter witnesses (NOT live GUI) |
| Desktop smoke | **PENDING_OPERATOR** |
| Push / release / install / GUI / live model | **NOT_PERFORMED** |

## 1. What was delivered

**One compact `Analyze Incident…` icon button** (`ChartNoAxesCombined`, Lucide —
verified present in the installed `lucide-react` typings) placed immediately to
the right of the unchanged bug (Report Task Problem) button and before Delete in
the expanded task header:

```
[Copy] [Report Task Problem] [Analyze Incident…] [Delete]
```

* `apps/vscode/webview-ui/src/components/chat/task-header/buttons/AnalyzeIncidentButton.tsx`
  — incumbent `Button` (size `icon`, variant `icon`) + `Tooltip`; accessible name
  and tooltip `Analyze Incident…`; stops click/keyboard propagation so it never
  toggles the header; local, request-scoped in-flight flag (NOT the capture
  acknowledgement store, NOT keyed by task) cleared in its own `finally`.
* `apps/vscode/webview-ui/src/components/chat/task-header/TaskHeader.tsx` — one
  insertion between `ReportTaskProblemButton` and `DeleteTaskButton`. The bug
  button, copy and delete are untouched.
* `apps/vscode/src/hosts/vscode/incident-profiler-operator-action.ts` — the ONE
  host action (`runOperatorIncidentAnalysis`): host-scoped admission guard
  (synchronous set, released in the operation's own `finally`), native
  single-file `showOpenDialog` (ZIP/JSONL filters, no folders), bounded local
  read (stat/regular-file/size + actual read-byte bound), `readIncidentInput`
  over the EXACT read bytes, explicit Quick Pick ordinal selection when the
  member carries several records, shared-adapter provenance + `profileRecord` +
  `renderReport`, untitled literal Markdown document shown `Beside`, finite safe
  reason codes only (no path / bytes / stack / content).
* `apps/vscode/src/sdk/tdp04/adapter.ts` — the mechanical extraction of the
  CLI's record-selection and provenance assembly (`lineageFromRecord`,
  `resolveRecordIndex`, `assembleProvenance`) shared by the CLI and the host.
* `apps/vscode/proto/cline/ui.proto` — one narrow RPC `analyzeIncident(EmptyRequest)
  returns (AnalyzeIncidentResponse { string status; string reason; })`; the
  generated service wiring was produced by `node scripts/build-proto.mjs`
  (never hand-edited; generated files are gitignored build outputs).
* `apps/vscode/src/core/controller/ui/analyzeIncident.ts` — the webview → host
  RPC handler returning only the typed status (no path, no content).
* `apps/vscode/src/registry.ts` + `apps/vscode/package.json` +
  `apps/vscode/src/extension.ts` — `cline.analyzeIncident`, title
  `ClineMM: Analyze Incident…`, registered with the incumbent command
  subscription (disposed with the extension).
* `apps/vscode/src/test/vscode-vitest-stub.ts` — incumbent `vscode` vitest stub
  extended with `window.withProgress`, `ProgressLocation`, `ViewColumn` and
  recorded `showTextDocument` (additive; existing defaults unchanged).

No child process, shell, terminal, task, model/provider, telemetry, dependency
or file-path RPC was added. The profiler runs IN-PROCESS from the extension
bundle — no Bun, no repo checkout, no CLI script, no PATH.

## 2. Freeze / custody

* ENTRY custody: branch `main`, clean tracked/staged state, no stashes, no
  extra worktrees; unrelated work preserved.
* **Frozen bytes vs accepted C2 manifest** (`receipts/frozen-source-check.txt`):
  `core.ts`, `profile.ts`, `render.ts`, the profiler test and the Dafny model
  are all `UNCHANGED` (sha256 identical to the accepted C2
  `subject-manifest.json`). `reader.ts` is unchanged in this ACT (not in the C2
  manifest; sha256 `57f74000…`). The historical C2 commit objects are not in
  this local object store, so byte identity is established against the
  accepted manifest's sha256 entries.
* CLI baseline before touching the adapter = CLI after the adapter extraction,
  byte-identical (report and `--json`, ZIP and JSONL):
  `d7ad8746…` zip report, `7c1e3cb9…` zip json, `f384e924…` jsonl report,

## 3. Q01–Q05 receipts

| Q | Expected | Observed | Evidence class | Receipt |
| --- | --- | --- | --- | --- |
| Q01 | bug unchanged, analyze immediately after it before delete, same style/label, one narrow intent, no capture/delete/collapse, busy recovers, bug still capture-only | 4/4 pass on the REAL `TaskHeader` + REAL `ReportTaskProblemButton` + REAL `AnalyzeIncidentButton` | SYNTHETIC_REAL webview (jsdom) | `receipts/Q01-webview-taskheader.txt` |
| Q02 | dialog once with single-file ZIP/JSONL filters, cancel no-op, actual chosen file used, command reachable, same handler | 9/9 host suite: dialog once + filters + cancel zero reader/editor; ZIP then JSONL chosen files; RPC handler + `cline.analyzeIncident` + package title asserted | REAL_PRODUCTION_SEAM | `receipts/Q02-Q04-host-action.txt` |
| Q03 | byte-identical report and JSON vs independently invoked CLI, same digests/provenance, explicit ordinal, cancel | ZIP and JSONL report byte equality with `bun scripts/tdp04/cli.ts`; shared-adapter JSON equality with `--json`; multi-record Quick Pick recordIndex 1 == CLI `--record-index 1`; selector cancel opens nothing; CLI itself refuses ambiguous selection | REAL_PRODUCTION_SEAM | `receipts/Q02-Q04-host-action.txt`, `receipts/Q03-cli-vs-host-digests.txt` |
| Q04 | typed safe failures, bounds before allocation, guard/lifecycle, no side effects, input preserved | malformed zip → `input_parse_failed:eocd_not_found`; empty zip → `member_missing:allocation_member_missing`; directory → `input_not_regular_file`; missing → `input_read_failed`; non-file scheme → `unsupported_location`; sparse >64MiB → `input_size_limit_exceeded`; concurrent admission → `busy` with one dialog; guard released by success/cancel/failure; input sha preserved; no command/external/clipboard writes; no path/stack in messages | REAL_PRODUCTION_SEAM | `receipts/Q02-Q04-host-action.txt` |
| Q05 | canonical typecheck/lint/tests, extension + webview build, profiler module included and callable without Bun/cwd/CLI, command/RPC registrations in emitted host bundle | ext tsc exit 0; webview app+node tsc exit 0; scoped biome lint 0 errors (8 infos); `dist/extension.js` 57 766 640 B sha256 `af25c8ca…` with profiler symbols + `cline.analyzeIncident` + `analyzeIncident`; webview build index.js 10 052 913 B sha256 `7a72b2f1…` with analyzeIncident | SOURCE/BUNDLE | `receipts/Q05-bundle-binding.txt`, gate receipts |

## 4. Formal regression

`dafny verify tools/formal-verification/verification/tdp04.decomposition-profiler.dfy`
→ **81 verified, 0 errors** on the actual subject source
(`receipts/formal-dafny-verify.txt`). The model file is byte-identical to the
accepted C2 model. R01–R12 correspondence tests: the frozen
`tdp04.decomposition-profiler.test.ts` (61 tests) passes unchanged. No symbolic
UI proof was introduced; the existing proof remains abstract and does not prove
VS Code dialog/I/O/rendering.

## 5. Gates on the committed subject

* `bunx tsc --noEmit` (apps/vscode) — exit 0 (`receipts/gate-extension-typecheck.txt`)
* webview `tsc -p tsconfig.app.json --noEmit` and `tsconfig.node.json --noEmit`
  — exit 0 (`receipts/gate-webview-typecheck.txt`)
* scoped `biome lint` on all ACT-owned files — 0 errors (`receipts/gate-scoped-lint.txt`)
* `bun run verify:repository-hygiene` — PASS, exit 0 (`receipts/gate-repository-hygiene.txt`)
* `git diff --check HEAD` — exit 0 (`receipts/gate-diff-check.txt`)

## 6. Differences from the suggestion in the brief

* The host action lives in `apps/vscode/src/hosts/vscode/` rather than
  `src/sdk/tdp04/` because the incumbent `vscode-api.grit` lint plugin permits
  direct `vscode` API usage only under `hosts/vscode/**` (matching
  `diagnostics-quick-pick.ts`). The pure profiler library remains in
  `src/sdk/tdp04/`.
* `analyzeIncident` request is `EmptyRequest` (operator intent only), not a new
  request message: no path/ordinal/content crosses the webview → host boundary.

## 7. Limitations (honest)

* No internal evidence class here is LIVE. Native dialog/editor APIs are the
  incumbent `vscode` vitest stub boundary (`SYNTHETIC_REAL`/`REAL_PRODUCTION_SEAM`).
* The synchronous bounded inflate/parse runs on the extension-host thread inside
  `window.withProgress` (non-cancellable); no interruptible CPU cancellation is
  promised. Progress is indeterminate (no fabricated determinate status).
* Remote / web-only targets: a non-`file` selection is refused with
  `unsupported_location`; no new remote file transport was added.
* The separate JSON UI button and any VSIX packaging/installation remain
  future/operator-owned work; the assistant built the local extension/webview
  bundles only (gitignored artifacts).
* Operator desktop smoke test remains **PENDING_OPERATOR**.

## 8. Operator smoke protocol (operator-owned; not part of source qualification)

Build/install the qualified dogfood VSIX under the existing policy, verify the
installed version/source identity, expand a task header and click Analyze
Incident. Choose a saved current-schema incident ZIP and compare the report with
the CLI for the same record. Try cancel, repeated click, raw JSONL, a
legacy/partial archive and a paused task. Confirm the bug button still captures
without opening a chooser and that source files are unchanged. No paid inference
is required. Only the operator can claim desktop observation; TDP-05 compares
real model runs afterwards.

  `3c76f201…` jsonl json (`receipts/Q03-cli-vs-host-digests.txt`).
