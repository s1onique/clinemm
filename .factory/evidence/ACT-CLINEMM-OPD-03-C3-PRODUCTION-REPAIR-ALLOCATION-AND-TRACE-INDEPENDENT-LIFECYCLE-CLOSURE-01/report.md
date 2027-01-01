# ACT-CLINEMM-OPD-03-C3 — PRODUCTION REPAIR ALLOCATION AND TRACE-INDEPENDENT LIFECYCLE CLOSURE

DISPOSITION: **D2 — OPD03_C3_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL**
REPAIR=PARTIAL. No root attestation. No CURRENT claim. PUSH=NONE.

## 0. Entry custody and toolchain

| Fact | Observed value |
| --- | --- |
| Checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Entry HEAD | `01d5e9c4a8eef82cf306e23c5b09d25903a9e503` |
| Entry tree | `3931a3f11c27b797ef7df1b195ed830250e3f5ea` |
| Entry status | clean tracked status, empty stash list, single worktree, no git operation markers |
| Bun | 1.4.4 (`~/.bun/bin/bun`) |
| Node | v26.0.0 (`/opt/homebrew/bin/node`) |
| Elm | 0.19.2 (`/run/current-system/sw/bin/elm`) |
| Dafny | 4.11.0 (`/run/current-system/sw/bin/dafny`); z3 not on PATH (Dafny bundles its solver) |

## 1. Production repair allocation (entry gate)

The native session ledger contained only `root` plus the two host-owned
verification children — the C2 defect. The entry gate was satisfied by
allocating substantive work upstream of any qualification:

- `task_work_ledger(propose_breakdown)` at revision 3 -> 4 declared
  `OPD03-C3-REPAIR`, `OPD03-C3-FORMAL` (dep REPAIR), `OPD03-C3-NATIVE`
  (deps FORMAL + REPAIR).
- `task_work_ledger(select)` of `OPD03-C3-REPAIR` committed at revision 4 -> 5.

The repair item was re-selected after each quantum expiry (rev 14, 22, 33, 42,
51, 60, 69, 78, 87, 96, 103, 106, 115, 124). A quantum expiry is not
completion and not abandonment.

## 2. Decisive RED — diagnostics OFF (P0-A)

A bounded production-seam regression was added to the incumbent witness
`apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`,
reusing the REAL runtime + runtime-event adapter + message translator +
session-event coordinator + turn-state tracker, with diagnostics explicitly OFF
(`setModelBehaviorTraceEnabled(false)` + `_resetModelBehaviorTrace()`).

OBSERVED RED (raw):

```
writes: [{"phase":"resumable","writerId":"session-event-turn-complete-interrupted-resumable"}]
retained snapshots: 0
```

An APPLIED completion dead end published the actionable `resumable` pause (the
only phase that offers a Resume Task affordance) when diagnostic tracing was
OFF. Diagnostics therefore authorised a lifecycle transition (I10/I11).

Baseline before any change: the existing C1 E01 witness PASSED with diagnostics
ON (1 passed, 5 skipped) — the harness and the ON arm are sound.

## 3. Repair delivered (two coherent commits)

### 3.1 `91e99ec12b45d7ee06e77683c5f594fb03be6f30` — W2a P0-A trace-independent applied-stop authority
(tree `603e9344c8f5d37d72846af92a91d65f7652be55`)

- `sdk/packages/shared/src/agent.ts`: closed typed `AgentAppliedStopRecord`
  (`schemaVersion: 1`, `runId`, `terminalStatus`, `applicationOutcome`,
  `abortOrigin?`, `stopAuthority?`, `stopReason?`) and
  `AgentRunResult.appliedStop?`.
- `sdk/packages/shared/src/agents/types.ts`: `AgentDoneEvent.appliedStop?`.
- `sdk/packages/agents/src/agent-runtime.ts`: capture the abort origin at the
  REQUEST boundary (all four pending-application sites plus
  `pendingAbortOrigin` in `abort()`); capture the pending application BEFORE the
  diagnostic observation consumes it; build `result.appliedStop` at the boundary
  that ACTUALLY commits the terminal disposition
  (`applicationOutcome` = `applied` iff `status === "aborted"`).
- `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts`:
  carry `result.appliedStop` onto the translated `done` event.
- `apps/vscode/src/sdk/message-translator.ts`: strict CLOSED structural decoder
  (`schemaVersion` must be 1; `runId` non-empty; closed
  `terminalStatus`/`applicationOutcome`; optional tokens only when non-empty) and
  turn-scoped state exposed as `turnAppliedStopRecord()`.
