# ACT-CLINEMM-STQ-01-C8 — W0/W1 EVIDENCE (R3 connected pending-result lifecycle)

ACT: `ACT-CLINEMM-STQ-01-C8-CONNECTED-PENDING-RESULT-AND-DENIAL-PUBLICATION-QUALIFICATION-CLOSURE-01`
PRODUCTION_DELTA = **NONE**. FORMAL_MODEL_DELTA = **NONE**.
Edit class: **test-only** (one ACT-owned qualification witness appended to the C4 connected
fixture + read-only fixture parameters). Evidence class: `REAL_PRODUCTION_SEAM`, NOT LIVE.

## 1. W0 custody (observed)

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Origin | `git@github.com:s1onique/clinemm.git` (fetch+push) |
| Branch | `main` |
| ENTRY_HEAD | `079fb6e67819965c5f5f31f20cbb13c64d6285fb` |
| ENTRY tree | `1ad1e4926944dfe58f2b36b7cfd60740e2a2f33a` |
| `git status --porcelain` | clean (no output) |
| Protected stashes | 1 — `stash@{0}: On main: SEP01-baseline-vscode` (untouched) |
| Worktrees | primary `main` @ `079fb6e67` + 3 prunable detached (`/private/tmp/*`) |
| `.git` markers | `AUTO_MERGE`/`ORIG_HEAD`/`FETCH_HEAD` present; **no** `MERGE_HEAD`, `rebase-merge`, `rebase-apply`, `CHERRY_PICK_HEAD` |
| Toolchain | `dafny 4.11.0`; `bun 1.3.14` (`~/.bun/bin/bun`); **no** `node`/`npm`/`npx` on PATH |

### 1.1 Reported C7 references (observations, not ancestry conditions)

The ACT's reported C7 commit `cfb4be50740df85468753422258af5d13a2c8a41`, its tree
`2ffdf738c639906f5bc397bd1eba1f1bbfd27a04`, and the reported preparation HEAD
`16f5a8b46c304fbeea73213c0d2f5696ff9b4ede` are **not present in this repository's object
database** (`git cat-file -t` → `fatal: git cat-file: could not get object info`). No C7
evidence directory exists under `.factory/evidence/`, and no file in `apps/vscode/src`,
`.factory/evidence` or `docs` references `STQ-01-C7`.

Recorded honestly: the C7 "512-key inventory comparison" receipt referenced by the ACT is
**not observable on this subject**. The C5/C6 artifacts are present and are the operative
predecessor evidence. Bounded observation, not a custody HALT: the tracked tree is clean and
the C6 seal `e7521db83` is an ancestor of ENTRY_HEAD.

## 2. W1.0 — the executable test route (observed)

`cd apps/vscode && ~/.bun/bin/bun x vitest run --config vitest.config.stq01c3.ts \
 src/sdk/__tests__/task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts`

- `./node_modules/.bin/vitest` fails (`env: node: No such file or directory`) — the host has no
  `node`; the `bun x vitest` route is the working one. C7's missing-`bunx` obstacle is not
  reproduced (`~/.bun/bin/bunx` exists; `bun x` resolves Vitest 4.1.10).
- Baseline BEFORE this ACT's edit: **1 file, 14 tests → 13 passed, 1 skipped, 0 failed**
  (`skipped` = env-gated `STQ01C3_GATE_ABLATION`). Not a zero-selection exit.
- AFTER this ACT's edit: **1 file, 14 tests → 13 passed, 1 skipped, 0 failed** (all predecessor
  assertions unchanged; `realOwnership` absent keeps the C4 fixture byte-for-byte identical).

## 3. W1.1 — R3: genuine normal completion held by a genuinely owned pending result (GREEN)

New arm appended to the same C4 connected fixture (no new parallel harness):
`STQ-01-C8 W1.1 — R3 genuine normal completion held by an owned pending result`.

Composition (nothing that decides is stubbed):

