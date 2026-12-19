# W1/W2 — Actual decision input/result/effect source-to-witness map

ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1. Subject head measured on `ENTRY_HEAD`
`529fa1bd6d2bb27e2aab1d3e666dc5a85278f2bb` (no production delta; only two test-side files changed).

## ACTUAL_COORDINATOR_PRODUCTION_SELECTED_DECISION_PATH

Before this ACT the production terminal ingress reached an OBSERVER-ONLY seam:
`apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts`
`sessionEventsStub.reevaluateDeferredContinuation` / `reevaluateDeferredCompletionBarrier`
incremented counters only and took NO decision.

After (test-side fixture, opt-in only — legacy default preserved):
`seam.enableRealSessionEvents(gates?)` constructs an ACTUAL
`SdkSessionEventCoordinator` (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`, exported class)
whose read/write inputs are backed by the same REAL state the seam owns:

| Coordinator option | Real source wired by the fixture |
| --- | --- |
| `messageTranslatorState` | the seam's real `MessageTranslatorState` (real `MessageIdMinter` epoch) |
| `sessions.getActiveSession()` | the seam's live `activeSession` (live owner `sessionId`) |
| `messages` | the seam's real `SdkMessageCoordinator` |
| `getTask()` | the seam's real `TaskProxy` (`task.taskId`) |
| `setTurnPhase` / `getTurnPhase` | the seam's real `TurnStateTracker` (phase write + read) |
| `getElmCompletionAuthorityDecision` / `flushElmAuthorityForSession` | PRODUCTION-SELECTED compiled-Elm module `completion-authority-elm-authority-runtime` (same module `SdkController` wires at `SdkController.ts:4322-4324`) |
| `getBackgroundCommandJobStates` / `getBackgroundCommandJobOwners` | real controller projection maintained by the production `updateBackgroundCommandState` publication on `publisherThis` |
| `hasRunningBackgroundJobForOwner` / `getActiveJobOwnershipSnapshot` | the REAL `CommandJobManager` |
| `getUnconsumedOwnedTerminalResultCount` / `getUnconsumedOwnedTerminalJobIds` | the production-selected `BackgroundNotifyCoordinator` |
| `getActiveNotifyCount` / `hasActiveNotify` / `getLaunchedBackgroundJobIds` | the production-selected `BackgroundNotifyCoordinator` / real launch log |
| `getPendingPromptCount` | the REAL `LocalRuntimeHost.pendingPrompts.count(sessionId)` (the authentic queue) |

Ingress delegation:
- `SdkController.maybeReevaluateDeferredContinuationOnTerminalSettlement(event, sessionEvents)`
  (`SdkController.ts:8577`) → `sessionEvents.reevaluateDeferredContinuation()` (SYNC
  production-selected method) → executed on the ACTUAL coordinator.
- `SdkController.maybeReevaluateDeferredContinuation(...)` (`SdkController.ts:8526-8546`, invoked by
  the real `updateBackgroundCommandState` terminal-idle publication, `SdkController.ts:8474`) →
  `reevaluateDeferredContinuation()` AND `await sessionEvents.reevaluateDeferredCompletionBarrier()`
  (ASYNC; awaited, real result observed before the assertion frame).
- Observer counters (`sessionEventsCalls()`) remain transparent observers only.

## CB-1 — held pending: executed branch + observed effect

Witness: `act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`
`describe("C3-C4-C1-C2-C3-01 W1 — CB-1 held ...")` (run: `w1-witness-vitest.log`, 10/10 passed).

Lifecycle (Q12-2-shaped, REAL host): J (managed notify job) launched under scoped ALL, ALL withdrawn
through the real mode ingress (`setSessionAutoApprovalOverride` → `SessionAutoApprovalStore`),
genuine manual occurrence M pending in an active `LocalRuntimeHost.runTurn` (real pending ASK,
0 admissions), then J cleanly terminalizes (`resolveExit(0)`, postcondition `gone`).

Executed decision and its actual effect:
- `reevaluateDeferredContinuation()` ran on the ACTUAL coordinator and took the applicability GUARD
  branch (`if (!this.deferredContinuation) return`, coordinator L2040-2041): in this lifecycle no
  turn-end was ever deferred by the production rule (no marker), so NO phase write occurred.
- `reevaluateDeferredCompletionBarrier()` ran and took the marker-missing branch (L3172-3215):
  no completion request is pending/held in this lifecycle, so no marker was manufactured and no
  completion was released or committed.
- Named assertions observe the actual effect (not a call count):
  `getDeferredContinuationForTesting() === undefined`,
  `getCurrentDeferredCompletionBarrier() === undefined`,
  `turnStateTracker.currentPhase === phaseBefore` (no `awaiting_followup`/`resumable`/`completed`),
  M owner / `approvalRequestId` / `messageTs` conserved, M admissions 0, REAL queue holds exactly one
  J entry (`pendingPrompts.count === {available:true,count:1}`), zero claim / dispatch / run start
  for J, only M's own turn started.
- No artificial completion request was created inside M's pending state.

## CB-2 — release and containment refusal through genuine lifecycle ingress

Witness: `describe("C3-C4-C1-C2-C3-01 W2 — CB-2 release/refusal ...")`.

Genuine ingress: `SdkSessionEventCoordinator.handleSessionEvent({type:"agent_event",payload:{sessionId,
event:{type:"done",reason:"completed",text:""}}})` while J is an owned running notify job. The
PRODUCTION handler computes `outstandingAutonomousWork` from the real providers (running job /
pending prompts / active notify) and itself registers `deferredContinuation` with the real
`{sessionId, taskId, epoch}` triple (coordinator L7556-7570) — no test backdoor, no hand-written
marker. Asserted marker identity equals `(sessionId, task.taskId, minter.epoch)`.

Release: J terminalizes cleanly; the real terminal ingress drives
`reevaluateDeferredContinuation()`; rule 3 (no owned running job) passes; the production branch
consumes the marker (`getDeferredContinuationForTesting() === undefined`) and the production writer
commits `awaiting_followup` (`turnStateTracker.currentPhase === "awaiting_followup"`).

Adjacent containment-failure REFUSAL control (same ingress, fresh obligation J2): a fresh genuine
marker is registered under J2; `CommandJobManager` postcondition probe reports `alive`, the manager
commit is `containment_failed` (no `command_job_terminal_committed`); the REAL decision consumes the
marker WITHOUT releasing a handoff (`currentPhase !== "awaiting_followup"`), produces no clean
terminal wake and no queue grant (enqueued for J2 = 0).

## ACTUAL_OBLIGATION_PENDING_AND_QUEUE_IDENTITY_ORDER

All identities are SOURCE-OWNED runtime-minted values, never synthesized by the witness; the
assertions are relational (equality against the values the production objects minted):
- M: `pendingApprovalOwner().toolCallId` (real tool-call id), `approvalRequestId` (minted by the
  real emission helper and captured from the published state), `messageTs` (real minter id).
- J: `CommandJobManager` job id (`cmd_...`), queue `promptId` minted by the real host queue,
  `delivery: "queue"`, `jobId` lineage preserved through enqueue → claim → dispatch → run start.
- `taskId` = `TaskProxy.taskId` (= session id in the fixture); epoch = real `MessageIdMinter.epoch`.
- Concrete runtime values (minted GUIDs / job ids) are not printed into the log; the witness pins
  their equality across the lifecycle. Any value not surfaced by the production API is UNOBSERVED.
- `SP-QUEUE-PROJECTION-JOIN` is NOT established here (no machine join receipt, no canonical join).

## SOURCE DELTA AND CAUSAL RED/GREEN OR GUARD

- Production source delta: NONE. Only test-side files changed:
  `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` (opt-in real
  coordinator behind the existing observer stub) and
  `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`
  (CB-1 / CB-2 cases). `vitest.config.aa01c3c3c4c1.ts` untouched (real core aliases preserved).
- Executed-causal evidence class: applicability GUARD for CB-1 (the real source guard is the
  absence of a deferred completion request in the held-M lifecycle, proven by the executed
  `getCurrentDeferredCompletionBarrier() === undefined` predicate + executed guard-branch effects),
  plus RELEASE (CB-2) and REFUSAL (CB-2 containment control) executed through the genuine lifecycle
  ingress. No production contradiction was exposed, so no production repair was made.
- Declared substitutions (unchanged): controlled supervisor, scripted provider, counted executor,
  test transport/host fixture; the compiled Elm completion authority, `LocalRuntimeHost`,
  `PendingPromptsController`, `CommandJobManager`, `BackgroundNotifyCoordinator`,
  `SdkSessionEventCoordinator`, `SdkInteractionCoordinator` are REAL.

## Gate results (executed, raw logs in this root)

- `w1-witness-vitest.log`: dedicated config `vitest.config.aa01c3c3c4c1.ts` → 10 passed / 0 failed /
  0 skipped (Q12-1, Q12-2, Q12-3a, Q12-3b, Q12-4, Q13-1/Q13-2, Q13-3, CB-1, CB-2, isolation).
- `repository-hygiene.log`: `bun factory/scripts/check-repository-hygiene.ts` → PASS
  (20269 tracked paths, 0 ephemeral root fixtures).
- `biome-lint-changed.log`: biome lint on the two changed files → EXIT 0 (2 files checked).
- `extension-typecheck.log`: `apps/vscode bun x tsc --noEmit` → EXIT 0.
- NOT re-run here (out of scope for a test-only checkpoint; conserved from W0): canonical gate
  125/125, paired projection/emitter 4+10 + negatives.
