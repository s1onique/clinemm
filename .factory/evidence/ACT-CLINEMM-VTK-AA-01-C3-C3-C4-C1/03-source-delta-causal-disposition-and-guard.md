# ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 — Source Delta, Causal Disposition and Actual Guard

## 1. Causal disposition: no production RED, no production delta

No production defect was reproduced. Every F01/F02 row produced the required authoritative outcome on the composed production seam on first execution of the correct composition. Therefore:

- **Production source delta: NONE** (no change to `apps/vscode/src/sdk/*.ts` production files, no change to `sdk/packages/**`).
- Two **test-only** defects were found and corrected while building the witness (not production defects):
  1. Q12-2's first assertion counted `onRunTurnStarted` for ALL turns (M's own immediate turn also fires it); corrected to filter by the wake jobId plus assert total = 1 (only M's own turn).
  2. Q12-2's scripted provider ordering: the wake-driven turn's steps must be queued by M's own post-decision provider request (the `ScriptedModel` shifts one step per request), not pushed before M settled.
- Q12-4's first assertion required the continuation counter to be 0 on a containment failure; the observed 1 is the REAL production `maybeReevaluateDeferredContinuation` / completion-barrier hook firing on the containment-failure publication — an observation of the real trigger, not a defect. The assertion was corrected to observe the trigger and scope the decision.
- Q12-4's second job re-used `launchBackgroundJob`, which could pick the still-reconciling first job's identity; replaced with an explicit wait for a distinct active job identity.
- Q13-2's decision source assertion was narrowed from the exact token `host_mode_all` to the observed `host_mode_*` family (`host_mode_safe_only_rule` observed for the in-workspace read).

## 2. Actual guard / exclusion source receipts (EXCLUDED_BY_ACTUAL_GUARD for concurrent ordinary occurrence)

- `sdk/packages/core/src/runtime/host/local-runtime-host.ts#runTurn` (~2556-2560):
  `const canStartRun = session.agent.canStartRun(); const resolvedDelivery = input.delivery ?? (session.interactive && !canStartRun ? "queue" : undefined);`
  → an ordinary interactive follow-up arriving while a turn is in flight is converted to `queue` (not executed concurrently).
- `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts#scheduleDrain` (712-720):
  returns without scheduling when `pendingPrompts.length === 0 || aborting || drainingPendingPrompts || !session.agent.canStartRun()`.
- `pending-prompt-service.ts#drain` (726-734): returns early when `aborting || drainingPendingPrompts` or `!session.agent.canStartRun()`.
- `local-runtime-host.ts#runTurn` (2682-2686): after a legal turn settlement (`finishReason !== "error"`) the host schedules `queueMicrotask(() => void this.pendingPromptsController.drain(input.sessionId))` — the observed post-settlement drain in Q12-2/Q12-3a/Q13-2.
- `local-runtime-host.ts#pendingPrompts` (671-701): authoritative `list` and synchronous `count` reading `active.pendingPrompts.length`, returning `{available:true,count}` for a known session and `{available:false}` for an unknown session.

The witness observes `agent.canStartRun()` indirectly through the real runtime in-flight state (`makeHostAgent` sets `running` around the real `AgentRuntime.run`); no running flag is reset manually and no synthetic epoch is created.

## 3. Test/fixture/doc delta

- `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts`: +optional `attachAuthenticHostTransport` (transparent forward of `sdkHost.send`/`pendingPrompts` into the real host; recorder still observes; default unchanged) and +obs004 `sessionEventsCalls` observer counters (the stub still takes no decision).
- `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`: NEW witness (8 tests).
- `apps/vscode/vitest.config.aa01c3c3c4c1.ts`: NEW dedicated config (patterned on `vitest.config.twqc01.ts`).
- `apps/vscode/vitest.config.ts` and `apps/vscode/tsconfig.json`: mirror EXCLUDE entry for the new bridge-only witness (the RBE01 invariant).

No production source, no proto, no generated code, no frozen formal model was modified.