- `apps/vscode/src/sdk/turn-abort-origin.ts`: `buildPauseAuthorityFacts` /
  `resolvePauseCauseForWriter` use the operational fact as the PRIMARY
  identity-bound evidence (admitted only when `runId === expectedOccurrence`; a
  foreign occurrence yields `none`, never a substitution).
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:
  `classifyAcceptedAppliedStop` supplies the fact; no TS classification added.

### 3.2 `03beb62ee81d9dd1abe09ff111f2bc83a1d57121` — W2a receiving route 4 of 4
(tree `ede25d829634c1df0e9bfffa98d656abb2f88757`)

The deferred-Q5 interrupted release published `resumable` unconditionally.
`DeferredContinuation` now carries `interruptionAppliedStop` (captured at
DEPOSIT, because the translator state is turn-scoped), and the release consults
the same compiled Elm authority with the marker-borne fact and occurrence.

### 3.3 GREEN

```
vitest run src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts
-> 7 passed (7)
apps/vscode `bun run check-types` -> clean (both commits, including
   tsc --noEmit, the vscode-compat project and both webview-ui projects)
```

The diagnostics-OFF witness and the E01 diagnostics-ON witness now reach the
IDENTICAL typed terminal non-success for the same operational facts.

## 4. Critical operational finding for W4 (native qualification)

SDK `dist/` artefacts are **gitignored** (`sdk/.gitignore:2`) and `@cline/agents`
has **no vitest alias** — `apps/vscode/node_modules/@cline/agents` symlinks to
`sdk/packages/agents`, whose `main` is `dist/index.js`.

The first repair attempt therefore left the OFF RED failing: the runtime/shared
source change was NOT in the executed path. After `bun run build:sdk` the change
became observable and the witness turned GREEN.

Binding consequence: any executable observation of an SDK source change requires
the pinned SDK rebuild, and the qualification subject must bind the regenerated
ignored artefacts (not just the tracked tree).

## 5. Unmet predicates (why D2, not D1)

- **I11 fault-to-pause admission NOT repaired.** The Elm integrity fault still
  returns no cause and the coordinator falls through to the `resumable` writer
  in both turn-complete routes. `TerminalOutcome.disposition` already defines
  `internal_execution_error`, but its own contract states it is *never derived
  from a diagnosis alone* — the I12 bounded owner-bound reconciliation must
  precede it. That reconciliation (durable per-occurrence attempt count, frozen
  positive deadline, dedup/cancel fencing, restore persistence) is NOT
  implemented.
- **W2b NOT EXECUTED.** Ordered finalization before terminal, durable bounded
  owner-local recovery, actual E19 Path C receipt observation/consumption. The
  C1 W3.5 enqueue-only ordering is unchanged.
- **W2c NOT EXECUTED.** Host Resume guard (reject same-occurrence resume before
  dispatch), terminal completion envelope, history restore, exhaustion.
- **W3 NOT EXECUTED.** No Dafny model, no `dafny verify` / `dafny audit`, 0/24
  semantic mutants, no compiled-oracle correspondence, no adverse controls.
- **W4 NOT EXECUTED.** No native qualification subject registration, no selected
  native campaign, no independent acceptance, no strict CURRENT.
- **E01–E26 NOT EXECUTED as a roster.** Only the E01 OFF/ON witnesses ran. E02,
  E19, E20, E22–E26 are NOT_EXECUTED.
- **Containment-failed resumable writer**
  (`session-event-turn-complete-containment-failed-resumable`) was deliberately
  CONSERVED as its own independent actionable containment authority — it was not
  blindly terminalized.
- Predecessor OPD-03 / C1 evidence bytes were NOT re-verified in this session;
  the C2 custody findings were not re-established. The historical false
  root-attestation contradiction remains a separate P0 and was not touched.

## 6. Honest evidence classification

- RED and GREEN are SYNTHETIC_REAL_PRODUCTION_SEAM executed observations
  (scripted provider transport only; real runtime, adapter, translator,
  coordinator, tracker).
- No live model behavior, no measured cost, no VSIX, no live qualification.
- The two screenshots remain REAL presentation evidence only.

## 7. Mandatory final digest (discovered values only; absent = NOT_EXECUTED)

