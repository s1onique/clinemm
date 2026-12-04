# W0 — Production Reconnaissance

**ACT:** `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02`
**Work item:** W0 — Production reconnaissance and contract discovery
**Disposition:** `PRODUCTION_SEAM_LOCALIZED`
**Production semantic mutations this stage:** none (read-only discovery)

---

## W0.0 Repository authority

| Property | Value |
|---|---|
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-second` |
| Branch | `main` |
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` |
| Working tree | clean (`git status --short` empty) |
| Worktrees | `main` @ `b0a59c771`; `.worktrees/act-pr-p0-01` @ `3bbe576d2` (branch `act/provider-reasoning-continuity-p0-01`, unrelated, preserved) |
| Stashes | none |
| Canonical ACT dir | `.factory/acts/` (used; no parallel Factory directory created) |

The second worktree is **pre-existing and unrelated**; it is preserved untouched and is
not an entry-state defect. No tracked dirt was present at entry.

---

## W0.1 The recorded writer

The incident's authoritative turn-state record carries
`writerId: "session-event-turn-complete-resumable-straggler-preserve"`.

Every source occurrence of that literal, classified:

| Source | Line | Role |
|---|---:|---|
| `apps/vscode/src/sdk/turn-phase-contract.ts` | 403 | Union member of the closed writer-id set |
| `apps/vscode/src/shared/turn-state-writer-provenance.ts` | 71 | Provenance table entry |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | **1786** | **Commit site A** — `reevaluateDeferredContinuation()` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | **6112–6116** | **Commit site B** — `done` handler, no-committed-terminal-response branch |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | 6033, 6059, 6100 | Diagnostic/BOCOR capture + comment references only (no phase write) |

**The writer's name does not describe its semantics.** Read literally, the name says
"resumable-straggler-preserve" (i.e. *preserve* a phase). The body does the **opposite**:
it *commits* `awaiting_followup`. The name records the branch it was carved out of (the
cancel-straggler guard region), not its behaviour. Per W0.1's instruction ("Do not assume
the writer's name accurately describes all of its semantics") this is a confirmed
naming/semantics mismatch, and it is why the incident's `UNPROVEN` attribution was correct
at entry.

### Commit site A — `reevaluateDeferredContinuation()` (`:1612–1788`)

External entry point invoked by `SdkController` when the active session's
background-command projection flips `running=true → running=false` (the `>0 → 0`
cardinal transition). Conservation rules applied in order:

1. marker absent → no-op
2. marker.sessionId ≠ active sessionId → clear marker, return
3. marker.taskId ≠ current taskId → clear marker, return
4. marker.epoch ≠ minter epoch → clear marker, return
5. **phase ∈ {`resumable`, `error`, `completed`}** → clear marker, return (PHCF01/08 straggler guard)
6. `hasRunningBackgroundJobForOwner(activeSession.sessionId)` → **return, marker PRESERVED**
7. unresolved containment failures for owner → clear marker, publish `resumable`, return
8. all pass → clear marker, **commit `awaiting_followup`** (`:1786`)

### Commit site B — `done` with no committed terminal response (`:5940–6118`)

Reached when a turn ends, no error was seen, and `wasAttemptCompletionSeen()` is either
false or present-but-not-committed. The LHOWA01 boundary computes:

```
ownerStillRunning =
    this.options.hasRunningBackgroundJobForOwner?.(activeSession.sessionId) ?? false

pendingPromptCountRead      = getPendingPromptCount?.(sessionId) ?? { available: false }
pendingPromptAuthorityUnknown = pendingPromptCountRead.available === false
pendingPromptsKnown         = available ? count : 0
activeNotifyCount           = getActiveNotifyCount?.(sessionId, taskId) ?? 0

outstandingAutonomousWork =
       ownerStillRunning
    || pendingPromptAuthorityUnknown
    || pendingPromptsKnown > 0
    || activeNotifyCount > 0
```

