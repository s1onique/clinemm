# W1 — P16 approval response ownership (confirmed P0 -> HALT)

## Actual production response route (source-verified)

UI producer (webview) -> gRPC -> host:

- `apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts`
  `executeButtonAction` ("approve"/"reject"/"proceed") builds
  `AskResponseRequest.create({ responseType: "yesButtonClicked" | "noButtonClicked", ... })`
  and calls `TaskServiceClient.askResponse(request)`.
  `OptionsButtons.tsx` sends `messageResponse` the same way.
- `core/controller/task/askResponse.ts` `askResponse(controller, request)` ->
  `controller.task.handleWebviewAskResponse(responseType, request.text, request.images, request.files)`
- `sdk/task-proxy.ts` `handleWebviewAskResponse` -> persists `taskState.askResponse` ->
  `onAskResponse(text, images, files)`
- `SdkController.askResponse` -> `SdkFollowupCoordinator.askResponse(text, images, files, taskState.askResponse, turnPhaseAtSubmit)`
- `SdkFollowupCoordinator.askResponse` -> `SdkInteractionCoordinator.resolvePendingToolApproval(prompt, responseType, images, files)`

## The identity gap (first boundary that drops origin)

`proto/cline/task.proto`:

```
message AskResponseRequest {
  Metadata metadata = 1;   // common.proto: message Metadata {}  (EMPTY)
  string response_type = 2;
  string text = 3;
  repeated string images = 4;
  repeated string files = 5;
}
```

`resolvePendingToolApproval` settles the single live slot with
`approved = responseType === "yesButtonClicked"` and never compares against
`pendingToolApprovalMessage.messageTs` / `toolCallId`. The wire payload carries no occurrence
identity, and `Metadata` has no fields, so the host cannot distinguish a delayed/duplicate A
response from a fresh B response (they are byte-identical when the response type is the same).

## Witness (EVIDENCE CLASS: REAL_PRODUCTION_SEAM; NOT_LIVE)

`apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` — shared authentic
seam (production authorization closures, `SdkInteractionCoordinator`, `SdkMessageCoordinator`,
`createTaskProxy`, `SdkFollowupCoordinator`, `SdkController` prototype publisher,
`core/controller/task/askResponse`, real `AgentRuntime` + counted executor). Substituted:
`ScriptedModel` provider transport, counted executor, fixture `this`, inert StateManager,
stable active-session.

`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts`:
canonical payload captured AT EMISSION while A is actionable and held in the test transport
(deterministic hold, no sleeps), then delivered only after a fresh B has opened its own
pending.

Result on unchanged authority (`w1-response-ownership-red.log`, WITNESS_EXIT=1):

- R16-1 (matching A NO) PASS
- R16-2 (delayed A YES while B pending) FAIL — after the stale A YES, B's pending owner is
  `undefined` (B was settled)
- R16-3 (delayed A NO while B pending) FAIL — after the stale A NO, B's pending owner is
  `undefined` (B was cancelled)
- R16-4 (duplicate inert / messageResponse preserves pending / fresh YES-NO) PASS

## First erroneous settlement + actual admission (probe, temporal evidence)

A throwaway probe drove the identical scenario and awaited the now-settled runtime:

- stale A YES while B pending: `ownerAfterStale=null`, `bResultStatus="completed"`,
  `admissions=["A","B"]` -> the stale A YES DISPATCHED B (P0 dispatch admission).
- stale A NO while B pending: `ownerAfterStale=null`, `bResultStatus="completed"`,
  B's later own YES produced `admissions=[]` -> the stale A NO CANCELLED B (B's own approval
  was too late).

## Disposition: HALT (not safely boundedly repairable)

`HALT_RESPONSE_IDENTITY_REQUIRES_PUBLIC_WIRE_SCHEMA_CHANGE`

- No existing immutable correlation/epoch field exists on the response path
  (`Metadata {}` is empty; `AskResponseRequest` has no identity). Safe binding therefore
  requires extending the public proto schema and threading identity from every emitter,
  with a fail-closed consume check.
- `AskResponseRequest` is a public gRPC proto (go/java `option` bindings) and is produced by
  many webview call sites; the shared `handleWebviewAskResponse` / `askResponse` /
  `resolvePendingToolApproval` chain is used across many authorities/tests.
- Legitimate non-webview approval senders carry no emission-time identity:
  `src/exports/index.ts` `pressPrimaryButton`/`pressSecondaryButton`
  (`yesButtonClicked`/`noButtonClicked`) and `core/controller/slash/reportBug.ts`.
  Fail-closed would break them; the ACT forbids a silent fallback that approves the
  current slot. Hence the change is broader than can be boundedly qualified without an
  unsafe partial repair.

## Reopen condition

Authorize a public wire-schema extension to `AskResponseRequest` carrying occurrence identity
(e.g. ask `messageTs`/`anchorTs` and/or `toolCallId`), regenerate protos, stamp the actionable
ask identity at emission in every webview producer, validate it against
`pendingToolApprovalMessage` at consume time (fail-closed on stale/foreign/missing), and
explicitly resolve compatibility for the non-webview approval callers (Cline API
`pressPrimaryButton`/`pressSecondaryButton`, `reportBug`). No repair was attempted here.

## W2 not executed

W2 (R08/A2 teardown, R09 re-admission, R13-guard) was gated "only after W1 checkpoint" and
not attempted because W1 halted on the confirmed, unrepairable-within-scope P0.
