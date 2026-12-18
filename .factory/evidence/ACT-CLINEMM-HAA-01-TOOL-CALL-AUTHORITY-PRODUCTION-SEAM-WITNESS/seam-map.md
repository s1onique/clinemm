# ACT-CLINEMM-HAA-01 — Seam Map (source-derived, W0)

Anchors re-read at ENTRY_HEAD `3a06619ae` (current source; historical HAR-04 line
anchors are pointers, not assertions).

## Selected production route (W1 / C10)

| Boundary | File / symbol | Owner | Values / identity crossing |
| --- | --- | --- | --- |
| Model ingest | `sdk/packages/agents/src/agent-runtime.ts` `executeToolCalls` (~12927) -> `prepareToolExecution` (~13102) | SDK runtime | model tool-call \(M\) (`AgentToolCallPart.input`) |
| Generic normalization | `agent-runtime.ts:13176` `normalizeJsonLikeStringsForSchema(input, tool.inputSchema)` | SDK runtime | \(M\) -> schema-shaped |
| Tool canonicalization | `agent-runtime.ts:13195-13221` `tool.normalizeInput(input)`; for `run_commands` = `normalizeRunCommandsToolInput` (`sdk/packages/core/src/extensions/tools/helpers.ts:420`) | @cline/core tool | FLINT shapes -> canonical `{commands:[...]}` |
| Schema validation (pre-approval) | `agent-runtime.ts:13233-13275` `tool.validateInput(input)`; `createTool` auto-validates zod `RunCommandsInputSchema` (`sdk/packages/shared/src/tools/create.ts:136`) | @cline/core tool | rejection -> `skipReason` + `metadata.inputParseError` |
| Before-tool hooks | `agent-runtime.ts:13316-13347` `this.hooks.beforeTool` loop; vscode producer `apps/vscode/src/sdk/hooks-adapter.ts:630` `beforeTool` returns `mapStopOrContextResult` (stop/appendContext only, **no `input`**) | host hook bag | never rewrites `input` in the vscode route |
| Policy + approval | `agent-runtime.ts:13349-13445` `requestToolApproval(toolCall, input, policy)`; real ClineMM evaluator `evaluateCommandToolApprovalWithPlan` (`apps/vscode/src/sdk/sdk-tool-policies.ts:909`) via `buildSdkControllerEvaluateCommandToolApproval` | host policy | decision on effective input \(E\); optional `executionPlan.transformedInput` (hardened argv) replaces `input` |
| Dispatch admission | `agent-runtime.ts:13521` `executePreparedTool` -> `tool.execute(prepared.input, …)` | SDK runtime -> tool | one admission per admitted occurrence |
| Effect sink | `createShellTool(executor)` (`sdk/packages/core/src/extensions/tools/definitions.ts:915-990`) -> `ShellExecutor` | controlled substitution | command string passed to spy (no OS spawn) |
| Result / transcript | `agent-runtime.ts:13923` `tool-result` part (`toolCallId`, `isError?`); `state.messages.push(toolMessage)` (~1379) -> `message-added`; transcript `runtime.snapshot().messages` | SDK runtime | occurrence-correlated `toolCallId` |

## Hook-rewrite exclusion (important)

- vscode `hooks-adapter.ts:630` `beforeTool` result is `mapStopOrContextResult(...)`
  = `{stop, reason}` or `{appendContext}` — **no `input` field**.
- `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts:792`
  `composeTaskWorkLedgerBeforeTool` returns `{...control, skip:true, reason}` —
  preserves incumbent control, never adds `input`.
- `sdk/packages/core/src/extensions/tools/command-guard-extension.ts` returns
  `{skip, reason}` only.
- Core file/subprocess hooks (`sdk/packages/core/src/hooks/hook-file-hooks.ts:602`
  and `subprocess.ts:366`) DO support `overrideInput` -> `result.input`, but they
  are wired into `local-runtime-host` via `local-runtime-bootstrap.ts` (the
  CLI/core host), NOT into the ClineMM vscode route (`cline-session-factory.ts`
  builds hooks from `buildAgentHooks` + TWL composition only; the bootstrap comment
  states hosts with their own hook layer exclude the `hooks` extension).

=> In the vscode production route there is **no reachable hook argument-rewrite
channel**. The reachable pre-approval transform is the production canonical
normalizer (`normalizeRunCommandsToolInput` / `normalizeJsonLikeStringsForSchema`);
the reachable post-approval transform is the approved `executionPlan.transformedInput`
(hardened argv, already witnessed by VTK-AA X04). R02/R04 hook-rewrite variants are
recorded GUARDED_DOMAIN_EXCLUSION with this source evidence.

## Controlled substitutions (declared, no others)

- Model emission: `ScriptedModel` (test-local).
- Physical terminal effect: `ShellExecutor` spy (records command, spawns nothing).
- Approval UI layer bypassed so the REAL evaluator decision is observed directly;
  the decision itself is the real `evaluateCommandToolApprovalWithPlan`.

## Other routes named (not qualified by W1)

- Composite/parallel batch: `agent-runtime.ts:12978` `executeParallelGroup` +
  `executeToolCalls` sequential/parallel grouping (W3 material; NOT_EXECUTED).
- Approval identity/response: `apps/vscode/src/sdk/approval-request-identity.ts`
  (`mintApprovalRequestId`, `approvalRequestIdentityMatches`,
  `isBoundApprovalDecisionResponse`) and `SdkInteractionCoordinator.resolvePendingToolApproval`
  (W3/W1-R05 material; inherited VTK-AA C3-C3-C2-C2 witnesses exist; NOT_EXECUTED here).
- Command-tool dispatch composition: VTK-AA C3-C3-C5 host witness
  (`buildSdkControllerResolveHostAuthorization` -> `buildSdkControllerEvaluateCommandToolApproval`
  -> `SdkInteractionCoordinator` -> `AgentRuntime`) — W2 reference route (NOT_EXECUTED here).
- Missing-result recovery: result claim/observe/settle boundary in
  `agent-runtime.ts` recovery tracker (`isAttemptBlockedByRecovery`,
  `recordBlockedAttemptIdentity`) — W4 static scope (NOT_EXECUTED).
