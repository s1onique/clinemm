# CHRP-01 — W1 RED witness (real production seam)

**Item:** `chrp01-w1-reproduce`
**Harness:** `apps/vscode/src/sdk/__tests__/completion-held-result-progress01.chrp01.test.ts`

## Production seam under test

No re-implementation. The harness drives the real classes/tools:

| Layer | Production artifact |
| --- | --- |
| Terminal-result ledger | `BackgroundNotifyCoordinator` (real) |
| Completion authority / C10 barrier / continuation trigger | `SdkSessionEventCoordinator` (real) |
| Job terminal ledger | `CommandJobManager` (real) |
| Launch tool | `createVscodeRunCommandsTool` (real) |
| Canonical observation consumer | `createCommandStatusTool` (real) |
| Consume-terminal policy | `legacyConsumeTerminalPolicy` (the documented TS stand-in for the Elm kernel, as used by every sibling BCB suite) |

Result identity is preserved by carrying the exact `jobId` across the
observation / consumption / acknowledgment / completion boundaries and
asserting on the jobId-keyed ledgers
(`unconsumedOwnedTerminalJobIdsForOwner`), never on counts or timestamps.

## CHRP-01-A — GREEN control (proves the harness is not vacuously RED)

Configuration: one owned, unconsumed, terminal result (notify=false →
non-notify terminal observation); no running owner; no outstanding
autonomous work; `liveTools` contains `command_status` + `submit_and_exit`;
the barrier HOLDS attempt #1 and a continuation is DELIVERED; the model then
performs the required `command_status` observation; attempt #2 commits.

Observed (vitest, 1 passed): continuation delivered (`sendLog.length === 1`,
prompt contains the jobId), `heldAfter` does NOT contain the jobId, attempt
#2 commits (`completionCommitCount() === 1`).

**Conclusion:** the canonical observation DOES drain an owned unconsumed
terminal result when the result sits in the non-notify observation ledger.
The historical failure therefore requires a *different* ledger position.

## CHRP-01-B — RED (the reproduced failure)

Configuration: TWO owned notify=true jobs. J1 reaches terminal while J2's
notify marker is still live, so the consume-terminal policy verdict for J1 is
**HELD** (`Policy.elm` P4: `remainingNotify > 0 -> Held`) and J1's terminal
result is **PARKED** in the held queue (`heldTerminalResults`).

Observed (vitest, 1 failed — RED). Verbatim console output:

```
[CHRP01-B] sibling resolveObligation: {"kind":"resolved","jobId":"cmd_mxaofduurh8cox5h","resolution":"canonical_status_observed"}
[CHRP01-B] held jobIds before attempt #1: ["cmd_mxaofduob4xgah6b"]
[CHRP01-B] count before attempt #1: 1
[CHRP01-B] command_status result: {"ok":true,"jobId":"cmd_mxaofduob4xgah6b","state":"exited",...}
[CHRP01-B] held jobIds after observation: ["cmd_mxaofduob4xgah6b"]
[CHRP01-B] count after observation: 1
AssertionError: expected [ 'cmd_mxaofduob4xgah6b' ] to not include 'cmd_mxaofduob4xgah6b'
```

The harness reproduces the LITERAL W1 shape:

| W1 requirement | Observed |
| --- | --- |
| Terminal ledger | real `CommandJobManager` job J1, state `exited` |
| An owned unconsumed terminal result | `heldBefore === [j1]`, count `=== 1`, owner `(session-chrp01, task-chrp01)` |
| No running owner | `ownedJobs` emptied; J1 and J2 both terminal |
| No outstanding autonomous work | pending prompt count 0, `activeNotifyCount === 0` (sibling marker settled) |
| Available observation tools | `liveTools() === ["command_status","submit_and_exit"]` |
| An eligible and delivered completion continuation | `sendLog.length === 1`, prompt contains `j1` |
| A subsequent completion attempt | attempt #2 asserted to commit — it does NOT |
| Result identity preserved | the SAME `j1` is asserted present-then-absent in the jobId-keyed ledger |

The canonical observation **executed and returned the terminal state**
(`state: "exited"`) for the exact jobId — and the held obligation **survived**
it. The jobId is still in `unconsumedOwnedTerminalJobIdsForOwner` and the
count is unchanged.

### A..E discrimination (result identity preserved, not inferred)

| Class | Verdict | Evidence |
| --- | --- | --- |
| A. original result remains unconsumed | **not it** | the observation executed and the terminal state was returned to the model |
| B. consumed but replaced by another result | **not it** | the held set still contains the SAME jobId (`cmd_mxaofduob4xgah6b`); no replacement jobId appears |
| C. consumed but its held obligation/marker survives | **THIS IS IT** | the jobId remains in the held ledger after a successful terminal observation |
| D. continuation delivered but the required observation never executed | **not it** | `command_status` ran and returned `state: "exited"` |
| E. result cannot be observed despite eligibility | **not it** | the result WAS observed (`ok: true`, terminal state) |

**Discrimination: C — the result is consumed but its held obligation survives.**

## Why this matches the historical witness

The historical capture (`manual-incident-mxah32u1-1-c5625r`) shows exactly
this configuration and exactly this consequence:

- `unconsumedOwnedTerminalResultsForC10: 1` at BOTH completion attempts
  (1796476851596 and 1796476878462) — the count never dropped across the
  delivered continuation, i.e. the obligation survived the observation.
- `heldJobIdsCountLast: 1` and `heldJobIdsNonEmpty: 1` — one held jobId,
  non-empty, on the single enqueue that was permitted.
- `dedupePermitted: 1`, `enqueueCompletionContinuationInvoked: 1`,
  `delivered: 1` — exactly ONE continuation was ever delivered.
- `stalledNoProgress: 4` — the four subsequent enqueue attempts were
  fail-closed by the Elm held-set-progress classifier (same held set ⇒
  `NoProgress`), so no second continuation could ever be delivered even
  though the model was expected to observe.
- Two background wake events (`cmd_mxafm7qp0njzj8ml`, `cmd_mxafqfkg5s68xkd7`)
  in the same session — multiple concurrent notify jobs, the precondition for
  the `remainingNotify > 0 -> Held` verdict.
- `ownerStillRunningForC10: false`, `outstandingAutonomousWork: false`,
  `canObserveHeldResults: true` — no running owner, no outstanding autonomous
  work, observation tools available.

The historical continuation prompt was DELIVERED, the model was told to call
`command_status` for the held jobId, and the held obligation was still
outstanding at the second completion attempt. CHRP-01-B reproduces that
causal chain at the production seam.

## What CHRP-01-B does NOT yet establish

W1 asks for the *first* violated invariant; that is W2's job. CHRP-01-B
localises the failure to the held-queue ledger position and to the fact that
the canonical observation does not release that position. W2 must identify
which specific contract is violated first (the observation drain path vs. the
held-queue eviction contract), before any repair is proposed.
