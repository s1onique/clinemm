# W0 — Actual callable production seam and the missing-route RED

## The real production tool seams (discovered, not assumed)

1. `sdk/packages/core/src/extensions/tools/definitions.ts`
   — SDK default tool definitions (`createReadFilesTool`, `createSearchTool`, `createShellTool`)
   assembled by `createDefaultTools(options)` from executors. `READ_FILES = "read_files"` in
   `sdk/packages/core/src/extensions/tools/constants.ts`.
2. `apps/vscode/src/sdk/vscode-runtime-builder.ts` — `createVscodeExtraTools(mcpHub, options)`.
   Host-owned tools are pushed here: `code_intelligence` (`createCodeIntelligenceTool`),
   `run_commands`, `command_status`, `cancel_command`, task-ledger tools.
3. `apps/vscode/src/sdk/vscode-session-host.ts` — wires narrow late-resolver predicates into
   `createVscodeExtraTools` (`codeIntelligenceReadAuthority`, `codeIntelligenceAuthorityRevision`,
   workspace trust, `resolveActiveOwner`, `commandJobManager`).
4. `apps/vscode/src/sdk/code-intelligence-tool.ts` / `code-intelligence-vscode-host.ts` /
   `code-intelligence-session-authority.ts` — the incumbent SCOPED READ-TOOL template: a typed
   `AgentTool` with a strict input schema (no authority input) whose authority comes from an
   initialized `.clineignore` controller (`ClineIgnoreController.validateAccess`) bound to the
   session `cwd`, fail-closed to `"unavailable"`, revoked on session replacement/host dispose
   (monotonic identity token).

## Focused missing-route observation (RED)

Grep of the production tree at the entry subject:

```
$ grep -rn 'scoped_integrity_verify' apps/vscode/src sdk/packages --include='*.ts'
apps/vscode/src/sdk/sdk-tool-policies.ts:77:        "scoped_integrity_verify",
apps/vscode/src/sdk/sdk-tool-policies.ts:110:       "scoped_integrity_verify",
```

`scoped_integrity_verify` existed **only** as a policy classification (`buildToolPolicies` /
`isReadTool`). There was **no `AgentTool`, no executor, no registry entry, and no authority
binding** — the parent AA-05-02 capability (`apps/vscode/src/sdk/scoped-integrity.ts`) had no
callable production route. This reproduces the reported integration gap at the real seam
(distinguishing it from a stale artifact: the SDK dist was rebuilt fresh, and the grep is source-level).

## GREEN — the route added by this ACT

- `apps/vscode/src/sdk/scoped-integrity-tool.ts` — `createScopedIntegrityTool({host, limits?})`
  builds a strict-schema `AgentTool` named `scoped_integrity_verify`. Schema admits ONLY
  bounded integrity inputs (`operationId`, `members[{path, expectedSha256?}]`,
  `manifest{manifestPath}`); authority/protection/task/owner/epoch fields are rejected.
- `apps/vscode/src/sdk/scoped-integrity-host.ts` — `createVscodeScopedIntegrityHost(...)` derives
  every `ScopedIntegrityAuthority` fact from incumbent trusted boundaries (session cwd, active
  owner resolver, live session read authority identity/liveness, host workspace trust);
  any missing fact answers `undefined` → the tool refuses.
- `vscode-runtime-builder.ts` — adds optional `scopedIntegrityHost`; the tool is registered ONLY
  when the host supplies the binding (absent → incumbent tool set unchanged).
- `vscode-session-host.ts` — creates/replaces/disposes a `scopedIntegrityAuthority` holder with the
  same revocation + monotonic-token discipline as `codeIntelligenceAuthority`, builds the host seam,
  passes it to `createVscodeExtraTools`, and disposes it on host dispose.

Authorization before action, fail-closed, read-only (`node:crypto` + `node:fs` only), no shell,
no subprocess, no network, no mutation, no approval-default change, no shell-policy change.
