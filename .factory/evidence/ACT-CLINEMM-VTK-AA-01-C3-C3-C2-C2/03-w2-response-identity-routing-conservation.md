# C2 W2 — F03 response-state and routing conservation

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE.

## F03a per-call identity / correlated response type
- `apps/vscode/src/sdk/task-proxy.ts`: removed unused persistent `TaskProxyState.approvalRequestId` and its assignment (no readers existed). Identity is carried ONLY as the per-call callback argument.
- Overlapping bridge witness (host suite test 1): real `createTaskProxy` drives real `SdkController.prototype.askResponse` with two overlapping responses (YES/apv1.A then NO/apv1.B). Asserted `"approvalRequestId" in taskState === false` and captured pairs are exactly {yesButtonClicked, apv1.A} then {noButtonClicked, apv1.B} — response type and identity captured synchronously as one correlated invocation before any await.

## F03b no-slot / fallback guard
- `apps/vscode/src/sdk/approval-request-identity.ts`: added `isBoundApprovalDecisionResponse(responseType, approvalRequestId)` — only YES/NO carrying a non-empty identity is an approval decision response; legacy identity-less YES/NO routes (resume, mistake-limit dismiss, reportBug, old clients) are not.
- `apps/vscode/src/sdk/sdk-interaction-coordinator.ts`: added pure `hasMatchingPendingToolApproval(id)` (no settlement mutation).
- `apps/vscode/src/sdk/SdkController.ts` `askResponse`: a bound approval decision with no matching LIVE pending approval returns handled no-op at entry BEFORE retry, cloud handling, phase write/publication or follow-up.
- `apps/vscode/src/sdk/sdk-followup-coordinator.ts` `askResponse`: after `resolvePendingToolApproval` returns false, a bound approval decision is consumed as handled no-op BEFORE `resolvePendingAskQuestion`, queueing or resume. Identity-less messageResponse/YES/NO routes keep incumbent routing.

## Controls (host suite, w5-affected-tests.log 100/100; C2 suite 12/12)
- Stale bound A YES while B pending: B owner/identity, committed turnState, decisions, executor admissions and queued follow-ups all conserved; fresh B YES -> 1 B admission.
- Stale bound decision after settlement with no pending approval: no follow-up queue, no phase change, no decisions, no dispatch; pending remains undefined.
- Stale bound decision with unrelated ask-question/follow-up route available: resolvePendingAskQuestion not called, no fireAndForgetSend, no abandon; identity-less messageResponse still queues; identity-less YES resume still routes.
- Controller-level phase authority: stale bound decision does not call performCanonicalTurnStart/setWithWriter/postStateToWebview; matching bound decision proceeds with responseType+identity intact.
- Legacy identity-less command YES/NO still fails closed while a pending command exists (conserved C1 ID-MISSING + C2 P09 foreign/legacy control).
- Local API capture at invocation entry and reportBug identity-less non-approval unchanged (C1 ID-API suite conserved in w5-affected-tests.log).
