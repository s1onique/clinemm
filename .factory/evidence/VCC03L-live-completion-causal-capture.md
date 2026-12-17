# ACT-CLINEMM-VCC-03L — Live completion causal capture

```text
ACT_ID=ACT-CLINEMM-VCC-03L-LIVE-COMPLETION-CAUSAL-CAPTURE-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID=VCC-03L
PRIMARY_PURPOSE=EVIDENCE_ACQUISITION
TERMINAL_DISPOSITION=D2 VCC03L_CAPTURE_SOURCE_QUALIFIED_OPERATOR_PENDING
PRODUCTION_SEMANTIC_DELTA=ZERO
DIAGNOSTIC_SOURCE_DELTA=NONE
```

## 0. W0 — reconcile (executed)

| Check | Result |
|---|---|
| Branch | `main` |
| `ENTRY_HEAD` | `60cfe14bd6274462df619c50d87e9fd2f14a17c9` |
| `ENTRY_TREE` | `5295a994c8ea805478930d648ace7b3473fcb823` |
| `git status --short` | empty — no unexpected tracked dirt |
| Predecessor | `HEAD` is the accepted predecessor; `git merge-base --is-ancestor` → `ANCESTOR_OK`; `git diff --stat` empty (zero intervening commits) |
| Protected stashes | `stash@{0}` `cb839fdfc7e47df720c924c98b9ec6a744b0226d` ("daf01-wip"), `stash@{1}` `7e501263a5a52a1793458e4d273ab29f9622461d` ("WIP on main: b2bf0c6c1 …") — present by identity before and after; no pop/apply/drop/reset/push |
| Bun | `$HOME/.bun/bin/bun` — 1.4.4 (repo declares 1.4.2; discrepancy recorded, no upgrade) |
| Node | `/opt/homebrew/bin/node` — v26.0.0 (repo declares >=22) |
| Vitest | `apps/vscode`: `bun x vitest run --config vitest.config.ts` (vitest 4.1.10); `PATH` requires `$HOME/.bun/bin:/opt/homebrew/bin` |
| Frozen incident archive | `/Volumes/UserData/Users/chistyakov/Downloads/clinemm-incident-manual-incident-mxqe9rhx-1-96uosr.zip`, `shasum -a 256` = `a82159be35e01a05044eee4fcbbecaa9b1dd9e8bf1de02972a314915a66684cd` — matches the frozen witness; not re-interpreted. No raw logs committed. |

Baseline (pre-edit) witness run: `cancellation-observation-settlement-vcc03s.real-seam.test.ts` 4/4 pass.

## 1. S06 — reconciliation through the actual coordinator (executed)

Witness: `apps/vscode/src/sdk/__tests__/cancellation-observation-settlement-vcc03s.real-seam.test.ts`
(existing abrupt-batch arm extended through reconciliation; one file, existing fixture and helpers).

Evidence class: `REAL_PRODUCTION_SEAM_WITH_CONTROLLED_EXTERNAL_FAULT`. Real
`createVscodeRunCommandsTool` launch, real `CommandJobManager` + real local subprocess,
real containment classifier, `BackgroundNotifyCoordinator` with the real lifecycle producer
`recordTerminalReceiptFromLifecycle`, real `createCommandStatusTool` (`deferCanonicalObservationSettlement: true`),
real `AgentRuntime` run/commit loop + real `onToolResultCommitted` → `commitDeferredCanonicalObservations`.
The external fault is the mutable `terminalPostconditionProbe` verdict (`alive`→`gone`) — a
controlled external fault at the incumbent postcondition seam, NOT a live OS containment failure.
The model is a deterministic scripted stimulus. Test-local owner fallback is recorded explicitly:
the harness supplies `ownerSessionId/ownerTaskId` fallback in the lifecycle sink — fixture-supplied
attribution, not production attribution.

S06 sequence, SAME exact job (`jobId`) throughout:

