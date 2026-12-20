# C7 — operator and adoption summary (interfaces, integrations, UX)

Bidirectional static source comparison at frozen pins (clinemm-current 20a7e051, opencode-v2.6.6
bd15a6c2, historical clinemm conserved). No product delta, no live trials, no economic claims.

## 1. OpenCode interaction surfaces absent or materially distinct in ClineMM
- OS-native actionable notifications (ux.notifications) — absent in ClineMM's declared surfaces; ClineMM
  has completion authority + in-session wake only (C3 cm.background.elm).
- Composer dictation (ux.dictation) — OpenCode desktop/Hex; ClineMM has transcription utility +
  unattached speech-input component but no wired mic/composer path.
- In-product project/workspace picker (ux.workspace.picker) — OpenCode projects Home across servers;
  ClineMM relies on VS Code host folder switching, CLI --cwd and TUI status bar.
- Materially distinct (not absent): OpenCode Rune desktop is a primary native client while ClineMM's
  Tauri desktop shell lives in apps/examples (beta channel); OpenCode built-in terminal surface vs
  ClineMM VS Code host terminal; OpenCode per-session Review surface (layout modes, mobile annotations)
  vs ClineMM inline chat diffs + host multi-file diff; OpenCode durable send-failed outbox vs ClineMM
  session queue strip; OpenCode desktop-owned updater vs ClineMM CLI package-manager update.

## 2. ClineMM operator features that depend on the VS Code host vs SDK/CLI-accessible
- VS Code-host dependent: sidebar webview UI, editor-context commands, diff/edit-preview content
  providers, host terminal (createTerminal/TerminalRegistry, openTerminalPanel), host diff editor for
  multi-file review, workspace selection (workspaceFolders), theme inheritance (--vscode-*), extension updates
  (marketplace-owned).
- Accessible through CLI/TUI/SDK/hub: interactive + headless CLI, OpenTUI TUI (sessions/models/themes/
  queued prompts), `--acp` ACP adapter, `cline update` package-manager update, @cline/sdk -> @cline/core
  embedding, cline-hub browser dashboard + hub WebSocket command transport, headless JSON mode.
- Delegations are named: VS Code terminal/diff/workspace/theme/notification/update capabilities are host-owned
  and are NOT counted as bundled ClineMM features.

## 3. Improvements that would materially help daily dogfood / team workflows (not UI-matching)
- A recent-project/session picker for CLI/TUI/hub (ux.workspace.picker): daily dogfood crosses repos;
  today the operator retypes --cwd and has no session association. High value, small surface.
- Native completion/approval notification for long runs (ux.notifications): ClineMM already decides when
  a background completion is eligible; delivery is the missing UX layer. Wraps host/platform notification API.
- Dictation reuse of the existing transcription utility (ux.dictation): the engine exists; only composer
  initiation/insertion is missing. Useful on laptop dogfood.
- Persistent review workflow over host diffs (ux.review): ClineMM can open a multi-file diff, but there is
  no persisted review state/annotations; teams reviewing agent changes would benefit.
- Durable send-failed outbox semantics for queued prompts (ux.inbox): OpenCode reconciles unconfirmed
  prompt sends; ClineMM's TUI/VS Code queue strip is session-local.

## 4. ClineMM architectural distinctions surfaced to the operator vs internal
- Surfaced: native VS Code sidebar + editor-context commands; plan/act session mode with explicit switch;
  CLI/TUI/headless CLI parity; ACP stdio bridge; hub browser dashboard + WebSocket command API;
  background-completion continuation wake in-session; inline diff rows + host multi-file diff; agent
  plugin package lifecycle (CLI); MCP OAuth/local/remote controls.
- Internal (not directly visible): Elm notification authority, typed event/settlement machinery, hub
  command-envelope transport details, plugin worker/sandbox execution modes, session admission/backlog
  internals, source-inventory leaf accounting.

## 5. Public claims supportable now vs needing executable comparison
- Supportable now (static, pinned): entrypoint/integration existence and shape per row above; bilateral
  overlap classes; specific delegation boundaries; absence claims bounded to their declared scopes.
- Needs CHP-03 execution: continuation/session-event correspondence across CLI/TUI/ACP/IDE; notification
  delivery and click routing; review state correspondence to actual file changes; inbox acknowledgement
  ordering; updater check/install behaviour; desktop/web launch and pairing. No parity percentage,
  performance, reliability or adoption claim is made.
