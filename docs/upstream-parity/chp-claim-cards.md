# CHP claim cards (generated)

**GENERATED — do not edit.** One card per qualified comparison in
`factory/inventories/harness-parity/capabilities.json`.

Evidence type is source-level (STATIC_PRODUCTION_PATH at the pinned trees).
It is NOT executed-test, real-production-seam or live evidence; executable
witnesses for consequential claims are CHP-03 work.

## `policy.permissions` — Allow/ask/deny tool permissions

- Comparison: **PARTIAL_OVERLAP** · Intent: **KEEP**
- Operator value: the governed tool call proceeds, prompts the operator for approval, or is refused
- Common contract dimensions: host-owned permission decision gates a tool invocation before it executes; allow/ask/deny outcome classes with deny authoritative; rules are evaluated server-side by the harness, not by the model
- Differing contract dimensions: OpenCode: declarative composable Ruleset of {action, resource, effect} with wildcard matching, a managed-policy overlay and a separate Unattended ruleset for work nobody is present to answer; ClineMM: an adapter (AutoApprovalSettings -> CommandHostAuthorization) forcing governed tools to requestToolApproval and routing command tools through the host evaluateCommandPolicy; the model requires_approval hint is advisory and may only escalate
- OpenCode evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - OpenCode anchors: `opencode-v2.6.6:packages/core/src/v1/config/permission.ts` (CONFIG_DEFAULT, fe761a54b040); `opencode-v2.6.6:packages/core/src/permission.ts` (POLICY_DECISION, 97925518efec); `opencode-v2.6.6:packages/core/src/permission/policy.ts` (POLICY_DECISION, 5f837d2bcf22)
- ClineMM evidence: REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH
  - ClineMM anchors: `clinemm:apps/vscode/src/sdk/sdk-tool-policies.ts` (REGISTRATION, 9f7da73b04d5); `clinemm:apps/vscode/src/sdk/editor-path-authority.ts` (POLICY_DECISION, c4655719aa27)
- Limitations: static production-path source comparison at pinned trees only; no executed/live witness yet (CHP-03); no economic claim.

