---
name: clinemm-repo-operations
description: Operational guidance for working in the ClineMM monorepo — CLI build/lint/test commands, the cloud-agent environment (DISPLAY, tmux, cloud test artifacts), the VS Code extension build and test commands, the desktop-app (Tauri) build, SDK build ordering, and the general working conventions that are not part of the always-loaded protected contract (codebase search hygiene, protobuf/glob patterns, global-state key plumbing, cancelled-message rendering patterns, expression-expansion lint repairs, VSIX packaging prerequisites). Use when running builds or tests, setting up a dev host, debugging environment assumptions, or before changing state keys, webview state plumbing, or packaging. Not for extension architecture or platform implementation details.
metadata:
  references: operations
---

# ClineMM Repository Operations

Load the reference only when that specific operational area is in play.

| Task | Read |
| --- | --- |
| Running builds, lint, typecheck, unit/integration/e2e tests; SDK build ordering | `references/operations.md` |
| Cloud-agent environment (X display, tmux, known cloud test artifacts) | `references/operations.md` — *Cloud Agent Instructions* |
| VS Code extension dev-host launch and GUI behaviour | `references/operations.md` — *VS Code extension* |
| Desktop app (Tauri) headless vs native build, Rust toolchain, system libs | `references/operations.md` — *Desktop app* |
| Searching the codebase without drowning in build output | `references/operations.md` — *Searching the Codebase* |
| Adding a global state key, wiring a settings toggle through webview + CLI paths | `references/operations.md` — *Adding New Global State Keys* |
| `StateManager` cache vs direct `globalState` access | `references/operations.md` — *StateManager Cache vs Direct globalState Access* |
| Rendering a cancelled/interrupted chat message | `references/operations.md` — *ChatRow Cancelled/Interrupted States* |
| Rewriting an expression into statement form under a lint rule | `references/operations.md` — *Preserve Declaration and Lifetime Semantics* |
| Comparing behaviour against a baseline commit (baseline isolation, temporary worktrees, protected stashes) | `references/operations.md` — *Baseline isolation* |
| VSIX packaging prerequisites (`dist/` must exist) | `references/operations.md` — *VSIX Packaging* |
| Desktop app (Tauri) headless vs native build, Rust toolchain, system libs | `references/operations.md` — *Desktop app* |

**Protected boundaries that apply to this skill's work.** Packaging is
operator-only. The always-loaded contract's protected invariants still apply
while using this skill — this skill only elaborates the operational method.

**Not applicable to:** extension architecture (see `clinemm-architecture`),
platform implementation (see `clinemm-extension-platform`), or release
publishing (see `publish-extension` / `publish-cli` / `publish-desktop`).
