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
**Result:** `12 passed (12)` — every witness green, biome clean. (Six witnesses
were authored for W2; the W5 adversarial block below brings the suite to twelve.)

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

## W5 — Adversarial conservation matrix

The witness file now carries **12 witnesses**, all green (`12 passed (12)`),
covering the AC scenarios whose correct outcome is independent of any repair.
The composed witnesses are asserted unconditionally:

| AC | Witness | Observed production outcome |
| --- | --- | --- |
| AC01/AC05 | CP-01 | clean terminal observed, obligation settles |
| AC03 | RJ-02 | launch refusal fail-closed **before** admission, zero obligations |
| AC06/07/08 | RJ-05 | known outcome + real reclamation → `evicted_receipt`, no fabricated output, settles, completion authorized |
| AC06 (containment) | RJ-01 | `observation_unavailable` with a reachable explicit disposition |
| AC09 | AC09 | eviction **after** settlement does not reopen the obligation |
| AC10/AC21 | RJ-01/RJ-03 | reclamation with an obligation outstanding preserves the last settlement authority |
| AC11/AC12 | AC11/AC12 | duplicate observation/acknowledgement settle exactly once |
| AC13 | AC13 | late terminal notification cannot recreate a settled obligation |
| AC14 | AC14/AC19 | arbitrary id → no fabricated state/exitCode/stdout, no obligation |
| AC15 | AC15 | **no cross-owner settlement** (owner-scoped drain conserved) |
| AC19 | AC14/AC19 | unknown-id cancellation is not termination proof |
| AC22/AC23 | RJ-03 | the batch drain truthfully does not settle and admits no new authority |
| AC26 | AC26 | irrecoverable outcome fail-closed, `state`/`exitCode`/`signal` undefined |
| AC27 | RJ-04 | genuine hold conserved; barrier reason `observation_unavailable`; no impossible-observation prompt |
| AC31 | RJ-01/RJ-04 | incident-shaped regression ends in an explicit disposition, never a silent spin |

`NOT_APPLICABLE` with source evidence (no production repair exists to qualify):
AC04, AC28, AC29, AC30, AC32 (ablation) and §8.4 verification-conservation.

An additional false alarm is recorded honestly: an initial AC15 run failed
because the assertion conflated owner-agnostic **read-only registry observation**
with the owner-scoped **settlement** authority. It was corrected to assert the
no-cross-owner-settlement invariant; the requirement was not weakened.

## Disposition