- `outstandingAutonomousWork === true` → record `deferredContinuation {sessionId, taskId, epoch, deferredAt}`; **no phase write** (turn stays `streaming`).
- `outstandingAutonomousWork === false` → **commit `awaiting_followup`** (`:6112`, writer id at `:6115`).

### Precedence at Site B

| Order | Condition | Outcome |
|---:|---|---|
| 1 | `!isRunning && phase==="resumable" && !committedPhaseIsBcbHold` | preserve `resumable` (cancel straggler guard) |
| 2 | `wasErrorSeen()` | `error` (`session-event-turn-complete-error`) |
| 3 | `wasAttemptCompletionSeen()` and terminal response committed | completion-barrier / C10 path (different writer) |
| 4 | otherwise | **LHOWA01 boundary → Site B commit or defer** |

Note the *asymmetry that matters*: rule 1 is a **fail-closed** guard keyed on the
authoritative committed phase and writer identity (`getTurnPhaseWriterId`,
`SdkController` cancel path). Rule 4's `ownerStillRunning` is a **fail-open** read
(`?? false`). Same file, same decision boundary, opposite postures.


---

## W0.2 Terminal lifecycle / background job ownership

### Ownership chain (exact, source-verified)

```
SdkSessionEventCoordinator.options.hasRunningBackgroundJobForOwner   (:310, :5959)
        │   declared optional; `?? false` at every call site
        ▼
SdkController wiring adapter                                        (SdkController.ts:3174-3186)
        │   returns false if no active session
        │   returns false if host lacks the method  (Hub/Remote omit by design)
        ▼
VscodeSessionHost.hasRunningBackgroundJobForOwner(sessionId)        (vscode-session-host.ts:907-910)
        │   returns false when sessionId falsy
        ▼
CommandJobManager.hasRunningBackgroundJobForOwner(ownerSessionId)   (command-job-manager.ts:3860-3870)
            false unless ∃ job ∈ this.active with
                  job.state === "running" AND job.ownerSessionId === ownerSessionId
```

### Where the owner identity is stamped

```
command-job-manager.ts:2566
    ownerSessionId: context?.sessionId
```

`context` is the SDK `AgentToolContext`; `sessionId` is declared **optional**:

```
sdk/packages/shared/src/agent.ts:504
    sessionId?: string;
```

`CommandJob.ownerSessionId` is therefore `string | undefined`
(`command-job-manager.ts:81`). The manager's own comment at `:2558–2565` documents the
consequence explicitly:

> "When `context` is undefined or sessionId is not present, this is `undefined` —
> `hasRunningBackgroundJobForOwner` then returns false for any owner (the graceful
> **"ProducerHasNoOwnerIdentity"** control; the manager never fabricates an owner)."

### Boundary ownership verdicts

| Question | Answer | Evidence |
|---|---|---|
| Who owns a running job after the initial tool receipt returns? | `CommandJobManager.active` map (`:2582 this.active.set(id, job)`), keyed by `jobId`, with a `CommandJob.ownerSessionId` slot | `command-job-manager.ts:2527-2582` |
| Who owns delivering a later terminal observation? | `SdkController`'s `>0→0` projection flip → `reevaluateDeferredContinuation()` (Site A) | `sdk-session-event-coordinator.ts:1612` |
| Are tool-result delivery and terminal-result consumption separately acknowledged? | **Yes — separate authorities.** The tool call returns a *running receipt* and the turn continues; the *terminal* result is a distinct later event consumed at Site A. This is exactly the "completed tool invocation ≠ completed background process" distinction the ACT forbids conflating. | `reevaluateDeferredContinuation` docblock `:1574-1611` |

### The load-bearing asymmetry (primary W1/W2 candidate)

`reevaluateDeferredContinuation` (Site A) treats an *unknown* owner **fail-closed** for
containment failures — `unresolvedContainmentFailuresForOwner` retains entries whose owner
is unknown, with the comment "OWNER-SCOPE FAIL-CLOSED: … cannot be proven to belong to
another session, so it is RETAINED (fail closed)" (`:1735-1741`).

The **same decision family** at Site B reads `ownerStillRunning` with `?? false`
(`:5959`) — an *unknown or unavailable* owner is treated as **"no running job"**, i.e.
fail-**open**, and immediately licenses `awaiting_followup`.