| Step | Observation |
|---|---|
| S05 precondition | RUNNING registration at the owned non-notify debt (`blockers == [jobId]`); cancel → `command_job_containment_failed`; both batch executors invoked (`hookCalls [callA, callB]`); production `afterTool` stop-control `{ stop: true }` → runtime `aborted`; 0 `onToolResultCommitted` callbacks; 0 transcript appends; deferred canonical roots recorded by both executors remain pending (count 2); non-notify terminal observation debt 1; terminal receipts 0; containment disposition `containment_failed` |
| S06.2 authentic reconciliation | probe flips `alive`→`gone`; incumbent reconciliation emits the real `command_job_containment_reconciled` event; manager snapshot state `cancelled`; coordinator `terminalDispositionFor(jobId)` becomes `undefined` (containment requirement retired); **debt still `[jobId]`** (`nonNotifyTerminalObservationCount == 1`); terminal receipts still 0; HOJO fallback still ineligible (`pendingNonNotifyDeliveriesForOwner == []`); deferred roots still 2. Containment retirement is NOT equated with observation settlement. |
| S06.3 HOJO eligibility | NOT ELIGIBLE — no compact terminal receipt exists for the job (reconciliation does not produce one). Delivery dispatch NOT_EXECUTED. |
| S06.4 later legitimate canonical status request | One `command_status` invocation through the real `AgentRuntime` with the same owner: result state `cancelled`, deferred count before commit 3, one commit callback for the invocation, commit applied 1, one transcript append, then blockers `[]`, observation debt 0. |

Strengthened S03/S04 assertions (independent of the containment guard): after the S03 guarded
settlement, `blockers == []`, non-notify debt 0, receipts 0, `pendingNonNotifyDeliveriesForOwner == []`,
deferred count 0, while the containment guard (`terminalDispositionFor(jobId).kind === "containment_failed"`)
survives; after S04 reconciliation the disposition is retired, receipts remain 0, debt stays 0.

```text
S06=ORDINARY_RECOVERY_DEMONSTRATED (NOT_REPRODUCED as a liveness RED)
S06_EXACT_IDENTITY=the same launched jobId across all four steps (single fixture, single job)
CAUSAL_DISCRIMINATOR=reconciliation retires containment only; a later legitimate canonical status
  observation (same owner) commits and settles the observation debt.
```

Not a liveness RED (a later legitimate canonical status request reached the same owner's outstanding
obligation and settled it). Not a safety RED (debt erased only by an authorised settlement: commit
applied 1 with the matched invocation). Limitation: a test-wired status invocation is NOT proof of
post-TWL / host-owned recovery reachability; that remains for operator live capture.

## 2. W1 — capture reuse inventory (EAC-11 on current source)

EAC-11 terminal-observation causal capture is PRESENT and reachable on current source
(commits `21469b005` W2 wiring, `d5d7ae0be` EAC-11-C1 W1–W4, `97ceec1a` EAC-11 qualification).

| Aspect | Finding |
|---|---|
| Activation | `applyBackgroundJobLivenessAuthorityDiagnosticProfile(isDogfoodRuntime(process.env))` called once from `apps/vscode/src/extension.ts:643`; `isDogfoodRuntime` = `CLINEMM_RUNTIME_PROFILE === "dogfood"` (launcher-owned marker). No new env var. Default off in public profile. |
| Producer seam | `SdkController.ts:2419` `recordNotifyDecision` → `captureTerminalObservationPublication` (EAC-11-C1 shared adapter); coordinator `captureTerminalObservationDiagnostic` (`background-notify-coordinator.ts:70`) called at registration/release/commit/settlement boundaries; `captureBackgroundJobLivenessAuthorityRecord` in `command-job-manager.ts` and `vscode-run-commands-tool.ts`. |
| Schema | BJLA ring record union (`background-job-liveness-authority.ts:130`): `terminal_observation_publication` (jobId, decisionClass allowlist, ownerRelation, executionEpoch, heldCount, activeNotifyCount), `terminal_observation_deferred` (phase `registered`/`released_owner_change`/`released_bounded_eviction`/`released_owner_discard`, invocationId, jobId, owner, resolution, affectedCount), `terminal_observation_commitment` (phase `no_pending`/`rejected_error`/`rejected_tool_mismatch`/`rejected_result_mismatch`/`settled`, invocationId, jobId, owner, settlementOutcome, resolution, heldAtCommitmentBoundary, reevaluationMembership). |
| Export | `evidence-background-job-liveness.jsonl` is a FIXED member in `EXPORT_ARCHIVE_PATHS` (`automatic-incident-export.ts:124`); inventory entry `background_job_liveness_authority` (`incident-evidence-inventory.ts:1826,2579`) reports `armed`, `recordCount`, `selected`, `excludedCount`, `evictedRecordCount`, `identityScope: TASK_SCOPED`; `BJLA_KEYS` allowlist (`:1655`) carries the join fields; raw `reason` deliberately excluded. |
| Loss counters | `getBackgroundJobLivenessAuthorityRingEvictedRecordCount()` reported per source as `evictedRecordCount`; bounded ring FIFO. Read this before interpreting any absence. |
| Removal contract | EAC-11 W6: remove at first of (causal evidence acquired & cause isolated) / (capture insufficient) / (successor evidence supersedes). Not default-on in release profile. |

