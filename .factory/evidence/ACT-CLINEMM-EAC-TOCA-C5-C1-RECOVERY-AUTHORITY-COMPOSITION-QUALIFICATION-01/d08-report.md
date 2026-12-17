# ACT-CLINEMM-EAC-TOCA-C5-C1 — W3 / D08 actual pending-prompt queue drainage and successor authority

Date: 2026-12-17. Evidence class: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
Authority: DEFAULT Elm consume policy (no `consumeTerminalAuthority` injected), real
`PendingPromptsController` from `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts`
(real `enqueue`, real `scheduleDrain`/`drain`, real `emitSubmitted` → `pending_prompt_submitted`
with the structural `runtimeControlKind`), real `SdkSessionEventCoordinator` (real BCB hold, real
`reevaluateDeferredCompletionBarrier`, real `enqueueCompletionContinuationIfHeld` with the real Elm
continuation-control + deferred-completion-barrier kernels), real `TurnStateTracker` phase writer,
real Elm completion-authority kernel, and the production `command_status` factory with the
production deferral condition.

Substitutions (none is the authority under test): no model transport; `send` records the ADMISSION
and resolves (the delivered turn is not modelled); `agent.canStartRun()` is the explicit SCHEDULING
BARRIER the witness controls to keep an entry QUEUED before drainage; the synthetic held identities
(`cmd_c5c1_d08_*`) are registered through the real observation + lifecycle APIs (SYNTHETIC_REAL).

## Source contract (frozen before running)

- `scheduleDrain` refuses when `pendingPrompts.length === 0 || aborting || drainingPendingPrompts || !agent.canStartRun()`
  (`pending-prompt-service.ts:712-724`); an entry can therefore be QUEUED while the agent cannot start a run.
- `drain` re-checks `aborting`/`drainingPendingPrompts`/`canStartRun()` and shifts exactly ONE entry
  (`:726-736`); C5 `onBeforeDrain` fires once per shift, C6 `onBeforeDispatch` once immediately before `send`.
- `enqueue` dedupes by prompt text (`:646`) and fires `onEnqueue` on every call with the surviving tail
  entry (`:655-674`).
- `pending_prompt_submitted` advances `bcbSuccessorAdmissionGeneration` (`sdk-session-event-coordinator.ts:5690`)
  and distinguishes the host-owned continuation by the structural `runtimeControlKind` (`:5681-5716`);
  a user prompt with no stamp takes the ordinary activation path.
- `enqueueCompletionContinuationIfHeld` dedupes on `(sessionId, taskId, epoch)` and suppresses on an
  unchanged (pure-superset) held set; a held-set CONTRACTION releases the rearm and permits a fresh
  continuation (`:4677-4700` + the Elm E3.1 consult).

## Experiment matrix (executed; 4/4 GREEN)

Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-recovery-authority-c5c1.d08.probe.test.ts`
Exit 0, tests 4 passed (4). Receipt: `receipt-c5c1-d08-vitest.log` (+ `.full.log`).

| ID | Schedule | Observed |
| --- | --- | --- |
| D08-A | receipt-backed held identity; `canStartRun()===false` (drain refused); completion attempt; stalled reevaluation + duplicate attempt (intervention BEFORE drain); then release the barrier | enqueue hook 1, queue holds 1 entry, 0 sends / 0 drains while blocked; ONE `completion-continuation-stalled` intervention and ONE `error` phase write; no NEW successor (enqueued stays 1, queue stays 1); after release: 1 drain / 1 dispatch / 1 send with `runtimeControlKind: completion_continuation_control`, queue 0, ONE `pending_prompt_submitted` with the structural stamp; 0 completed writes |
| D08-B | the same flow; after the successor ADMISSION, a late predecessor verdict (stalled reevaluation + duplicate completion attempt + second reevaluation) | cardinality conserved: enqueued 1, drains 1, sends 1, queue 0; admitted promptId/jobId unchanged; the continuation admission wrote EXACTLY ONE new `streaming` phase (writer `session-event-pending-prompt-submitted`) and the late verdict neither repeats nor demotes it; the late verdict yields the ONE stalled intervention (`error` write 1); 0 completed writes; no Elm `authorize` |
| D08-C | duplicate enqueue of the identical continuation prompt while queued; stale predecessor verdict delivered BEFORE drainage; drain; then re-deliver the successor's own `pending_prompt_submitted` and a stale predecessor callback AFTER admission; isolated foreign-owner lifecycle fact | enqueue hook fires 2, queue holds 1 (real dedupe); 1 drain / 1 dispatch / 1 send only; owned outstanding unchanged (`[cmd_c5c1_d08_c]`); the foreign receipt was `no_obligation` and left NO disposition and no credit; 0 completed writes |
| D08-D | positive control: stalled episode; independent USER prompt (no `runtimeControlKind`) through the real queue; then a genuine HELD-SET CONTRACTION by observing ONE identity through the real tool | the prior authorized continuation + the user prompt are each admitted exactly once (2 drains / 2 sends; the continuation retains `jobId` + stamp); the tool answers `ok:true, observation: evicted_receipt`; owned outstanding contracts `[A,B] → [B]`; a FRESH continuation is enqueued (enqueued 2→3) for the remaining held identity, drained and admitted once (sends 3, last with `completion_continuation_control`); queue 0; 0 completed writes; no Elm `authorize` |

## Decision

D08_ACTUAL_QUEUE_DRAIN = QUALIFIED at the production seam: the continuation enters the REAL queue,
stays queued while drainage is refused, drains exactly once when released, and the structural
`runtimeControlKind` stamp survives the queue round-trip to the session-event writer.
D08_SUCCESSOR_ADMISSION_CARDINALITY = one enqueue → one shift → one `send` per admitted authorized
entry; duplicates dedupe; a late predecessor verdict does not re-enqueue, revoke or duplicate.
D08_GENERATION_CONSERVATION = an unchanged held set grants NO fresh entitlement (dedupe/stall);
a genuine held-set contraction (real observation) releases the entitlement and a NEW authorized
successor is admitted; no cross-owner credit and no fabricated completion in any arm.
An attested item is not host-verified. Limitations: the admitted turn is not modelled (scripted
`send`); the Elm completion authority returned no `authorize` in any arm (the held obligation stays
held), so the "authorized successor completes" transition is covered by F03's boundary, not here;
no real-life `agent.canStartRun()` transition is exercised — the barrier is witness-controlled.