```
OPD03_C3_DISPOSITION=D2 OPD03_C3_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL (REPAIR=PARTIAL)
PRODUCTION_REPAIR_ALLOCATION_ACTUAL_ID=OPD03-C3-REPAIR (propose_breakdown rev 3->4; select rev 4->5; re-selected through rev 134)
FIRST_DIAGNOSTIC_OFF_RED=writes [{"phase":"resumable","writerId":"session-event-turn-complete-interrupted-resumable"}]; retained snapshots 0
FIRST_REPAIR_COMMIT_GREEN=91e99ec12b45d7ee06e77683c5f594fb03be6f30
TRACE_INDEPENDENT_APPLIED_STOP_PRODUCER_TRANSPORT_RECEIVER=AgentAppliedStopRecord built at the runtime commit boundary -> AgentRunResult.appliedStop -> run-finished result -> RuntimeEventAdapter.translateRunFinished -> done.appliedStop -> readAppliedStopRecord (strict) -> MessageTranslatorState.turnAppliedStopRecord -> buildPauseAuthorityFacts (PRIMARY identity-bound evidence) -> compiled Elm (sole decision owner)
DIAGNOSTIC_OFF_ON_PRODUCTION_EQUIVALENCE=OFF and ON reach the identical typed terminal non-success for the same operational facts; host-lifecycle 7/7
WORK_PLANE_ALLOCATION_HANDOFF_AND_FINALIZATION_OWNERSHIP=allocation sealed in this item; finalization not reached
PARENT_OPD03_AND_C1_EVIDENCE_SHA256_AND_CUSTODY=NOT_REEXECUTED this session (C2 custody findings not re-established; predecessor bytes untouched)
PARENT_ROOT_ATTESTATION_CONTRADICTION_PRESERVED=yes (untouched, separate P0)
C1_PRESERVED_CUTOVER_AND_E01_GREEN=preserved and re-run GREEN (7/7)
P0_A_B_C_CAUSAL_REDS_GREEN_ABLATION=P0-A RED reproduced and GREEN; P0-B and P0-C not started
TYPED_ELM_LIFECYCLE_DECISION_ALL_FOUR_AFFECTED_WRITERS=2 turn-complete routes (C1) + deferred-Q5 interrupted release (03beb62ee) = 3 cut over; containment-failed writer CONSERVED as actionable containment authority
TRACKER_CLOSED_PAIR_AND_TRACE_INDEPENDENT_HOST_FACTS=repaired for the operational evidence channel; fault fail-closed NOT repaired
PHASE_VOCABULARY_STRAGGLERS_AND_THREE_CONTRACT_GATES=NOT_EXECUTED
E19_ORDERED_FINALIZATION_AND_ACTUAL_RECEIPT_PATH_COUNTS=NOT_EXECUTED
REGENERATED_IGNORED_ARTIFACT_BINDINGS_STALE_REJECTION=NOT_EXECUTED (but SDK dist rebuild REQUIRED for any observable SDK change)
ENTRY_ROOT_ORIGIN_BRANCH_HEAD_TREE=main / git@github.com:s1onique/clinemm.git / HEAD 01d5e9c4a8eef82cf306e23c5b09d25903a9e503 / tree 3931a3f11c27b797ef7df1b195ed830250e3f5ea
FRESH_NATIVE_LEDGER_DECOMPOSITION_OWNERSHIP_AND_SETTLEMENT=OPD03-C3-REPAIR/FORMAL/NATIVE declared; REPAIR selected and owned; no settlement attempted
TOOLCHAIN_EFFECTIVE=Bun 1.4.4 / Node v26.0.0 / Elm 0.19.2 / Dafny 4.11.0 (z3 not on PATH; Dafny bundles its solver)
PAUSE_WRITER_CAUSE_FAULT_ACTIONABILITY_CENSUS=partial (four receiving routes identified); full E26 census NOT_EXECUTED
OWNER_LOCAL_RECONCILIATION_BUDGET_DEADLINE_DURABILITY=NOT_EXECUTED
RECOVERY_EXHAUSTION_TERMINAL_FAILURE_FENCE_CONTAINMENT_RESIDUAL=NOT_EXECUTED
PRIMARY_STATUS_AND_HOST_RESUME_ACTIONABILITY=NOT_EXECUTED
ELM_DECISION_OWNER_ARTIFACT_HASH_AND_RECEIVING_CUTOVER=Elm retained as sole decision owner; artifact hash not re-verified this session
E01_E26_EXECUTED_PASSED_FAILED_SKIPPED=2 executed / passed (E01 ON, E01 OFF); 24 NOT_EXECUTED
AFFECTED_INCUMBENT_SUITE_RESULTS=task-work-ledger.completion-hold-dead-end05.host-lifecycle 7/7 passed; apps/vscode check-types clean
DAFNY_VERIFY_TRANSITIVE_CLOSURE_RESULTS=NOT_EXECUTED
DAFNY_AUDIT_TRANSITIVE_CLOSURE_RESULTS=NOT_EXECUTED
M01_M24_SEMANTIC_REJECTION_RESULTS_AND_EXACT_RESTORE=0/24 NOT_EXECUTED
COMPILED_ORACLE_PRODUCTION_BRIDGE_HOST_CORRESPONDENCE_COUNTS=NOT_EXECUTED
STRICT_COMPARATOR_NEGATIVE_CONTROL_RESULTS=NOT_EXECUTED
UNRESOLVED_DIVERGENCES=none recorded (no correspondence campaign run)
OPD03_NATIVE_TYPED_SUBJECT_SCOPE_AND_BOUND_INPUTS=NOT_EXECUTED
SELECTED_NATIVE_EXECUTION_EXIT_AND_RECEIPT_IDENTITY=NOT_EXECUTED
INDEPENDENT_ACCEPTANCE_AND_STRICT_CURRENT_EVALUATED_HEAD_TREE_EXIT=NOT_EXECUTED
AFFECTED_PREDECESSOR_CQ_APPLICABILITY=unknown (not re-qualified); predecessor receipts preserved untouched
ELM_INTEGRITY_LINT_HYGIENE_TYPECHECK_HOST_VERDICTS=check-types clean on both commits; elm-policy-kernels/hygiene/contract gates NOT_EXECUTED
QUALIFYING_HEAD_TREE_FINAL_HEAD_TREE_COMMITS_AND_CLEAN_STATUS=03beb62ee81d9dd1abe09ff111f2bc83a1d57121 tree ede25d829634c1df0e9bfffa98d656abb2f88757; 91e99ec12b45d7ee06e77683c5f594fb03be6f30 tree 603e9344c8f5d37d72846af92a91d65f7652be55
EVIDENCE_REPORT_MANIFEST_SHA256=see SHA256SUMS in this directory
REAL_PRODUCTION_REPAIR_DELTA_AND_SCOPE_CONSERVATION=8 files + coordinator deferred-Q5 route; TWL/scheduler/policy untouched
TWL_POLICY_DELTA=NONE
DEDICATED_TESTBED=NONE
VSIX_ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
PUSH=NONE
EXACT_REOPEN_CONDITIONS=implement I11 fault fail-closed together with the I12 bounded owner-bound reconciliation (durable per-occurrence attempt count, frozen positive deadline, dedup + cancel fencing, restore persistence); then W2b ordered finalization with actual E19 Path C receipt observation and consumption; then W2c host Resume guard + terminal completion envelope + history restore + exhaustion; then W3 versioned Dafny model with fresh verify and audit + 24/24 semantic mutants with exact restore + compiled-oracle correspondence with the mandatory adverse controls; then W4 native qualification subject binding the regenerated gitignored SDK dist artefacts + selected native campaign + independent acceptance + strict CURRENT on the evaluated HEAD/tree; then the E01-E26 roster on the C3 subject.
```