Gaps found against the VCC-03L chain (recorded honestly, NOT fixed here):
- HOJO pending-delivery lifecycle (eligibility, claim, dispatch, acknowledgement/release) has no
  BJLA record — GAP / UNOBSERVABLE_FROM_TRACE.
- reconciliation transition detail (restored class, attempt, osErrorCode) is visible only as
  `job_lifecycle_event_published` eventName `command_job_containment_reconciled` plus the separate
  reconciliation-diagnostic stage records carried in the incident timeline — PARTIAL.
- runtime-side tool-result append / callback invocation count is not separately captured (only the
  coordinator commit outcome is) — PARTIAL.
- publication records carry held/active counts, not identity sets — PARTIAL (`containment_ledger_blocking_set`
  supplies exact blocking jobIds for containment blockers only).

### 2.1 Special focus — `VscodeSessionHost.abort()` → `discardDeferredCanonicalObservationsForOwner`

Inspected source (`vscode-session-host.ts:1244-1266`): the abort `finally` calls
`backgroundNotifyCoordinator?.discardDeferredCanonicalObservationsForOwner({ sessionId })` AFTER
`await this.inner.abort(sessionId, reason)` resolves. The commit callback
(`vscode-session-host.ts:1096-1101`, `onToolResultCommitted` → `commitDeferredCanonicalObservations`)
is installed on the same session runtime. Hypothesis (NO ordering change was made):
- If the runtime's abort commits first, `commitDeferredCanonicalObservations` deletes the pending
  entry (`terminal_observation_commitment` phase `settled`); the later `finally` discard finds
  nothing for that invocation (no record, no double effect).
- If the discard runs before the commit, a later commit sees no pending entry: returns 0 and emits
  `terminal_observation_commitment` phase `no_pending` (callback fires with an already-discarded
  entry). The non-notify observation debt persists because the discard releases WITHOUT settlement;
  a recovery route stays authorised (a later legitimate canonical status with the same owner settles
  it — demonstrated in the S06.4 coordinator fixture).
- Abort ordering was NOT modified. VCC-03R used `AgentRuntime.abort()` and a test-wired callback;
  this host path was inspected only, not driven live.

## 3. W2 — source qualification

The incumbent EAC-11 capture is reachable on the committed source and its focused tests pass
(§4). No production edit and no new diagnostic observation was added in this ACT:
`DIAGNOSTIC_SOURCE_DELTA=NONE`, `PRODUCTION_SEMANTIC_DELTA=ZERO`.

Unobserved boundaries carried forward as GAP (not fixed, not instrumented here):
HOJO delivery lifecycle; fine-grained reconciliation transition detail; runtime append/callback
count. A live capture using the incumbent export still answers the principal question on `jobId`
+ `invocationId` + containment/blocking set + settlement/commitment outcome.

## 4. Focused gates (executed)

| Gate | Command | Result |
|---|---|---|
| VCC-03S/S06 witness | `(cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/cancellation-observation-settlement-vcc03s.real-seam.test.ts)` | 4 passed / 4 |
| VCC-03R conservation | `(cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/runtime-abort-commit-vcc03r.real-seam.test.ts)` | 1 passed / 1 |
| EAC-11 capture/export | `(cd apps/vscode && bun x vitest run --config vitest.config.ts src/sdk/__tests__/terminal-observation-causal-capture.eac11.w2.test.ts src/sdk/__tests__/terminal-observation-causal-capture.eac11.q09-export.test.ts src/sdk/__tests__/terminal-observation-causal-capture.eac11c1.w2-w3.test.ts)` | 29 passed / 29 |
| Dogfood feature conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | exit 0 — 9 switches inventoried, every one enabled or explicitly excluded |
| Extension type-check | `(cd apps/vscode && bun run check-types)` | exit 0 (protos + tsc --noEmit + compat + webview) |
| Repository hygiene | `bun run verify:repository-hygiene` | exit 0 — 18266 tracked paths, 0 ephemeral root fixtures |

No full-suite rerun; no Dafny rerun (formal proof source untouched).

## 5. Shortest operator runbook (operator-owned; agent did NOT build/install/launch)

