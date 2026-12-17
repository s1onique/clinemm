# ACT-CLINEMM-VCC-03S — Cancellation observation settlement discriminator

ACT_ID=ACT-CLINEMM-VCC-03S-CANCELLATION-OBSERVATION-SETTLEMENT-DISCRIMINATOR-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID=VCC-03S
PRIMARY_PURPOSE=CAUSAL_DISCRIMINATION
TERMINAL_DISPOSITION=D3 — VCC03S_SETTLEMENT_FAILURE_NOT_REPRODUCED

## 1. W0 — Reconcile and discover real callers

| Fact | Value |
| --- | --- |
| Branch | `main` |
| ENTRY_HEAD / ENTRY_TREE | `01f3b2f5317d3f0998ef6e12c7795298b02403ca` / `ebe69c3bc7f2f2d97e4cc2f0b606de45fd51a4d6` |
| Accepted predecessor | present, tree identical, **ancestor** (`git merge-base --is-ancestor` OK) |
| Intervening commits | none |
| Tracked / index status | clean at entry (`git status --short` empty) |
| Protected stashes | `cb839fdfc7e47df720c924c98b9ec6a744b0226d`, `7e501263a5a52a1793458e4d273ab29f9622461d` — both present as commit objects; `git stash list` unchanged before/after (`stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 …`); never popped/applied/dropped/reset/pushed |
| Toolchain | `bun 1.4.4` at `~/.bun/bin/bun`, `node v26.0.0` at `/opt/homebrew/bin/node`; `PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"` required. Repository targets Bun 1.4.2 — version mismatch recorded, not upgraded |
| Canonical runner | `apps/vscode/vitest.config.ts` (`src/sdk/**/*.test.ts`) via `bun x vitest run` from `apps/vscode` — NOT `bun test` |
| Incident archive | `~/Downloads/clinemm-incident-manual-incident-mxqe9rhx-1-96uosr.zip` present; SHA-256 = `a82159be35e01a05044eee4fcbbecaa9b1dd9e8bf1de02972a314915a66684cd` — **VERIFIED, exact match** to the frozen witness |
| Incident source | `a13db8a0e2edb54ec8213c7280fdd3489d1b2d06` present as a commit object |

### Scoped historical source comparison (before interpretation)

```
git diff --stat a13db8a0e2edb54ec8213c7280fdd3489d1b2d06 HEAD -- \
  apps/vscode/src/sdk/background-notify-coordinator.ts \
  apps/vscode/src/sdk/command-status-tool.ts \
  apps/vscode/src/sdk/command-job-manager.ts \
  sdk/packages/agents/src/agent-runtime.ts
→ apps/vscode/src/sdk/background-notify-coordinator.ts | 196 ++++++++++++++++++++- (195 insertions, 1 deletion)
→ command-status-tool.ts, command-job-manager.ts, agent-runtime.ts: NO diff
```

The entire intervening delta (9 commits) is the inherited VCC-02 / VCC-02-C1 / VCC-03 receipt
**retention and reclamation** work (`retainTerminalFactForLaterObligation`,
`reclaimRetainedUnbackedFact`, duplicate-history discoverability) plus evidence/test files and
the VCC-04A formal artifacts. None of the four files on the exercised cancellation → containment →
status → commit → fallback path changed except `background-notify-coordinator.ts`, and there the
change is confined to retained-fact retention/reclamation (NOT to `recordTerminalReceipt`,
`recordNonNotifyTerminalObservation`, `pendingNonNotifyDeliveriesForOwner`,
`recordDeferredCanonicalObservation`, `commitDeferredCanonicalObservations`,
`consumeNonNotifyTerminalObservation`, `settleObligationCredit`, `resolveContainmentRequirement`).

**HISTORICAL_SOURCE_COMPARISON=EXECUTED_SCOPED_DIFF.** The discriminating fixture was **NOT**
executed against the historical source in a disposable worktree (HISTORICAL_FIXTURE_RUN=NOT_EXECUTED):
the changed retention/reclamation region is not material to the executed transitions, and no
historical fix or attribution is claimed. A current GREEN does not disprove a historical defect;
a current RED does not establish historical identity.

## 2. Source closure (the real exercised seam)

