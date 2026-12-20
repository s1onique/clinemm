# C6 — CHP-03 selective experiment shortlist (decision-relevant only)

1. MCP resource exposure (agent.mcp.resources): connect a local stub MCP server exposing a
   resource and a prompt; witness that OpenCode lists/reads it to the model while ClineMM only
   surfaces readResource through MCP apps. Decision: whether to ADAPT model-facing resource tools.
2. Plan-mode mutation refusal (agent.plan): attempt an edit and a file-editing shell command in
   plan mode on both harnesses; witness explicit denial + continued run, then restore on act.
3. Skill loading (agent.skills): select a SKILL.md skill and witness instructions reaching context;
   feed a malformed skill and witness an explicit error rather than silent injection.
4. Plugin failure boundary (agent.plugin): a plugin whose setup/transform throws must be reported
   as disabled without breaking the session; verify its tools do not activate.
5. MCP OAuth 401 classification (agent.mcp.oauth): a stub server returning 401 must trigger the
   MCP OAuth flow and classify the error; no real credentials or live services.

(No experiment was run in C6 — static production-path source comparison only.)