- the C4 connected host: real `AgentRuntime`, real production `submit_and_exit`
  (`createDefaultTools` + real `createVscodeSubmitExecutor`), real compiled Elm
  completion-authority kernel, real `RuntimeEventAdapter` translation, real
  `SdkSessionEventCoordinator`, real TWL qualification gate;
- the **real owner registry**: the barrier's `getUnconsumedOwnedTerminalResultCount` /
  `getUnconsumedOwnedTerminalJobIds` read a real `BackgroundNotifyCoordinator` roster holding a
  real terminal `CommandJobManager` job (`printf 'C8-R3-OWNED-RESULT\n'`);
- the **real production continuation callback**
  `buildSdkControllerEnqueueCompletionContinuation(...)`, whose `sdkHost.send` really
  DISPATCHES a real runtime turn that calls the real `createCommandStatusTool` over the SAME
  manager and coordinator; the consuming authority is the production default
  (`legacyConsumeTerminalPolicy` is used nowhere).

Disclosed substitution: the provider transport is a scripted `AgentModel`.

Because the hold must settle through the real lifecycle, `makeHarness` gained ONE optional
parameter (`realOwnership`) supplying the real roster providers and the real `sdkHost.send`.
With the parameter absent every predecessor assertion is unchanged (verified above).

### 3.1 Observed evidence (verbatim stdout)

```
[C8-W1.1-R3-HELD] {"sessionId":"session-stq01c8-w1-r3-pending-result","jobId":"cmd_my7bmxy2hw9yohp3",
 "submittedBeforeDrain":1,"completionRequested":true,"heldMarkerPresent":true,
 "heldMarker":{"sessionId":"session-stq01c8-w1-r3-pending-result","taskId":"session-stq01c8-w1-r3-pending-result","epoch":0},
 "completedWrites":0,"currentPhase":"resumable","ownedIds":["cmd_my7bmxy2hw9yohp3"],"ownedCount":1,
 "elmDecisionKind":"failure"}
[C8-W1.1-R3-CONSUMED] {"sessionId":"session-stq01c8-w1-r3-pending-result","jobId":"cmd_my7bmxy2hw9yohp3",
 "dispatches":1,"dispatchDelivery":"queue","dispatchRuntimeControlKind":"completion_continuation_control",
 "dispatchPromptCarriesJobId":true,"turns":1,"turnToolCalls":["command_status"],
 "modelReceivedDistinctiveOutput":true,"ownedAfterRead":[],"drained":true}
[C8-W1.1-R3-RELEASED] {"sessionId":"session-stq01c8-w1-r3-pending-result","jobId":"cmd_my7bmxy2hw9yohp3",
 "releasedPhase":"completed","releasedCompletedWrites":1,"committedRecords":1,"markerAfterRelease":null,
 "phaseWrites":[{"phase":"resumable","writerId":"session-event-bcb-hold-resumable"},
                {"phase":"completed","writerId":"session-event-turn-complete-completed"}],
 "setRunning":[false,false],"postStateCalls":3}
```

### 3.2 Ordering the ACT requires

| Requirement | Observation |
| --- | --- |
| Before result consumption: same owned result pending | roster `["cmd_my7bmxy2hw9yohp3"]`, count 1 (real BCB) |
| normal success requested | 1 real `submit_and_exit` invocation; `gateCalls >= 1` |
| actual completion held | deferred marker present; `completedWrites == 0`; phase `resumable` |
| no authoritative completed phase/commit | no `completed` write, no `task_completion_committed` record |
| bounded result delivery: valid admission/dispatch | 1 dispatch, `delivery=queue`, `runtimeControlKind=completion_continuation_control`, prompt carries the jobId |
| real consuming tool read with distinctive result | 1 real runtime turn, `toolCalls=[command_status]`, model received `C8-R3-OWNED-RESULT` |
| acknowledged settlement | roster `[]`, count 0 |
| authoritative roster drained | asserted above |
| ordinary release | `reevaluateDeferredCompletionBarrier` → phase `completed`, `completedWrites == 1` |
| genuine current authority permits success | real Elm authority authorized; `task_completion_committed` records == 1 |
| single logical successful completion | a second ordinary reevaluation leaves `completedWrites == 1` and records == 1 |
| incumbent epilogue conserved | `setRunning` contains `false`; `postStateToWebview` calls >= 1 |