| Boundary | Real production source |
| --- | --- |
| Launch registration | `vscode-run-commands-tool.ts` → `coordinator.recordNonNotifyTerminalObservation` at the RUNNING handoff (`vscode-run-commands-tool.ts:2189-2205`) |
| Cancellation | `CommandJobManager.cancel` (`command-job-manager.ts:4081`) → `terminate` → `finalize()` |
| Containment classifier | `finalize()` postcondition gate (`command-job-manager.ts:3249-3300`); `terminalPostconditionProbe` is the incumbent external-effect seam (`:3254`); emits `command_job_containment_failed` (`:3549`) or `command_job_terminal_committed` (`:3440`); `registerPendingContainmentReconciliation` (`:3591`) |
| Reconciliation | `runContainmentReconciliationTick` (`command-job-manager.ts:1882`) → `applyContainmentReconciliation` (`:1976`) → emits `command_job_containment_reconciled` (`:2009`) |
| Lifecycle producer (receipt) | `recordTerminalReceiptFromLifecycle` (`background-notify-coordinator.ts:8056`) — the exact callee of `SdkController.handleCommandJobLifecycle`; containment-failed branch records `recordTerminalDisposition({kind:"containment_failed"})` and NO receipt (`:8151-8160`) |
| Containment requirement retirement | `coordinator.resolveContainmentRequirement` (`background-notify-coordinator.ts:5873`), called from the reconciled branch (`:8192`) |
| Status tool / deferral root | `createCommandStatusTool` (`command-status-tool.ts:321`); Path C (`:1121-1162`) and Path C′ (`containment_failed`, `:1189-1214`) call `settleCanonicalObservation` (`:383-430`) → `recordDeferredCanonicalObservation(deferralRoot = context.canonicalObservationDeferralRoot ?? toolCallId)` (`:391-395`) |
| Runtime commit | `AgentRuntime` commit loop `state.messages.push(toolMessage)` + `notifyToolResultCommitted(toolMessage)` (`agent-runtime.ts:7373-7398`, body `:12482-12505`) → host hook `onToolResultCommitted` (production `vscode-session-host.ts:1096-1104`) → `commitDeferredCanonicalObservations(handoff)` (`background-notify-coordinator.ts:7214`) |
| Settlement | `commitDeferredCanonicalObservations` authentication + `consumeNonNotifyTerminalObservation` (`:4211`) → `settleObligationCredit` (`:3306`) — retains a `containment_failed` disposition (`:3365`) |
| HOJO fallback | `pendingNonNotifyDeliveriesForOwner` (`:3912`) requires a receipt (`if (!receipt) continue` `:3940`) |
| Blocker projection | `unconsumedOwnedTerminalJobIdsForOwner` (`:3809`) |

### Fixture (reuse)

`apps/vscode/src/sdk/__tests__/cancellation-observation-settlement-vcc03s.real-seam.test.ts`.
Reuses the VCC-03R runtime fixture (`AgentRuntime` + scripted model + `onToolResultCommitted` →
`commitDeferredCanonicalObservations`) and the VCC-02-C1 real launch fixture
(`createVscodeRunCommandsTool` → `CommandJobManager` → `recordTerminalReceiptFromLifecycle`).

Test-local / NOT exercised production adapters (recorded explicitly):
- The full `VscodeSessionHost` composition is NOT driven. The runtime is constructed directly
  (`AgentRuntime`) with `onToolResultCommitted` wired exactly as `vscode-session-host.ts:1096-1104`
  wires it; the session host's `abort()` → `discardDeferredCanonicalObservationsForOwner` path is
  NOT exercised.
- The provider is a deterministic scripted model (stimulus, not live model behaviour).
- S03/S04 inject a deterministic `terminalPostconditionProbe` verdict (`alive` → `gone`) — a
  controlled external fault at the incumbent kernel-postcondition seam. Evidence class:
  **REAL_PRODUCTION_SEAM_WITH_CONTROLLED_EXTERNAL_FAULT** (not a live OS containment failure).

## 3. Arms and boundary observations (all actually executed)

Identity joins (per arm): job `jobId` (runtime-generated, owned at the RUNNING handoff),
owner `(sessionId, taskId)` = `("synthetic-vcc03s-session", "synthetic-vcc03s-task")`,
invocation/toolCallId = `call-vcc03s-s01` / `-s02` / `-s03` (deferral root = the same
`toolCallId`), secondary calls `call-vcc03s-s05-a` / `-s05-b`.

