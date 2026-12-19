# ACT-CLINEMM-HAA-01-C2 — Selected composite route and source map

## Route
model-issued multi-occurrence batch
 -> AgentRuntime.executeToolCalls (sdk/packages/agents/src/agent-runtime.ts:12939)
    * prepares ALL occurrences sequentially (prepareToolExecution in a for-loop)
    * then executes by executionMode: sequential (default) OR parallel group
      (executeParallelGroup -> Promise.all), grouped only over adjacent parallel calls
 -> REAL createShellTool (normalize + strict zod validateInput)
 -> REAL SdkInteractionCoordinator.handleRequestToolApproval (occurrence-bound)
 -> REAL webview response ingress (core/controller/task/askResponse.handleAskResponse)
 -> REAL SdkTaskControlCoordinator.cancelTask (explicit stop ingress)
 -> REAL occurrence-bound tool-result message part (type: "tool-result", toolCallId, isError)
 -> counted terminal executor (declared substitution; spawns nothing, distinct literals)

## Key source seams (current committed source)
- Admission boundary: agent-runtime.ts:13755 `tool.execute(...)` gated by skipReason /
  recovery-block / registry-miss / `prepared.admissionRevalidation` (13728).
- Admission guard capture: agent-runtime.ts:13453 `admissionRevalidation = approval.admissionRevalidation`
  (approved only).
- Guard composition (automatic ALLOW path only): sdk-interaction-coordinator.ts:631
  `() => getSessionId()===approvalOwnerSessionId && minter.epoch===approvalOwnerEpoch && commandEval.admissionRevalidation()`.
- Stop ingress: SdkTaskControlCoordinator.cancelTask -> interactions.clearPending ->
  denyPendingToolApproval -> raiseCancelFence (minter.bumpEpoch) -> abort.
- V2 audit: sdk-interaction-coordinator.ts:440-468 emits approval.entry.v2 / (context) /
  approval.terminal.v2 with a per-request correlationId + commandDigest;
  SdkController.ts:1086 emits hostDecision.compose.v2 inheriting the AsyncLocalStorage context.

## Scheduling modes
- sequential (default): R09, R10 (prepare-all-first, then A then B execution).
- parallel: R11 — enable via toolExecution="parallel" (production reachable:
  createAgentRuntimeConfig -> resolveToolExecution(maxParallelToolCalls>=2); shared default 8).

## Declared substitutions
- scripted model transport; counted shell executor (records command, spawns nothing,
  returns `out:<command>` distinct literals); fixture `this` for SdkController prototype
  publisher; inert StateManager reader; mocked @core/storage/disk.saveClineMessages.