Note (honest): `elmDecisionKind` is `failure` at the HELD instant because the post-run
authority record (`agent_turn_done`) is not yet flushed; the hold is the barrier's, not a
fabricated authorization. The release is driven by the PRODUCTION post-run capture
(`pendingPromptCapture.onAgentTurnDone` → `recordAgentTurnDone` → semantic post-run trigger →
flush → ordinary reevaluation), which is what authorizes the genuine success.

Distinction preserved: the bounded runtime occurrence that READS the result (the dispatched
continuation turn) is not the owner of the deferred completion (the originating occurrence);
no claim is made that an aborted occurrence resumes successfully.

## 3.3 W1.2 — the 12×6 epilogue correspondence, completed

Two comparator halves, one oracle (the fresh 12-row Dafny epilogue rows), zero mismatches.

### (a) Light real-coordinator comparator — 10 of 12 arms

`apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts` (extended):

- the THREE previously-residual **stale** arms are now realized at the REAL C8 admission
  fence — same session/owner, `acceptedOwnerRunId` bound from the independent
  `iteration_start` identity, terminal carrying a DIFFERENT execution-run occurrence →
  rejected before translation. A stale occurrence is therefore **not** the same shape as a
  foreign session.
- `logicalTerminalCommits` is no longer the "any epilogue effect → 1" approximation: it is the
  count of DISTINCT terminal phase-commit transitions (`phase|writerId`), so a repeated
  idempotent write and a running-state clear are **not** a new commit, and the duplicate rows
  carry the cumulative prior accepted commit = 1.
- `payloadRetained` ↔ `postStateToWebview` (the incumbent serialized publication boundary) and
  `ledgerRecorded` ↔ `persistDurationAccounting` (the incumbent persisted accounting) are now
  asserted, not merely reported.
- `reportRetained` is reported as the honest `unobservable-here` class in this light harness
  (its synthetic `done` carries no transcript message, so `appendAndEmit` is 0 for every arm);
  it is observed at a REAL sink in the connected half (b).

Observed (`[C5-W3.2-CORRESPONDENCE]`): `oracleRows 12, compared 10, mismatches []`, residual =
the two connected-only `accepted_success` rows. DETECTED negative control still present
(`current|accepted_success: completed/payload/ledger/commits` diverge in the bare harness) —
the comparator is not vacuous.

### (b) Connected C4 fixture — the remaining 2 arms

new arm in the same connected file: `STQ-01-C8 W1.2 — connected accepted_success epilogue
correspondence` (real compiled Elm authority + TWL gate + real runtime + real production
capture):

```
[C8-W1.2-CONNECTED-12x6] {"sessionId":"session-stq01c2-c-tool-fresh-c8-w12-connected-success",
 "reportText":"THE-C-TOOL-REPORT: the qualification was never re-established for the advanced subject.",
 "currentObserved":{"report":true,"payload":true,"resumable":false,"ledger":true,"completed":true,"commits":1},
 "duplicateObserved":{"report":true,"payload":true,"resumable":false,"ledger":true,"completed":false,"commits":1},
 "phaseWrites":[{"phase":"completed","writerId":"session-event-turn-complete-completed"},
                {"phase":"completed","writerId":"session-event-turn-complete-completed"}],
 "mismatches":[]}
```

- `current|accepted_success` = the genuine fresh success (E3 path); `duplicate|accepted_success`
  = replay of the SAME terminal runtime event after the authentic accepted terminal state
  (same occurrence/runId).
- The duplicate `completed` projection is on the DISTINCT commit identity the replay ADDED, not
  on call counts: the replay re-writes the SAME
  `completed|session-event-turn-complete-completed` pair, so `completedCommitted == false`
  while `logicalTerminalCommits == 1` (cumulative) — exactly the oracle. This replaces the
  rejected "a repeated idempotent post is a new commit" reading.
- `reportRetained` here is a REAL sink: the distinctive terminal report is retained in the real
  submitted report payload.

