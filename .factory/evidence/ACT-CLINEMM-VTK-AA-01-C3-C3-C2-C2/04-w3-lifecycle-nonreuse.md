# C2 W3 — P08/A2 host lifecycle ownership and non-reuse

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Dispatch admission only.

## Lifecycle matrix (C2 host suite, 12/12 GREEN; w5-affected-tests.log 100/100)
- L1 real task switch A→B: two real host seams session A and session B. A canonical response delivered through real `core/controller/task/askResponse` into controller bound to B's TaskProxy: B pending owner+identity, phase awaiting_approval and 0 admissions conserved; B's own bound YES -> exactly 1 B admission; A 0 admissions.
- L2 teardown/reset: `SdkInteractionCoordinator.clearPending("Task cancelled")` (production teardown path) settles/denies pending; pending owner undefined; later bound A YES has no effect (no queue, decisions, dispatch, phase change) and no identity resurrection.
- L3 resume/return same logical task: production epoch bump (`MessageIdMinter.bumpEpoch()`) + monotonic message id minter with SAME toolCallId and command text produces distinct messageTs and distinct approvalRequestId; replay of previous identity is inert; fresh B identity dispatches once (total 2, one per occurrence).
- L4 in-flight authority/rebind (EXECUTED RED→GREEN): `runRequestToolApproval` awaits async `onToolApprovalAsk` before minting; predecessor minted with live `getSessionId()`/epoch AFTER the await, so a session rebind during the await published an actionable ask row whose identity belonged to the NEW owner (observed RED: emitted row had approvalRequestId, phase awaiting_approval). Narrow fix: capture owner sessionId+epoch at entry, refuse publication/denial if owner changed after await, mint with captured owner. GREEN: denied before publication, 0 emitted rows, no awaiting_approval phase.
- L5 valid ALL/manual conservation: C1 ID-API/E01 semantics conserved (100/100 affected suites); no P07 settings-ingress absorption.

## Identity mint / encoding note
- Identity tuple (sessionId, epoch, messageTs, toolCallId) minted by host at ask publication; pending record cleared on settlement/deny/clearPending.
- `encodeURIComponent` does not escape `.`; a theoretical delimiter-shift collision requires a sessionId containing dots plus shifted numeric components. No reachable production collision/non-reuse defect was demonstrated with real host/session inputs; encoding was NOT changed (public optional field and existing ids preserved). Identity remains opaque equality correlation, not an authentication secret.
