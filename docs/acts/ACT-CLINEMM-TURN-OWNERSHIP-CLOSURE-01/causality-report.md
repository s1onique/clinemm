# ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 — W3 / A4 Causality Report

**Status:** RED REPRODUCED; causal chain established by executable witnesses.
**ENTRY_HEAD:** `045da5123205ec81b058cdb83daafc5fd884014d`.
**Witness:** `apps/vscode/src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts`
**Command:** `cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.ts src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts`
**Exit code:** `1` — `Tests 2 failed | 2 passed (4)`.

---

## 1. The exact production seam

The responsible writer is `session-event-turn-complete-resumable-straggler-preserve`,
committed from **two** production sites in
`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:

| Site | Line | Path |
|---|---|---|
| A | `6204-6208` | the session `done` handler, "no committed terminal response" branch, when `outstandingAutonomousWork === false` |
| B | `1830` | `reevaluateDeferredContinuation()` — the Q5 terminal-settlement release |

Both sites commit the **user-owned** phase `awaiting_followup` — the "Your turn"
projection.

The predicate that selects site A is `outstandingAutonomousWork`
(`sdk-session-event-coordinator.ts:6100-6105`):

```
ownerStillRunning || unattributableRunningJob ||
pendingPromptAuthorityUnknown || pendingPromptsKnown > 0 || activeNotifyCount > 0
```

**It contains no term for the run's termination classification.** Nothing on
that path distinguishes "the agent yielded to the operator" from "the runtime
interrupted the run".

## 2. Discriminators D1–D6 (each answered by an executable observation)

| id | Question | Observation | Verdict |
|---|---|---|---|
| D1 | Does the straggler branch establish a continuation obligation? | At site A the marker is registered **only** in the `outstandingAutonomousWork === true` branch (`6194-6199`). In the `else` branch (site A) **no** `deferredContinuation` marker exists. At site B the marker is the *precondition*. | **NO** at site A — this is the lost obligation. |
| D2 | Is that obligation retained until settlement? | `DeferredContinuation` (`sdk-session-event-coordinator.ts:852-857`) carries `{sessionId, taskId, epoch, deferredAt}` only. It carries **no termination classification**, so even when the marker exists the release path cannot tell an interrupted run from a genuine yield. | **NO** — the marker cannot express the fact. |
| D3 | Does terminal settlement reach the authoritative re-drive boundary? | `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement` (`SdkController.ts:7537`) → `coordinator.reevaluateDeferredContinuation()`. RED-A-03 drives this exact call and the release **does** happen. | **YES** — the trigger is intact. |
| D4 | Does the re-drive find the correct task/session/epoch? | Identity triple checked at `1620-1644`; RED-A-03's release passed those checks. | **YES**. |
| D5 | Can a runtime abort bypass the continuation registration path? | **YES — the causal mechanism.** RED-A-04 proves it executably: the raw event still carries `reason: "aborted"`, but the translator drops it — `turnComplete`, `sessionEnded`, `wasErrorSeen()`, `wasAttemptCompletionSeen()` and `wasTerminalResponseCommittedThisTurn()` are **identical** for `reason:"aborted"` and `reason:"completed"`. | **YES**. |
| D6 | Does an actual user cancellation intentionally suppress continuation? | The cancel path writes `resumable` **before** aborting (`SdkController.ts:5456`, writer `controller-cancel-task`), and the done-handler straggler guard (`4986`) preserves it. An operator cancel never reaches the straggler writer. | **YES** — already safe; must stay so. |

## 3. The causal chain (established, not hypothesised)

1. The runtime is interrupted. The SDK dispatches `done(reason:"aborted")`
   (`sdk/packages/core/src/runtime/host/local-runtime-host.ts:3289-3294`;
   `runtime-event-adapter.ts:499` maps the aborted finish reason).
2. **The classification is DROPPED at the translator boundary**
   (`apps/vscode/src/sdk/message-translator.ts:2403-2481`): the `done` case
   handles `reason === "error"` and `reason === "completed"` and has **no**
   branch for `"aborted"`. `TranslationResult` carries no reason field, and
   `MessageTranslatorState` records no interruption fact. (RED-A-04.)
3. The coordinator's `done` handler therefore sees an ordinary turn
   termination with no committed terminal response.
4. `outstandingAutonomousWork` (`6100-6105`) is false — the owned job has no
   running entry the predicate can see — so the handler takes the `else`
   branch and commits **`awaiting_followup`** through
   `session-event-turn-complete-resumable-straggler-preserve` (site A,
   `6204-6208`).
5. **No continuation obligation exists** — the deferred marker was never
   registered (D1). When the job's terminal state is published 1 ms later,
   the re-drive boundary fires (D3) but has nothing to re-drive.
6. The task is structurally stranded in "Your turn". This matches the
   incident's `markerMissing: 130, markerPresent: 0,
   enqueueCompletionContinuationInvoked: 0` — the BCB marker family
   (`completion-continuation-upstream-runtime.ts`; recorded at
   `sdk-session-event-coordinator.ts:2531-2549`) was never armed because no
   completion was ever attempted.

**The defect is a classification loss at the translator boundary, surfacing
at the straggler writer.** It is NOT a missing re-drive trigger (D3), NOT a
missing marker (D2 shows the marker cannot carry the fact), and NOT a React
or task-header presentation problem (the writer commits the phase; the header
merely projects it).

## 4. The single unresolved sub-discriminator (honest remainder)

The archive shows the transition at `08:28:24.602` and the Vitest terminal
publication at `08:28:24.603` — the phase commit **precedes** the terminal
publication, which points at **site A** (the `done` handler), since site B
requires the settlement first. For site A to take the `else` branch, the
ownership predicate must have seen no running owned job at that instant.

The remaining unproven detail is **which** of two production readings applied:

- (i) the manager had already removed the job from its active map
  (`command-job-manager.ts:3332` deletes on finalize) while the controller
  projection still said "running" — the EOC02-C01 divergence window; or
- (ii) the job's owner stamp did not match the active session, so the
  exact-owner lookup at `command-job-manager.ts:3860-3871` answered `false`.

Both produce the same observable (site A's `else` branch) and **both are
upstream of the same writer**. Neither changes the repair, which is bounded
to the straggler writer's classification, so this remainder does not block
the repair — it only limits the precision of the incident narrative.

## 5. Ablation evidence

The witness is a **contract** witness: it asserts required behaviour, so it
fails pre-repair and passes post-repair. The causal necessity of each term
was established by removing it *in the witness*, not in production:

| Ablation | Observation |
|---|---|
| Remove the abort-vs-completed distinction from the input (RED-A-02 control) | The genuine user-owned yield still commits `awaiting_followup` — the control passes, so the RED is specific to the interruption, not to the writer. |
| Remove the interruption classification from the translator's view (RED-A-04) | The two terminations become **identical** across every field the coordinator consults — proving the classification is what the coordinator lacks, and that no other predicate term can substitute for it. |
| Remove the deferred-release trigger (RED-A-03 keeps it) | The release **still** commits `awaiting_followup` — proving the trigger is intact (D3) and the defect is the released phase, not a missing re-drive. |

## 6. The bounded repair this evidence authorises

At the existing authority boundary, with no new state machine, no new wire
field, and no new dispatch mechanism:

1. The translator must **preserve** the interruption classification
   (`done` with `reason: "aborted"`) as a turn-scoped fact on
   `MessageTranslatorState` — the same pattern already used for
   `wasErrorSeen()` / `wasAttemptCompletionSeen()`.
2. The straggler writer must **not** commit the user-owned `awaiting_followup`
   for an interrupted run; it must commit the EXISTING `resumable` phase —
   the established "the run was abandoned before it produced a terminal
   response" affordance already published by the cancel path
   (`controller-cancel-task`) and the containment-failure hold
   (`session-event-turn-complete-containment-failed-resumable`).
3. The deferred marker must **carry** the classification (D2) so the release
   path at site B reaches the same verdict.
4. A new writer id must be registered in the turn-phase contract allowlist
   (`apps/vscode/src/sdk/turn-phase-contract.ts:418-439`).

This repair is safe for operator cancellation (D6: the cancel path already
owns `resumable` and the straggler guard preserves it) and it introduces
**no automatic continuation** — it corrects a phase projection, which is
exactly the ACT's "conservation of execution ownership" invariant:

> Every nonterminal task must either possess a valid progress obligation or
> expose a truthful stopped/failure state.

An interrupted run must expose the truthful **stopped** state, not a false
**handoff** to the operator.