### S01 — normal control

| Boundary | Observed |
| --- | --- |
| Registration | blockers = `[jobId]`; non-notify observations = 1; receipts = 0 at RUNNING handoff (real launch, no manual registration) |
| Terminal publication | `command_job_terminal_committed` for `jobId`, `jobState: "exited"` |
| Receipt | `diagnosticTerminalReceiptCount()` = 1 (real lifecycle producer) |
| Status | real `command_status` through `AgentRuntime`: `state: "exited"`, not error |
| Commit | append = 1; deferredBeforeCommit = 1; callback `[call-vcc03s-s01]`, `isError=false`, `commitReturn` = 1 |
| Quiescence | blockers → `[]` — COMMIT_PRESENT_SETTLED |

### S02 — cancellation control (real `manager.cancel`, successful containment)

| Boundary | Observed |
| --- | --- |
| Registration | blockers = `[jobId]` after launch `/bin/sh -c 'sleep 30'` |
| Cancel | `manager.cancel({jobId})` → `{ok: true, state: "cancelled"}`; `command_job_terminal_committed` emitted; NO `command_job_containment_failed` for `jobId` |
| Containment disposition | clean: `terminalDispositionFor(jobId)` = `undefined`; receipts = 1 |
| Status | `command_status` via `AgentRuntime`: `state: "cancelled"` |
| Commit | deferredBeforeCommit = 1; callback `[call-vcc03s-s02]`, `commitReturn` = 1 |
| Quiescence | blockers → `[]` — COMMIT_PRESENT_SETTLED |

### S03 — failure treatment (same cancellation path, controlled containment failure)

Controlled external fault: `terminalPostconditionProbe: () => "alive"`.

| Boundary | Observed |
| --- | --- |
| Cancel | `manager.cancel({jobId})` → `ok: true`; real classifier publishes `command_job_containment_failed` |
| Terminal snapshot | `manager.status` → `state: "containment_failed"` |
| Receipt | NO `command_job_terminal_committed`; `diagnosticTerminalReceiptCount()` = **0** |
| Disposition | `terminalDispositionFor(jobId)?.kind === "containment_failed"` retained |
| Blocker projection | debt still held: blockers = `[jobId]` |
| Fallback eligibility | `pendingNonNotifyDeliveriesForOwner` = **`[]`** — no receipt ⇒ HOJO fallback structurally unavailable |
| Status | `command_status` via `AgentRuntime`: `state: "containment_failed"`; Path C′ registers the deferred observation (root `call-vcc03s-s03`) |
| Commit | callback `[call-vcc03s-s03]`, `isError=false`, deferredBeforeCommit = 1, `commitReturn` = **1** — the committed status handoff **settles** the non-notify observation |
| Guard | disposition remains `"containment_failed"` after settlement (containment guard survives) |

**First divergent transition:** NONE on the primary path — the committed status handoff DOES settle
the `containment_failed` observation (Path C′, `command-status-tool.ts:1189-1214`), and the
containment guard remains retained.

### S04 — reconciliation (continuation of S03)

| Boundary | Observed |
| --- | --- |
| Operation | incumbent bounded reconciliation tick (`runContainmentReconciliationTick`) with probe flipped `gone` |
| Publication | `command_job_containment_reconciled` for `jobId` |
| Result | `terminalDispositionFor(jobId)` = `undefined`; `manager.status` → `state: "cancelled"` |
| Disposition | containment requirement authoritatively resolved (no forced resolution) |

### SECONDARY — abrupt-batch arm (one bounded discriminator)

Source path: production `afterTool` stop-control contract (`AgentAfterToolResult.stop`, hook loop
`agent-runtime.ts:13802-13826`) → `applyStopControl` (`:14728-14792`) throws `ControlledStopError`
outside the executor try/catch → escapes `executePreparedTool` → rejects sequential
`executeToolCalls` → the commit loop never runs. Arm: two `command_status` calls in one scripted
response (default `toolExecution: "sequential"`), first sibling produced a result, second sibling
is stopped by the production `{stop:true}` contract. Job = the S03 `containment_failed` job.

