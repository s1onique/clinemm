# ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 — F01 Q12-1..4 and F02 Q13-1..3 Witness Matrix

Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`
Config: `apps/vscode/vitest.config.aa01c3c3c4c1.ts` (real `LocalRuntimeHost` / `PendingPromptsController` via the `@cline-internal/core/...` aliases)
Raw receipt: `w1-w4-q12-q13-witness.log` — 1 file, **8 passed / 8** (exit 0), plus the intentional isolation helper.
Evidence class: **REAL_PRODUCTION_SEAM** (see 01 for declared substitutions); NOT_LIVE.

The fixture `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` gained an OPTIONAL transparent host transport binding (`attachAuthenticHostTransport`) and an OBSERVER counter (`sessionEventsCalls`); with no transport attached its recorder-only behaviour is unchanged (C4 witness re-run 11/11, `w4-c4-witness-preserved.log`).

## F01 — authentic terminal wake consumption and queue lineage (Q12)

| Row | Result | Observed load-bearing facts |
| --- | --- | --- |
| Q12-1 | ESTABLISHED | Same-owner notify-on-completion J: real `CommandJobManager` → `recordTerminalReceiptFromLifecycle` → compiled-Elm decide once (`drained`) → queued wake (`delivery=queue`, `jobId=J`, sessionId) → REAL host `runTurn` queue branch → `PendingPromptsController.enqueue` (one entry, J lineage) → drain claim (1) and dispatch (1) share the SAME promptId → host `runTurn` immediate path (`onRunTurnStarted` with jobId J) → scripted wake turn emits eligible A → real approval `allow` → exactly 1 SDK executor invocation, no own pending, authoritative `pendingPrompts.count = {available:true,count:0}`; J `status` = `exited`/exitCode 0, transport ack recorded. |
| Q12-2 | ESTABLISHED | ALL withdrawn through the REAL mode ingress (`none`); M is a genuine DEFAULT-manual ASK in a running local-host turn (`canStartRun()` false, 0 admissions, immutable `approvalRequestId`). J terminalizes while M pending: the wake is REALLY enqueued (`enqueue` with J jobId), authoritative `list` = 1 entry (`delivery=queue`) and `count = {available:true,count:1}`; 0 claim, 0 dispatch, 0 wake-correlated run starts, only M's own turn started (1). M owner/approvalRequestId/messageTs unchanged, 0 admissions. Bound M YES → M admits once; then the real drain claims J's entry (same promptId), starts the correlated wake turn, and the fresh A opens its OWN manual ASK (distinct approvalRequestId) → bound YES → 1 admission; queue count returns to 0, no phantom pending. |
| Q12-3a | ESTABLISHED | Default-manual M pending; J wake enqueued and held (count 1); bound NO → M at exactly 0 admissions; the lawful turn settlement permits the drain (claim + correlated wake turn start + queue to 0). Late/duplicate terminal replay through the REAL reachable paths (`notifyCoordinator.consumeTerminal` and the exact `recordTerminalReceiptFromLifecycle`) adds NO transport wake, NO queue insertion and NO execution; M still 0. |
| Q12-3b | ESTABLISHED (foreign) | Real owner switch to B (`switchActiveOwner`, epoch bump); B gets its OWN real host session; B-owned manual M pending. The foreign previous-owner J terminalizes under owner B → Elm decision `owner_mismatch` → 0 wake transport, 0 enqueue into B's real queue (`count = {available:true,count:0}`), 0 claims/dispatches; B M identity conserved, 0 admissions; B's own bound YES admits B M exactly once. |
| Q12-4 | ESTABLISHED (scoped) | Containment-failure residual (`postcondition override = alive`): no `command_job_terminal_committed` settlement, no wake decision/transport, no queue grant, authoritative count 0; the REAL production re-evaluation triggers were observed firing into the session-events seam. Clean terminal fact for a fresh same-owner job J2: the exported `maybeReevaluateDeferredContinuationOnTerminalSettlement` drove the session-events continuation seam (counter incremented after the clean fact). DECLARED SCOPE: the session-events seam is an observer; the real `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier` DECISION is not executed here — claim scoped to no clean terminal settlement / no wake / no grant. |

## F02 — authentic admission reachability with a current pending M (Q13)

| Row | Result | Observed load-bearing facts |
| --- | --- | --- |
| Q13-1 | ESTABLISHED (guard) | While M is pending, an eligible ordinary X driven through the ACTUAL host ingress (`LocalRuntimeHost.runTurn` with no explicit delivery) is resolved to `queue` because the real runtime is interactive and `!canStartRun()`; X is enqueued (delivery `queue`, no jobId), authoritative `list` = 1 / `count = {available:true,count:1}`; 0 claim, 0 additional run start (only M's own), 0 X admissions; M pending identity unchanged. NO supported concurrent ordinary occurrence exists in this owner — EXCLUDED_BY_ACTUAL_GUARD (`local-runtime-host.ts` resolvedDelivery ~2556-2560; `pending-prompt-service.ts` scheduleDrain/drain guard 712-720/732). |
| Q13-2 | ESTABLISHED | Live ALL re-armed via the REAL mode ingress while M pending: M pending identity unchanged and 0 implicit M admissions, X stays held. Valid bound M YES → M admits once. Then the REAL queue claims X after M's legal turn settlement and X executes ONCE under live ALL (decision `allow`, source in the `host_mode_*` family), no inherited ASK, queue drains to 0. |
| Q13-3 | ESTABLISHED | A stale/foreign bound response (different approvalRequestId) admits nothing and does not reassign M's owner/identity. A concurrent ordinary ingress attempt while M pending is queued (EXCLUDED_BY_ACTUAL_GUARD as above): only M's own turn started (1), 0 M admissions, M identity unchanged. The current bound M YES settles ONLY M exactly once; the queued follow-up drains afterwards; no phantom pending, no duplicate M admission. |

## Cardinality / evidence-level distinctions (observed separately)

1. terminal fact (manager lifecycle / receipt); 2. compiled-Elm consumed/drained decision; 3. wake transport input + ack (`buildSdkControllerEnqueueTerminalWake`); 4. real host queue enqueue (`onEnqueue`, promptId + jobId); 5. queue claim (`onBeforeDrain`, same promptId); 6. dispatch (`onBeforeDispatch`, `deps.send`); 7. executed runtime turn start (`onRunTurnStarted` + jobId); 8. provider/scripted model request (step shift) and ordinary A admission (executor invocation + approval decision). Ack ≠ claim ≠ dispatch ≠ admission.

## Explicit scope exclusions

- No P04/P14-A7/path/temp-root/Seatbelt/P06 residuals exercised; no sandbox broadening.
- No live provider, no real OS command, no live editor, no VSIX.
- `SdkSessionEventCoordinator` completion-barrier DECISION not executed (observer seam only).
- R11-P5 microtask-ordering precision and automatic runtime-occurrence identity remain open for consolidated C3-C4 (not claimed newly proven here).
- Historical incident attribution = CAPTURE_INSUFFICIENT; operator deployment = REPORTED only.