```text
DISPOSITION=HALT_RED_NOT_REPRODUCED
PRODUCTION_REPAIR=NOT_AUTHORIZED
RED_REPRODUCED=false
CAUSAL_HYPOTHESIS=DISCRIMINATED
REAL_PRODUCTION_SEAM=ESTABLISHED
ORIGINAL_INCIDENT_MECHANISM=UNPROVEN

## W7 — Qualification and delivery

**Committed subject:** `f9972b848e07234636b5d2d3a9ffabd17e78fa01`
(tree `614ad0934f5fd2826225425e05f8bc89400792ad`), parent `3290aeabb`.
**Production delta: NONE.** The commit contains only two ACT-owned artifacts —
the canonical ACT document and one new test file. Every production file is
byte-identical to `ENTRY_HEAD`.

### Focused engineering qualification (`FOCUSED_ENGINEERING_QUALIFICATION=PASS`)

| Suite | Files | Tests | Result |
| --- | --- | --- | --- |
| CHRJ-01 settlement conservation | 1 | 12 | `12 passed` |
| `orphaned-observation-authority01.ooa01` | 1 | 4 | `passed` |
| `orphaned-observation-authority02.ooa02` | 1 | 4 | `passed` |
| `durable-job-observation01.djo01-w2` | 1 | 18 | `passed` |
| `durable-job-observation01.djo01-w3` | 1 | 5 | `passed` |
| **Total incumbent conservation re-run** | 4 | 31 | `31 passed (31)` |

Lint/format: `biome check --config-path ./biome.jsonc --diagnostic-level=error`
on the new file → `Checked 1 file … No fixes applied` (clean after one
`--write` formatting pass). The pre-commit hook also ran biome on staged files
and gitleaks (`no leaks found`).

`git diff --check` → clean.

### Absolute canonical gate — honest classification

| Gate | Result |
| --- | --- |
| `apps/vscode` `tsc --noEmit -p tsconfig.json` | **PASS** (`TSC_EXIT=0`, exitCode 0, tracked job `cmd_mxlwncjsldgi51dz`) |
| `apps/vscode` `bun run check-types` (protos + compat + webview) | **NOT RUN** |
| repo-wide `bun run types` / `bun run check` | **NOT RUN** (baseline unmeasured) |

```text
ABSOLUTE_CANONICAL_GATE=APPS_VSCODE_TSC_PASS_FULL_GATE_NOT_RUN
ACT_OWNED_REGRESSIONS=NONE
BASELINE_FAILURES=NOT_MEASURED
FOCUSED_ENGINEERING_QUALIFICATION=PASS
```

The full canonical gate was not run and no baseline-failure inventory was
produced; this is reported as a limitation, not as a passing absolute gate.

### Conservation ledger (§12)

Because the delta contains **no production change**, every authority below is
structurally unchanged by construction; the entries marked *executably
conserved* are also covered by a green witness.

| Authority | Status |
| --- | --- |
| COMMAND_ADMISSION_AUTHORITY | UNCHANGED_STRUCTURALLY |
| COMMAND_EXECUTION_CONTAINMENT | UNCHANGED_AND_EXECUTABLY_CONSERVED (RJ-01, RJ-05, djo01) |
| SPAWN_FAILURE_CLASSIFICATION | UNCHANGED_AND_EXECUTABLY_CONSERVED (RJ-02) |
| TERMINAL_OUTCOME_PUBLICATION | UNCHANGED_AND_EXECUTABLY_CONSERVED (CP-01, RJ-05) |
| OUTPUT_RETENTION_BOUND | UNCHANGED_AND_EXECUTABLY_CONSERVED (`maxTerminalJobs=1` real eviction) |
| TERMINAL_METADATA_RETENTION_BOUND | UNCHANGED_AND_EXECUTABLY_CONSERVED (RJ-05) |
| DURABLE_JOB_CUSTODY | UNCHANGED_STRUCTURALLY (djo01-w2/w3 green; production store still unbound) |
| COMMAND_STATUS_WAIT_BOUND | UNCHANGED_STRUCTURALLY |
| COMMAND_CANCELLATION_AUTHORITY | UNCHANGED_AND_EXECUTABLY_CONSERVED (RJ-01) |
| OUTSTANDING_OBSERVATION_ACCOUNTING | UNCHANGED_AND_EXECUTABLY_CONSERVED (RJ-01/RJ-03/RJ-04) |
| COMPLETION_AUTHORITY | UNCHANGED_AND_EXECUTABLY_CONSERVED (RJ-04, RJ-05) |
| TASK_WORK_LEDGER_ALLOCATION | UNCHANGED_STRUCTURALLY |
| TASK_WORK_LEDGER_SETTLEMENT | UNCHANGED_STRUCTURALLY |
| EXECUTABLE_QUALIFICATION_AUTHORITY | **UNPROVEN** — §8.4 verification-conservation case not executed |
| SEMANTIC_ATTESTATION_AUTHORITY | UNCHANGED_STRUCTURALLY |
| OPERATOR_STOP_AUTHORITY | **UNPROVEN** — AC30 not executed |
| HOST_RESUMABLE_PHASE_AUTHORITY | UNCHANGED_STRUCTURALLY |
| SESSION_RUN_EPOCH_IDENTITY | UNCHANGED_STRUCTURALLY (H5 unproven) |
| RESTART_FAIL_CLOSED | UNCHANGED_STRUCTURALLY |
| CONTINUATION_CONSERVATION | UNCHANGED_STRUCTURALLY |
| TASK_GLOBAL_INFERENCE_AUTHORITY | UNCHANGED_STRUCTURALLY |
| STAGNATION_THRESHOLD_5 / EPISODE_RECOVERY_LIMIT_2 / RUN_RECOVERY_LIMIT_4 | UNCHANGED_STRUCTURALLY |
| SPM01_AUTHORITY_RETIREMENT | UNCHANGED_STRUCTURALLY |
| PROVIDER_CAPTURE_SUMMARY_DEFAULT | UNCHANGED_STRUCTURALLY |
| TEMPORARY_DIAGNOSTICS_POLICY | UNCHANGED_STRUCTURALLY (zero diagnostics added) |
| OPERATOR_VSIX_OWNERSHIP | PRESERVED — no VSIX built, packaged, installed or launched |

### Residue

| Class | Finding |
| --- | --- |
| P0 | none |
| P1 | none (no repair was authorized; no defect reproduced) |
| P2 | `§8.4` verification-conservation and `AC30` operator-stop were not exercised because no repair existed to qualify; `H5` (cross-generation identity) and `H9` (settled-ledger allocation) remain UNPROVEN |

### Operator handoff

No VSIX is produced. There is no production repair to dogfood.
`LIVE_QUALIFICATION=NOT_APPLICABLE_NO_REPAIR`. If the operator can supply the
historical record for `cmd_mxlrkn1sp21s5ypq` (owner session/task, containment
verdict, terminalization path), the exact mechanism could be established and the
W2 blocker reconsidered; until then the historical causality stays UNPROVEN.




| Field | Value |
| --- | --- |
| FILE_AND_SYMBOL | `apps/vscode/src/sdk/command-status-tool.ts` — `createCommandStatusTool()` (`execute`), `createCancelCommandTool()` |
| STATE_OWNER | `BackgroundNotifyCoordinator` (`notificationMarkers`, `nonNotifyTerminalObservations`, `terminalReceipts`, `capacityDroppedReceipts`, `terminalDispositions`) |
| EVIDENCE_SOURCE | manager snapshot, else `consumeTerminalReceipt({jobId,sessionId,taskId})` |
| IDENTITY_SCOPE | `(jobId, sessionId, taskId)` owner triple |
| RETENTION_POLICY | receipts `MAX_TERMINAL_RECEIPTS = 128`; dispositions `MAX_TERMINAL_DISPOSITIONS = 128` |
| SETTLEMENT_TRANSITION | Path B `resolveObligation({resolution:"canonical_status_observed"})` (notify=true) / Path C,C' `consumeNonNotifyTerminalObservation` (notify=false) |
| EXISTING_TESTS | `command-status-tool.terminal-inline-conservation.a2w0w1.test.ts`, `orphaned-observation-authority01.ooa01.test.ts`, `orphaned-observation-authority02.ooa02.test.ts`, `durable-job-observation01.djo01` suites |
