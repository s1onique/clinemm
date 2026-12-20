# C6 W1 — shared extensibility registration/consumer source map

Static committed-object reads only at clinemm-current 20a7e051 (tree 05bc7738) and
opencode-v2.6.6 bd15a6c2 (tree 2ecf21f6). Chain per group:
definition/config -> selection/discovery -> registration/lifecycle -> invocation/consumer.
Every row below is a discovery trace for the nine admitted rows; a declared type or
registration is NOT treated as availability on its own.

## A1. Custom agents and modes

OpenCode
- `packages/core/src/agent.ts` (blob 5100b353) — `Agent.Service` state: 
  `get`/`resolve`/`select`/`list`; `selectable = agent.mode !== "subagent" && !agent.hidden`;
  `defaultID = ID.make("build")`; Editor `list/get/default/update/remove`.
- `packages/core/src/config/plugin/agent.ts` (blob b20be675) — config plugin
  `opencode.config.agent`: legacySources `{agent,agents}/**/*.md` (primary:false) and
  `{mode,modes}/*.md` (primary:true); decodes `ConfigAgent.Info` (v2) / `ConfigAgentV1.Info`
  (legacy); expands permissions; `default_agent`; `ctx.agent.transform(...)`; reload via
  `ConfigEntryObserver.observeSources` -> `ctx.agent.reload()`.
- `packages/core/src/plugin/plan.ts` (blob da0559ee) — built-in plan agent via
  `editor.update(plan, ...)`; `mode = "primary"`; `instructions.selected/unselected`;
  permissions: question allow, edit deny `*`, edit allow `<home>/.opencode/plan/*`.
Consumer: `Agent.Service.select/resolve` feeds session dispatch; `selectable` filters the
subagent/hidden identities out of the selectable default.

ClineMM
- `sdk/packages/core/src/extensions/tools/team/configured-agent-config.ts` (blob 8984dc59) —
  markdown frontmatter schema (`name`, `description`, `tools`, `skills`, `providerId`,
  `modelId`, `maxIterations`) + `systemPrompt`; `resolveAgentConfigSearchPaths`.
- `sdk/packages/core/src/extensions/tools/team/configured-agent-tool.ts` (blob see anchor) —
  each configured agent becomes a `subagent_<name>` delegated-agent tool
  (`CONFIGURED_AGENT_TOOL_NAME_PREFIX`, createDelegatedAgent).
- `sdk/packages/core/src/runtime/orchestration/runtime-builder.ts` (blob 82491209) — wires the
  configured-agent tools and, when `normalized.mode === "plan" && normalized.enableTools`,
  arms the plan-mode command guard (L604-612).
- plan/act mode: `apps/cli/src/runtime/interactive/mode.ts` (blob 2e1b79a0) `InteractiveUiMode =
  "plan" | "act"`, `switch_to_act_mode` tool, `PendingModeChange.source = "tool" | "ui"`,
  `ACT_MODE_CONTINUATION_PROMPT`; `apps/vscode/src/sdk/SdkController.ts` (blob 2ad38988)
  `togglePlanActMode`; per-mode provider/model settings (`planModeApiProvider` /
  `actModeApiProvider`).
Negative-search note (scope honesty, NOT an absence proof): `git grep -nEi
'customAgent|agentDefinition|defineAgent|AgentConfig' 20a7e051 -- sdk/packages/core/src apps/vscode/src/sdk`
returned only `AgentConfig` type references (cline-core/types, plugin loaders, team
configured-agent-config); no selectable primary custom-agent identity was located in that
perimeter.

## A2. Skills

OpenCode
- `packages/core/src/skill.ts` (blob 2f7ecf1e) — `Skill.Service`; manifest `SKILL.md`;
  sources DirectorySource | UrlSource | EmbeddedSource; `SkillDiscovery`; `available(skills, policy)`;
  `Skill.prepare` + `toModelOutput`; origin `{type:"mcp", server, version}`.
- `packages/core/src/config/plugin/skill.ts` (blob 4af2ad95) — watches skill sources, coalesces
  bursts into one serialized rescan (Watcher, SkillScan.ignore, SkillFile).
- `packages/core/src/tool/plugin/skill.ts` (blob 9a772c66) — model-facing `skill` tool:
  resolve id -> permission.assert -> `Skill.prepare` -> `{directory, content}`.

ClineMM
- `sdk/packages/core/src/extensions/agent-plugin/agent-skill.ts` (blob e28a0efc) —
  `parseAgentSkillMarkdown`: frontmatter name/description/license/compatibility/metadata/
  allowed-tools; name lowercase/hyphenated, max 64; description max 1024.
- `sdk/packages/core/src/extensions/agent-plugin/loader.ts` (blob d1261981) — loads skill dirs
  from Agent Plugin packages and `SKILLS_CONFIG_DIRECTORY_NAME="skills"` roots.
- `sdk/packages/shared/src/storage/paths.ts` (blob 70be0889) — skill/workflow/plugin search
  paths (`.claude/skills`, `.agents/skills`, `.cline/skills`, `.clinerules`, `.agents/plugins`).