| Boundary | Observed |
| --- | --- |
| Result produced | both executors ran; `hookCalls = [call-vcc03s-s05-a, call-vcc03s-s05-b]` |
| Batch returned | NO — `runStatus = "aborted"` (ControlledStopError) |
| Commit | COMMIT_ABSENT: `commitCallbacks = []`, `appends = 0` |
| Debt | blockers still `[jobId]` |
| Fallback | `pendingNonNotifyDeliveriesForOwner` = `[]` (no receipt) |
| Guard | `terminalDispositionFor(jobId)?.kind === "containment_failed"` retained |

**Interpretation:** the abrupt stop is a deliberate runtime-controlled stop (a safety/control path,
not a settlement refusal) and the job's containment is genuinely unresolved. Under the ACT's
standard this is truthful unresolved blocking, not a stranded-debt defect. No RED claimed; no
matched-control necessity claim promoted beyond the executed observations.

## 4. Executable gates (actual commands and results)

| Gate | Command (cwd) | Result |
| --- | --- | --- |
| New witness | `bun x vitest run src/sdk/__tests__/cancellation-observation-settlement-vcc03s.real-seam.test.ts` (`apps/vscode`) | **4/4 passed**, exit 0 |
| VCC-03R matched witness | `bun x vitest run src/sdk/__tests__/runtime-abort-commit-vcc03r.real-seam.test.ts` (`apps/vscode`, in the combined baseline run) | **1/1 passed**, exit 0 |
| Conserved VCC resource baseline + VCC-03R | `bun x vitest run` over `completion-convergence-vcc01.real-seam`, `terminal-observation-settlement-vcc02.real-seam`, `production-composition-vcc02c1.w1`, `observation-resource-conservation-vcc02c1.w2`, `dca01c1.cancelled-terminal-observation-authority`, `resource-retention-vcc03.c08-c09`, `runtime-abort-commit-vcc03r.real-seam` (`apps/vscode`) | **7 files, 39/39 passed**, exit 0 (38 baseline + VCC-03R) |
| VCC-04A correspondence | `bun x vitest run src/sdk/__tests__/resource-reclamation-kernel-vcc04a.correspondence.test.ts` (`apps/vscode`) | **6/6 passed**, exit 0 |
| Focused incumbent (containment/status/commit) | `bun x vitest run` over `containment-observation-authority-discrimination.vtk05c2/vtk05c3`, `containment-failure-c10-authority01.cfc10a01`, `terminal-await-settlement-boundary.a1` (`apps/vscode`) | **4 files, 38 passed / 3 expected fail (41)**, exit 0 |
| Repository hygiene | `bun run verify:repository-hygiene` (repo root) | **PASS** — 18264 tracked paths, 0 ephemeral root fixtures, exit 0 |
| Extension typecheck | `cd apps/vscode && bun run check-types` (runs `protos`, `tsc --noEmit`, compat, webview) | **exit 0**; `git status --short` after shows only the new witness (untracked) — no generated-file delta |

No formal-proof rerun, no mutation expansion, no full-suite claim.

## 5. Non-claims

- INCIDENT archive SHA-256 verified against the frozen witness: exact match.
- `HISTORICAL_CANCELLATION_CAUSALITY=CAPTURE_INSUFFICIENT` (unchanged).
- `LIVE_EXACT_BLOCKING_IDENTITY=STRONGLY_SUPPORTED_INFERENCE` (unchanged — no new exact live evidence).
- `HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED`.
- `DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO`.
- `A02=NOT_REPRODUCED_FOR_VCC03R_EXERCISED_PATH`.
- `A04 / A08 / A11 / A12 / K01–K06=NOT_ESTABLISHED` (only executed boundaries recorded; no
  completion-barrier decision A12 is driven).
- `FORMAL_PROOF_EXPANSION=NOT_EXECUTED`; `INSTALLED_ARTIFACT / LIVE_QUALIFICATION=NOT_EXECUTED`.
- The primary hypothesis is NOT reproduced; the single permitted secondary discriminator
  (abrupt-batch arm) executed and did not establish a settlement defect beyond truthful unresolved
  containment.

## 6. Terminal account

