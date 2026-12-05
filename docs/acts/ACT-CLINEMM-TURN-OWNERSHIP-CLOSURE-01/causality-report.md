# ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 — W3 / A4 Causality Report

**Status:** RED REPRODUCED; causal chain established by executable witnesses.
**ENTRY_HEAD:** `045da5123205ec81b058cdb83daafc5fd884014d`.
**Witness:** `apps/vscode/src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts`
**Command:** `cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.ts src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts`
**Exit code:** `1` — `Tests 2 failed | 2 passed (4)`.

---

## 0. CORRECTION-01 (bounded final) — the historical site attribution is UNRESOLVED

**This section is the authoritative correction of the causal claim in §3 and §4
below. The production repair at `fb2de599` is NOT reopened; the executable
RED/GREEN result is unaffected and is preserved verbatim.**

### 0.1 The defect in the historical evidence

§3 step 6 and §4 (and `recon-report.md` R3/R4) relied on the incident counter
family `markerPresent: 0 / markerMissing: 130` as the discriminator between
**site A** (the `done` handler, `6204-6208`) and **site B**
(`reevaluateDeferredContinuation()`, `1830`).

**That counter family does NOT observe the coordinator's Q5 deferred-continuation
marker.** It observes a DIFFERENT field on the SAME coordinator instance:

| | Q5 deferred continuation | BCB barrier |
|---|---|---|
| Field | `this.deferredContinuation` | `this.deferredCompletionBarrier` |
| Declared | `sdk-session-event-coordinator.ts:998` | `sdk-session-event-coordinator.ts:1007` |
| Read by | `reevaluateDeferredContinuation()` — `:1626-1627` | `reevaluateDeferredCompletionBarrier()` — `:2566` |
| Read by | the Q5 release path | the BCB re-evaluation path |
| Counter instrumentation | **none** | `recordMarkerPresent()` / `recordMarkerMissing()` (`completion-continuation-upstream-runtime.ts:315-326`) |

The `markerPresent` / `markerMissing` counters are incremented **only** inside
`reevaluateDeferredCompletionBarrier()`, against `this.deferredCompletionBarrier`.
They are **never** incremented from `reevaluateDeferredContinuation()`, and they
never read `this.deferredContinuation`.

Two further limits on that counter family, independent of the field mismatch:

* It is **default-OFF**: every `record*()` short-circuits unless the dogfood
  diagnostic profile enabled it (`completion-continuation-upstream-runtime.ts:277-281`),
  so a zero is indistinguishable between "absent" and "not instrumented".
* It counts the **BCB** completion barrier (armed when a completion is
  attempted), not the Q5 obligation.

### 0.2 Consequence: the historical A-versus-B attribution is UNRESOLVED

Because the discriminator does not observe the marker it is claimed to observe,
the inference "no Q5 marker existed ⇒ the commit came from site A" is
**INVALID**. The 1 ms archive ordering between the phase transition
(`08:28:24.602`) and the controller publication (`08:28:24.603`) does **not**
discriminate the committing writer either: both are consequences of the same
commit, and the writer identity of the historical commit was not captured.

**Classification: the historical site A versus site B attribution is
UNRESOLVED.** It is NOT classified as site A. The historical `markerMissing`
fingerprint is **withdrawn** as evidence for either site.

This is a correction of the *historical narrative only*. It does not reopen the
production repair, and it does not weaken the current-source evidence.

### 0.3 What IS preserved (current source, both sites)

The current-source executable result for **both** sites is preserved and
remains the qualification basis:

| Site | Production path | Current-source witness | RED (pre-repair) | GREEN (post-repair) |
|---|---|---|---|---|
| **A** | `done` handler, "no committed terminal response" branch, `outstandingAutonomousWork === false` (`6204-6208`) | `turn-ownership-closure01.red-a.test.ts` → RED-A-01 | FAILS (`awaiting_followup` where `resumable` is required) | PASSES (`resumable` via `session-event-turn-complete-interrupted-resumable`) |
| **B** | `reevaluateDeferredContinuation()` — the Q5 terminal-settlement release (`1830`) | `turn-ownership-closure01.red-a.test.ts` → RED-A-03 | FAILS (the release commits `awaiting_followup`) | PASSES (the release commits `resumable`) |

Both sites were repaired by the **same** bounded change and both are proven
RED→GREEN at the production seam. The correction therefore changes only the
*historical attribution* (A vs B), not the *repair*, its scope, or its
disposition.

### 0.4 What remains open

The abort ORIGIN and the containment authorization are still open (see
`artifact-binding.md` §2.5). No automatic resume is authorized by this
correction.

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
6. The task is structurally stranded in "Your turn". The incident's
   `markerMissing: 130, markerPresent: 0,
   enqueueCompletionContinuationInvoked: 0` (the BCB marker family —
   `completion-continuation-upstream-runtime.ts`; recorded at
   `sdk-session-event-coordinator.ts:2531-2549`) is consistent with no
   completion having been attempted. **It is NOT evidence about the Q5
   marker and is NOT used here to attribute the commit to site A — see
   CORRECTION-01 §0.1/§0.2.**

**The defect is a classification loss at the translator boundary, surfacing
at the straggler writer.** It is NOT a missing re-drive trigger (D3), NOT a
missing marker (D2 shows the marker cannot carry the fact), and NOT a React
or task-header presentation problem (the writer commits the phase; the header
merely projects it).

## 4. The unresolved historical site attribution (honest remainder)

**CORRECTION-01 (§0.1/§0.2): the historical site A versus site B attribution
is UNRESOLVED.** The counter-based discriminator is withdrawn (it observes
`this.deferredCompletionBarrier`, not the Q5 `this.deferredContinuation`), and
the 1 ms archive ordering below does not discriminate the committing writer
either — the phase transition and the controller publication are two
consequences of the SAME commit, and the historical commit's writer identity
was not captured.

The archive shows the transition at `08:28:24.602` and the Vitest terminal
publication at `08:28:24.603`. Both orderings remain possible. For site A to
take the `else` branch, the ownership predicate must have seen no running
owned job at that instant; for site B, a Q5 marker must have existed and the
settlement must have driven its release.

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