- `sdk/packages/core/src/extensions/tools/constants.ts` (blob e92680dd) — `DefaultToolNames.SKILLS
  = "skills"` in `ALL_DEFAULT_TOOL_NAMES`; `definitions.ts` (blob 12317d03) registers the
  default tool catalogue. Execute body of the `skills` tool was not traced to a single line.

## A3. Commands

OpenCode
- `packages/core/src/command.ts` (blob a959332c) — Command service.
- `packages/core/src/config/plugin/command.ts` (blob 04014515) — config plugin
  `opencode.config.command`: `editor.add({name, description, execute})`, per-command `agent`
  (Agent.ID.make), `model {model, providerID, variant}`, `subagent`/`subtask`, template
  evaluation against prompt text, shell execution.

ClineMM
- `apps/vscode/src/sdk/builtin-slash-commands.ts` (blob 95cc3dda) — `BUILTIN_SLASH_COMMANDS`
  (e.g. builtin:deep-planning) declared kind "skill".
- `apps/vscode/src/sdk/slash-command-expansion.ts` (blob 9e8ec058) — `expandSlashCommands`
  (first match, case-insensitive fallback), `buildDisabledWorkflowNames`; configured skills
  are served by the `skills` tool rather than expanded.
- `sdk/packages/core/src/extensions/config/runtime-commands.ts` (blob 7419d50e) — runtime
  command kinds "skill" | "workflow", token resolution.
- `sdk/packages/core/src/extensions/config/user-instruction-service.ts` (blob ad6ff4e9) —
  discovers workflow/skill commands on disk.

## A4. Plugins

OpenCode
- `packages/core/src/plugin.ts` (blob 2cfa79eb) — `Plugin.Service` (list/gui/load; activation
  with forked Scope; a transform failure disables the plugin).
- `packages/core/src/plugin/internal.ts` (blob e0443775) — internal plugin registration; config
  plugins themselves contribute config transforms / tool hooks / commands / providers.

ClineMM
- `sdk/packages/core/src/extensions/plugin/plugin-loader.ts` (blob 35a4a34a) — imports a module
  (`plugin-module-import.ts`) for an AgentExtension.
- `.../plugin-config-loader.ts` (blob d86e3186) — plugin path resolution; `CLINE_PLUGIN_MODE`
  ("worker" default vs "sandbox"); `resolveAgentPluginPaths`.
- `.../plugin-contributions.ts` (blob e54ccd2f) — `collectPluginContributions` (extension,
  tools, registerTool).
- `sdk/packages/core/src/extensions/agent-plugin/loader.ts` (blob d1261981) — DECLARATIVE Agent
  Plugins v1 packages (`plugin.json` manifest -> skills + MCP servers), distinct from the
  executable AgentExtension path.
- `apps/cli/src/commands/plugin.ts` (blob 1fc74cb0) — install/uninstall plugin packages and
  prompt to authorize plugin MCP servers.

## C. MCP

OpenCode
- `packages/core/src/mcp/index.ts` (blob f2f24b33) — `Mcp.Service`: tools, resources(),
  resourceCatalog(), prompts(), prompt(), instructions(), readResource; capability-change
  events (`Mcp.PromptsChanged`, `McpEvent.ResourcesChanged`, `Mcp.SkillsChanged`); remote
  servers registered as OAuth integrations (L591-633).
- `packages/core/src/mcp/client.ts` (b947e023), `mcp/pool.ts` (b348b5b2),
  `mcp/stdio.ts` (11e1717f), `mcp/oauth.ts` (55142c4c), `oauth/{dpop,loopback,page,redirect}.ts`,
  `config/plugin/mcp.ts` (8806276f — timeout merge, reload on config.updated),
  `tool/mcp.ts` (afe3e337 — model-facing tool registration),
  `tool/plugin/mcp-resource.ts` (ef28a6c9 — `list_mcp_resources` / `read_mcp_resource`).

ClineMM
- `sdk/packages/core/src/extensions/mcp/config-loader.ts` (blob f90c5268) — transport schema
  (stdio | sse | streamableHttp; legacy http -> streamableHttp), OAuth state helpers.
- `sdk/packages/core/src/extensions/mcp/manager.ts` (blob 8aff8f1a) — `InMemoryMcpManager`
  (tools cache TTL; listTools/callTool/readResource; "one wedged server ... must not stop" the
  others; explicit readResource-unsupported error).
- `sdk/packages/core/src/extensions/mcp/tools.ts` (blob 5ae48728) — `createMcpTools` maps
  descriptors to agent tools (CONSUMER).
- `sdk/packages/core/src/extensions/mcp/oauth.ts` (blob f78c92b4) —
  `createMcpOAuthProviderContext`, `createOriginBoundMcpHeadersFetch`, `createMcpSdkTransport`
  (stdio refused for OAuth), `isMcpUnauthorizedError` (401), discovery-state persistence.
- `sdk/packages/core/src/extensions/mcp/client.ts` (blob 76f82111), `apps.ts` (72935387),
  `apps/cli/src/commands/mcp.ts` (blob 4f16d2a7), `apps/vscode/src/sdk/sdk-mcp-coordinator.ts`
  (blob 40fe87ab).

Cross-links: instructions/context -> C5; subagent/job/parallel -> C3 (agent.subagent,
agent.subagent.depth, agent.parallel.sessions); provider/model controls -> C4; interfaces/UX -> C7.
