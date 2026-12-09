---
name: clinemm-extension-platform
description: Platform-specific implementation guides for the ClineMM Cline extension — proxy-aware networking (fetch/getAxiosSettings, shared/net), file-backed storage (StateManager, StorageContext, global/workspace/secret keys, VSCode migration), gRPC/protobuf endpoint authoring (proto files, codegen, handlers, webview clients), Bun-vs-Node toolchain and runtime split, SDK transport integration qualification, and the VS Code debug harness. Use when adding a network call, adding or changing a persisted state key, adding a gRPC endpoint, touching build/tooling scripts, or driving the debug harness. Not for architecture, release packaging, or general repository conventions.
metadata:
  references: platform
---

# ClineMM Extension Platform

Load the reference only when that specific platform area is in play.

| Task | Read |
| --- | --- |
| Any new network call, proxy support, third-party HTTP client, or network test | `references/network.md` |
| Persisted state, secrets, workspace state, new state keys, VSCode storage migration | `references/storage.md` |
| New gRPC/protobuf endpoint, `.proto` change, codegen, handler, webview client call | `references/protobuf-development.md` |
| `bun` vs `node` in scripts, configs, docs, or comments; choosing a test runner | `references/bun-and-node.md` |
| SDK transport integration, `LocalRuntimeHost` composition, authority-boundary fixtures | `references/sdk-transport-integration.md` |
| The VS Code SDK adapter layer, SDK API lookup, `kb_search` conventions | `references/sdk-migration.md` |
| Driving the VS Code debug harness, breakpoints, `ext.evaluate`, screenshots | `references/debug-harness.md` |

**Protected boundaries that apply to this skill's work.** Network calls must go
through the proxy-aware wrappers, not the global `fetch`/default `axios`.
Persisted data must go through `StateManager`, not VS Code `ExtensionContext`
storage. Generated protobuf code is never hand-edited. These are invariants
from the always-loaded contract; this skill only elaborates the method.

**Not applicable to:** extension architecture (see `clinemm-architecture`),
release and packaging (see `publish-extension` / `publish-cli` /
`publish-desktop`), or repository conventions (see
`clinemm-repo-operations`).
