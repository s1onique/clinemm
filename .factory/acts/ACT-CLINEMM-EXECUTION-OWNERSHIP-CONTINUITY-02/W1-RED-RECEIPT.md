# W1 — Faithful RED Reproduction Receipt

**ACT:** `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02`
**Work item:** W1 — Faithful RED reproduction
**Disposition:** `OWNERSHIP_DISCONTINUITY_RED_REPRODUCED`
**Evidence classification:** `SYNTHETIC_REAL` (real production classes on the
decision path; deterministic supervisor for the process, no stubbed decision logic)

---

## W1.1 Tested source identity

| Property | Value |
|---|---|
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` (branch `main`) |
| Production source under test | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (`done` handler, Site B `:5940–6118`) |
| | `apps/vscode/src/sdk/command-job-manager.ts` (admission `:2527-2582`, stamp `:2566`, guard `:3860-3870`, snapshot `:3979-3993`) |
| | `apps/vscode/src/sdk/turn-state-tracker.ts` (`setWithWriter`) |
| Witness path | `apps/vscode/src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts` |
| Production mutations in this stage | **none** (witness only) |

## W1.2 Invocation

```bash
cd apps/vscode
~/.bun/bin/bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts
```

## W1.3 Actual result — exit status: **1 (FAIL)**

```
❯ src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts (4 tests | 1 failed) 48ms
     × EOC02-RED-OC1: running job with unattributable owner MUST NOT release ownership to awaiting_followup 22ms
     ✓ EOC02-CONSERVATION-C12: job owned by a different KNOWN session does not retain ownership 13ms
     ✓ EOC02-CONSERVATION-C05: no background work still yields a legitimate awaiting_followup 0ms
     ✓ EOC02-CONSERVATION-C01: job owned by this session retains ownership (existing guard preserved) 12ms

FAIL ... > EOC02-RED-OC1
AssertionError: awaiting_followup was committed while a managed background job was still running;
execution ownership was relinquished on an UNKNOWN owner identity (fail-open).
Site A already fails CLOSED on an unknown owner (:1735-1741): expected 'awaiting_followup'
not to be 'awaiting_followup' // Object.is equality
 ❯ ...eoc02-synthetic-real.test.ts:308:9

 Test Files  1 failed (1)
      Tests  1 failed | 3 passed (4)
