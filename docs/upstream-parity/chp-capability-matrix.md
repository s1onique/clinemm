# CHP capability matrix (generated)

**GENERATED — do not edit.** Human-authored claims live in
`factory/inventories/harness-parity/capabilities.json`; this file is a projection.

**NOT a parity, equivalence or availability assertion.** `comparison = UNQUALIFIED`
means exactly that: the contract has not been normalized and neither side has
two-sided qualified evidence. An absent anchor means UNMAPPED, never ABSENT.

## Pinned identities

| Repository | Ref | Commit | Tree |
|---|---|---|---|
| clinemm | main | `2767b0f3797b2278df961dd3edd9eeefcbe8f62c` | `1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a` |
| opencode | v2.6.6 | `bd15a6c20e7fc1af357e209f5627f184e644c40c` | `2ecf21f6f88ff20ee383e342f582af77cd90c9a2` |

## Candidates

| ID | Domain | Capability | OpenCode availability / evidence | ClineMM availability / evidence | Comparison | Intent |
|---|---|---|---|---|---|---|
| `surface.cli` | Surface | Interactive command-line harness | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.tui` | Surface | Terminal UI | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.desktop` | Surface | Standalone native desktop client | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.web` | Surface | Web client | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.sdk` | Surface | Programmatic SDK | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.api` | Surface | Server API | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (6 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.acp` | Surface | Agent Client Protocol adapter | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `surface.ide` | Surface | IDE integration | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.catalog` | Model | Model and provider catalogue | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.custom` | Model | Custom gateway/endpoint | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.local` | Model | Local model deployment support | REACHABLE_GATED / STATIC_PRODUCTION_PATH (10 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.auth` | Model | Provider authentication | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.switch` | Model | Model selection and switching | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (2 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.reasoning` | Model | Reasoning effort/configuration | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.cache` | Model | Prompt caching and cache options | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.usage` | Model | Usage and cost accounting | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `provider.warming` | Model | Model cache warming | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADOPT |
| `agent.custom` | Agent | Custom agents | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.plan` | Agent | Plan/build modes | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.subagent` | Agent | Subagent lifecycle | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.subagent.depth` | Agent | Subagent depth limits | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADOPT |
| `agent.parallel.sessions` | Agent | Multiple concurrent sessions | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.skills` | Extensibility | Skill discovery and loading | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.instructions` | Context | Instruction discovery and precedence | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.commands` | Extensibility | Custom commands and arguments | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.plugin` | Extensibility | Plugin lifecycle and extension hooks | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.mcp.local` | Extensibility | Local MCP servers | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.mcp.remote` | Extensibility | Remote MCP servers | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.mcp.oauth` | Extensibility | MCP OAuth | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `agent.mcp.resources` | Extensibility | MCP resources and server instructions | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | ADAPT |
| `context.attachments` | Context | Prompt attachments | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `context.references` | Context | Named local/Git references | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `context.compaction` | Context | Automatic and manual context compaction | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `context.compaction.background` | Context | Background compaction | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADAPT |
| `context.compaction.objective` | Context | Objective/next-move preservation in compaction | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `context.media` | Context | Images and media in model context | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `context.search` | Context | Session search and history index | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.read` | Tools | File/directory read | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.glob` | Tools | File glob | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADOPT |
| `tool.grep` | Tools | Content search | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.edit` | Tools | File edit | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.write` | Tools | File write | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.patch` | Tools | Patch application | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.shell` | Tools | Shell command execution | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.webfetch` | Tools | Web fetch | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.websearch` | Tools | Web search | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.browser` | Tools | Interactive browser tool | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADAPT |
| `tool.question` | Tools | User questions | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `tool.codemode` | Tools | Code-mode execution/catalog | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADAPT |
| `tool.formatters` | Tools | Automatic file formatting | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | OPENCODE_ONLY | ADAPT |
| `workspace.worktree` | Workspace | Git worktree management | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `workspace.snapshot` | Workspace | Filesystem snapshots / undo and redo | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `workspace.diff` | Workspace | Session change/diff review | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.persistence` | Lifecycle | Persistent sessions | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.admission` | Lifecycle | Run and prompt admission | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.lifecycle` | Lifecycle | Run coordination and stop handling | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.recovery` | Lifecycle | Session recovery contract | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.background` | Lifecycle | Asynchronous jobs and background results | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.background.result` | Lifecycle | Background result delivery | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.history` | Lifecycle | History/fork/transfer | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (6 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.automation` | Lifecycle | Scheduled/workflow automation | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `session.remote` | Lifecycle | Remote server access | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `policy.permissions` | Authority | Allow/ask/deny tool permissions | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `policy.managed` | Authority | Centrally managed configuration/policy | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | ADOPT |
| `policy.provider` | Authority | Provider allow/deny policies | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (2 anchors) | OPENCODE_ONLY | ADOPT |
| `policy.directory` | Authority | Directory-scoped access controls | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (6 anchors) | PARTIAL_OVERLAP | KEEP |
| `policy.config` | Authority | Configuration discovery and precedence | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `policy.enterprise` | Authority | Enterprise SSO and gateway configuration | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `obs.logs` | Observability | Logs and diagnostics export | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `obs.trace` | Observability | Performance traces and profiling | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `ux.themes` | UX | Themes | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `ux.notifications` | UX | Notifications | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | ADOPT |
| `ux.dictation` | UX | Voice dictation | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | ADAPT |
| `ux.review` | UX | Native review and annotations | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `ux.terminal` | UX | Integrated terminal surface | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `ux.inbox` | UX | Inbox for pending interactions | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `ux.workspace.picker` | UX | Project and workspace switching | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | ADOPT |
| `ux.updates` | UX | Client auto-update | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.completion.elm` | Verification | Mandatory Elm completion decision on selected VS Code path | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (7 anchors) | CLINEMM_ONLY | KEEP |
| `cm.verification.twl` | Verification | Task work-ledger with host-owned qualification | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.verification.formal` | Verification | Dafny models and executable correspondence/adversarial packaging gate | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | CLINEMM_ONLY | KEEP |
| `cm.approval.revision` | Authority | Revision-bound tool approval identity | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.admission.durable` | Lifecycle | Durable job lifecycle persistence boundary | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.background.elm` | Authority | Elm-backed background notification consumption | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (4 anchors) | CLINEMM_ONLY | KEEP |
| `cm.continuation.cardinality` | Lifecycle | Continuation-cardinality authority | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (6 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.sandbox` | Authority | Host sandbox selection and macOS Seatbelt boundary | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | CLINEMM_ONLY | KEEP |
| `cm.capture.provider` | Observability | Provider-request capture and summary export | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | CLINEMM_ONLY | KEEP |
| `cm.capture.incident` | Observability | Incident capture and export | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.qualification.cq` | Verification | Continuous qualification substrate | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.sdk.freshness` | Verification | SDK artifact freshness verification | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (2 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (2 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.policy.shadow` | Context | HEP compaction policy observation / shadow | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | CLINEMM_ONLY | KEEP |
| `cm.semantic.navigation` | Tools | Editor-backed semantic navigation | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (2 anchors) | CLINEMM_ONLY | KEEP |
| `cm.instructions.provenance` | Authority | Instruction provenance binding | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (5 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.resource.admission` | Authority | Resource admission control | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH (3 anchors) | PARTIAL_OVERLAP | KEEP |
| `cm.verification.baseline` | Verification | Baseline-relative qualification: pure decision relation, typed relative receipt representation, and host-owned gated admission/settlement methods (no established ordinary production invocation) | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | CODE_PRESENT_UNREACHABLE / STATIC_PRODUCTION_PATH (10 anchors) | UNQUALIFIED | KEEP |
| `cm.verification.verifiedexecution` | Verification | Verified Execution: host-verifiable engineering qualification requirement | ABSENT_WITHIN_DECLARED_SCOPE / STATIC_PRODUCTION_PATH (1 anchor) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (6 anchors) | CLINEMM_ONLY | KEEP |
| `provider.discovery` | Model | Endpoint model-list discovery | REACHABLE_GATED / STATIC_PRODUCTION_PATH (3 anchors) | REACHABLE_GATED / STATIC_PRODUCTION_PATH (4 anchors) | PARTIAL_OVERLAP | KEEP |

## Anchor index

### `surface.cli`

- OpenCode: opencode-v2.6.6:packages/cli/package.json (blob 4202143dc828, ENTRYPOINT); opencode-v2.6.6:packages/cli/src/index.ts (blob 1440a9a4458e, ENTRYPOINT); opencode-v2.6.6:packages/cli/src/commands/commands.ts (blob 3f9282061160, REGISTRATION); opencode-v2.6.6:packages/cli/src/commands/handlers/default.ts (blob 2e66a105b266, CONSUMER); opencode-v2.6.6:packages/cli/src/commands/handlers/run.ts (blob a018101648f3, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/package.json (blob 6503b4b55096, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/index.ts (blob f4a028da1dbb, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/main.ts (blob c69719d29dcc, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/program.ts (blob b0940495a6ce, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/runtime/run-interactive.ts (blob f7922acefb59, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C7_CLI_ENTRYPOINTS_BOTH_SIDES_OPENCODE_RUN_COMMAND_VS_CLINEMM_MODE_INFERENCE

### `surface.tui`

- OpenCode: opencode-v2.6.6:packages/tui/package.json (blob 8c64fea84ae0, REGISTRATION); opencode-v2.6.6:packages/tui/src/index.tsx (blob e1350bcc2bb5, ENTRYPOINT); opencode-v2.6.6:packages/tui/src/app.tsx (blob 32eb1052fa20, EFFECT); opencode-v2.6.6:packages/cli/src/commands/handlers/default.ts (blob 2e66a105b266, ACTIVATION); opencode-v2.6.6:packages/tui/src/config/index.tsx (blob 546462f3ee63, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/index.tsx (blob 703511ff797a, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/root.tsx (blob 43fbfef5aae1, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/runtime/run-interactive.ts (blob f7922acefb59, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/components/status-bar.tsx (blob 0fd86d7ca1dd, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C7_TUI_BOTH_TERMINAL_UI_OPENCODE_PRIVATE_TUI_PACKAGE_VS_CLINEMM_APP_MODULE

### `surface.desktop`

- OpenCode: opencode-v2.6.6:packages/desktop/apps/desktop/Cargo.toml (blob 85d11d165258, ENTRYPOINT); opencode-v2.6.6:packages/desktop/apps/desktop/src/app.rs (blob f9e301759913, EFFECT); opencode-v2.6.6:packages/desktop/README.md (blob 5b26387f7ceb, DOC_PLATFORM_SCOPE)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/package.json (blob 7970d6a18714, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/src-tauri/Cargo.toml (blob d1815f342f8b, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/src-tauri/tauri.conf.json (blob 7e0be406428b, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/sidecar/index.ts (blob 4ff4b9a993d8, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/README.md (blob c5803142bfe6, DOC_PLATFORM_SCOPE)
- Contract normalized: YES
- Disposition: CHP02C7_DESKTOP_OPENCODE_PRIMARY_RUNE_CLIENT_VS_CLINEMM_TAURI_EXAMPLE_SHELL_BETA

### `surface.web`

- OpenCode: opencode-v2.6.6:packages/cli/src/services/web-ui.ts (blob ab76a40db02c, EFFECT); opencode-v2.6.6:packages/desktop/apps/web/src/web.rs (blob aff1bd68aff0, EFFECT); opencode-v2.6.6:packages/cli/src/commands/handlers/pair.ts (blob 2a208a80dd9b, ENTRYPOINT); opencode-v2.6.6:packages/server/src/auth.ts (blob b55a88a295e9, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/package.json (blob 312efa891b85, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/src/server.ts (blob 669846a64472, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/src/server/http.ts (blob 9aa88b97d92c, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/src/server/browser-auth.ts (blob 628e8f9b6675, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C7_WEB_OPENCODE_SELFHOSTED_RUNE_WEB_VS_CLINEMM_HUB_BROWSER_DASHBOARD

### `surface.sdk`

- OpenCode: opencode-v2.6.6:packages/sdk/package.json (blob 12d0099c87f0, ENTRYPOINT); opencode-v2.6.6:packages/sdk/src/index.ts (blob 937560cf4798, ENTRYPOINT); opencode-v2.6.6:packages/sdk/src/contracts.ts (blob c0d77612e2b1, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/sdk/package.json (blob 75136a20e16a, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/sdk/src/index.ts (blob 863f12eff334, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/ClineCore.ts (blob 9151840ec035, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C7_SDK_OPENCODE_CLIENT_BINDINGS_AND_EMBEDDED_ENVIRONMENTS_VS_CLINEMM_CORE_ALIAS

### `surface.api`

- OpenCode: opencode-v2.6.6:packages/server/src/api.ts (blob 2e137d08e02d, REGISTRATION); opencode-v2.6.6:packages/server/src/handlers.ts (blob b31218d448ee, EFFECT); opencode-v2.6.6:packages/server/src/auth.ts (blob b55a88a295e9, POLICY_DECISION); opencode-v2.6.6:packages/cli/src/commands/handlers/api.ts (blob 27a95d4e6546, ENTRYPOINT); opencode-v2.6.6:packages/protocol/openapi.json (blob 223e23ae8278, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/src/server.ts (blob 669846a64472, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/src/server/http.ts (blob 9aa88b97d92c, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cline-hub/src/server/browser-auth.ts (blob 628e8f9b6675, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/hub-server-transport.ts (blob 500d9a68e845, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/browser-websocket.ts (blob eaf8de918a9d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/hub-websocket-server.ts (blob c71a5ddfc433, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C7_API_OPENCODE_OPENAPI_HTTP_SSE_VS_CLINEMM_HUB_WS_COMMAND_TRANSPORT_AND_DASHBOARD

### `surface.acp`

- OpenCode: opencode-v2.6.6:packages/cli/src/acp/agent.ts (blob bbfd4b2537e9, EFFECT); opencode-v2.6.6:packages/cli/src/commands/handlers/acp.ts (blob d729c7c99f3e, ENTRYPOINT); opencode-v2.6.6:packages/cli/src/index.ts (blob 1440a9a4458e, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/program.ts (blob b0940495a6ce, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/main.ts (blob c69719d29dcc, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/acp/index.ts (blob 4aabec2d2780, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/acp/acpAgent.ts (blob 1469f2c9cc05, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/acp/permissions.ts (blob b1e109ab0cb0, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C7_ACP_BOTH_STDIO_BRIDGES_OPENCODE_EXPLICIT_METHOD_TABLE_VS_CLINEMM_CLI_FLAG

### `surface.ide`

- OpenCode: opencode-v2.6.6:sdks/vscode/package.json (blob 512479f2af11, ENTRYPOINT); opencode-v2.6.6:sdks/vscode/src/extension.ts (blob e8aeee9aa243, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/package.json (blob 7d5af2685a6e, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/hosts/vscode/hostbridge/workspace/openTerminalPanel.ts (blob dd008c3392a2, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C7_IDE_CLINEMM_NATIVE_SIDEBAR_EXTENSION_VS_OPENCODE_TERMINAL_LAUNCH_HELPER

### `provider.catalog`

- OpenCode: opencode-v2.6.6:packages/core/src/models-dev.ts (blob 8642915e6775, EFFECT); opencode-v2.6.6:packages/core/src/provider.ts (blob b81ee2915b0e, ENTRYPOINT); opencode-v2.6.6:packages/schema/src/provider.ts (blob 26655194eaa3, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/builtins.ts (blob bc2dc4b332e1, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/model-registry.ts (blob 638a450c3d05, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/catalog/catalog-live.ts (blob ebfe37236bf8, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/catalog/model-id-aliases.ts (blob 0f82ade242cc, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/catalog/model-filters.ts (blob 4cb7a001801c, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_CATALOG_GENERATION_FETCH_AND_SELECTION_FILTER

### `provider.custom`

- OpenCode: opencode-v2.6.6:packages/schema/src/config/provider.ts (blob 92a2093bae30, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/provider.ts (blob b81ee2915b0e, ENTRYPOINT); opencode-v2.6.6:packages/core/src/model-resolver.ts (blob 5a95ca485dc6, CONSUMER); opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts (blob bd74338bf2a2, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/config.ts (blob 9eae50332ba3, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/factory-registry.ts (blob bfd7b045327d, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/compat.ts (blob 3a4565377772, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/providers/local-provider-registry.ts (blob d020fdf943d2, STATE_PERSISTENCE)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_CUSTOM_ENDPOINT_AND_OVERLAY_CONTRACT

### `provider.local`

- OpenCode: opencode-v2.6.6:packages/schema/src/config/provider.ts (blob 92a2093bae30, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/provider.ts (blob b81ee2915b0e, ENTRYPOINT); opencode-v2.6.6:packages/core/src/model-resolver.ts (blob 5a95ca485dc6, CONSUMER); opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts (blob bd74338bf2a2, EFFECT); opencode-v2.6.6:packages/core/src/plugin/provider/local.ts (blob 066fcdb9aa59, EFFECT); opencode-v2.6.6:packages/core/src/plugin/provider/ollama.ts (blob 815edcecd7da, EFFECT); opencode-v2.6.6:packages/core/src/plugin/provider/lmstudio.ts (blob e65943ee4bbd, EFFECT); opencode-v2.6.6:packages/core/src/plugin/provider/vllm.ts (blob 75a5ccfd941c, EFFECT); opencode-v2.6.6:packages/core/src/plugin/provider.ts (blob 8c064c67f09b, REGISTRATION); opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/builtins.ts (blob bc2dc4b332e1, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/llms/provider-defaults.ts (blob 402c3d39c8a4, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/providers/local-provider-registry.ts (blob d020fdf943d2, STATE_PERSISTENCE)
- Contract normalized: YES
- Disposition: CHP02C5_CORRECTED_NATIVE_LOCAL_PROVIDER_MODULES_REGISTERED_IN_OPENCODE

### `provider.auth`

- OpenCode: opencode-v2.6.6:packages/core/src/credential.ts (blob c790e9a1d3c6, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/credential/sql.ts (blob f479a113aca4, STATE_PERSISTENCE); opencode-v2.6.6:packages/schema/src/provider.ts (blob 26655194eaa3, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/auth/provider-auth-registry.ts (blob eb90ffec9e9b, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/storage/provider-settings-manager.ts (blob e201c5145a2e, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/config.ts (blob 9eae50332ba3, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_CREDENTIAL_STORE_REFRESH_AND_PROVIDER_BINDING

### `provider.switch`

- OpenCode: opencode-v2.6.6:packages/core/src/model-resolver.ts (blob 5a95ca485dc6, POLICY_DECISION); opencode-v2.6.6:packages/core/src/session/session.ts (blob c35e29997b34, EFFECT); opencode-v2.6.6:packages/schema/src/config/provider.ts (blob 92a2093bae30, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-provider-change-coordinator.ts (blob 6ca195a2eea3, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-provider-change-coordinator.ts (blob 6ca195a2eea3, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_SESSION_SELECTION_SWITCH_AND_INFLIGHT_POLICY

### `provider.reasoning`

- OpenCode: opencode-v2.6.6:packages/core/src/variant.ts (blob f3cc2fe9e8e4, POLICY_DECISION); opencode-v2.6.6:packages/ai/src/effort-updates.ts (blob 2c722ce18c01, EFFECT); opencode-v2.6.6:packages/schema/src/config/provider.ts (blob 92a2093bae30, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/config.ts (blob 9eae50332ba3, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/compat.ts (blob 3a4565377772, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/model-facts.ts (blob 26b1678cbb04, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_REASONING_CONTROLS_VARIANTS_AND_EFFORT_MAPPING

### `provider.cache`

- OpenCode: opencode-v2.6.6:packages/ai/src/cache-policy.ts (blob 8ca0ad0177f0, POLICY_DECISION); opencode-v2.6.6:packages/ai/src/protocols/utils/cache.ts (blob 18a4b8cd8b04, EFFECT); opencode-v2.6.6:packages/schema/src/provider.ts (blob 26655194eaa3, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/config.ts (blob 9eae50332ba3, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/routing/anthropic-compatible.ts (blob 9a097133239d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/routing/bedrock-cache-point.ts (blob e2a1087e1203, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/model-capabilities.ts (blob 2108be06e766, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/cache-economics-export.ts (blob 5594dd9641be, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_CACHE_PLACEMENT_TTL_AND_READBACK

### `provider.usage`

- OpenCode: opencode-v2.6.6:packages/ai/src/schema/events.ts (blob 2ba932fe3f33, POLICY_DECISION); opencode-v2.6.6:packages/ai/src/cost.ts (blob 8e7d5b7f4916, EFFECT); opencode-v2.6.6:packages/core/src/models-dev.ts (blob 8642915e6775, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/ai-sdk.ts (blob 2b9699f0d217, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/usage-observability-capture.ts (blob 61aeaf5537d3, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/billing.ts (blob 7e058e8b0db1, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/cache-usage-evidence-source.ts (blob 763fb5b15442, STATE_PERSISTENCE)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_USAGE_NORMALIZATION_PRICING_AND_AVAILABILITY_CLASSES

### `provider.warming`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/warming.ts (blob 25098c26c839, EFFECT); opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/schema/src/provider.ts (blob 26655194eaa3, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/config.ts (blob 9eae50332ba3, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C4_INSPECTED_OPENCODE_WARMING_PLUGIN_CLINEMM_ABSENT_DECLARED_SCOPE

### `agent.custom`

- OpenCode: opencode-v2.6.6:packages/core/src/config/plugin/agent.ts (blob b20be6755654, REGISTRATION); opencode-v2.6.6:packages/core/src/agent.ts (blob 5100b353e110, CONSUMER); opencode-v2.6.6:packages/core/src/plugin/plan.ts (blob da0559ee8533, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/team/configured-agent-config.ts (blob 8984dc595ecb, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/team/configured-agent-tool.ts (blob 1138343dadc5, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/orchestration/runtime-builder.ts (blob 8249120909a5, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C6_CUSTOM_AGENTS_DEFINED_VIA_CONFIG_MARKDOWN_BOTH_SIDES

### `agent.plan`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/plan.ts (blob da0559ee8533, EFFECT); opencode-v2.6.6:packages/core/src/agent.ts (blob 5100b353e110, CONSUMER); opencode-v2.6.6:packages/core/src/config/plugin/agent.ts (blob b20be6755654, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/orchestration/runtime-builder.ts (blob 8249120909a5, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/command-guard-extension.ts (blob ace0b0b39ac0, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/runtime/interactive/mode.ts (blob 2e1b79a0ffa7, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C6_PLAN_MODE_OPENCODE_AGENT_PERMISSION_VS_CLINEMM_SESSION_MODE_COMMAND_GUARD

### `agent.subagent`

- OpenCode: opencode-v2.6.6:packages/core/src/session/subagent-job.ts (blob 79b78de50629, EFFECT); opencode-v2.6.6:packages/core/src/session/subagent-job.ts (blob 79b78de50629, ACTIVATION); opencode-v2.6.6:packages/core/src/session/subagent-completion.ts (blob 9e17daf3f8ef, CONSUMER); opencode-v2.6.6:packages/core/src/tool/plugin/subagent.ts (blob b8053e002e6d, ENTRYPOINT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/team/team-child-session-manager.ts (blob 67332ab313b5, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/team/team-session-coordinator.ts (blob 5bd295fd57ab, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/team/spawn-agent-tool.ts (blob 5fac9d884f0d, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:docs/features/subagents.mdx (blob 2469b7ef119b, DOC_READ_HEADING_INDEX)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_SUBAGENT_LIFECYCLE_AND_HOST_SURFACE

### `agent.subagent.depth`

- OpenCode: opencode-v2.6.6:packages/core/src/session/subagent-depth.ts (blob 5112dfdbbf68, POLICY_DECISION); opencode-v2.6.6:packages/core/src/tool/plugin/subagent.ts (blob b8053e002e6d, EFFECT); opencode-v2.6.6:packages/core/src/config/normalize.ts (blob 59391d856374, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/team/team-child-session-manager.ts (blob 67332ab313b5, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_OPENCODE_DEPTH_LIMIT_CLINEMM_ABSENT_DECLARED_SCOPE

### `agent.parallel.sessions`

- OpenCode: opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, POLICY_DECISION); opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, ACTIVATION); opencode-v2.6.6:packages/core/src/session/run-coordinator.ts (blob f6cc4f028171, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/host/runtime-host.ts (blob a58ccbf4edf9, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/host/local-runtime-host.ts (blob 6e384ec40c06, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_CONCURRENT_SESSIONS_NOT_THROUGHPUT

### `agent.skills`

- OpenCode: opencode-v2.6.6:packages/core/src/skill.ts (blob 2f7ecf1ee3ab, EFFECT); opencode-v2.6.6:packages/core/src/config/plugin/skill.ts (blob 4af2ad957a81, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/skill.ts (blob 9a772c6649cb, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/agent-plugin/agent-skill.ts (blob e28a0efc46c3, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/agent-plugin/loader.ts (blob d1261981692f, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/shared/src/storage/paths.ts (blob 70be08899849, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C6_SKILL_DISCOVERY_AND_MODEL_FACING_SKILL_TOOL_BOTH_SIDES

### `agent.instructions`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/instruction-discovery.ts (blob ea384f200027, EFFECT); opencode-v2.6.6:packages/core/src/session/instructions.ts (blob 8d4293779a01, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/config/user-instruction-plugin.ts (blob d581bfdc5b98, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts (blob 4be888687d6c, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/agents/src/agent-runtime.ts (blob 634872152c58, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C5_INSTRUCTIONS_DISCOVERY_AND_PROVENANCE_COMPARED

### `agent.commands`

- OpenCode: opencode-v2.6.6:packages/core/src/config/plugin/command.ts (blob 04014515ee1d, REGISTRATION); opencode-v2.6.6:packages/core/src/command.ts (blob a959332cf954, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/builtin-slash-commands.ts (blob 95cc3dda2f7d, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/slash-command-expansion.ts (blob 9e8ec058f401, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/config/runtime-commands.ts (blob 7419d50ec054, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/config/user-instruction-service.ts (blob ad6ff4e923ed, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C6_NAMED_COMMAND_EXPANSION_BOTH_SIDES_OPENCODE_HAS_PER_COMMAND_AGENT_MODEL_OVERRIDE

### `agent.plugin`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin.ts (blob 2cfa79eba3b0, EFFECT); opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/plugin/plugin-loader.ts (blob 35a4a34a3bbc, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/plugin/plugin-config-loader.ts (blob d86e3186c716, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/plugin/plugin-contributions.ts (blob e54ccd2f27c6, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/plugin.ts (blob 1fc74cb0ceda, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C6_EXECUTABLE_PLUGIN_REGISTRIES_BOTH_SIDES_CLINEMM_SPLITS_EXECUTABLE_VS_DECLARATIVE_PACKAGES

### `agent.mcp.local`

- OpenCode: opencode-v2.6.6:packages/core/src/mcp/index.ts (blob f2f24b33b817, EFFECT); opencode-v2.6.6:packages/core/src/mcp/stdio.ts (blob 11e1717f78f2, EFFECT); opencode-v2.6.6:packages/core/src/config/plugin/mcp.ts (blob 8806276f3527, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/mcp.ts (blob afe3e3373e18, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/config-loader.ts (blob f90c526869af, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/manager.ts (blob 8aff8f1a93c3, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/tools.ts (blob 5ae487280b5e, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/mcp.ts (blob 4f16d2a7e101, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C6_LOCAL_STDIO_MCP_CLIENT_TOOL_REGISTRATION_BOTH_SIDES

### `agent.mcp.remote`

- OpenCode: opencode-v2.6.6:packages/core/src/mcp/pool.ts (blob b348b5b2b0de, EFFECT); opencode-v2.6.6:packages/core/src/mcp/client.ts (blob b947e023595f, EFFECT); opencode-v2.6.6:packages/core/src/config/plugin/mcp.ts (blob 8806276f3527, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/config-loader.ts (blob f90c526869af, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/client.ts (blob 76f82111bb5f, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/manager.ts (blob 8aff8f1a93c3, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-mcp-coordinator.ts (blob 40fe87ab691d, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C6_REMOTE_MCP_TRANSPORT_HTTP_SSE_BOTH_SIDES

### `agent.mcp.oauth`

- OpenCode: opencode-v2.6.6:packages/core/src/mcp/oauth.ts (blob 55142c4cb4dd, EFFECT); opencode-v2.6.6:packages/core/src/oauth/loopback.ts (blob 074ba0138ca4, EFFECT); opencode-v2.6.6:packages/core/src/mcp/index.ts (blob f2f24b33b817, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/oauth.ts (blob f78c92b44283, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/config-loader.ts (blob f90c526869af, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/mcp.ts (blob 4f16d2a7e101, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C6_MCP_OAUTH_CLIENT_FLOW_BOTH_SIDES_DISTINCT_FROM_GENERIC_PROVIDER_OAUTH

### `agent.mcp.resources`

- OpenCode: opencode-v2.6.6:packages/core/src/mcp/index.ts (blob f2f24b33b817, EFFECT); opencode-v2.6.6:packages/core/src/tool/plugin/mcp-resource.ts (blob ef28a6c9e421, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/config-loader.ts (blob f90c526869af, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/manager.ts (blob 8aff8f1a93c3, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/client.ts (blob 76f82111bb5f, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/mcp/apps.ts (blob 72935387d2f2, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C6_MCP_RESOURCES_BOTH_SIDES_OPENCODE_HAS_PROMPTS_INSTRUCTIONS_AND_MODEL_FACING_RESOURCE_TOOLS

### `context.attachments`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/session/asset.ts (blob 00a531108a9d, EFFECT); opencode-v2.6.6:packages/core/src/session/media-limit.ts (blob fa455a980d02, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/context/basic-compaction.ts (blob 31050c3c59db, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/context/compaction-shared.ts (blob b27fbbe6e3a0, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/file-read.ts (blob 1808ae712f92, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_ATTACHMENT_BLOCKS_COMPARED_COMPACTION_RETENTION_DIFFERS

### `context.references`

- OpenCode: opencode-v2.6.6:packages/core/src/config/plugin/reference.ts (blob 4c8c35032fb3, REGISTRATION); opencode-v2.6.6:packages/core/src/reference.ts (blob e436ddb971a8, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/mentions/index.ts (blob c5b29dc2e977, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/workspace/mention-enricher.ts (blob 9172c8ab7211, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_NAMED_REFERENCE_RESOLUTION_COMPARED_OPENCODE_REFERENCE_VS_CLINEMM_MENTION

### `context.compaction`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/session/compaction.ts (blob d9f068fc122b, EFFECT); opencode-v2.6.6:packages/core/src/session/context.ts (blob 97e16f908155, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/index.ts (blob 43da2a2ad548, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/context/compaction.ts (blob e89bd07681df, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/context/basic-compaction.ts (blob 31050c3c59db, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-compaction.ts (blob 816d96449b33, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C5_COMPACTION_TRIGGERS_AND_DERIVED_CONTEXT_COMPARED_HISTORY_ROLLBACK_SEPARATE

### `context.compaction.background`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/session/compaction.ts (blob d9f068fc122b, EFFECT); opencode-v2.6.6:packages/core/src/session/compaction-background.ts (blob 511d58d91809, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-compaction-coordinator.ts (blob ea2c7bcf1b60, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C5_OPENCODE_BACKGROUND_SUMMARY_ARM_AND_PROMOTE_NO_CLINEMM_EQUIVALENT

### `context.compaction.objective`

- OpenCode: opencode-v2.6.6:packages/core/src/session/compaction.ts (blob d9f068fc122b, ACTIVATION); opencode-v2.6.6:packages/core/src/session/compaction-background.ts (blob 511d58d91809, CONSUMER); opencode-v2.6.6:packages/core/src/session/context.ts (blob 97e16f908155, ACTIVATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-compaction-coordinator.ts (blob ea2c7bcf1b60, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-compaction.ts (blob 816d96449b33, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/hep-compaction-shadow.ts (blob 76424291510c, STRUCTURAL); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy (blob b647e1d5a60b, FORMAL_MODEL)
- Contract normalized: YES
- Disposition: CHP02C2_COMPACTION_SHADOW_OBSERVATIONAL_CONSUMER_FACT_AVAILABILITY_UNKNOWN

### `context.media`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/session/media-limit.ts (blob fa455a980d02, POLICY_DECISION); opencode-v2.6.6:packages/core/src/tool/read-filesystem.ts (blob b8e02d2bfbd3, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/file-read.ts (blob 1808ae712f92, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/context/compaction-shared.ts (blob b27fbbe6e3a0, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_MEDIA_LIMITS_COMPARED_OPENCODE_BOUNDS_VS_CLINEMM_BLOCK_TYPING

### `context.search`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/session/search-index.ts (blob 6b2327f4ce80, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/handlers/context.ts (blob c8783d2b9fc4, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/hub-server-transport.ts (blob 500d9a68e845, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/search/session-history-search.ts (blob a2096a8491b1, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_SESSION_FULL_TEXT_INDEX_CONTRACTS_COMPARED_NO_QUALITY_CLAIM

### `tool.read`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/read.ts (blob 9c8d8e8c7546, EFFECT); opencode-v2.6.6:packages/core/src/tool/read-filesystem.ts (blob b8e02d2bfbd3, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/file-read.ts (blob 1808ae712f92, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/output-limits.ts (blob 2168661b005a, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C5_STATIC_READ_PAGING_COMPARED_OPENCODE_CURSOR_VS_CLINEMM_RANGE

### `tool.glob`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/glob.ts (blob 55e4ba1e71f8, EFFECT); opencode-v2.6.6:packages/core/src/tool/search.ts (blob f634a19b39c4, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C5_OPENCODE_FIRST_CLASS_GLOB_NO_CLINEMM_COUNTERPART_DECLARED_SCOPE

### `tool.grep`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/grep.ts (blob e6339f49783b, EFFECT); opencode-v2.6.6:packages/core/src/ripgrep.ts (blob 7ccd36b09966, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/search.ts (blob 475b5f4b0cc2, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_STATIC_GREP_CONTRACT_COMPARED_MULTI_QUERY_VS_PATTERN_INCLUDE

### `tool.edit`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, ACTIVATION); opencode-v2.6.6:packages/core/src/tool/plugin/edit.ts (blob 390acaeef506, CONSUMER); opencode-v2.6.6:packages/core/src/tool/plugin/patch.ts (blob 963b691b2d50, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/editor.ts (blob 53f60ff57342, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/source-revision.ts (blob 98019985d29d, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/editor-path-authority.ts (blob c4655719aa27, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/editor-auto-approval-policy.ts (blob fe8b9a58dcd7, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C2_COMPARED_EDIT_REVISION_CONTRACT_EXACT_MATCH_VS_OPTIONAL_REVISION_GUARD

### `tool.write`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/write.ts (blob 09c3c474feb6, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/editor.ts (blob 53f60ff57342, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/source-revision.ts (blob 98019985d29d, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C5_WRITE_VS_EDITOR_CREATE_OPERATION_COMPARED_NO_UNIVERSAL_REVISION_CLAIM

### `tool.patch`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/patch.ts (blob 963b691b2d50, EFFECT); opencode-v2.6.6:packages/core/src/tool/patch-grammar.txt (blob 5aa41b0af797, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/apply-patch.ts (blob feacaae4ec3b, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/apply-patch-parser.ts (blob e81ac4d7e096, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_PATCH_GRAMMAR_VS_APPLY_PATCH_SINGLE_FILE_EDITOR_SEPARATED

### `tool.shell`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/shell.ts (blob 73d251978ec4, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/bash.ts (blob 03a531dd091f, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/run-command-execution-controller.ts (blob 7e0adee51f13, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/tools/tool-approval.ts (blob 1867dd0126de, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C5_SHELL_TIMEOUT_BACKGROUND_MOVE_COMPARED_NO_NEW_SAFETY_CLAIM

### `tool.webfetch`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/webfetch.ts (blob 74faaab1a91d, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/executors/web-fetch.ts (blob f75e0b21c68d, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_WEBFETCH_BOUNDS_COMPARED_STATIC_SCOPE_ONLY

### `tool.websearch`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/websearch.ts (blob 76ba937c1778, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/builtins.ts (blob bc2dc4b332e1, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/message-translator.ts (blob b8ae42f227a0, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-tool-policies.ts (blob 9f7da73b04d5, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP02C5_HOST_SEARCH_TOOL_VS_CLINEMM_PROVIDER_NATIVE_WEB_SEARCH_ROUTE

### `tool.browser`

- OpenCode: opencode-v2.6.6:packages/plugin-browser/src/index.ts (blob 3ef7c6b8779e, REGISTRATION); opencode-v2.6.6:packages/plugin-browser/src/tools.ts (blob d9de4d740ad3, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C5_OPENCODE_BROWSER_PLUGIN_TOOLS_NO_CLINEMM_MODEL_FACING_EQUIVALENT

### `tool.question`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/plugin/question.ts (blob fc8491a7a0fa, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/schemas.ts (blob 6b6f4270eb18, CONTRACT)
- Contract normalized: YES
- Disposition: CHP02C5_QUESTION_BOUNDARY_COMPARED_CLINEMM_ADDS_EXPLICIT_SUBMIT_TOOL

### `tool.codemode`

- OpenCode: opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/tool/runtime.ts (blob 7e3920a80639, EFFECT); opencode-v2.6.6:packages/codemode/src/codemode/tool.ts (blob 0e1b596eb10c, EFFECT); opencode-v2.6.6:packages/core/src/tool/plugin/codemode-agents.ts (blob 9ba52e6cddf5, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/tools/definitions.ts (blob 12317d03606c, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C5_OPENCODE_CODEMODE_TYPED_TOOL_INTERFACE_NO_CLINEMM_EQUIVALENT

### `tool.formatters`

- OpenCode: opencode-v2.6.6:packages/core/src/config/plugin/formatter.ts (blob 95abb16709f2, REGISTRATION); opencode-v2.6.6:packages/core/src/formatter.ts (blob a03ac7c1a959, EFFECT); opencode-v2.6.6:packages/core/src/formatter/builtins.ts (blob c74c5434bb5c, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/prompts/responses.ts (blob fe0857ca8115, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C5_OPENCODE_CONFIGURED_FORMATTER_REGISTRY_NO_CLINEMM_EQUIVALENT

### `workspace.worktree`

- OpenCode: opencode-v2.6.6:packages/core/src/worktree.ts (blob 6c5813844785, EFFECT); opencode-v2.6.6:packages/core/src/worktree.ts (blob 6c5813844785, ACTIVATION); opencode-v2.6.6:packages/core/src/worktree/strategies.ts (blob ce686e882c2b, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/controller/worktree/createWorktree.ts (blob f4be9116495c, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/controller/worktree/deleteWorktree.ts (blob 5679926b78c9, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/controller/worktree/listWorktrees.ts (blob 132c9b139b22, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/utils/git-worktree.ts (blob 248a2251dc20, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_FIRST_CLASS_WORKTREE_BOTH_DIFFERING_OWNERSHIP

### `workspace.snapshot`

- OpenCode: opencode-v2.6.6:packages/core/src/snapshot.ts (blob 93af4cefe9ca, EFFECT); opencode-v2.6.6:packages/core/src/snapshot.ts (blob 93af4cefe9ca, ACTIVATION); opencode-v2.6.6:packages/core/src/session/revert.ts (blob 39aaa7933351, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/checkpoint-restore.ts (blob 574acd5c1025, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/session-versioning-service.ts (blob 15f8a9da4d7a, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/runtime/interactive/session-runtime.ts (blob a282249a177f, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_GIT_TREE_SNAPSHOT_VS_CHECKPOINT_TRANSACTION

### `workspace.diff`

- OpenCode: opencode-v2.6.6:packages/core/src/session/diff.ts (blob 7945023f7cbb, EFFECT); opencode-v2.6.6:packages/core/src/snapshot.ts (blob 93af4cefe9ca, CONSUMER); opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, ENTRYPOINT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/checkpoint-diff.ts (blob 9c2d77ab6b61, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-checkpoints.ts (blob e5dd9b6d0539, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_SESSION_ASSOCIATED_DIFF_SURFACE

### `session.persistence`

- OpenCode: opencode-v2.6.6:packages/core/src/session/store.ts (blob 7d4984dc842e, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session/store.ts (blob 7d4984dc842e, ACTIVATION); opencode-v2.6.6:packages/core/src/session/sql.ts (blob 0f9a86ade2c8, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/services/persistence-service.ts (blob a94f33a45530, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/services/session-service.ts (blob d82b58e028d5, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/storage/sqlite-session-store.ts (blob 3cc7496a6f49, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/stores/conversation-store.ts (blob 7e38ece7fd8a, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/services/file-session-service.ts (blob 6928965f1afc, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_DURABLE_STORE_BOTH_SIDES_DIFFERING_TRANSCRIPT_SEAM

### `session.admission`

- OpenCode: opencode-v2.6.6:packages/core/src/session/inbox.ts (blob aac327795388, POLICY_DECISION); opencode-v2.6.6:packages/core/src/session/inbox.ts (blob aac327795388, ACTIVATION); opencode-v2.6.6:packages/core/src/session/sql.ts (blob 0f9a86ade2c8, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts (blob 1357fc1bd21a, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/host/local-runtime-host.ts (blob 6e384ec40c06, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-session-lifecycle.ts (blob 28e33be0bfa7, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_ADMISSION_QUEUE_VS_DURABLE_BACKLOG

### `session.lifecycle`

- OpenCode: opencode-v2.6.6:packages/core/src/session/run-coordinator.ts (blob f6cc4f028171, POLICY_DECISION); opencode-v2.6.6:packages/core/src/session/stop-tree.ts (blob 5ec5f76fb6dc, EFFECT); opencode-v2.6.6:packages/core/src/session/execution.ts (blob c01fcfb2ae69, CONSUMER); opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, ENTRYPOINT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-session-lifecycle.ts (blob 28e33be0bfa7, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/host/local-runtime-host.ts (blob 6e384ec40c06, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_RUN_COORDINATION_AND_RECURSIVE_STOP

### `session.recovery`

- OpenCode: opencode-v2.6.6:packages/core/src/session/store.ts (blob 7d4984dc842e, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session/store.ts (blob 7d4984dc842e, ACTIVATION); opencode-v2.6.6:packages/core/src/job/recovery.ts (blob 973d75bb0246, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session/execution/restart.ts (blob 82d5ba5ce8a3, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/durable-job-lifecycle-store.ts (blob 9643b75dc12f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/agents/src/agent-runtime.ts (blob 634872152c58, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/background-notify-coordinator.ts (blob 6a1e69468b9d, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_RESTART_RECOVERY_DURABLE_INTENT_VS_RESULT

### `session.background`

- OpenCode: opencode-v2.6.6:packages/core/src/job.ts (blob a53f89edfb60, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/job.ts (blob a53f89edfb60, ACTIVATION); opencode-v2.6.6:packages/core/src/session/background.ts (blob 06aeaba6e163, CONSUMER); opencode-v2.6.6:packages/core/src/job/recovery.ts (blob 973d75bb0246, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/command-job-manager.ts (blob cfb3d6fb9164, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/durable-job-lifecycle-store.ts (blob 9643b75dc12f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/background-notify-coordinator.ts (blob 6a1e69468b9d, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_ASYNC_WORK_TYPES_AND_LIFETIME

### `session.background.result`

- OpenCode: opencode-v2.6.6:packages/core/src/session/background-result.ts (blob e86b9d93cb4c, EFFECT); opencode-v2.6.6:packages/core/src/session/execution/restart.ts (blob 82d5ba5ce8a3, CONSUMER); opencode-v2.6.6:packages/core/src/session/inbox.ts (blob aac327795388, ENTRYPOINT); opencode-v2.6.6:packages/core/src/session/subagent-completion.ts (blob 9e17daf3f8ef, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/background-notify-coordinator.ts (blob 6a1e69468b9d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/durable-job-lifecycle-store.ts (blob 9643b75dc12f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_RESULT_DELIVERY_VS_SETTLEMENT_AUTHORITY

### `session.history`

- OpenCode: opencode-v2.6.6:packages/core/src/session.ts (blob acb0f3706e91, ENTRYPOINT); opencode-v2.6.6:packages/core/src/session/history.ts (blob d466fefad81a, CONSUMER); opencode-v2.6.6:packages/core/src/session/revert.ts (blob 39aaa7933351, EFFECT); opencode-v2.6.6:packages/core/src/session/transfer.ts (blob ddd132b1246e, EFFECT); opencode-v2.6.6:packages/core/src/session/move.ts (blob f0771c3abc18, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/session-versioning-service.ts (blob 15f8a9da4d7a, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/checkpoint-restore.ts (blob 574acd5c1025, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/fork-metadata.ts (blob f72c0145e15b, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/session/search/session-history-search.ts (blob a2096a8491b1, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/handlers/session-handlers.ts (blob 2a59f9919997, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/runtime/interactive/session-runtime.ts (blob a282249a177f, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_FORK_REWIND_TRANSFER_SURFACE_ADJUDICATED

### `session.automation`

- OpenCode: opencode-v2.6.6:packages/core/src/automation.ts (blob fe67a4106ef3, EFFECT); opencode-v2.6.6:packages/core/src/automation.ts (blob fe67a4106ef3, ACTIVATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/schedule.ts (blob 643fb7b533eb, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/schedule/handlers.ts (blob b500d02748ed, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/main.ts (blob c69719d29dcc, ACTIVATION)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_SCHEDULED_RUNS_IMPLEMENTATION_DEPTH_DELEGATED

### `session.remote`

- OpenCode: opencode-v2.6.6:packages/server/src/remote-access.ts (blob af685fe55ff0, POLICY_DECISION); opencode-v2.6.6:packages/server/src/remote-access.ts (blob af685fe55ff0, ACTIVATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/remote/remote-environments.ts (blob a632a03c10b0, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/remote/remote-environments.ts (blob a632a03c10b0, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/hub-server-transport.ts (blob 500d9a68e845, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/hub/server/hub-websocket-server.ts (blob c71a5ddfc433, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_REMOTE_ACCESS_SERVER_POLICY_VS_SSH_ENVIRONMENTS

### `policy.permissions`

- OpenCode: opencode-v2.6.6:packages/core/src/permission/policy.ts (blob 5f837d2bcf22, POLICY_DECISION); opencode-v2.6.6:packages/core/src/permission.ts (blob 97925518efec, CONSUMER); opencode-v2.6.6:packages/core/src/tool/plugin/read.ts (blob 9c8d8e8c7546, CONSUMER); opencode-v2.6.6:packages/core/src/config/normalize.ts (blob 59391d856374, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/instance.ts (blob 2dfe424b6039, ACTIVATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-tool-policies.ts (blob 9f7da73b04d5, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-session-lifecycle.ts (blob 28e33be0bfa7, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/editor-path-authority.ts (blob c4655719aa27, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/command-policy/command-policy.ts (blob 082a249a41e6, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/shared/AutoApprovalSettings.ts (blob 9a8a2b7517ac, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C1_REVIEWED_PARTIAL_OVERLAP_STATIC_SOURCE_VSCODE_HOST_PATH

### `policy.managed`

- OpenCode: opencode-v2.6.6:packages/core/src/managed-policy.ts (blob 9a9571d4c511, POLICY_DECISION); opencode-v2.6.6:packages/core/src/config/discovery.ts (blob 302a3a77d5c0, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/config/plugin/policy.ts (blob 7fccd1e3f2b8, CONSUMER); opencode-v2.6.6:packages/core/src/config/normalize.ts (blob 59391d856374, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/remote-config/integration.ts (blob 18ac31ded8c3, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/utils/enterprise.ts (blob 7baf666e4773, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/storage/remote-config/sdk-refresh.ts (blob b9a02a7e3493, ACTIVATION)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_HOSTED_REMOTE_CONFIG_VS_OS_MANAGED_POLICY

### `policy.provider`

- OpenCode: opencode-v2.6.6:packages/core/src/managed-policy.ts (blob 9a9571d4c511, POLICY_DECISION); opencode-v2.6.6:packages/core/src/config/normalize.ts (blob 59391d856374, POLICY_DECISION); opencode-v2.6.6:packages/core/src/config/plugin/policy.ts (blob 7fccd1e3f2b8, CONSUMER); opencode-v2.6.6:packages/core/src/config/discovery.ts (blob 302a3a77d5c0, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/context/summary-acceptance.ts (blob aae908ed5271, NEGATIVE_SEARCH); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/routing/provider-options.ts (blob c349f9d57b85, NEGATIVE_SEARCH)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_OPENCODE_ONLY_PROVIDER_USE_POLICY_NO_CLINEMM_PROVIDER_AUTHORITY

### `policy.directory`

- OpenCode: opencode-v2.6.6:packages/core/src/file-access.ts (blob 336871eb9806, POLICY_DECISION); opencode-v2.6.6:packages/core/src/permission/policy.ts (blob 5f837d2bcf22, POLICY_DECISION); opencode-v2.6.6:packages/core/src/permission.ts (blob 97925518efec, CONSUMER); opencode-v2.6.6:packages/core/src/instance.ts (blob 2dfe424b6039, ACTIVATION); opencode-v2.6.6:packages/core/src/config/normalize.ts (blob 59391d856374, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/editor-path-authority.ts (blob c4655719aa27, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/editor-auto-approval-policy.ts (blob fe8b9a58dcd7, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-interaction-coordinator.ts (blob ca70a1d9a15f, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/code-intelligence-tool.ts (blob 4c5b2ea074ad, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/shared/AutoApprovalSettings.ts (blob 9a8a2b7517ac, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/vscode-runtime-builder.ts (blob 43381b55bc2a, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_HOST_PATH_AUTHORITY_EXTERNAL_DIR_VS_EDIT_CONTAINMENT

### `policy.config`

- OpenCode: opencode-v2.6.6:packages/core/src/config/discovery.ts (blob 302a3a77d5c0, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/config/normalize.ts (blob 59391d856374, POLICY_DECISION); opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/settings/settings-service.ts (blob 4fe2fffbeddf, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/settings/index.ts (blob faf8f69858b9, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/cline-core/runtime-services.ts (blob 13e9211fe391, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/core/controller/file/refreshSkills.ts (blob 4efc8c66e7ca, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_CONFIG_DISCOVERY_PRECEDENCE_VS_TYPED_SETTINGS_SERVICE

### `policy.enterprise`

- OpenCode: opencode-v2.6.6:packages/core/src/identity.ts (blob d390dda9169d, EFFECT); opencode-v2.6.6:packages/core/src/config/integration.ts (blob decce86753d7, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/config/discovery.ts (blob 302a3a77d5c0, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/auth/provider-auth-registry.ts (blob eb90ffec9e9b, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/auth-service.ts (blob 6861c65c6528, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/utils/enterprise.ts (blob 7baf666e4773, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_IDENTITY_INTEGRATION_VS_PROVIDER_AUTH_AND_ENTERPRISE_REMOTE_CONFIG

### `obs.logs`

- OpenCode: opencode-v2.6.6:packages/desktop/features/export-logs/src/lib.rs (blob b5adf0a1d8cb, EFFECT); opencode-v2.6.6:packages/desktop/features/export-logs/src/redact/secrets.rs (blob 810d11277b36, POLICY_DECISION); opencode-v2.6.6:packages/desktop/features/export-logs/Cargo.toml (blob c30ee35e16ab, REGISTRATION); opencode-v2.6.6:packages/core/src/event-logger.ts (blob b187b26dfab4, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/shared/services/Logger.ts (blob cbed5019ca2d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/automatic-incident-export.ts (blob 888af1a71a7d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/incident-evidence-inventory.ts (blob c8ff40759d68, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_LOG_EMISSION_AND_REDACTED_DIAGNOSTIC_EXPORT

### `obs.trace`

- OpenCode: opencode-v2.6.6:packages/desktop/features/diag/src/capture/mod.rs (blob 88d5342d35b3, EFFECT); opencode-v2.6.6:packages/desktop/features/diag/src/lib.rs (blob bd1b54200bb7, REGISTRATION); opencode-v2.6.6:packages/desktop/features/diag/Cargo.toml (blob 6106b8581e6b, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/model-behavior-trace-runtime.ts (blob 5f9c684fe87b, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/package.json (blob 7d5af2685a6e, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_BOUNDED_TRACE_CAPTURE_AND_READBACK

### `ux.themes`

- OpenCode: opencode-v2.6.6:packages/theme/src/tui/index.ts (blob 16bc42d42a5a, REGISTRATION); opencode-v2.6.6:packages/theme/src/tui/select.ts (blob 8cc3b3a6f21b, EFFECT); opencode-v2.6.6:packages/tui/src/config/index.tsx (blob 546462f3ee63, CONFIG_DEFAULT); opencode-v2.6.6:packages/tui/src/theme/index.ts (blob 3c0e249056e6, CONSUMER); opencode-v2.6.6:packages/tui/src/theme/assets/dracula.json (blob 0e493194a512, CONFIG_DEFAULT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/themes.ts (blob 3b20c981db98, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/palette.ts (blob daa2f66c63fd, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/webview-ui/src/theme.css (blob b1a5610fd425, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C7_THEMES_SELECTABLE_TUI_THEMES_BOTH_VSCODE_WEBVIEW_INHERITS_HOST_THEME

### `ux.notifications`

- OpenCode: opencode-v2.6.6:packages/desktop/features/notifications/src/lib.rs (blob 69dbfcd95ebb, EFFECT); opencode-v2.6.6:packages/desktop/features/notifications/src/actions.rs (blob ffeddbf92c44, REGISTRATION); opencode-v2.6.6:packages/desktop/features/notifications/src/host.rs (blob 302930118117, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/lib/desktop-notifications.ts (blob e219428a3004, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/src-tauri/src/main.rs (blob bc6380efda95, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/app/page.tsx (blob ff522cd6246b, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C8_W0_CORRECTED_NOTIFICATIONS_PARTIAL_OVERLAP_CLINEMM_BETA_DESKTOP_NATIVE_DELIVERY

### `ux.dictation`

- OpenCode: opencode-v2.6.6:packages/desktop/features/dictation/src/lib.rs (blob d5a2eee55f2e, EFFECT); opencode-v2.6.6:packages/desktop/features/dictation/src/machine.rs (blob 767b675c7a88, POLICY_DECISION); opencode-v2.6.6:packages/desktop/features/dictation/src/delivery.rs (blob c355d6cfc625, EFFECT); opencode-v2.6.6:packages/desktop/features/dictation/src/view.rs (blob 93eeb579f3f8, CONSUMER); opencode-v2.6.6:packages/desktop/features/dictation/Cargo.toml (blob fc791c82057f, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/transcription.ts (blob 871da8c5a35f, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/index.ts (blob c4048d0936e4, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/components/views/chat/chat-input-bar.tsx (blob 45c6c83f379b, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/components/views/settings/voice-input-view.tsx (blob 212c54a89288, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/app/page.tsx (blob ff522cd6246b, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C8_W0_CORRECTED_DICTATION_PARTIAL_OVERLAP_CLINEMM_BETA_DESKTOP_GATED_COMPOSER_MIC

### `ux.review`

- OpenCode: opencode-v2.6.6:packages/desktop/features/review/src/engine.rs (blob 09accf266423, EFFECT); opencode-v2.6.6:packages/desktop/features/review/src/session/mod.rs (blob 3247925f436a, EFFECT); opencode-v2.6.6:packages/desktop/features/review/src/chrome.rs (blob 6ce91a808014, CONSUMER); opencode-v2.6.6:packages/desktop/features/review/src/mobile/mod.rs (blob 681914323219, EFFECT); opencode-v2.6.6:packages/desktop/features/review/Cargo.toml (blob 402d11cd068a, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/webview-ui/src/components/chat/DiffEditRow.tsx (blob 5f8f28abbafe, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/webview-ui/src/components/chat/ChatView.tsx (blob 069b52b02a2f, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/hosts/vscode/VscodeDiffContentProvider.ts (blob be776f8989e4, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C7_REVIEW_OPENCODE_DESKTOP_REVIEW_SURFACE_VS_CLINEMM_INLINE_DIFF_AND_HOST_MULTI_FILE_DIFF

### `ux.terminal`

- OpenCode: opencode-v2.6.6:packages/desktop/features/terminal-surface/src/lib.rs (blob ff948830b576, EFFECT); opencode-v2.6.6:packages/desktop/features/terminal-surface/src/grid/mod.rs (blob e7b81f21f626, EFFECT); opencode-v2.6.6:packages/desktop/features/terminal-surface/src/input.rs (blob c5fe892efe70, EFFECT); opencode-v2.6.6:packages/desktop/features/terminal-surface/src/persist/mod.rs (blob 5cf744925d21, STATE_PERSISTENCE); opencode-v2.6.6:packages/desktop/features/terminal-surface/Cargo.toml (blob 6969cc8f41eb, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/vscode-terminal-execution-mode.ts (blob 9c7cb4c49fba, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/hosts/vscode/hostbridge/workspace/executeCommandInTerminal.ts (blob e6b4a2b56fbb, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/hosts/vscode/terminal/VscodeTerminalManager.ts (blob eda39fdeb64f, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/hosts/vscode/hostbridge/workspace/openTerminalPanel.ts (blob dd008c3392a2, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/package.json (blob 7d5af2685a6e, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C7_TERMINAL_OPENCODE_BUILTIN_TERMINAL_SURFACE_VS_CLINEMM_VSCODE_HOST_TERMINAL

### `ux.inbox`

- OpenCode: opencode-v2.6.6:packages/desktop/features/inbox/src/lib.rs (blob 18ed131f7dc3, EFFECT); opencode-v2.6.6:packages/desktop/features/inbox/src/queue/machine/mod.rs (blob 6b6ae7f177e4, POLICY_DECISION); opencode-v2.6.6:packages/desktop/features/inbox/src/queue/view/mod.rs (blob a1388b89cae3, CONSUMER); opencode-v2.6.6:packages/desktop/features/inbox/src/send_failed/mod.rs (blob c6e917d12d49, STATE_PERSISTENCE); opencode-v2.6.6:packages/desktop/features/inbox/Cargo.toml (blob 8d9038b672ab, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/components/queued-prompts.tsx (blob 73080f1d99ed, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/tui/hooks/use-queued-prompts.ts (blob 3d3fc67df79d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/webview-ui/src/components/chat/ChatView.tsx (blob 069b52b02a2f, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C7_INBOX_SESSION_PROMPT_QUEUE_BOTH_SIDES_OPENCODE_OUTBOX_RECONCILIATION_VS_CLINEMM_TUI_QUEUE_STRIP

### `ux.workspace.picker`

- OpenCode: opencode-v2.6.6:packages/desktop/features/projects/src/home.rs (blob 3810481ef343, EFFECT); opencode-v2.6.6:packages/desktop/features/projects/src/remote_picker/view.rs (blob bf75b4dd3e67, CONSUMER); opencode-v2.6.6:packages/desktop/features/projects/Cargo.toml (blob ae3ad7f6bee6, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/app/page.tsx (blob ff522cd6246b, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/components/views/chat/workspace-selector.tsx (blob fd6118ee1d0d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/sidecar/workspace-picker.ts (blob fa18a081a455, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/components/views/chat/welcome-chat.tsx (blob fa46887437ec, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/examples/desktop-app/webview/components/views/chat/chat-input-bar.tsx (blob 45c6c83f379b, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C8_W0_CORRECTED_WORKSPACE_PICKER_PARTIAL_OVERLAP_CLINEMM_BETA_DESKTOP_WORKSPACE_SELECTOR

### `ux.updates`

- OpenCode: opencode-v2.6.6:packages/desktop/features/updater/src/lib.rs (blob a62d51fb564e, EFFECT); opencode-v2.6.6:packages/desktop/features/updater/src/apply.rs (blob bef4bdeb9260, EFFECT); opencode-v2.6.6:packages/desktop/features/updater/src/transport.rs (blob a08348c568f7, EFFECT); opencode-v2.6.6:packages/desktop/features/updater/src/requests.rs (blob 5ac9143195a3, CONSUMER); opencode-v2.6.6:packages/desktop/features/updater/Cargo.toml (blob 50b1d3fcd51b, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/commands/update.ts (blob 35aef9da8153, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/cli/src/main.ts (blob c69719d29dcc, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C7_UPDATES_OPENCODE_DESKTOP_UPDATER_VS_CLINEMM_CLI_PACKAGE_MANAGER_UPDATE_AND_MARKETPLACE_EXTENSION

### `cm.completion.elm`

- OpenCode: opencode-v2.6.6:packages/core/src/session/interaction-settlement.ts (blob be3748bcea2d, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/completion-authority/src/Authority.elm (blob 9f5d5229c265, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/completion-authority/src/Domain.elm (blob b907a49a721b, STRUCTURAL); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts (blob edc0f06c2ace, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-diagnostic-profile.ts (blob 93cefb112cc3, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-session-event-coordinator.ts (blob ccd43a58a91c, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts (blob 7baaa2ff0965, STRUCTURAL)
- Contract normalized: YES
- Disposition: CHP02C2_COMPLETION_AUTHORITY_ACTIVATION_CORRECTED_SCOPE_NARROWED

### `cm.verification.twl`

- OpenCode: opencode-v2.6.6:packages/core/src/session/inbox.ts (blob aac327795388, ACTIVATION); opencode-v2.6.6:packages/core/src/job.ts (blob a53f89edfb60, ACTIVATION); opencode-v2.6.6:packages/core/src/job/recovery.ts (blob 973d75bb0246, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session/background.ts (blob 06aeaba6e163, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/task-work-ledger/src/Transition.elm (blob ef3413a12294, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/task-work-ledger/src/Codec.elm (blob 1110f312756f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts (blob 9458eee2ce22, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts (blob af8ed036cfaf, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts (blob a33778c9a7e9, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C2_TWL_AVAILABILITY_DOWNGRADED_TO_GATED_PER_MODEL_IDENTITY_SCOPE

### `cm.verification.formal`

- OpenCode: opencode-v2.6.6:packages/ai/test/fixtures/recordings/meta-video/generates-a-video.json (blob 6e7baa61d1f8, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/gate/vtk-qualify.ts (blob b5eb7459dbf6, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/gate/kernels.ts (blob 8b10d759b4be, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/verification/aa01.auto-approval-authority.dfy (blob 4c2561382c90, FORMAL_MODEL); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/verification/aa01c3c4.correspondence.ts (blob 005a44e393c9, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C2_FORMAL_GATE_GATED_SCOPE_AND_BROAD_PERIMETER_RECEIPT

### `cm.approval.revision`

- OpenCode: opencode-v2.6.6:packages/core/src/permission.ts (blob 97925518efec, POLICY_DECISION); opencode-v2.6.6:packages/core/src/tool/plugin/read.ts (blob 9c8d8e8c7546, CONSUMER); opencode-v2.6.6:packages/core/src/instance.ts (blob 2dfe424b6039, ACTIVATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/approval-request-identity.ts (blob ffea12a46748, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/tool-approval-denial.ts (blob 6ce950ae6018, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/session-auto-approval.ts (blob 2251c3ca4c4a, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-tool-policies.ts (blob 9f7da73b04d5, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C1_COMPARED_PARTIAL_OVERLAP_STATIC_SOURCE

### `cm.admission.durable`

- OpenCode: opencode-v2.6.6:packages/core/src/session/inbox.ts (blob aac327795388, ACTIVATION); opencode-v2.6.6:packages/core/src/job/recovery.ts (blob 973d75bb0246, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/job.ts (blob a53f89edfb60, STATE_PERSISTENCE); opencode-v2.6.6:packages/core/src/session/background.ts (blob 06aeaba6e163, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/durable-job-lifecycle-store.ts (blob 9643b75dc12f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/background-notify-authority/src/Policy.elm (blob c0f50d0a1deb, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/background-notify-coordinator.ts (blob 6a1e69468b9d, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ACTIVATION)
- Contract normalized: YES
- Disposition: CHP02C2_DURABLE_ADMISSION_ACTIVATION_CORRECTED_SCOPE_NARROWED

### `cm.background.elm`

- OpenCode: opencode-v2.6.6:packages/core/src/session/background-result.ts (blob e86b9d93cb4c, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/background-notify-authority-elm.ts (blob 3fe977bf56c9, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/background-notify-coordinator.ts (blob 6a1e69468b9d, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/durable-job-lifecycle-store.ts (blob 9643b75dc12f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/SdkController.ts (blob 2ad389887040, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C3_INSPECTED_ELM_NOTIFY_AUTHORITY_ADAPTER_VS_OPENCODE_INBOX

### `cm.continuation.cardinality`

- OpenCode: opencode-v2.6.6:packages/core/src/session/run-coordinator.ts (blob f6cc4f028171, POLICY_DECISION); opencode-v2.6.6:packages/core/src/session/execution.ts (blob c01fcfb2ae69, ACTIVATION); opencode-v2.6.6:packages/core/src/session/interaction-settlement.ts (blob be3748bcea2d, CONSUMER)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/completion-continuation-control/src/Policy.elm (blob 73023ae90a4a, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/completion-authority/src/Authority.elm (blob 9f5d5229c265, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/completion-continuation-control-elm.ts (blob bb30205216f8, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sdk-session-event-coordinator.ts (blob ccd43a58a91c, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/continuation-cardinality-authority.ts (blob 5d5e8c5698b1, STRUCTURAL)
- Contract normalized: YES
- Disposition: CHP02C2_CONTINUATION_CARDINALITY_ACTIVATION_CORRECTED_DIAGNOSTIC_SEPARATED

### `cm.sandbox`

- OpenCode: opencode-v2.6.6:packages/core/src/permission/policy.ts (blob 5f837d2bcf22, NEGATIVE_SEARCH); opencode-v2.6.6:packages/desktop/apps/browser-engine/src/bin/opencode_browser_engine_helper.rs (blob dd3064014c9a, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/sandbox-policy.ts (blob 0df4e7c7dd0f, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/command-job-manager.ts (blob cfb3d6fb9164, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_CLINEMM_ONLY_HOST_SANDBOX_SELECTOR_NO_OPENCODE_OS_SANDBOX

### `cm.capture.provider`

- OpenCode: opencode-v2.6.6:packages/http-recorder/src/http/recorder.ts (blob bc215638ae07, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/provider-request-capture-export.ts (blob cff2a6cdd235, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/provider-request-capture.ts (blob 26972822f7fb, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/incident-evidence-inventory.ts (blob c8ff40759d68, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, CONFIG_DEFAULT)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_CLINEMM_ONLY_PROVIDER_REQUEST_CAPTURE_NO_OPENCODE_EQUIVALENT_LOCATED

### `cm.capture.incident`

- OpenCode: opencode-v2.6.6:packages/desktop/features/export-logs/src/lib.rs (blob b5adf0a1d8cb, EFFECT); opencode-v2.6.6:packages/desktop/features/export-logs/src/redact/secrets.rs (blob 810d11277b36, POLICY_DECISION); opencode-v2.6.6:packages/desktop/features/export-logs/Cargo.toml (blob c30ee35e16ab, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/automatic-incident-export.ts (blob 888af1a71a7d, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/automatic-incident-export-runtime.ts (blob da37bc1c115c, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/incident-evidence-inventory.ts (blob c8ff40759d68, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/extension.ts (blob 6c64d429c6ae, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_INCIDENT_ARCHIVE_VS_ON_DEMAND_DEBUG_LOG_BUNDLE

### `cm.qualification.cq`

- OpenCode: opencode-v2.6.6:turbo.json (blob ba7104156bb1, POLICY_DECISION); opencode-v2.6.6:.github/workflows/check-test.yml (blob f714eb076fef, ENTRYPOINT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/status/freshness-status.ts (blob bfafc312fb68, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/status/selective-requalify.ts (blob 7fe8e9039629, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/status/registrations.ts (blob e89c545cdfcf, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/status/ci-qualification.ts (blob 33303afb852e, ENTRYPOINT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/status/accepted-receipts.index.json (blob f6e31295c925, STATE_PERSISTENCE)
- Contract normalized: YES
- Disposition: CHP02C2_CQ_RECLASSIFIED_PARTIAL_OVERLAP_BUILD_TEST_SELECTION_COUNTERPART

### `cm.sdk.freshness`

- OpenCode: opencode-v2.6.6:turbo.json (blob ba7104156bb1, POLICY_DECISION); opencode-v2.6.6:.github/workflows/check-test.yml (blob f714eb076fef, ENTRYPOINT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:factory/scripts/sdk-artifact-freshness.ts (blob 40c2b5f06e74, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:factory/scripts/run-sdk-qualified-witness.ts (blob a9807a795dbe, ENTRYPOINT)
- Contract normalized: YES
- Disposition: CHP02C2_COMPARED_SDK_ARTIFACT_FRESHNESS_FACTORY_ROUTE_VS_BUILD_CACHE

### `cm.policy.shadow`

- OpenCode: opencode-v2.6.6:packages/core/src/session/compaction.ts (blob d9f068fc122b, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/hep-compaction-shadow.ts (blob 76424291510c, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-activation.ts (blob 2f9ce83ac57d, ACTIVATION)
- Contract normalized: YES
- Disposition: CHP02C5_CLINEMM_DEFAULT_OFF_COMPACTION_SHADOW_OBSERVER_NO_OPENCODE_EQUIVALENT

### `cm.semantic.navigation`

- OpenCode: opencode-v2.6.6:packages/core/src/tool/runtime.ts (blob 7e3920a80639, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/vscode-runtime-builder.ts (blob 43381b55bc2a, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/code-intelligence-tool.ts (blob 4c5b2ea074ad, EFFECT)
- Contract normalized: YES
- Disposition: CHP02C5_CLINEMM_HOST_SEMANTIC_NAVIGATION_TOOL_NO_OPENCODE_LSP_TOOL_IN_PERIMETER

### `cm.instructions.provenance`

- OpenCode: opencode-v2.6.6:packages/core/src/instruction-discovery.ts (blob ea384f200027, EFFECT); opencode-v2.6.6:packages/core/src/session/instructions.ts (blob 8d4293779a01, CONSUMER); opencode-v2.6.6:packages/core/src/plugin/internal.ts (blob e044377565d1, REGISTRATION); opencode-v2.6.6:packages/core/src/instructions/index.ts (blob c9c5b59f4944, REGISTRATION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/config/instruction-document-provenance.ts (blob 22bb0a2a6bbd, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/extensions/config/user-instruction-plugin.ts (blob d581bfdc5b98, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts (blob f1798074c1c7, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/shared/src/runtime/instruction-provenance.ts (blob 125a0ba10619, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/provider-request-capture.ts (blob 26972822f7fb, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C8_REVIEWED_PARTIAL_OVERLAP_REQUEST_BOUND_INSTRUCTION_PROVENANCE_VS_COMPOSITION_ONLY

### `cm.resource.admission`

- OpenCode: opencode-v2.6.6:packages/core/src/instance.ts (blob 2dfe424b6039, ACTIVATION); opencode-v2.6.6:packages/ai/src/cost.ts (blob 8e7d5b7f4916, CONSUMER); opencode-v2.6.6:packages/ai/src/cache-policy.ts (blob 8ca0ad0177f0, POLICY_DECISION)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/operator-resource-limits.ts (blob 9cd8b28ebf93, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-activation.ts (blob 2f9ce83ac57d, ACTIVATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, REGISTRATION)
- Contract normalized: YES
- Disposition: CHP02C2_RESOURCE_ADMISSION_DEFAULT_SCOPE_AND_GRANT_BOUNDARY_CLARIFIED

### `cm.verification.baseline`

- OpenCode: opencode-v2.6.6:packages/core/src/session/context-usage.ts (blob 25f1a204f823, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts (blob c58eb6a6b7a3, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts (blob 9b44eeb01b56, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/task-work-ledger/src/Codec.elm (blob 1110f312756f, STATE_PERSISTENCE); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/elm/task-work-ledger/src/Domain.elm (blob bae635e9825b, STRUCTURAL); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:tools/formal-verification/verification/brq04a.correspondence.ts (blob 1a0252340ff6, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/coordinator.ts (blob 5edad8a22056, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts (blob 9458eee2ce22, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts (blob 9458eee2ce22, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/baseline-relative-settlement.ts (blob 6a21a24ad5cd, POLICY_DECISION)
- Contract normalized: YES
- Disposition: CHP03_CORRECTED_BASELINE_RELATIVE_HOST_METHODS_AND_GATE_PRESENT_NO_ESTABLISHED_PRODUCTION_INVOCATION

### `cm.verification.verifiedexecution`

- OpenCode: opencode-v2.6.6:packages/core/src/session/execution.ts (blob c01fcfb2ae69, NEGATIVE_SEARCH)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/activation-policy.ts (blob 9458eee2ce22, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/executable-qualification-predicate.ts (blob 28dc85ec6808, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/executable-qualification-consumer.ts (blob a1f8bf6389da, CONSUMER); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts (blob 2022958ca65a, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-profile.ts (blob dd18407deff9, REGISTRATION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/dogfood-feature-activation.ts (blob 2f9ce83ac57d, ACTIVATION)
- Contract normalized: YES
- Disposition: CHP02C2_CREATED_VERIFIED_EXECUTION_SEPARATE_FROM_COMPLETION_AUTHORITY

### `provider.discovery`

- OpenCode: opencode-v2.6.6:packages/schema/src/config/provider.ts (blob 92a2093bae30, CONFIG_DEFAULT); opencode-v2.6.6:packages/core/src/plugin/provider/discovery.ts (blob bd74338bf2a2, EFFECT); opencode-v2.6.6:packages/core/src/plugin/provider/litellm.ts (blob e23dfe58e275, EFFECT)
- ClineMM: clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/llms/src/providers/builtins.ts (blob bc2dc4b332e1, CONFIG_DEFAULT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/llms/provider-defaults.ts (blob 402c3d39c8a4, EFFECT); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:sdk/packages/core/src/services/providers/local-provider-service.ts (blob d4fbc63ae83b, POLICY_DECISION); clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c:apps/vscode/src/sdk/model-catalog/shape-adapter.ts (blob dd48f29cd4ab, CONSUMER)
- Contract normalized: YES
- Disposition: CHP02C5_CORRECTED_DISCOVERY_DEFAULTS_NOT_PRESERVED_UNKNOWN

