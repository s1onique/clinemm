# C2 scope update, compatibility statements and source delta

## Narrow scope update
- P08/A2: ESTABLISHED at real host lifecycle seam (L1-L4 executable, L4 RED→GREEN, L5 conserved).
- P09: same-occurrence admission/exactly-once established with duplicate/terminal/distinct/foreign controls.
- P13/P15/P16 conserved: paired projection runner QUALIFIED (producer 1, consumer 4 skipped 0, 4 negative artifact controls rejected); R16-1..4 and ID-* C1 witnesses conserved (100/100 affected suites); P13 remaining P11/P12 not overstated.
- F01/F03 findings closed inline as required; no deferral to new review cycle.

## Source delta (commit 9fd1e8336)
- apps/vscode/src/shared/approval-response-emission.ts (actionable anchored resolver)
- apps/vscode/webview-ui/src/components/chat/chat-view/hooks/useMessageHandlers.ts (both emission sites use anchored resolver)
- apps/vscode/src/sdk/approval-request-identity.ts (isBoundApprovalDecisionResponse)
- apps/vscode/src/sdk/task-proxy.ts (removed unused persistent approvalRequestId state)
- apps/vscode/src/sdk/sdk-interaction-coordinator.ts (hasMatchingPendingToolApproval; L4 owner capture/guard)
- apps/vscode/src/sdk/SdkController.ts (stale bound decision guard before phase publication)
- apps/vscode/src/sdk/sdk-followup-coordinator.ts (stale bound decision no-op before ask-question/follow-up)
- apps/vscode/src/sdk/control-seam/control-seam.supervision-approval-fence.production-shape.test.ts (pre-existing AF-2 aligned to accepted C1 bound protocol)
- apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts (shared production resolver, trailing-row helper, owner identity join)
- new witnesses: c2 approval-lifecycle host suite, c2 webview-emitter frames host producer, c2 webview-emitter consumer

## Compatibility
- proto optional string approval_request_id = 6 unchanged; generated bindings untouched.
- legacy missing identity fails closed for command YES/NO; identity-less non-command routes (messageResponse, resume, mistake-limit dismiss, reportBug) conserve behavior; new client→old host parse-only, no new guarantee claimed.
- local pressPrimaryButton/pressSecondaryButton capture current pending identity at invocation entry; reportBug does not approve unrelated pending.
