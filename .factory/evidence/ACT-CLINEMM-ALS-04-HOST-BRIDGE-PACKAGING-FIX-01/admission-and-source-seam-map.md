# ACT-CLINEMM-ALS-04-HOST-BRIDGE-PACKAGING-FIX-01 — admission and source-seam map

## W0 admission (discovered)

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`
- ENTRY_HEAD: `800f5d3e64687e19d066f0cbbef3b4dff9a81d97`
- ENTRY_TREE: `abb59ee222722bbe991593f206572a3062672026`
- Tracked worktree status at entry: clean (`git status --porcelain` empty)
- Active Git operation: none
- Protected stash inventory: `stash@{0}: On main: SEP01-baseline-vscode`
  (`2419b000f533af247bce3457bbfa29118e96eb35`) — conserved, never pushed,
  reset, popped, or modified.

## Actual RED reproduction

Exact failed lint entry point, confirmed from `apps/vscode/package.json`:

- Working directory: `apps/vscode`
- Command: `bun run lint` (with `/opt/homebrew/bin` on `PATH`)
- Resolved script:
  `biome lint --config-path ./biome.jsonc --no-errors-on-unmatched --files-ignore-unknown=true --diagnostic-level=error && bun run lint:proto`
- Exit status: `1`
- Diagnostics: exactly two `vscode-api.grit` plugin errors in
  `src/sdk/code-intelligence-vscode-host.ts`:
  1. line 258: `document = await vscode.workspace.openTextDocument(uri)` —
     "Replace this with methods from the host bridge provider or appropriate
     abstraction layer."
  2. line 286: `return await vscode.commands.executeCommand(command, uri, position)` —
     "New usage of vscode.commands.executeCommand is not allowed. Replace this
     with methods from the host bridge provider."

Preserved log: [`w0-lint-red.log`](./w0-lint-red.log).

## Source seam map (actual repository policy and production wiring)

- **Enforced host-boundary policy:** `apps/vscode/biome.jsonc` configures the
  `src/dev/grit/vscode-api.grit` plugin over `**` with the accepted editor-API
  boundary excluded via `!!**/hosts/vscode/**` (also excluded:
  `!!**/test/**`, `!!**/*.test.ts`, `!!src/dev/**`). The rule rejects direct
  `vscode.workspace.openTextDocument` and `vscode.commands.executeCommand` (and
  other listed editor APIs) outside that boundary. Existing process-local
  adapter modules under `apps/vscode/src/hosts/vscode/` are imported by
  `src/sdk` code, establishing this pattern as the approved boundary.
- **Existing document-open and semantic-provider methods:** no incumbent host
  bridge RPC returns the required document snapshot fields (`version`,
  `isDirty`, `lineCount`, `lineAt`) and no semantic-provider RPC exists. New
  proto/command surface and a generic arbitrary-command RPC are excluded by the
  ACT, so the narrowest permitted integration point is a typed, process-local
  adapter at the established host boundary:
  `apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts`.
- **Adapter surface:**
  - `openCodeIntelligenceSourceDocument(editorModule, uri): Promise<VscodeCodeIntelligenceTextDocument>`
    — opens a source document through `editorModule.workspace.openTextDocument(uri)`.
  - `dispatchCodeIntelligenceProviderCommand(editorModule, command, uri, position): Promise<unknown>`
    — dispatches one fixed provider command through
    `editorModule.commands.executeCommand(command, uri, position)`; preserves
    rejection propagation.
  - `isCodeIntelligenceProviderCommand(command): command is CodeIntelligenceProviderCommand`
    and type `CodeIntelligenceProviderCommand` — closed provider allowlist.
- **Source document contract:** `VscodeCodeIntelligenceTextDocument` in
  `src/sdk/code-intelligence-vscode-host.ts` exposes `uri`, `version`,
  `isDirty`, `lineCount`, and `lineAt(lineZeroBased)`. The host adapter retains
  the incumbent open-document preference and identity/version snapshot logic;
  its synchronous `peekSourceDocument` path is unchanged (no I/O, no await, no
  open).
- **Fixed provider allowlist:** `CODE_INTELLIGENCE_PROVIDER_COMMANDS` in
  `apps/vscode/src/sdk/code-intelligence-tool.ts`:
  - `definition`: `vscode.executeDefinitionProvider`
  - `references`: `vscode.executeReferenceProvider`
  - `hover`: `vscode.executeHoverProvider`

  The adapter builds its closed set from these values and refuses any other
  command before reaching the editor dispatcher. The caller
  (`createVscodeCodeIntelligenceHost.dispatchProviderCommand`) also checks the
  allowlist before URI/position construction and before loading the editor
  module.
- **Production wiring:** `createVscodeCodeIntelligenceHost` in
  `src/sdk/code-intelligence-vscode-host.ts` delegates only the absent-document
  open fallback to the adapter and forwards provider dispatch through the
  adapter, using the existing `loadVscodeModule` / `codeIntelligenceEditorModule`
  editor-transport seam. Production and qualification fixtures therefore share
  the same selected adapter path.
