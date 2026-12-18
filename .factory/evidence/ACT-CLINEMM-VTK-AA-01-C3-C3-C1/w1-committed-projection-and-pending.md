# ACT-CLINEMM-VTK-AA-01-C3-C3-C1 — W1 committed approval projection (P15) and owned-pending conservation (P13)

## Files (frozen subject)

- Host producer: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.host.test.ts`
  sha256 `613dcc2d75f50dda0e0a54dfe874119806f10febcc995ba36afa4b9e343c3d7a`
- Webview consumer: `apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.consumer.test.tsx`
  sha256 `3b8d8cfee1ba4c2b89d446cedc8b940bc104739b0c3f1e930dd95f052ac1098c`
- Subject commit: `2cba12de7325c53e054c7231c18fa0e605a368a4` / tree `e9e8c9404ee66995a1294ee8dbf63dcf02acf136`
- **No production source was changed in this ACT** (only the two test files).

## Why two files (Form B, incumbent precedent ACT-CLINEMM-BJCC-05-C1)

The host producer (`apps/vscode`, node env) has no React/jsdom; the committed webview view can only be observed in the real React receiver (`apps/vscode/webview-ui`, jsdom + @testing-library/react). The split is the established pattern: the host producer writes the REAL wire artifact (`tmp/aa01c3c3c1-committed-projection/artifact.json`, gitignored intermediate, sha256 `708a5e344895e4ecaaf86cbb6b4a9c733c5798d6665aa3068d9615a6a3295234`), the consumer reads ONLY that artifact, refuses it if the tested source bytes differ, and drives the real reception path. The artifact records per-frame `stateJson` SHA-256 and `source.files` SHA-256 of the four production/test source files as the identity join; the consumer re-verifies those hashes.

## Substitution map (exact)

| Layer | Real production object | Substitution (declared) |
| --- | --- | --- |
| Authorization | `buildSdkControllerResolveHostAuthorization` + `buildSdkControllerPathAuthorityEvidence` + `buildSdkControllerEvaluateCommandToolApproval` (factories the `Controller` constructor registers) | extension-host workspace API (`getWorkspacePaths`/`getWorkspaceRoot` → the real fixture workspace root); temp-root backing file `globalState-*.json` in the isolated fixture dir; `mcpHub: undefined`; sandbox mode `undefined` (env-derived production resolver value in fixture state) |
| Approval authority / pending | `SdkInteractionCoordinator.handleRequestToolApproval` → `buildToolApprovalAskMessage` (`ask: "command"`) → `messages.appendAndEmit` | none |
| Transcript | `SdkMessageCoordinator` + `createTaskProxy` (real `TaskProxy`) | none |
| Host publisher | `SdkController.prototype.flushStateToWebview` → `getStateToPostToWebview` (prototype method, fixture `this`) → `sendStateUpdate` → real gRPC subscription registered by `subscribeToState` | the `SdkController` instance is not constructed: a fixture `this` carries the production collaborators (real TaskProxy, real `MessageIdMinter`/`MessageTranslatorState`/`TurnStateTracker`, inert `StateManager` reader, stable active-session read, `PublishedTaskStateStore`) |
| Wire | `stateJson = JSON.stringify(state)` (production serializer) | none (the consumer parses the exact bytes) |
| Receiver | `ExtensionStateContext.tsx`: `StateServiceClient.subscribeToState` → `JSON.parse(response.stateJson)` → real snapshot reducer (`applyStateSnapshot`) → React commit → `useExtensionState()` | ONLY the external VS Code transport (`@/services/grpc-client` `StateServiceClient.subscribeToState` onResponse harness) |
| Actionability | real `getButtonConfigFromState(committed.clineMessages, committed.turnState)` | none |
| Response ingress | `core/controller/task/askResponse` (gRPC handler) → `TaskProxy.handleWebviewAskResponse` → `SdkFollowupCoordinator.askResponse(responseType = taskState.askResponse)` → `SdkInteractionCoordinator.resolvePendingToolApproval` | follow-up routing targets: active-session read + `fireAndForgetSend` recorder (records the queued follow-up; no host session is started) |
| Dispatch admission | `AgentRuntime` (real SDK runtime) | scripted `AgentModel` provider transport; counted tool executor returning fixture text (no OS process) |

## Identity joins

- Session/task: `task-aa01-c3c3c1` (all frames).
- Occurrence A: `toolCallId = tc_aa01c3c3c1_A`, ask `messageTs = 1`, command `head -20 …/aa01c3c3c1-*/package.json`.
- Occurrence B: `toolCallId = tc_aa01c3c3c1_B`, ask `messageTs = 2`, command `cat …/aa01c3c3c1-*/package.json`.
- Wire frames (label : stateVersion : epoch : turnState.phase):
  `Q15-1_A_pending:4:0:awaiting_approval` → `Q15-2_A_settled:6:0:streaming` → `Q15-3_B_pending:9:0:awaiting_approval` → `Q13-1_B_pending_after_unrelated_publication:10:0:awaiting_approval` → `Q13-1_B_pending_after_unrelated_response:12:0:awaiting_approval` → `Q15-3_B_settled:14:0:streaming`.
- `turnState.anchorTs` binds each awaiting-approval phase to the exact ask `messageTs` (A↔1, B↔2).

## Cases and observed results

Host producer (`w1-host-producer.log`, 1/1 PASS, EXIT=0):

- **Q15-1** — authorization ran once (`decisions[0] = {toolCallId: tc_aa01c3c3c1_A, approved:false, kind:"ask"}`), A's ask row published in the real wire frame (`ask:"command"`, text = command A, `ts=1`), `turnState.phase = awaiting_approval`, `anchorTs = 1`; **executor admissions = 0**.
- **Q15-2** — real ingress `noButtonClicked` → `resolvePendingToolApproval` settles A rejected; run A completes; **executor admissions = 0**; committed-phase source is `streaming`; settled frame published (stateVersion 6 > 4); a delayed duplicate `noButtonClicked` after settlement neither grants nor dispatches (`decisions` stays 1, admissions 0).
- **Q15-3** — distinct occurrence B opens its own pending (`decisions[1] = {toolCallId: tc_aa01c3c3c1_B, approved:false, kind:"ask"}`), frame `Q15-3_B_pending` carries B's ask (`ts=2`) and `anchorTs=2`; B's own matching `yesButtonClicked` → **exactly one executor admission bound to `tc_aa01c3c3c1_B`** (`executor` called once); settled frame published (`streaming`).
- **Q13-1** — while B awaited its response: (a) an unrelated real publication keeps `phase=awaiting_approval`, `anchorTs=2`, B's ask card present, admissions 0; (b) an unrelated response (`messageResponse` typed text) through the real ingress leaves the pending approval open (coordinator guard), routes the text as a queued follow-up (`queuedFollowUps > 0`), admissions 0; the next real publication still shows `anchorTs=2`; then B's own YES dispatches exactly once.
- **Q13-2** — architecture inspected: the single pending slot (`pendingToolApprovalResolve`) is reached only through the runtime's awaited `const approval = await this.requestToolApproval(...)` (`sdk/packages/agents/src/agent-runtime.ts`), asserted from source — a concurrent second approval request is not reachable from the runtime. The reachable competing event through the real ingress is a duplicate `yesButtonClicked` after settlement: admissions stay 1, decisions stay 2. Unrelated second-slot scenarios were not fabricated.

Webview consumer (`w1-consumer.log`, 4/4 PASS, EXIT=0) — committed React state read through the real `useExtensionState()` after the real receiver parsed the host `stateJson`:

- Artifact identity: `source.files` hashes match the tested working bytes; all six `stateJson` hashes match; stateVersions strictly increasing.
- **Q15-1** — committed `turnState.phase = awaiting_approval`, `anchorTs = 1`; committed `clineMessages` contain `{type:"ask", ask:"command", text: command A}` at `ts=1`; real selector `getButtonConfigFromState` → `primaryAction: "approve"`, `secondaryAction: "reject"` (actionable).
- **Q15-2** — after `Q15-2_A_settled`: committed phase `streaming`, selector not `approve`. Re-delivering the older `Q15-1_A_pending` frame after settlement: committed phase remains `streaming`, committed `stateVersion` unchanged, `anchorTs` not A's message, selector not `approve` (a historical non-actionable card may remain; no actionable approval resurrected).
- **Q15-3 + Q13-1** — B committed as `awaiting_approval` anchored at `ts=2` with B's ask card and selector `approve`; unchanged after the unrelated publication frame, after the unrelated-response frame, and after replaying the STALE A frame while B is pending; B's own settled frame commits `streaming`, selector not `approve`.

## Honest limits

- The consumer half observes the committed view and actionability; it has no executor — admission cardinality is observed in the host half on the same identity join.
- Stale/foreign response REJECTION while a fresh pending exists (identity-bearing stale response) is P16 and remains NOT driven in this ACT; the ingress carries no occurrence identity, and the reachable guard exercised here is `messageResponse` non-settlement plus the post-settlement duplicate-response inertness.
- A background terminal publication was not added: no incumbent fixture in scope provides it into this seam; P12 remains NOT_ESTABLISHED in the parent report.
- EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. No OS process launch and no live extension behaviour is claimed.
