# C2 W1 — F01 authentic actionable emission (real useMessageHandlers + host frames)

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Dispatch admission only (no OS execution).

## Source delta (F01)
- `apps/vscode/src/shared/approval-response-emission.ts`: added `resolveActionableApprovalMessage(messages, turnState)` (authoritative `turnState.anchorTs` selector; committed turnState without anchor fails closed; only legacy no-turnState keeps tail-row behavior) and `captureActionableApprovalRequestIdFromState(messages, turnState)`.
- `apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts`: both real emission sites (`executeButtonAction` approve/reject/proceed and the `awaiting_approval` rejection-with-feedback branch) now capture the actionable identity from committed state (`turnState` anchor) BEFORE any await, instead of `lastMessage?.approvalRequestId` (messages.at(-1) tail row).
- `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts`: fixture uses the SAME production resolver (`captureActionableApprovalRequestIdFromState`) — no mirrored resolution logic.
- RED provenance: predecessor source at ENTRY_HEAD captured `lastMessage?.approvalRequestId`; on E3 (host frame with trailing unrelated say row) the tail row carries no identity (asserted in E3 test), so predecessor emitted undefined while the committed turnState still anchored A. Correction is the shared anchored selector above.

## Host-produced frame join (exact bytes)
Producer: `act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.frames.host.test.ts` (w1-frames-producer.log, passed 1/1).
Artifact run-c2-w1-evidence identities:
- sessionId = task-c2-w1-producer
- occurrenceA: toolCallId tc_c2_w1_A, messageTs 1, approvalRequestId `apv1.task-c2-w1-producer.0.1.tc_c2_w1_A`, command `cat <fixture pkg>`
- occurrenceB: toolCallId tc_c2_w1_B, messageTs 3, approvalRequestId `apv1.task-c2-w1-producer.0.3.tc_c2_w1_B`, command `head -5 <fixture pkg>`
- frames: E1_A_pending, E3_A_pending_trailing (last row say:api_req_finished ts != A.messageTs, no approvalRequestId), E4_B_pending

## E1–E6 results (w1-webview-emitter.log, 6/6 GREEN)
- E1 normal approve: decoded AskResponseRequest (real protobuf encode/decode round trip) responseType=yesButtonClicked, approvalRequestId=A identity. Host admission join for matching bound decision: C2 host witness suite (w5-affected-tests.log) shows matching YES -> exactly 1 admission.
- E2 reject + awaiting-approval rejection-with-feedback: responseType=noButtonClicked, approvalRequestId=A identity, text (including quoted context), images and files preserved on both routes.
- E3 trailing unrelated row while committed turnState anchors A: chatState.lastMessage differs from A and has no approvalRequestId; emitted decoded request still carries A identity.
- E4 delayed original emission / newer pending B: handler closure captured in A render emits A identity after committed state moved to B pending; current B handler emits B identity; host-side L1/P09 witnesses prove stale A cannot settle B.
- E5 absent/malformed actionable target: whitespace/empty identity, turnState without anchorTs, anchor pointing at missing row all resolve undefined (fail closed, no fabricated identity).
- E6 conservation: legacy no-turnState resolver preserves tail behavior; non-ask tail yields undefined; old identity-less non-command routes unchanged (host E01/E01a/timing suites green 100/100 in w5-affected-tests.log).
