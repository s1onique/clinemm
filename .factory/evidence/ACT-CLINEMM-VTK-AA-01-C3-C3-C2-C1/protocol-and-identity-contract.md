# ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1 — protocol schema, identity contract, sender/compatibility matrix

## Public wire schema extension

`apps/vscode/proto/cline/task.proto` — `AskResponseRequest` adds one additive field using
an unused tag with explicit presence:

```
message AskResponseRequest {
  Metadata metadata = 1;            // unchanged
  string response_type = 2;         // unchanged
  string text = 3;                  // unchanged
  repeated string images = 4;       // unchanged
  repeated string files = 5;        // unchanged
  optional string approval_request_id = 6;  // NEW: host-issued opaque occurrence identity
}
```

Regenerated through the repository's authoritative generator (`cd apps/vscode && bun run protos`):
`proto/descriptor_set.pb` updated; ts-proto bindings in `src/shared/proto/cline/task.ts` carry
`approvalRequestId?: string | undefined` (encode tag 50, decode case 6, `toJSON`/`fromJSON`
camelCase + snake_case). ProtoBus/host-bridge generated clients regenerated and formatted by the
generator's `postprotos` biome step. No Go/Java generated bindings exist in this repository (verified
by `find`); nothing hand-edited.

Parse compatibility ≠ authorization compatibility: old senders omit field 6 (decode yields
`undefined`, never authorized); old hosts ignore field 6 (new client→old host parses but does NOT
enforce the binding — no new guarantee claimed against old hosts).

## Immutable approval identity contract

`apps/vscode/src/sdk/approval-request-identity.ts`:

- `mintApprovalRequestId({ sessionId, epoch, messageTs, toolCallId })` →
  `apv1.<encodeURIComponent(sessionId)>.<epoch>.<messageTs>.<encodeURIComponent(toolCallId)>`
  Minted by the HOST in `SdkInteractionCoordinator.handleRequestToolApproval` at the same moment the
  actionable ask row is built (`toolAskMessageTs = nextMessageTs()` from the monotonic
  `MessageIdMinter`, `epoch` from the same minter, plus `getSessionId()` and `request.toolCallId`).
  Published on the ask row as `ClineMessage.approvalRequestId` (`src/shared/ExtensionMessage.ts`).
- Non-reuse: `messageTs` is minted from the shared monotonic `MessageIdMinter` (not wall clock);
  the epoch/session components fence task resets/rebuilds; the pending record (and therefore the
  identity) is cleared on settlement/teardown, so a previous identity is inert once its occurrence
  is gone.
- `approvalRequestIdentityMatches(expected, supplied)` returns false for absent/empty/whitespace/
  mismatched identity and requires exact equality with the LIVE pending record's identity.

Consume-time guard (`SdkInteractionCoordinator.resolvePendingToolApproval`): after the
`messageResponse` branch (unchanged: leaves pending open), the supplied identity is compared with
the live `pendingToolApprovalMessage.approvalRequestId` BEFORE any settlement mutation. Mismatch/
absent returns handled (true) no-op leaving the pending slot untouched; validation and settlement
are one synchronous transition (no await between them). The refusal is consumed so the response
cannot leak into generic follow-up routing or be promoted to a fresh affirmative.

## Sender → ingress → owner table and compatibility policy

| Caller | Identity behavior |
| --- | --- |
| Webview `useMessageHandlers.ts` `executeButtonAction` approve/reject/proceed, and the awaiting-approval rejection-with-feedback | Captures `lastMessage?.approvalRequestId` (via shared `approval-response-emission.ts` helpers) AT EMISSION before any await; stamps `AskResponseRequest.approvalRequestId`. Never re-reads the slot at delivery. |
| `core/controller/task/askResponse.ts` (gRPC ingress) | Threads `request.approvalRequestId` verbatim to `task.handleWebviewAskResponse`. |
| `TaskProxy.handleWebviewAskResponse` | Carries identity through the call only (per-call only; not lifecycle-persisted as authorization). |
| `SdkController.askResponse` → `SdkFollowupCoordinator.askResponse` → `SdkInteractionCoordinator.resolvePendingToolApproval` | Identity threaded through all bridges; fail-closed at consuming transition; no side channel/legacy bypass. |
| Local Cline API `pressPrimaryButton`/`pressSecondaryButton` (`src/exports/index.ts`) | Genuinely synchronous trusted invocation explicitly authorized to act on current pending: captures `controller.capturePendingApprovalRequestId()` AT INVOCATION ENTRY (before await) and carries it through the same validated consume path. |
| `reportBug` (`core/controller/slash/reportBug.ts`) | Unrelated non-command `report_bug` route. Deliberately does NOT bind the pending approval — it sends the incumbent identity-less `yesButtonClicked`; the consume boundary fails closed if a command approval is pending (no blind current-slot approval). |
| Other legacy / external RPC clients | Missing identity cannot approve/reject an unrelated pending command; truthful no-op at consume. Non-command routes (`messageResponse`, ask questions, follow-ups) unchanged. |
| Mixed versions | Old client→new host: cannot grant (missing identity fails closed). New client→old host: field ignored (parse-compatible only; no new security claim). No live rollout performed. |

## Witness results (REAL_PRODUCTION_SEAM, NOT_LIVE, dispatch admission only)

`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts`
— 10/10 GREEN on committed subject `a781cc5de`:

- R16-1 matching NO: A rejects, 0 dispatch; later YES inert.
- R16-2 stale A YES while B pending: B stays pending, 0 induced dispatch; fresh B YES → exactly 1 B admission.
- R16-3 stale A NO while B pending: B not cancelled; fresh B YES → 1 B admission.
- R16-4 duplicates inert; messageResponse keeps pending; fresh YES/NO work.
- ID-MISSING/malformed: legacy identity-less, empty, malformed YES/NO do not settle pending; matching response still works.
- ID-FOREIGN/lifecycle: identities from other task/epoch/messageTs/toolCallId construction are inert.
- ID-EMIT: emitted request A captured while A actionable, serialized via protobuf encode/decode, delivered while B pending → inert; fresh B YES → 1 admission.
- ID-API: real `createClineAPI` pressPrimaryButton/pressSecondaryButton bind invocation-entry pending; reportBug cannot approve a pending command; bound NO still settles.
- ID-WIRE: old-shape parse (field absent → undefined), new-shape round trip, explicit empty presence not authorized, generated tag 50 consistency, JSON camelCase/snake_case.
- ID-CARDINALITY: matching response consumes once; duplicate/stale cannot add dispatch; distinct same-text occurrence dispatchable with its own identity.

Predecessor RED: preserved in `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C2/w1-response-ownership-red.log`
(R16-1/R16-4 PASS, R16-2/R16-3 RED on unchanged authority).

## Conservations

- C3-C3-C1 Q15/Q13 subset conserved through the corrected paired projection runner
  (`apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts`) with fresh artifact:
  producer status=0 passed=1; artifactValidated=true; consumer status=0 passed=4 skipped=0;
  four negative controls (missing, wrong-subject, altered-bytes, wrong-run-id) status=1 passed=0;
  QUALIFIED.
- E01/E01a witness suites: 14/14 and 25/25 pass on the migrated tree.
- Frozen model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
  SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` unchanged;
  no formal run performed/claimed.
