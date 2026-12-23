# ACT-CLINEMM-DHP-02-C5 — shared source-chain map (cohort E)

Pins (frozen; no advance):

| Side | Commit | Tree |
|---|---|---|
| DSH | 9e7a0955611d0ce6ad198b8b750cbb90ee1d120b | 50ec9a28326696d59225d524c65c8470f795f14d |
| ClineMM | f53b976a1c92ebdb8b5c46627863230267dfefa2 | 106c808d43845e331a75b7d0e705dd6e63db909b |

Product-contract scope only. DSH default source scope is the component-level shipped
headless composition (dsh-base + dsh-headless). Rows that need another shipped bundle record
that bundle's profile explicitly: web-app (mcp-manager, mcp-account), sdk-app, desktop-host
(remote-config). Plugins that are only declared in the tree (not mounted by any shipped bundle)
record profile null with an explicit limitation. No credential was read, no server configured,
no request made, no external integration exercised.

## Chain E1 — skills, instructions, commands, plugins (4 IDs)

DSH: base bundle mounts skills filesystem (packages/skills/skill-filesystem), the model-facing
  `skill` tool (packages/skills/tool-skill), agent-instructions (packages/agent/agent-instructions,
  AGENTS chain with a 65,536-byte instruction budget), a commands registry
  (packages/commands/*), and plugin-manager (profile-gated). Skills use a registry/provider
  split with a durable catalog. Commands are plugin-owned host actions. Plugins are lifecycle-
  managed and gated by the selected profile.

ClineMM: sdk/packages/core/src/extensions/tools (skills scan + model-facing `skills` tool with
  frontmatter state), instruction/rule/workflow loading with instruction provenance in
  sdk/packages/core/src/extensions/instructions/* (rule, external-rule, workflow, provenance),
  a layered config watcher, and sdk/packages/core/src/extensions/plugins/* (loader, registry,
  runtime, contributions, sandbox). User-authored workflow/skill templates are textual, not
  plugin-owned host actions.

## Chain E2 — MCP integration (4 IDs)

DSH: mcp-manager and mcp-account are mounted only by the shipped web-app / sdk-app bundles at
  the pin. Transport support is stdio and streamable-http. MCP resources are surfaced to the
  model through a model-facing resources tool/listing. OAuth features are declared at the MCP
  client layer.

ClineMM: apps/vscode/src/services/mcp/McpHub.ts (config, manager, client) plus the SDK MCP
  client in sdk/packages/core/src/extensions/mcp/* (types.ts, session-apps.ts) supports stdio,
  SSE and streamable-http with OAuth; resources exist as client/hub/UI plumbing only — no
  model-facing MCP resource tool was located at the pin. Trust boundary and user setup are the
  documented local-server configuration path; external server compatibility and credential
  correctness are not established from source.

## Chain E3 — configuration and management (4 IDs)

DSH: a patch-layer configuration precedence (Cordis patch layers) with a config-editor
  (config-editor/settings) and HMR for config reload (profile-gated; headless disables HMR).
  Remote-config is mounted only by the shipped desktop-host bundle, not by base+headless.
  No organization-scale OIDC/enterprise policy surface was located in the shipped compositions.

ClineMM: file/directory layering with a config watcher (layered config watcher), remote-config
  org fetch/apply (apps/vscode remote-config org fetch/apply), and OCA OIDC auth with an
  organization policy surface (OIDC + managed policy). No enterprise adoption is implied;
  EPIC-MCPA remains deferred.

## Chain E4 — DSH-specific integration surfaces (2 IDs)

DSH: dsh.api.typert.gateway — a typed Typert gateway with a per-method remote-access policy
  (packages typert/gateway/remote-access) mounted by base. dsh.plugin.market — the plugin-market
  index service is declared-only in the shipped compositions (behind the experimental bundle),
  not mounted by any shipped bundle; no functioning public marketplace was found.

ClineMM: the command/event hub is an untyped hub transport (no typed per-method contract and no
  per-method remote-access policy was located). The marketplace controllers ship a catalogue
  (marketplace controllers), so the plugin-market row compares a declared-only DSH slot against
  a shipped ClineMM catalogue and carries a settled UNQUALIFIED comparison (DSH side
  declared-only).

## Facts that stay authoritative vs model-visible (summary)

- DSH: the skills/instructions/commands/plugin mechanisms are separate registered services; the
  gateway is typed with per-method remote-access policy; the plugin marketplace is declared-only.
- ClineMM: MCP resources are client/hub/UI plumbing with no model-facing resource tool; the
  enterprise OCA OIDC/org policy is a shipped ClineMM surface; the plugin marketplace catalogue
  is shipped; the hub transport is untyped.
- One cohort-E row (dsh.plugin.market) carries comparison UNQUALIFIED because the DSH-side slot
  is declared-only at the shipped compositions: a settled scope finding, not an unresolved
  evidence question.