---

## SESSION ADDENDUM 2 — I11/I12 + runtime_hook applied-stop carrier + I08 durable budget

Disposition is UNCHANGED: **D2 PARTIAL**. No root attestation. No CURRENT claim.

### Commits added after the first seal

| Commit | Tree | Subject |
| --- | --- | --- |
| `47b4bf4a0c38e0d23970e13944c4e754319713ec` | `8ae9537b712dbf5b8d32b1a00b244b594345f813` | I11 fault fail-closed + I12 bounded owner-bound reconciliation; runtime_hook applied-stop carrier |
| `cf0dec420fc04f03a34c11ff9585c92b9452d544` | `62be2593554da16c46f7a6e9affd17f9033186c8` | I08/I12 durable bounded reconciliation budget |

Custody at this seal: branch `main`, `git status --short` empty, `git stash list` empty, PUSH=NONE.

### W2a continuation — the PRODUCER-FIX vs HONEST-FAULT decision (resolved: PRODUCER FIX)

W3.2 (`CLINEMM_TWL_CONTROL_PLANE_BOUND=1` exhaustion) produced the compiled-Elm
integrity fault `NoMatchingAppliedTerminal`. The cause was established at the
ACTUAL producer seam, not inferred:

- `applyStopControl` (`sdk/packages/agents/src/agent-runtime.ts`) established a
  pending applied-stop application ONLY for `terminal_authority`,
  `bounded_recovery_latch`, `observation_capacity` and `completion_gate`.
- A hook stop (`beforeRun`/`beforeModel` `stop: true` — the TWL control-plane
  bound, the work-plane admission denial, the host completion-gate hook)
  terminates the run with the SAME committed `aborted` status at the SAME
  run-loop terminal boundary, but recorded NO pending application, so
  `result.appliedStop` was never built, the host received NO evidence, and the
  kernel returned the fault for a stop that was really applied.