`CommandJobManager` independently documents the same fail-open posture at `:2558-2565`.

So the ownership invariant the ACT asks us to conserve —

> authorized autonomous work must have an active owner **or** a deferred owner **or** an
> admitted continuation **or** an explicit justified disposition

— is not enforced when the owner identity is **unknown**. Unknown collapses to "absent",
and absent licenses relinquishment.

---

## W0.3 Continuation ownership

| Concern | Authority | Location |
|---|---|---|
| Provider turn-complete processing | `SdkSessionEventCoordinator` `done` handler | `:4857-6123` |
| Runtime termination classification | `wasErrorSeen()` / `wasAttemptCompletionSeen()` / `wasTerminalResponseCommittedThisTurn()` | `messageTranslatorState` |
| Completion-marker evaluation | `wasTerminalResponseCommittedThisTurn()` gate | `:4958` |
| Completion barrier authority | `DeferredCompletionBarrier` + `reevaluateDeferredCompletionBarrier()` | `:1816+` |
| Continuation eligibility | `outstandingAutonomousWork` (LHOWA01) | `:6009-6013` |
| Continuation deferral | `this.deferredContinuation {sessionId, taskId, epoch, deferredAt}` | `:6102-6107` |
| Re-drive boundary | `reevaluateDeferredContinuation()` on `>0→0` | `:1612` |

---

## W0.4 Predecessor authorities (preserved, not re-litigated)

| Predecessor | Preserved contract |
|---|---|
| `ACT-CLINEMM-BACKGROUND-JOB-OWNER-IDENTITY-CONTRACT01` | `CommandJob.ownerSessionId` stamped from `AgentToolContext.sessionId`; `hasRunningBackgroundJobForOwner` boolean authority (truth table frozen in `command-job-manager.owner-session-id.test.ts`) |
| `ACT-CLINEMM-LONG-HORIZON-OUTSTANDING-WORK-AUTHORITY01` (+CORRECTION01) | LHOWA01 `outstandingAutonomousWork`; PPAT01 pending-prompt authority-unavailable ⇒ defer |
| `ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01` | `deferredContinuation` marker; BTCONT-CTL-02/03/04/05/06 |
| `ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01` | containment-failure hold; owner-scope **fail-closed**; `resumable` recovery publication |
| `ACT-CLINEMM-BACKGROUND-COMMAND-AWAITING-FOLLOWUP-GUARD01` | the `ownerStillRunning` guard at Site B (`bcafg01`) |
| `ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01` | notify=false jobs never block completion (P1 correction) |
| `ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01` | BOCOR decision-boundary record (OC1/OC2/OC3 classification) |
| `ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01` | BJLA manager/host instance correlation |
| Cancel-fence family (B2PO01 / PTWCR01C01) | `bcbHoldResumablePublished` + `getTurnPhaseWriterId` authority |

No predecessor behaviour is contradicted by this recon. The gap identified is a
**posture** gap inside LHOWA01/BCAFG01, not a reversal of either.

---

## W0.5 Ownership map (source-grounded)

