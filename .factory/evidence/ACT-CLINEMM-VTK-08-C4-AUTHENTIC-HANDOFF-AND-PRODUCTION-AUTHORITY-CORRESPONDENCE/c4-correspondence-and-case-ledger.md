# ACT-CLINEMM-VTK-08-C4 — correspondence witness and case ledger

Witness under test (committed): `apps/vscode/src/sdk/__tests__/vtk08c4.authentic-handoff.production-authority.witness.test.ts`
Qualification subject: HEAD `8a62d79b37bff37fdb83292e0dd53a09c65c3cbd`, tree `a7bbd636d034b8f482593fdabfb359a9f0cce2bc`
Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (offline; NOT LIVE)

## What C3 was missing and what C4 replaces

| C3 finding (P0) | C4 corrective action taken |
| --- | --- |
| `runtimeAttempt()` built `AgentRuntime` with `tools: []`; `emitSubmitAndExit()` then hand-built `content_start` / `content_end` / `done` | The C4 witness constructs NO event. The runtime owns a terminal completion tool (`lifecycle.completesRun === true`) and consults the production completion gate; its own `runtime.subscribe` events are translated by the production `RuntimeEventAdapter` and delivered unchanged into the production `SdkSessionEventCoordinator.handleSessionEvent`. |
| C3 passed `consumeTerminalAuthority: legacyConsumeTerminalPolicy` | C4 constructs `BackgroundNotifyCoordinator` with NO `consumeTerminalAuthority` override, so `defaultElmAuthority` -> `invokeElmForConsumeDecision` (compiled Elm `background-notify-authority` kernel) is the selected authority; its real decisions are observed through the incumbent `recordNotifyDecision` audit sink. |
| C3 left the upstream observation provider unregistered | C4 registers it through the production closure shape (`setOutstandingTerminalObservationProvider`, SdkController.ts:2453-2462) and binds it, and the downstream count/list providers (SdkController.ts:3939-3962 shape), to ONE `BackgroundNotifyCoordinator` instance for the same `(sessionId, taskId)` owner triple. |
| C3 A05-W expected upstream release while an observation was outstanding | C4 records the actual reachability: with an observation outstanding the terminal-ledger observation check (session-host.ts:2692) ALSO holds upstream; the genuine deferral seam is after the real upstream release and before the downstream commit (OP03). |
| C3 left the freeze premise (`T08_freeze_conserves_B_TWL`, `s_d == s_u`) as an assumption | C4 exercises the real terminal-ledger freeze (F01/F02) and shows the freeze is a LEDGER-RECORD freeze independent of the external artifact. |

## Expected / executed case IDs

| Case | Expected outcome (frozen before execution) | Executed | Result |
| --- | --- | --- | --- |
| HJ01 | Real runtime gate HOLDS on mandatory work; runtime continues; no successful terminal authorization/commit | yes | PASS — run status "failed" (maxIterations after the gate held), continuation text contains "TASK WORK LEDGER", terminal event `error` (not `done:completed`), 0 commits, phase != completed |
| HJ02 | Gate releases; runtime emits terminal events; coordinator commits at the production writer | yes | PASS — status "completed"; delivered content_start/content_end/submit_and_exit + done:completed from the runtime+adapter; 1 commit; phase completed; writer `session-event-turn-complete-completed` |
| HJ03 | Authentic events under a MISMATCHED session identity cannot authorize this session's completion | yes | PASS — 0 commits, phase != completed |
| OP04 | Production-selected authority decides; a result receipt alone does not settle the required observation; wrong identity clears nothing; matched settlement clears exactly the identity | yes | PASS |
| OP04b | The default Elm authority's real decision is recorded through `recordNotifyDecision`, with matching owner identity; unmatched job yields `no_marker` | yes | PASS — decision `drained`, record sessionId/taskId match; `no_marker` for an unmatched job |
| OP01 | Work-first: hold on mandatory work; after qualification the SAME upstream provider still holds on the outstanding observation; settlement then admits authentic completion | yes | PASS — upstream gate returned HELD naming `job-vtk08c4-op01`; after settlement commit == 1 |
| OP02 | Observation-first: settling the observation first still refuses on mandatory work; after qualification authentic completion commits | yes | PASS |
| OP03 | Upstream released; real owned observation outstanding before commit -> coordinator DEFERS (no commit); settlement + production drain trigger commits | yes | PASS — deferred hold observed (0 commits), then 1 commit at `session-event-turn-complete-completed` |
| F01 | Terminal ledger refuses a legitimate new mandatory registration; positive control on nonterminal ledger accepts it | yes | PASS — `terminal_ledger_frozen`, revision/mandatory set unchanged, no new item; control `committed` |
| F02 | Qualification mutation/invalidation refused on terminal ledger; external artifact removal does not mutate the frozen record | yes | PASS — invalidation and verifyItem both `terminal_ledger_frozen`; after artifact removal revision unchanged and verifyItem still refused |
| F03 | Freeze refusal and the subsequent commit share the SAME session/task/attempt identity | yes | PASS |
| AUTONOMOUS_PER_JOB (`perJobOutstandingNotifyWork`) | Reachable with the incumbent harness | NOT_EXECUTED | Explicit gap: requires a launched background-job id from `messageTranslatorState.getLaunchedBackgroundJobIds()` produced by a real launched job; the C3 model-only coverage stands, no runtime witness is claimed here |

