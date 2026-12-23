# W0 — actual source recon (STRUCTURAL)

Evidence class: `STRUCTURAL` (source reading only). No production behaviour was
executed, because no admissible seam exists to execute (see 02).

## 1. Model-facing edit / write / patch dispatch and the actual effect boundary

| Seam | File | Function | Effect |
| --- | --- | --- | --- |
| Tool executor | `sdk/packages/core/src/extensions/tools/executors/editor.ts` | `createEditorExecutor` → `runEditorOperation` → `replaceInFile` / `insertInFile` / `createFile` | **`fs.writeFile`** (lines 311, 446, 509) |
| Revision token issuance | `sdk/packages/core/src/extensions/tools/executors/source-revision.ts` | `formatSourceRevision`, `sourceSubjectDigest`, `sourceContentDigest` | pure digest formatting |
| Revision precondition | same | `verifyRequestedSourceRevision` (called from `replaceInFile`) | **preflight compare** of subject+content digests against the raw bytes read in the same read that built the replacement plan |
| Host scope authority | `apps/vscode/src/sdk/editor-mutation-scope.ts` | `evaluateEditMutationScope` | canonical-path repository scope refusal |
| Host dispatch | `apps/vscode/src/sdk/sdk-diff-edit-coordinator.ts` | `executeEditorTool` | scope refuse → diff preview → delegate to the disk executor |

The model-facing `editor` tool is therefore an **ordinary filesystem writer**.
There is no VS Code `TextDocument` buffer in this route: the write target is a
path and the mutation is `fs.writeFile`.

### The revision guard is a preflight, not a commit boundary

`verifyRequestedSourceRevision` runs, then a *separate* `await fs.writeFile(...)`
performs the effect. There is no interposed conditional. The module documents
this itself — `source-revision.ts` lines 22-25:

> It is NOT a concurrency guarantee. It qualifies a bounded source check
> performed by the selected writer; the selected writer is an ordinary
> asynchronous filesystem write and establishes no atomic compare-and-swap
> against independent writers.

The ACT's Commit dimension requires exactly the opposite: "Revalidate ... at the
real conditional commit boundary ... A preflight followed by an unguarded
asynchronous apply does not satisfy this contract."

## 2. Formatter abstractions, provider invocation, proposal semantics

Searched the whole tree (21 081 files):

| Pattern | Result |
| --- | --- |
| `executeFormatDocumentProvider`, `executeProviderCommand` | **0 production results** |
| `formatDocument` or `executeFormat` | **0 results** |
| `documentFormattingEditProvider` / `formatOnSave` | only `apps/vscode/standalone/runtime-files/vscode/vscode-stubs.js` (stub shim) |
| `"format"`, `.formatter`, `.formatting` | biome lint config, `formatMonthDropdown` (i18n), `formatSourceRevision`, `formatTerminalWakePrompt`, changelog/docs — **no formatting subsystem** |

There is **no** formatter abstraction, **no** user-selected-formatter seam,
**no** host formatting-provider invocation, and **no** formatting
edit-proposal type. The only formatter mentions in the repository are the CHP
inventory rows describing *OpenCode's* `tool.formatters` capability and
OpenCode's own docs file — the inspiration, not an incumbent.

Consequently the lifecycle requirement ("Bind an operation/proposal to the
incumbent invocation identity; at most one formatting commit for that admitted
proposal") has no incumbent object to bind to.

## 3. Where revision and authority are enforced at mutation

Authority is enforced at a **preflight** point (`executeEditorTool` calls
`evaluateEditMutationScope` before delegating); the mutation itself is an
unguarded `fs.writeFile`. Revision is enforced at a **preflight read+compare**
inside `replaceInFile`:

```
verifyRequestedSourceRevision(filePath, rawBytes, expectedRevision)   // compare
...
content = rawBytes.toString(encoding)
...
const updated = content.replace(normalizedOldStr, () => normalizedNewStr)
await fs.writeFile(filePath, updated, { encoding })                   // effect (line 446)
```

Between the compare and the `fs.writeFile` there is an intervening stale-write
window with no guard.

## 4. Editor-buffer conditional-commit seam: absent

| Pattern | Production results |
| --- | --- |
| `TextEditorEdit`, `editor.edit(`, `new vscode.WorkspaceEdit`, `workspace.applyEdit` | **none** — only `vscode-stubs.js` (stub), `getVisibleTabs.test.ts` and `saveOpenDocumentIfDirty.test.ts` (tests), debug-harness stubs, a grit lint file |
| `document.version` | one hit, `apps/vscode/src/sdk/code-intelligence-vscode-host.ts` — a read-only inspection exposing `isDirty` / `lineCount`, not a commit |

The host has **no** editor-buffer mutation path at all, and therefore no
version-conditional commit boundary. A `TextDocument`-version CAS cannot be
reused because no code applies an edit to a `TextDocument`.

`apply_patch` is the alternate writer and is likewise disk-backed: the HAA-03-01
recon evidence records "apply_patch computes changes (`computePatchChanges`
reads current files at 286/302) then writes with `fs.writeFile` at 464/501/533
with no revision/hash precondition at the effect boundary."

## 5. Provider readiness / authorization

No provider-readiness observation exists for formatting, since no formatting
provider is ever invoked. AA-05-24 context-bound toolchain readiness therefore
has nothing to witness here — no configured formatter is observed, trusted or
invoked anywhere in the tree.

## 6. Host profile / registration / feature flags

No formatting tool, option or action is registered in any host profile, so
nothing needs gating in `apps/vscode/src/sdk/dogfood-feature-profile.ts`. The
dogfood feature-conservation check is not exercised by this ACT (no new runtime
capability was delivered; no production source was modified).
