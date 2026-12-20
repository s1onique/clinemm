# C6 W2 — nine admitted candidate rows (qualification mapping)

All nine rows retain their existing IDs (no ID added, renamed or retired; lineage conserved:
97 capabilities in and out). Every row is `REACHABLE_GATED` / `STATIC_PRODUCTION_PATH` on BOTH
sides with source-bound anchors at the pinned trees; none is an ONLY row, so no new negative
absence proof was required. Anchor object ids resolve to the leaf indexes and are verified by
`validate.ts` (ANCHOR_EXISTS / EVIDENCE_ANCHOR_BINDING).

## C6-A — Agent configuration and workflows (4 rows)

| ID | comparison | intent | OpenCode anchors | ClineMM anchors |
|---|---|---|---|---|
| agent.custom | PARTIAL_OVERLAP | KEEP | config/plugin/agent.ts (REGISTRATION), agent.ts (CONSUMER), plugin/plan.ts (EFFECT) | team/configured-agent-config.ts (EFFECT), team/configured-agent-tool.ts (REGISTRATION), runtime-builder.ts (CONSUMER) |
| agent.plan | PARTIAL_OVERLAP | KEEP | plugin/plan.ts (EFFECT), agent.ts (CONSUMER), config/plugin/agent.ts (REGISTRATION) | runtime-builder.ts (REGISTRATION), command-guard-extension.ts (POLICY_DECISION), cli mode.ts (EFFECT), SdkController.ts (CONSUMER) |
| agent.skills | PARTIAL_OVERLAP | KEEP | skill.ts (EFFECT), config/plugin/skill.ts (REGISTRATION), tool/plugin/skill.ts (REGISTRATION) | agent-plugin/agent-skill.ts (EFFECT), agent-plugin/loader.ts (EFFECT), tools/definitions.ts (REGISTRATION), shared/storage/paths.ts (CONFIG_DEFAULT) |
| agent.commands | PARTIAL_OVERLAP | KEEP | config/plugin/command.ts (REGISTRATION), command.ts (EFFECT) | builtin-slash-commands.ts (REGISTRATION), slash-command-expansion.ts (EFFECT), runtime-commands.ts (CONSUMER), user-instruction-service.ts (REGISTRATION) |

Key differences (see capabilities.json contracts for full text):
- agent.custom: OpenCode has first-class named agents with primary/subagent mode, hidden,
  permissions and default_agent (agent.ts + config plugin). ClineMM configured agents are
  markdown frontmatter loaded from resolveAgentConfigSearchPaths and surface as `subagent_<name>`
  delegated-agent tools of the team tool (configured-agent-config/-tool). No selectable primary
  custom-agent identity located in the ClineMM declared perimeter (scope-honest note, not absence).
- agent.plan: OpenCode plan = built-in agent identity + permission rules (edit deny `*`, allow
  `<home>/.opencode/plan/*`) and mode instructions. ClineMM plan = session MODE (runtime-builder
  `config.mode === "plan"`) + plan-mode command-guard beforeTool hook on run_commands + CLI
  switch_to_act_mode tool with source tracking + per-mode provider/model settings.
- agent.skills: both discover SKILL.md and expose a model-facing skill tool. OpenCode adds
  URL/embedded sources, watcher rescan, permission gate, MCP-origin skills. ClineMM parses
  frontmatter (agent-skill.ts) and loads skills from configured roots and Agent Plugin packages;
  the `skills` default tool is registered (DefaultToolNames.SKILLS).
- agent.commands: OpenCode commands support per-command agent/model/subagent override and
  template evaluation. ClineMM expands builtin + workflow/skill commands; no command-level
  agent/model override located in the expansion path in the declared perimeter.

## C6-B — Executable extensibility (1 row)

| ID | comparison | intent | OpenCode anchors | ClineMM anchors |
|---|---|---|---|---|
| agent.plugin | PARTIAL_OVERLAP | KEEP | plugin.ts (EFFECT), plugin/internal.ts (REGISTRATION) | plugin/plugin-loader.ts (EFFECT), plugin/plugin-config-loader.ts (REGISTRATION), plugin/plugin-contributions.ts (EFFECT), cli/commands/plugin.ts (ENTRYPOINT) |

