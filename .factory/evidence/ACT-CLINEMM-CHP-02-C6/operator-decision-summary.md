# C6 — operator decision summary (agents, skills, plugins, MCP and extensibility)

Bidirectional static source comparison at the frozen pins (clinemm-current 20a7e051, navy
historical conserved, opencode v2.6.6 bd15a6c2). No product delta. All nine admitted rows are
PARTIAL_OVERLAP on two-sided STATIC_PRODUCTION_PATH evidence.

## ClineMM strengths / distinct semantics
- Editor-backed `code_intelligence` (definition/references) with a gated host registration and
  an explicit `hover_not_authorized` refusal (hover is a deliberate refusal, not a feature).
- Executable AgentExtension plugins with a worker/sandbox execution-mode split AND a separate
  declarative Agent Plugins v1 package format (plugin.json -> skills + MCP servers) + CLI
  package lifecycle.
- Configured agents (markdown frontmatter: tools/skills/providerId/modelId/maxIterations) surfaced
  as team subagent tools.
- Plan/act session MODE with a plan-mode command-guard beforeTool hook on run_commands, a
  `switch_to_act_mode` tool with tool-vs-ui source tracking, and per-mode provider/model settings.
- MCP: stdio/sse/streamableHttp config loader, in-memory manager with tool-cache TTL and an
  explicit readResource-unsupported error, origin-bound OAuth header fetch with discovery-state
  persistence and unchanged-client guard, MCP Apps tool-visibility filtering.

## OpenCode strengths / adoption candidates
- First-class named agent identities with primary/subagent mode, hidden flag, permissions and
  `default_agent` (agent.ts + config/plugin/agent.ts), including a built-in plan agent defined by
  permissions (`edit deny *`, allow plan dir).
- Skill sources beyond disk: DirectorySource | UrlSource | EmbeddedSource, a watcher rescan
  pipeline, permission-gated availability and MCP-origin skills.
- Per-command agent/model/subagent override and template evaluation (config/plugin/command.ts).
- MCP: shared connection pool (pool.ts) and resilience layer; first-class model-facing
  `list_mcp_resources` / `read_mcp_resource` tools, prompt retrieval, server instructions and
  capability-change events (prompts.changed / resources.changed / skills.changed).
- Background compaction summary arm/promote with a held-summary validity check (narrowed in W0:
  promotion can wait for an unfinished fiber).

## Adoption decisions (intent)
- agent.mcp.resources -> ADAPT: OpenCode's model-facing resource list/read tools, prompt primitive
  and server instructions are user-visible value; adopting them is not an implementation plan here.
- All other eight rows -> KEEP: both sides already implement the contract with different seams.
- No new ADOPT row was created in C6 (the three pre-existing ADOPT rows are unchanged).

## Deliberate differences (not defects)
- Plan restriction seam: OpenCode agent-permission rules vs ClineMM session mode + command guard.
- Plugin trust shape: OpenCode in-process Effect plugin modules vs ClineMM worker/sandbox
  AgentExtension + declarative packages. Compared by scope only; no security-effectiveness claim.
- Command overrides: OpenCode supports per-command agent/model; ClineMM slash expansion does not.

## Unresolved / reopen
- agent.skills (ClineMM): `skills` tool execute body not traced to a single line (reopen CHP-03).
- agent.mcp.resources (ClineMM): model-facing resource list/read, prompt primitive and server
  instructions consumer not located in extensions/mcp (reopen is an explicit distinction, not absence).
- agent.commands (ClineMM): command-level agent/model override not located (reopen).
- No runtime, safety-effectiveness or economic claim is made anywhere in this cohort.