### (c) Grid result

| | accepted_success | accepted_non_success | interruption |
| --- | --- | --- | --- |
| current | connected (b) OK | light (a) OK | light (a) OK |
| duplicate | connected (b) OK | light (a) OK | light (a) OK |
| foreign | light (a) OK | light (a) OK | light (a) OK |
| stale | light (a) OK | light (a) OK | light (a) OK |

12/12 rows, 6 fields, 0 residual, 0 unexplained, 0 missing, 0 extra. Exit:
`16 passed | 1 skipped (17)` across the two files (skipped = env-gated scratch arm).

## 4. Formal re-observation on this subject (W3 partial)

`dafny verify` (Dafny 4.11.0), per file:

| Model | Result |
| --- | --- |
| `stq01c1.stale-terminal-qualification.dfy` | **24 verified, 0 errors** |
| `stq01c3.completion-commit-eligibility.dfy` | **12 verified, 0 errors** |
| `stq01c5.e31-entitlement-conservation.dfy` | **22 verified, 0 errors** |
| `stq01c5.c4-epilogue-conservation.dfy` | **20 verified, 0 errors** |

No model file was modified by this ACT (`FORMAL_MODEL_DELTA = NONE`).

## 5. Gates (partial)

- Repository hygiene: **PASS** — `29624 tracked paths, 0 ephemeral root fixtures, 0
  non-portable tracked paths (committed tree blobs=29623, tree entries=34137)`.
- `dafny audit`: **not executed** in this session.
- Extension typecheck / scoped Biome: **not executed** in this session.

## 6. Residual (W2 / W3 not closed here)

1. **W2** — the DP1–DP4 downstream denial-publication conservation witnesses are **not
   executed**.
2. **W3** — `dafny audit`, the fresh executable oracle regeneration and the C1/C3/C7/epilogue
   comparator re-executions, the semantic-mutant re-runs, the scoped Biome run and the canonical
   `check-types` gate are **outstanding**.

Blocked prerequisite (external, not STQ-owned): the C7 receipt referenced by the ACT is absent
from this repository (§1.1).

## 7. W0 custody — re-observed on the final C8 subject (post-commit)

Re-observed after both C8 commits (`e5690fe38`, `47553eef8`), via single uncomposed
commands:

| Fact | Observed value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY_HEAD | `079fb6e67819965c5f5f31f20cbb13c64d6285fb` |
| ENTRY tree | `1ad1e4926944dfe58f2b36b7cfd60740e2a2f33a` |
| C8 qualification commit | `e5690fe38997792391c9965be6be09b3354e365b` |
| C8 type-only commit | `47553eef8e4694439a1df0d765cbf2258c59b1d0` — HEAD |
| HEAD tree | `d342c52c4f96e60ae1f42964f42447b7d02af83d` |
| `git status --porcelain` | empty (clean) |
| Stashes | **1** — `stash@{0}: On main: SEP01-baseline-vscode` (untouched) |
| Worktrees | primary `main` @ `47553eef8` + 4 prunable detached (`/private/tmp/acos-base-0f9`, `/private/tmp/ci03-absence`, `/private/tmp/ci03-red`, `/private/tmp/wt-bjcc04c1`) |
| Active Git operation | none (no `MERGE_HEAD`, `rebase-merge`, `rebase-apply`, `CHERRY_PICK_HEAD`) |

### 7.1 C8 delta (everything this ACT changed)

`git diff --stat 079fb6e67..HEAD` → 4 files, 963 insertions, 37 deletions:

- `.factory/evidence/ACT-CLINEMM-STQ-01-C8-…/W1-CONNECTED-PENDING-RESULT-R3-AND-EPILOGUE.md` (this file)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` (R3 arm)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts` (10/12 arms + accepted_success)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts` (type-only `RowRun.primedKind` annotation)

All four are **test-only or evidence-only**. No production source, model or config file changed.

### 7.2 Preserved STQ production / model / C7-artifact bytes

`git diff --stat 079fb6e67..HEAD -- tools/formal-verification <coordinator> <stq01c3 vitest
config> <stq01c3 stub> <C5 evidence dir> <C6 evidence dir>` → **empty output** (zero changed
paths). Selected preserved blob identities at HEAD:

| Path | Blob |
| --- | --- |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `f84b9cbfe5e375b872e58a097d00341e391f76c0` |
| `apps/vscode/vitest.config.stq01c3.ts` | `d6c3ffb24effb8829efebe1412601290d5136bd3` |
| `tools/formal-verification/verification/stq01c1.stale-terminal-qualification.dfy` | `40f21b34d58bb09effacb500ad568a24e695c567` |
| `…/stq01c1.semantic-mutants.dfy` | `1b72c6f10dd81cf1d583a8fd0d29e8ab133c14bf` |

### 7.4 Record identity

§7 was recorded in the **evidence-only** commit
`c434ba20090697f89eccda405356f6dc6699bb60` (tree
`196a605bb7f941bee4250a9ac3445a793d7146a1`), whose diff touches only this evidence file. The
qualifying source/test subject recorded above is unchanged at
`47553eef8e4694439a1df0d765cbf2258c59b1d0` / tree
`d342c52c4f96e60ae1f42964f42447b7d02af83d` (test-only + evidence-only, `PRODUCTION_DELTA =
NONE`, `FORMAL_MODEL_DELTA = NONE`).

| `…/stq01c1.oracle-harness.dfy` | `ce812985824fb5dcdab260db69432295845072ff` |
| `…/stq01c1.js` | `2b7e41e59914f8ce841ec0ed021c3d4efeb16142` |
| `…/stq01c3.completion-commit-eligibility.dfy` | `93991f251d6be14244961501b017ac64ad2ed765` |
| `…/stq01c3.semantic-mutants.dfy` | `a7b4215d43363e2b64520a113828d5758d2b992a` |
| `…/stq01c5.e31-entitlement-conservation.dfy` | `e2a74b7ca2ec7f5aa7b6bd71185017713084bcbc` |
| `…/stq01c5.c4-epilogue-conservation.dfy` | `93ad88df8c9c3063e035f2529f0e795e1b9f5f95` |
| `…/stq01c5.c4-epilogue-conservation.oracle-harness.dfy` | `fff9ef41e7772a8717755c10d53c91a112ceaa22` |
| `…/stq01c5.e31-entitlement-conservation.oracle-harness.dfy` | `8470609406dfce6cb7f7fe558c1d6ddd9176a1be` |
| `…/stq01c5.oracle-capture.ts` | `3bbe7303eff8d1ace424edfe27cd115ac9119146` |

### 7.3 C7 artifact presence (re-confirmed)

No `.factory/evidence/ACT-CLINEMM-STQ-01-C7-*` directory exists on this subject, and the ACT's
reported C7 commit `cfb4be50740df85468753422258af5d13a2c8a41` / tree
`2ffdf738c639906f5bc397bd1eba1f1bbfd27a04` are not objects in this repository's object
database (`git cat-file -t` → `could not get object info`). Recorded as an external,
non-STQ-owned reference (§1.1). C5/C6 comparator, model and evidence artifacts are present
and unchanged (§7.2).


## 8. W2 — downstream denial-publication conservation (DP1–DP4)

### 8.0 C7 comparator absence (honest record, unchanged from §1.1/§7.3)

The ACT's W2 action says "re-execute the existing comparator for regression". That comparator is
**not present on this subject**: no `stq01c7` test file under `apps/vscode/src/sdk/__tests__`
(`ls | grep -i c7` returned only unrelated `c7`-suffixed ACT suites), no
`.factory/evidence/ACT-CLINEMM-STQ-01-C7-*` directory, and the reported C7 commit
`cfb4be50740df85468753422258af5d13a2c8a41` is not an object in this repository's object database.
C7's own 512-key receipt therefore **cannot** be re-executed here, and no C7 claim is reproduced by
this ACT. The W2 witnesses below stand on their own observed sink effects.

### 8.1 Receiving seam (production, unchanged)

`SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome`
(`apps/vscode/src/sdk/sdk-session-event-coordinator.ts:5521`). Effect order observed in the source:
marker-reason projection → C4 session/task guards → no-fabrication marker guard → epoch binding →
identity triple → BCTL01-C1 settlement-ownership fence (stalled only) → successor-admission
generation fence (stalled only) → idempotence (`marker.reason === reason`) → **marker stamp** →
dogfood counter → `taskTelemetry.recordRuntimeError({ source, correlationId })` →
`setTurnPhase("error")` under writer `session-event-bcb-blocked-stalled-no-progress` (stalled only).

### 8.2 Incumbent blocked-outcome suites — pre-existing RED on this subject

Run on the current subject with `~/.bun/bin/bun x vitest run <file>` from `apps/vscode`:

| Suite | Result |
| --- | --- |
| `host-blocked-outcome-lifecycle-owner01.hbclo01.test.ts` | 7 tests → **5 failed \| 2 passed** |
| `host-blocked-outcome-publication01.hbop01.test.ts` | 12 tests → **8 failed \| 4 passed** |
| `host-blocked-outcome-consumer-probe01.hbocp01.test.ts` | 6 tests → **1 failed \| 5 passed** |

These three files are unchanged between ENTRY_HEAD and this ACT's commits, so these failures are a
**pre-existing baseline** (not caused by C8). Because they are RED they cannot witness DP1–DP4
as-is; they are recorded as baseline, not as evidence. Sample failure: `hbclo01` HBCLO-01
`expected 1 to be +0` at `h.taskTelemetry.currentRuntimeErrorCount` after the K delivery turn.


### 8.3 ACT-owned witness (test-only) — DP1–DP4

New file `apps/vscode/src/sdk/__tests__/task-work-ledger.c8.w2.denial-publication-conservation.test.ts`
(TEST-ONLY, `PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`). It reuses the incumbent
receiving call path (the same cast HBOP01/HBCLO01 use) on a real
`SdkSessionEventCoordinator` + real `TurnStateTracker` + real `TaskTelemetryTracker`, and reads
every effect from a real sink: the BCB marker identity triple + `reason` before/after, the
production dogfood counters, the tracker's cumulative runtime-error count plus the incident payload
handed to `recordRuntimeError`, the committed phase + writerId, the roster (held job ids /
unconsumed count) and the dispatch log.

Command: `cd apps/vscode && ~/.bun/bin/bun x vitest run src/sdk/__tests__/task-work-ledger.c8.w2.denial-publication-conservation.test.ts`
Result on this subject: **1 file, 10 tests → 10 passed | 0 failed | 0 skipped.**

> Note (observed, useful): the dogfood counters are gated by `if (!_state.enabled) return`, and
> `resetCompletionContinuationUpstreamForTests()` restores `enabled: false`. A `beforeEach` that
> enables the profile *before* the reset leaves every counter at 0. The witness therefore resets
> first and enables after — recorded because it cost one RED round (4 failed | 6 passed → 10 passed).

### 8.4 DP assertions actually observed

| ID | Witness | Observed real effects |
| --- | --- | --- |
| **DP1** | DP1.1 | matching marker, valid epoch/task → `reason: undefined → "stalled_no_progress"`; counter `blockedOutcomeStalledNoProgress` +1; tracker runtime-error count +1 with incident source `completion-continuation-stalled`; phase → `error` under writer `session-event-bcb-blocked-stalled-no-progress`; dispatch delta 0; roster preserved; phase never `completed` |
| **DP1** | DP1.2 (dedupe) | a second identical resolution → no re-stamp, no second publication, no second incident (counter stays 1, tracker stays 1, phase stays `error`) |
| **DP2** | DP2.1 | `request_superseded` on a matching marker → pure no-op; marker identity + prior (undefined) reason preserved; 0 publications, 0 incidents, 0 dispatches |
| **DP2** | DP2.2 | cross-epoch resolution (captured `enqueueEpoch` ≠ marker epoch) → refused; no stamp, no publication |
| **DP2** | DP2.3 | withdrawn marker (no registered obligation) → refused and **not fabricated**; marker stays undefined |
| **DP2** | DP2.4 | wrong owner (captured taskId ≠ live task) → refused; no stamp |
| **DP3** | DP3.1 | `fail_closed(observation_unavailable)` → `reason: "observation_unavailable"`; counter `blockedOutcomeObservationUnavailable` +1; incident source `completion-continuation-observation-unavailable`; **no phase/writer write** from this helper (its own BCB writer settles it); roster preserved |
| **DP3** | DP3.2 | `fail_closed(malformed_facts)` → log-only: no stamp, no publication, no incident, 0 dispatches |
| **DP4** | DP4.1 | detected negative control: perturbing a genuine `no_effect` projection (claiming an unauthorized marker stamp / typed publication / phase advance) **fails** the conservation check |
| **DP4** | DP4.2 | detected negative control: perturbing a genuine `stalled_no_progress_stamp` projection (denying the owned stamp, wrong publication count, consumed roster) **fails** the conservation check |

### 8.5 The conservation quotient used (C7 observation quotient)

Three effectful families cover every distinction the C7 equivalence uses — `stalled_no_progress_stamp`,
`observation_unavailable_stamp`, `no_effect` — each with an executable mismatch function
(`conservationMismatches`). The check is a genuinely independent comparison of the *observed
projection* against the family contract, not an expected-row paste: DP4 proves it detects a
perturbation. Distinct diagnostic strings are deliberately **not** asserted equal (C7 scoped
equivalence to effects). Perturbations mutate the projection object only — no production state is
mutated and no public diagnostic is emitted. The incumbent suites remain baseline-RED (§8.2) and no
production file was edited.

## 9. W3 — mandatory Dafny qualification, regressed subject and seal

Toolchain: `dafny --version` → **4.11.0**; `~/.bun/bin/bun` 1.3.14 (`bun x vitest` = Vitest 4.1.10);
no `node`/`npm`/`npx`. All runs executed on the committed subject `5affdaf5` (clean tree).

### 9.1 `dafny verify` (fresh, per file)

| Model | Result | Exit |
| --- | --- | --- |
| `stq01c1.stale-terminal-qualification.dfy` | **24 verified, 0 errors** | 0 |
| `stq01c3.completion-commit-eligibility.dfy` | **12 verified, 0 errors** | 0 |
| `stq01c5.e31-entitlement-conservation.dfy` | **22 verified, 0 errors** | 0 |
| `stq01c5.c4-epilogue-conservation.dfy` | **20 verified, 0 errors** | 0 |

Matches the C6/C7 counts exactly (C6 C1 24 / C3 12; C7 E3.1 22 / epilogue 20). No weakened proof, no
new assumption, no model edit (`FORMAL_MODEL_DELTA = NONE`).

### 9.2 `dafny audit` (fresh, per file — not multi-file)

`stq01c1`, `stq01c3`, `stq01c5.e31`, `stq01c5.c4-epilogue`: **"Dafny auditor completed with 0
findings"** for each, exit 0. Zero unapproved audit findings.

### 9.3 Incumbent semantic mutants (fresh)

| File | Result | Reading |
| --- | --- | --- |
| `stq01c1.semantic-mutants.dfy` | **8 verified, 0 errors** (exit 0) | M1–M6 mutant lemmas PROVED (each mutant refuted at the diverging row) |
| `stq01c3.semantic-mutants.dfy` | **0 verified, 10 errors** (exit 4) | the N1–N6 expected proof failures — the mutants are killed (documented expected failure, not a syntax/timeout error) |

The C5 inline rejection lemmas (E3.1 `M1Rejected`..`M8Rejected`, epilogue five) are verified inside
the §9.1 counts — they are part of the 22 / 20 verified declarations. No new mutant family created.

### 9.4 Freshly generated and executed executable oracles

Canonical route (node absent): `dafny translate js --include-runtime --output <tmp> <harness>.dfy`
then `NODE_PATH=./node_modules/.bun/bignumber.js@9.3.1/node_modules ~/.bun/bin/bun <tmp>.js`
from the repository root; the temporary artifact is deleted immediately after the run (no scratch
file is tracked; hygiene re-verified after, §9.5).

| Oracle harness | Fresh observed output |
| --- | --- |
| `stq01c1.oracle-harness.dfy` | `STQ01C1_TOTAL=54` |
| `stq01c3.oracle-harness.dfy` | `STQ01C3_RELEASES=18`, `STQ01C3_TOTAL=54` |
| `stq01c5.e31-entitlement-conservation.oracle-harness.dfy` | `TOTAL=512`, `ADMIT=6`, `DENY_STALE=344`, `DENY_ENTITLEMENT=128`, `DENY_EMPTY_HELD=4`, `DENY_GUARD=30` |
| `stq01c5.c4-epilogue-conservation.oracle-harness.dfy` | **12 rows** (`STQ01C5_C4_TOTAL=12`), e.g. `auth=stale;t=interruption|report=false|payload=false|resumable=false|ledger=false|completed=false|commits=0`; `auth=duplicate;t=accepted_success|...|completed=false|commits=1` |

> Environment note (honest): the Dafny JS runtime imports `bignumber.js`. It is NOT resolvable from
> the repo root or `apps/vscode` by default — it exists only at
> `node_modules/.bun/bignumber.js@9.3.1/node_modules/bignumber.js`. Runs without `NODE_PATH` fail
> with `Cannot find package 'bignumber.js'` (exit 1, RUN=1). Pointing `NODE_PATH` at the existing
> bun-store path (no install, no dependency added) makes all four harnesses execute.

### 9.5 Regression / gates re-run on the committed subject

| Run | Result |
| --- | --- |
| `task-work-ledger.c5.w3.2-correspondence.test.ts` + `task-work-ledger.c8.w2.denial-publication-conservation.test.ts` (default config) | **2 files, 11 passed | 0 failed** |
| `task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` with `--config vitest.config.stq01c3.ts` | **1 file, 15 passed | 1 skipped (16)** (skipped = env-gated `STQ01C3_GATE_ABLATION`) |
| `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — 29626 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29625, tree entries=34140) |
| `bun run --cwd apps/vscode check-types` | **exit 0** on `5affdaf5` (observed twice: after the `RowRun.primedKind` fix, and after the W2 witness + `?? 0` coercion fix) |