- The kernel's own CLOSED branch
  `(runtime_controlled_stop, runtime_hook, reason) -> decideRuntimeHook`
  (`apps/vscode/elm/pause-authority/src/Policy.elm`) already maps
  `twl_control_plane_bound_exhausted` → `Caused TwlControlPlaneBoundExhausted`;
  it was DEAD CODE because the producer never emitted the fact.

FIX: the `runtime_hook` authority now establishes the same pending application,
carrying stop authority + typed reason and attributing NO stagnation terminal
evaluation (TEL-06 conserved). No witness expectation was weakened or superseded
— the witnesses were corrected by repairing production.

### I11 / I12 (coordinator)

- New exported closed type `AcceptedAppliedStopDecision` =
  `caused{cause}` | `fault{fault, reconciliation:"pending"|"no_owner"|"exhausted"}`
  | `unresolved`.
- `classifyAcceptedAppliedStop` returns that typed decision. On an integrity
  fault it performs the I12 bounded reconciliation: no accepted occurrence →
  `no_owner` (caller rejects as NO-OP: no pause, no terminal, no owner
  mutation); occurrence present → the occurrence is COUNTED BEFORE the re-read,
  and the decision is re-run exactly once; still a fault → `exhausted`.
- `evaluateAcceptedAppliedStop` is the read-only evaluation the reconciliation
  re-runs (integrity fault → typed fault; no resolution → unresolved; a
  bridge/kernel throw → fault `KernelExecutionFailure`, fail-closed).
- All THREE affected receiving routes wired (turn-complete interrupted route;
  deferred-Q5 release; straggler guard): `no_owner` → no-op;
  `caused == completion_hold_dead_end` OR `fault == exhausted` →
  `terminal_non_success` with disposition `blocked` (dead end) or
  `internal_execution_error` (exhausted reconciliation, `cause` = exact fault
  code); otherwise unchanged incumbent `resumable`.

### I08 durability

The reconciliation budget was an in-process `Set<string>`, which a refresh,
history restore or host restart would have reset (I08 forbids exactly that). It
now lives in the incumbent file-backed global state through the new bounded key
`clineLifecycleReconciliationAttempts` (most recent 100 accepted occurrence
identities), written BEFORE the re-read through the `stateManager` seam the
coordinator already receives. The in-process set remains ONLY as the stated
fallback for a host that supplies no StateManager; an unreadable durable budget
degrades to it and never to a fresh budget; a persistence failure never grants a
second attempt. The state key triggered the incumbent
`scripts/generate-state-proto.mjs` regeneration of
`apps/vscode/proto/cline/state.proto`.

### Observed verification (this session only)

- `apps/vscode`: `bun run check-types` → exit 0 clean (protos regenerated).
- `apps/vscode`: `task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`
  → **7 passed / 7** (was 6 passed / 1 failed before the producer fix).
- Note: SDK `dist/` is gitignored; `bun run build:sdk` is REQUIRED before any
  executable observation of an SDK source change (the first attempt was
  invisible to the test until rebuilt).
- Pre-existing unrelated failures in the full unit sweep (StateManager,
  myc-prime-automation AF-RED-04, vp03 operator-pack, vp03c3 startup
  authorization, McpHub.callTool) do not reference the coordinator decision
  path; they were NOT repaired here.

### Still NOT executed (unchanged obligations)

W2b ordered finalization with actual owner-bound Path C receipt consumption
(E19) — C1 W3.5 still enqueues and asserts terminal before `notifyAgentTurnDone`
with a held synthetic job id; W2c host Resume guard, terminal completion
envelope, history restore, exhaustion reporting; W3 versioned OPD-03 Dafny model
proving I01–I12 with fresh `dafny verify` + `dafny audit` and 24/24 semantic
mutants M01–M24 with exact restore plus compiled-oracle↔production-bridge
correspondence and all adverse comparator controls; W4 native qualification
(pinned Elm regeneration with loaded-artifact binding, `verify:repository-hygiene`,
`check:elm-policy-kernels`, the three contract verifiers, native subject
registration/execution, independent acceptance, strict CURRENT, sealed
report/manifest). E01–E26 roster: 24 rows remain NOT_EXECUTED.

EXACT_REOPEN_CONDITIONS=unchanged from the digest above, with the I11/I12 and
I08 durable-budget obligations now DELIVERED (pending W2b/W2c/W3/W4).

---

# SESSION 3 ADDENDUM — W2b ordered finalization + E19 genuine receipt, W2c host guard / deterministic envelope / durable budget witness

