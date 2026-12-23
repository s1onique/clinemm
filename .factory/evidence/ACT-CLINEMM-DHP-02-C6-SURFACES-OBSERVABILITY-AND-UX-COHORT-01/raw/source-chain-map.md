# ACT-CLINEMM-DHP-02-C6 — shared source-chain map (cohort F)

Pins (frozen; no advance):

| Side | Commit | Tree |
|---|---|---|
| DSH | 9e7a0955611d0ce6ad198b8b750cbb90ee1d120b | 50ec9a28326696d59225d524c65c8470f795f14d |
| ClineMM | f53b976a1c92ebdb8b5c46627863230267dfefa2 | 106c808d43845e331a75b7d0e705dd6e63db909b |

Product-contract scope only. DSH default source scope is the component-level shipped
headless composition (dsh-base + dsh-headless). Rows that need another shipped bundle record
that bundle's profile explicitly: `web-app` (web client, web API, themes, notifications,
terminal, inbox, workspace picker), `sdk-app` (SDK), `acp-app` (ACP). `profile: null` rows are
surfaces that are not a selectable Cordis profile route (the launcher itself, the Electron
desktop shell, and declared-only experimental/connector/editor packages). No DSH or ClineMM
runtime was invoked; no account, token, message or endpoint was accessed.

## Chain F1 — application and integration surfaces (8 IDs)

DSH: `apps/cli` is `@deepseek-ai/dsh`, the sole supported Node application launcher: it parses
  its own flags and boots a named profile (PROFILE_TEMPLATES: web, headless, acp, sdk,
  sdk-preset, sdk-minimal, cua-mcp). There is **no tui package and no tui profile** at the pin
  (bounded search; the README's `--profile tui` line is an example that assumes an installed
  profile). `apps/web` is the vite web frontend served by `dsh web`; `apps/desktop` is a private
  Electron shell with `apps/desktop-host` (private Node-mode host) and `apps/desktop-publisher`;
  `packages/bundle/web-app` mounts the Host webserver, the client connection and the browser
  plugin roster; `packages/sdk/{client,protocol,server}` over the sdk-* bundles is the SDK;
  `packages/acp/acp` + `packages/bundle/acp-app` is the ACP adapter (profile `acp`). No editor
  extension was located at the pin (`packages/lsp/lsp-stdio` is a language-server client).

ClineMM: `apps/cli` is an interactive CLI with an opentui TUI (`apps/cli/src/tui`) plus
  subcommands (auth, config, dashboard, history, hub, mcp, plugin, schedule, skill, update,
  doctor) and an ACP module (`apps/cli/src/acp`); `apps/cline-hub` is a private browser dashboard
  for the local hub; `apps/examples/desktop-app` is a Tauri desktop application (`@cline/code`,
  private) with a bun sidecar; `sdk/packages/{sdk,core,agents,llms,ui,shared,policy-host}` is the
  SDK; `apps/vscode` is the VS Code extension (version 4.1.26).

## Chain F2 — observability and incident evidence (3 IDs)

DSH: `packages/bundle/base` mounts `@deepseek-ai/dsh-otel` (independent OTLP reporting channels
  for ordinary events and complete Session logs; consumer-supplied endpoint/resource/scope and
  consumer-owned redaction), plus `session-telemetry-otel` and `session-log-deepseek`.
  `packages/telemetry/otel` contains no trace/span instrumentation (bounded search for
  traceId/spanId/startSpan: no occurrence); the only CPU-profile capture surface is the
  **experimental** `inspector-profile` bundle (not mounted by any shipped profile).
  `apps/desktop/src/crash-report.ts` writes a crash-report file for a fatal Desktop failure.

ClineMM: `apps/cli/src/logging/adapter.ts` builds a pino logger over a resolved local log path
  and exposes a core BasicLogger (`sdk/packages/shared/src/logging/logger.ts`); the incident
  subsystem lives in the extension host: `apps/vscode/src/sdk/automatic-incident-*`,
  `manual-incident-*`, `incident-evidence-{inventory,seal,privacy}.ts`, `incident-retention.ts`,
  `incident-gap-report.ts`, the flight recorder in
  `apps/vscode/src/shared/completion-incident-flight-recorder.ts`, and the operator profiler
  action `apps/vscode/src/hosts/vscode/incident-profiler-operator-action.ts`.

## Chain F3 — operator experience and maintenance (8 IDs)

DSH (all client UI rows are browser rows in the `web-app` roster): `packages/client/ui-theme`
  (boot theme, appearance/font rows, settings store, CSS layers); `ui-account-notifications` with
  `packages/account/deepseek-account/src/notifications.ts`; voice input is **experimental**
  (`packages/experimental/voice-input-bundle` over `experimental/api-speech-to-text` and
  `experimental/client-ui-voice-input`); annotations exist only in **experimental** packages
  (`experimental/client-ui-forge/src/client/annotations.ts`, `experimental/timeline` Annotations);
  `packages/terminal/terminal` + `terminal-bash` with the `ui-sidebar-terminal` client panel;
  `packages/interaction/{user-questions,user-approval,tool-ask-user}` with `ui-approval` /
  `ui-user-questions`; `packages/host/directory-picker` (+auto/browse/native) with
  `ui-directory-picker-browse/native` and `ui-workspace`; updates belong to the Electron shell
  (`apps/desktop/src/update-coordinator.ts`, `mandatory-update-policy.ts`), where the shell, the
  matching dsh runtime and pnpm form one signed update unit.

ClineMM: per-client theme surfaces (`apps/cli/src/tui/themes.ts` + theme picker,
  `sdk/packages/ui/theme`, `apps/vscode/webview-ui/src/theme.css`); background notifications via
  `apps/vscode/src/sdk/background-notify-coordinator.ts` and the Elm authority module
  `background-notify-authority-elm.ts`; dictation via a hub webview voice selector and the desktop
  `voice-input-view.tsx` + `voice-input-limits.ts`; review via the chat webview `DiffEditRow.tsx`
  (no annotation model located); the integrated terminal is the host editor API
  (`apps/vscode/src/hosts/vscode/terminal/VscodeTerminalManager.ts`); pending interactions come
  from `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts` with CLI dialogs
  (`ask-question.tsx`, `tool-approval.tsx`) and hub approval handlers; workspace switching via
  `apps/vscode/src/core/workspace/WorkspaceRootManager.ts` and the `openFolder` hostbridge command;
  updates via `apps/cli/src/commands/update.ts` (package auto-update) and the VS Code marketplace.

## Chain F4 — messaging connector (1 ID, functional inventory only)

DSH: `packages/util/official-bundles/src/bundles.ts` defines `CONNECTOR_BUNDLES` (feishu, wecom,
  dingtalk, tencent-meeting, notion, tencent-docs, linear); the official-bundles README states the
  installation does not ship them and each installs separately at the DSH version. `vendor/im`
  carries IM adapters (adapter-lark, adapter-qq, adapter-telegram). No shipped profile mounts a
  connector at the pin.

ClineMM: `apps/cli/src/connectors` ships a connectors runtime — `registry.ts`,
  `connector-host.ts`, `chat-runtime.ts`, `session-runtime.ts`, `thread-bindings.ts`,
  `schedule-delivery.ts`, `task-updates.ts` and adapters for discord, gchat, linear, slack,
  telegram and whatsapp.

This chain is recorded as a **functional inventory finding only**; it is not an authorization to
implement autonomous communication.
