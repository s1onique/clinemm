# ACT-CLINEMM-COMPLETION-HOLD-RECLAIMED-JOB-RECONCILIATION-01 (CHRJ-01)

Command-job settlement conservation across output reclamation, observation
loss and completion.

## W0 — Custody

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `3290aeabb971e0eda5d93641854a910f0cddabd8` |
| ENTRY_TREE | `f491de07a6ca7ad613bd3447a4d8fa466235940f` |
| Branch | `main` → `origin/main` (0 ahead / 0 behind) |
| Worktree | clean (`git status --porcelain=v1` → 0 lines) |
| Protected stashes | `stash@{0}` `daf01-wip`, `stash@{1}` durable-job WIP — unchanged |

Predecessor ancestry:

- `DECA01_C2_SUBJECT=b1597b3d7cc1097630970bfca4cf408f7856858b` — ancestor of HEAD.
- `RID01_C2_SUBJECT=552cbe4a26a10e14857715d06c36d728bc5ae1f5` — NOT in this object
  database; the equivalent RID-01-C2 change is HEAD itself
  (`3290aeabb fix(recovery): conserve pending-opportunity identity (RID-01-C2)`).
- Incident subject `ea75cfe5a0642ef8f7ddf9f6c14b06c315fd2818` — exists as a commit
  object but is NOT an ancestor of HEAD and no branch contains it.

`INTEGRATION_STATUS`: both predecessor workstreams are on `main`'s linear history
(under different SHAs than the reported subjects), so CHRJ-01 develops from HEAD
with no cross-copy merge/cherry-pick.

## W1 — Source-boundary map

### Command admission / execution / terminal publication

| Field | Value |
| --- | --- |
| FILE_AND_SYMBOL | `apps/vscode/src/sdk/command-job-manager.ts` — `CommandJobManager.start()`, `finalize()`, `status()`, `cancel()` |
| STATE_OWNER | `CommandJobManager` (`active`, `terminal`, `terminalOrder`, `exitTransitions`) |
| EVIDENCE_SOURCE | in-memory job object (`snapshot(job)`), lifecycle callback `onCommandJobLifecycle` |
| IDENTITY_SCOPE | `jobId` + `ownerSessionId`/`ownerTaskId`; `maxTerminalJobs` (`MAX_TERMINAL_JOBS = 128`) |
| RETENTION_POLICY | terminal jobs retained in bounded FIFO; `finalize()` (`command-job-manager.ts:3537-3549`) pushes to `terminalOrder` and deletes from `terminal`/`exitTransitions`/`terminalTransitions` past the cap |
| SETTLEMENT_TRANSITION | none — the manager is not a completion authority |
| EXISTING_TESTS | `command-job-manager.test.ts` (incl. eviction → `unknown_job`) |

Load-bearing facts established by reading:

- Terminal publication of `command_job_terminal_committed` (the ONLY producer of
  the BCB compact receipt) is gated on the terminal postcondition probe returning
  `gone` (the `invariantProven` gate in `finalize()`). A `containment_failed`
  terminalization (`alive` / `eperm` / `unknown` / `pgid_unset`) never emits it.
- Heavy **output and terminal metadata are NOT independently reclaimable in the
  manager**: the FIFO eviction deletes the whole job object, so one deletion
  removes output, exit code, elapsed and state together.
- The manager's FIFO **does not consult** the BCB's outstanding observation
  obligations. Reclamation eligibility and settlement obligation are separate
  authorities (candidate seam for H2).

Load-bearing semantics of the unavailable results:

- `unknown_job` — produced by `CommandJobManager.status()` when the job is in
  neither `active` nor `terminal`; produced by the tool when the BCB answers
  `owner_mismatch` or `not_present`. Terminal outcome UNKNOWN; it is not proof of
  termination, of eviction, or of success.
- `outputRetained:false` — produced by the receipt/capacity-drop branches; the
  terminal classification IS known, heavy output is not. No stdout/stderr is
  fabricated.
- `observation_unavailable` — produced by `orphanedObligationDisposition()`
  (`background-notify-coordinator.ts:4874-5022`) only when the BCB still OWNS the
  obligation, has no receipt and no capacity-drop disposition, and a
  job-specific `containment_failed` disposition exists. Owner and job are known;
  containment is UNPROVEN.
- Terminal observation and acknowledgement are **separate authorities**: returning
  the payload does not settle; the marker drain does. The `observation_unavailable`
  branch deliberately does NOT settle (OOA-01 CORRECTION-01).

### Reclamation

| Field | Value |
| --- | --- |
| FILE_AND_SYMBOL | `command-job-manager.ts:3539-3549` (heavy FIFO); `background-notify-coordinator.ts:5141-5159` `evictReclaimableTerminalDispositions()` |
| STATE_OWNER | manager for heavy backing; BCB for receipt/disposition backing |
| RETENTION_POLICY | all three stores bounded (128); disposition eviction **skips** entries backing outstanding obligations |
| SETTLEMENT_TRANSITION | n/a |