| Boundary | Authoritative owner | Inputs | Outputs | Identity | Existing tests |
|---|---|---|---|---|---|
| Command admission | `CommandJobManager.start()` | command, cwd, `AgentToolContext` | `CommandJob` in `active` | `jobId` (`cmd_*`), `ownerSessionId` | `command-job-manager.test.ts`, `command-job-manager.owner-session-id.test.ts` |
| Initial async receipt | `CommandJobManager` | live process | `{status:"running", jobId, elapsedMs, deadlineRemainingMs, stdout}` | `jobId` | `background-command-terminal-card-projection01.*` |
| Job liveness query | `CommandJobManager.hasRunningBackgroundJobForOwner` | `ownerSessionId` | boolean | `ownerSessionId` | `command-job-manager.owner-session-id.test.ts` |
| Process termination | `CommandJobManager.finalize()` | process exit / timeout / cancel | removal from `active`, terminal state | `jobId` | `background-cancellation-provenance01.bcp` |
| Terminal-result registration | `CommandJobManager` → `SdkController` projection | terminal transition | `backgroundCommandJobStates[jobId]` | `jobId` | `background-command-completion-ownership-correlation01.bccoc01` |
| Terminal-idle re-drive | `reevaluateDeferredContinuation()` | `>0→0` flip | phase commit **or** hold | `{sessionId,taskId,epoch}` | `background-command-terminal-continuation01.btcont01` |
| Completion barrier | `DeferredCompletionBarrier` / `reevaluateDeferredCompletionBarrier()` | notify-owned obligations | held `completed` **or** commit | `{sessionId,taskId,epoch}` | `background-completion-barrier01*` |
| Turn-complete classification | `done` handler | `messageTranslatorState` | outcome class | session + epoch | `turn-phase-contract01.tpc01` |
| **Relinquishment decision** | **`done` handler LHOWA01 boundary (`:6009`)** | `ownerStillRunning`, `pendingPromptCountRead`, `activeNotifyCount` | `deferredContinuation` **or** `awaiting_followup` | `{sessionId,taskId,epoch}` | `background-command-awaiting-followup-guard01.bcafg01`, `runtime-task-progression-post-terminal-authority-discriminator.acas01` |
| Host phase commit | `TurnStateTracker.setWithWriter` | phase + writerId | committed phase + seq | `{taskId,epoch,seq}` | `turn-phase-contract01.tpc01` |
| Webview projection | header selector | committed phase | rendered phase | `stateVersion` | `c9-c10-commit-driven-authority-publication01` |

### Actual production relationship (replaces the ACT's initial conceptual model)

```text
provider turn ends  (runtime `done`)
        │
        ▼
messageTranslatorState classifies:  error? | attempt_completion? | terminalResponseCommitted?
        │
        ▼
straggler guard: !isRunning && phase==="resumable" && !committedPhaseIsBcbHold
        │            └── TRUE → preserve `resumable` (fail-CLOSED, authoritative writer id)
        ▼
LHOWA01 boundary : ownerStillRunning || pendingPromptAuthorityUnknown
                   || pendingPromptsKnown>0 || activeNotifyCount>0
        │
        ├── TRUE  → deferredContinuation{ sessionId, taskId, epoch }  [owner retained: deferred]
        │              └──────────────────────────────────────────────┐
        │                                                             │
        └── FALSE → setTurnPhase("awaiting_followup",                 │  `>0→0` background idle
                      "session-event-turn-complete-resumable-…")      │        │
                      [OWNERSHIP RELINQUISHED]                        ▼        ▼
                                                          reevaluateDeferredContinuation()
                                                              rules 1..7 → commit or hold
        ▼
TurnStateTracker.setWithWriter → committedPhase + seq
        ▼
header selector → webview projection
```

The single arrow that can produce the incident is the `FALSE → relinquish` edge, and the
only fail-open term on it is `ownerStillRunning ?? false`.

| Deduplication | at most ONE `deferredContinuation` per coordinator instance (overwritten) | `:6097-6101` |
| Epoch invalidation | marker.epoch vs minter epoch | `:1639-1644` |
| Host phase publication | `options.setTurnPhase(phase, undefined, writerId)` → `TurnStateTracker` | coordinator option |

**A turn may legitimately complete while its task remains active.** Yes — that is the
entire design of `deferredContinuation`: the turn ends, phase stays `streaming`, and the
background terminal event re-drives the decision. Site A exists *because* Site B may
legitimately defer.

**What admits the next autonomous turn?** The background-notify wake path
(`BackgroundNotifyCoordinator`) and the deferred-continuation re-evaluation. Neither
manufactures a provider request; the phase writer only publishes a truthful projection.

**How is actionable work distinguished from work needing the user?** Solely by
`outstandingAutonomousWork`. There is no separate "actionable vs blocked" predicate at

---

## W0.6 Bounded contract (frozen for W1)