DISPOSITION UNCHANGED: **D2 — OPD03_C3_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_RESIDUAL**.
REPAIR=PARTIAL. No root attestation. No CURRENT claim. PUSH=NONE. Local commits only.

## S3.0 Commits delivered this session (all verified before commit)

| Commit | Tree | Subject |
| --- | --- | --- |
| `926413f20` | `92dae2a9a9c5ea9e817fc9224e223c45577efda6` | W2b ordered finalization — nonterminal `finalizing` before the terminal commit |
| `f16cc3ccc` | `77f5b4abc991da55296571c0ad83d90ced7d16e4` | W2b witness: lawful terminal AFTER actual bound consumption |
| `1d534e6b1` | `e693c2bf6043c659d08a3471ada345ae96ea1439` | W2b/E19: genuine retained owner receipt through the real Path C producer and consumer |
| `aea5d23f4` | `9de18025af4517488e1b33fab8b9192b777755d6` | W2c: durable terminal disposition + HOST Resume guard |
| `11957d467` | `9f64c2a8f004e5b2ecca554cc0fe9390b39a2c41` | W2c: deterministic plain-language terminal completion envelope (report-once) |
| `a635e8e4e` | `94482a5c179b222b80070c29cf2f0da20822f457` | W2c: deterministic terminal envelope at the deferred-Q5 release route |
| `ce0a127e3` | `29e37f2e41cd9106cf01a37905c8bea9884c26e6` | W2c: durable monotone reconciliation budget witness (E22/E24) |

## S3.1 W2b — ordered finalization (I12, E19)

A new NONTERMINAL phase `finalizing` ("Finalizing results…") was added and wired
consistently across the phase vocabulary: the shared `TurnPhase` union, the
coordinator phase contract (vocabulary + writer
`session-event-turn-complete-finalizing` + projection authority `["host"]`), the
writer-provenance union, the task-header label (plain language — never Working,
never Paused), and the webview button configuration + phase switch (no Resume,
no false success).

The divert is applied at BOTH terminal-commit routes the witnesses traverse (the
accepted-controlled-non-success fence and the straggler guard): when an eligible
held owner result exists AND an incumbent authorized continuation can really
consume it AND a session exists, the coordinator publishes `finalizing` and
dispatches the incumbent bounded coalesced continuation instead of committing
`terminal_non_success`. No new continuation authority was granted.

RED → GREEN noted honestly: the W2b RED initially did NOT flip, because the
divert had been applied only to the accepted-controlled-non-success fence route
while the witness traverses the straggler-guard route. Applying the identical
divert there flipped the RED and surfaced W3.5's superseded expectation.

W3.5 was SUPERSEDED HONESTLY: it pinned the C1 enqueue-only order (terminal
committed before the retained result was ever observed). It now pins the
corrected order (nonterminal finalizing before the terminal commit) while KEEPING
the no-false-success, no-actionable-pause and exact-held-identity assertions.

A complementary witness pins the SECOND half: once the retained owner result IS
consumed (the production seam itself reporting zero unconsumed owner results —
the same owner-scoped observation the coordinator reads, never a synthetic
consumed bit), the next terminal event commits the LAWFUL terminal non-success —
no permanent finalizing spinner (I09/I12).

## S3.2 E19 — the GENUINE Path C receipt

E19's retained obligation is now a GENUINE receipt, not a fabricated array:

- recorded by the REAL `BackgroundNotifyCoordinator`
  (`recordNonNotifyTerminalObservation` + `recordTerminalReceipt`) with the real
  owner triple `(sessionId, taskId)`;
- the coordinator's `getUnconsumedOwnedTerminalResultCount` /
  `getUnconsumedOwnedTerminalJobIds` providers DELEGATE to that real coordinator
  (owner-scoped) — never fabricated numbers;