Answering ACT §4.3 directly: output and metadata reclamation are coupled in the
manager and independent in the BCB. A terminal receipt is retained after output
eviction only when the job published `command_job_terminal_committed`. An
outstanding observation participates in BCB disposition retention but **not** in
manager FIFO eligibility. A completion reference can outlive the job record
(proven by OOA-01). Production leaves the durable job lifecycle store UNBOUND
(`SdkController.ts:2104-2126`), so manager replacement has no durable recovery.

### Completion authority

| Field | Value |
| --- | --- |
| FILE_AND_SYMBOL | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — deferred completion barrier + C10 commit barrier; `SdkController.ts:3658-3773` wiring |
| STATE_OWNER | the session event coordinator (barrier), fed by BCB counters |
| EVIDENCE_SOURCE | `getUnconsumedOwnedTerminalResultCount`, `getUnconsumedOwnedTerminalJobIds`, `getIrrecoverableOwnedTerminalJobIds`, `getUnrecoverableSettledOwnedTerminalJobIds`, `settleOwnedTerminalObservations` |
| SETTLEMENT_TRANSITION | blocked quiescence published when `canObserveHeldResults === false \|\| hasIrrecoverableOwnedObservation` (`sdk-session-event-coordinator.ts:6180`) |
| EXISTING_TESTS | `background-completion-barrier01.*`, `background-notify-completion-authority-*`, `post-turn-blocked-presentation-convergence01.ptbpc01` |

The completion authority is **derived** from the BCB, which is a different
registry from the manager the observation tools consult. No shadow registry was
found; the asymmetry is manager-vs-BCB, not a duplicate held set.

### Work-plane allocation

`apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts:691-698` denies
admission with `... no allocation can be established`; the exact incident text is
produced by `task-work-ledger/ledger-tool.ts:1320` ("Every recorded obligation is
settled: … Conclude the run through the existing completion authority
(submit_and_exit)"). So a fully settled ledger instructs the model to conclude
while the command-obligation barrier independently holds the commit.

## W2 — Causal result

**Witness file:** `apps/vscode/src/sdk/__tests__/completion-hold-reclaimed-job-reconciliation01.chrj01.test.ts`
**Command:** `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts src/sdk/__tests__/completion-hold-reclaimed-job-reconciliation01.chrj01.test.ts`
**Result:** `6 passed (6)` — every witness green, biome clean.

The harness exercises the REAL composition only: the real `CommandJobManager`
(with its real bounded-FIFO eviction and real terminal postcondition probe), the
real `BackgroundNotifyCoordinator`, the real `createCommandStatusTool` /
`createCancelCommandTool`, the real production lifecycle recorder
`recordTerminalReceiptFromLifecycle`, and the REAL completion authority
`SdkSessionEventCoordinator` driven through the incumbent
`buildCompletionHostHarness` / `emitCompletionTurn`. Only the process supervisor
and the containment probe are injected (`SYNTHETIC_REAL`).

| Witness | Shape | Observed outcome |
| --- | --- | --- |
| CP-01 | clean terminal | obligation settles (count 1 → 0) |
| RJ-01 | `containment_failed` + real FIFO reclaim + `unknown_job` status + `cancel_command` → `unknown_job` | obligation held **and** `irrecoverableObservationJobIdsForOwner` reports the jobId → reachability = `explicit_disposition`, never `UNREACHABLE` |
| RJ-02 | launch refusal | production refuses **fail-closed before job admission** (asserted discriminator: `start()` throws, no `jobId`, obligation set empty) → no orphaned obligation can exist |
| RJ-03 | `allOutstanding` drain | batch truthfully does not settle it (count unchanged), disposition still reachable |
| RJ-04 | incident shape through the completion authority | barrier `reason === "observation_unavailable"`, held count > 0, `sendLog` empty → completion NOT authorized and NO continuation prompt asks for an impossible observation |
| RJ-05 | known terminal outcome + real output reclamation (§8.2) | `ok:true`, `state=cancelled`, `outputRetained=false`, `observation=evicted_receipt`, empty stdout/stderr (no fabrication); victim identity leaves the held set; with the held set clear the completion authority neither holds nor enqueues |

Hypothesis discrimination:

| ID | Hypothesis | Verdict |
| --- | --- | --- |
| H1 | output reclamation removes authoritative terminal metadata | **FALSIFIED** — RJ-05: the retained receipt keeps the terminal classification authoritative and reconcilable after the heavy snapshot is evicted |
| H2 | a job is reclaimed while an outstanding obligation references it | **CONFIRMED as a state, FALSIFIED as a defect** — RJ-01 reproduces exactly that state, and the incumbent OOA disposition makes settlement reachable |
| H3 | terminal evidence survives but observation cannot retrieve it | **FALSIFIED** — the receipt path is consulted on `unknown_job` and returns `evicted_receipt` |
| H4 | evidence observed but acknowledgement never reaches completion authority | **FALSIFIED** — RJ-05/RJ-04: acknowledgement drains the held set; the barrier then releases |
| H5 | identity belongs to a previous session/run/manager generation | **UNPROVEN** — no evidence available; a mismatch would in any case be required to *refuse* cross-owner settlement |
| H6 | pre-registration launch failure creates an obligation to a nonexistent job | **FALSIFIED** — RJ-02: refusal is fail-closed before admission (LQS contract holds) |
| H7 | reclamation races observation/acknowledgement | **NOT_APPLICABLE at source level** — deterministic bounded FIFO; no racy path observed |
| H8 | completion and observation consult inconsistent registries | **FALSIFIED** — the completion authority reads the BCB, and `outstandingObligationIdentities()` covers markers, reserved markers, permits and non-notify observations |
| H9 | settled-ledger allocation restriction blocks a legitimate settlement-only operation | **UNPROVEN** — the TWL denial text is confirmed (`ledger-tool.ts:1320`, `before-tool-admission.ts:691`), but no composed witness showed it blocking a *reachable* settlement |
| H10 | a genuine active/unresolved operation requires the hold | **CONFIRMED (correct behaviour)** — the hold is the intended fail-closed containment guard |

`ORIGINAL_INCIDENT_MECHANISM=UNPROVEN`. The held job `cmd_mxlrkn1sp21s5ypq`
exists only as externally supplied prose; its owner/task identity, containment
verdict and terminalization path cannot be independently established.

**Incident-subject check (decisive).** `git show ea75cfe5a0642…:apps/vscode/src/sdk/background-notify-coordinator.ts`
is the SAME 6746-line file as HEAD, containing 5 occurrences of
`irrecoverableObservationJobIdsForOwner` and 10 of `observation_unavailable`, and
its `sdk-session-event-coordinator.ts` contains 2 of the barrier read
`getIrrecoverableOwnedTerminalJobIds`. The incident subject therefore already
carried the reconciliation authority: the reported deadlock cannot be attributed
to a pre-repair generation or to a missing disposition mechanism.

### Violated invariant

**None reproduced.** No shape reachable through these production seams leaves an
outstanding completion obligation without either a reachable settlement path or
an explicit bounded disposition. Production repair is therefore NOT authorized
(ACT §5, `DISPOSITION=HALT_RED_NOT_REPRODUCED`).

### False alarm recorded honestly

An earlier RJ-05 run failed `expected 1 to be +0`. This was a **fixture
accounting error**, not a product defect: the witness admits a second (evictor)
job which carries its own separate obligation. The witness was corrected to
assert per-identity settlement and then the evictor's own obligation before
asserting a clear held set. No production behaviour was changed to make it pass.

## Disposition

```text
DISPOSITION=HALT_RED_NOT_REPRODUCED
PRODUCTION_REPAIR=NOT_AUTHORIZED
RED_REPRODUCED=false
CAUSAL_HYPOTHESIS=DISCRIMINATED
REAL_PRODUCTION_SEAM=ESTABLISHED
ORIGINAL_INCIDENT_MECHANISM=UNPROVEN
LIVE_QUALIFICATION=NOT_APPLICABLE_NO_REPAIR
```



| Field | Value |
| --- | --- |
| FILE_AND_SYMBOL | `apps/vscode/src/sdk/command-status-tool.ts` — `createCommandStatusTool()` (`execute`), `createCancelCommandTool()` |
| STATE_OWNER | `BackgroundNotifyCoordinator` (`notificationMarkers`, `nonNotifyTerminalObservations`, `terminalReceipts`, `capacityDroppedReceipts`, `terminalDispositions`) |
| EVIDENCE_SOURCE | manager snapshot, else `consumeTerminalReceipt({jobId,sessionId,taskId})` |
| IDENTITY_SCOPE | `(jobId, sessionId, taskId)` owner triple |
| RETENTION_POLICY | receipts `MAX_TERMINAL_RECEIPTS = 128`; dispositions `MAX_TERMINAL_DISPOSITIONS = 128` |
| SETTLEMENT_TRANSITION | Path B `resolveObligation({resolution:"canonical_status_observed"})` (notify=true) / Path C,C' `consumeNonNotifyTerminalObservation` (notify=false) |
| EXISTING_TESTS | `command-status-tool.terminal-inline-conservation.a2w0w1.test.ts`, `orphaned-observation-authority01.ooa01.test.ts`, `orphaned-observation-authority02.ooa02.test.ts`, `durable-job-observation01.djo01` suites |
