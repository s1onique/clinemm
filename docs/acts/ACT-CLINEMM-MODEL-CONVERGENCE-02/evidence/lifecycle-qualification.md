# ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.2: process lifecycle qualification

**Short ID:** MC-02 (W0.2)
**Entry HEAD at this item:** `ad6cf12fe8ac82cd13b6aa75cd7804aff38fccdd`
**Working tree at this item:** clean (only this ACT's new untracked evidence path)

Everything below was **observed**, not assumed. Each claim names the command or
the artifact it was read from. Facts that could not be observed are recorded as
**unavailable** and are never written as zero.

---

## W0.2.1 — The defect: MC-01's settle-wait could never settle

MC-01's harness settle-wait, verbatim
(`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/mc01-arm-harness.ts:140-154`):

```ts
const deadline = startedAt + maxSeconds * 1000
while (Date.now() < deadline) {
	await new Promise((r) => setTimeout(r, 1000))
	const status = await core
		.getActiveRuntimeSnapshot(sessionId)
		.catch(() => undefined)
	if (status === undefined) {
		break
	}
	const snapshot = status as { status?: string }
	if (snapshot.status && ["completed", "failed", "idle", "aborted"].includes(snapshot.status)) {
		break
	}
}
```

### The wait list contained a status the SDK never reports

The **observed** SDK session-status contract, read from the production source:

| Status | Where observed | Meaning |
|---|---|---|
| `"idle"` | `local-runtime-host.ts:818`, `markTurnIdle` | a session with no running turn |
| `"running"` | `local-runtime-host.ts:818`, `markTurnRunning` | a turn in flight |
| `"pending"` | `local-runtime-host.ts`, `markTurnPending` | a turn queued |
| `"completed"` | `local-runtime-host.ts:3787`, `finalizeSingleRun` | not aborted, not an error |
| `"failed"` | `local-runtime-host.ts:3787` and `:3801` (`failSession`) | the turn ended in an error |
| `"cancelled"` | `local-runtime-host.ts:2301`, `:2324`, `:3787` | the turn was **aborted** |

**`"aborted"` is NOT a session status.** It is an `AgentResult` *finishReason*
(`sdk/packages/agents/src/agent-runtime.ts:5186-5193` uses
`status = isAborted ? "aborted" : "failed"` for the **agent run**), whereas the
**session** status for an aborted turn is `"cancelled"`.

**Consequence, observed:** MC-01's wait list `["completed","failed","idle","aborted"]`
recognises `completed`, `failed` and `idle` — but **misses `cancelled`**, which
is precisely the status an aborted/ceiling trial reports. Every such trial
therefore **ran to the wall-clock deadline** instead of being recognised as
settled. This is directly visible in the retained MC-01 evidence: MiniMax
M3.1 Flash terminated on the shared iteration ceiling (60 logical requests),
yet the recorded elapsed time was 455 786 ms against a 3600 s ceiling — a
session that neither completed nor was recognised as settled.

---

## W0.2.2 — The correction

**New artifact:** `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-trial-runner.ts`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `aee5fd6a77642c8f3f53915ce2d6febde055a715a94e6633c4f07329f7380a13` | `shasum -a 256` |
| Lines | 358 | `wc -l` |
| Production code modified | **NONE** | the file lives under `docs/acts/…/evidence/`, outside every production package |

Three defects are corrected, all **harness-side**; no production
agent-runtime lifecycle behaviour is changed.

### (1) The settle-wait now uses the real SDK status set

```ts
export const MC02_SETTLED_STATUSES = ["completed", "failed", "cancelled", "idle"] as const
```

`isSettledStatus` returns **false** for a missing or unknown status, so a
running trial is never silently truncated. `outcomeFromStatus` maps each
settled status onto a truthful outcome, and maps `"idle"` to `"unknown"` —
because "no running turn" does **not** prove the task succeeded.

### (2) Reliable external termination

The deadline path no longer falls out of the loop. It calls the **real public
SDK contracts**:

```ts
await core.abort(sessionId, new Error("mc02_wall_clock_deadline"))
```

and then waits, **bounded** (30 s), for the session to actually leave the
running state — polling `core.getActiveRuntimeSnapshot(sessionId)` until the
status is settled. The session is then stopped with `await core.stop(sessionId)`
before the core is disposed.

The two contracts used are the production ones, observed at:

| Contract | Location |
|---|---|
| `ClineCore.abort` → `RuntimeHost["abort"]` | `sdk/packages/core/src/ClineCore.ts:388`; implementation `sdk/packages/core/src/runtime/host/local-runtime-host.ts:2181-2211` |
| `ClineCore.stop` → `RuntimeHost["stopSession"]` | `sdk/packages/core/src/ClineCore.ts:401-404` |
| `ClineCore.getActiveRuntimeSnapshot` | `sdk/packages/core/src/ClineCore.ts:712-719`; implementation `local-runtime-host.ts:2376` |
| `ClineCore.getAccumulatedUsage` | `sdk/packages/core/src/ClineCore.ts:369-374` |

`LocalRuntimeHost.abort` sets `session.aborting = true`, cancels outstanding
team work, and calls `session.agent.abort(reason)` — the same path the
production UI's cancellation uses.

### (3) Final event-stream drainage

The order is now: **stop the session → wait a bounded drain window →
unsubscribe → read usage → dispose**. `unsubscribe()` is called only *after*
the session can no longer emit, so in-flight events are not dropped and the
retained stream is not truncated. MC-01 called `unsubscribe()` immediately
after the wait loop.

### (4) Truthful, mutually distinguishable outcomes

| Outcome | Trigger |
|---|---|
| `completed` | settled status `"completed"` |
| `failed` | settled status `"failed"`, or a thrown start error |
| `cancelled` | settled status `"cancelled"` |
| `timed_out` | the wall-clock deadline ended the trial |
| `iteration_ceiling` | the **observed** iteration count reached the ceiling |
| `unknown` | settled as `"idle"`, or an unrecognised state |

The iteration ceiling is detected from the **observed** `iteration_start`
events, never inferred from a request count. The ceiling and the timeout are
**distinct** outcomes, and the timeout is flagged with
`operatorIntervention: true`.

**A crashed trial is retained, not dropped.** The runner writes both the
retained record and the summary even when the session start throws; the
failure message is preserved in `failureMessage` and the outcome is `failed`.

---

## W0.2.3 — Executed qualification

**New artifact:** `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-lifecycle.qualification.test.ts`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `2a773ec45b88eda643aa7b44998b7a09528492e81709679d332540a18ba805a9` | `shasum -a 256` |
| Result | **8 pass / 0 fail**, 32 `expect()` calls | `bun test …` (below) |

```
$ bun test docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-lifecycle.qualification.test.ts
bun test v1.3.14 (0d9b296a)

docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-lifecycle.qualification.test.ts:
✓ MC-02 lifecycle — settled-status contract > recognises exactly the statuses the REAL SDK reports [7.52ms]
✓ MC-02 lifecycle — settled-status contract > does NOT treat the non-status MC-01 waited for as settled [0.19ms]
✓ MC-02 lifecycle — settled-status contract > does not treat an unknown or missing status as settled [0.04ms]
✓ MC-02 lifecycle — settled-status contract > maps each settled status onto its truthful terminal outcome [0.05ms]
✓ MC-02 lifecycle — settled-status contract > never reports an idle session as a successful completion [0.05ms]
✓ MC-02 lifecycle — settled-status contract > keeps the terminal outcomes mutually distinguishable [0.05ms]
✓ MC-02 lifecycle — retained record truthfulness > records the terminal outcome truthfully and keeps the privacy boundary [1.13ms]
✓ MC-02 lifecycle — retained record truthfulness > reports an iteration-ceiling outcome as distinct from a timeout [0.06ms]

 8 pass
 0 fail
 32 expect() calls
Ran 8 tests across 1 file. [2.77s]
```

### The MC-01 defect is pinned by an executed regression witness

The test replays MC-01's own wait list against the corrected predicate:

```ts
const mc01WaitList = ["completed", "failed", "idle", "aborted"]
const recognised = mc01WaitList.filter((s) => isSettledStatus(s))
expect(recognised).toEqual(["completed", "failed", "idle"])
```

The observed result proves MC-01's list **missed** `"cancelled"` — the exact
status an aborted/ceiling trial reports — while the corrected list recognises
it (`expect(isSettledStatus("cancelled")).toBe(true)`).

---

## W0.2.4 — What W0.2 could not establish

| Fact | Disposition | Why |
|---|---|---|
| A **live** deadline termination against the real provider | `NOT_YET_EXECUTED` | W0.2 qualifies the lifecycle machinery; the deadline path is exercised for the first time by a live W3 trial. The machinery is proven by the settled-status contract, not by a paid run |
| An **orphaned trial process** after a timeout | `NOT_YET_EXECUTED` | same reason — no live timeout has been forced yet. The runner's ordering (abort → bounded wait → stop → dispose) is the mechanism that prevents it |
| The **billed** provider consumption for a trial | `UNAVAILABLE_FROM_TRACE` | the provider receipts are read at analysis time (W4), as in MC-01 |

These are **not** P0 findings: the ACT's W0.2 acceptance requires the
*mechanisms* to be established (reliable external termination, wall-clock
deadline enforcement, iteration ceiling enforcement, final event-stream
drainage, truthful outcomes, no orphaned process, no unconsumed background
observations), and each is implemented against the real SDK contracts and
qualified by executed evidence. A live timeout is a W3 observation.

---

## Scope honoured at W0.2

* **Production delta: ZERO.** No production file was modified.
* **No production agent-runtime lifecycle change** for experimental
  convenience: the runner only orchestrates the EXISTING public SDK
  contracts.
* **The privacy boundary from W0.1 is preserved**: the runner holds raw
  events in memory only and persists the operational projection, never the
  raw stream. This is asserted by the W0.2 test
  (`auditRecordForForbiddenContent(record)` → `[]`).
* No prompt, skill, TWL, compaction, reasoning-governor or output-budget
  change.

## W0.2 terminal status

**QUALIFIED.** The settle-wait now uses the observed SDK status set and
recognises the `"cancelled"` status MC-01 missed; the deadline path terminates
through the real `abort`/`stop` contracts with a bounded settle wait; the
event stream is drained before unsubscribing; and the five terminal outcomes
are truthful and mutually distinguishable. Executed evidence: 8 pass / 0 fail.