- the finalization dispatch carries the GENUINE held jobId (a bounded wait is
  used because the production dispatch consults the compiled
  completion-continuation-control kernel before handing the held facts to the
  host — the witness's first run failed exactly there);
- the release to the lawful terminal is the REAL Path C consumer
  `consumeTerminalReceipt(...)` → `{kind:"resolved"}`, after which the
  owner-scoped unconsumed count is 0. No synthetic consumed bit; no rerun of the
  original command.

Order pinned on genuine bytes: receipt retained ⇒ nonterminal finalizing +
genuine-identity dispatch ⇒ real Path C consumption ⇒ lawful
`terminal_non_success`. Absent throughout: `resumable`, `completed`,
`awaiting_followup`.

## S3.3 W2c — durable terminal disposition + HOST Resume guard (I07/I08, E12)

The committed turn phase is process-local, so a host Resume after a restart /
history reopen could not consult it and would LAUNCH a new execution quantum for
an occurrence whose lifecycle is already TERMINAL.

- `HistoryItem` gains an OPTIONAL typed durable `terminalDisposition`
  (`PersistedTerminalDisposition`: kind / disposition / cause / occurrence /
  recordedAt) mirroring the live `TerminalOutcome` commit — never a lossy label.
  Documented that its ABSENCE means "no OPD-03 terminal non-success recorded" and
  MUST NOT be inferred from.
- `SdkController.persistTerminalDisposition` writes it at the ACTUAL
  `terminal_non_success` commit (the `setTurnPhase` option, same mutation as the
  phase) — fire-and-forget AND REPORTED: a failing disk never blocks the
  lifecycle commit and never masquerades as a successful persist.
- `SdkTaskStartCoordinator.reinitExistingTaskFromId` REJECTS a same-occurrence
  resume BEFORE the operation token and BEFORE `clearTaskForOperation`: observed
  no `clearTaskForOperation`, no session-config build, no temp session host, no
  message load, no `startNewSession`.
- NARROW BY CONSTRUCTION: lawful success, a genuinely actionable pause and legacy
  records carry no disposition and keep incumbent resume semantics — asserted by
  the positive control (`clearTaskForOperation > 0` AND `startNewSession > 0`).

New witness file: `apps/vscode/src/sdk/__tests__/opd03-c3-w2c.host-resume-guard.test.ts`
(EVIDENCE CLASS SYNTHETIC_REAL_PRODUCTION_SEAM; real resume entry point, controlled
history record).

## S3.4 W2c — deterministic plain-language terminal completion envelope (I06, E02)

With an applied completion dead end and NO final model completion report, the
host publishes an AUTHORITATIVE, CONCISE, PLAIN-LANGUAGE statement that the task
finished WITHOUT completing — composed deterministically by the host (no model
re-entry), never a success card, never a raw diagnosis.

- report-once keyed by the accepted occurrence identity (bounded identity set,
  cap 100, oldest-evicted), emitted through the REAL presentation channel
  `messages.appendAndEmit` as a `say:"info"` row;
- plain language only: no internal enum, no cause token, no run identity, no raw
  exception (I11 keeps those diagnostic-only);
- wired at ALL THREE reachable `terminal_non_success` writers: the
  accepted-controlled-non-success fence, the straggler guard, and (with a minimal
  session-scoped carrier, since that delegated route has no originating session
  event) the deferred-Q5 release route.

RED → GREEN noted honestly: the envelope first did NOT appear on the E02 route
because the witness traverses the straggler-guard commit, not the route first
wired; wiring the same call there flipped E02 GREEN.

## S3.5 W2c — durable monotone reconciliation budget witness (I12/I08, E22/E24)

The bounded owner-bound reconciliation budget landed in `cf0dec42` with NO
executable witness. One now exists over the REAL coordinator and the REAL durable
seam (`clineLifecycleReconciliationAttempts`):

- the applied-stop fact is REMOVED from the REAL runtime events, so the accepted
  occurrence (the runtime's own `runId` on `done`) is preserved while the applied
  evidence is genuinely absent — the exact integrity-fault condition;
- the attempt is counted BEFORE the re-read into the DURABLE budget (asserted:
  one identity, one write);
- exhaustion commits the honest terminal `internal_execution_error` (never the
  actionable pause) and presents the truthful envelope;
- a RESTART (a brand-new coordinator over the SAME durable budget) does NOT reset
  the budget: no second attempt, same terminal failure, no `resumable`.

IMPORTANT DISCOVERY conserved as method: after the `runtime_hook` applied-stop
carrier fix (`47b4bf4a0`), the diagnostics-OFF E01 path now yields `caused` (not
a fault), so a FAULT-state witness must strip the applied-stop fact rather than
merely disable tracing.

## S3.6 Observed verification (this session only)

- `apps/vscode`: `task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`
  → **12 passed / 12** (was 7/7 at the start of the session; the five added
  witnesses are: W2b RED → GREEN, W2b consumption complement, E19 genuine
  receipt, E02 deterministic envelope, E22/E24 durable budget).
- `apps/vscode`: `opd03-c3-w2c.host-resume-guard.test.ts` → **2 passed / 2**
  (E12 rejection + conserved lawful resume).
- `apps/vscode`: `bunx tsc --noEmit -p tsconfig.json` → clean after each commit.
- Working tree clean after every commit; `PUSH=NONE`.

## S3.7 Still NOT executed (unchanged obligations — exact unmet predicates)

W2c remainder: history-restore of the typed disposition (E13), legacy
insufficient-evidence restore (E14), rendered header/action-panel non-leak
(E11/E24/M24), the complete reachable pause-writer admission census (E26), E12
for the deferred-Q5 route. W3: versioned OPD-03 Dafny model proving I01–I12 +
fresh `dafny verify` + `dafny audit` + 24/24 semantic mutants M01–M24 with exact
restore + compiled-oracle↔production-bridge strict correspondence + adverse
comparator controls. W4: pinned Elm regeneration with loaded-artifact binding,
`verify:repository-hygiene`, `check:elm-policy-kernels`, `check-types`, the three
contract verifiers, native subject registration/execution, independent
acceptance, strict `freshness-status.ts --strict --require <subject>` CURRENT,
sealed report/manifest. E01–E26 roster: most rows remain NOT_EXECUTED (this
session executed E02, E12, E19, E22/E24 subcases at the coordinator boundary).

EXACT_REOPEN_CONDITIONS = the W2c remainder, W3 formal/mutation/correspondence
and W4 native qualification predicates above; each is a concrete, bounded,
reopenable obligation with no external blocker.

## S3.8 P1 DEFECT FOUND AND REPAIRED — the tenth phase was not projected

Running the W4 contract gate early (rather than at the end) caught a REAL
regression that my own W2b `finalizing` phase had introduced:

`bun run verify:turn-phase-contract` EXITED 1 on HEAD `102ed089c`:
`eligible claims: 14; PASS: 13; FAILED: 1`. The failing claim was T-09
(PROJECTION). Root cause — a genuine PRODUCTION presentation defect, not merely
a stale count: the webview projection `stateLabel` in
`apps/vscode/webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers.ts`
had NO `case "finalizing"`, so it fell through to `default` and returned
`{label: "Unknown", glyph: "?", live: false}`. The PRIMARY HEADER would have
presented "Unknown" while ordered finalization was genuinely in flight (I06/I12
presentation failure). The host label map
`src/shared/task-header-state-label.ts` already mapped
`finalizing → "Finalizing results…"`; the webview switch did not.

A second, distinct cause surfaced only after the first was fixed: with the
witness title corrected to "ten phases", the verifier reported T-09 as
UNVERIFIED and the gate still exited 1, because the verifier's own witness
registry (`scripts/verify-turn-phase-contract.ts:86`) matches witness case names
by SUFFIX and still carried the old title. The registry is the contract binding,
so the registry was updated to the honest new title.

Repair — commit `7ef811f00`, tree `e0c589991fdb52b941204ee13e73366c1c51ce08`
(amended to fold in the tracked generated
`docs/acts/ACT-CLINEMM-LIFECYCLE-EXECUTABLE-TURN-PHASE-CONTRACT01/assertion-inventory.tsv`,
regenerated by the verifier run and differing only in the renamed witness row):
1. webview `stateLabel`: `case "finalizing"` →
   `{label: label ?? "Unknown", glyph: "⋯", live: true}` — ACTIVE work (the
   clock ticks), NOT terminal (no outcome committed yet), NOT a pause (no
   operator action requested or authorized).
2. witness T-09 (vocabulary): 9 → 10 canonical phases, distinctness 10, plus
   an exact assertion that `stateLabel("finalizing")` equals
   `{label: "Finalizing results…", glyph: "⋯", live: true}`;
   G2 vocabulary 9 → 10.
3. verifier registry updated to the renamed witness title.

Observed verification after the repair (this session, exact commands):
- `bun run verify:turn-phase-contract` → `eligible claims: 14; executable
  (PASS): 14; FAILED: 0; gaps: 0` and `PASS turn-phase-contract: every
  Chart 01 claim has executable, executed evidence.` (exit 0).
- `bun run verify:lifecycle-transition-contract` → PASS (4 transitions, Mermaid
  synchronized; Chart 04 4 labeled / 3 edge-free projection claims; Chart 01
  12 labeled / 2 edge-free guard+projection claims / 8 canonical phase states;
  Chart 02 2 labeled / 6 edge-free).
- `bun run verify:completion-presentation-contract` → `eligible claims: 7;
  executable (PASS): 7; failed: 0; gaps: 0` and `PASS
  completion-presentation-contract`.
- `apps/vscode` `bunx tsc --noEmit -p tsconfig.json` → exit 0.
Working tree clean after the commit; PUSH=NONE.

Classification: P1 (bounded implementation-contract defect in my own new phase),
found by an actual gate, repaired once, re-verified GREEN. It does NOT change
the disposition: the item remains NOT attested and D2 PARTIAL stands.

