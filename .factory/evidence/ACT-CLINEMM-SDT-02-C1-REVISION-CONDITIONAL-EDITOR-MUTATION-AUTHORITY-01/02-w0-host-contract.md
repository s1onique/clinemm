# W0-C — actual host mutation contract (installed host source proof)

## Installed host identity

- `/Applications/VSCodium.app` — `package.json` version **1.143.17232** (commit/date fields absent in the packaged manifest).
- `/Applications/Visual Studio Code.app` — version 1.117.0 (present; not the qualified host for this ACT).
- The bundled workbench sources were read (read-only):
  - `.../out/vs/workbench/api/node/extensionHostProcess.js` (extension host)
  - `.../out/vs/workbench/workbench.desktop.main.js` (main thread)

## The real revision-conditional editor primitive

**Extension host (`TextEditorEdit`)** — the constructor captures the live
document version synchronously when `editor.edit(callback)` is invoked:

```
this._document = t, this._documentVersionId = t.version, this._undoStopBefore = e.undoStopBefore ...
```

and the apply dispatches that captured version to the main thread:

```
tryApplyEdits(this.id, e.documentVersionId, o, {setEndOfLine: ..., undoStopBefore: ..., undoStopAfter: ...})
```

**Main thread (`MainThreadTextEditor.applyEdits`)** — the RECEIVING-SIDE guard:

```
applyEdits(o,e,t){ if(this._model.getVersionId()!==o || !this._codeEditor) return !1; ... }
```

i.e. it rejects WITHOUT applying whenever the model version moved away from the
version captured at dispatch. `$tryApplyEdits` routes to
`this._editorLocator.getEditor(o)` → `n.applyEdits(e,t,i)`.

## Disposition

**IMPLEMENT_MINIMAL_HOST_ADAPTER** — a genuine revision-conditional
single-document editor-buffer effect exists at the production host boundary
(`vscode.TextEditor.edit`). The window this closes is the interval between the
extension host capturing `document.version` and the main thread applying. The
adapter (W2) closes the remaining window by re-reading the live version and
incarnation in the SAME synchronous turn immediately before
`editor.edit(...)` — no `await` between the check and the dispatch — so the
version the host captures equals the caller's frozen expected baseline.

## Explicit limitations

- The receiving-side guard is the host's; this ACT does NOT claim public
  `WorkspaceEdit` accepts an expected-version argument, nor that `applyEdit`
  proves the proposal kept its baseline. The qualified primitive is
  `TextEditor.edit`'s captured version + `MainThreadTextEditor.applyEdits`.
- The native last-boundary race between model-version change and main-thread
  apply is NOT deterministically schedulable here; it is established by the
  installed-host source proof above plus a SYNTHETIC_REAL witness (a fixture
  modelling exactly that guard). A native extension-host testbed was NOT run.
- The guard is not proof of physical time, OS atomicity, a third-party formatter
  or disk atomicity.
