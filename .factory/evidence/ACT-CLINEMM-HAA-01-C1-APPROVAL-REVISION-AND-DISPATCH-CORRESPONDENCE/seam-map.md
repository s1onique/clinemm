# ACT-CLINEMM-HAA-01-C1 — Production route & substitution map

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE.

## The one authority chain exercised

```
model-issued M (raw FLINT shape, e.g. { command: '["echo ..."]' })
  -> REAL createShellTool.normalizeInput  (normalizeRunCommandsToolInput, @cline/core)
  -> REAL createShellTool.validateInput   (strict zod RunCommandsInputSchema)
  -> REAL AgentRuntime requestToolApproval
  -> REAL SdkInteractionCoordinator.handleRequestToolApproval
        (occurrence identity: mintApprovalRequestId(sessionId, epoch, messageTs, toolCallId);
         real authority closures buildSdkControllerResolveHostAuthorization ->
         buildSdkControllerPathAuthorityEvidence -> getCommandHostAuthorization)
  -> REAL buildSdkControllerEvaluateCommandToolApproval -> evaluateCommandToolApprovalWithPlan
        (scoped decision + executionPlan + typed per-command constraints)
  -> REAL SdkInteractionCoordinator pending occurrence + webview ask card publication
  -> REAL webview response ingress (core/controller/task/askResponse ->
        SdkFollowupCoordinator.askResponse -> resolvePendingToolApproval)
        (approvalRequestIdentityMatches; isBoundApprovalDecisionResponse guard)
  -> REAL AgentRuntime prepared context (commandExecutionPlan / typed constraints)
  -> REAL createShellTool consumer -> COUNTED terminal sink (executor spy)
  -> REAL occurrence-bound tool-result part (toolCallId, isError per real contract)
  -> published state transcript (SdkMessageCoordinator / getStateToPostToWebview)
  -> REAL production audit sink (emitV2Capture -> CLINEMM_CAPTURE_V2_PATH JSONL)
```

Owner/session/identity: `seam.currentSessionId()`; occurrence request id minted by
the real `mintApprovalRequestId`; audit correlationId + commandDigest emitted by
`SdkInteractionCoordinator.handleRequestToolApproval`.

## Real production symbols (authoritative at ENTRY_HEAD)

| Concern | Symbol / file |
| --- | --- |
| shell canonicalizer + strict schema | `createShellTool`, `normalizeRunCommandsToolInput`, `RunCommandsInputSchema` (`@cline/core` tools) |
| runtime prepare/approval/dispatch | `AgentRuntime` (`sdk/packages/agents/src/agent-runtime.ts`) |
| occurrence identity | `apps/vscode/src/sdk/approval-request-identity.ts` (`mintApprovalRequestId`, `approvalRequestIdentityMatches`, `isBoundApprovalDecisionResponse`) |
| approval/response coordinator | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` (`handleRequestToolApproval`, `resolvePendingToolApproval`, `capturePendingApprovalRequestId`) |
| followup response guard | `apps/vscode/src/sdk/sdk-followup-coordinator.ts` |
| host authority closures | `apps/vscode/src/sdk/SdkController.ts` (`buildSdkControllerResolveHostAuthorization`, `buildSdkControllerEvaluateCommandToolApproval`, `buildSdkControllerPathAuthorityEvidence`) |
| policy + plan | `apps/vscode/src/sdk/sdk-tool-policies.ts` (`evaluateCommandToolApprovalWithPlan`, `evaluateCancelCommandToolApproval`) |
| ask-card projector | `apps/vscode/src/sdk/message-translator.ts` (`buildToolApprovalAskMessage`, `extractCommandText`) |
| state publication | `apps/vscode/src/sdk/sdk-message-coordinator.ts` + `SdkController.getStateToPostToWebview` (fixture `publisherThis`) |
| audit sink | `apps/vscode/src/sdk/v2-capture.ts` (`emitV2Capture`, `v2CommandDigest`, `CLINEMM_CAPTURE_V2_PATH`) |
| webview response ingress | `apps/vscode/src/core/controller/task/askResponse` (`askResponse`) |
| session auto-approval ingress | `apps/vscode/src/core/controller/state/setSessionAutoApprovalOverride` |

## Controlled substitutions (declared)

- **model emission**: `ScriptedModel` (test-local deterministic event stream; no provider).
- **terminal effect**: counted executor `vi.fn((command, cwd, context) => ...)` records the
  exact consumed `command`, `cwd`, and `AgentToolContext`, and spawns NOTHING.
- **fixture host seam**: `buildHostSeam` (`apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts`)
  supplies the real coordinator/ingress/policy closures but uses a fixture `this` for
  `SdkController` prototype publication, an inert `StateManager` reader, and a mocked
  `@core/storage/disk.saveClineMessages` (so **persisted-transcript disk readback is NOT observed**).
- **approval UI**: the ask card is published through the real message coordinator and
  state projection; the human click is replaced by a canonical `AskResponseRequest`
  delivered through the real webview ingress (`deliverIngressRequest` / `deliverOwnResponse`).
- **sandbox/Seatbelt**: NOT exercised on the C1 seam (no native Seatbelt claim). The
  mandatory execution-constraint manager correspondence for R07c is INHERITED from the
  incumbent VTK-AA C3-C3-C5-C2 W2 S01–S04 witness (its own controlled Darwin probe /
  controlled backend+supervisor DI seams).

## Authority-fact mutation seams used (all reachable existing)

- `driveSessionAutoApprovalOverride("all"|"none")` — real host task-mode ingress
  (`setSessionAutoApprovalOverride` RPC -> `SdkController.prototype` -> `SessionAutoApprovalStore`).
- `setPathAuthorityGate(...)` — deterministic barrier at the real authority-evaluation
  await (`buildPathAuthorityEvidence`) after the synchronous override snapshot read.
- `switchActiveOwner` / `hostCancelTask` exist on the seam (used by inherited witnesses); not
  needed for C1 rows beyond R07b revocation.

## Deliberate exclusions (see witness-matrix.json)

- `hooks-adapter.ts` cannot rewrite tool input (stop/context only) → R02 excluded, no invented seam.
- R09/R10/R11 composite/stop/reverse-order → deferred HAA-01-C2.
- Durable/missing-result recovery → HAA-02.