Activation — no new switch exists:
1. Dogfood identity is the launcher-owned marker `CLINEMM_RUNTIME_PROFILE=dogfood` (set by the
   operator's dogfood launcher; NOT a user-facing setting; this ACT adds no env var). At activation
   `extension.ts:643` calls `applyBackgroundJobLivenessAuthorityDiagnosticProfile(true)`, arming
   the BJLA ring. In the public profile (marker absent/any other value, fail-closed) the ring is
   off and capture is a complete no-op.
2. Build the VSIX from the exact committed source (`DOGFOOD_SOURCE_HEAD`/`TREE` below) using the
   incumbent `publish-extension` packing workflow (operator-only). Record `VSIX_PATH`, byte size,
   `shasum -a 256`, installed extension version and installed bundle hash.
3. Install and reload the dogfood extension; confirm the exported archive's `evidence-index.json`
   reports source `background_job_liveness_authority` with `armed: true`. If `armed: false`, STOP —
   the capture cannot answer the question.

Capture:
4. Run ONE ordinary bounded dogfood task/session (one task and its authentic continuations; agree
   the stop limit before starting). Capture from before target registration through barrier /
   termination (or safe stop).
5. If the completion-hold symptom appears, export the incident archive IMMEDIATELY (incumbent
   MANUAL incident export in the installed extension → the existing `clinemm-incident-*.zip`
   artifact path; no new script). Do this before reopen/retry.
6. Immediately disable diagnostics: end the dogfood session (no dogfood marker on the next launch).

Expected marker in the archive: `evidence-index.json` → `background_job_liveness_authority`
`armed: true`, and `evidence-background-job-liveness.jsonl` carrying the join
`terminal_observation_publication` → `terminal_observation_deferred` (phase `registered`,
invocationId ↔ jobId) → `terminal_observation_commitment` (phase + settlementOutcome +
heldAtCommitmentBoundary), plus `containment_failure_classified` / `containment_ledger_blocking_set`
(exact blocking jobIds) where containment is involved. Read `evictedRecordCount` BEFORE reading any
absence — if > 0 the artifact is truncated and absence must not be concluded.

Rollback: the capture is armed solely by the dogfood runtime profile; launching the public profile
disarms the ring. No state migration, no protocol change.
Diagnostic removal trigger: first of (causal isolation achieved) / (capture insufficient) /
(successor evidence supersedes). Disable immediately after the session; schedule source removal
with the next authorised source change. No instrumentation left default-on in the release profile.

Operator-supplied fields (UNBOUND at handoff — never predicted):
```text
DOGFOOD_SOURCE_HEAD=<exact committed source HEAD of this ACT delivery>
DOGFOOD_SOURCE_TREE=<its tree>
VSIX_PATH / VSIX_BYTES / VSIX_SHA256 / BUILD_RECEIPT=<operator>
INSTALLED_VERSION / INSTALLED_BUNDLE_IDENTITY / RUNTIME_INSTANCE=<operator>
DIAGNOSTIC_ACTIVATION=<operator: confirm armed: true in evidence-index.json>
LIVE_ARCHIVE_PATH / LIVE_ARCHIVE_SHA256=<operator>
```

## 6. Terminal account

```text
ACT_ID=ACT-CLINEMM-VCC-03L-LIVE-COMPLETION-CAUSAL-CAPTURE-01
TERMINAL_DISPOSITION=D2 VCC03L_CAPTURE_SOURCE_QUALIFIED_OPERATOR_PENDING
ENTRY_HEAD=60cfe14bd6274462df619c50d87e9fd2f14a17c9
ENTRY_TREE=5295a994c8ea805478930d648ace7b3473fcb823
SUBJECT_HEAD=bfa26bcd1c7b2ece6818dd4754f434f06c49687a
SUBJECT_TREE=380e5c0ffd13a78d866f1bde71dcd3cc9585b1d8
FINAL_HEAD=the commit carrying this bound record; reported in the ACT terminal account
FINAL_TREE=the tree of the commit carrying this bound record; reported in the ACT terminal account
PROTECTED_STASHES_CONSERVED=YES (cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d)
PRODUCTION_SEMANTIC_DELTA=ZERO
DIAGNOSTIC_SOURCE_DELTA=NONE
S06=ORDINARY_RECOVERY_DEMONSTRATED
S06_EXACT_IDENTITY=single launched jobId across S05 precondition → reconciliation → later canonical status
CAUSAL_DISCRIMINATOR=reconciliation retires containment only; a later legitimate same-owner canonical status commits and settles the debt
EAC11_REUSE=YES (reachable: extension.ts:643 activation, SdkController:2419 publication adapter, coordinator capture calls, evidence-background-job-liveness.jsonl export)
CAPTURE_GAPS=HOJO delivery lifecycle; reconciliation transition detail; runtime append/callback count; publication membership counts not identity sets
UNOBSERVABLE=HOJO eligibility/dispatch/ack (UNOBSERVABLE_FROM_TRACE); authoritative execution epoch (EAC-11 reports null by design)
CAPTURE_COVERAGE=publication/deferred(release phases)/commitment(settlement)/containment ledger/blocking set/observation capacity
LOSS=evictedRecordCount reported per source; no eviction observed in the focused witnesses
EXPORT_OMISSIONS=excludedCount reported per source; raw reason excluded by design
HOST_ABORT_DISCARD=inspected (vscode-session-host.ts:1244-1266 finally discard after inner.abort); hypothesis recorded, NOT modified, NOT driven live
RUNTIME_COMMIT=real AgentRuntime onToolResultCommitted → commitDeferredCanonicalObservations in the S06 fixture
SETTLEMENT=commit applied 1, matched invocation, blockers cleared to []
CONTAINMENT_RECONCILIATION=command_job_containment_reconciled (real manager reconciliation), disposition retired, receipt count 0
RECEIPT=no terminal receipt produced by reconciliation; HOJO ineligible (empty fallback)
HOJO=NOT_ELIGIBLE (no receipt backing); dispatch NOT_EXECUTED
EXACT_BARRIER_BLOCKER=jobId (non-notify terminal observation debt); containment blocker after S05 = jobId
TWL_STATE=not driven (test-wired invocation is not proof of post-TWL reachability)
DECISION=settled by later canonical status observation; no safety violation
STAGNATION=not observed in this capture; CONTINUATION_CAUSAL_JOIN=not observed in this capture
ACTUAL_COMPLETION_COMMIT_CARDINALITY=not observed in this capture (no barrier/terminal publication driven)
FIRST_FAILED_OR_UNAVAILABLE_TRANSITION=none established (S06 ordinary recovery)
RED / NECESSITY=NONE / NOT ESTABLISHED
DIAGNOSTIC_ACTIVATION=dogfood runtime profile (CLINEMM_RUNTIME_PROFILE=dogfood) via extension.ts:643; no new env var
REMOVAL_TRIGGER=first of causal isolation / capture insufficient / successor evidence supersedes; disable immediately after session
DOGFOOD_SOURCE_HEAD=bfa26bcd1c7b2ece6818dd4754f434f06c49687a
DOGFOOD_SOURCE_TREE=380e5c0ffd13a78d866f1bde71dcd3cc9585b1d8
DOGFOOD_VERSION=4.1.26
VSIX_PATH / BYTES / SHA256 / BUILD_RECEIPT=<operator-supplied; unbound>
INSTALLED_VERSION / BUNDLE_IDENTITY / RUNTIME_INSTANCE=<operator-supplied; unbound>
LIVE_ARCHIVE_PATH / SHA256 / EVIDENCE_CLASS=<not acquired in this ACT; operator-owned>
HISTORICAL_CANCELLATION_CAUSALITY=CAPTURE_INSUFFICIENT (unchanged; frozen incident hash verified)
HISTORICAL_INCIDENT_REPAIR=NOT_CLAIMED
DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NOT_ESTABLISHED
A02/A04/A08/A11/A12/K01-K06=not executed (no production seam change authorised)
FORMAL_PROOF_EXPANSION=NOT_EXECUTED
VCC05_LIVE_QUALIFICATION=NOT_EXECUTED
GATES=VCC-03S/S06 4/4, VCC-03R 1/1, EAC-11 29/29, dogfood-feature-conservation exit 0, extension check-types exit 0, repository-hygiene exit 0 (all on the committed subject; see §4)
OPERATOR_ACTION=build dogfood VSIX from the committed subject, install/reload, run one bounded dogfood session, export archive, report identities; REOPEN_CONDITION=live archive delivered in a later continuation of this ACT, or a demonstrably missing capture field that can be safely obtained
```

### Commit binding

- Subject commit (S06 witness + evidence record): `bfa26bcd1c7b2ece6818dd4754f434f06c49687a` / tree `380e5c0ffd13a78d866f1bde71dcd3cc9585b1d8`
- Final commit (this binding record): the commit that carries this line; exact HEAD/TREE reported in the ACT terminal account.



