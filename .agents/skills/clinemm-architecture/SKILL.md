---
name: clinemm-architecture
description: Architecture and state-management guide for the ClineMM Cline extension — Core Extension (WebviewProvider → Controller → Task), Webview state (ExtensionStateContext), API provider system, Task execution loop, Plan/Act mode system, context management, MCP integration, and terminal/browser session management. Use when changing or reasoning about extension architecture, controller/task state flow, message streaming, tool execution flow, mode switching, or API request and token management. Not for release/packaging procedures, runtime toolchain setup, or general repository conventions.
metadata:
  references: architecture
---

# ClineMM Architecture

Load the reference only when the specific area below is in play. The reference is
large; read the section you need rather than the whole file.

| Task | Read |
| --- | --- |
| Core extension vs webview boundary, Controller/Task/StateManager flow | `references/architecture.md` — *Project Overview*, *Definitions*, *Core Extension Architecture* |
| Message streaming, partial content, race handling | `references/architecture.md` — *Message Streaming System* |
| Tool execution, auto-approval, checkpoints | `references/architecture.md` — *Tool Execution Flow* |
| API requests, retries, token accounting, context truncation | `references/architecture.md` — *API Request & Token Management*, *Context Management System* |
| Plan/Act mode semantics and model selection | `references/architecture.md` — *Plan/Act Mode System* |
| Task persistence, resumption, checkpoint restore | `references/architecture.md` — *Task State & Resumption* |
| MCP server lifecycle and tool integration | `references/architecture.md` — *MCP (Model Context Protocol) Integration* |
| Terminal and browser session management | `references/architecture.md` — *Terminal Management*, *Browser Session Management* |
| Error handling and recovery patterns | `references/architecture.md` — *Error Handling & Recovery* |

**Production boundary.** This skill describes the incumbent architecture; it
does not authorize a redesign. If a change would alter the Core Extension ↔
Webview boundary, the Controller/Task state ownership, or the MCP authority
model, stop and state why before editing.

**Not applicable to:** release/packaging (see `publish-extension`),
terminal UI work (see `opentui`), verification procedure (see
`verify-clinemm`), or repository/toolchain conventions (see
`clinemm-repo-operations`).