## Production seams exercised (resolved source names)

- Completion gate install: `apps/vscode/src/sdk/task-work-ledger/session-host.ts` `taskWorkLedgerCompletionGate` (installed by the session factory at `cline-session-factory.ts`), consumed by `sdk/packages/agents/src/agent-runtime.ts` `getCompletionGateHold` / the `completesRun` tool path (`findCompletingToolMessage`, `agent-runtime.ts:7511-7545`).
- Terminal completion tool contract: `sdk/packages/core/src/extensions/tools/definitions.ts:1412-1444` (`lifecycle.completesRun === true`; runtime check at `agent-runtime.ts:13086`). The witness builds the tool with the same `createTool` primitive and the same lifecycle marker because importing the SDK source from `apps/vscode` violates the tsconfig `rootDir` (TS6059). The contract the runtime consumes is identical.
- Runtime -> host event bridge: `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` (`RuntimeEventAdapter.translate`), surfaced to the host through the vitest `@cline/core` stub re-export; delivered into `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` `handleSessionEvent`.
- Production commit writer: `setTurnPhase("completed", undefined, "session-event-turn-complete-completed")` (immediate path `:7218`, deferred path `:4016`).
- Consumption authority default: `apps/vscode/src/sdk/background-notify-coordinator.ts:1893` (`defaultElmAuthority` = `invokeElmForConsumeDecision`), selected at `:6834`; the legacy seam `legacyConsumeTerminalPolicy` (`:8045`) is NOT used.
- Shared observation registry: upstream `setOutstandingTerminalObservationProvider` (`SdkController.ts:2453-2462`), downstream `getUnconsumedOwnedTerminalResultCount` / `getUnconsumedOwnedTerminalJobIds` (`SdkController.ts:3939-3962`); drain trigger `onOwnedTerminalSetDrained` (`SdkController.ts:2353-2362`) -> `reevaluateDeferredCompletionBarrier`.
- Terminal ledger freeze: `apps/vscode/elm/task-work-ledger/src/Transition.elm:280-290` (`requireActive` -> `TerminalLedgerFrozen`), reason string at `:2105-2106`; tool-side mapping `ledger-tool.ts:1472`; the terminal disposition is reached through the production completion gate (`evaluateCompletion`), not by `verifyItem("root")` alone.

## Adversarial / matched controls executed

| Control | Class | Observation |
| --- | --- | --- |
| HJ03 mismatched session identity at the real coordinator ingress | runtime negative witness | The same authentic completed-run events delivered under `SESSION-VTK08C4-HJ-MISMATCH` produced no commit for the real session |
| OP04 wrong-identity settlement | runtime negative witness | `consumeNonNotifyTerminalObservation` with a foreign sessionId cleared nothing |
| OP04 receipt-without-settlement | runtime negative witness | `recordTerminalReceiptFromLifecycle` "recorded" left the observation outstanding (list non-empty, count 1) |
| OP04b invalid terminal state | authority negative witness | The compiled Elm authority answered `no_marker` with reason `terminal_state_rejected:unknown_terminal_state` for an invalid `CommandJobState` (fixture input error; corrected to `exited`) |
| F01 nonterminal positive control | positive control | A genuinely nonterminal ledger accepted `proposeBreakdown`; the terminal ledger refused it with `terminal_ledger_frozen` |
| OP03 hold-before-settlement | transition control | Delivering the runtime's own completion events with an outstanding owned observation produced 0 commits; after settlement 1 commit |

## Honest limitations

1. The upstream registration and the downstream providers in the fixture use the exact `SdkController` closure SHAPES; no test in this repository constructs a `SdkController` instance, so the closure is composed in the witness rather than obtained from a controller instance.
2. The witness is offline (`SYNTHETIC_REAL / REAL_PRODUCTION_SEAM`); it is NOT a live qualification and no VSIX was built, installed or launched.
3. The completion tool is built from `createTool` with `lifecycle.completesRun === true` rather than imported from `createSubmitAndExitTool` (tsconfig rootDir constraint, see above).
4. `perJobOutstandingNotifyWork` has no runtime witness in this ACT (model-only coverage from C3 stands).
5. The C3 Dafny model (`tools/formal-verification/verification/vtk08c3.cross-authority-composition.dfy`, 72 verified) was NOT modified; the freeze premise `T08_freeze_conserves_B_TWL` remains CONDITIONAL and should be restated over the frozen ledger record rather than over external subject/oracle validity.

No production mutation, no new diagnostic, no gate-engine extension and no test framework was introduced: the only changed tracked file is the C4 witness test plus this evidence directory.
