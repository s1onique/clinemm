# C7 W2 — sixteen admitted candidate rows (qualification mapping)

All sixteen rows retain their existing IDs (no ID added, renamed or retired; 97 capabilities in and out).
Every anchor is a blob id resolved at the pinned commit and is verified by validate.ts
(ANCHOR_EXISTS / EVIDENCE_ANCHOR_BINDING / SIDE_IDENTITY). Evidence on all decisive rows is
STATIC_PRODUCTION_PATH; nothing is TEST_EXECUTED, REAL_PRODUCTION_SEAM, LIVE or runtime-qualified.

## C7-A — Product and client surfaces (8 rows)

| ID | comparison | intent | OpenCode anchors | ClineMM anchors |
|---|---|---|---|---|
| surface.cli | PARTIAL_OVERLAP | KEEP | cli/package.json (ENTRYPOINT), cli/src/index.ts (ENTRYPOINT), commands.ts (REGISTRATION), handlers/default.ts (CONSUMER), handlers/run.ts (EFFECT) | apps/cli/package.json (ENTRYPOINT), index.ts (ENTRYPOINT), main.ts (CONSUMER), program.ts (REGISTRATION), run-interactive.ts (EFFECT) |
| surface.tui | PARTIAL_OVERLAP | KEEP | tui/package.json (REGISTRATION), tui/src/index.tsx (ENTRYPOINT), app.tsx (EFFECT), handlers/default.ts (ACTIVATION), tui/src/config/index.tsx (CONFIG_DEFAULT) | tui/index.tsx (ENTRYPOINT), tui/root.tsx (EFFECT), run-interactive.ts (ACTIVATION), status-bar.tsx (CONSUMER) |
| surface.desktop | PARTIAL_OVERLAP | KEEP | desktop/apps/desktop/Cargo.toml (ENTRYPOINT), app.rs (EFFECT), desktop/README.md (DOC_PLATFORM_SCOPE) | examples/desktop-app/package.json (ENTRYPOINT), src-tauri/Cargo.toml (ENTRYPOINT), tauri.conf.json (REGISTRATION), sidecar/index.ts (EFFECT), README.md (DOC_PLATFORM_SCOPE) |
| surface.web | PARTIAL_OVERLAP | KEEP | cli/src/services/web-ui.ts (EFFECT), apps/web/src/web.rs (EFFECT), handlers/pair.ts (ENTRYPOINT), server/auth.ts (POLICY_DECISION) | cline-hub/package.json (ENTRYPOINT), server.ts (ENTRYPOINT), http.ts (EFFECT), browser-auth.ts (POLICY_DECISION) |
| surface.sdk | PARTIAL_OVERLAP | KEEP | sdk/package.json (ENTRYPOINT), sdk/src/index.ts (ENTRYPOINT), contracts.ts (EFFECT) | sdk/packages/sdk/package.json (ENTRYPOINT), src/index.ts (ENTRYPOINT), core/ClineCore.ts (EFFECT) |
| surface.api | PARTIAL_OVERLAP | KEEP | server/api.ts (REGISTRATION), handlers.ts (EFFECT), auth.ts (POLICY_DECISION), cli handlers/api.ts (ENTRYPOINT), protocol/openapi.json (REGISTRATION) | cline-hub server.ts (ENTRYPOINT), http.ts (EFFECT), browser-auth.ts (POLICY_DECISION), hub-server-transport.ts (EFFECT), browser-websocket.ts (EFFECT), hub-websocket-server.ts (REGISTRATION) |
| surface.acp | PARTIAL_OVERLAP | KEEP | cli/src/acp/agent.ts (EFFECT), handlers/acp.ts (ENTRYPOINT), cli/src/index.ts (REGISTRATION) | program.ts (REGISTRATION), main.ts (ENTRYPOINT), acp/index.ts (ENTRYPOINT), acpAgent.ts (EFFECT), permissions.ts (POLICY_DECISION) |
| surface.ide | PARTIAL_OVERLAP | KEEP | sdks/vscode/package.json (ENTRYPOINT), src/extension.ts (EFFECT) | apps/vscode/package.json (ENTRYPOINT), src/extension.ts (EFFECT), openTerminalPanel.ts (EFFECT) |

## C7-B — Operator experience (8 rows)

