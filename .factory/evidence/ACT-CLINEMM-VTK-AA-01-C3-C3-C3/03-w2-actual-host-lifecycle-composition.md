# C3 W2 — actual P08/A2 host lifecycle composition (same fixture)

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. SDK dispatch admission only.

Real host cancel ingress added to the same fixture: `hostCancelTask()` drives the real `SdkTaskControlCoordinator.cancelTask()` which composes the production ordering: `interactions.clearPending("Task cancelled")` → `raiseCancelFence()` (= `MessageIdMinter.bumpEpoch()`) → `sdkHost.abort(sessionId)` → `setRunning(false)` → publish. Owner switch uses `switchActiveOwner(nextSessionId)` (active session id moves + epoch bump = frozen-model `SwitchIdentity`).

All lifecycle witnesses GREEN (witness file 12/12):
- L1-H host cancel + owner switch: occurrence A pending (manual) → real host cancel tears A down (pending owner undefined, 0 admissions). Switch to owner B → `boundOverride() === "none"` (no borrowed override). B occurrence pending with a fresh `approvalRequestId` != A's. Delivering the OLD A bound YES while B is pending leaves B's pending owner/identity untouched and adds 0 admissions to A and B. B's own bound YES dispatches exactly once (B=1, A=0).
- L2-H host cancel invalidates pending: cancel bumps the epoch, pending owner undefined; a late bound YES for the cancelled occurrence cannot revive pending, cannot queue a follow-up (`queuedFollowUps` stays 0), and adds 0 admissions.
- L3-H resume same logical task after cancel: same sessionId + same toolCallId + same command text after cancel → fresh `approvalRequestId` and fresh `messageTs` (epoch fence prevents identity reuse). The old token is inert (pending unchanged, 0 admissions); the fresh valid token dispatches once (1).
- L4 conservation: the accepted async manual-publication owner guard (C3-C3-C2-C2) is retained untouched and remains exercised by the predecessor lifecycle suite (12/12 GREEN) and the R11-3 publication refusal.

Handoff: unlike the predecessor primitives (two separate fixtures / direct clearPending / direct epoch bump), these witnesses drive a single shared fixture and the real host cancel ingress that composes clearPending + fence + abort + publish.