```
ACT_ID=ACT-CLINEMM-VCC-03S-CANCELLATION-OBSERVATION-SETTLEMENT-DISCRIMINATOR-01
TERMINAL_DISPOSITION=D3 — VCC03S_SETTLEMENT_FAILURE_NOT_REPRODUCED
ENTRY_HEAD / ENTRY_TREE=01f3b2f5317d3f0998ef6e12c7795298b02403ca / ebe69c3bc7f2f2d97e4cc2f0b606de45fd51a4d6
SUBJECT_HEAD / SUBJECT_TREE=the commit carrying this witness + evidence record (see git log)
PROTECTED_STASHES_CONSERVED=YES (cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d; stash list unchanged)
PRODUCTION_SEMANTIC_DELTA=ZERO
INCIDENT_ARCHIVE_VERIFICATION=VERIFIED_SHA256_MATCH
HISTORICAL_SOURCE_COMPARISON=EXECUTED_SCOPED_DIFF (background-notify-coordinator.ts +195/-1 retention/reclamation only; other three exercised files unchanged); HISTORICAL_FIXTURE_RUN=NOT_EXECUTED
S01=COMMIT_PRESENT_SETTLED (exited)
S02=COMMIT_PRESENT_SETTLED (cancelled, clean containment)
S03=COMMIT_PRESENT_SETTLED via Path C′ (containment_failed observation settled; containment guard retained)
S04=RECONCILED (command_job_containment_reconciled → disposition retired, state cancelled)
SECONDARY_DISCRIMINATOR=ABRUPT_BATCH_ARM_EXECUTED — COMMIT_ABSENT; containment_failed job fallback [] ⇒ truthful unresolved containment, not a RED
EXACT_FIXTURE_IDENTITY_JOIN=jobId (runtime command id) + owner (synthetic-vcc03s-session, synthetic-vcc03s-task) + invocation/deferral root call-vcc03s-s01/s02/s03 + secondary call-vcc03s-s05-a/s05-b
PROTECTION_PREREQUISITES=terminalPostconditionProbe injected (controlled external fault) in S03/S04 & secondary; real classifier and policy executed
RECEIPT_PRODUCTION=real recordTerminalReceiptFromLifecycle via manager onCommandJobLifecycle; S01/S02 receipt=1; S03/secondary receipt=0
COMMIT_OBSERVATION=onToolResultCommitted fired once per arm; S01–S03 commitReturn=1; secondary commitCallbacks=[] appends=0
SETTLEMENT_DECISION=S01/S02/S03 consumed non-notify observation (blockers []); containment guard retained only S03
FALLBACK_ELIGIBILITY=S03/secondary pendingNonNotifyDeliveriesForOwner=[] (no receipt); S01/S02 receipt present
FIRST_FAILED_OR_UNAVAILABLE_TRANSITION=NONE on primary; secondary: applyStopControl throws ControlledStopError after sibling result → executeToolCalls rejects → commit loop not reached
CAUSAL_DISCRIMINATOR=primary: none required (not reproduced); secondary: controlled stop after produced result yields COMMIT_ABSENT with truthful unresolved containment
HISTORICAL_CANCELLATION_CAUSALITY=CAPTURE_INSUFFICIENT
LIVE_EXACT_BLOCKING_IDENTITY=STRONGLY_SUPPORTED_INFERENCE
HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED
DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO
A02=NOT_REPRODUCED_FOR_VCC03R_EXERCISED_PATH
A04 / A08 / A11 / A12 / K01-K06=NOT_ESTABLISHED
FORMAL_PROOF_EXPANSION=NOT_EXECUTED
INSTALLED_ARTIFACT / LIVE_QUALIFICATION=NOT_EXECUTED
GATES=new witness 4/4; VCC-03R 1/1; baseline 39/39 (7 files); VCC-04A 6/6; focused incumbent 38 pass/3 expected fail; repository-hygiene PASS; extension check-types exit 0
REOPEN_CONDITION=reopen if (a) production wiring changes so `command_status` Path C′ no longer drains / `commitDeferredCanonicalObservations` refuses the containment_failed observation; (b) the production session-host abort path (`discardDeferredCanonicalObservationsForOwner`) is shown to discard a deferred observation before commit on a reachable cancellation; (c) a live capture shows a commit callback invoked with an error or state mismatch for a containment_failed observation. VCC-04B and VCC-05 remain HOLD; VCC-04A correspondence residue remains separate.
```