| ID | comparison | intent | OpenCode anchors | ClineMM anchors |
|---|---|---|---|---|
| ux.themes | PARTIAL_OVERLAP | KEEP | theme/src/tui/index.ts (REGISTRATION), select.ts (EFFECT), tui/config/index.tsx (CONFIG_DEFAULT), tui/src/theme/index.ts (CONSUMER), assets/dracula.json (CONFIG_DEFAULT) | tui/themes.ts (EFFECT), tui/palette.ts (CONFIG_DEFAULT), webview-ui/src/theme.css (CONFIG_DEFAULT) |
| ux.notifications | OPENCODE_ONLY | ADOPT | notifications/lib.rs (EFFECT), actions.rs (REGISTRATION), host.rs (POLICY_DECISION) | ABSENT_WITHIN_DECLARED_SCOPE: background-notify-coordinator.ts (NEGATIVE_SEARCH) + bound negative scope |
| ux.dictation | OPENCODE_ONLY | ADAPT | dictation/lib.rs (EFFECT), machine.rs (POLICY_DECISION), delivery.rs (EFFECT), view.rs (CONSUMER), Cargo.toml (REGISTRATION) | ABSENT_WITHIN_DECLARED_SCOPE: transcription.ts (EFFECT), llms index.ts (REGISTRATION), speech-input.tsx (COMPONENT_UNWIRED), ChatView.tsx (NEGATIVE_SEARCH) + bound negative scope |
| ux.review | PARTIAL_OVERLAP | KEEP | review/engine.rs (EFFECT), session/mod.rs (EFFECT), chrome.rs (CONSUMER), mobile/mod.rs (EFFECT), Cargo.toml (REGISTRATION) | DiffEditRow.tsx (EFFECT), ChatView.tsx (CONSUMER), SdkController.ts (EFFECT), extension.ts (REGISTRATION), VscodeDiffContentProvider.ts (EFFECT) |
| ux.terminal | PARTIAL_OVERLAP | KEEP | terminal-surface lib.rs (EFFECT), grid/mod.rs (EFFECT), input.rs (EFFECT), persist/mod.rs (STATE_PERSISTENCE), Cargo.toml (REGISTRATION) | vscode-terminal-execution-mode.ts (POLICY_DECISION), executeCommandInTerminal.ts (EFFECT), VscodeTerminalManager.ts (EFFECT), openTerminalPanel.ts (CONSUMER), apps/vscode/package.json (REGISTRATION) |
| ux.inbox | PARTIAL_OVERLAP | KEEP | inbox/lib.rs (EFFECT), queue/machine/mod.rs (POLICY_DECISION), queue/view/mod.rs (CONSUMER), send_failed/mod.rs (STATE_PERSISTENCE), Cargo.toml (REGISTRATION) | queued-prompts.tsx (CONSUMER), use-queued-prompts.ts (EFFECT), ChatView.tsx (CONSUMER), SdkController.ts (REGISTRATION) |
| ux.workspace.picker | OPENCODE_ONLY | ADOPT | projects/home.rs (EFFECT), remote_picker/view.rs (CONSUMER), Cargo.toml (REGISTRATION) | ABSENT_WITHIN_DECLARED_SCOPE: program.ts (CONFIG_DEFAULT), status-bar.tsx (CONSUMER), tui/root.tsx (NEGATIVE_SEARCH) + bound negative scope |
| ux.updates | PARTIAL_OVERLAP | KEEP | updater/lib.rs (EFFECT), apply.rs (EFFECT), transport.rs (EFFECT), requests.rs (CONSUMER), Cargo.toml (REGISTRATION) | commands/update.ts (EFFECT), main.ts (REGISTRATION: update command L636-638, startup auto-update L154) |

## Key differences (full text in capabilities.json contracts)
- surface.cli/tui: OpenCode exposes `run` as an explicit non-interactive command and a separate private TUI package; ClineMM infers headless/interactive mode and keeps the TUI inside apps/cli.
- surface.desktop: OpenCode Rune desktop is a first-party primary native client; ClineMM has a Tauri+sidecar desktop shell under apps/examples/desktop-app (Cline Beta experimental channel) plus a menubar example; the VS Code extension is not a desktop client.
- surface.web: OpenCode serves the same Rune UI as wasm from the CLI server (pairing links + password/session auth); ClineMM serves the cline-hub dashboard SPA/routes with browser-auth origin/host policy.
- surface.sdk: OpenCode SDK = client bindings + embedded environment/workerd editions + schema contracts; ClineMM SDK = public alias over @cline/core embedding engine.
- surface.api: OpenCode OpenAPI HTTP/SSE + remote-access policy; ClineMM hub WebSocket command-envelope transport + cline-hub HTTP routes. C3 reopen lineage recorded (see c3-reopen-lineage.md).
- surface.acp: both stdio ACP bridges; OpenCode registers a broad explicit method table (session fork/resume/delete/set_mode + steering); ClineMM enters via --acp and acpAgent/permissions modules.
- surface.ide: ClineMM native sidebar extension with editor-context commands + diff providers; OpenCode VS Code extension is a terminal-launch helper.
- ux.themes: both selectable TUI themes; ClineMM IDE webview only inherits --vscode-* host colors (no bundled theme engine claimed).
- ux.notifications: OpenCode OS-native actionable notifications; no ClineMM native completion delivery located (C3 authority linked, not recounted).
- ux.dictation: OpenCode composer mic with Hex transcription and explicit delivery; ClineMM has the transcription utility + an unattached speech-input component only; transcription utility without mic/composer invocation is not dictation.
- ux.review: OpenCode dedicated per-session Review surface with layout/fold/annotations (mobile); ClineMM inline chat diff rows + host multi-file diff + host diff editor; edit approval is C5 tool.edit.
- ux.terminal: OpenCode built-in terminal surface; ClineMM VS Code host terminal (createTerminal/TerminalRegistry, clamp to backgroundExec on standalone).
- ux.inbox: both session-local pending prompt queue strips; OpenCode adds durable send_failed outbox reconciliation; no aggregated cross-session inbox in either compared perimeter (C3 backlog).
- ux.workspace.picker: OpenCode projects Home across servers with persisted selection; ClineMM has no in-product picker (host VS Code workspace, CLI --cwd, TUI status bar).
- ux.updates: OpenCode desktop-owned artifact channel/apply; ClineMM CLI package-manager-delegated update + marketplace-owned extension updates.

## Discovered in-domain mechanisms NOT atomized
- apps/examples/menubar (Tauri menubar shell) — mechanism/sibling example of surface.desktop.
- cline-hub ai-elements speech-input/mic-selector/voice-selector — unattached components recorded inside ux.dictation.
- hub `send_failed` outbox — mechanism inside ux.inbox (durable delivery); its session admission belongs to C3.
- OpenCode desktop web/wasm build (apps/web) — mechanism of surface.web/surface.desktop, not a new ID.

## Cross-links (not recounted)
session.remote/session.persistence/session.admission (C3); tool.edit and workspace.diff (C5); agent.commands, agent.mcp.*, agent.skills/plugin/plan (C6 with W0 clarifications); cm.background.elm (C3 notification authority); cm.semantic.navigation (C5); workspace.worktree (C3/C5); configuration/policy/observability (C8).