OpenCode plugins are in-process Effect plugin modules contributing transforms/hooks (a
`transform` failure disables the plugin). ClineMM has executable AgentExtension plugins
(worker default / sandbox mode) PLUS a separate declarative Agent Plugins v1 package format
(plugin.json -> skills + MCP servers) and a CLI install/uninstall lifecycle. Trust boundaries
are compared by scope only; no security-effectiveness claim and no plugin execution.

## C6-C — MCP interoperability (4 rows)

| ID | comparison | intent | OpenCode anchors | ClineMM anchors |
|---|---|---|---|---|
| agent.mcp.local | PARTIAL_OVERLAP | KEEP | mcp/index.ts (EFFECT), mcp/stdio.ts (EFFECT), config/plugin/mcp.ts (REGISTRATION), tool/mcp.ts (REGISTRATION) | mcp/config-loader.ts (REGISTRATION), mcp/manager.ts (EFFECT), mcp/tools.ts (CONSUMER), cli/commands/mcp.ts (ENTRYPOINT) |
| agent.mcp.remote | PARTIAL_OVERLAP | KEEP | mcp/pool.ts (EFFECT), mcp/client.ts (EFFECT), config/plugin/mcp.ts (REGISTRATION) | mcp/config-loader.ts (REGISTRATION), mcp/client.ts (EFFECT), mcp/manager.ts (EFFECT), sdk-mcp-coordinator.ts (CONSUMER) |
| agent.mcp.oauth | PARTIAL_OVERLAP | KEEP | mcp/index.ts (REGISTRATION), mcp/oauth.ts (EFFECT), oauth/loopback.ts (EFFECT) | mcp/oauth.ts (EFFECT), mcp/config-loader.ts (EFFECT), cli/commands/mcp.ts (ENTRYPOINT) |
| agent.mcp.resources | PARTIAL_OVERLAP | ADAPT | mcp/index.ts (EFFECT), tool/plugin/mcp-resource.ts (REGISTRATION) | mcp/config-loader.ts (REGISTRATION), mcp/manager.ts (EFFECT), mcp/client.ts (EFFECT), mcp/apps.ts (EFFECT) |

- agent.mcp.local / remote: both support stdio local and HTTP/SSE remote transports with
  configured registration, tool discovery and model-facing registration. OpenCode keeps a
  shared connection pool (pool.ts) and resilience layer; ClineMM keeps an in-memory manager
  with tool-cache TTL, explicit readResource-unsupported error and a coordinator.
- agent.mcp.oauth: both implement an MCP-specific OAuth client flow (distinct from generic
  provider OAuth). OpenCode oauth/{dpop,loopback,page,redirect} wired at the connection layer;
  ClineMM persists discovery/client state with an unchanged-client guard and origin-bound fetch.
- agent.mcp.resources (ADAPT): OpenCode exposes resources/resourceCatalog/readResource, prompts,
  server instructions, capability-change events and model-facing list_mcp_resources /
  read_mcp_resource tools; ClineMM supports readResource + MCP apps visibility but no dedicated
  model-facing resource list/read tool, prompt primitive or instructions consumer was located in
  extensions/mcp — preserved as an explicit distinction (not an absence proof).

## Discovered in-domain mechanisms NOT atomized (no artificial enumeration)

Observation-only, linked for later cohorts; no new canonical ID was created because each is a
mechanism inside an admitted row or belongs to another cohort:
- OpenCode MCP connection pool (mcp/pool.ts) and resilience layer — mechanism inside agent.mcp.*.
- OpenCode MCP-sourced skills (skill Origin type "mcp") — mechanism inside agent.skills.
- ClineMM MCP Apps tool-visibility filtering (extensions/mcp/apps.ts, policies.ts) and
  plugin-server-registration.ts — mechanism inside agent.mcp.* / agent.plugin.
- ClineMM plan/act per-mode provider/model settings — provider controls belong to C4.

## Cross-links (not repeated here)
agent.subagent, agent.subagent.depth, agent.parallel.sessions (C3); agent.instructions and
instruction/context surfaces (C5); provider/model controls (C4); interfaces/UX (C7); managed
config/policy/observability (C8).