```

## W1.4 Expected vs actual

| | |
|---|---|
| **Expected (contract)** | phase retained (not `awaiting_followup`); writer commits = 0 |
| **Actual (unmodified source)** | phase = `awaiting_followup`; writer `session-event-turn-complete-resumable-straggler-preserve` committed `streaming → awaiting_followup` |

## W1.5 Real production call chain exercised

```text
CommandJobManager.start({command:"sleep 120", ...}, undefined)
  → CommandJob.state = "running", inserted into `active`        (command-job-manager.ts:2582)
  → CommandJob.ownerSessionId = undefined                       (:2566 `context?.sessionId`)
  → start() returns an asynchronous RUNNING receipt             (the incident's jobId/elapsedMs shape)

SdkSessionEventCoordinator.handleSessionEvent({type:"done", reason:"completed", ...})
  → done handler, activeSession present                         (coordinator :4857)
  → cancel-straggler guard not taken (phase is `streaming`)     (:4942)
  → wasErrorSeen()        === false                             (:4944)
  → wasAttemptCompletionSeen() === false  → Site B              (:5940)
  → ownerStillRunning = hasRunningBackgroundJobForOwner(activeSessionId)
      → CommandJobManager.hasRunningBackgroundJobForOwner      (:3860)
      → job.state==="running" ✓ but ownerSessionId(undefined) !== sessionId ✗ → FALSE
  → outstandingAutonomousWork = false || false || false || false = FALSE   (:6009)
  → setTurnPhase("awaiting_followup", undefined,
        "session-event-turn-complete-resumable-straggler-preserve")        (:6112-6116)
  → TurnStateTracker.setWithWriter → committed phase + writerId
```


## W1.6 Reproduction levels

### R1 — Writer reachability: **ESTABLISHED**
The recorded writer is reached through a normal production event sequence
(`CommandJobManager.start` → running receipt → `done`). No test code calls
`setTurnPhase` with the incident writer directly; the coordinator does.

### R2 — Semantic failure: **ESTABLISHED**
An unjustified ownership release occurs: the coordinator commits
`awaiting_followup` while a managed `CommandJob` is observably in the `active`
map with `state === "running"`. The relinquishment is licensed solely by the
owner identity being *unknown*, not by the absence of running work.

### R3 — Incident-shape reproduction: **ESTABLISHED**
The witness combines exactly the three incident ingredients:
1. an asynchronous terminal operation returning a `running` receipt with a stable
   `jobId` (the incident's `cmd_mx8ri2t992qalugx` / `status:"running"`),
2. provider turn completion with no committed terminal response,
3. unfinished autonomous work (the job still running).

### R4 — Historical incident causality: **NOT ESTABLISHED**
Not claimed. The incident's background-job-liveness source selected 0 of 256
records and model-behavior 0 of 4358, so the historical job's liveness at
`2026-12-04T09:14:06.765Z` is `UNAVAILABLE_FROM_TRACE`. W1 proves a real defect
at the same authoritative boundary; it does not prove the original incident's
complete causal chain. See `W2-CAUSAL-DISCRIMINATION.md`.

## W1.7 Why this is a faithful RED and not a characterization test

The predecessor `BCAFG01` already asserts the **defective** behaviour as expected
(`BCAFG01-IDENTITY-MISMATCH`: "guard returns false → writer commits"). EOC02
asserts the **correct** contract, so it fails on unmodified source. Both cannot be
satisfied simultaneously — that difference *is* the repair.

## W1.8 Discrimination built into the witness

The witness is not a blanket "always defer" assertion. Three sibling witnesses
pass on unmodified source and must keep passing:

| Witness | Pins |
|---|---|
| `EOC02-CONSERVATION-C01` | a job owned by **this** session retains ownership (existing guard preserved) |
| `EOC02-CONSERVATION-C12` | a job owned by a **different known** session does **not** block this session (cross-session isolation preserved) |
| `EOC02-CONSERVATION-C05` | with no background work, a legitimate operator handoff still commits `awaiting_followup` |

So the RED isolates exactly one variable: **unknown** owner identity. It cannot be
satisfied by suppressing `awaiting_followup` generally.

## W1.9 Reachability caveat carried into W2

Production **does** pass `context` to `manager.start()`
(`vscode-run-commands-tool.ts:1265`), so in the ordinary path
`ownerSessionId` is populated from `AgentToolContext.sessionId`. The owner
identity is therefore *unknown* only when `AgentToolContext.sessionId` is absent
(`sdk/packages/shared/src/agent.ts:504` declares it optional; the runtime
derives it from `config.sessionId?.trim() || undefined` at
`sdk/packages/agents/src/agent-runtime.ts:2198`) or when the job was launched
under a different session id. **W2 must discriminate which of OC1 / OC2 / OC3 the
incident actually traversed** before the repair boundary is frozen — the witness
proves the *decision* is unsound for unknown owners; it does not yet prove which
producer defect made the owner unknown in this incident.

## W1 acceptance

| Criterion | Status |
|---|---|
| R1 writer reachability | ✅ |
| R2 semantic failure | ✅ |
| R3 incident-shape reproduction | ✅ |
| Fails on unmodified source | ✅ exit 1 |
| Production call chain recorded | ✅ W1.5 |
| Witness is discriminating (not blanket-defer) | ✅ W1.8 (3 passing controls) |
| No intentional failing test left at ACT closure | ⏳ must become GREEN in W3 (this same file becomes the GREEN witness) |

**Disposition: `OWNERSHIP_DISCONTINUITY_RED_REPRODUCED`.**