Biome: the accepted C6 incumbent pre-commit route ran on every commit here (`lint-staged` →
`biome check --write --staged`); the ACT-owned files were staged and checked with 0 diagnostics,
gitleaks reported no leaks. No nested-root biome config was changed.

### 9.6 Exact-subject identity and seal

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY | `079fb6e67819965c5f5f31f20cbb13c64d6285fb` | `1ad1e4926944dfe58f2b36b7cfd60740e2a2f33a` |
| C8 qualification (W1 + type fix) | `e5690fe3` → `47553eef` | `d342c52c` |
| W0 evidence | `c434ba20`, `2f8d1fb2` | evidence-only |
| W2 witness + evidence | `8276e4ea`, `5affdaf5` | `5affdaf5` = QUALIFYING source/test subject |
| W3 evidence-only seal | the commit that adds §9 | evidence-only — must not change source/test/model/config |

`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`. Every commit adds only test files and/or
`.factory/evidence/ACT-CLINEMM-STQ-01-C8-…` files; no production source, model, comparator source,
oracle row file, config or authority asset was modified.

### 9.7 Residual (honest, for the terminal disposition)

- **C7 512-key correspondence**: NOT executable here — the C7 comparator/commit/evidence are absent
  from this repository (§8.0). The 512-key partition is therefore **not reproduced** by C8.
- **C7 composed/realization harnesses and the C7 roster-swap control**: likewise absent (§8.0).
- Fresh oracle rows were **executed and counted** (§9.4) but were **not** re-written into
  comparator row files and the `correspondence-check.ts` comparators were not re-bound to them in
  this round; the epilogue 12×6 comparison was re-executed through the committed comparator against
  the existing fresh row file (§9.5).