| Question | Determination |
|---|---|
| Authoritative observation for "a job is running for this task" | `CommandJobManager.hasRunningBackgroundJobForOwner` — but only when the owner identity is **known** |
| Atomic decisions | `deferredContinuation` write (`:6102`) and phase commit (`:6112`) — both synchronous, no `await` between them |
| Decisions crossing async boundaries | tool receipt → process exit (process-lifetime gap); `>0→0` flip → Site A re-drive |
| Identities that survive those boundaries | `jobId`, `ownerSessionId`, `sessionId`, `taskId`, `epoch` |
| Ownership transitions safely observable | phase commit (writerId + seq), BOCOR decision record, BJLA liveness records; `deferredContinuation` marker is in-process only |
| Intermediates **not** observable | whether `AgentToolContext.sessionId` was populated at `start()`; whether the guard was invoked with a populated owner; `active`-map contents at the exact `done` instant (unless BOCOR/JBLA enabled) |
| Existing harness reproducing the production path | `apps/vscode/src/sdk/__tests__/background-command-awaiting-followup-guard01.bcafg01-synthetic-real.test.ts` (real `SdkSessionEventCoordinator`), plus `.../background-command-terminal-continuation01.btcont01.test.ts` and `.../runtime-task-progression-post-terminal-authority-discriminator.acas01-synthetic-real.test.ts` |

**Chosen reproduction seam:** the real `SdkSessionEventCoordinator` driven through its
`done` event with the *same* option wiring `SdkController` installs, plus the real
`CommandJobManager` (not a stub) so `ownerSessionId` is stamped by production code.

---

## W0.7 Why the original incident's writer attribution was `UNPROVEN`

At entry the incident had two candidate commit sites carrying the **same** `writerId`, and
the turn-state record alone cannot distinguish them:

- Site A always runs *after* a `>0→0` background idle, and its rules 5–7 normally hold
  while a job runs — so Site A fires only when the job is already settled.
- Site B fires with `previousPhase: "streaming"`, which matches the incident record
  (`previousPhase: "streaming"` → `requestedPhase: "awaiting_followup"`).

`previousPhase: "streaming"` is consistent with **both** sites, but Site B requires no
prior background settlement and is the only site that can fire *while* a job is running.
**Site B is therefore the incident-relevant candidate**, and `ownerStillRunning` is its
only liveness term.

R4 (historical causality) remains **not established** and is not claimed: the incident's
`background job liveness` source selected 0 of 256 records and `model behavior` 0 of 4358,
so the historical job's liveness at the transition instant is `UNAVAILABLE_FROM_TRACE`.
W1/W2 can establish a real, reproducible production defect at the same boundary; that is
sufficient for repair and insufficient for claiming the original root cause.

---

## W0 acceptance

| Criterion | Status |
|---|---|
| Exact production writer located | ✅ two commit sites, `:1786` and `:6112` |
| Actual callers identified | ✅ `reevaluateDeferredContinuation` (`SdkController` `>0→0`) and `done` handler |
| Current ownership authority mapped | ✅ W0.2 chain + W0.5 table |
| Existing test seam identified | ✅ `bcafg01` / `btcont01` / `acas01` over the real coordinator + real `CommandJobManager` |
| Predecessor contracts preserved | ✅ W0.4, no reversal proposed |
| No speculative production mutation | ✅ read-only |

**Disposition: `PRODUCTION_SEAM_LOCALIZED`.** Proceed to W1.

### Carry-forward to W1 (must be *executed*, not asserted)

1. Does the production SDK actually populate `AgentToolContext.sessionId` on the
   `run_commands` path? If it does, the fail-open is reachable only via the
   missing-session / identity-drift controls (OC1/OC2) or an unwired host (OC3).
2. Does Site B commit `awaiting_followup` when a real `CommandJobManager` holds a
   `running` job whose `ownerSessionId` is `undefined`?
3. Does Site B commit `awaiting_followup` when the job's `ownerSessionId` differs from
   `activeSession.sessionId`?

Answering (2) and (3) with a failing assertion on unmodified source is the W1 RED.

this boundary — an important W4 (C17) consideration.
